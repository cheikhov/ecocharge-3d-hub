"""
ECOCHARGE 3D — Closed-In Algerian Neighborhood & Botanical Mediterranean Trees (Blender 5.3)
Builds two ultra-optimized, UV-mapped, material-batched GLBs for Three.js WebGL:
  1. public/models/algerian_neighborhood.glb
     - Warm sunlit Algerian chalk-white, cream, golden-ochre, and terracotta lime-stucco
       R+2/R+3 arcaded buildings enclosing the courtyard on 3 sides (left, back, right)
     - Real 3D semicircular Algerian arches (arcades), recessed shopfronts, striped café awnings,
       cobalt & teal louvered shutters (persiennes), wrought-iron balconies, terracotta roof eaves
     - Low Algerian courtyard perimeter wall with Zellige ceramic frieze, wrought-iron fence,
       travertine tree planters, Atlas cedar benches, courtyard Zellige fountain, and lanterns
  2. public/models/algerian_trees.glb
     - 4 realistic multi-branch Mediterranean bitter-orange (bigaradier) courtyard trees with
       fissured bark trunks, spreading limbs, and dense alpha-clipped botanical leaf-sprig canopies
     - 3 tall curving Algerian date palms (palmiers) with arched feathered 3D alpha-cutout fronds
     - Cascading alpha-clipped Algerian magenta Bougainvillea vines draping over the courtyard wall
"""

import math
import os
import random
import bpy
import bmesh
from mathutils import Euler, Vector

PROJECT_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
MODELS_DIR = os.path.join(PROJECT_ROOT, "public", "models")
TEXTURES_DIR = os.path.join(PROJECT_ROOT, "public", "textures")
BLENDER_DIR = os.path.join(PROJECT_ROOT, "blender")

os.makedirs(MODELS_DIR, exist_ok=True)
os.makedirs(BLENDER_DIR, exist_ok=True)

_IMAGE_CACHE = {}


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    _IMAGE_CACHE.clear()


def t2b(x, y, z):
    """Three.js (X right, Y up, Z front) -> Blender (X right, Y back, Z up)."""
    return Vector((x, -z, y))


def get_or_create_collection(name):
    col = bpy.data.collections.get(name)
    if col is None:
        col = bpy.data.collections.new(name)
        bpy.context.scene.collection.children.link(col)
    return col


def link_obj(obj, col):
    for c in list(obj.users_collection):
        c.objects.unlink(obj)
    col.objects.link(obj)


def load_tex(filename, colorspace="sRGB"):
    key = (filename, colorspace)
    if key in _IMAGE_CACHE:
        return _IMAGE_CACHE[key]
    path = os.path.join(TEXTURES_DIR, filename)
    img = bpy.data.images.load(path, check_existing=True)
    img.colorspace_settings.name = colorspace
    img.pack()
    _IMAGE_CACHE[key] = img
    return img


def apply_box_uv(bm, scale=0.35):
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


def make_gltf_pbr(
    name,
    base_color=(0.8, 0.8, 0.8, 1.0),
    metallic=0.0,
    roughness=0.72,
    albedo_file=None,
    normal_file=None,
    normal_strength=0.55,
    coat_weight=0.0,
    coat_roughness=0.1,
    alpha_clip=False,
):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = base_color
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if coat_weight > 0.0 and "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat_weight
        bsdf.inputs["Coat Roughness"].default_value = coat_roughness
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    if albedo_file:
        tex_img = nt.nodes.new("ShaderNodeTexImage")
        tex_img.image = load_tex(albedo_file, "sRGB")
        nt.links.new(tex_img.outputs["Color"], bsdf.inputs["Base Color"])
        if alpha_clip:
            nt.links.new(tex_img.outputs["Alpha"], bsdf.inputs["Alpha"])
            if hasattr(mat, "blend_method"):
                mat.blend_method = "CLIP"
            if hasattr(mat, "alpha_threshold"):
                mat.alpha_threshold = 0.45
            mat.use_backface_culling = False

    if normal_file:
        tex_n = nt.nodes.new("ShaderNodeTexImage")
        tex_n.image = load_tex(normal_file, "Non-Color")
        nmap = nt.nodes.new("ShaderNodeNormalMap")
        nmap.inputs["Strength"].default_value = normal_strength
        nt.links.new(tex_n.outputs["Color"], nmap.inputs["Color"])
        nt.links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])

    return mat


def make_emissive_mat(name, color, strength=4.2):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = color
    bsdf.inputs["Roughness"].default_value = 0.15
    if "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = color
        bsdf.inputs["Emission Strength"].default_value = strength
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


# ==============================================================================
# PRIMITIVE BUILDERS
# ==============================================================================
def add_box(name, size_three, pos_three, mat, col, rot_y_three=0.0, rot_x_three=0.0, rot_z_three=0.0, uv_scale=0.35, bevel=0.0):
    sx, sy, sz = size_three
    mesh = bpy.data.meshes.new(name + "_Mesh")
    obj = bpy.data.objects.new(name, mesh)

    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(sx, sz, sy), verts=bm.verts)
    if bevel > 0.0:
        bmesh.ops.bevel(
            bm,
            geom=list(bm.edges),
            offset=bevel,
            offset_type="OFFSET",
            segments=1,
            profile=0.5,
            affect="EDGES",
        )
    apply_box_uv(bm, scale=uv_scale)
    bm.to_mesh(mesh)
    bm.free()

    obj.location = t2b(*pos_three)
    obj.rotation_euler = Euler((rot_x_three, -rot_z_three, rot_y_three), "XYZ")
    obj.data.materials.append(mat)
    link_obj(obj, col)
    return obj


def add_cylinder(name, radius_bot, radius_top, height, pos_three, mat, col, segments=12, rot_x_three=0.0, rot_y_three=0.0, rot_z_three=0.0, uv_scale=0.6):
    mesh = bpy.data.meshes.new(name + "_Mesh")
    obj = bpy.data.objects.new(name, mesh)
    bm = bmesh.new()
    bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        cap_tris=False,
        segments=segments,
        radius1=radius_bot,
        radius2=radius_top,
        depth=height,
    )
    apply_box_uv(bm, scale=uv_scale)
    bm.to_mesh(mesh)
    bm.free()

    obj.location = t2b(*pos_three)
    obj.rotation_euler = Euler((rot_x_three, -rot_z_three, rot_y_three), "XYZ")
    obj.data.materials.append(mat)
    for p in obj.data.polygons:
        p.use_smooth = True
    link_obj(obj, col)
    return obj


def add_arch_opening(name_prefix, width, height, depth, pos_three, facing_yaw, mat_wall, mat_trim, mat_interior, col):
    cos_y = math.cos(facing_yaw)
    sin_y = math.sin(facing_yaw)
    px, py, pz = pos_three

    def local_to_world(lx, ly, lz):
        wx = px + lx * cos_y + lz * sin_y
        wy = py + ly
        wz = pz - lx * sin_y + lz * cos_y
        return (wx, wy, wz)

    arch_r = width * 0.36
    spring_h = height - arch_r - 0.32
    pier_w = (width - arch_r * 2.0) * 0.5

    add_box(f"{name_prefix}_PierL", (pier_w, height, depth), local_to_world(-width * 0.5 + pier_w * 0.5, height * 0.5, 0), mat_wall, col, rot_y_three=facing_yaw, uv_scale=0.32)
    add_box(f"{name_prefix}_PierR", (pier_w, height, depth), local_to_world(width * 0.5 - pier_w * 0.5, height * 0.5, 0), mat_wall, col, rot_y_three=facing_yaw, uv_scale=0.32)
    for sx in (-1, 1):
        cx = sx * (width * 0.5 - pier_w * 0.5)
        add_box(f"{name_prefix}_Cap_{sx}", (pier_w + 0.08, 0.14, depth + 0.08), local_to_world(cx, spring_h, 0), mat_trim, col, rot_y_three=facing_yaw)
        add_box(f"{name_prefix}_Base_{sx}", (pier_w + 0.08, 0.28, depth + 0.08), local_to_world(cx, 0.14, 0), mat_trim, col, rot_y_three=facing_yaw)

    mesh = bpy.data.meshes.new(name_prefix + "_ArchMesh")
    obj = bpy.data.objects.new(name_prefix + "_Arch", mesh)
    bm = bmesh.new()
    segs = 10
    top_y = height
    half_d = depth * 0.5
    inner_half_w = arch_r
    pts_arc = []
    pts_top = []
    for i in range(segs + 1):
        ang = math.pi * (1.0 - i / segs)
        ax = math.cos(ang) * inner_half_w
        ay = spring_h + math.sin(ang) * inner_half_w
        pts_arc.append((ax, ay))
        pts_top.append((ax, top_y))

    for i in range(segs):
        x0, y0 = pts_arc[i]
        x1, y1 = pts_arc[i + 1]
        tx0, ty0 = pts_top[i]
        tx1, ty1 = pts_top[i + 1]
        vf0 = bm.verts.new((x0, -half_d, y0))
        vf1 = bm.verts.new((x1, -half_d, y1))
        vf2 = bm.verts.new((tx1, -half_d, ty1))
        vf3 = bm.verts.new((tx0, -half_d, ty0))

        vb0 = bm.verts.new((x0, half_d, y0))
        vb1 = bm.verts.new((x1, half_d, y1))
        vb2 = bm.verts.new((tx1, half_d, ty1))
        vb3 = bm.verts.new((tx0, half_d, ty0))

        bm.faces.new((vf0, vf1, vf2, vf3))
        bm.faces.new((vb1, vb0, vb3, vb2))
        bm.faces.new((vf0, vb0, vb1, vf1))
        bm.faces.new((vf3, vf2, vb2, vb3))
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.001)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    apply_box_uv(bm, scale=0.32)
    bm.to_mesh(mesh)
    bm.free()

    obj.location = t2b(px, py, pz)
    obj.rotation_euler = Euler((0.0, 0.0, facing_yaw), "XYZ")
    obj.data.materials.append(mat_wall)
    link_obj(obj, col)

    add_box(f"{name_prefix}_ShopGlass", (arch_r * 2.05, spring_h + arch_r, 0.08), local_to_world(0, (spring_h + arch_r) * 0.5, -depth * 0.42), mat_interior, col, rot_y_three=facing_yaw)


def build_algerian_building(
    name,
    center_three,
    width,
    depth,
    floors,
    facing_yaw,
    mat_wall,
    mat_shutter,
    mat_awning,
    mats,
    col,
    has_awnings=True,
    has_water_tank=False,
):
    cos_y = math.cos(facing_yaw)
    sin_y = math.sin(facing_yaw)
    cx, cy, cz = center_three

    def l2w(lx, ly, lz):
        wx = cx + lx * cos_y + lz * sin_y
        wy = cy + ly
        wz = cz - lx * sin_y + lz * cos_y
        return (wx, wy, wz)

    ground_h = 3.15
    floor_h = 2.85
    total_h = ground_h + (floors - 1) * floor_h
    front_z = depth * 0.5

    add_box(f"{name}_CoreBack", (width, total_h, depth - 0.55), l2w(0, total_h * 0.5, -0.275), mat_wall, col, rot_y_three=facing_yaw, uv_scale=0.28)
    add_box(f"{name}_UpperFacade", (width, total_h - ground_h, 0.58), l2w(0, ground_h + (total_h - ground_h) * 0.5, front_z - 0.29), mat_wall, col, rot_y_three=facing_yaw, uv_scale=0.28)

    num_bays = max(2, int(round(width / 2.6)))
    bay_w = width / num_bays
    for b in range(num_bays):
        bx = -width * 0.5 + (b + 0.5) * bay_w
        add_arch_opening(
            f"{name}_Arch_{b}",
            bay_w,
            ground_h,
            0.55,
            l2w(bx, 0.0, front_z - 0.275),
            facing_yaw,
            mat_wall,
            mats["travertine"],
            mats["shop_glass"],
            col,
        )
        if has_awnings and (b % 2 == 0 or num_bays == 2):
            add_box(
                f"{name}_Awning_{b}",
                (bay_w * 0.78, 0.06, 1.05),
                l2w(bx, ground_h - 0.30, front_z + 0.42),
                mat_awning,
                col,
                rot_y_three=facing_yaw,
                rot_x_three=0.38,
                uv_scale=0.9,
            )
            add_box(
                f"{name}_AwningValance_{b}",
                (bay_w * 0.78, 0.22, 0.04),
                l2w(bx, ground_h - 0.58, front_z + 0.88),
                mat_awning,
                col,
                rot_y_three=facing_yaw,
                uv_scale=0.9,
            )

    add_box(f"{name}_BeltCourse", (width + 0.14, 0.18, 0.24), l2w(0, ground_h + 0.04, front_z + 0.04), mats["travertine"], col, rot_y_three=facing_yaw)
    add_box(f"{name}_TopCornice", (width + 0.24, 0.22, 0.34), l2w(0, total_h - 0.05, front_z + 0.10), mats["travertine"], col, rot_y_three=facing_yaw)

    for f in range(1, floors):
        fy = ground_h + (f - 1) * floor_h
        for b in range(num_bays):
            bx = -width * 0.5 + (b + 0.5) * bay_w
            is_balcony = (f == 1 and b == num_bays // 2) or (f == 2 and b % 2 == 0)
            win_w = 1.02
            win_h = 1.85 if is_balcony else 1.48
            win_cy = fy + (1.02 if is_balcony else 1.42)

            add_box(f"{name}_WinFrame_{f}_{b}", (win_w + 0.14, win_h + 0.14, 0.14), l2w(bx, win_cy, front_z + 0.01), mats["travertine"], col, rot_y_three=facing_yaw)
            add_box(f"{name}_WinGlass_{f}_{b}", (win_w, win_h, 0.06), l2w(bx, win_cy, front_z + 0.04), mats["window_glass"], col, rot_y_three=facing_yaw)
            add_box(f"{name}_WinMullionV_{f}_{b}", (0.045, win_h, 0.07), l2w(bx, win_cy, front_z + 0.055), mats["white_trim"], col, rot_y_three=facing_yaw)
            add_box(f"{name}_WinMullionH_{f}_{b}", (win_w, 0.045, 0.07), l2w(bx, win_cy + 0.15, front_z + 0.055), mats["white_trim"], col, rot_y_three=facing_yaw)

            sh_w = win_w * 0.48
            add_box(f"{name}_ShutterL_{f}_{b}", (sh_w, win_h, 0.05), l2w(bx - win_w * 0.5 - sh_w * 0.46, win_cy, front_z + 0.11), mat_shutter, col, rot_y_three=facing_yaw + 0.22)
            add_box(f"{name}_ShutterR_{f}_{b}", (sh_w, win_h, 0.05), l2w(bx + win_w * 0.5 + sh_w * 0.46, win_cy, front_z + 0.11), mat_shutter, col, rot_y_three=facing_yaw - 0.22)

            if is_balcony:
                bal_w = min(bay_w * 0.84, 2.05)
                bal_d = 0.72
                slab_y = fy + 0.08
                add_box(f"{name}_BalSlab_{f}_{b}", (bal_w, 0.14, bal_d), l2w(bx, slab_y, front_z + bal_d * 0.5), mats["travertine"], col, rot_y_three=facing_yaw)
                for csx in (-bal_w * 0.36, bal_w * 0.36):
                    add_box(f"{name}_BalCorbel_{f}_{b}_{csx:.1f}", (0.14, 0.24, bal_d * 0.7), l2w(bx + csx, slab_y - 0.16, front_z + bal_d * 0.35), mats["travertine"], col, rot_y_three=facing_yaw)
                rail_h = 0.92
                add_box(f"{name}_RailTopF_{f}_{b}", (bal_w, 0.04, 0.04), l2w(bx, slab_y + rail_h, front_z + bal_d - 0.04), mats["wrought_iron"], col, rot_y_three=facing_yaw)
                add_box(f"{name}_RailBotF_{f}_{b}", (bal_w, 0.035, 0.035), l2w(bx, slab_y + 0.14, front_z + bal_d - 0.04), mats["wrought_iron"], col, rot_y_three=facing_yaw)
                for side in (-1, 1):
                    add_box(f"{name}_RailSide_{f}_{b}_{side}", (0.04, 0.04, bal_d), l2w(bx + side * (bal_w * 0.5 - 0.02), slab_y + rail_h, front_z + bal_d * 0.5), mats["wrought_iron"], col, rot_y_three=facing_yaw)
                n_pickets = 9
                for p in range(n_pickets):
                    px_off = -bal_w * 0.46 + p * (bal_w * 0.92 / (n_pickets - 1))
                    add_box(f"{name}_Picket_{f}_{b}_{p}", (0.024, rail_h - 0.06, 0.024), l2w(bx + px_off, slab_y + rail_h * 0.5, front_z + bal_d - 0.04), mats["wrought_iron"], col, rot_y_three=facing_yaw)
            else:
                add_box(f"{name}_Sill_{f}_{b}", (win_w + 0.24, 0.09, 0.22), l2w(bx, win_cy - win_h * 0.5 - 0.05, front_z + 0.08), mats["travertine"], col, rot_y_three=facing_yaw)

    parapet_h = 0.68
    add_box(f"{name}_ParapetF", (width + 0.06, parapet_h, 0.24), l2w(0, total_h + parapet_h * 0.5, front_z - 0.10), mat_wall, col, rot_y_three=facing_yaw)
    add_box(f"{name}_ParapetL", (0.24, parapet_h, depth), l2w(-width * 0.5 + 0.12, total_h + parapet_h * 0.5, 0), mat_wall, col, rot_y_three=facing_yaw)
    add_box(f"{name}_ParapetR", (0.24, parapet_h, depth), l2w(width * 0.5 - 0.12, total_h + parapet_h * 0.5, 0), mat_wall, col, rot_y_three=facing_yaw)
    add_box(
        f"{name}_TerracottaEave",
        (width + 0.36, 0.12, 0.95),
        l2w(0, total_h + parapet_h + 0.08, front_z + 0.18),
        mats["terracotta_roof"],
        col,
        rot_y_three=facing_yaw,
        rot_x_three=0.34,
        uv_scale=0.85,
    )

    add_box(f"{name}_RoofBulkhead", (2.1, 1.35, 2.0), l2w(-width * 0.22, total_h + 0.68, -0.8), mat_wall, col, rot_y_three=facing_yaw)
    if has_water_tank:
        add_cylinder(f"{name}_WaterTank", 0.50, 0.50, 1.10, l2w(width * 0.24, total_h + 0.65, -0.5), mats["citerne_blue"], col, segments=14)


def build_courtyard_elements(mats, col):
    wall_z = -4.95
    add_box("CourtyardWall_Base", (19.0, 1.02, 0.34), (0, 0.51, wall_z), mats["stucco_white"], col, uv_scale=0.38)
    add_box("CourtyardWall_Zellige", (18.8, 0.28, 0.03), (0, 0.72, wall_z + 0.175), mats["zellige"], col, uv_scale=1.6)
    add_box("CourtyardWall_Coping", (19.1, 0.10, 0.42), (0, 1.06, wall_z), mats["travertine"], col, uv_scale=0.4)

    pilaster_xs = [-8.8, -5.8, -2.9, 0.0, 2.9, 5.8, 8.8]
    for idx, px in enumerate(pilaster_xs):
        add_box(f"WallPilaster_{idx}", (0.48, 1.82, 0.48), (px, 0.91, wall_z), mats["stucco_cream"], col, uv_scale=0.35)
        add_box(f"WallPilasterCap_{idx}", (0.56, 0.11, 0.56), (px, 1.86, wall_z), mats["travertine"], col)
        if idx in (1, 3, 5):
            add_cylinder(f"WallLampStem_{idx}", 0.035, 0.025, 0.46, (px, 2.12, wall_z), mats["wrought_iron"], col, segments=8)
            add_cylinder(f"WallLampGlass_{idx}", 0.11, 0.15, 0.28, (px, 2.42, wall_z), mats["warm_lantern"], col, segments=6)
            add_cylinder(f"WallLampRoof_{idx}", 0.19, 0.02, 0.14, (px, 2.62, wall_z), mats["wrought_iron"], col, segments=6)

    add_box("WallFence_TopRail", (17.6, 0.04, 0.04), (0, 1.72, wall_z), mats["wrought_iron"], col)
    add_box("WallFence_MidRail", (17.6, 0.03, 0.03), (0, 1.24, wall_z), mats["wrought_iron"], col)
    for i in range(68):
        fx = -8.4 + i * (16.8 / 67.0)
        if any(abs(fx - p) < 0.34 for p in pilaster_xs):
            continue
        add_box(f"WallFence_Picket_{i}", (0.022, 0.64, 0.022), (fx, 1.42, wall_z), mats["wrought_iron"], col)

    # 4 Travertine Courtyard Tree Planters (shifted gracefully outward to frame flanking facades!)
    planter_coords = [(-6.1, -2.7), (6.1, -2.7), (-7.5, 2.1), (7.5, 2.1)]
    for idx, (px, pz) in enumerate(planter_coords):
        add_box(f"TreePlanter_Base_{idx}", (1.52, 0.36, 1.52), (px, 0.18, pz), mats["travertine"], col, bevel=0.02)
        add_box(f"TreePlanter_Zellige_{idx}", (1.55, 0.13, 1.55), (px, 0.20, pz), mats["zellige"], col, uv_scale=1.8)
        add_box(f"TreePlanter_Rim_{idx}", (1.64, 0.09, 1.64), (px, 0.38, pz), mats["travertine"], col, bevel=0.015)
        add_box(f"TreePlanter_Soil_{idx}", (1.32, 0.10, 1.32), (px, 0.34, pz), mats["soil"], col)

    # 2 Cozy Atlas Cedar & Wrought-Iron Courtyard Benches
    for idx, (bx, bz, yaw) in enumerate([(-6.0, 0.25, math.pi * 0.5), (6.0, 0.25, -math.pi * 0.5)]):
        cos_y, sin_y = math.cos(yaw), math.sin(yaw)

        def b2w(lx, ly, lz):
            return (bx + lx * cos_y + lz * sin_y, ly, bz - lx * sin_y + lz * cos_y)

        for sx in (-0.72, 0.72):
            add_box(f"Bench_LegF_{idx}_{sx}", (0.06, 0.44, 0.06), b2w(sx, 0.22, 0.18), mats["wrought_iron"], col, rot_y_three=yaw)
            add_box(f"Bench_LegR_{idx}_{sx}", (0.06, 0.84, 0.06), b2w(sx, 0.42, -0.22), mats["wrought_iron"], col, rot_y_three=yaw)
            add_box(f"Bench_Arm_{idx}_{sx}", (0.06, 0.05, 0.46), b2w(sx, 0.62, -0.02), mats["wrought_iron"], col, rot_y_three=yaw)
        for s in range(3):
            add_box(f"Bench_Seat_{idx}_{s}", (1.68, 0.045, 0.11), b2w(0, 0.44, -0.10 + s * 0.13), mats["cedar_wood"], col, rot_y_three=yaw)
        for s in range(2):
            add_box(f"Bench_Back_{idx}_{s}", (1.68, 0.12, 0.04), b2w(0, 0.64 + s * 0.16, -0.21), mats["cedar_wood"], col, rot_y_three=yaw, rot_x_three=-0.12)

    # 4 Ornate Wrought-Iron Algerian Street Lanterns
    lantern_coords = [(-6.6, -0.9), (6.6, -0.9), (-7.8, 4.1), (7.8, 4.1)]
    for idx, (lx, lz) in enumerate(lantern_coords):
        add_cylinder(f"LampBase_{idx}", 0.14, 0.09, 0.65, (lx, 0.325, lz), mats["wrought_iron"], col, segments=10)
        add_cylinder(f"LampPole_{idx}", 0.055, 0.04, 3.35, (lx, 2.25, lz), mats["wrought_iron"], col, segments=10)
        add_cylinder(f"LampCollar_{idx}", 0.10, 0.06, 0.12, (lx, 3.88, lz), mats["wrought_iron"], col, segments=10)
        add_cylinder(f"LampGlass_{idx}", 0.13, 0.18, 0.36, (lx, 4.12, lz), mats["warm_lantern"], col, segments=6)
        add_cylinder(f"LampCap_{idx}", 0.23, 0.02, 0.18, (lx, 4.38, lz), mats["wrought_iron"], col, segments=6)

    # Decorative Algerian Zellige Courtyard Wall Fountain (back-left alcove)
    fx, fz = -4.2, -4.45
    add_box("Fountain_Basin", (1.35, 0.56, 0.78), (fx, 0.28, fz), mats["travertine"], col, bevel=0.02)
    add_box("Fountain_Zellige", (1.38, 0.32, 0.80), (fx, 0.28, fz), mats["zellige"], col, uv_scale=2.0)
    add_box("Fountain_Water", (1.10, 0.06, 0.54), (fx, 0.50, fz), mats["fountain_water"], col)
    add_box("Fountain_BackStele", (0.88, 1.48, 0.16), (fx, 0.74, fz - 0.34), mats["travertine"], col, bevel=0.02)
    add_box("Fountain_SteleTile", (0.64, 0.78, 0.03), (fx, 0.94, fz - 0.25), mats["zellige"], col, uv_scale=2.2)


# ==============================================================================
# REALISTIC BOTANICAL TREES, FEATHERED DATE PALMS & CASCADING BOUGAINVILLEA
# ==============================================================================
def add_organic_branch(bm_bark, p0, p1, r0, r1, segs=8):
    v0 = t2b(*p0)
    v1 = t2b(*p1)
    axis = v1 - v0
    if axis.length < 1e-4:
        return
    z_dir = axis.normalized()
    up_ref = Vector((1, 0, 0)) if abs(z_dir.z) > 0.9 else Vector((0, 0, 1))
    x_dir = z_dir.cross(up_ref).normalized()
    y_dir = z_dir.cross(x_dir).normalized()

    ring0 = []
    ring1 = []
    for i in range(segs):
        ang = 2.0 * math.pi * i / segs
        ca, sa = math.cos(ang), math.sin(ang)
        ring0.append(bm_bark.verts.new(v0 + (x_dir * ca + y_dir * sa) * r0))
        ring1.append(bm_bark.verts.new(v1 + (x_dir * ca + y_dir * sa) * r1))

    for i in range(segs):
        ni = (i + 1) % segs
        bm_bark.faces.new((ring0[i], ring0[ni], ring1[ni], ring1[i]))


def add_curved_leaf_card(bm, uv_layer, center_three, size, yaw, pitch, roll, bend=0.14):
    """
    Adds a gently arched 2x2 quad botanical foliage sprig card (exact [0..1] UVs)
    oriented in 3D so overlapping cards read as lush, natural, sunlit foliage from every angle!
    """
    rot = Euler((pitch, -roll, yaw), "XYZ").to_matrix()
    c_bl = t2b(*center_three)
    half = size * 0.5

    # 3x3 grid of vertices with gentle dome/arch curvature for natural 3D light catch
    grid = []
    for iy in range(3):
        v_coord = iy / 2.0
        row = []
        for ix in range(3):
            u_coord = ix / 2.0
            lx = (u_coord - 0.5) * size
            lz = (v_coord - 0.5) * size
            # Parabolic arch so card isn't flat cardboard
            ly = -bend * size * ((u_coord - 0.5) ** 2 + (v_coord - 0.5) ** 2) * 2.4
            pt = c_bl + rot @ Vector((lx, ly, lz))
            row.append((bm.verts.new(pt), u_coord, v_coord))
        grid.append(row)

    for iy in range(2):
        for ix in range(2):
            v00, u00, w00 = grid[iy][ix]
            v10, u10, w10 = grid[iy][ix + 1]
            v11, u11, w11 = grid[iy + 1][ix + 1]
            v01, u01, w01 = grid[iy + 1][ix]
            face = bm.faces.new((v00, v10, v11, v01))
            uvs = [(u00, w00), (u10, w10), (u11, w11), (u01, w01)]
            for loop, uv in zip(face.loops, uvs):
                loop[uv_layer].uv = uv


def add_leaf_sprig_star(bm, uv_layer, center_three, size, rng):
    """Places 3 intersecting angled curved leaf cards at a branch tip to form a full volumetric leafy bouquet."""
    base_yaw = rng.uniform(0, math.pi)
    for k in range(3):
        yaw = base_yaw + k * (math.pi / 3.0) + rng.uniform(-0.22, 0.22)
        pitch = rng.uniform(-0.48, 0.48)
        roll = rng.uniform(-0.35, 0.35)
        add_curved_leaf_card(bm, uv_layer, center_three, size * rng.uniform(0.88, 1.15), yaw, pitch, roll, bend=0.16)
    # Plus one cap card angled skyward to catch Mediterranean sunlight cleanly
    add_curved_leaf_card(
        bm,
        uv_layer,
        (center_three[0], center_three[1] + size * 0.14, center_three[2]),
        size * 0.92,
        rng.uniform(0, 6.28),
        math.pi * 0.42 + rng.uniform(-0.2, 0.2),
        rng.uniform(-0.3, 0.3),
        bend=0.18,
    )


def build_citrus_courtyard_tree(bm_bark, bm_leaves, uv_leaves, base_three, seed, scale=1.0):
    """
    Photorealistic Mediterranean Bitter-Orange (Bigaradier) courtyard tree:
    Curving trunk -> 5 main limbs -> 10 sub-branches -> 22 volumetric botanical alpha-clipped leaf bouquets!
    """
    rng = random.Random(seed)
    bx, by, bz = base_three
    trunk_h = 1.95 * scale
    lean_x = rng.uniform(-0.14, 0.14) * scale
    lean_z = rng.uniform(-0.14, 0.14) * scale

    p0 = (bx, by, bz)
    p1 = (bx + lean_x * 0.35, by + trunk_h * 0.36, bz + lean_z * 0.35)
    p2 = (bx + lean_x * 0.78, by + trunk_h * 0.72, bz + lean_z * 0.78)
    p3 = (bx + lean_x, by + trunk_h, bz + lean_z)
    add_organic_branch(bm_bark, p0, p1, 0.19 * scale, 0.15 * scale, segs=9)
    add_organic_branch(bm_bark, p1, p2, 0.15 * scale, 0.12 * scale, segs=9)
    add_organic_branch(bm_bark, p2, p3, 0.12 * scale, 0.10 * scale, segs=8)

    # Interior dense foliage core
    add_leaf_sprig_star(bm_leaves, uv_leaves, (p3[0], p3[1] + 0.85 * scale, p3[2]), 1.35 * scale, rng)

    n_limbs = 5
    for i in range(n_limbs):
        ang = (2.0 * math.pi * i / n_limbs) + rng.uniform(-0.24, 0.24)
        spread = rng.uniform(0.95, 1.30) * scale
        rise = rng.uniform(0.75, 1.25) * scale
        b_mid = (
            p3[0] + math.cos(ang) * spread * 0.52,
            p3[1] + rise * 0.54,
            p3[2] + math.sin(ang) * spread * 0.52,
        )
        b_end = (
            p3[0] + math.cos(ang) * spread,
            p3[1] + rise,
            p3[2] + math.sin(ang) * spread,
        )
        add_organic_branch(bm_bark, p3, b_mid, 0.08 * scale, 0.055 * scale, segs=7)
        add_organic_branch(bm_bark, b_mid, b_end, 0.055 * scale, 0.032 * scale, segs=6)

        # Two sub-twigs per limb
        for sub in (-1, 1):
            sang = ang + sub * rng.uniform(0.38, 0.62)
            s_end = (
                b_mid[0] + math.cos(sang) * 0.78 * scale,
                b_mid[1] + rng.uniform(0.45, 0.88) * scale,
                b_mid[2] + math.sin(sang) * 0.78 * scale,
            )
            add_organic_branch(bm_bark, b_mid, s_end, 0.042 * scale, 0.022 * scale, segs=5)
            add_leaf_sprig_star(bm_leaves, uv_leaves, s_end, rng.uniform(1.05, 1.28) * scale, rng)

        add_leaf_sprig_star(bm_leaves, uv_leaves, b_end, rng.uniform(1.12, 1.38) * scale, rng)

    # Crown apex bouquets
    add_leaf_sprig_star(bm_leaves, uv_leaves, (p3[0], p3[1] + 1.55 * scale, p3[2]), 1.38 * scale, rng)
    add_leaf_sprig_star(bm_leaves, uv_leaves, (p3[0] + 0.35 * scale, p3[1] + 1.32 * scale, p3[2] - 0.25 * scale), 1.15 * scale, rng)


def build_algerian_date_palm(bm_bark, bm_palm, uv_palm, base_three, height, curve_vec, seed):
    """
    Graceful curving Algerian Date Palm (Palmier) with segmented fibrous trunk and
    16 arched, V-folded alpha-clipped feathered palm fronds mapped cleanly [0..1]!
    """
    rng = random.Random(seed)
    bx, by, bz = base_three
    cx, cz = curve_vec
    segs = 10
    pts = []
    for i in range(segs + 1):
        t = i / segs
        pts.append((bx + cx * (t ** 1.45), by + height * t, bz + cz * (t ** 1.45)))

    for i in range(segs):
        t0 = i / segs
        t1 = (i + 1) / segs
        r0 = 0.26 - 0.09 * t0 + (0.04 if i == 0 else 0.0)
        r1 = 0.26 - 0.09 * t1 + (0.04 if i == segs - 1 else 0.0)
        add_organic_branch(bm_bark, pts[i], pts[i + 1], r0, r1, segs=9)

    crown = pts[-1]
    tiers = [
        (9, 2.55, 0.28, -0.82),  # lower graceful arching fronds
        (7, 2.05, 0.72, -0.46),  # upper rising sunlit fronds
    ]
    for tier_idx, (count, frond_len, start_pitch, droop) in enumerate(tiers):
        for i in range(count):
            yaw = (2.0 * math.pi * i / count) + tier_idx * 0.36 + rng.uniform(-0.12, 0.12)
            flen = frond_len * rng.uniform(0.92, 1.08)
            dx, dz = math.cos(yaw), math.sin(yaw)
            sx, sz = -dz, dx
            half_w = 0.62

            steps = 7
            ring_verts = []
            for s in range(steps + 1):
                v_uv = s / steps  # 0 at base, 1 at tip
                r_dist = flen * v_uv
                y_off = math.sin(start_pitch) * r_dist + droop * (v_uv ** 1.85) * flen * 0.56
                px = crown[0] + dx * r_dist
                py = crown[1] + y_off
                pz = crown[2] + dz * r_dist
                # V-folded 3-vertex cross section (left edge, center rachis, right edge)
                vl = bm_palm.verts.new(t2b(px + sx * half_w, py - 0.14, pz + sz * half_w))
                vc = bm_palm.verts.new(t2b(px, py + 0.03, pz))
                vr = bm_palm.verts.new(t2b(px - sx * half_w, py - 0.14, pz - sz * half_w))
                ring_verts.append((vl, vc, vr, v_uv))

            for s in range(steps):
                vl0, vc0, vr0, v0 = ring_verts[s]
                vl1, vc1, vr1, v1 = ring_verts[s + 1]
                f_left = bm_palm.faces.new((vl0, vc0, vc1, vl1))
                for loop, uv in zip(f_left.loops, [(0.0, v0), (0.5, v0), (0.5, v1), (0.0, v1)]):
                    loop[uv_palm].uv = uv
                f_right = bm_palm.faces.new((vc0, vr0, vr1, vc1))
                for loop, uv in zip(f_right.loops, [(0.5, v0), (1.0, v0), (1.0, v1), (0.5, v1)]):
                    loop[uv_palm].uv = uv


def build_bougainvillea_drapes(bm_boug, uv_boug):
    """Lush cascading alpha-clipped Algerian magenta Bougainvillea draping organically over the cream courtyard wall."""
    spots = [
        (-7.3, 1.48, -4.72, 1.15, 310),
        (-4.8, 1.42, -4.74, 0.92, 315),
        (-1.45, 1.46, -4.72, 1.02, 320),
        (1.65, 1.42, -4.72, 0.96, 330),
        (7.2, 1.48, -4.72, 1.15, 340),
    ]
    for cx, cy, cz, sc, seed in spots:
        rng = random.Random(seed)
        # Main draping cascade cards hugging top & front of courtyard wall
        for k in range(5):
            ox = cx + (k - 2) * 0.34 * sc + rng.uniform(-0.08, 0.08)
            oy = cy + rng.uniform(-0.24, 0.22) * sc
            oz = cz + rng.uniform(-0.04, 0.18) * sc
            add_curved_leaf_card(
                bm_boug,
                uv_boug,
                (ox, oy, oz),
                0.98 * sc * rng.uniform(0.85, 1.15),
                rng.uniform(-0.55, 0.55),
                rng.uniform(-0.35, 0.45),
                rng.uniform(-0.35, 0.35),
                bend=0.18,
            )


def bmesh_to_object(name, bm, mat, col, auto_box_uv_scale=None, smooth=True):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if auto_box_uv_scale is not None:
        apply_box_uv(bm, scale=auto_box_uv_scale)
    mesh = bpy.data.meshes.new(name + "_Mesh")
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.data.materials.append(mat)
    if smooth:
        for p in obj.data.polygons:
            p.use_smooth = True
    link_obj(obj, col)
    return obj


def merge_collection_by_material(col, prefix):
    groups = {}
    for obj in list(col.objects):
        if obj.type != "MESH" or not obj.data.materials:
            continue
        mat_name = obj.data.materials[0].name
        groups.setdefault(mat_name, []).append(obj)

    for mat_name, objs in groups.items():
        if len(objs) <= 1:
            continue
        bpy.ops.object.select_all(action="DESELECT")
        for o in objs:
            o.select_set(True)
        bpy.context.view_layer.objects.active = objs[0]
        bpy.ops.object.join()
        joined = bpy.context.view_layer.objects.active
        joined.name = f"{prefix}_{mat_name}"


def export_collection_glb(col, filename, image_format="JPEG"):
    bpy.ops.object.select_all(action="DESELECT")
    for obj in col.objects:
        obj.select_set(True)
    out_path = os.path.join(MODELS_DIR, filename)
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_apply=True,
        export_materials="EXPORT",
        export_image_format=image_format,
        export_jpeg_quality=86,
    )
    kb = os.path.getsize(out_path) / 1024.0
    print(f"Exported {filename}: {kb:.1f} KB ({len(col.objects)} batched meshes)")


def main():
    clear_scene()

    # ==========================================================================
    # SUNLIT ALGERIAN ARCHITECTURAL MATERIALS (ALL backed by real disk JPEGs!)
    # ==========================================================================
    mats = {
        "stucco_white": make_gltf_pbr(
            "Algerian_Stucco_White",
            base_color=(1.0, 1.0, 1.0, 1.0),
            roughness=0.84,
            albedo_file="stucco_white.jpg",
            normal_file="algerian_stucco_normal.jpg",
            normal_strength=0.45,
        ),
        "stucco_cream": make_gltf_pbr(
            "Algerian_Stucco_Cream",
            base_color=(1.0, 1.0, 1.0, 1.0),
            roughness=0.84,
            albedo_file="stucco_cream.jpg",
            normal_file="algerian_stucco_normal.jpg",
            normal_strength=0.48,
        ),
        "stucco_ochre": make_gltf_pbr(
            "Algerian_Stucco_Ochre",
            base_color=(1.0, 1.0, 1.0, 1.0),
            roughness=0.85,
            albedo_file="stucco_ochre.jpg",
            normal_file="algerian_stucco_normal.jpg",
            normal_strength=0.48,
        ),
        "stucco_terracotta": make_gltf_pbr(
            "Algerian_Stucco_Terracotta",
            base_color=(1.0, 1.0, 1.0, 1.0),
            roughness=0.86,
            albedo_file="stucco_terracotta.jpg",
            normal_file="algerian_stucco_normal.jpg",
            normal_strength=0.48,
        ),
        "travertine": make_gltf_pbr(
            "Algerian_Travertine",
            base_color=(1.0, 1.0, 1.0, 1.0),
            roughness=0.68,
            albedo_file="travertine.jpg",
            normal_file="algerian_stucco_normal.jpg",
            normal_strength=0.35,
        ),
        "zellige": make_gltf_pbr(
            "Algerian_Zellige_Tile",
            base_color=(1.0, 1.0, 1.0, 1.0),
            metallic=0.04,
            roughness=0.18,
            albedo_file="algerian_zellige_albedo.jpg",
            normal_file="algerian_zellige_normal.jpg",
            normal_strength=0.58,
            coat_weight=0.85,
            coat_roughness=0.07,
        ),
        "terracotta_roof": make_gltf_pbr(
            "Terracotta_Clay_Roof",
            base_color=(1.0, 1.0, 1.0, 1.0),
            roughness=0.74,
            albedo_file="terracotta_roof_albedo.jpg",
            normal_file="terracotta_roof_normal.jpg",
            normal_strength=0.72,
        ),
        "shutter_cobalt": make_gltf_pbr("Shutter_Cobalt_Blue", base_color=(0.14, 0.38, 0.68, 1.0), roughness=0.52),
        "shutter_teal": make_gltf_pbr("Shutter_Med_Teal", base_color=(0.12, 0.48, 0.50, 1.0), roughness=0.52),
        "awning_emerald": make_gltf_pbr("Awning_Emerald", base_color=(1.0, 1.0, 1.0, 1.0), roughness=0.78, albedo_file="awning_emerald.jpg"),
        "awning_terracotta": make_gltf_pbr("Awning_Terracotta", base_color=(1.0, 1.0, 1.0, 1.0), roughness=0.78, albedo_file="awning_terracotta.jpg"),
        "awning_navy": make_gltf_pbr("Awning_Med_Navy", base_color=(1.0, 1.0, 1.0, 1.0), roughness=0.78, albedo_file="awning_navy.jpg"),
        "wrought_iron": make_gltf_pbr("Wrought_Iron", base_color=(0.09, 0.10, 0.12, 1.0), metallic=0.80, roughness=0.38),
        "white_trim": make_gltf_pbr("Window_White_Trim", base_color=(0.95, 0.94, 0.90, 1.0), roughness=0.45),
        "window_glass": make_gltf_pbr("Algerian_Window_Glass", base_color=(0.11, 0.20, 0.29, 1.0), metallic=0.25, roughness=0.07, coat_weight=1.0, coat_roughness=0.03),
        "shop_glass": make_gltf_pbr("Shop_Interior_Glass", base_color=(0.11, 0.14, 0.17, 1.0), metallic=0.18, roughness=0.10, coat_weight=0.9),
        "cedar_wood": make_gltf_pbr("Atlas_Cedar_Wood", base_color=(0.48, 0.27, 0.14, 1.0), roughness=0.64),
        "citerne_blue": make_gltf_pbr("Rooftop_WaterTank", base_color=(0.24, 0.48, 0.72, 1.0), metallic=0.05, roughness=0.42),
        "soil": make_gltf_pbr("Planter_Soil", base_color=(0.20, 0.14, 0.09, 1.0), roughness=0.94),
        "fountain_water": make_gltf_pbr("Fountain_Turquoise_Water", base_color=(0.12, 0.58, 0.66, 1.0), metallic=0.12, roughness=0.06, coat_weight=1.0),
        "warm_lantern": make_emissive_mat("Warm_Street_Lantern", (1.0, 0.86, 0.56, 1.0), strength=4.2),
    }

    tree_mats = {
        "bark": make_gltf_pbr(
            "Olive_Citrus_Bark",
            base_color=(1.0, 1.0, 1.0, 1.0),
            roughness=0.88,
            albedo_file="bark_albedo.jpg",
            normal_file="bark_normal.jpg",
            normal_strength=0.85,
        ),
        "citrus_leaves": make_gltf_pbr(
            "Citrus_Leaf_Botanical",
            base_color=(1.0, 1.0, 1.0, 1.0),
            roughness=0.58,
            albedo_file="med_tree_leaves.png",
            alpha_clip=True,
        ),
        "palm_frond": make_gltf_pbr(
            "Algerian_Palm_Frond",
            base_color=(1.0, 1.0, 1.0, 1.0),
            roughness=0.54,
            albedo_file="palm_frond_alpha.png",
            alpha_clip=True,
        ),
        "bougainvillea": make_gltf_pbr(
            "Bougainvillea_Vine_Botanical",
            base_color=(1.0, 1.0, 1.0, 1.0),
            roughness=0.56,
            albedo_file="bougainvillea_vine.png",
            alpha_clip=True,
        ),
    }

    # ==========================================================================
    # 1. CLOSED-IN ALGERIAN NEIGHBORHOOD (algerian_neighborhood.glb)
    # ==========================================================================
    col_nb = get_or_create_collection("Algerian_Neighborhood")

    # Back enclosing row (R+2 / R+3 staggered heights so terracotta roofs & azure sky read cleanly!)
    build_algerian_building(
        "BackBldg_1", (-10.8, 0.0, -10.8), 7.2, 5.4, 2, 0.0,
        mats["stucco_cream"], mats["shutter_cobalt"], mats["awning_terracotta"], mats, col_nb, has_water_tank=True,
    )
    build_algerian_building(
        "BackBldg_2", (-3.6, 0.0, -11.0), 7.2, 5.8, 3, 0.0,
        mats["stucco_white"], mats["shutter_cobalt"], mats["awning_emerald"], mats, col_nb, has_water_tank=False,
    )
    build_algerian_building(
        "BackBldg_3", (3.6, 0.0, -10.7), 7.2, 5.2, 2, 0.0,
        mats["stucco_ochre"], mats["shutter_teal"], mats["awning_navy"], mats, col_nb, has_water_tank=True,
    )
    build_algerian_building(
        "BackBldg_4", (10.8, 0.0, -10.9), 7.2, 5.6, 3, 0.0,
        mats["stucco_terracotta"], mats["shutter_cobalt"], mats["awning_emerald"], mats, col_nb, has_water_tank=False,
    )

    # Left enclosing wing (front facade along x = -9.6, facing +X into the placette!)
    build_algerian_building(
        "LeftBldg_1", (-12.4, 0.0, -4.4), 6.4, 5.6, 3, math.pi * 0.5,
        mats["stucco_white"], mats["shutter_teal"], mats["awning_emerald"], mats, col_nb, has_water_tank=True,
    )
    build_algerian_building(
        "LeftBldg_2", (-12.5, 0.0, 1.8), 6.0, 5.6, 2, math.pi * 0.5,
        mats["stucco_ochre"], mats["shutter_cobalt"], mats["awning_terracotta"], mats, col_nb, has_water_tank=False,
    )

    # Right enclosing wing (front facade along x = +9.6, facing -X into the placette!)
    build_algerian_building(
        "RightBldg_1", (12.4, 0.0, -4.4), 6.4, 5.6, 3, -math.pi * 0.5,
        mats["stucco_cream"], mats["shutter_cobalt"], mats["awning_navy"], mats, col_nb, has_water_tank=False,
    )
    build_algerian_building(
        "RightBldg_2", (12.5, 0.0, 1.8), 6.0, 5.6, 2, -math.pi * 0.5,
        mats["stucco_white"], mats["shutter_teal"], mats["awning_terracotta"], mats, col_nb, has_water_tank=True,
    )

    build_courtyard_elements(mats, col_nb)
    merge_collection_by_material(col_nb, "NB")

    # ==========================================================================
    # 2. BOTANICAL ALGERIAN TREES, FEATHERED DATE PALMS & BOUGAINVILLEA
    # ==========================================================================
    col_trees = get_or_create_collection("Algerian_Trees")
    bm_bark = bmesh.new()
    bm_leaves = bmesh.new()
    uv_leaves = bm_leaves.loops.layers.uv.verify()
    bm_palm = bmesh.new()
    uv_palm = bm_palm.loops.layers.uv.verify()
    bm_boug = bmesh.new()
    uv_boug = bm_boug.loops.layers.uv.verify()

    citrus_specs = [
        ((-6.1, 0.34, -2.7), 101, 1.00),
        ((6.1, 0.34, -2.7), 202, 1.04),
        ((-7.5, 0.34, 2.1), 303, 0.92),
        ((7.5, 0.34, 2.1), 404, 0.96),
    ]
    for pos, seed, sc in citrus_specs:
        build_citrus_courtyard_tree(bm_bark, bm_leaves, uv_leaves, pos, seed, scale=sc)

    palm_specs = [
        ((-7.4, 0.0, -5.85), 5.8, (0.45, 0.25), 501),
        ((0.4, 0.0, -6.15), 6.4, (-0.30, 0.20), 502),
        ((7.6, 0.0, -5.75), 5.6, (-0.42, 0.28), 503),
    ]
    for pos, h, curve, seed in palm_specs:
        build_algerian_date_palm(bm_bark, bm_palm, uv_palm, pos, h, curve, seed)

    build_bougainvillea_drapes(bm_boug, uv_boug)

    bmesh_to_object("Trees_Bark_Trunks", bm_bark, tree_mats["bark"], col_trees, auto_box_uv_scale=0.9, smooth=True)
    bmesh_to_object("Trees_Citrus_Canopies", bm_leaves, tree_mats["citrus_leaves"], col_trees, auto_box_uv_scale=None, smooth=True)
    bmesh_to_object("Trees_Palm_Fronds", bm_palm, tree_mats["palm_frond"], col_trees, auto_box_uv_scale=None, smooth=True)
    bmesh_to_object("Trees_Bougainvillea_Vines", bm_boug, tree_mats["bougainvillea"], col_trees, auto_box_uv_scale=None, smooth=True)

    blend_path = os.path.join(BLENDER_DIR, "algerian_neighborhood.blend")
    bpy.ops.wm.save_as_mainfile(filepath=blend_path)
    print(f"Saved Blender scene: {blend_path}")

    export_collection_glb(col_nb, "algerian_neighborhood.glb", image_format="JPEG")
    export_collection_glb(col_trees, "algerian_trees.glb", image_format="AUTO")
    print("NEIGHBORHOOD_BLENDER_DONE")


if __name__ == "__main__":
    main()
