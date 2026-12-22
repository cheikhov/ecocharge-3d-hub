"""
ECOCHARGE 3D — Photorealistic Ray-Traced Blender Cinematic Film Director
Works seamlessly on both:
  - Google Colab NVIDIA GPU (Blender 4.2.3 LTS, Cycles OPTIX/CUDA + AI Denoiser)
  - Local Windows Blender 5.3 (--preview-chapters for instant 9-chapter QA)

Modes:
  --bundle <dir> --out-dir <dir> --preview-chapters   (renders 9 960x540 chapter stills)
  --bundle <dir> --out-dir <dir> --benchmark          (renders 3 1920x1080 frames & writes benchmark.json)
  --bundle <dir> --out-dir <dir> --full-render [--samples 24] [--start-frame 1] [--end-frame N]
"""

import argparse
import json
import math
import os
import sys
import time
from pathlib import Path

import bpy
import bmesh
from mathutils import Euler, Matrix, Vector

# ==============================================================================
# COORDINATE SYSTEM HELPERS (Three.js -> Blender Z-Up, Plaza Ground = Z=0.000m)
# ==============================================================================
# Three.js world space: plaza floor is y = -1.21, EcoChargeStation root is y = -1.10
# So in Blender:
#   t2b_world(xw, yw, zw)   = (xw, -zw, yw + 1.21)   -> plaza floor at Z = 0.000
#   t2b_station(xs, ys, zs) = (xs, -zs, ys + 0.11)   -> plinth deck (ys=0.31) at Z = 0.420

STATION_Z_OFF = 0.11
WORLD_Z_OFF = 1.21


def t2b_w(x, y, z):
    return Vector((x, -z, y + WORLD_Z_OFF))


def t2b_s(x, y, z):
    return Vector((x, -z, y + STATION_Z_OFF))


def clamp(v, lo, hi):
    return lo if v < lo else (hi if v > hi else v)


def smoothstep(e0, e1, x):
    t = clamp((x - e0) / max(e1 - e0, 1e-6), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def lerp(a, b, t):
    return a + (b - a) * t


def lerp_vec(a, b, t):
    return Vector((lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)))


def get_or_create_col(name, parent=None):
    if name in bpy.data.collections:
        return bpy.data.collections[name]
    col = bpy.data.collections.new(name)
    if parent is None:
        bpy.context.scene.collection.children.link(col)
    else:
        parent.children.link(col)
    return col


def link_obj(obj, col):
    for c in list(obj.users_collection):
        c.objects.unlink(obj)
    col.objects.link(obj)


# ==============================================================================
# TEXTURE & MATERIAL UTILITIES
# ==============================================================================
_IMG_CACHE = {}


def load_img(path: Path, colorspace="sRGB"):
    key = (str(path), colorspace)
    if key in _IMG_CACHE:
        return _IMG_CACHE[key]
    if not path.exists():
        print(f"[WARN] Missing image: {path}", flush=True)
        return None
    img = bpy.data.images.load(str(path), check_existing=True)
    try:
        img.colorspace_settings.name = colorspace
    except Exception:
        pass
    _IMG_CACHE[key] = img
    return img


def make_pbr_mat(
    name,
    color=(0.5, 0.5, 0.5, 1.0),
    metallic=0.0,
    roughness=0.5,
    albedo_path=None,
    normal_path=None,
    rough_path=None,
    uv_scale=(1.0, 1.0),
    normal_strength=0.6,
    coat_weight=0.0,
    coat_roughness=0.06,
    ior=1.45,
    transmission=0.0,
    alpha=1.0,
    emission_color=None,
    emission_strength=0.0,
    emission_path=None,
):
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    out.location = (520, 0)
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.location = (180, 0)
    bsdf.inputs["Base Color"].default_value = color
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if "IOR" in bsdf.inputs:
        bsdf.inputs["IOR"].default_value = ior
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat_weight
        bsdf.inputs["Coat Roughness"].default_value = coat_roughness
    if "Transmission Weight" in bsdf.inputs and transmission > 0:
        bsdf.inputs["Transmission Weight"].default_value = transmission
    if "Alpha" in bsdf.inputs:
        bsdf.inputs["Alpha"].default_value = alpha
    if emission_color is not None and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = emission_color
        bsdf.inputs["Emission Strength"].default_value = emission_strength

    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    tex_coord = nt.nodes.new("ShaderNodeTexCoord")
    tex_coord.location = (-680, 0)
    mapping = nt.nodes.new("ShaderNodeMapping")
    mapping.location = (-480, 0)
    mapping.inputs["Scale"].default_value = (uv_scale[0], uv_scale[1], 1.0)
    nt.links.new(tex_coord.outputs["UV"], mapping.inputs["Vector"])

    if albedo_path:
        img = load_img(Path(albedo_path), "sRGB")
        if img:
            tex = nt.nodes.new("ShaderNodeTexImage")
            tex.location = (-220, 240)
            tex.image = img
            nt.links.new(mapping.outputs["Vector"], tex.inputs["Vector"])
            nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])

    if emission_path and "Emission Color" in bsdf.inputs:
        img = load_img(Path(emission_path), "sRGB")
        if img:
            tex = nt.nodes.new("ShaderNodeTexImage")
            tex.location = (-220, -20)
            tex.image = img
            nt.links.new(mapping.outputs["Vector"], tex.inputs["Vector"])
            nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
            nt.links.new(tex.outputs["Color"], bsdf.inputs["Emission Color"])
            bsdf.inputs["Emission Strength"].default_value = emission_strength

    if rough_path:
        img = load_img(Path(rough_path), "Non-Color")
        if img:
            tex = nt.nodes.new("ShaderNodeTexImage")
            tex.location = (-220, -180)
            tex.image = img
            nt.links.new(mapping.outputs["Vector"], tex.inputs["Vector"])
            nt.links.new(tex.outputs["Color"], bsdf.inputs["Roughness"])

    if normal_path:
        img = load_img(Path(normal_path), "Non-Color")
        if img:
            tex = nt.nodes.new("ShaderNodeTexImage")
            tex.location = (-320, -380)
            tex.image = img
            nt.links.new(mapping.outputs["Vector"], tex.inputs["Vector"])
            nmap = nt.nodes.new("ShaderNodeNormalMap")
            nmap.location = (-40, -380)
            nmap.inputs["Strength"].default_value = normal_strength
            nt.links.new(tex.outputs["Color"], nmap.inputs["Color"])
            nt.links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])

    return mat


# ==============================================================================
# PRIMITIVE GEOMETRY BUILDERS
# ==============================================================================
def apply_box_uv(bm, scale=1.0):
    uv_layer = bm.loops.layers.uv.verify()
    for f in bm.faces:
        n = f.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for lp in f.loops:
            co = lp.vert.co
            if az >= ax and az >= ay:
                u, v = co.x * scale, co.y * scale
            elif ax >= ay and ax >= az:
                u, v = co.y * scale, co.z * scale
            else:
                u, v = co.x * scale, co.z * scale
            lp[uv_layer].uv = (u, v)


def create_box(name, size_three, pos_bl, mat, col, bevel=0.008, rot_euler=(0, 0, 0), parent=None, uv_scale=1.0):
    sx, sy, sz = size_three
    mesh = bpy.data.meshes.new(name + "_M")
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(sx, sz, sy), verts=bm.verts)
    if bevel > 0:
        mb = min(sx, sy, sz) * 0.35
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=min(bevel, mb), segments=2, profile=0.5, affect="EDGES")
    bm.normal_update()
    apply_box_uv(bm, scale=uv_scale)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = pos_bl
    obj.rotation_euler = rot_euler
    if mat:
        obj.data.materials.append(mat)
    for p in obj.data.polygons:
        p.use_smooth = True
    if parent:
        obj.parent = parent
    link_obj(obj, col)
    return obj


def create_plane_xy(name, w, d, pos_bl, mat, col, parent=None, z_offset=0.0):
    """Horizontal ground plane (width X, depth Y) with [0..1] UVs matching Three.js PlaneGeometry."""
    mesh = bpy.data.meshes.new(name + "_M")
    bm = bmesh.new()
    v0 = bm.verts.new((-w * 0.5, -d * 0.5, z_offset))
    v1 = bm.verts.new((w * 0.5, -d * 0.5, z_offset))
    v2 = bm.verts.new((w * 0.5, d * 0.5, z_offset))
    v3 = bm.verts.new((-w * 0.5, d * 0.5, z_offset))
    face = bm.faces.new((v0, v1, v2, v3))
    uv = bm.loops.layers.uv.verify()
    uvs = [(0, 0), (1, 0), (1, 1), (0, 1)]
    for lp, c in zip(face.loops, uvs):
        lp[uv].uv = c
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = pos_bl
    if mat:
        obj.data.materials.append(mat)
    if parent:
        obj.parent = parent
    link_obj(obj, col)
    return obj


def create_front_screen_quad(name, w, h, pos_bl, mat, col, parent=None, rot_euler=(0, 0, 0)):
    """Vertical screen facing -Y (front in Blender = +Z in Three.js) with exact upright [0..1] UVs."""
    mesh = bpy.data.meshes.new(name + "_M")
    bm = bmesh.new()
    # Facing -Y: left is -X, right is +X, bottom is -Z, top is +Z
    v0 = bm.verts.new((-w * 0.5, 0.0, -h * 0.5))
    v1 = bm.verts.new((w * 0.5, 0.0, -h * 0.5))
    v2 = bm.verts.new((w * 0.5, 0.0, h * 0.5))
    v3 = bm.verts.new((-w * 0.5, 0.0, h * 0.5))
    face = bm.faces.new((v0, v1, v2, v3))
    # Ensure normal faces -Y (front toward viewer)
    bm.normal_update()
    if face.normal.y > 0:
        face.normal_flip()
    uv = bm.loops.layers.uv.verify()
    # Map U left->right (-X to +X), V bottom->top (-Z to +Z)
    for lp in face.loops:
        co = lp.vert.co
        u = 0.0 if co.x < 0 else 1.0
        v = 0.0 if co.z < 0 else 1.0
        lp[uv].uv = (u, v)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = pos_bl
    obj.rotation_euler = rot_euler
    if mat:
        obj.data.materials.append(mat)
    if parent:
        obj.parent = parent
    link_obj(obj, col)
    return obj


def create_cyl(name, r, h, pos_bl, mat, col, segs=24, rot_euler=(0, 0, 0), parent=None):
    mesh = bpy.data.meshes.new(name + "_M")
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=segs, radius1=r, radius2=r, depth=h)
    bm.normal_update()
    apply_box_uv(bm, 1.0)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = pos_bl
    obj.rotation_euler = rot_euler
    if mat:
        obj.data.materials.append(mat)
    for p in obj.data.polygons:
        p.use_smooth = True
    if parent:
        obj.parent = parent
    link_obj(obj, col)
    return obj


def create_empty(name, pos_bl, col, parent=None, rot_euler=(0, 0, 0)):
    obj = bpy.data.objects.new(name, None)
    obj.location = pos_bl
    obj.rotation_euler = rot_euler
    if parent:
        obj.parent = parent
    link_obj(obj, col)
    return obj


def import_glb_under_root(filepath: Path, root_name: str, col, location=(0, 0, 0), rot_z=0.0):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(filepath))
    after = [o for o in bpy.data.objects if o not in before]
    root = create_empty(root_name, location, col, rot_euler=(0.0, 0.0, rot_z))
    for o in after:
        if o.parent is None:
            o.parent = root
        link_obj(o, col)
    return root, after


# ==============================================================================
# LIGHTING, WORLD (BAKED 32-BIT NISHITA SKY HDRI) & GPU RENDER SETUP
# ==============================================================================
def bake_nishita_sky_hdri(out_exr: Path):
    """Bake our physical Algiers golden-afternoon Nishita sky once into a 1024x512 32-bit EXR HDRI (takes <0.5s!)."""
    if out_exr.exists() and out_exr.stat().st_size > 20000:
        return out_exr
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    world = bpy.data.worlds.new("Sky_Bake_World")
    scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputWorld")
    bg = nt.nodes.new("ShaderNodeBackground")
    bg.inputs["Strength"].default_value = 0.80
    sky = nt.nodes.new("ShaderNodeTexSky")
    for st in ("NISHITA", "MULTIPLE_SCATTERING", "SINGLE_SCATTERING", "HOSEK_WILKIE"):
        try:
            sky.sky_type = st
            break
        except Exception:
            continue
    for attr, val in (
        ("sun_disc", True),
        ("sun_size", math.radians(1.6)),
        ("sun_intensity", 0.95),
        ("sun_elevation", math.radians(33.0)),
        ("sun_rotation", math.radians(-36.0)),
        ("altitude", 120.0),
        ("air_density", 1.15),
        ("dust_density", 1.35),
        ("ozone_density", 1.25),
    ):
        if hasattr(sky, attr):
            try:
                setattr(sky, attr, val)
            except Exception:
                pass
    nt.links.new(sky.outputs["Color"], bg.inputs["Color"])
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])

    cam_d = bpy.data.cameras.new("HDRI_Cam")
    cam_d.type = "PANO"
    if hasattr(cam_d, "panorama_type"):
        cam_d.panorama_type = "EQUIRECTANGULAR"
    elif hasattr(cam_d, "cycles") and hasattr(cam_d.cycles, "panorama_type"):
        cam_d.cycles.panorama_type = "EQUIRECTANGULAR"
    cam_o = bpy.data.objects.new("HDRI_Cam", cam_d)
    cam_o.rotation_euler = (math.pi * 0.5, 0.0, 0.0)
    scene.collection.objects.link(cam_o)
    scene.camera = cam_o

    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 4
    scene.cycles.use_denoising = False
    scene.render.resolution_x = 1024
    scene.render.resolution_y = 512
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "OPEN_EXR"
    scene.render.image_settings.color_depth = "32"
    scene.render.filepath = str(out_exr)
    t0 = time.time()
    bpy.ops.render.render(write_still=True)
    print(f"[HDRI] Baked 32-bit Nishita sky EXR ({out_exr.name}) in {time.time() - t0:.2f}s", flush=True)
    return out_exr


def setup_world_and_lighting(col_lights, hdri_path=None):
    scene = bpy.context.scene
    world = bpy.data.worlds.new("Algerian_Mediterranean_Sky")
    scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputWorld")
    out.location = (420, 0)
    bg = nt.nodes.new("ShaderNodeBackground")
    bg.location = (180, 0)

    if hdri_path and Path(hdri_path).exists():
        bg.inputs["Strength"].default_value = 0.85
        env = nt.nodes.new("ShaderNodeTexEnvironment")
        env.location = (-160, 0)
        env.image = load_img(Path(hdri_path), "Linear Rec.709" if "Linear Rec.709" in bpy.types.ColorManagedInputColorspaceSettings.bl_rna.properties["name"].enum_items.keys() else "Linear")
        nt.links.new(env.outputs["Color"], bg.inputs["Color"])
    else:
        bg.inputs["Strength"].default_value = 0.65
        sky = nt.nodes.new("ShaderNodeTexSky")
        sky.location = (-160, 0)
        for st in ("NISHITA", "MULTIPLE_SCATTERING", "SINGLE_SCATTERING", "HOSEK_WILKIE"):
            try:
                sky.sky_type = st
                break
            except Exception:
                continue
        for attr, val in (
            ("sun_disc", True),
            ("sun_size", math.radians(1.6)),
            ("sun_intensity", 0.95),
            ("sun_elevation", math.radians(33.0)),
            ("sun_rotation", math.radians(-36.0)),
            ("altitude", 120.0),
            ("air_density", 1.15),
            ("dust_density", 1.35),
            ("ozone_density", 1.25),
        ):
            if hasattr(sky, attr):
                try:
                    setattr(sky, attr, val)
                except Exception:
                    pass
        nt.links.new(sky.outputs["Color"], bg.inputs["Color"])

    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])

    # Warm Architectural Golden-Afternoon Key Sun (soft 2.2 deg shadow penumbra)
    sun_data = bpy.data.lights.new("Sun_Algiers_Key", type="SUN")
    sun_data.energy = 3.2
    sun_data.color = (1.0, 0.95, 0.86)
    sun_data.angle = math.radians(2.2)
    sun_obj = bpy.data.objects.new("Sun_Algiers_Key", sun_data)
    sun_obj.rotation_euler = Euler((math.radians(52.0), math.radians(-14.0), math.radians(-36.0)), "XYZ")
    link_obj(sun_obj, col_lights)

    # Subtle Warm Canopy Recessed Downlight Area Lights (under canopy soffit Z ~ 3.20m)
    for idx, sx in enumerate((-3.0, -0.9, 1.2, 3.3)):
        ld = bpy.data.lights.new(f"Canopy_Fill_{idx}", type="AREA")
        ld.shape = "RECTANGLE"
        ld.size = 1.35
        ld.size_y = 0.75
        ld.energy = 38.0
        ld.color = (1.0, 0.92, 0.78)
        lo = bpy.data.objects.new(f"Canopy_Fill_{idx}", ld)
        lo.location = t2b_s(sx, 3.05, 0.25)
        lo.rotation_euler = (0.0, 0.0, 0.0)
        link_obj(lo, col_lights)

    # Soft accent glow fill in front of Kiosk & EcoMedia totem so faces and screens look studio-lit
    k_light = bpy.data.lights.new("Kiosk_SoftBounce", type="AREA")
    k_light.shape = "RECTANGLE"
    k_light.size = 1.2
    k_light.size_y = 1.6
    k_light.energy = 18.0
    k_light.color = (0.85, 0.96, 1.0)
    k_obj = bpy.data.objects.new("Kiosk_SoftBounce", k_light)
    k_obj.location = t2b_s(0.0, 1.85, 1.45)
    k_obj.rotation_euler = (math.radians(78.0), 0.0, 0.0)
    link_obj(k_obj, col_lights)


def configure_cycles_render(samples=24, width=1920, height=1080, fps=24, motion_blur=True):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.render.resolution_x = width
    scene.render.resolution_y = height
    scene.render.resolution_percentage = 100
    scene.render.fps = fps
    scene.render.image_settings.file_format = "JPEG"
    scene.render.image_settings.quality = 96

    # Color management: AgX Medium High Contrast (true filmic highlight rolloff)
    try:
        scene.view_settings.view_transform = "AgX"
        scene.view_settings.look = "AgX - Medium High Contrast"
    except Exception:
        scene.view_settings.view_transform = "Filmic"
    scene.view_settings.exposure = 0.12
    scene.view_settings.gamma = 1.0

    scene.render.use_motion_blur = False
    scene.render.use_file_extension = True
    scene.use_nodes = False

    # Pure-GPU Cycles speed + quality tuning (OptiX RT + CUDA GPU OpenImageDenoise + Persistent Data)
    cyc = scene.cycles
    cyc.samples = samples
    cyc.use_adaptive_sampling = True
    cyc.adaptive_threshold = 0.055
    cyc.use_denoising = True
    cyc.denoising_input_passes = "RGB_ALBEDO_NORMAL"
    cyc.denoiser = "OPENIMAGEDENOISE"
    if hasattr(cyc, "denoising_use_gpu"):
        cyc.denoising_use_gpu = True
    cyc.max_bounces = 2
    cyc.diffuse_bounces = 1
    cyc.glossy_bounces = 2
    cyc.transmission_bounces = 4
    cyc.transparent_max_bounces = 6
    cyc.volume_bounces = 0
    cyc.caustics_reflective = False
    cyc.caustics_refractive = False
    cyc.sample_clamp_indirect = 8.0
    cyc.use_fast_gi = True
    cyc.ao_bounces = 2
    cyc.ao_bounces_render = 2
    scene.render.use_persistent_data = True

    # Auto-detect NVIDIA OPTIX -> CUDA -> CPU (explicitly disabling CPU tiles on GPU!)
    device_used = "CPU"
    try:
        prefs = bpy.context.preferences.addons["cycles"].preferences
        for dev_type in ("OPTIX", "CUDA"):
            try:
                prefs.compute_device_type = dev_type
                if hasattr(prefs, "refresh_devices"):
                    prefs.refresh_devices()
                else:
                    prefs.get_devices()
                gpus = [d for d in prefs.devices if d.type == dev_type]
                if gpus:
                    for d in prefs.devices:
                        d.use = (d.type == dev_type)
                    cyc.device = "GPU"
                    device_used = f"{dev_type}:{gpus[0].name}"
                    break
            except Exception:
                continue
    except Exception as ex:
        print(f"[WARN] GPU probe note: {ex}", flush=True)

    if device_used == "CPU":
        cyc.device = "CPU"

    print(f"[CYCLES] Configured {width}x{height} @ {samples}spp | Device={device_used}", flush=True)
    return device_used


def configure_eevee_next_render(samples=20, width=1920, height=1080, fps=24, motion_blur=True):
    """Configure Blender 4.2 EEVEE-Next with hardware GPU Raytracing GI, Glossy Reflections & Soft Ray-Traced Shadows."""
    scene = bpy.context.scene
    for eng in ("BLENDER_EEVEE_NEXT", "BLENDER_EEVEE"):
        try:
            scene.render.engine = eng
            break
        except Exception:
            continue
    scene.render.resolution_x = width
    scene.render.resolution_y = height
    scene.render.resolution_percentage = 100
    scene.render.fps = fps
    scene.render.image_settings.file_format = "JPEG"
    scene.render.image_settings.quality = 96

    try:
        scene.view_settings.view_transform = "AgX"
        scene.view_settings.look = "AgX - Medium High Contrast"
    except Exception:
        scene.view_settings.view_transform = "Filmic"
    scene.view_settings.exposure = 0.08
    scene.view_settings.gamma = 1.0

    scene.render.use_motion_blur = False
    scene.render.use_file_extension = True

    eevee = scene.eevee
    if hasattr(eevee, "taa_render_samples"):
        eevee.taa_render_samples = samples
    if hasattr(eevee, "use_raytracing"):
        eevee.use_raytracing = True
    if hasattr(eevee, "ray_tracing_options"):
        rto = eevee.ray_tracing_options
        if hasattr(rto, "resolution_scale"):
            try:
                rto.resolution_scale = "2"
            except Exception:
                pass
        if hasattr(rto, "use_denoise"):
            rto.use_denoise = True
        if hasattr(rto, "denoise_spatial"):
            rto.denoise_spatial = True
        if hasattr(rto, "denoise_temporal"):
            rto.denoise_temporal = True
    if hasattr(eevee, "use_shadows"):
        eevee.use_shadows = True
    if hasattr(eevee, "shadow_ray_count"):
        eevee.shadow_ray_count = 2
    if hasattr(eevee, "shadow_step_count"):
        eevee.shadow_step_count = 6

    # Enable raytraced glass refraction on transparent / glass materials for EEVEE-Next
    for mat in bpy.data.materials:
        nm = mat.name.lower()
        if "glass" in nm or "flap" in nm:
            if hasattr(mat, "surface_render_method"):
                try:
                    mat.surface_render_method = "DITHERED"
                except Exception:
                    pass
            if hasattr(mat, "use_raytrace_refraction"):
                mat.use_raytrace_refraction = True

    # GPU-accelerated Compositor Fog Glow Glare (skip if GPU compositor unavailable so CPU never bottlenecks!)
    try:
        if hasattr(scene.render, "compositor_device"):
            scene.render.compositor_device = "GPU"
            scene.use_nodes = True
            cnt = getattr(scene, "node_tree", None) or getattr(scene, "compositing_node_group", None)
            if cnt is not None:
                cnt.nodes.clear()
                rl = cnt.nodes.new("CompositorNodeRLayers")
                rl.location = (-260, 0)
                glare = cnt.nodes.new("CompositorNodeGlare")
                glare.location = (20, 0)
                glare.glare_type = "FOG_GLOW"
                glare.quality = "MEDIUM"
                if hasattr(glare, "threshold"):
                    glare.threshold = 1.45
                if hasattr(glare, "size"):
                    glare.size = 7
                if hasattr(glare, "mix"):
                    glare.mix = -0.78
                comp = cnt.nodes.new("CompositorNodeComposite")
                comp.location = (320, 0)
                cnt.links.new(rl.outputs["Image"], glare.inputs["Image"])
                cnt.links.new(glare.outputs["Image"], comp.inputs["Image"])
        else:
            scene.use_nodes = False
    except Exception as ex:
        scene.use_nodes = False
        print(f"[WARN] GPU compositor glare skipped: {ex}", flush=True)

    gpu_renderer = "UNKNOWN"
    try:
        import gpu
        gpu_renderer = f"{gpu.platform.vendor_get()} | {gpu.platform.renderer_get()}"
    except Exception as ex:
        gpu_renderer = f"probe_err:{ex}"
    print(f"[EEVEE_NEXT] Configured {width}x{height} @ {samples}spp | GPU={gpu_renderer}", flush=True)
    return f"EEVEE_NEXT:{gpu_renderer}"


# ==============================================================================
# SCENE CONSTRUCTION — NEIGHBORHOOD, HUB, HERO HARDWARE, VEHICLES & COMMUTERS
# ==============================================================================
def upgrade_imported_materials(bundle_pbr: Path):
    """Enhance imported glTF materials for Cycles raytracing (deep clearcoat solar, realistic foliage, matte plaster)."""
    for mat in bpy.data.materials:
        if not mat.use_nodes:
            continue
        bsdf = next((n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
        if not bsdf:
            continue
        nm = mat.name.lower()
        if "solar" in nm:
            bsdf.inputs["Metallic"].default_value = 0.72
            bsdf.inputs["Roughness"].default_value = 0.10
            if "Coat Weight" in bsdf.inputs:
                bsdf.inputs["Coat Weight"].default_value = 1.0
                bsdf.inputs["Coat Roughness"].default_value = 0.03
        elif "zellige" in nm:
            bsdf.inputs["Roughness"].default_value = 0.18
            if "Coat Weight" in bsdf.inputs:
                bsdf.inputs["Coat Weight"].default_value = 0.9
                bsdf.inputs["Coat Roughness"].default_value = 0.06
        elif "stucco" in nm or "wall" in nm or "plaster" in nm or "concrete" in nm:
            bsdf.inputs["Roughness"].default_value = max(0.76, bsdf.inputs["Roughness"].default_value)
            bsdf.inputs["Metallic"].default_value = 0.0
        elif "neon" in nm or "led" in nm or "emiss" in nm:
            if "Emission Strength" in bsdf.inputs and bsdf.inputs["Emission Strength"].default_value > 0.2:
                bsdf.inputs["Emission Strength"].default_value = min(bsdf.inputs["Emission Strength"].default_value, 4.5)
        elif "leaf" in nm or "palm" in nm or "bougainvillea" in nm or "foliage" in nm:
            if "Subsurface Weight" in bsdf.inputs:
                bsdf.inputs["Subsurface Weight"].default_value = 0.25


def build_ground_and_plaza(bundle_tex: Path, bundle_pbr: Path, col_env):
    """Build sunlit Algerian limestone courtyard, Zellige border, travertine curb, asphalt street, cycle lane & bollards."""
    mat_plaza = make_pbr_mat(
        "Plaza_Algerian_Tiles",
        albedo_path=bundle_pbr / "algerian_plaza_tiles_albedo.jpg",
        normal_path=bundle_pbr / "algerian_plaza_tiles_normal.jpg",
        rough_path=bundle_pbr / "algerian_plaza_tiles_roughness.jpg",
        uv_scale=(19.0, 16.0),
        roughness=0.80,
        normal_strength=0.85,
    )
    create_plane_xy("Plaza_Floor", 44.0, 38.0, t2b_w(0, -1.21, -2.5), mat_plaza, col_env)

    # Glazed Zellige border around the ECOCHARGE pavilion
    mat_zel_h = make_pbr_mat(
        "Plaza_Zellige_Front",
        albedo_path=bundle_pbr / "algerian_zellige_albedo.jpg",
        normal_path=bundle_pbr / "algerian_zellige_normal.jpg",
        uv_scale=(16.0, 1.0),
        roughness=0.20,
        coat_weight=0.85,
        coat_roughness=0.06,
    )
    mat_zel_s = make_pbr_mat(
        "Plaza_Zellige_Side",
        albedo_path=bundle_pbr / "algerian_zellige_albedo.jpg",
        normal_path=bundle_pbr / "algerian_zellige_normal.jpg",
        uv_scale=(1.0, 9.0),
        roughness=0.20,
        coat_weight=0.85,
        coat_roughness=0.06,
    )
    create_plane_xy("Zellige_Front", 10.7, 0.34, t2b_w(0, -1.204, 2.24), mat_zel_h, col_env)
    create_plane_xy("Zellige_Back", 10.7, 0.34, t2b_w(0, -1.204, -2.24), mat_zel_h, col_env)
    create_plane_xy("Zellige_Left", 0.34, 4.14, t2b_w(-5.18, -1.204, 0.0), mat_zel_s, col_env)
    create_plane_xy("Zellige_Right", 0.34, 4.14, t2b_w(5.18, -1.204, 0.0), mat_zel_s, col_env)

    # Cycle lane
    mat_cyc = make_pbr_mat(
        "Cycle_Lane_Mat",
        albedo_path=bundle_tex / "plaza_cycle_lane.png",
        uv_scale=(3.0, 1.0),
        roughness=0.76,
    )
    create_plane_xy("Cycle_Lane", 28.0, 1.32, t2b_w(0, -1.202, 3.28), mat_cyc, col_env)

    # Travertine street curb + dark asphalt street
    mat_curb = make_pbr_mat(
        "Travertine_Curb",
        color=(0.76, 0.69, 0.59, 1.0),
        albedo_path=bundle_pbr / "travertine.jpg",
        uv_scale=(14.0, 0.4),
        roughness=0.74,
    )
    create_box("Street_Curb", (36.0, 0.065, 0.22), t2b_w(0, -1.182, 4.02), mat_curb, col_env, bevel=0.014)

    mat_asphalt = make_pbr_mat(
        "Street_Asphalt",
        albedo_path=bundle_pbr / "asphalt_albedo.jpg",
        uv_scale=(12.0, 2.0),
        roughness=0.86,
    )
    create_plane_xy("Street_Road", 38.0, 4.2, t2b_w(0, -1.205, 6.18), mat_asphalt, col_env)

    # Safety bollards along cycle lane edge
    mat_dark = make_pbr_mat("Bollard_Dark", color=(0.08, 0.10, 0.13, 1.0), metallic=0.86, roughness=0.26)
    mat_led = make_pbr_mat("Bollard_LED", color=(0.1, 0.9, 0.48, 1.0), emission_color=(0.1, 0.9, 0.48, 1.0), emission_strength=3.6)
    for bx in (-7.5, -5.8, -4.4, 4.4, 5.8, 7.5):
        create_cyl(f"Bollard_{bx:.1f}", 0.055, 0.72, t2b_w(bx, -0.85, 3.96), mat_dark, col_env, segs=18)
        create_cyl(f"Bollard_Ring_{bx:.1f}", 0.058, 0.04, t2b_w(bx, -0.58, 3.96), mat_led, col_env, segs=18)


def build_refined_deck_steps_and_ramps(bundle_tex: Path, bundle_pbr: Path, col_hub):
    """Build honed basalt deck pad, natural concrete 3-step staircases with warm riser LEDs, and smooth mobility ramps."""
    mat_deck = make_pbr_mat(
        "Honed_Basalt_Deck",
        albedo_path=bundle_tex / "honed_basalt_deck.png",
        rough_path=bundle_tex / "honed_basalt_rough.png",
        roughness=0.82,
    )
    create_plane_xy("Honed_Basalt_Surface", 7.22, 3.04, t2b_s(0.0, 0.312, 0.04), mat_deck, col_hub)

    mat_step = make_pbr_mat(
        "Honed_Concrete_Step",
        color=(0.74, 0.76, 0.79, 1.0),
        albedo_path=bundle_pbr / "concrete_plinth_albedo.jpg",
        uv_scale=(2.0, 0.5),
        roughness=0.84,
    )
    mat_slate = make_pbr_mat("Anodized_Slate_Trim", color=(0.14, 0.17, 0.21, 1.0), metallic=0.84, roughness=0.28)
    mat_warm_led = make_pbr_mat("Step_Warm_LED", color=(1.0, 0.90, 0.70, 1.0), emission_color=(1.0, 0.88, 0.65, 1.0), emission_strength=3.2)

    # Center 3-step staircase (x in [-1.68, 1.68]) + Right Power Bank 3-step staircase (x in [3.38, 4.32])
    step_specs = [
        (1.88, 0.205, 0.36),
        (2.26, 0.100, 0.38),
        (2.64, -0.005, 0.38),
    ]
    for s_name, cx, sw in [("CenterSteps", 0.0, 3.36), ("LockerSteps", 3.85, 0.94)]:
        for i, (sz, top_y, depth) in enumerate(step_specs):
            h = top_y - (-0.11)
            create_box(f"{s_name}_Step_{i}", (sw, h, depth), t2b_s(cx, -0.11 + h * 0.5, sz), mat_step, col_hub, bevel=0.012)
            create_box(f"{s_name}_LED_{i}", (sw - 0.14, 0.012, 0.012), t2b_s(cx, top_y - 0.02, sz + depth * 0.5 + 0.002), mat_warm_led, col_hub, bevel=0.002)

    # Dual-lane solid tapered architectural mobility ramps (Bike left x=-2.73, Scooter right x=+2.69)
    mat_ramp_grip = make_pbr_mat("Ramp_Grip_Slate", color=(0.17, 0.20, 0.24, 1.0), metallic=0.25, roughness=0.72)
    mat_em = make_pbr_mat("Ramp_LED_Emerald", color=(0.12, 0.90, 0.48, 1.0), emission_color=(0.12, 0.90, 0.48, 1.0), emission_strength=3.4)
    for r_name, rx, rw in [("BikeRamp", -2.73, 1.42), ("ScooterRamp", 2.69, 1.38)]:
        mesh = bpy.data.meshes.new(r_name + "_M")
        bm = bmesh.new()
        z_top = 0.31 + STATION_Z_OFF
        z_bot = -0.11 + STATION_Z_OFF
        y_back = -1.70
        y_sh = -1.76
        y_front = -2.86
        hw = rw * 0.5
        # Solid tapered wedge profile in Blender coordinates
        pts = [
            (-hw, y_back, z_bot), (hw, y_back, z_bot),
            (hw, y_front, z_bot), (-hw, y_front, z_bot),
            (-hw, y_back, z_top), (hw, y_back, z_top),
            (hw, y_sh, z_top), (-hw, y_sh, z_top),
        ]
        vs = [bm.verts.new(p) for p in pts]
        bm.faces.new((vs[0], vs[3], vs[2], vs[1]))  # bottom
        bm.faces.new((vs[4], vs[5], vs[6], vs[7]))  # top shoulder
        bm.faces.new((vs[7], vs[6], vs[2], vs[3]))  # sloped ramp
        bm.faces.new((vs[0], vs[1], vs[5], vs[4]))  # back
        bm.faces.new((vs[0], vs[4], vs[7], vs[3]))  # left
        bm.faces.new((vs[1], vs[2], vs[6], vs[5]))  # right
        bm.normal_update()
        apply_box_uv(bm, 0.6)
        bm.to_mesh(mesh)
        bm.free()
        ro = bpy.data.objects.new(r_name, mesh)
        ro.location = (rx, 0.0, 0.0)
        ro.data.materials.append(mat_ramp_grip)
        link_obj(ro, col_hub)
        # Side architectural cheeks & guide LED strip
        for side_s in (-1, 1):
            create_box(f"{r_name}_Cheek_{side_s}", (0.045, 0.06, 1.18), t2b_s(rx + side_s * (hw + 0.02), 0.12, 2.28), mat_slate, col_hub, bevel=0.008, rot_euler=(math.radians(19.5), 0.0, 0.0))
        create_box(f"{r_name}_GuideLED", (0.025, 0.01, 1.10), t2b_s(rx, 0.115, 2.30), mat_em, col_hub, bevel=0.002, rot_euler=(math.radians(19.5), 0.0, 0.0))


def build_hero_kiosk_ports_and_screens(bundle_tex: Path, col_hub):
    """Build live 3-state OLED screen, DZD cash acceptor, Card/NFC reader, Schuko 220V with animated IP54 flap & USB-C PD 30W."""
    # Station_Kiosk is shifted to z = -0.22; front door outer face is at station z ~ +0.13
    # 1. Three overlapping OLED screen quads (switch visibility across idle / scanning / approved!)
    screens = {}
    for key, fname in [
        ("idle", "kiosk_screen_idle.png"),
        ("scanning", "kiosk_screen_scanning.png"),
        ("approved", "kiosk_screen_approved.png"),
    ]:
        mat = make_pbr_mat(
            f"Kiosk_OLED_{key}",
            emission_path=bundle_tex / fname,
            emission_strength=1.55,
            roughness=0.08,
            coat_weight=0.95,
            coat_roughness=0.03,
        )
        q = create_front_screen_quad(f"Hero_Kiosk_Screen_{key}", 0.735, 1.445, t2b_s(0.0, 2.02, 0.146), mat, col_hub)
        screens[key] = q

    # 2. Canopy front sign ("ECOCHARGE · SMART SOLAR HUB") flush on Canopy_Fascia_Inset
    mat_sign = make_pbr_mat(
        "Canopy_Sign_Mat",
        emission_path=bundle_tex / "canopy_ecocharge_sign.png",
        emission_strength=1.35,
        roughness=0.14,
        coat_weight=0.85,
    )
    create_front_screen_quad("Hero_Canopy_Sign", 3.60, 0.30, t2b_s(0.0, 3.40, 1.142), mat_sign, col_hub)

    # 3. 3-in-1 Payment Console (DZD Cash Bill Acceptor + CIB/Edahabia Card Reader + NFC Pad)
    mat_dark = make_pbr_mat("Pay_Housing_Dark", color=(0.07, 0.09, 0.12, 1.0), metallic=0.82, roughness=0.26)
    mat_silv = make_pbr_mat("Pay_Trim_Silver", color=(0.76, 0.80, 0.85, 1.0), metallic=0.92, roughness=0.20)
    mat_em = make_pbr_mat("Pay_LED_Emerald", color=(0.10, 0.90, 0.45, 1.0), emission_color=(0.10, 0.90, 0.45, 1.0), emission_strength=3.8)
    mat_cy = make_pbr_mat("Pay_LED_Cyan", color=(0.18, 0.78, 1.0, 1.0), emission_color=(0.18, 0.78, 1.0, 1.0), emission_strength=3.6)

    # Recessed console plate between OLED (y=1.28) and outlets (y=1.06) -> mount at y=1.14
    create_box("Pay_Console_Plate", (0.80, 0.20, 0.035), t2b_s(0.0, 1.15, 0.145), mat_dark, col_hub, bevel=0.008)
    # Cash acceptor on left (x = -0.25)
    create_box("Pay_Cash_Bezel", (0.20, 0.11, 0.03), t2b_s(-0.25, 1.15, 0.165), mat_silv, col_hub, bevel=0.005)
    create_box("Pay_Cash_SlotLED", (0.14, 0.014, 0.012), t2b_s(-0.25, 1.15, 0.181), mat_em, col_hub, bevel=0.002)
    # Card reader in center (x = 0.0)
    create_box("Pay_Card_TPE", (0.18, 0.14, 0.035), t2b_s(0.0, 1.15, 0.168), mat_dark, col_hub, bevel=0.006)
    create_box("Pay_Card_SlotLED", (0.11, 0.010, 0.010), t2b_s(0.0, 1.10, 0.186), mat_cy, col_hub, bevel=0.002)
    # NFC contactless pad on right (x = +0.25)
    create_cyl("Pay_NFC_Pad", 0.055, 0.018, t2b_s(0.25, 1.15, 0.168), mat_dark, col_hub, segs=24, rot_euler=(math.pi * 0.5, 0.0, 0.0))
    create_cyl("Pay_NFC_Ring", 0.044, 0.008, t2b_s(0.25, 1.15, 0.178), mat_em, col_hub, segs=24, rot_euler=(math.pi * 0.5, 0.0, 0.0))

    # Animated props: 1000 DA Banknote & Gold-Chip Edahabia/CIB Card
    mat_dzd = make_pbr_mat("Banknote_1000DZD", color=(0.14, 0.48, 0.34, 1.0), roughness=0.72)
    banknote = create_box("Anim_Banknote_DZD", (0.12, 0.003, 0.068), t2b_s(-0.25, 1.15, 0.25), mat_dzd, col_hub, bevel=0.001)
    mat_card = make_pbr_mat("Card_Edahabia_Gold", color=(0.86, 0.68, 0.22, 1.0), metallic=0.65, roughness=0.22, coat_weight=0.8)
    pay_card = create_box("Anim_Payment_Card", (0.086, 0.003, 0.054), t2b_s(0.0, 1.10, 0.25), mat_card, col_hub, bevel=0.001)

    # 4. Recessed Type-F Schuko 220V Socket (x=-0.22, y=0.72, z=0.14) with animated IP54 translucent flap
    mat_well = make_pbr_mat("Schuko_Well", color=(0.04, 0.05, 0.07, 1.0), roughness=0.45)
    mat_brass = make_pbr_mat("Schuko_Brass", color=(0.88, 0.70, 0.25, 1.0), metallic=0.95, roughness=0.18)
    mat_flap = make_pbr_mat("Schuko_IP54_Flap", color=(0.70, 0.84, 0.94, 1.0), roughness=0.10, transmission=0.72, ior=1.49, alpha=0.55)

    create_box("Hero_Schuko_Frame", (0.24, 0.24, 0.032), t2b_s(-0.22, 0.72, 0.142), mat_dark, col_hub, bevel=0.008)
    create_cyl("Hero_Schuko_Well", 0.068, 0.025, t2b_s(-0.22, 0.72, 0.148), mat_well, col_hub, segs=24, rot_euler=(math.pi * 0.5, 0.0, 0.0))
    create_cyl("Hero_Schuko_HoleL", 0.010, 0.028, t2b_s(-0.248, 0.72, 0.151), mat_silv, col_hub, segs=12, rot_euler=(math.pi * 0.5, 0.0, 0.0))
    create_cyl("Hero_Schuko_HoleR", 0.010, 0.028, t2b_s(-0.192, 0.72, 0.151), mat_silv, col_hub, segs=12, rot_euler=(math.pi * 0.5, 0.0, 0.0))
    create_box("Hero_Schuko_ClipTop", (0.014, 0.016, 0.018), t2b_s(-0.22, 0.78, 0.154), mat_brass, col_hub, bevel=0.002)
    create_box("Hero_Schuko_ClipBot", (0.014, 0.016, 0.018), t2b_s(-0.22, 0.66, 0.154), mat_brass, col_hub, bevel=0.002)
    create_cyl("Hero_Schuko_LED", 0.012, 0.012, t2b_s(-0.14, 0.80, 0.158), mat_em, col_hub, segs=14, rot_euler=(math.pi * 0.5, 0.0, 0.0))

    schuko_flap_pivot = create_empty("Schuko_Flap_Pivot", t2b_s(-0.22, 0.82, 0.162), col_hub)
    create_box("Hero_Schuko_Flap", (0.19, 0.19, 0.010), Vector((0.0, -0.006, -0.095)), mat_flap, col_hub, bevel=0.003, parent=schuko_flap_pivot)

    # 5. Recessed USB-C PD 30W Fast-Charge Port (x=+0.22, y=0.90, z=0.14)
    create_box("Hero_USB_Frame", (0.24, 0.24, 0.032), t2b_s(0.22, 0.90, 0.142), mat_silv, col_hub, bevel=0.008)
    create_box("Hero_USB_C_Bezel", (0.11, 0.055, 0.018), t2b_s(0.22, 0.92, 0.158), mat_dark, col_hub, bevel=0.004)
    create_box("Hero_USB_C_Halo", (0.082, 0.026, 0.008), t2b_s(0.22, 0.92, 0.166), mat_cy, col_hub, bevel=0.002)
    create_box("Hero_USB_A_Bezel", (0.11, 0.055, 0.018), t2b_s(0.22, 0.84, 0.158), mat_dark, col_hub, bevel=0.004)
    create_cyl("Hero_USB_LED", 0.012, 0.012, t2b_s(0.30, 0.98, 0.158), mat_em, col_hub, segs=14, rot_euler=(math.pi * 0.5, 0.0, 0.0))

    return {
        "screens": screens,
        "banknote": banknote,
        "pay_card": pay_card,
        "schuko_flap_pivot": schuko_flap_pivot,
    }


def build_xray_internal_electronics(col_xray):
    """Build 5-stage internal electronics (MPPT, LiFePO4 pack, DIN 30mA breakers, Inverter & underground conduits)."""
    mat_mppt = make_pbr_mat("Elec_MPPT_Blue", color=(0.06, 0.34, 0.68, 1.0), metallic=0.55, roughness=0.28)
    mat_batt = make_pbr_mat("Elec_LiFePO4_Pack", color=(0.10, 0.14, 0.20, 1.0), metallic=0.65, roughness=0.30)
    mat_em = make_pbr_mat("Elec_Glow_Emerald", color=(0.12, 0.92, 0.50, 1.0), emission_color=(0.12, 0.92, 0.50, 1.0), emission_strength=4.5)
    mat_cy = make_pbr_mat("Elec_Glow_Cyan", color=(0.16, 0.82, 1.0, 1.0), emission_color=(0.16, 0.82, 1.0, 1.0), emission_strength=4.5)
    mat_gold = make_pbr_mat("Elec_Glow_Amber", color=(1.0, 0.72, 0.16, 1.0), emission_color=(1.0, 0.72, 0.16, 1.0), emission_strength=4.8)
    mat_copper = make_pbr_mat("Elec_Copper_Bus", color=(0.86, 0.44, 0.20, 1.0), metallic=0.95, roughness=0.18)

    # Inside Central Kiosk cavity (x=0, z=-0.22):
    # Stage 2: Smart Solar MPPT Controller (y = 2.38)
    create_box("Internal_MPPT_Unit", (0.58, 0.42, 0.24), t2b_s(0.0, 2.38, -0.22), mat_mppt, col_xray, bevel=0.015)
    create_box("Internal_MPPT_Screen", (0.34, 0.14, 0.02), t2b_s(0.0, 2.42, -0.095), mat_cy, col_xray, bevel=0.004)
    # Stage 3: 4 Ventilated LiFePO4 Battery Modules (y = 1.48..2.02)
    for idx in range(4):
        by = 1.42 + idx * 0.165
        create_box(f"Internal_LiFePO4_{idx}", (0.66, 0.13, 0.30), t2b_s(0.0, by, -0.22), mat_batt, col_xray, bevel=0.010)
        create_box(f"Internal_LiFePO4_Bar_{idx}", (0.48, 0.028, 0.015), t2b_s(0.0, by, -0.068), mat_em, col_xray, bevel=0.002)
    # Stage 4: DIN Rail 30mA RCD Breakers + SPD + Pure Sine 220V Inverter (y = 0.78..1.18)
    create_box("Internal_Inverter_220V", (0.56, 0.32, 0.24), t2b_s(0.0, 0.96, -0.24), mat_mppt, col_xray, bevel=0.012)
    for b_i in range(6):
        create_box(f"Internal_DIN_Breaker_{b_i}", (0.065, 0.12, 0.09), t2b_s(-0.22 + b_i * 0.088, 1.24, -0.14), mat_copper, col_xray, bevel=0.004)

    # Stage 5: Insulated Underground Conduits Embedded Inside Concrete Plinth Deck (y = 0.15)
    create_box("Underground_Trunk_Main", (7.40, 0.048, 0.065), t2b_s(0.0, 0.15, -0.18), mat_em, col_xray, bevel=0.006)
    for branch_x in (-2.42, 0.0, 2.38, 3.68, 4.88):
        create_box(f"Underground_Riser_{branch_x:.2f}", (0.045, 0.42, 0.045), t2b_s(branch_x, 0.34, -0.18), mat_cy, col_xray, bevel=0.005)
    # Vertical PV Down-Conduit from Solar Panels -> MPPT
    create_cyl("PV_Down_Conduit_L", 0.026, 1.15, t2b_s(-0.18, 2.95, -0.22), mat_gold, col_xray, segs=14)
    create_cyl("PV_Down_Conduit_R", 0.026, 1.15, t2b_s(0.18, 2.95, -0.22), mat_gold, col_xray, segs=14)

    # Animated glowing energy orbs pulsing along solar->MPPT->underground conduit paths
    orbs = []
    for i in range(12):
        o = create_cyl(f"Energy_Orb_{i}", 0.048, 0.048, t2b_s(0.0, 1.5, -0.18), mat_gold if i < 4 else mat_em, col_xray, segs=12)
        orbs.append(o)
    return orbs


def build_hero_powerbank_locker_door(bundle_tex: Path, col_hub):
    """Build hinged refractive tempered-glass locker door with vertical pull handle + animated Power Bank #1."""
    # Station_Locker sits at [3.72, 0.31, -0.18] in station coords; original build_locker used lx=2.68, lz=-0.05
    # Verify door pivot on left edge of locker front face: x = 3.72 - 0.415 = 3.305, y = 0.31 + 0.84 = 1.15, z = -0.18 + 0.155 = -0.025
    lx, ly, lz = 3.72, 0.31, -0.18
    mat_glass = make_pbr_mat(
        "Hero_Locker_Glass",
        color=(0.84, 0.95, 1.0, 1.0),
        roughness=0.04,
        transmission=0.88,
        ior=1.52,
        alpha=0.28,
        coat_weight=1.0,
    )
    mat_silv = make_pbr_mat("Hero_Locker_Silver", color=(0.82, 0.86, 0.90, 1.0), metallic=0.92, roughness=0.20)
    mat_pb_body = make_pbr_mat("Hero_PB_Body", color=(0.14, 0.18, 0.24, 1.0), metallic=0.84, roughness=0.26)
    mat_pb_led = make_pbr_mat("Hero_PB_LED", color=(0.20, 0.84, 1.0, 1.0), emission_color=(0.20, 0.84, 1.0, 1.0), emission_strength=4.2)

    # Header sign
    mat_hdr = make_pbr_mat("Locker_Hdr_Sign", emission_path=bundle_tex / "powerbank_header.png", emission_strength=1.3, roughness=0.14)
    create_front_screen_quad("Hero_Locker_HeaderSign", 0.82, 0.22, t2b_s(lx, ly + 1.56, lz + 0.106), mat_hdr, col_hub)

    # Left-hinged door pivot
    door_pivot = create_empty("Hero_Locker_Door_Pivot", t2b_s(lx - 0.415, ly + 0.84, lz + 0.158), col_hub)
    create_box("Hero_Locker_GlassPanel", (0.82, 1.10, 0.014), Vector((0.415, 0.0, 0.0)), mat_glass, col_hub, bevel=0.003, parent=door_pivot)
    create_box("Hero_Locker_RailTop", (0.84, 0.036, 0.024), Vector((0.415, 0.0, 0.55)), mat_silv, col_hub, bevel=0.005, parent=door_pivot)
    create_box("Hero_Locker_RailBot", (0.84, 0.036, 0.024), Vector((0.415, 0.0, -0.55)), mat_silv, col_hub, bevel=0.005, parent=door_pivot)
    # Brushed vertical pull handle on right edge of glass door
    create_cyl("Hero_Locker_HandleBar", 0.014, 0.24, Vector((0.775, -0.042, 0.0)), mat_silv, col_hub, segs=16, parent=door_pivot)
    create_box("Hero_Locker_HandleTop", (0.020, 0.020, 0.042), Vector((0.775, -0.022, 0.10)), mat_silv, col_hub, bevel=0.003, parent=door_pivot)
    create_box("Hero_Locker_HandleBot", (0.020, 0.020, 0.042), Vector((0.775, -0.022, -0.10)), mat_silv, col_hub, bevel=0.003, parent=door_pivot)

    # Animated Power Bank #1 (top-left slot: x=lx-0.24, y=ly+1.07, z=lz+0.03)
    pb_home = t2b_s(lx - 0.24, ly + 1.07, lz + 0.03)
    pb1 = create_empty("Hero_PowerBank_1", pb_home, col_hub)
    create_box("Hero_PB1_Shell", (0.135, 0.33, 0.14), Vector((0, 0, 0)), mat_pb_body, col_hub, bevel=0.016, parent=pb1)
    create_box("Hero_PB1_Cap", (0.125, 0.018, 0.12), Vector((0, 0, 0.17)), mat_silv, col_hub, bevel=0.003, parent=pb1)
    for pip in range(4):
        create_box(f"Hero_PB1_Pip_{pip}", (0.018, 0.034, 0.008), Vector((0.042, -0.073, -0.09 + pip * 0.06)), mat_pb_led, col_hub, bevel=0.001, parent=pb1)

    return {"door_pivot": door_pivot, "pb1": pb1, "pb_home": pb_home}


def build_oak_laptop_desk(col_hub):
    """Build warm oiled-oak shaded laptop desk, seat, and animated aluminum laptop at x=-0.92, z=+0.52."""
    mat_oak = make_pbr_mat("Oiled_Oak_Wood", color=(0.54, 0.34, 0.17, 1.0), roughness=0.46, coat_weight=0.25)
    mat_steel = make_pbr_mat("Desk_Steel_Dark", color=(0.10, 0.13, 0.17, 1.0), metallic=0.86, roughness=0.28)
    mat_alum = make_pbr_mat("Laptop_Aluminum", color=(0.78, 0.82, 0.86, 1.0), metallic=0.90, roughness=0.22)
    mat_lscr = make_pbr_mat("Laptop_Screen_Glow", color=(0.12, 0.62, 0.96, 1.0), emission_color=(0.18, 0.72, 1.0, 1.0), emission_strength=2.2, roughness=0.08)

    root = create_empty("Oak_Laptop_Workspace", t2b_s(-0.92, 0.31, 0.66), col_hub, rot_euler=(0.0, 0.0, math.radians(-16.0)))
    # Stool
    create_box("Oak_Seat", (0.44, 0.048, 0.36), Vector((0, 0, 0.47)), mat_oak, col_hub, bevel=0.014, parent=root)
    create_cyl("Oak_Seat_Leg", 0.034, 0.45, Vector((0, 0, 0.235)), mat_steel, col_hub, segs=18, parent=root)
    create_box("Oak_Seat_Base", (0.34, 0.020, 0.30), Vector((0, 0, 0.01)), mat_steel, col_hub, bevel=0.006, parent=root)
    # Desk table in front of stool (towards kiosk -Z -> +Y in Blender)
    create_cyl("Oak_Desk_Leg", 0.024, 0.68, Vector((0, 0.44, 0.34)), mat_steel, col_hub, segs=16, parent=root)
    create_box("Oak_Desk_Base", (0.30, 0.020, 0.26), Vector((0, 0.44, 0.01)), mat_steel, col_hub, bevel=0.005, parent=root)
    create_box("Oak_Desk_Top", (0.50, 0.030, 0.34), Vector((0, 0.44, 0.69)), mat_oak, col_hub, bevel=0.008, parent=root)
    # Laptop sitting on desk facing the seated user (-Y)
    create_box("Laptop_Base", (0.32, 0.014, 0.22), Vector((0, 0.44, 0.713)), mat_alum, col_hub, bevel=0.004, parent=root)
    create_box("Laptop_Lid", (0.32, 0.21, 0.009), Vector((0, 0.545, 0.815)), mat_alum, col_hub, bevel=0.003, rot_euler=(math.radians(-16.0), 0.0, 0.0), parent=root)
    create_front_screen_quad("Laptop_Display", 0.295, 0.185, Vector((0, 0.538, 0.815)), mat_lscr, col_hub, parent=root, rot_euler=(math.radians(-16.0), 0.0, 0.0))
    return root


def build_ecomedia_totem(bundle_tex: Path, bundle_pbr: Path, col_hub):
    """Build the right-wing EcoMedia™ DOOH 75" solar ad totem with 4 cycling Algerian sponsor ads."""
    root = create_empty("EcoMedia_Totem_Root", t2b_s(4.88, 0.0, 0.56), col_hub, rot_euler=(0.0, 0.0, -0.22))
    mat_stone = make_pbr_mat(
        "EcoMedia_Stone_Wing",
        color=(0.82, 0.77, 0.68, 1.0),
        albedo_path=bundle_pbr / "travertine.jpg",
        roughness=0.88,
    )
    mat_obs = make_pbr_mat(
        "EcoMedia_Obsidian",
        color=(0.07, 0.09, 0.12, 1.0),
        albedo_path=bundle_pbr / "anodized_metal_albedo.jpg",
        normal_path=bundle_pbr / "anodized_metal_normal.jpg",
        rough_path=bundle_pbr / "anodized_metal_roughness.jpg",
        metallic=0.88,
        roughness=0.24,
    )
    mat_em = make_pbr_mat("EcoMedia_Fin_LED", color=(0.10, 0.90, 0.46, 1.0), emission_color=(0.10, 0.90, 0.46, 1.0), emission_strength=3.8)
    mat_bezel = make_pbr_mat("EcoMedia_Bezel", color=(0.03, 0.04, 0.06, 1.0), metallic=0.80, roughness=0.18)

    # Travertine plinth wing + steel anchor flange
    create_box("EcoMedia_Wing_Stone", (1.10, 0.42, 0.86), Vector((-0.08, 0.02, 0.10 + STATION_Z_OFF - 0.11)), mat_stone, col_hub, bevel=0.022, parent=root)
    create_box("EcoMedia_Base_Flange", (0.94, 0.055, 0.36), Vector((0.0, 0.0, 0.335)), mat_obs, col_hub, bevel=0.012, parent=root)
    # 75" Portrait Obsidian Monolith Body
    create_box("EcoMedia_Body", (0.96, 2.08, 0.15), Vector((0.0, 0.0, 1.38)), mat_obs, col_hub, bevel=0.028, parent=root)
    for sx in (-0.484, 0.484):
        create_box(f"EcoMedia_SideFin_{sx:.2f}", (0.012, 1.84, 0.036), Vector((sx, 0.0, 1.38)), mat_em, col_hub, bevel=0.003, parent=root)
    create_box("EcoMedia_FrontBezel", (0.86, 1.94, 0.018), Vector((0.0, -0.072, 1.38)), mat_bezel, col_hub, bevel=0.014, parent=root)
    # Power & 4G data conduit arm linking totem to right canopy column
    create_box("EcoMedia_ConduitArm", (0.82, 0.055, 0.055), Vector((-0.46, 0.46, 2.26)), mat_obs, col_hub, bevel=0.008, rot_euler=(0.0, 0.0, 0.56), parent=root)

    # 4 cycling high-brightness 3500-nit QLED portrait ad screen quads
    ad_files = [
        "ecomedia_ad_01_mobilis.png",
        "ecomedia_ad_02_yassir.png",
        "ecomedia_ad_03_ifri.png",
        "ecomedia_ad_04_bna.png",
    ]
    ad_quads = []
    for idx, af in enumerate(ad_files):
        mat_ad = make_pbr_mat(
            f"EcoMedia_AdMat_{idx}",
            emission_path=bundle_tex / af,
            emission_strength=1.45,
            roughness=0.10,
            coat_weight=0.90,
            coat_roughness=0.04,
        )
        q = create_front_screen_quad(f"EcoMedia_AdScreen_{idx}", 0.80, 1.28, Vector((0.0, -0.084, 1.36)), mat_ad, col_hub, parent=root)
        ad_quads.append(q)

    return {"root": root, "ad_quads": ad_quads}


def build_vehicle_clamps_and_cables(col_hub):
    """Build electromechanical wheel/stem clamps at BikeBay (-2.42) & ScooterBay (+2.38) + 3D charging cables."""
    mat_dark = make_pbr_mat("Bay_Dark", color=(0.10, 0.13, 0.17, 1.0), metallic=0.86, roughness=0.26)
    mat_steel = make_pbr_mat("Bay_Steel", color=(0.80, 0.84, 0.88, 1.0), metallic=0.92, roughness=0.20)
    mat_em = make_pbr_mat("Bay_LED_Em", color=(0.10, 0.90, 0.46, 1.0), emission_color=(0.10, 0.90, 0.46, 1.0), emission_strength=3.8)
    mat_cable = make_pbr_mat("Charging_Cable_Rubber", color=(0.06, 0.07, 0.09, 1.0), roughness=0.52)
    mat_plug = make_pbr_mat("Charging_Plug_LED", color=(0.15, 0.88, 0.52, 1.0), emission_color=(0.15, 0.88, 0.52, 1.0), emission_strength=3.2)

    clamps = {}
    for key, bx, bz in [("bike", -2.42, 0.14), ("scooter", 2.38, 0.14)]:
        create_box(f"{key}_DockPad", (0.56, 0.045, 1.20), t2b_s(bx, 0.33, bz + 0.10), mat_dark, col_hub, bevel=0.010)
        create_box(f"{key}_DockLED", (0.52, 0.014, 0.022), t2b_s(bx, 0.356, bz + 0.68), mat_em, col_hub, bevel=0.003)
        create_box(f"{key}_Stanchion", (0.18, 0.82, 0.18), t2b_s(bx, 0.72, bz - 0.44), mat_dark, col_hub, bevel=0.016)
        jaw_l = create_box(f"{key}_JawL", (0.055, 0.20, 0.24), t2b_s(bx - 0.14, 0.54, bz - 0.26), mat_steel, col_hub, bevel=0.008)
        jaw_r = create_box(f"{key}_JawR", (0.055, 0.20, 0.24), t2b_s(bx + 0.14, 0.54, bz - 0.26), mat_steel, col_hub, bevel=0.008)
        clamps[key] = (jaw_l, jaw_r, bx, bz)

    def make_cable(name, p0, p1, p2, p3, radius=0.011):
        cd = bpy.data.curves.new(name + "_C", type="CURVE")
        cd.dimensions = "3D"
        cd.bevel_depth = radius
        cd.bevel_resolution = 4
        sp = cd.splines.new("BEZIER")
        sp.bezier_points.add(1)
        bp0, bp1 = sp.bezier_points[0], sp.bezier_points[1]
        bp0.co = p0
        bp0.handle_left_type = "FREE"
        bp0.handle_right_type = "FREE"
        bp0.handle_left = p0
        bp0.handle_right = p1
        bp1.co = p3
        bp1.handle_left_type = "FREE"
        bp1.handle_right_type = "FREE"
        bp1.handle_left = p2
        bp1.handle_right = p3
        co = bpy.data.objects.new(name, cd)
        co.data.materials.append(mat_cable)
        link_obj(co, col_hub)
        # Plug connector tip at p3
        plug = create_cyl(name + "_Plug", radius * 2.1, 0.065, p3, mat_plug, col_hub, segs=12, rot_euler=(math.pi * 0.5, 0.0, 0.0))
        return co, plug

    cables = {
        "bike": make_cable(
            "Cable_Bike",
            t2b_s(-2.42, 0.78, -0.22),
            t2b_s(-2.42, 0.52, -0.05),
            t2b_s(-2.42, 0.58, 0.18),
            t2b_s(-2.42, 0.86, 0.24),
        ),
        "scooter": make_cable(
            "Cable_Scooter",
            t2b_s(2.38, 0.78, -0.22),
            t2b_s(2.38, 0.50, -0.02),
            t2b_s(2.38, 0.56, 0.16),
            t2b_s(2.38, 0.72, 0.22),
        ),
        "laptop": make_cable(
            "Cable_Laptop_220V",
            t2b_s(-0.22, 0.72, 0.155),
            t2b_s(-0.42, 0.45, 0.42),
            t2b_s(-0.74, 0.48, 0.58),
            t2b_s(-0.88, 0.99, 0.56),
            radius=0.008,
        ),
        "phone": make_cable(
            "Cable_Phone_USB",
            t2b_s(0.22, 0.92, 0.165),
            t2b_s(0.32, 0.72, 0.40),
            t2b_s(0.46, 0.82, 0.56),
            t2b_s(0.50, 1.18, 0.62),
            radius=0.006,
        ),
    }
    return clamps, cables


# ==============================================================================
# ANATOMICAL PROCEDURAL HUMAN POSE ENGINE (Works identically in Blender 4.2 & 5.3)
# Rocketbox Bip01 rest pose: Upright +Z, Facing -Y, Left +X, Right -X
# ==============================================================================
def set_bone_char_rot(arm_obj, bone_name: str, rotations: list, frame: int):
    """Rotate a Bip01 pose bone around character-world axes (X=pitch, Y=roll/abduct, Z=yaw)."""
    if arm_obj is None or bone_name not in arm_obj.pose.bones:
        return
    pb = arm_obj.pose.bones[bone_name]
    pb.rotation_mode = "QUATERNION"
    rest_m = pb.bone.matrix_local.to_3x3()
    rest_inv = rest_m.inverted()
    m_char = Matrix.Identity(3)
    for axis, deg in rotations:
        m_char = Matrix.Rotation(math.radians(deg), 3, axis) @ m_char
    m_local = rest_inv @ m_char @ rest_m
    pb.rotation_quaternion = m_local.to_quaternion()
    pb.keyframe_insert("rotation_quaternion", frame=frame)


def apply_human_pose(arm_obj, mode: str, frame: int, phase: float = 0.0):
    """Apply clean, natural human poses (ZERO A-pose/T-pose ever!)."""
    if arm_obj is None:
        return
    pelvis = arm_obj.pose.bones.get("Bip01 Pelvis")
    if pelvis:
        pelvis.location = (0.0, 0.0, 0.0)

    if mode == "idle":
        sway = math.sin(phase) * 2.0
        set_bone_char_rot(arm_obj, "Bip01 Spine", [("X", 2.0), ("Z", sway)], frame)
        set_bone_char_rot(arm_obj, "Bip01 Head", [("Z", -sway * 1.4), ("X", -2.0)], frame)
        # Arms cleanly relaxed down at sides with subtle natural elbow curve
        set_bone_char_rot(arm_obj, "Bip01 L UpperArm", [("Y", 48.0), ("X", -4.0)], frame)
        set_bone_char_rot(arm_obj, "Bip01 R UpperArm", [("Y", -48.0), ("X", -4.0)], frame)
        set_bone_char_rot(arm_obj, "Bip01 L Forearm", [("X", -10.0)], frame)
        set_bone_char_rot(arm_obj, "Bip01 R Forearm", [("X", -10.0)], frame)
        set_bone_char_rot(arm_obj, "Bip01 L Thigh", [("X", 0.0)], frame)
        set_bone_char_rot(arm_obj, "Bip01 R Thigh", [("X", 0.0)], frame)
        set_bone_char_rot(arm_obj, "Bip01 L Calf", [("X", 0.0)], frame)
        set_bone_char_rot(arm_obj, "Bip01 R Calf", [("X", 0.0)], frame)
        if pelvis:
            pelvis.keyframe_insert("location", frame=frame)

    elif mode == "walk":
        s = math.sin(phase)
        c = math.cos(phase)
        l_hip = s * 24.0
        r_hip = -s * 24.0
        l_knee = max(0.0, -c) * 34.0 + 4.0
        r_knee = max(0.0, c) * 34.0 + 4.0
        set_bone_char_rot(arm_obj, "Bip01 Spine", [("X", 4.0), ("Z", -s * 5.0)], frame)
        set_bone_char_rot(arm_obj, "Bip01 Head", [("Z", s * 3.0)], frame)
        set_bone_char_rot(arm_obj, "Bip01 L UpperArm", [("Y", 42.0), ("X", r_hip * 0.75)], frame)
        set_bone_char_rot(arm_obj, "Bip01 R UpperArm", [("Y", -42.0), ("X", l_hip * 0.75)], frame)
        set_bone_char_rot(arm_obj, "Bip01 L Forearm", [("X", -18.0 - max(0.0, -r_hip) * 0.4)], frame)
        set_bone_char_rot(arm_obj, "Bip01 R Forearm", [("X", -18.0 - max(0.0, -l_hip) * 0.4)], frame)
        set_bone_char_rot(arm_obj, "Bip01 L Thigh", [("X", l_hip)], frame)
        set_bone_char_rot(arm_obj, "Bip01 R Thigh", [("X", r_hip)], frame)
        set_bone_char_rot(arm_obj, "Bip01 L Calf", [("X", l_knee)], frame)
        set_bone_char_rot(arm_obj, "Bip01 R Calf", [("X", r_knee)], frame)
        if pelvis:
            pelvis.location = (0.0, 0.0, abs(s) * 0.025)
            pelvis.keyframe_insert("location", frame=frame)

    elif mode == "hold_bars":
        s = math.sin(phase)
        c = math.cos(phase)
        l_hip = s * 20.0
        r_hip = -s * 20.0
        set_bone_char_rot(arm_obj, "Bip01 Spine", [("X", 10.0)], frame)
        set_bone_char_rot(arm_obj, "Bip01 Head", [("X", 6.0)], frame)
        set_bone_char_rot(arm_obj, "Bip01 L UpperArm", [("Y", 36.0), ("X", -52.0)], frame)
        set_bone_char_rot(arm_obj, "Bip01 R UpperArm", [("Y", -36.0), ("X", -52.0)], frame)
        set_bone_char_rot(arm_obj, "Bip01 L Forearm", [("X", -28.0)], frame)
        set_bone_char_rot(arm_obj, "Bip01 R Forearm", [("X", -28.0)], frame)
        set_bone_char_rot(arm_obj, "Bip01 L Thigh", [("X", l_hip)], frame)
        set_bone_char_rot(arm_obj, "Bip01 R Thigh", [("X", r_hip)], frame)
        set_bone_char_rot(arm_obj, "Bip01 L Calf", [("X", max(0.0, -c) * 28.0 + 4.0)], frame)
        set_bone_char_rot(arm_obj, "Bip01 R Calf", [("X", max(0.0, c) * 28.0 + 4.0)], frame)
        if pelvis:
            pelvis.keyframe_insert("location", frame=frame)

    elif mode == "reach_right":
        set_bone_char_rot(arm_obj, "Bip01 Spine", [("X", 8.0), ("Z", -8.0)], frame)
        set_bone_char_rot(arm_obj, "Bip01 Head", [("X", 8.0)], frame)
        set_bone_char_rot(arm_obj, "Bip01 L UpperArm", [("Y", 44.0), ("X", -8.0)], frame)
        set_bone_char_rot(arm_obj, "Bip01 L Forearm", [("X", -16.0)], frame)
        set_bone_char_rot(arm_obj, "Bip01 R UpperArm", [("Y", -34.0), ("X", -74.0)], frame)
        set_bone_char_rot(arm_obj, "Bip01 R Forearm", [("X", -22.0)], frame)
        set_bone_char_rot(arm_obj, "Bip01 L Thigh", [("X", 0.0)], frame)
        set_bone_char_rot(arm_obj, "Bip01 R Thigh", [("X", 0.0)], frame)
        set_bone_char_rot(arm_obj, "Bip01 L Calf", [("X", 0.0)], frame)
        set_bone_char_rot(arm_obj, "Bip01 R Calf", [("X", 0.0)], frame)
        if pelvis:
            pelvis.keyframe_insert("location", frame=frame)

    elif mode == "phone_hold":
        sway = math.sin(phase) * 1.8
        set_bone_char_rot(arm_obj, "Bip01 Spine", [("X", 4.0), ("Z", sway)], frame)
        set_bone_char_rot(arm_obj, "Bip01 Head", [("X", 14.0)], frame)
        set_bone_char_rot(arm_obj, "Bip01 L UpperArm", [("Y", 48.0), ("X", -10.0)], frame)
        set_bone_char_rot(arm_obj, "Bip01 L Forearm", [("X", -14.0)], frame)
        set_bone_char_rot(arm_obj, "Bip01 R UpperArm", [("Y", -48.0), ("X", -28.0)], frame)
        set_bone_char_rot(arm_obj, "Bip01 R Forearm", [("X", -32.0), ("Z", 26.0)], frame)
        set_bone_char_rot(arm_obj, "Bip01 L Thigh", [("X", 0.0)], frame)
        set_bone_char_rot(arm_obj, "Bip01 R Thigh", [("X", 0.0)], frame)
        set_bone_char_rot(arm_obj, "Bip01 L Calf", [("X", 0.0)], frame)
        set_bone_char_rot(arm_obj, "Bip01 R Calf", [("X", 0.0)], frame)
        if pelvis:
            pelvis.keyframe_insert("location", frame=frame)

    elif mode == "sit_typing":
        typ = math.sin(phase * 3.0) * 4.0
        set_bone_char_rot(arm_obj, "Bip01 Spine", [("X", 10.0)], frame)
        set_bone_char_rot(arm_obj, "Bip01 Head", [("X", 16.0)], frame)
        set_bone_char_rot(arm_obj, "Bip01 L UpperArm", [("Y", 40.0), ("X", -46.0)], frame)
        set_bone_char_rot(arm_obj, "Bip01 R UpperArm", [("Y", -40.0), ("X", -46.0)], frame)
        set_bone_char_rot(arm_obj, "Bip01 L Forearm", [("X", -44.0 + typ)], frame)
        set_bone_char_rot(arm_obj, "Bip01 R Forearm", [("X", -44.0 - typ)], frame)
        set_bone_char_rot(arm_obj, "Bip01 L Thigh", [("X", -86.0)], frame)
        set_bone_char_rot(arm_obj, "Bip01 R Thigh", [("X", -86.0)], frame)
        set_bone_char_rot(arm_obj, "Bip01 L Calf", [("X", 86.0)], frame)
        set_bone_char_rot(arm_obj, "Bip01 R Calf", [("X", 86.0)], frame)
        if pelvis:
            # Lower hips cleanly onto the 0.47m oak stool (in pelvis bone local axes: X is world +Z!)
            rest_inv = pelvis.bone.matrix_local.to_3x3().inverted()
            pelvis.location = rest_inv @ Vector((0.0, 0.0, -0.36))
            pelvis.keyframe_insert("location", frame=frame)


def set_vis_kf(obj, frame, visible: bool):
    if obj is None:
        return
    obj.hide_render = not visible
    obj.hide_viewport = not visible
    obj.keyframe_insert(data_path="hide_render", frame=frame)
    obj.keyframe_insert(data_path="hide_viewport", frame=frame)


def ramp_z_for_station_z(sz):
    """Exact ground elevation matching ArchitecturalRamp & plaza floor in Blender Z."""
    if sz <= 1.75:
        return 0.31 + STATION_Z_OFF
    if sz >= 2.86:
        return -0.11 + STATION_Z_OFF
    u = (2.86 - sz) / (2.86 - 1.75)
    return lerp(-0.10, 0.31, u) + STATION_Z_OFF


def find_named_child(objs, prefix):
    for o in objs:
        if o.name == prefix or o.name.startswith(prefix):
            return o
    return None


def animate_vehicle_and_rider_chapter(
    veh_root,
    veh_objs,
    rider_root,
    rider_arm,
    clamp_pair,
    cable_pair,
    bay_x: float,
    start_f: int,
    end_f: int,
    approach_from_left: bool,
    fps: int,
    total_frames: int,
):
    """Choreograph parked showcase in Ch 1-3 -> full curved turning arrival up the ramp -> clamp lock -> plug-in -> parked charging!"""
    steer_pivot = find_named_child(veh_objs, "Steering_Pivot")
    wheel_f = find_named_child(veh_objs, "Wheel_Front")
    wheel_r = find_named_child(veh_objs, "Wheel_Rear")
    jaw_l, jaw_r, bx, bz = clamp_pair
    cable_obj, plug_obj = cable_pair

    dur = max(1, end_f - start_f)
    f_turn_end = start_f + int(dur * 0.24)
    f_ramp_end = start_f + int(dur * 0.44)
    f_lock_end = start_f + int(dur * 0.54)
    f_plug_start = start_f + int(dur * 0.70)
    f_plug_done = start_f + int(dur * 0.80)

    side_dir = -1.0 if approach_from_left else 1.0
    rider_side_x = bay_x + (-0.56 if approach_from_left else 0.56)
    parked_pos = t2b_s(bay_x, 0.31, 0.24)
    parked_rider = t2b_s(rider_side_x, 0.31, 0.32)
    parked_ryaw = math.radians(82.0 if approach_from_left else -82.0)

    # Park visibly in bay before chapter starts (Ch 1, 2, 3) so Overview looks rich and alive!
    for f_pre in (1, max(1, start_f - 2)):
        veh_root.location = parked_pos
        veh_root.rotation_euler = Euler((0.0, 0.0, 0.0), "XYZ")
        veh_root.keyframe_insert("location", frame=f_pre)
        veh_root.keyframe_insert("rotation_euler", frame=f_pre)
        rider_root.location = parked_rider
        rider_root.rotation_euler = Euler((0.0, 0.0, parked_ryaw), "XYZ")
        rider_root.keyframe_insert("location", frame=f_pre)
        rider_root.keyframe_insert("rotation_euler", frame=f_pre)
        apply_human_pose(rider_arm, "idle", f_pre, phase=f_pre * 0.05)

    # Sample curved turning arrival every 6 frames for smooth Ackermann steering, banking, wheel roll & stride-locked walk!
    wheel_rot = 0.0
    walk_dist = 0.0
    prev_pos = None
    for f in range(start_f, end_f + 1, 6):
        if f <= f_turn_end:
            u = smoothstep(start_f, f_turn_end, f)
            ang = lerp(0.0, math.pi * 0.5, u)
            sx = bay_x + side_dir * (2.45 * math.cos(ang))
            sz = 3.35 - 0.53 * math.sin(ang)
            yaw_three = lerp(side_dir * (-math.pi * 0.5), 0.0, u)
            steer_ang = -side_dir * math.sin(u * math.pi) * 0.46
            bank_roll = -side_dir * math.sin(u * math.pi) * 0.14
            pitch = 0.0
        elif f <= f_ramp_end:
            u = smoothstep(f_turn_end, f_ramp_end, f)
            sx = bay_x
            sz = lerp(2.82, 0.24, u)
            yaw_three = 0.0
            steer_ang = 0.0
            bank_roll = 0.0
            pitch = math.radians(18.0) if (1.72 < sz < 2.84) else 0.0
        else:
            sx = bay_x
            sz = 0.24
            yaw_three = 0.0
            steer_ang = 0.0
            bank_roll = 0.0
            pitch = 0.0

        z_bl = ramp_z_for_station_z(sz)
        pos_bl = Vector((sx, -sz, z_bl))
        if prev_pos is not None:
            ds = (pos_bl - prev_pos).length
            wheel_rot += ds / 0.28
            walk_dist += ds
        prev_pos = pos_bl.copy()

        veh_root.location = pos_bl
        veh_root.rotation_euler = Euler((pitch, bank_roll, yaw_three), "XYZ")
        veh_root.keyframe_insert("location", frame=f)
        veh_root.keyframe_insert("rotation_euler", frame=f)

        if steer_pivot is not None:
            steer_pivot.rotation_mode = "XYZ"
            steer_pivot.rotation_euler.z = steer_ang
            steer_pivot.keyframe_insert("rotation_euler", frame=f)
        if wheel_f is not None:
            wheel_f.rotation_mode = "XYZ"
            wheel_f.rotation_euler.x = -wheel_rot
            wheel_f.keyframe_insert("rotation_euler", frame=f)
        if wheel_r is not None:
            wheel_r.rotation_mode = "XYZ"
            wheel_r.rotation_euler.x = -wheel_rot
            wheel_r.keyframe_insert("rotation_euler", frame=f)

        if f <= f_ramp_end:
            rx = sx + (-0.56 if approach_from_left else 0.56)
            rz = sz + 0.14
            ryaw = yaw_three + math.pi
            pose_mode = "hold_bars"
            pose_phase = walk_dist / 0.55 * math.pi
        elif f_plug_start <= f <= f_plug_done:
            rx = rider_side_x
            rz = 0.32
            ryaw = parked_ryaw
            pose_mode = "reach_right"
            pose_phase = 0.0
        else:
            rx = rider_side_x
            rz = 0.32
            ryaw = parked_ryaw
            pose_mode = "phone_hold" if f < f_plug_start else "idle"
            pose_phase = (f - start_f) * 0.06

        rider_root.location = Vector((rx, -rz, ramp_z_for_station_z(rz)))
        rider_root.rotation_euler = Euler((0.0, 0.0, ryaw), "XYZ")
        rider_root.keyframe_insert("location", frame=f)
        rider_root.keyframe_insert("rotation_euler", frame=f)
        apply_human_pose(rider_arm, pose_mode, f, phase=pose_phase)

    # Stay cleanly parked & idle through finale (Ch 9)
    apply_human_pose(rider_arm, "idle", total_frames, phase=total_frames * 0.05)

    # Electromechanical clamps: locked in Ch 1-3, open at start of arrival, snap shut at f_lock_end!
    for f, offset in [(1, 0.075), (max(1, start_f - 2), 0.075), (start_f, 0.16), (f_ramp_end, 0.16), (f_lock_end, 0.075), (total_frames, 0.075)]:
        jaw_l.location = t2b_s(bx - offset, 0.54, bz - 0.26)
        jaw_r.location = t2b_s(bx + offset, 0.54, bz - 0.26)
        jaw_l.keyframe_insert("location", frame=f)
        jaw_r.keyframe_insert("location", frame=f)

    # Charging cable & plug visibility: connected in overview, unplugged during arrival, plugged in at f_plug_start!
    set_vis_kf(cable_obj, 1, True)
    set_vis_kf(plug_obj, 1, True)
    set_vis_kf(cable_obj, start_f, False)
    set_vis_kf(plug_obj, start_f, False)
    set_vis_kf(cable_obj, f_plug_start, True)
    set_vis_kf(plug_obj, f_plug_start, True)
    set_vis_kf(cable_obj, total_frames, True)
    set_vis_kf(plug_obj, total_frames, True)


# ==============================================================================
# MASTER TIMELINE & CAMERA CHOREOGRAPHY (ALL 9 CHAPTERS)
# ==============================================================================
# Exact cinematic multi-shot camera paths per chapter (Three.js world coords, converted via t2b_w)
CHAPTER_CAM_TRACKS = [
    # 01_overview — Grand sweeping crane across the sunlit Algerian courtyard
    [
        ((-4.8, 3.35, 11.9), (-0.2, 0.90, -0.25), 34.0),
        ((0.35, 2.20, 10.9), (0.05, 0.88, -0.25), 36.0),
        ((4.3, 2.50, 10.4), (0.25, 0.85, -0.20), 35.0),
    ],
    # 02_solar — High glide over gleaming monocrystalline PV panels -> wide cutaway reveal of MPPT/LiFePO4 & underground conduits
    [
        ((3.4, 4.10, 5.25), (0.0, 2.25, -0.15), 35.0),
        ((1.35, 1.55, 5.10), (0.0, 0.65, -0.20), 34.0),
        ((-1.25, 1.35, 5.25), (0.0, 0.45, -0.20), 34.0),
    ],
    # 03_kiosk — Macro push-in and parallax arc on 3-in-1 DZD Cash / Card / NFC terminal & live OLED screen
    [
        ((1.55, 1.32, 4.75), (0.0, 0.68, -0.10), 42.0),
        ((0.12, 0.86, 2.38), (0.0, 0.44, -0.10), 46.0),
        ((-0.58, 0.72, 2.60), (-0.02, 0.36, -0.10), 45.0),
    ],
    # 04_bike — Low-angle ramp tracking -> wheel lock close-up -> rider manual plug-in
    [
        ((-4.25, 1.10, 5.40), (-2.42, 0.06, 0.90), 38.0),
        ((-1.32, 1.06, 3.72), (-2.42, 0.14, 0.24), 42.0),
        ((-0.90, 1.22, 4.10), (-2.25, 0.20, 0.24), 40.0),
    ],
    # 05_scooter — Right-wing tracking of turning e-scooter -> stem clamp lock -> manual plug-in
    [
        ((4.25, 1.10, 5.40), (2.38, 0.06, 0.90), 38.0),
        ((1.32, 1.06, 3.72), (2.38, 0.14, 0.24), 42.0),
        ((0.92, 1.22, 4.10), (2.20, 0.20, 0.24), 40.0),
    ],
    # 06_laptop — Intimate shaded oak desk glide, DZD cash payment & 220V Schuko flap opening
    [
        ((-2.15, 1.12, 4.15), (-0.80, 0.22, 0.55), 42.0),
        ((-0.58, 0.80, 2.85), (-0.52, 0.14, 0.35), 46.0),
        ((-1.65, 0.98, 3.35), (-0.92, 0.22, 0.66), 44.0),
    ],
    # 07_phone — Front USB-C PD 30W plug-in sweep -> Power Bank glass door opening by handle & extraction
    [
        ((1.28, 0.88, 3.25), (0.35, 0.20, 0.35), 44.0),
        ((3.95, 1.08, 3.45), (3.72, 0.26, -0.05), 44.0),
        ((3.10, 0.92, 3.05), (3.65, 0.28, 0.12), 45.0),
    ],
    # 08_ecomedia — Architectural orbit around right-wing EcoMedia™ 75" DOOH solar ad monolith
    [
        ((5.60, 1.12, 4.75), (4.84, 0.34, 0.54), 42.0),
        ((4.26, 0.62, 3.15), (4.86, 0.26, 0.56), 46.0),
        ((3.55, 0.94, 3.95), (4.72, 0.32, 0.52), 42.0),
    ],
    # 09_business — Grand golden-hour crane pull-back revealing the entire thriving Algerian courtyard
    [
        ((1.20, 1.50, 6.60), (0.20, 0.76, -0.10), 36.0),
        ((-1.55, 3.20, 12.10), (0.10, 0.90, -0.20), 34.0),
    ],
]


def setup_cinema_camera(chapters, col_cam):
    cam_data = bpy.data.cameras.new("Cinema_Camera")
    cam_data.clip_start = 0.05
    cam_data.clip_end = 250.0
    cam_data.sensor_width = 36.0
    cam_data.dof.use_dof = True
    cam_data.dof.aperture_fstop = 4.5
    cam_obj = bpy.data.objects.new("Cinema_Camera", cam_data)
    link_obj(cam_obj, col_cam)
    bpy.context.scene.camera = cam_obj

    target_obj = create_empty("Cinema_Cam_Target", t2b_w(0, 0.85, -0.2), col_cam)
    cam_data.dof.focus_object = target_obj

    trk = cam_obj.constraints.new(type="TRACK_TO")
    trk.target = target_obj
    trk.track_axis = "TRACK_NEGATIVE_Z"
    trk.up_axis = "UP_Y"

    # Keyframe camera & target cleanly per chapter (constant jump at chapter cut, smooth ease inside chapter)
    for ch in chapters:
        idx = ch["idx"]
        sf = ch["start_frame"]
        ef = ch["end_frame"]
        track = CHAPTER_CAM_TRACKS[idx]
        n_pts = len(track)
        for k, (pos_w, tgt_w, lens_mm) in enumerate(track):
            u = k / max(1, n_pts - 1)
            f = int(round(lerp(sf, ef, u)))
            cam_obj.location = t2b_w(*pos_w)
            target_obj.location = t2b_w(*tgt_w)
            cam_data.lens = lens_mm
            cam_obj.keyframe_insert("location", frame=f)
            target_obj.keyframe_insert("location", frame=f)
            cam_data.keyframe_insert("lens", frame=f)

    # Set clean Bezier easing inside chapters and crisp cuts at chapter boundaries
    chapter_ends = {ch["end_frame"] for ch in chapters}
    for anim_owner in (cam_obj, target_obj, cam_data):
        ad = anim_owner.animation_data
        if not ad or not ad.action:
            continue
        fcurves = getattr(ad.action, "fcurves", None)
        if fcurves is None:
            continue
        for fc in fcurves:
            for kp in fc.keyframe_points:
                f_int = int(round(kp.co.x))
                if f_int in chapter_ends:
                    kp.interpolation = "CONSTANT"
                else:
                    kp.interpolation = "BEZIER"
                    kp.handle_left_type = "AUTO_CLAMPED"
                    kp.handle_right_type = "AUTO_CLAMPED"

    return cam_obj, target_obj


def build_entire_cinematic_scene(bundle_dir: Path, hdri_path=None):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    _IMG_CACHE.clear()

    manifest = json.loads((bundle_dir / "manifest.json").read_text(encoding="utf-8"))
    chapters = manifest["chapters"]
    fps = int(manifest["fps"])
    total_frames = int(manifest["total_frames"])

    bpy.context.scene.frame_start = 1
    bpy.context.scene.frame_end = total_frames
    bpy.context.scene.render.fps = fps

    bundle_models = bundle_dir / "bundle_models"
    bundle_tex = bundle_dir / "bundle_textures"
    bundle_pbr = bundle_dir / "bundle_pbr"

    col_env = get_or_create_col("01_Algerian_Neighborhood")
    col_hub = get_or_create_col("02_EcoCharge_Hub")
    col_xray = get_or_create_col("03_Internal_Electronics")
    col_actors = get_or_create_col("04_Actors_And_Vehicles")
    col_lights = get_or_create_col("05_Lights_And_Camera")

    print("[SCENE] Importing neighborhood, trees, and ECOCHARGE pavilion...", flush=True)
    import_glb_under_root(bundle_models / "algerian_neighborhood.glb", "Neighborhood_Root", col_env, location=(0, 0, 0))
    trees_root, _ = import_glb_under_root(bundle_models / "algerian_trees.glb", "Trees_Root", col_env, location=(0, 0, 0))
    station_root, station_objs = import_glb_under_root(
        bundle_models / "station.glb", "Station_Root", col_hub, location=(0.0, 0.0, STATION_Z_OFF)
    )

    # Hide legacy blocky kiosk outlets & static locker door/PB0 so our animated hero parts shine with zero clipping
    hide_prefixes = (
        "Kiosk_Schuko_", "Kiosk_USB_", "Kiosk_Outlet_",
        "Locker_Glass_Door", "Locker_Door_Rail", "Locker_Door_Handle",
        "PowerBank_Unit_0", "PowerBank_Cap_0", "PowerBank_LED_0_",
    )
    canopy_lift_objs = []
    xray_shell_objs = []
    for o in station_objs:
        if any(o.name.startswith(p) for p in hide_prefixes):
            o.hide_render = True
            o.hide_viewport = True
        if o.name.startswith(("Canopy_Roof", "Canopy_Fascia", "Canopy_Neon", "Canopy_Downlight", "Station_SolarArray", "Solar_")):
            if o.parent and o.parent.name in ("Station_Canopy", "Station_Root"):
                canopy_lift_objs.append((o, o.location.copy()))
        if o.name.startswith(("Kiosk_FrontDoor", "Kiosk_Shell_", "Kiosk_Screen_", "Kiosk_OLED_", "Plinth_Concrete", "Plinth_SubTray")):
            xray_shell_objs.append(o)

    print("[SCENE] Building upgraded courtyard, ramps, steps, kiosk ports, X-Ray core, locker & EcoMedia™...", flush=True)
    build_ground_and_plaza(bundle_tex, bundle_pbr, col_env)
    build_refined_deck_steps_and_ramps(bundle_tex, bundle_pbr, col_hub)
    kiosk_rig = build_hero_kiosk_ports_and_screens(bundle_tex, col_hub)
    xray_orbs = build_xray_internal_electronics(col_xray)
    locker_rig = build_hero_powerbank_locker_door(bundle_tex, col_hub)
    build_oak_laptop_desk(col_hub)
    ecomedia_rig = build_ecomedia_totem(bundle_tex, bundle_pbr, col_hub)
    clamps, cables = build_vehicle_clamps_and_cables(col_hub)

    print("[SCENE] Importing articulated e-bike, e-scooter & 4 rigged Rocketbox commuters...", flush=True)
    ebike_root, ebike_objs = import_glb_under_root(bundle_models / "ebike.glb", "Hero_EBike", col_actors, location=t2b_s(-2.42, 0.31, 0.24))
    escooter_root, escooter_objs = import_glb_under_root(bundle_models / "escooter.glb", "Hero_EScooter", col_actors, location=t2b_s(2.38, 0.31, 0.24))

    def spawn_commuter(glb_name, root_name, loc):
        r, objs = import_glb_under_root(bundle_models / glb_name, root_name, col_actors, location=loc)
        # Strip leftover glTF bone-shape Icosphere helper meshes!
        kept = []
        for o in objs:
            if "icosphere" in o.name.lower():
                bpy.data.objects.remove(o, do_unlink=True)
            else:
                kept.append(o)
        arm = next((o for o in kept if o.type == "ARMATURE"), None)
        return r, arm, kept

    bike_rider_r, bike_rider_arm, _ = spawn_commuter("Male_Adult_04.glb", "Commuter_Bike", t2b_s(-3.00, 0.31, 0.32))
    scooter_rider_r, scooter_rider_arm, _ = spawn_commuter("Female_Adult_06.glb", "Commuter_Scooter", t2b_s(2.94, 0.31, 0.32))
    laptop_user_r, laptop_user_arm, _ = spawn_commuter("Male_Adult_08.glb", "Commuter_Laptop", t2b_s(-0.92, 0.31, 0.66))
    phone_user_r, phone_user_arm, _ = spawn_commuter("Female_Adult_14.glb", "Commuter_Phone", t2b_s(0.68, 0.31, 0.72))

    # Upgrade all materials & set up physical Nishita sunlight (or baked 32-bit EXR HDRI for EEVEE-Next!)
    upgrade_imported_materials(bundle_pbr)
    setup_world_and_lighting(col_lights, hdri_path=hdri_path)

    # ==========================================================================
    # ANIMATE ALL 9 CHAPTERS SYNCHRONIZED TO EXACT AUDIO TIMESTAMPS
    # ==========================================================================
    ch0, ch1, ch2, ch3, ch4, ch5, ch6, ch7, ch8 = chapters

    # 0. Subtle Mediterranean breeze sway on palm/citrus trees across whole film
    for f in range(1, total_frames + 1, 24):
        sway = math.sin(f * 0.045) * math.radians(0.55)
        trees_root.rotation_euler = (sway * 0.6, sway, 0.0)
        trees_root.keyframe_insert("rotation_euler", frame=f)

    # 1. Chapter 2 (02_solar): X-Ray cutaway reveal of internal electronics & underground conduits + canopy lift
    x_sf, x_ef = ch1["start_frame"], ch1["end_frame"]
    for o in col_xray.objects:
        set_vis_kf(o, 1, False)
        set_vis_kf(o, x_sf, True)
        set_vis_kf(o, x_ef + 1, False)
    # Hide front kiosk door, custom OLED screens, payment plates & plinth cover during Ch 2 X-Ray so glowing internal electronics shine!
    xray_hide_extra = [
        o for o in col_hub.objects
        if o.name.startswith(("Pay_", "Hero_Schuko_", "Hero_USB_", "Honed_Basalt_Surface"))
    ]
    for o in xray_shell_objs + xray_hide_extra:
        set_vis_kf(o, 1, True)
        set_vis_kf(o, x_sf + 16, False)
        set_vis_kf(o, x_ef, True)
    # Gentle canopy lift during Ch 2
    for o, base_loc in canopy_lift_objs:
        o.location = base_loc
        o.keyframe_insert("location", frame=x_sf)
        o.location = base_loc + Vector((0.0, 0.0, 0.42))
        o.keyframe_insert("location", frame=x_sf + 36)
        o.keyframe_insert("location", frame=x_ef - 24)
        o.location = base_loc
        o.keyframe_insert("location", frame=x_ef)
    # Animate glowing energy orbs flowing Solar -> MPPT -> LiFePO4 -> Underground Conduits
    for f in range(x_sf, x_ef + 1, 6):
        u_base = (f - x_sf) / 36.0
        for oi, orb in enumerate(xray_orbs):
            u = (u_base + oi / len(xray_orbs)) % 1.0
            if oi < 4:
                orb.location = t2b_s(-0.18 if oi % 2 == 0 else 0.18, lerp(3.45, 2.38, u), -0.22)
            elif oi < 8:
                orb.location = t2b_s(lerp(0.0, -3.5, u), 0.15, -0.18)
            else:
                orb.location = t2b_s(lerp(0.0, 4.6, u), 0.15, -0.18)
            orb.keyframe_insert("location", frame=f)

    # 2. Chapter 3 (03_kiosk): 3-in-1 Payment (DZD Banknote insert -> Card slide -> OLED idle -> scanning -> PAIEMENT ACCEPTÉ)
    k_sf, k_ef = ch2["start_frame"], ch2["end_frame"]
    k_scan = k_sf + int((k_ef - k_sf) * 0.34)
    k_ok = k_sf + int((k_ef - k_sf) * 0.56)
    for scr_k, scr_o in kiosk_rig["screens"].items():
        set_vis_kf(scr_o, 1, scr_k == "idle")
        set_vis_kf(scr_o, x_sf + 16, False)            # Hide OLED during Ch 2 X-Ray!
        set_vis_kf(scr_o, x_ef, scr_k == "idle")       # Restore before Ch 3!
        set_vis_kf(scr_o, k_scan, scr_k == "scanning")
        set_vis_kf(scr_o, k_ok, scr_k == "approved")
        set_vis_kf(scr_o, k_ef + 1, scr_k == "idle")
    # Animate 1000 DA Banknote feeding into cash acceptor & gold card into TPE slot
    bn = kiosk_rig["banknote"]
    pc = kiosk_rig["pay_card"]
    set_vis_kf(bn, 1, False)
    set_vis_kf(bn, k_sf + 12, True)
    bn.location = t2b_s(-0.25, 1.15, 0.32)
    bn.keyframe_insert("location", frame=k_sf + 12)
    bn.location = t2b_s(-0.25, 1.15, 0.175)
    bn.keyframe_insert("location", frame=k_scan)
    set_vis_kf(bn, k_scan + 8, False)

    set_vis_kf(pc, 1, False)
    set_vis_kf(pc, k_scan, True)
    pc.location = t2b_s(0.0, 1.10, 0.30)
    pc.keyframe_insert("location", frame=k_scan)
    pc.location = t2b_s(0.0, 1.10, 0.182)
    pc.keyframe_insert("location", frame=k_ok)
    set_vis_kf(pc, k_ok + 18, False)

    # 3. Chapter 4 (04_bike): Articulated E-Bike Turning Arrival, Ramp Climb, Wheel Lock & Manual Plug-In
    animate_vehicle_and_rider_chapter(
        ebike_root, ebike_objs, bike_rider_r, bike_rider_arm,
        clamps["bike"], cables["bike"], -2.42, ch3["start_frame"], ch3["end_frame"], True, fps, total_frames,
    )

    # 4. Chapter 5 (05_scooter): Articulated E-Scooter Turning Arrival, Ramp Climb, Stem Clamp & Manual Plug-In
    animate_vehicle_and_rider_chapter(
        escooter_root, escooter_objs, scooter_rider_r, scooter_rider_arm,
        clamps["scooter"], cables["scooter"], 2.38, ch4["start_frame"], ch4["end_frame"], False, fps, total_frames,
    )

    # 5. Chapter 6 (06_laptop): Shaded Oak Workspace, Hinged IP54 Schuko 220V Flap Flip-Up & Charger Plug-In
    l_sf, l_ef = ch5["start_frame"], ch5["end_frame"]
    l_plug = l_sf + int((l_ef - l_sf) * 0.32)
    flap = kiosk_rig["schuko_flap_pivot"]
    flap.rotation_euler = (0.0, 0.0, 0.0)
    flap.keyframe_insert("rotation_euler", frame=1)
    flap.keyframe_insert("rotation_euler", frame=l_plug - 14)
    flap.rotation_euler = (math.radians(104.0), 0.0, 0.0)
    flap.keyframe_insert("rotation_euler", frame=l_plug)
    flap.keyframe_insert("rotation_euler", frame=total_frames)
    set_vis_kf(cables["laptop"][0], 1, False)
    set_vis_kf(cables["laptop"][1], 1, False)
    set_vis_kf(cables["laptop"][0], l_plug, True)
    set_vis_kf(cables["laptop"][1], l_plug, True)

    # Seat Laptop commuter cleanly on the oak stool facing the laptop (rot_z = 164° faces +Y desk!)
    laptop_user_r.location = t2b_s(-0.92, 0.31, 0.66)
    laptop_user_r.rotation_euler = Euler((0.0, 0.0, math.radians(164.0)), "XYZ")
    laptop_user_r.keyframe_insert("location", frame=1)
    laptop_user_r.keyframe_insert("rotation_euler", frame=1)
    for f_lt in range(1, total_frames + 1, 24):
        apply_human_pose(laptop_user_arm, "sit_typing", f_lt, phase=f_lt * 0.12)

    # 6. Chapter 7 (07_phone): USB-C PD 30W Front Plug-In + Hinged Glass Power Bank Door Opening & Battery Extraction!
    p_sf, p_ef = ch6["start_frame"], ch6["end_frame"]
    p_mid = p_sf + int((p_ef - p_sf) * 0.42)
    p_door_open = p_sf + int((p_ef - p_sf) * 0.56)
    p_pb_out = p_sf + int((p_ef - p_sf) * 0.70)
    p_door_close = p_sf + int((p_ef - p_sf) * 0.90)

    set_vis_kf(cables["phone"][0], 1, False)
    set_vis_kf(cables["phone"][1], 1, False)
    set_vis_kf(cables["phone"][0], p_sf + 18, True)
    set_vis_kf(cables["phone"][1], p_sf + 18, True)
    set_vis_kf(cables["phone"][0], p_mid, False)
    set_vis_kf(cables["phone"][1], p_mid, False)

    # Phone commuter stands neatly to right of kiosk (clear of Ch 3 macro view!), walks to Power Bank locker in Ch 7!
    phone_user_r.location = t2b_s(0.95, 0.31, 0.85)
    phone_user_r.rotation_euler = Euler((0.0, 0.0, math.radians(145.0)), "XYZ")
    phone_user_r.keyframe_insert("location", frame=1)
    phone_user_r.keyframe_insert("rotation_euler", frame=1)
    phone_user_r.keyframe_insert("location", frame=p_sf)
    phone_user_r.keyframe_insert("rotation_euler", frame=p_sf)
    # Step closer to USB-C port at start of Ch 7
    phone_user_r.location = t2b_s(0.58, 0.31, 0.68)
    phone_user_r.rotation_euler = Euler((0.0, 0.0, math.radians(152.0)), "XYZ")
    phone_user_r.keyframe_insert("location", frame=p_sf + 16)
    phone_user_r.keyframe_insert("rotation_euler", frame=p_sf + 16)
    phone_user_r.keyframe_insert("location", frame=p_mid - 16)
    phone_user_r.keyframe_insert("rotation_euler", frame=p_mid - 16)
    # Walk smoothly across to Power Bank locker door (x = 3.78, z = 0.62)
    walk_start_f = p_mid - 16
    walk_end_f = p_door_open - 8
    for f_w in range(walk_start_f, walk_end_f + 1, 6):
        u = smoothstep(walk_start_f, walk_end_f, f_w)
        px_w = lerp(0.58, 3.78, u)
        pz_w = lerp(0.68, 0.62, u)
        phone_user_r.location = t2b_s(px_w, 0.31, pz_w)
        phone_user_r.rotation_euler = Euler((0.0, 0.0, math.radians(lerp(90.0, 175.0, smoothstep(0.75, 1.0, u)))), "XYZ")
        phone_user_r.keyframe_insert("location", frame=f_w)
        phone_user_r.keyframe_insert("rotation_euler", frame=f_w)
        apply_human_pose(phone_user_arm, "walk", f_w, phase=u * 6.0 * math.pi)

    # Poses for phone user before walk (holding phone), during door pull (reach_right!), and idle after
    for f_ph in range(1, walk_start_f, 36):
        apply_human_pose(phone_user_arm, "phone_hold", f_ph, phase=f_ph * 0.05)
    apply_human_pose(phone_user_arm, "reach_right", p_door_open - 4, phase=0.0)
    apply_human_pose(phone_user_arm, "reach_right", p_pb_out, phase=0.0)
    apply_human_pose(phone_user_arm, "phone_hold", p_door_close, phase=0.0)
    apply_human_pose(phone_user_arm, "phone_hold", total_frames, phase=1.5)

    # Hinged tempered-glass Power Bank locker door swings open 72° smoothly, Power Bank #1 extracts!
    dpiv = locker_rig["door_pivot"]
    pb1 = locker_rig["pb1"]
    pb_home = locker_rig["pb_home"]
    dpiv.rotation_euler = (0.0, 0.0, 0.0)
    dpiv.keyframe_insert("rotation_euler", frame=1)
    dpiv.keyframe_insert("rotation_euler", frame=p_mid)
    dpiv.rotation_euler = (0.0, 0.0, math.radians(-74.0))
    dpiv.keyframe_insert("rotation_euler", frame=p_door_open)
    dpiv.keyframe_insert("rotation_euler", frame=p_pb_out + 24)
    dpiv.rotation_euler = (0.0, 0.0, 0.0)
    dpiv.keyframe_insert("rotation_euler", frame=p_door_close)

    pb1.location = pb_home
    pb1.keyframe_insert("location", frame=1)
    pb1.keyframe_insert("location", frame=p_door_open)
    pb1.location = pb_home + Vector((0.08, -0.44, -0.08))
    pb1.keyframe_insert("location", frame=p_pb_out)
    pb1.keyframe_insert("location", frame=p_door_close)

    # 7. Chapter 8 (08_ecomedia): Cycle live across all 4 EcoMedia™ 75" Algerian sponsor ad posters!
    e_sf, e_ef = ch7["start_frame"], ch7["end_frame"]
    e_span = max(1, e_ef - e_sf)
    ad_quads = ecomedia_rig["ad_quads"]
    for idx, q in enumerate(ad_quads):
        set_vis_kf(q, 1, idx == 0)
    for slot in range(4):
        f_slot = e_sf + int(slot * e_span / 4.0)
        for idx, q in enumerate(ad_quads):
            set_vis_kf(q, f_slot, idx == slot)
    # Keep hero Mobilis 5G poster visible for finale Ch 9
    for idx, q in enumerate(ad_quads):
        set_vis_kf(q, ch8["start_frame"], idx == 0)

    # 8. Setup multi-shot Cinema Camera & Depth-of-Field Target across all 9 chapters
    setup_cinema_camera(chapters, col_lights)
    print(f"[SCENE] Complete! 9 chapters, {total_frames} frames @ {fps} fps ready.", flush=True)
    return manifest


# ==============================================================================
# ENTRY POINT (PREVIEW / BENCHMARK / FULL RENDER)
# ==============================================================================
def parse_args():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--bundle", required=True)
    ap.add_argument("--out-dir", default="frames")
    ap.add_argument("--engine", choices=["eevee", "cycles"], default="eevee")
    ap.add_argument("--preview-chapters", action="store_true")
    ap.add_argument("--benchmark", action="store_true")
    ap.add_argument("--full-render", action="store_true")
    ap.add_argument("--samples", type=int, default=20)
    ap.add_argument("--width", type=int, default=1920)
    ap.add_argument("--height", type=int, default=1080)
    ap.add_argument("--frame-step", type=int, default=1)
    ap.add_argument("--start-frame", type=int, default=1)
    ap.add_argument("--end-frame", type=int, default=0)
    return ap.parse_args(argv)


def main():
    args = parse_args()
    bundle_dir = Path(args.bundle).resolve()
    out_dir = Path(args.out_dir).resolve()
    out_dir.mkdir(parents=True, exist_ok=True)

    hdri_path = None
    if args.engine == "eevee" and not args.preview_chapters:
        hdri_path = bake_nishita_sky_hdri(out_dir / "algiers_nishita_sky.exr")

    manifest = build_entire_cinematic_scene(bundle_dir, hdri_path=hdri_path)
    chapters = manifest["chapters"]
    total_frames = int(manifest["total_frames"])
    fps = int(manifest["fps"])

    if args.preview_chapters:
        configure_cycles_render(samples=4, width=640, height=360, fps=fps, motion_blur=False)
        for ch in chapters:
            frac = {0: 0.45, 1: 0.55, 2: 0.65, 3: 0.45, 4: 0.45, 5: 0.55, 6: 0.72, 7: 0.35, 8: 0.70}.get(ch["idx"], 0.5)
            f = int(round(lerp(ch["start_frame"], ch["end_frame"], frac)))
            bpy.context.scene.frame_set(f)
            out_img = out_dir / f"preview_ch{ch['idx'] + 1:02d}_{ch['slug']}.jpg"
            bpy.context.scene.render.filepath = str(out_img)
            t0 = time.time()
            bpy.ops.render.render(write_still=True)
            print(f"[PREVIEW] Ch {ch['idx']+1}/9 (f={f}) -> {out_img.name} ({time.time()-t0:.2f}s)", flush=True)
        return

    if args.benchmark:
        scene = bpy.context.scene
        if args.engine == "eevee":
            dev = configure_eevee_next_render(samples=args.samples, width=args.width, height=args.height, fps=fps, motion_blur=False)
            # Measure contiguous persistent-VRAM render(animation=True) across 15 frames!
            stamps = [time.time()]

            def _on_post(_sc, _dg=None):
                stamps.append(time.time())
                n = len(stamps) - 1
                dt = stamps[-1] - stamps[-2]
                print(f"[ANIM_BENCH] frame {n}/15 (f={_sc.frame_current}) -> {dt:.3f}s", flush=True)

            bpy.app.handlers.render_post.append(_on_post)
            scene.frame_start = 300
            scene.frame_end = 314
            scene.frame_step = 1
            scene.render.use_overwrite = True
            scene.render.use_placeholder = False
            scene.render.filepath = str(out_dir / "_anim_bench_#####")
            bpy.ops.render.render(animation=True)
            bpy.app.handlers.render_post.remove(_on_post)

            per_f = [stamps[i] - stamps[i - 1] for i in range(1, len(stamps))]
            steady_list = per_f[2:] if len(per_f) > 3 else per_f[1:]
            steady = sum(steady_list) / max(1, len(steady_list))
            n_frames = len(range(1, total_frames + 1, max(1, args.frame_step)))
            est_min = (steady * n_frames) / 60.0
            res = {
                "engine": "eevee_anim",
                "device": dev,
                "width": args.width,
                "height": args.height,
                "samples": args.samples,
                "frame_step": args.frame_step,
                "first_frame_s": round(per_f[0], 3) if per_f else 0.0,
                "steady_spf": round(steady, 3),
                "est_full_minutes": round(est_min, 1),
                "total_frames": n_frames,
            }
            (out_dir / "benchmark.json").write_text(json.dumps(res, indent=2), encoding="utf-8")
            print("[BENCH_RESULT]", json.dumps(res), flush=True)
            return

        dev = configure_cycles_render(samples=args.samples, width=args.width, height=args.height, fps=fps, motion_blur=False)
        stamps = [time.time()]

        def _on_cyc_post(_sc, _dg=None):
            stamps.append(time.time())
            n = len(stamps) - 1
            dt = stamps[-1] - stamps[-2]
            print(f"[CYC_BENCH] frame {n}/5 (f={_sc.frame_current}) -> {dt:.3f}s", flush=True)

        bpy.app.handlers.render_post.append(_on_cyc_post)
        scene.frame_start = 300
        scene.frame_end = 324
        scene.frame_step = 6
        scene.render.use_overwrite = True
        scene.render.use_placeholder = False
        scene.render.filepath = str(out_dir / "_cyc_bench_#####")
        bpy.ops.render.render(animation=True)
        bpy.app.handlers.render_post.remove(_on_cyc_post)

        per_f = [stamps[i] - stamps[i - 1] for i in range(1, len(stamps))]
        steady_list = per_f[1:] if len(per_f) > 1 else per_f
        steady = sum(steady_list) / max(1, len(steady_list))
        n_frames = len(range(1, total_frames + 1, max(1, args.frame_step)))
        est_min = (steady * n_frames) / 60.0
        res = {
            "engine": "cycles_anim",
            "device": dev,
            "width": args.width,
            "height": args.height,
            "samples": args.samples,
            "frame_step": args.frame_step,
            "first_frame_s": round(per_f[0], 3) if per_f else 0.0,
            "steady_spf": round(steady, 3),
            "est_full_minutes": round(est_min, 1),
            "total_frames": n_frames,
        }
        (out_dir / "benchmark.json").write_text(json.dumps(res, indent=2), encoding="utf-8")
        print("[BENCH_RESULT]", json.dumps(res), flush=True)
        return

    if args.full_render:
        scene = bpy.context.scene
        if args.engine == "eevee":
            configure_eevee_next_render(samples=args.samples, width=args.width, height=args.height, fps=fps, motion_blur=False)
        else:
            configure_cycles_render(samples=args.samples, width=args.width, height=args.height, fps=fps, motion_blur=False)
        sf = max(1, args.start_frame)
        ef = total_frames if args.end_frame <= 0 else min(total_frames, args.end_frame)
        step = max(1, args.frame_step)
        total_todo = len(range(sf, ef + 1, step))
        t_all = time.time()
        state = {"count": 0}

        def _on_render_post(_sc, _dg=None):
            state["count"] += 1
            c = state["count"]
            if c % 100 == 0 or _sc.frame_current >= ef:
                elapsed = time.time() - t_all
                spf = elapsed / max(1, c)
                rem = max(0, total_todo - c) * spf / 60.0
                pct = (_sc.frame_current - sf + 1) / max(1, ef - sf + 1) * 100.0
                print(
                    f"[RENDER] frame {_sc.frame_current}/{ef} ({pct:.1f}%) | {spf:.3f}s/f | elapsed {elapsed/60:.1f}m | ETA {rem:.1f}m",
                    flush=True,
                )

        bpy.app.handlers.render_post.append(_on_render_post)
        scene.frame_start = sf
        scene.frame_end = ef
        scene.frame_step = step
        scene.render.use_overwrite = False
        scene.render.use_placeholder = True
        scene.render.use_file_extension = True
        scene.render.filepath = str(out_dir / "frame_#####")
        bpy.ops.render.render(animation=True)
        bpy.app.handlers.render_post.remove(_on_render_post)
        print(f"[RENDER_COMPLETE] Rendered {state['count']} frames in {(time.time()-t_all)/60:.2f}m", flush=True)


if __name__ == "__main__":
    main()
