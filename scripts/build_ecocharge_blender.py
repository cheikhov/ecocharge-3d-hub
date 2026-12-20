import os
import math
import bpy
import bmesh
from mathutils import Vector, Euler

# ==============================================================================
# ECOCHARGE — Blender 5.3 Photorealistic Architectural Station Builder
# Coordinate mapping (Three.js -> Blender, exported with glTF export_yup=True):
#   Blender X =  Three X
#   Blender Y = -Three Z
#   Blender Z =  Three Y
# ==============================================================================

PROJECT_ROOT = r"C:\Users\Administrator\.gemini\antigravity\scratch\ecocharge-3d-hub"
TEX_DIR = os.path.join(PROJECT_ROOT, "public", "textures")
MODELS_DIR = os.path.join(PROJECT_ROOT, "public", "models")
BLENDER_DIR = os.path.join(PROJECT_ROOT, "blender")

os.makedirs(BLENDER_DIR, exist_ok=True)
os.makedirs(MODELS_DIR, exist_ok=True)


def t2b(x, y, z):
    return (x, -z, y)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def get_or_create_collection(name, parent=None):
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


def load_image_cached(filename, colorspace="sRGB"):
    path = os.path.join(TEX_DIR, filename)
    if not os.path.exists(path):
        print(f"WARN missing texture: {path}")
        return None
    for img in bpy.data.images:
        if os.path.abspath(img.filepath) == os.path.abspath(path):
            return img
    img = bpy.data.images.load(path)
    try:
        img.colorspace_settings.name = colorspace
    except Exception:
        pass
    return img


def apply_box_uv(bm, scale=1.0):
    """Apply clean tri-planar box UV projection directly in bmesh so glTF exports UVs 100%."""
    uv_layer = bm.loops.layers.uv.verify()
    for face in bm.faces:
        n = face.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for loop in face.loops:
            co = loop.vert.co
            if az >= ax and az >= ay:
                u, v = co.x * scale, co.y * scale
            elif ax >= ay and ax >= az:
                u, v = co.y * scale, co.z * scale
            else:
                u, v = co.x * scale, co.z * scale
            loop[uv_layer].uv = (u, v)


def apply_planar_top_uv(bm, sx, sz):
    """Map exact [0..1] UVs across top/bottom faces (ideal for solar panels!)."""
    uv_layer = bm.loops.layers.uv.verify()
    for face in bm.faces:
        for loop in face.loops:
            co = loop.vert.co
            u = (co.x / max(sx, 1e-4)) + 0.5
            v = (co.y / max(sz, 1e-4)) + 0.5
            loop[uv_layer].uv = (u, v)


def make_gltf_pbr(
    name,
    base_color=(0.18, 0.21, 0.25, 1.0),
    metallic=0.82,
    roughness=0.28,
    albedo_file=None,
    normal_file=None,
    rough_file=None,
    normal_strength=0.65,
    coat_weight=0.0,
    coat_roughness=0.08,
    alpha=1.0,
    ior=1.45,
):
    """100% glTF 2.0 compliant Principled BSDF material (direct UV-mapped Image Textures)."""
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    out.location = (450, 0)
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.location = (120, 0)
    bsdf.inputs["Base Color"].default_value = base_color
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat_weight
        bsdf.inputs["Coat Roughness"].default_value = coat_roughness
    if "Alpha" in bsdf.inputs:
        bsdf.inputs["Alpha"].default_value = alpha
    if "IOR" in bsdf.inputs:
        bsdf.inputs["IOR"].default_value = ior
    if alpha < 1.0:
        mat.blend_method = "BLEND"

    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    if albedo_file:
        img = load_image_cached(albedo_file, "sRGB")
        if img:
            tex = nt.nodes.new("ShaderNodeTexImage")
            tex.location = (-280, 220)
            tex.image = img
            nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])

    if rough_file:
        img = load_image_cached(rough_file, "Non-Color")
        if img:
            tex = nt.nodes.new("ShaderNodeTexImage")
            tex.location = (-280, -30)
            tex.image = img
            nt.links.new(tex.outputs["Color"], bsdf.inputs["Roughness"])

    if normal_file:
        img = load_image_cached(normal_file, "Non-Color")
        if img:
            tex = nt.nodes.new("ShaderNodeTexImage")
            tex.location = (-360, -280)
            tex.image = img
            nmap = nt.nodes.new("ShaderNodeNormalMap")
            nmap.location = (-80, -280)
            nmap.inputs["Strength"].default_value = normal_strength
            nt.links.new(tex.outputs["Color"], nmap.inputs["Color"])
            nt.links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])

    return mat


def make_emissive_material(name, color=(0.12, 0.85, 0.42, 1.0), strength=4.2):
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = color
    bsdf.inputs["Roughness"].default_value = 0.18
    if "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = color
    if "Emission Strength" in bsdf.inputs:
        bsdf.inputs["Emission Strength"].default_value = strength
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def create_beveled_box(
    name,
    size_three,
    pos_three,
    mat,
    col,
    bevel_width=0.014,
    bevel_segments=2,
    rot_euler_three=None,
    uv_scale=0.8,
    planar_top_uv=False,
):
    sx, sy, sz = size_three
    mesh = bpy.data.meshes.new(name + "_Mesh")
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(sx, sz, sy), verts=bm.verts)
    if bevel_width > 0:
        max_b = min(sx, sy, sz) * 0.35
        bmesh.ops.bevel(
            bm,
            geom=list(bm.edges),
            offset=min(bevel_width, max_b),
            segments=bevel_segments,
            profile=0.5,
            affect="EDGES",
        )
    bm.normal_update()
    if planar_top_uv:
        apply_planar_top_uv(bm, sx, sz)
    else:
        apply_box_uv(bm, scale=uv_scale)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    obj.location = t2b(*pos_three)
    if rot_euler_three:
        rx, ry, rz = rot_euler_three
        obj.rotation_euler = Euler((rx, -rz, ry), "XYZ")
    if mat:
        obj.data.materials.append(mat)
    for p in obj.data.polygons:
        p.use_smooth = True
    link_obj(obj, col)
    return obj


def create_cylinder(name, radius, height, pos_three, mat, col, segments=20, rot_three=(0, 0, 0), bevel=0.003):
    mesh = bpy.data.meshes.new(name + "_Mesh")
    bm = bmesh.new()
    bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        cap_tris=False,
        segments=segments,
        radius1=radius,
        radius2=radius,
        depth=height,
    )
    if bevel > 0:
        cap_edges = [e for e in bm.edges if len(e.link_faces) == 2 and abs(e.verts[0].co.z - e.verts[1].co.z) < 1e-4]
        if cap_edges:
            bmesh.ops.bevel(bm, geom=cap_edges, offset=min(bevel, radius * 0.25), segments=2, profile=0.5, affect="EDGES")
    bm.normal_update()
    apply_box_uv(bm, scale=1.2)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    obj.location = t2b(*pos_three)
    rx, ry, rz = rot_three
    obj.rotation_euler = Euler((rx, -rz, ry), "XYZ")
    if mat:
        obj.data.materials.append(mat)
    for p in obj.data.polygons:
        p.use_smooth = True
    link_obj(obj, col)
    return obj


def create_rounded_slab(name, w, d_three, h_three, corner_r, pos_three, mat, col, bevel=0.018, uv_scale=0.4):
    mesh = bpy.data.meshes.new(name + "_Mesh")
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(w, d_three, h_three), verts=bm.verts)
    vert_edges = [e for e in bm.edges if abs(e.verts[0].co.z - e.verts[1].co.z) > h_three * 0.5]
    bmesh.ops.bevel(bm, geom=vert_edges, offset=corner_r, segments=5, profile=0.5, affect="EDGES")
    horiz_edges = [e for e in bm.edges if abs(e.verts[0].co.z - e.verts[1].co.z) < 1e-4]
    bmesh.ops.bevel(bm, geom=horiz_edges, offset=bevel, segments=2, profile=0.5, affect="EDGES")
    bm.normal_update()
    apply_box_uv(bm, scale=uv_scale)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    px, py, pz = pos_three
    obj.location = t2b(px, py + h_three * 0.5, pz)
    if mat:
        obj.data.materials.append(mat)
    for p in obj.data.polygons:
        p.use_smooth = True
    link_obj(obj, col)
    return obj


def build_materials():
    return {
        "anodized_dark": make_gltf_pbr(
            "Anodized_Dark_Metal",
            base_color=(0.14, 0.16, 0.19, 1.0),
            metallic=0.78,
            roughness=0.28,
            albedo_file="anodized_metal_albedo.jpg",
            normal_file="anodized_metal_normal.jpg",
            rough_file="anodized_metal_roughness.jpg",
            normal_strength=0.45,
        ),
        "anodized_mid": make_gltf_pbr(
            "Anodized_Mid_Metal",
            base_color=(0.24, 0.28, 0.33, 1.0),
            metallic=0.82,
            roughness=0.26,
            normal_file="anodized_metal_normal.jpg",
            normal_strength=0.35,
        ),
        "satin_silver": make_gltf_pbr(
            "Brushed_Aluminum_Silver",
            base_color=(0.76, 0.80, 0.84, 1.0),
            metallic=0.90,
            roughness=0.22,
            normal_file="anodized_metal_normal.jpg",
            normal_strength=0.25,
        ),
        "stainless": make_gltf_pbr(
            "Brushed_Stainless",
            base_color=(0.82, 0.85, 0.88, 1.0),
            metallic=0.95,
            roughness=0.18,
        ),
        "brass": make_gltf_pbr(
            "Brass_Contact",
            base_color=(0.86, 0.68, 0.26, 1.0),
            metallic=0.95,
            roughness=0.18,
        ),
        "concrete": make_gltf_pbr(
            "Precast_Limestone_Plinth",
            base_color=(0.88, 0.85, 0.79, 1.0),
            metallic=0.02,
            roughness=0.62,
            albedo_file="algerian_stucco_albedo.jpg",
            normal_file="algerian_stucco_normal.jpg",
            normal_strength=0.45,
        ),
        "zellige": make_gltf_pbr(
            "Algerian_Zellige_Trim",
            base_color=(1.0, 1.0, 1.0, 1.0),
            metallic=0.05,
            roughness=0.20,
            albedo_file="algerian_zellige_albedo.jpg",
            normal_file="algerian_zellige_normal.jpg",
            normal_strength=0.55,
            coat_weight=0.8,
            coat_roughness=0.08,
        ),
        "solar_pv": make_gltf_pbr(
            "Monocrystalline_Solar",
            base_color=(1.0, 1.0, 1.0, 1.0),
            metallic=0.28,
            roughness=0.11,
            albedo_file="solar_cells_albedo.jpg",
            normal_file="solar_cells_normal.jpg",
            rough_file="solar_cells_roughness.jpg",
            normal_strength=0.85,
            coat_weight=1.0,
            coat_roughness=0.04,
        ),
        "dark_glass": make_gltf_pbr(
            "Tempered_Dark_Glass",
            base_color=(0.03, 0.045, 0.065, 1.0),
            metallic=0.18,
            roughness=0.06,
            coat_weight=1.0,
            coat_roughness=0.03,
        ),
        "clear_glass": make_gltf_pbr(
            "Tempered_Clear_Glass",
            base_color=(0.85, 0.94, 0.99, 1.0),
            metallic=0.05,
            roughness=0.05,
            alpha=0.26,
            ior=1.52,
        ),
        "weather_hood": make_gltf_pbr(
            "IP65_Smoked_Hood",
            base_color=(0.12, 0.16, 0.20, 1.0),
            metallic=0.15,
            roughness=0.16,
            alpha=0.58,
        ),
        "moss_soil": make_gltf_pbr(
            "Planter_Moss",
            base_color=(0.22, 0.36, 0.14, 1.0),
            metallic=0.0,
            roughness=0.88,
            albedo_file="moss_grass_albedo.jpg",
        ),
        "neon_emerald": make_emissive_material("Neon_Emerald", (0.10, 0.88, 0.44, 1.0), strength=4.8),
        "neon_cyan": make_emissive_material("Neon_Cyan", (0.16, 0.76, 0.98, 1.0), strength=4.2),
        "warm_led": make_emissive_material("Warm_Downlight_LED", (1.0, 0.88, 0.62, 1.0), strength=5.5),
        "oled_screen": make_emissive_material("OLED_Display_Glow", (0.06, 0.32, 0.24, 1.0), strength=2.2),
    }


def build_plinth(mats, col):
    # Spacious 9.20m x 3.40m architectural plinth (gives generous personal space between all 4 user zones!)
    create_rounded_slab("Plinth_SubTray", 9.46, 3.66, 0.085, 0.22, (0, -0.09, 0), mats["anodized_dark"], col, bevel=0.014)
    create_rounded_slab("Plinth_Concrete", 9.20, 3.40, 0.265, 0.18, (0, 0.0, 0), mats["concrete"], col, bevel=0.02, uv_scale=0.35)
    create_beveled_box("Plinth_Trim_Front", (8.70, 0.024, 0.036), (0, 0.275, 1.69), mats["satin_silver"], col, bevel_width=0.005)
    create_beveled_box("Plinth_Trim_Back", (8.70, 0.024, 0.036), (0, 0.275, -1.69), mats["satin_silver"], col, bevel_width=0.005)
    create_beveled_box("Plinth_Front_LED", (8.68, 0.022, 0.024), (0, 0.038, 1.712), mats["neon_emerald"], col, bevel_width=0.004)
    for gx in (-2.42, 0.0, 2.38):
        create_beveled_box(f"Plinth_DrainGrate_{gx:.2f}", (0.86, 0.012, 0.12), (gx, 0.292, 1.54), mats["stainless"], col, bevel_width=0.003)
    for cx in (-4.48, 4.48):
        for cz in (-1.60, 1.60):
            create_beveled_box(f"Plinth_Bumper_{cx:.1f}_{cz:.1f}", (0.28, 0.30, 0.26), (cx, 0.145, cz), mats["anodized_dark"], col, bevel_width=0.022)
            create_beveled_box(f"Plinth_BumperCap_{cx:.1f}_{cz:.1f}", (0.24, 0.016, 0.22), (cx, 0.298, cz), mats["satin_silver"], col, bevel_width=0.004)
            create_cylinder(f"Plinth_Bolt_{cx:.1f}_{cz:.1f}", 0.015, 0.022, (cx, 0.312, cz), mats["stainless"], col, segments=6)

    for px in (-4.05, 4.05):
        create_beveled_box(f"Planter_Frame_{px:.1f}", (0.84, 0.12, 0.64), (px, 0.305, 1.18), mats["anodized_dark"], col, bevel_width=0.012)
        create_beveled_box(f"Planter_Zellige_{px:.1f}", (0.85, 0.065, 0.016), (px, 0.31, 1.502), mats["zellige"], col, bevel_width=0.002, uv_scale=1.6)
        create_beveled_box(f"Planter_Moss_{px:.1f}", (0.74, 0.06, 0.54), (px, 0.335, 1.18), mats["moss_soil"], col, bevel_width=0.01)


def build_canopy(mats, col):
    # Left & Right Structural H-Beam Steel Columns at x = ±4.06 (spacious 8.76m architectural canopy!)
    for side, cx, sign in [("Left", -4.06, -1), ("Right", 4.06, 1)]:
        create_beveled_box(f"Canopy_Baseplate_{side}", (0.34, 0.038, 0.34), (cx, 0.308, -0.52), mats["anodized_dark"], col, bevel_width=0.006)
        create_beveled_box(f"Canopy_Baseplate_Flange_{side}", (0.24, 0.024, 0.24), (cx, 0.335, -0.52), mats["satin_silver"], col, bevel_width=0.005)
        for bx in (-0.12, 0.12):
            for bz in (-0.12, 0.12):
                create_cylinder(f"Canopy_Bolt_{side}_{bx}_{bz}", 0.013, 0.028, (cx + bx, 0.334, -0.52 + bz), mats["stainless"], col, segments=6)

        create_beveled_box(f"Canopy_Column_Web_{side}", (0.11, 2.96, 0.11), (cx, 1.78, -0.52), mats["anodized_dark"], col, bevel_width=0.01)
        create_beveled_box(f"Canopy_Column_FlangeF_{side}", (0.17, 2.96, 0.036), (cx, 1.78, -0.438), mats["anodized_mid"], col, bevel_width=0.008)
        create_beveled_box(f"Canopy_Column_FlangeR_{side}", (0.17, 2.96, 0.036), (cx, 1.78, -0.602), mats["anodized_mid"], col, bevel_width=0.008)
        create_beveled_box(f"Canopy_Column_SilverRib_{side}", (0.022, 2.90, 0.012), (cx + sign * 0.086, 1.78, -0.438), mats["satin_silver"], col, bevel_width=0.003)

        create_cylinder(f"Canopy_Column_Conduit_{side}", 0.022, 2.86, (cx - sign * 0.095, 1.76, -0.60), mats["stainless"], col, segments=12)
        for cy in (0.75, 1.65, 2.55):
            create_beveled_box(f"Canopy_Column_Clamp_{side}_{cy:.1f}", (0.06, 0.028, 0.06), (cx - sign * 0.095, cy, -0.60), mats["anodized_dark"], col, bevel_width=0.004)

        create_beveled_box(
            f"Canopy_Brace_{side}",
            (0.095, 0.82, 0.105),
            (cx - sign * 0.14, 2.92, -0.26),
            mats["anodized_mid"],
            col,
            bevel_width=0.012,
            rot_euler_three=(0.55, 0.0, -sign * 0.34),
        )
        create_beveled_box(f"Canopy_ColLED_{side}", (0.016, 2.84, 0.022), (cx - sign * 0.088, 1.77, -0.435), mats["neon_emerald"], col, bevel_width=0.003)

    # Canopy Structural Roof Deck (8.76m x 2.38m) + Ribbed Aluminum Soffit
    create_beveled_box("Canopy_Roof_Deck", (8.76, 0.16, 2.38), (0, 3.24, -0.05), mats["anodized_dark"], col, bevel_width=0.022)
    create_beveled_box("Canopy_Roof_TrimTop", (8.80, 0.028, 2.42), (0, 3.33, -0.05), mats["satin_silver"], col, bevel_width=0.006)
    create_beveled_box("Canopy_Roof_TrimBot", (8.78, 0.024, 2.40), (0, 3.16, -0.05), mats["satin_silver"], col, bevel_width=0.005)
    for sidx in range(15):
        sx = -3.85 + sidx * 0.55
        create_beveled_box(f"Canopy_Roof_Slat_{sidx}", (0.045, 0.032, 2.16), (sx, 3.148, -0.04), mats["anodized_mid"], col, bevel_width=0.006)

    # Front Fascia Header (8.76m wide at z = 1.06)
    create_beveled_box("Canopy_Fascia", (8.76, 0.37, 0.13), (0, 3.36, 1.06), mats["anodized_dark"], col, bevel_width=0.018)
    create_beveled_box("Canopy_Fascia_SilverTop", (8.80, 0.024, 0.15), (0, 3.55, 1.06), mats["satin_silver"], col, bevel_width=0.005)
    create_beveled_box("Canopy_Fascia_Inset", (8.60, 0.29, 0.022), (0, 3.36, 1.118), mats["dark_glass"], col, bevel_width=0.005)

    create_beveled_box("Canopy_Neon_Front", (8.72, 0.024, 0.024), (0, 3.152, 1.11), mats["neon_emerald"], col, bevel_width=0.004)
    create_beveled_box("Canopy_Neon_Left", (0.024, 0.024, 2.34), (-4.375, 3.152, -0.04), mats["neon_emerald"], col, bevel_width=0.004)
    create_beveled_box("Canopy_Neon_Right", (0.024, 0.024, 2.34), (4.375, 3.152, -0.04), mats["neon_emerald"], col, bevel_width=0.004)

    # 6 Recessed Gimbal Downlights
    for idx, dx in enumerate((-3.25, -1.95, -0.75, 0.75, 1.95, 3.25)):
        create_cylinder(f"Canopy_Downlight_Bezel_{idx}", 0.125, 0.024, (dx, 3.148, 0.30), mats["stainless"], col, segments=24)
        create_cylinder(f"Canopy_Downlight_Inner_{idx}", 0.10, 0.018, (dx, 3.145, 0.30), mats["anodized_dark"], col, segments=24)
        create_cylinder(f"Canopy_Downlight_LED_{idx}", 0.082, 0.012, (dx, 3.142, 0.30), mats["warm_led"], col, segments=24)

    # 6-PANEL MONOCRYSTALLINE SOLAR ARRAY (2.4 kWp)
    tilt = 0.26
    pivot_y, pivot_z = 3.60, -0.08
    cos_t, sin_t = math.cos(tilt), math.sin(tilt)

    def solar_pt(lx, ly, lz):
        wy = pivot_y + ly * cos_t - lz * sin_t
        wz = pivot_z + ly * sin_t + lz * cos_t
        return (lx, wy, wz)

    for rname, rz in [("Front", 0.56), ("Rear", -0.56)]:
        create_beveled_box(
            f"Solar_Rail_{rname}",
            (8.56, 0.055, 0.055),
            solar_pt(0, -0.045, rz),
            mats["satin_silver"],
            col,
            bevel_width=0.006,
            rot_euler_three=(tilt, 0, 0),
        )
        for sx in (-3.6, -1.8, 0.0, 1.8, 3.6):
            p_top = solar_pt(sx, -0.07, rz)
            h_strut = max(0.08, p_top[1] - 3.30)
            create_beveled_box(
                f"Solar_Standoff_{rname}_{sx:.1f}",
                (0.06, h_strut, 0.06),
                (sx, 3.30 + h_strut * 0.5, p_top[2]),
                mats["anodized_mid"],
                col,
                bevel_width=0.006,
            )

    panel_xs = (-3.525, -2.115, -0.705, 0.705, 2.115, 3.525)
    for idx, px in enumerate(panel_xs):
        create_beveled_box(
            f"Solar_Panel_Frame_{idx}",
            (1.37, 0.046, 1.92),
            solar_pt(px, 0.0, 0.0),
            mats["satin_silver"],
            col,
            bevel_width=0.007,
            rot_euler_three=(tilt, 0, 0),
        )
        create_beveled_box(
            f"Solar_Panel_Gasket_{idx}",
            (1.31, 0.049, 1.86),
            solar_pt(px, 0.002, 0.0),
            mats["anodized_dark"],
            col,
            bevel_width=0.004,
            rot_euler_three=(tilt, 0, 0),
        )
        create_beveled_box(
            f"Solar_Panel_Cell_{idx}",
            (1.28, 0.014, 1.82),
            solar_pt(px, 0.025, 0.0),
            mats["solar_pv"],
            col,
            bevel_width=0.002,
            rot_euler_three=(tilt, 0, 0),
            planar_top_uv=True,
        )
        create_beveled_box(
            f"Solar_JBox_{idx}",
            (0.14, 0.036, 0.16),
            solar_pt(px, -0.04, -0.50),
            mats["anodized_dark"],
            col,
            bevel_width=0.005,
            rot_euler_three=(tilt, 0, 0),
        )

    for clamp_x in (-4.22, -2.82, -1.41, 0.0, 1.41, 2.82, 4.22):
        for rz in (-0.56, 0.56):
            create_beveled_box(
                f"Solar_Clamp_{clamp_x:.2f}_{rz:.2f}",
                (0.045, 0.026, 0.06),
                solar_pt(clamp_x, 0.022, rz),
                mats["stainless"],
                col,
                bevel_width=0.004,
                rot_euler_three=(tilt, 0, 0),
            )


def build_kiosk(mats, col):
    kz = -0.05
    # Rear structural core + silver top cap
    create_beveled_box("Kiosk_RearCore", (0.98, 2.86, 0.18), (0, 1.72, kz - 0.22), mats["anodized_dark"], col, bevel_width=0.022)
    create_beveled_box("Kiosk_RearCore_TopCap", (1.02, 0.03, 0.56), (0, 3.155, kz + 0.02), mats["satin_silver"], col, bevel_width=0.008)

    # Left & Right chamfered side shells + brushed silver architectural accent ribs + deep cooling louvers
    for side, sx, sign in [("Left", -0.48, -1), ("Right", 0.48, 1)]:
        create_beveled_box(f"Kiosk_Shell_{side}", (0.11, 2.86, 0.54), (sx, 1.72, kz), mats["anodized_dark"], col, bevel_width=0.02)
        create_beveled_box(f"Kiosk_Shell_{side}_SilverTrim", (0.018, 2.78, 0.032), (sx + sign * 0.056, 1.72, kz + 0.23), mats["satin_silver"], col, bevel_width=0.004)
        create_beveled_box(f"Kiosk_Neon_{side}", (0.022, 2.74, 0.026), (sx + sign * 0.058, 1.72, kz + 0.17), mats["neon_emerald"], col, bevel_width=0.004)
        for lidx in range(7):
            create_beveled_box(f"Kiosk_Louver_{side}_{lidx}", (0.024, 0.022, 0.26), (sx + sign * 0.054, 0.64 + lidx * 0.055, kz - 0.05), mats["satin_silver"], col, bevel_width=0.003)

    # Base underglow skirt
    create_beveled_box("Kiosk_BaseSkirt", (1.08, 0.032, 0.58), (0, 0.31, kz + 0.04), mats["neon_emerald"], col, bevel_width=0.006)
    # Front anodized door with brushed titanium vertical inlay borders
    create_beveled_box("Kiosk_FrontDoor", (0.96, 2.84, 0.08), (0, 1.72, kz + 0.25), mats["anodized_mid"], col, bevel_width=0.022)
    create_beveled_box("Kiosk_FrontDoor_TrimL", (0.024, 2.72, 0.014), (-0.45, 1.72, kz + 0.292), mats["satin_silver"], col, bevel_width=0.003)
    create_beveled_box("Kiosk_FrontDoor_TrimR", (0.024, 2.72, 0.014), (0.45, 1.72, kz + 0.292), mats["satin_silver"], col, bevel_width=0.003)

    # Glowing LED bezel + Chamfered Aluminum Display Frame + Dark Glass
    create_beveled_box("Kiosk_Screen_BezelLED", (0.85, 1.57, 0.022), (0, 2.02, kz + 0.292), mats["neon_emerald"], col, bevel_width=0.006)
    create_beveled_box("Kiosk_Screen_AlumFrame", (0.82, 1.54, 0.026), (0, 2.02, kz + 0.296), mats["satin_silver"], col, bevel_width=0.005)
    create_beveled_box("Kiosk_Screen_Glass", (0.78, 1.50, 0.022), (0, 2.02, kz + 0.302), mats["dark_glass"], col, bevel_width=0.005)
    create_beveled_box("Kiosk_OLED_Surface", (0.73, 1.44, 0.008), (0, 2.02, kz + 0.312), mats["oled_screen"], col, bevel_width=0.002)

    # Lower Hardware Outlet Panel (220V Schuko + Dual USB-C/A + Weatherproof IP65 Hoods!)
    pz = kz + 0.295
    create_beveled_box("Kiosk_Outlet_Plate", (0.82, 0.58, 0.03), (0, 0.78, pz), mats["anodized_dark"], col, bevel_width=0.012)
    create_beveled_box("Kiosk_Outlet_Border", (0.78, 0.54, 0.01), (0, 0.78, pz + 0.012), mats["satin_silver"], col, bevel_width=0.003)
    # 4 corner stainless screws on outlet service plate
    for sx in (-0.36, 0.36):
        for sy in (0.54, 1.02):
            create_cylinder(f"Kiosk_Outlet_Screw_{sx:.2f}_{sy:.2f}", 0.008, 0.012, (sx, sy, pz + 0.018), mats["stainless"], col, segments=8, rot_three=(math.pi / 2, 0, 0))

    # 220V Schuko socket + weatherproof rain hood
    create_beveled_box("Kiosk_Schuko_Housing", (0.28, 0.28, 0.024), (-0.20, 0.80, pz + 0.02), mats["anodized_dark"], col, bevel_width=0.008)
    create_beveled_box("Kiosk_Schuko_Hood", (0.30, 0.022, 0.085), (-0.20, 0.945, pz + 0.052), mats["weather_hood"], col, bevel_width=0.004, rot_euler_three=(0.2, 0, 0))
    create_cylinder("Kiosk_Schuko_Cup", 0.092, 0.022, (-0.20, 0.80, pz + 0.028), mats["dark_glass"], col, segments=24, rot_three=(math.pi / 2, 0, 0))
    create_cylinder("Kiosk_Schuko_PinL", 0.012, 0.016, (-0.236, 0.80, pz + 0.036), mats["stainless"], col, segments=12, rot_three=(math.pi / 2, 0, 0))
    create_cylinder("Kiosk_Schuko_PinR", 0.012, 0.016, (-0.164, 0.80, pz + 0.036), mats["stainless"], col, segments=12, rot_three=(math.pi / 2, 0, 0))
    create_cylinder("Kiosk_Schuko_Ground", 0.008, 0.028, (-0.20, 0.846, pz + 0.042), mats["brass"], col, segments=10, rot_three=(math.pi / 2, 0, 0))
    create_cylinder("Kiosk_Schuko_LED", 0.012, 0.012, (-0.10, 0.90, pz + 0.030), mats["neon_emerald"], col, segments=12, rot_three=(math.pi / 2, 0, 0))

    # Dual USB fast-charge module + weatherproof rain hood
    create_beveled_box("Kiosk_USB_Housing", (0.28, 0.28, 0.024), (0.20, 0.80, pz + 0.02), mats["satin_silver"], col, bevel_width=0.008)
    create_beveled_box("Kiosk_USB_Hood", (0.30, 0.022, 0.085), (0.20, 0.945, pz + 0.052), mats["weather_hood"], col, bevel_width=0.004, rot_euler_three=(0.2, 0, 0))
    for uy in (0.86, 0.755):
        create_beveled_box(f"Kiosk_USB_Slot_{uy:.2f}", (0.12, 0.045, 0.016), (0.20, uy, pz + 0.030), mats["dark_glass"], col, bevel_width=0.003)
        create_beveled_box(f"Kiosk_USB_Tongue_{uy:.2f}", (0.09, 0.014, 0.010), (0.20, uy, pz + 0.036), mats["neon_cyan"], col, bevel_width=0.002)
    create_cylinder("Kiosk_USB_LED", 0.012, 0.012, (0.30, 0.90, pz + 0.030), mats["neon_emerald"], col, segments=12, rot_three=(math.pi / 2, 0, 0))


def build_locker(mats, col):
    lx, ly, lz = 2.68, 0.31, -0.05
    create_beveled_box("Locker_Housing", (0.98, 1.78, 0.36), (lx, ly + 0.89, lz - 0.10), mats["anodized_dark"], col, bevel_width=0.026)
    create_beveled_box("Locker_Housing_SilverCap", (1.00, 0.026, 0.38), (lx, ly + 1.785, lz - 0.10), mats["satin_silver"], col, bevel_width=0.006)
    create_beveled_box("Locker_LED_L", (0.016, 1.66, 0.018), (lx - 0.475, ly + 0.88, lz + 0.082), mats["neon_emerald"], col, bevel_width=0.003)
    create_beveled_box("Locker_LED_R", (0.016, 1.66, 0.018), (lx + 0.475, ly + 0.88, lz + 0.082), mats["neon_emerald"], col, bevel_width=0.003)
    create_beveled_box("Locker_Interior", (0.80, 1.08, 0.16), (lx, ly + 0.84, lz + 0.01), mats["dark_glass"], col, bevel_width=0.008)
    create_beveled_box("Locker_Interior_LED", (0.72, 0.018, 0.025), (lx, ly + 1.35, lz + 0.05), mats["neon_cyan"], col, bevel_width=0.003)
    create_beveled_box("Locker_Shelf", (0.80, 0.032, 0.20), (lx, ly + 0.84, lz + 0.04), mats["satin_silver"], col, bevel_width=0.006)
    create_beveled_box("Locker_Header", (0.86, 0.30, 0.04), (lx, ly + 1.56, lz + 0.08), mats["anodized_mid"], col, bevel_width=0.012)
    for hy in (-0.36, 0.36):
        create_cylinder(f"Locker_Hinge_{hy:.2f}", 0.014, 0.075, (lx - 0.415, ly + 0.84 + hy, lz + 0.155), mats["stainless"], col, segments=12)

    slot_coords = [
        (-0.24, 1.07), (0.0, 1.07), (0.24, 1.07),
        (-0.24, 0.62), (0.0, 0.62), (0.24, 0.62),
    ]
    for idx, (sx, sy) in enumerate(slot_coords):
        create_beveled_box(f"PowerBank_Unit_{idx}", (0.135, 0.33, 0.14), (lx + sx, ly + sy, lz + 0.03), mats["anodized_mid"], col, bevel_width=0.014)
        create_beveled_box(f"PowerBank_Cap_{idx}", (0.125, 0.016, 0.12), (lx + sx, ly + sy + 0.168, lz + 0.03), mats["stainless"], col, bevel_width=0.003)
        for pip in range(4):
            create_beveled_box(f"PowerBank_LED_{idx}_{pip}", (0.018, 0.034, 0.008), (lx + sx + 0.042, ly + sy - 0.09 + pip * 0.06, lz + 0.102), mats["neon_emerald"], col, bevel_width=0.001)

    create_beveled_box("Locker_Glass_Door", (0.82, 1.10, 0.014), (lx, ly + 0.84, lz + 0.155), mats["clear_glass"], col, bevel_width=0.003)
    create_beveled_box("Locker_Door_RailTop", (0.84, 0.036, 0.022), (lx, ly + 1.39, lz + 0.161), mats["satin_silver"], col, bevel_width=0.006)
    create_beveled_box("Locker_Door_RailBot", (0.84, 0.036, 0.022), (lx, ly + 0.29, lz + 0.161), mats["satin_silver"], col, bevel_width=0.006)
    create_beveled_box("Locker_Door_Handle", (0.032, 0.14, 0.032), (lx + 0.37, ly + 0.84, lz + 0.177), mats["stainless"], col, bevel_width=0.006)


def build_totem(mats, col):
    tx, ty, tz = -2.92, 0.31, 0.36
    create_beveled_box("Totem_Concrete", (0.74, 1.44, 0.26), (tx, ty + 0.72, tz), mats["concrete"], col, bevel_width=0.026, uv_scale=0.6)
    create_beveled_box("Totem_SilverBase", (0.76, 0.035, 0.28), (tx, ty + 0.018, tz), mats["satin_silver"], col, bevel_width=0.006)
    create_beveled_box("Totem_PlanterTray", (0.66, 0.05, 0.22), (tx, ty + 1.45, tz), mats["anodized_dark"], col, bevel_width=0.01)
    create_beveled_box("Totem_Bezel", (0.65, 1.35, 0.025), (tx, ty + 0.72, tz + 0.125), mats["anodized_dark"], col, bevel_width=0.012)
    create_beveled_box("Totem_NeonHalo", (0.67, 1.37, 0.008), (tx, ty + 0.72, tz + 0.132), mats["neon_emerald"], col, bevel_width=0.002)
    create_beveled_box("Totem_Faceplate", (0.61, 1.29, 0.006), (tx, ty + 0.72, tz + 0.138), mats["dark_glass"], col, bevel_width=0.002)


def build_bays(mats, col):
    for name, bx, bz in [("BikeBay", -1.44, 0.14), ("ScooterBay", 1.36, 0.14)]:
        create_beveled_box(f"{name}_SignArm", (0.06, 0.90, 0.05), (bx, 2.77, bz - 0.49), mats["anodized_dark"], col, bevel_width=0.008)
        create_beveled_box(f"{name}_SignFrame", (0.92, 0.34, 0.055), (bx, 2.32, bz - 0.35), mats["anodized_dark"], col, bevel_width=0.014)
        create_beveled_box(f"{name}_SignGlow", (0.88, 0.30, 0.01), (bx, 2.32, bz - 0.32), mats["neon_emerald"], col, bevel_width=0.002)
        create_beveled_box(f"{name}_DockBase", (0.56, 0.05, 1.15), (bx, 0.325, bz + 0.12), mats["anodized_dark"], col, bevel_width=0.01)
        create_beveled_box(f"{name}_DockLED", (0.52, 0.015, 0.02), (bx, 0.355, bz + 0.68), mats["neon_emerald"], col, bevel_width=0.003)
        create_beveled_box(f"{name}_Stanchion", (0.16, 0.68, 0.16), (bx, 0.64, bz - 0.36), mats["anodized_mid"], col, bevel_width=0.016)
        create_beveled_box(f"{name}_JawL", (0.06, 0.18, 0.24), (bx - 0.10, 0.44, bz - 0.18), mats["stainless"], col, bevel_width=0.008)
        create_beveled_box(f"{name}_JawR", (0.06, 0.18, 0.24), (bx + 0.10, 0.44, bz - 0.18), mats["stainless"], col, bevel_width=0.008)


def create_empty_group(name, pos_three, col, parent=None):
    obj = bpy.data.objects.new(name, None)
    obj.empty_display_type = "PLAIN_AXES"
    obj.empty_display_size = 0.25
    obj.location = t2b(*pos_three)
    if parent is not None:
        obj.parent = parent
    link_obj(obj, col)
    return obj


def build_unified_station_hierarchy(col_plinth, col_canopy, col_kiosk, col_locker, col_totem):
    """
    Reparents all station sub-meshes into a clean, named hierarchy aligned to exact
    9.20m x 3.40m production coordinates for unified Draco-compressed /models/station.glb!
    Exposes named sub-groups for runtime animation:
      - Station_Plinth
      - Station_Canopy (structural columns, roof deck, fascia, LEDs)
      - Station_SolarArray (pivoted at solar rail center for live sun-tracking / tilt animation!)
      - Station_Kiosk -> Kiosk_RearCore_Group, Kiosk_Shell_Left_Group, Kiosk_Shell_Right_Group, Kiosk_FrontDoor_Group
      - Station_Locker (at [3.72, 0.31, -0.18])
      - Station_Totem (at [-4.02, 0.31, 0.44])
    """
    col_unified = get_or_create_collection("EcoCharge_Station_Unified")

    def adopt(obj, parent, delta_three=(0.0, 0.0, 0.0)):
        if obj.name not in col_unified.objects:
            col_unified.objects.link(obj)
        dx, dy, dz = delta_three
        # Shift in Three.js space -> Blender space (x, -z, y)
        world_bl = obj.location.copy() + Vector((dx, -dz, dy))
        obj.parent = parent
        obj.location = world_bl - parent.location

    grp_plinth = create_empty_group("Station_Plinth", (0, 0, 0), col_unified)
    for o in list(col_plinth.objects):
        adopt(o, grp_plinth)

    grp_canopy = create_empty_group("Station_Canopy", (0, 0, 0), col_unified)
    grp_solar = create_empty_group("Station_SolarArray", (0, 3.60, -0.08), col_unified, parent=grp_canopy)
    for o in list(col_canopy.objects):
        if o.name.startswith("Solar_Panel_") or o.name.startswith("Solar_JBox_") or o.name.startswith("Solar_Clamp_") or o.name.startswith("Solar_Rail_"):
            if o.name not in col_unified.objects:
                col_unified.objects.link(o)
            world_bl = o.location.copy()
            o.parent = grp_solar
            o.location = world_bl - grp_solar.location
        else:
            adopt(o, grp_canopy)

    # Kiosk shifts from kz=-0.05 to final z=-0.22 (delta_z = -0.17)
    grp_kiosk = create_empty_group("Station_Kiosk", (0, 0, -0.17), col_unified)
    grp_kiosk_rear = create_empty_group("Kiosk_RearCore_Group", (0, 0, 0), col_unified, parent=grp_kiosk)
    grp_kiosk_left = create_empty_group("Kiosk_Shell_Left_Group", (0, 0, 0), col_unified, parent=grp_kiosk)
    grp_kiosk_right = create_empty_group("Kiosk_Shell_Right_Group", (0, 0, 0), col_unified, parent=grp_kiosk)
    grp_kiosk_front = create_empty_group("Kiosk_FrontDoor_Group", (0, 0, 0), col_unified, parent=grp_kiosk)
    for o in list(col_kiosk.objects):
        if o.name.startswith(("Kiosk_Shell_Left", "Kiosk_Neon_Left", "Kiosk_Louver_Left")):
            target = grp_kiosk_left
        elif o.name.startswith(("Kiosk_Shell_Right", "Kiosk_Neon_Right", "Kiosk_Louver_Right")):
            target = grp_kiosk_right
        elif o.name.startswith(("Kiosk_FrontDoor", "Kiosk_Screen_", "Kiosk_OLED_", "Kiosk_Outlet_", "Kiosk_Schuko_", "Kiosk_USB_")):
            target = grp_kiosk_front
        else:
            target = grp_kiosk_rear
        if o.name not in col_unified.objects:
            col_unified.objects.link(o)
        world_bl = o.location.copy()
        o.parent = target
        o.location = world_bl

    # Locker housing shifts from (2.68, 0.31, -0.05) -> final (3.72, 0.31, -0.18) (exclude animated glass door & slots)
    grp_locker = create_empty_group("Station_Locker", (3.72, 0.31, -0.18), col_unified)
    for o in list(col_locker.objects):
        if o.name.startswith(("Locker_Housing", "Locker_LED_", "Locker_Interior", "Locker_Shelf", "Locker_Header", "Locker_Hinge_")):
            adopt(o, grp_locker, delta_three=(3.72 - 2.68, 0.0, -0.18 - (-0.05)))

    # Totem shifts from (-2.92, 0.31, 0.36) -> final (-4.02, 0.31, 0.44)
    grp_totem = create_empty_group("Station_Totem", (-4.02, 0.31, 0.44), col_unified)
    for o in list(col_totem.objects):
        adopt(o, grp_totem, delta_three=(-1.10, 0.0, 0.08))

    return col_unified


def export_collection_glb(col, filename, use_draco=False):
    bpy.ops.object.select_all(action="DESELECT")
    for obj in col.objects:
        obj.select_set(True)
    out_path = os.path.join(MODELS_DIR, filename)
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_apply=False,
        export_materials="EXPORT",
        export_image_format="JPEG",
        export_jpeg_quality=88,
        export_draco_mesh_compression_enable=use_draco,
        export_draco_mesh_compression_level=6,
    )
    kb = os.path.getsize(out_path) / 1024.0
    print(f"Exported {filename}: {kb:.1f} KB (draco={use_draco})")


def main():
    clear_scene()
    mats = build_materials()

    col_plinth = get_or_create_collection("EcoCharge_Plinth")
    col_canopy = get_or_create_collection("EcoCharge_Canopy")
    col_kiosk = get_or_create_collection("EcoCharge_Kiosk")
    col_locker = get_or_create_collection("EcoCharge_Locker")
    col_totem = get_or_create_collection("EcoCharge_Totem")
    col_bays = get_or_create_collection("EcoCharge_Bays")

    build_plinth(mats, col_plinth)
    build_canopy(mats, col_canopy)
    build_kiosk(mats, col_kiosk)
    build_locker(mats, col_locker)
    build_totem(mats, col_totem)
    build_bays(mats, col_bays)

    blend_path = os.path.join(BLENDER_DIR, "ecocharge_station.blend")
    bpy.ops.wm.save_as_mainfile(filepath=blend_path)
    print(f"Saved Blender scene: {blend_path}")

    export_collection_glb(col_plinth, "ecocharge_plinth.glb")
    export_collection_glb(col_canopy, "ecocharge_canopy.glb")
    export_collection_glb(col_kiosk, "ecocharge_kiosk.glb")
    export_collection_glb(col_locker, "ecocharge_locker.glb")
    export_collection_glb(col_totem, "ecocharge_totem.glb")
    export_collection_glb(col_bays, "ecocharge_bays.glb")

    # Build unified named hierarchy & export single Draco-compressed production asset /models/station.glb!
    col_unified = build_unified_station_hierarchy(col_plinth, col_canopy, col_kiosk, col_locker, col_totem)
    export_collection_glb(col_unified, "station.glb", use_draco=True)
    print("STATION_BLENDER_DONE")


if __name__ == "__main__":
    main()
