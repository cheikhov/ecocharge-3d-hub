"""
ECOCHARGE 3D — High-Detail Architectural Algerian Neighborhood & Botanical Trees (Blender 5.3)
Eliminates all low-poly boxiness with real 3D architectural relief while merging by material
for ultra-fast WebGL performance:
  - 20-segment smooth semicircular Algerian arcades with raised stone architrave rings & keystones
  - Warm illuminated wooden café/boutique shopfronts behind arches (exact [0..1] planar UVs)
  - Recessed window reveals with molded pediments, corbeled sills & exact-[0..1] slatted louvered shutters
  - Ornate wrought-iron balcony railings with decorative top frieze rings + terracotta flower pots
  - Real 3D corrugated terracotta clay barrel roof tiles (tuiles rondes) overhanging every cornice
  - Multi-tier travertine planters, Zellige wall fountain with brass spout, scrolled wrought-iron lanterns
  - Multi-branch smooth bark citrus trees, ringed date palms with date clusters, cascading Bougainvillea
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


def apply_front_unit_uv(bm, sx, sy):
    """Maps a box's local X in [-sx/2..sx/2] and Blender Z (Three Y) in [-sy/2..sy/2] cleanly to [0..1] UVs."""
    uv_layer = bm.loops.layers.uv.verify()
    inv_x = 1.0 / max(1e-4, sx)
    inv_y = 1.0 / max(1e-4, sy)
    for face in bm.faces:
        for loop in face.loops:
            co = loop.vert.co
            u = co.x * inv_x + 0.5
            v = co.z * inv_y + 0.5
            loop[uv_layer].uv = (u, v)


def make_gltf_pbr(
    name,
    base_color=(0.8, 0.8, 0.8, 1.0),
    metallic=0.0,
    roughness=0.72,
    albedo_file=None,
    normal_file=None,
    rough_file=None,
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

    if rough_file:
        tex_r = nt.nodes.new("ShaderNodeTexImage")
        tex_r.image = load_tex(rough_file, "Non-Color")
        nt.links.new(tex_r.outputs["Color"], bsdf.inputs["Roughness"])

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
def add_box(
    name,
    size_three,
    pos_three,
    mat,
    col,
    rot_y_three=0.0,
    rot_x_three=0.0,
    rot_z_three=0.0,
    uv_scale=0.35,
    bevel=0.0,
    front_unit_uv=False,
):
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
    if front_unit_uv:
        apply_front_unit_uv(bm, sx, sy)
    else:
        apply_box_uv(bm, scale=uv_scale)
    bm.to_mesh(mesh)
    bm.free()

    obj.location = t2b(*pos_three)
    obj.rotation_euler = Euler((rot_x_three, -rot_z_three, rot_y_three), "XYZ")
    obj.data.materials.append(mat)
    if bevel > 0.0:
        for p in obj.data.polygons:
            p.use_smooth = True
    link_obj(obj, col)
    return obj


def add_cylinder(name, radius_bot, radius_top, height, pos_three, mat, col, segments=16, rot_x_three=0.0, rot_y_three=0.0, rot_z_three=0.0, uv_scale=0.6):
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


def add_torus_ring(name, major_r, minor_r, pos_three, mat, col, rot_y_three=0.0, major_segs=14, minor_segs=6):
    """Creates a delicate circular wrought-iron scroll ring in the local XY plane facing +Z."""
    mesh = bpy.data.meshes.new(name + "_Mesh")
    obj = bpy.data.objects.new(name, mesh)
    bm = bmesh.new()
    rings = []
    for i in range(major_segs):
        a = 2.0 * math.pi * i / major_segs
        ca, sa = math.cos(a), math.sin(a)
        ring = []
        for j in range(minor_segs):
            b = 2.0 * math.pi * j / minor_segs
            cb, sb = math.cos(b), math.sin(b)
            r = major_r + cb * minor_r
            x = r * ca
            z = r * sa
            y = sb * minor_r
            ring.append(bm.verts.new((x, y, z)))
        rings.append(ring)
    for i in range(major_segs):
        ni = (i + 1) % major_segs
        for j in range(minor_segs):
            nj = (j + 1) % minor_segs
            bm.faces.new((rings[i][j], rings[ni][j], rings[ni][nj], rings[i][nj]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    apply_box_uv(bm, scale=2.0)
    bm.to_mesh(mesh)
    bm.free()

    obj.location = t2b(*pos_three)
    obj.rotation_euler = Euler((0.0, 0.0, rot_y_three), "XYZ")
    obj.data.materials.append(mat)
    for p in obj.data.polygons:
        p.use_smooth = True
    link_obj(obj, col)
    return obj


def add_arch_opening(name_prefix, width, height, depth, pos_three, facing_yaw, mat_wall, mat_trim, mat_shop, col):
    """
    High-detail 20-segment semicircular Algerian archway with:
    - Molded stepped stone pier bases & capitals
    - Smooth 20-segment arched spandrel & intrados
    - Raised travertine architrave molding ring + carved central keystone
    - Warm illuminated wooden café/boutique shopfront mapped [0..1] inside the arcade
    """
    cos_y = math.cos(facing_yaw)
    sin_y = math.sin(facing_yaw)
    px, py, pz = pos_three

    def local_to_world(lx, ly, lz):
        wx = px + lx * cos_y + lz * sin_y
        wy = py + ly
        wz = pz - lx * sin_y + lz * cos_y
        return (wx, wy, wz)

    arch_r = width * 0.365
    spring_h = height - arch_r - 0.30
    pier_w = (width - arch_r * 2.0) * 0.5

    add_box(f"{name_prefix}_PierL", (pier_w, height, depth), local_to_world(-width * 0.5 + pier_w * 0.5, height * 0.5, 0), mat_wall, col, rot_y_three=facing_yaw, uv_scale=0.30, bevel=0.014)
    add_box(f"{name_prefix}_PierR", (pier_w, height, depth), local_to_world(width * 0.5 - pier_w * 0.5, height * 0.5, 0), mat_wall, col, rot_y_three=facing_yaw, uv_scale=0.30, bevel=0.014)
    for sx in (-1, 1):
        cx = sx * (width * 0.5 - pier_w * 0.5)
        add_box(f"{name_prefix}_CapA_{sx}", (pier_w + 0.10, 0.11, depth + 0.10), local_to_world(cx, spring_h, 0), mat_trim, col, rot_y_three=facing_yaw, bevel=0.012)
        add_box(f"{name_prefix}_CapB_{sx}", (pier_w + 0.05, 0.08, depth + 0.05), local_to_world(cx, spring_h - 0.09, 0), mat_trim, col, rot_y_three=facing_yaw, bevel=0.008)
        add_box(f"{name_prefix}_BaseA_{sx}", (pier_w + 0.12, 0.24, depth + 0.10), local_to_world(cx, 0.12, 0), mat_trim, col, rot_y_three=facing_yaw, bevel=0.014)
        add_box(f"{name_prefix}_BaseB_{sx}", (pier_w + 0.06, 0.12, depth + 0.06), local_to_world(cx, 0.29, 0), mat_trim, col, rot_y_three=facing_yaw, bevel=0.008)

    # 20-segment smooth arched spandrel wall
    mesh = bpy.data.meshes.new(name_prefix + "_ArchMesh")
    obj = bpy.data.objects.new(name_prefix + "_Arch", mesh)
    bm = bmesh.new()
    segs = 20
    top_y = height
    half_d = depth * 0.5
    pts_arc = []
    pts_top = []
    for i in range(segs + 1):
        ang = math.pi * (1.0 - i / segs)
        ax = math.cos(ang) * arch_r
        ay = spring_h + math.sin(ang) * arch_r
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
    apply_box_uv(bm, scale=0.30)
    bm.to_mesh(mesh)
    bm.free()

    obj.location = t2b(px, py, pz)
    obj.rotation_euler = Euler((0.0, 0.0, facing_yaw), "XYZ")
    obj.data.materials.append(mat_wall)
    link_obj(obj, col)

    # Raised decorative travertine architrave ring around the semicircle + central carved keystone!
    ring_mesh = bpy.data.meshes.new(name_prefix + "_ArchRingMesh")
    ring_obj = bpy.data.objects.new(name_prefix + "_ArchRing", ring_mesh)
    bm_r = bmesh.new()
    r_in = arch_r - 0.005
    r_out = arch_r + 0.115
    y_front = -half_d - 0.045
    y_back = -half_d + 0.02
    for i in range(segs):
        a0 = math.pi * (1.0 - i / segs)
        a1 = math.pi * (1.0 - (i + 1) / segs)
        ix0, iz0 = math.cos(a0) * r_in, spring_h + math.sin(a0) * r_in
        ix1, iz1 = math.cos(a1) * r_in, spring_h + math.sin(a1) * r_in
        ox0, oz0 = math.cos(a0) * r_out, spring_h + math.sin(a0) * r_out
        ox1, oz1 = math.cos(a1) * r_out, spring_h + math.sin(a1) * r_out
        v0 = bm_r.verts.new((ix0, y_front, iz0))
        v1 = bm_r.verts.new((ix1, y_front, iz1))
        v2 = bm_r.verts.new((ox1, y_front, oz1))
        v3 = bm_r.verts.new((ox0, y_front, oz0))
        b0 = bm_r.verts.new((ix0, y_back, iz0))
        b1 = bm_r.verts.new((ix1, y_back, iz1))
        b2 = bm_r.verts.new((ox1, y_back, oz1))
        b3 = bm_r.verts.new((ox0, y_back, oz0))
        bm_r.faces.new((v0, v1, v2, v3))
        bm_r.faces.new((v3, v2, b2, b3))
        bm_r.faces.new((v0, b0, b1, v1))
    bmesh.ops.remove_doubles(bm_r, verts=bm_r.verts, dist=0.001)
    bmesh.ops.recalc_face_normals(bm_r, faces=bm_r.faces)
    apply_box_uv(bm_r, scale=0.6)
    bm_r.to_mesh(ring_mesh)
    bm_r.free()
    ring_obj.location = t2b(px, py, pz)
    ring_obj.rotation_euler = Euler((0.0, 0.0, facing_yaw), "XYZ")
    ring_obj.data.materials.append(mat_trim)
    link_obj(ring_obj, col)

    # Carved travertine keystone at the crown of the arch
    add_box(f"{name_prefix}_Keystone", (0.16, 0.22, 0.09), local_to_world(0, spring_h + arch_r + 0.06, half_d + 0.045), mat_trim, col, rot_y_three=facing_yaw, bevel=0.015)

    # Recessed illuminated wooden café / boutique shopfront inside the arcade (exact [0..1] UVs!)
    shop_h = spring_h + arch_r
    add_box(
        f"{name_prefix}_Shopfront",
        (arch_r * 2.02, shop_h, 0.08),
        local_to_world(0, shop_h * 0.5, -depth * 0.42),
        mat_shop,
        col,
        rot_y_three=facing_yaw,
        front_unit_uv=True,
    )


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

    ground_h = 3.18
    floor_h = 2.86
    total_h = ground_h + (floors - 1) * floor_h
    front_z = depth * 0.5

    # Main upper body + stone base dado skirting
    add_box(f"{name}_CoreBack", (width, total_h, depth - 0.58), l2w(0, total_h * 0.5, -0.29), mat_wall, col, rot_y_three=facing_yaw, uv_scale=0.26)
    add_box(f"{name}_UpperFacade", (width, total_h - ground_h, 0.60), l2w(0, ground_h + (total_h - ground_h) * 0.5, front_z - 0.30), mat_wall, col, rot_y_three=facing_yaw, uv_scale=0.26)

    # Corner stone quoins (alternating travertine blocks framing the building edges!)
    for q_idx in range(int(total_h / 0.55)):
        qy = 0.32 + q_idx * 0.55
        if qy > total_h - 0.3:
            break
        qw = 0.34 if q_idx % 2 == 0 else 0.22
        for side in (-1, 1):
            add_box(f"{name}_Quoin_{side}_{q_idx}", (qw, 0.42, 0.06), l2w(side * (width * 0.5 - qw * 0.5), qy, front_z + 0.015), mats["travertine"], col, rot_y_three=facing_yaw, bevel=0.01)

    # Ground-floor Algerian semicircular arcades
    num_bays = max(2, int(round(width / 2.6)))
    bay_w = width / num_bays
    for b in range(num_bays):
        bx = -width * 0.5 + (b + 0.5) * bay_w
        add_arch_opening(
            f"{name}_Arch_{b}",
            bay_w,
            ground_h,
            0.58,
            l2w(bx, 0.0, front_z - 0.29),
            facing_yaw,
            mat_wall,
            mats["travertine"],
            mats["shopfront"],
            col,
        )
        if has_awnings and (b % 2 == 0 or num_bays == 2):
            add_box(
                f"{name}_Awning_{b}",
                (bay_w * 0.80, 0.055, 1.06),
                l2w(bx, ground_h - 0.28, front_z + 0.44),
                mat_awning,
                col,
                rot_y_three=facing_yaw,
                rot_x_three=0.38,
                uv_scale=0.95,
                bevel=0.01,
            )
            add_box(
                f"{name}_AwningValance_{b}",
                (bay_w * 0.80, 0.22, 0.035),
                l2w(bx, ground_h - 0.56, front_z + 0.90),
                mat_awning,
                col,
                rot_y_three=facing_yaw,
                uv_scale=0.95,
            )
            # Slender wrought-iron awning support arms
            for ax_s in (-1, 1):
                add_box(
                    f"{name}_AwningArm_{b}_{ax_s}",
                    (0.028, 0.028, 0.85),
                    l2w(bx + ax_s * bay_w * 0.37, ground_h - 0.52, front_z + 0.42),
                    mats["wrought_iron"],
                    col,
                    rot_y_three=facing_yaw,
                    rot_x_three=-0.22,
                )

    # Stepped travertine stringcourse cornice above ground floor & double-molded top cornice
    add_box(f"{name}_BeltCourseA", (width + 0.18, 0.15, 0.28), l2w(0, ground_h + 0.04, front_z + 0.05), mats["travertine"], col, rot_y_three=facing_yaw, bevel=0.015)
    add_box(f"{name}_BeltCourseB", (width + 0.10, 0.09, 0.18), l2w(0, ground_h - 0.08, front_z + 0.02), mats["travertine"], col, rot_y_three=facing_yaw, bevel=0.01)
    add_box(f"{name}_TopCorniceA", (width + 0.30, 0.16, 0.38), l2w(0, total_h - 0.02, front_z + 0.12), mats["travertine"], col, rot_y_three=facing_yaw, bevel=0.018)
    add_box(f"{name}_TopCorniceB", (width + 0.18, 0.12, 0.24), l2w(0, total_h - 0.16, front_z + 0.05), mats["travertine"], col, rot_y_three=facing_yaw, bevel=0.012)

    # Upper floors: deeply framed windows, molded lintels, exact-UV slatted shutters, ornate wrought-iron balconies + flower pots!
    for f in range(1, floors):
        fy = ground_h + (f - 1) * floor_h
        for b in range(num_bays):
            bx = -width * 0.5 + (b + 0.5) * bay_w
            is_balcony = (f == 1 and b == num_bays // 2) or (f == 2 and b % 2 == 0)
            win_w = 1.04
            win_h = 1.88 if is_balcony else 1.48
            win_cy = fy + (1.02 if is_balcony else 1.42)

            # Deeply molded stone architrave surround (top, left, right) + decorative lintel pediment
            frame_t = 0.11
            add_box(f"{name}_WinSurrL_{f}_{b}", (frame_t, win_h + 0.12, 0.16), l2w(bx - win_w * 0.5 - frame_t * 0.4, win_cy, front_z + 0.02), mats["travertine"], col, rot_y_three=facing_yaw, bevel=0.012)
            add_box(f"{name}_WinSurrR_{f}_{b}", (frame_t, win_h + 0.12, 0.16), l2w(bx + win_w * 0.5 + frame_t * 0.4, win_cy, front_z + 0.02), mats["travertine"], col, rot_y_three=facing_yaw, bevel=0.012)
            add_box(f"{name}_WinLintel_{f}_{b}", (win_w + 0.36, 0.14, 0.22), l2w(bx, win_cy + win_h * 0.5 + 0.09, front_z + 0.06), mats["travertine"], col, rot_y_three=facing_yaw, bevel=0.016)
            add_box(f"{name}_WinKey_{f}_{b}", (0.14, 0.19, 0.24), l2w(bx, win_cy + win_h * 0.5 + 0.10, front_z + 0.07), mats["travertine"], col, rot_y_three=facing_yaw, bevel=0.012)

            # Recessed dark reflective glass + multi-pane white wooden casement sashes
            add_box(f"{name}_WinGlass_{f}_{b}", (win_w, win_h, 0.05), l2w(bx, win_cy, front_z - 0.01), mats["window_glass"], col, rot_y_three=facing_yaw)
            add_box(f"{name}_WinMullionV_{f}_{b}", (0.048, win_h, 0.06), l2w(bx, win_cy, front_z + 0.015), mats["white_trim"], col, rot_y_three=facing_yaw)
            for mh in (-0.28, 0.22):
                add_box(f"{name}_WinMullionH_{f}_{b}_{mh:.1f}", (win_w, 0.038, 0.06), l2w(bx, win_cy + mh, front_z + 0.015), mats["white_trim"], col, rot_y_three=facing_yaw)

            # Paired Louvered Algerian Shutters with exact [0..1] slatted shutter texture + normal map!
            sh_w = win_w * 0.49
            add_box(
                f"{name}_ShutterL_{f}_{b}",
                (sh_w, win_h, 0.052),
                l2w(bx - win_w * 0.5 - sh_w * 0.48, win_cy, front_z + 0.11),
                mat_shutter,
                col,
                rot_y_three=facing_yaw + 0.24,
                bevel=0.006,
                front_unit_uv=True,
            )
            add_box(
                f"{name}_ShutterR_{f}_{b}",
                (sh_w, win_h, 0.052),
                l2w(bx + win_w * 0.5 + sh_w * 0.48, win_cy, front_z + 0.11),
                mat_shutter,
                col,
                rot_y_three=facing_yaw - 0.24,
                bevel=0.006,
                front_unit_uv=True,
            )

            if is_balcony:
                bal_w = min(bay_w * 0.86, 2.12)
                bal_d = 0.76
                slab_y = fy + 0.08
                add_box(f"{name}_BalSlab_{f}_{b}", (bal_w, 0.15, bal_d), l2w(bx, slab_y, front_z + bal_d * 0.5), mats["travertine"], col, rot_y_three=facing_yaw, bevel=0.018)
                add_box(f"{name}_BalLip_{f}_{b}", (bal_w + 0.06, 0.055, bal_d + 0.06), l2w(bx, slab_y + 0.06, front_z + bal_d * 0.5), mats["travertine"], col, rot_y_three=facing_yaw, bevel=0.01)
                for csx in (-bal_w * 0.36, 0.0, bal_w * 0.36):
                    add_box(f"{name}_BalCorbel_{f}_{b}_{csx:.1f}", (0.14, 0.26, bal_d * 0.72), l2w(bx + csx, slab_y - 0.17, front_z + bal_d * 0.36), mats["travertine"], col, rot_y_three=facing_yaw, bevel=0.015)

                # Ornate Wrought-Iron Balcony Railing with top frieze rings!
                rail_h = 0.94
                add_box(f"{name}_RailTopF_{f}_{b}", (bal_w, 0.042, 0.042), l2w(bx, slab_y + rail_h, front_z + bal_d - 0.04), mats["wrought_iron"], col, rot_y_three=facing_yaw)
                add_box(f"{name}_RailFriezeF_{f}_{b}", (bal_w, 0.028, 0.028), l2w(bx, slab_y + rail_h - 0.18, front_z + bal_d - 0.04), mats["wrought_iron"], col, rot_y_three=facing_yaw)
                add_box(f"{name}_RailBotF_{f}_{b}", (bal_w, 0.032, 0.032), l2w(bx, slab_y + 0.12, front_z + bal_d - 0.04), mats["wrought_iron"], col, rot_y_three=facing_yaw)
                for side in (-1, 1):
                    add_box(f"{name}_RailSideTop_{f}_{b}_{side}", (0.04, 0.04, bal_d), l2w(bx + side * (bal_w * 0.5 - 0.02), slab_y + rail_h, front_z + bal_d * 0.5), mats["wrought_iron"], col, rot_y_three=facing_yaw)
                    add_box(f"{name}_RailSideMid_{f}_{b}_{side}", (0.026, 0.026, bal_d), l2w(bx + side * (bal_w * 0.5 - 0.02), slab_y + rail_h - 0.18, front_z + bal_d * 0.5), mats["wrought_iron"], col, rot_y_three=facing_yaw)

                n_pickets = 11
                for p in range(n_pickets):
                    px_off = -bal_w * 0.46 + p * (bal_w * 0.92 / (n_pickets - 1))
                    add_box(f"{name}_Picket_{f}_{b}_{p}", (0.020, rail_h - 0.06, 0.020), l2w(bx + px_off, slab_y + rail_h * 0.5, front_z + bal_d - 0.04), mats["wrought_iron"], col, rot_y_three=facing_yaw)
                # Decorative wrought-iron circular scroll rings inside upper frieze band!
                n_rings = 7
                for r_i in range(n_rings):
                    rx_off = -bal_w * 0.42 + r_i * (bal_w * 0.84 / (n_rings - 1))
                    add_torus_ring(
                        f"{name}_BalRing_{f}_{b}_{r_i}",
                        0.072,
                        0.011,
                        l2w(bx + rx_off, slab_y + rail_h - 0.09, front_z + bal_d - 0.04),
                        mats["wrought_iron"],
                        col,
                        rot_y_three=facing_yaw,
                    )
                # Warm terracotta clay flower pot sitting naturally in balcony corner!
                add_cylinder(
                    f"{name}_BalPot_{f}_{b}",
                    0.10,
                    0.14,
                    0.24,
                    l2w(bx + bal_w * 0.34, slab_y + 0.19, front_z + bal_d * 0.58),
                    mats["terracotta_pot"],
                    col,
                    segments=12,
                )
            else:
                add_box(f"{name}_Sill_{f}_{b}", (win_w + 0.28, 0.10, 0.24), l2w(bx, win_cy - win_h * 0.5 - 0.06, front_z + 0.08), mats["travertine"], col, rot_y_three=facing_yaw, bevel=0.014)
                for csx in (-win_w * 0.36, win_w * 0.36):
                    add_box(f"{name}_SillCorbel_{f}_{b}_{csx:.1f}", (0.10, 0.14, 0.16), l2w(bx + csx, win_cy - win_h * 0.5 - 0.17, front_z + 0.05), mats["travertine"], col, rot_y_three=facing_yaw, bevel=0.01)

    # Rooftop Parapet Wall + Real 3D Corrugated Terracotta Clay Barrel Roof Tiles (Tuiles Rondes)!
    parapet_h = 0.66
    add_box(f"{name}_ParapetF", (width + 0.06, parapet_h, 0.24), l2w(0, total_h + parapet_h * 0.5, front_z - 0.10), mat_wall, col, rot_y_three=facing_yaw)
    add_box(f"{name}_ParapetL", (0.24, parapet_h, depth), l2w(-width * 0.5 + 0.12, total_h + parapet_h * 0.5, 0), mat_wall, col, rot_y_three=facing_yaw)
    add_box(f"{name}_ParapetR", (0.24, parapet_h, depth), l2w(width * 0.5 - 0.12, total_h + parapet_h * 0.5, 0), mat_wall, col, rot_y_three=facing_yaw)

    # Base sloped terracotta deck + individual 3D barrel clay ridge tiles casting scalloped shadows!
    eave_y = total_h + parapet_h + 0.08
    eave_z = front_z + 0.20
    add_box(
        f"{name}_TerracottaBase",
        (width + 0.36, 0.08, 0.96),
        l2w(0, eave_y, eave_z),
        mats["terracotta_roof"],
        col,
        rot_y_three=facing_yaw,
        rot_x_three=0.34,
        uv_scale=0.85,
    )
    n_tiles = max(14, int(round((width + 0.3) / 0.26)))
    for t_i in range(n_tiles):
        tx = -(width + 0.24) * 0.5 + (t_i + 0.5) * ((width + 0.24) / n_tiles)
        add_cylinder(
            f"{name}_BarrelTile_{t_i}",
            0.072,
            0.064,
            0.98,
            l2w(tx, eave_y + 0.055, eave_z + 0.02),
            mats["terracotta_roof"],
            col,
            segments=8,
            rot_x_three=math.pi * 0.5 + 0.34,
            rot_y_three=facing_yaw,
            uv_scale=0.8,
        )

    add_box(f"{name}_RoofBulkhead", (2.1, 1.35, 2.0), l2w(-width * 0.22, total_h + 0.68, -0.8), mat_wall, col, rot_y_three=facing_yaw, bevel=0.02)
    if has_water_tank:
        add_cylinder(f"{name}_WaterTank", 0.50, 0.50, 1.10, l2w(width * 0.24, total_h + 0.65, -0.5), mats["citerne_blue"], col, segments=16)


def build_courtyard_elements(mats, col):
    wall_z = -4.95
    add_box("CourtyardWall_Base", (19.0, 1.02, 0.34), (0, 0.51, wall_z), mats["stucco_white"], col, uv_scale=0.35, bevel=0.015)
    add_box("CourtyardWall_Plinth", (19.1, 0.16, 0.40), (0, 0.08, wall_z), mats["travertine"], col, uv_scale=0.4, bevel=0.012)
    add_box("CourtyardWall_Zellige", (18.8, 0.28, 0.03), (0, 0.72, wall_z + 0.175), mats["zellige"], col, uv_scale=1.6)
    add_box("CourtyardWall_Coping", (19.1, 0.11, 0.44), (0, 1.06, wall_z), mats["travertine"], col, uv_scale=0.4, bevel=0.018)

    pilaster_xs = [-8.8, -5.8, -2.9, 0.0, 2.9, 5.8, 8.8]
    for idx, px in enumerate(pilaster_xs):
        add_box(f"WallPilaster_{idx}", (0.48, 1.82, 0.48), (px, 0.91, wall_z), mats["stucco_cream"], col, uv_scale=0.35, bevel=0.018)
        add_box(f"WallPilasterBase_{idx}", (0.56, 0.22, 0.56), (px, 0.11, wall_z), mats["travertine"], col, bevel=0.014)
        add_box(f"WallPilasterCapA_{idx}", (0.58, 0.10, 0.58), (px, 1.86, wall_z), mats["travertine"], col, bevel=0.015)
        add_box(f"WallPilasterCapB_{idx}", (0.46, 0.07, 0.46), (px, 1.94, wall_z), mats["travertine"], col, bevel=0.012)
        if idx in (1, 3, 5):
            add_cylinder(f"WallLampStem_{idx}", 0.036, 0.024, 0.46, (px, 2.18, wall_z), mats["wrought_iron"], col, segments=12)
            add_cylinder(f"WallLampGlass_{idx}", 0.11, 0.155, 0.28, (px, 2.48, wall_z), mats["warm_lantern"], col, segments=6)
            add_cylinder(f"WallLampRoof_{idx}", 0.20, 0.02, 0.15, (px, 2.68, wall_z), mats["wrought_iron"], col, segments=6)

    # Ornate wrought-iron courtyard fence with upper decorative rings
    add_box("WallFence_TopRail", (17.6, 0.042, 0.042), (0, 1.72, wall_z), mats["wrought_iron"], col)
    add_box("WallFence_FriezeRail", (17.6, 0.028, 0.028), (0, 1.56, wall_z), mats["wrought_iron"], col)
    add_box("WallFence_MidRail", (17.6, 0.03, 0.03), (0, 1.24, wall_z), mats["wrought_iron"], col)
    for i in range(72):
        fx = -8.45 + i * (16.9 / 71.0)
        if any(abs(fx - p) < 0.34 for p in pilaster_xs):
            continue
        add_box(f"WallFence_Picket_{i}", (0.020, 0.64, 0.020), (fx, 1.42, wall_z), mats["wrought_iron"], col)
        if i % 2 == 0:
            add_torus_ring(f"WallFence_Ring_{i}", 0.068, 0.010, (fx + 0.11, 1.64, wall_z), mats["wrought_iron"], col)

    # 4 Multi-tier Beveled Travertine Tree Planters (shifted gently outward for spacious 9.2m station!)
    planter_coords = [(-7.0, -2.9), (7.0, -2.9), (-7.7, 2.3), (7.7, 2.3)]
    for idx, (px, pz) in enumerate(planter_coords):
        add_box(f"TreePlanter_Plinth_{idx}", (1.62, 0.10, 1.62), (px, 0.05, pz), mats["travertine"], col, bevel=0.016)
        add_box(f"TreePlanter_Base_{idx}", (1.50, 0.34, 1.50), (px, 0.22, pz), mats["travertine"], col, bevel=0.02)
        add_box(f"TreePlanter_Zellige_{idx}", (1.53, 0.14, 1.53), (px, 0.22, pz), mats["zellige"], col, uv_scale=1.8)
        add_box(f"TreePlanter_Rim_{idx}", (1.66, 0.095, 1.66), (px, 0.40, pz), mats["travertine"], col, bevel=0.022)
        add_box(f"TreePlanter_Soil_{idx}", (1.32, 0.10, 1.32), (px, 0.36, pz), mats["soil"], col)

    # 2 Detailed Atlas Cedar & Cast-Iron Courtyard Benches
    for idx, (bx, bz, yaw) in enumerate([(-6.8, 0.25, math.pi * 0.5), (6.8, 0.25, -math.pi * 0.5)]):
        cos_y, sin_y = math.cos(yaw), math.sin(yaw)

        def b2w(lx, ly, lz):
            return (bx + lx * cos_y + lz * sin_y, ly, bz - lx * sin_y + lz * cos_y)

        for sx in (-0.74, 0.0, 0.74):
            add_box(f"Bench_LegF_{idx}_{sx}", (0.055, 0.44, 0.055), b2w(sx, 0.22, 0.18), mats["wrought_iron"], col, rot_y_three=yaw, bevel=0.008)
            add_box(f"Bench_LegR_{idx}_{sx}", (0.055, 0.86, 0.055), b2w(sx, 0.43, -0.22), mats["wrought_iron"], col, rot_y_three=yaw, bevel=0.008)
            if sx != 0.0:
                add_box(f"Bench_Arm_{idx}_{sx}", (0.05, 0.045, 0.48), b2w(sx, 0.63, -0.02), mats["wrought_iron"], col, rot_y_three=yaw, bevel=0.008)
        for s in range(4):
            add_box(f"Bench_Seat_{idx}_{s}", (1.72, 0.038, 0.092), b2w(0, 0.445, -0.14 + s * 0.105), mats["cedar_wood"], col, rot_y_three=yaw, bevel=0.008)
        for s in range(3):
            add_box(f"Bench_Back_{idx}_{s}", (1.72, 0.095, 0.036), b2w(0, 0.60 + s * 0.125, -0.215), mats["cedar_wood"], col, rot_y_three=yaw, rot_x_three=-0.14, bevel=0.008)

    # 4 Ornate Mediterranean Wrought-Iron Street Lanterns with Fluted Base & Scroll Collar
    lantern_coords = [(-7.3, -1.0), (7.3, -1.0), (-7.8, 4.3), (7.8, 4.3)]
    for idx, (lx, lz) in enumerate(lantern_coords):
        add_cylinder(f"LampBaseA_{idx}", 0.16, 0.12, 0.30, (lx, 0.15, lz), mats["wrought_iron"], col, segments=14)
        add_cylinder(f"LampBaseB_{idx}", 0.12, 0.075, 0.45, (lx, 0.50, lz), mats["wrought_iron"], col, segments=14)
        add_cylinder(f"LampPole_{idx}", 0.058, 0.038, 3.25, (lx, 2.30, lz), mats["wrought_iron"], col, segments=14)
        add_cylinder(f"LampCollar_{idx}", 0.11, 0.06, 0.14, (lx, 3.90, lz), mats["wrought_iron"], col, segments=12)
        add_cylinder(f"LampGlass_{idx}", 0.13, 0.185, 0.36, (lx, 4.14, lz), mats["warm_lantern"], col, segments=6)
        add_cylinder(f"LampCap_{idx}", 0.24, 0.02, 0.18, (lx, 4.40, lz), mats["wrought_iron"], col, segments=6)
        add_cylinder(f"LampFinial_{idx}", 0.025, 0.008, 0.14, (lx, 4.54, lz), mats["wrought_iron"], col, segments=8)

    # Sculpted Algerian Zellige Courtyard Wall Fountain with Brass Spout
    fx, fz = -4.2, -4.42
    add_box("Fountain_Basin", (1.38, 0.58, 0.80), (fx, 0.29, fz), mats["travertine"], col, bevel=0.024)
    add_box("Fountain_BasinRim", (1.48, 0.09, 0.88), (fx, 0.58, fz), mats["travertine"], col, bevel=0.018)
    add_box("Fountain_Zellige", (1.41, 0.32, 0.82), (fx, 0.28, fz), mats["zellige"], col, uv_scale=2.0)
    add_box("Fountain_Water", (1.14, 0.06, 0.56), (fx, 0.52, fz), mats["fountain_water"], col)
    add_box("Fountain_BackStele", (0.92, 1.54, 0.18), (fx, 0.77, fz - 0.34), mats["travertine"], col, bevel=0.024)
    add_box("Fountain_SteleTile", (0.66, 0.80, 0.03), (fx, 0.96, fz - 0.24), mats["zellige"], col, uv_scale=2.2)
    add_cylinder("Fountain_Spout", 0.022, 0.016, 0.18, (fx, 0.96, fz - 0.16), mats["brass"], col, segments=10, rot_x_three=math.pi * 0.5)


# ==============================================================================
# HIGH-DETAIL BOTANICAL TREES, RINGED DATE PALMS & BOUGAINVILLEA
# ==============================================================================
def add_organic_branch(bm_bark, p0, p1, r0, r1, segs=12):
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


def add_curved_leaf_card(bm, uv_layer, center_three, size, yaw, pitch, roll, bend=0.16):
    rot = Euler((pitch, -roll, yaw), "XYZ").to_matrix()
    c_bl = t2b(*center_three)

    grid = []
    for iy in range(3):
        v_coord = iy / 2.0
        row = []
        for ix in range(3):
            u_coord = ix / 2.0
            lx = (u_coord - 0.5) * size
            lz = (v_coord - 0.5) * size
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
            for loop, uv in zip(face.loops, [(u00, w00), (u10, w10), (u11, w11), (u01, w01)]):
                loop[uv_layer].uv = uv


def add_leaf_sprig_star(bm, uv_layer, center_three, size, rng):
    """Fine 4-card crossed botanical leaf cluster with soft outward dome curvature."""
    base_yaw = rng.uniform(0, math.pi)
    for k in range(3):
        yaw = base_yaw + k * (math.pi / 3.0) + rng.uniform(-0.26, 0.26)
        pitch = rng.uniform(-0.52, 0.52)
        roll = rng.uniform(-0.38, 0.38)
        add_curved_leaf_card(bm, uv_layer, center_three, size * rng.uniform(0.84, 1.12), yaw, pitch, roll, bend=0.20)
    add_curved_leaf_card(
        bm,
        uv_layer,
        (center_three[0], center_three[1] + size * 0.12, center_three[2]),
        size * 0.90,
        rng.uniform(0, 6.28),
        math.pi * 0.40 + rng.uniform(-0.22, 0.22),
        rng.uniform(-0.3, 0.3),
        bend=0.20,
    )


def build_citrus_courtyard_tree(bm_bark, bm_leaves, uv_leaves, base_three, seed, scale=1.0):
    """Refined Mediterranean bitter-orange courtyard tree with graceful curved trunk and lush fine layered canopy."""
    rng = random.Random(seed)
    bx, by, bz = base_three
    trunk_h = 1.92 * scale
    lean_x = rng.uniform(-0.12, 0.12) * scale
    lean_z = rng.uniform(-0.12, 0.12) * scale

    # Graceful flared root collar -> smooth 5-segment curving trunk
    p0 = (bx, by, bz)
    p05 = (bx + lean_x * 0.10, by + trunk_h * 0.15, bz + lean_z * 0.10)
    p1 = (bx + lean_x * 0.35, by + trunk_h * 0.42, bz + lean_z * 0.35)
    p2 = (bx + lean_x * 0.72, by + trunk_h * 0.74, bz + lean_z * 0.72)
    p3 = (bx + lean_x, by + trunk_h, bz + lean_z)
    add_organic_branch(bm_bark, p0, p05, 0.20 * scale, 0.145 * scale, segs=14)
    add_organic_branch(bm_bark, p05, p1, 0.145 * scale, 0.122 * scale, segs=12)
    add_organic_branch(bm_bark, p1, p2, 0.122 * scale, 0.102 * scale, segs=12)
    add_organic_branch(bm_bark, p2, p3, 0.102 * scale, 0.084 * scale, segs=10)

    # Inner lush canopy core clusters (eliminates bare coarse sticks in middle of tree!)
    for c_off in [
        (0.0, 0.56, 0.0),
        (0.32, 0.72, 0.24),
        (-0.32, 0.70, -0.22),
        (0.24, 0.76, -0.28),
        (-0.26, 0.74, 0.28),
    ]:
        pt = (p3[0] + c_off[0] * scale, p3[1] + c_off[1] * scale, p3[2] + c_off[2] * scale)
        add_leaf_sprig_star(bm_leaves, uv_leaves, pt, rng.uniform(0.74, 0.90) * scale, rng)

    n_limbs = 7
    for i in range(n_limbs):
        ang = (2.0 * math.pi * i / n_limbs) + rng.uniform(-0.18, 0.18)
        spread = rng.uniform(0.88, 1.24) * scale
        rise = rng.uniform(0.68, 1.18) * scale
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
        add_organic_branch(bm_bark, p3, b_mid, 0.064 * scale, 0.042 * scale, segs=9)
        add_organic_branch(bm_bark, b_mid, b_end, 0.042 * scale, 0.022 * scale, segs=7)

        # Mid-branch fine foliage fill
        add_leaf_sprig_star(
            bm_leaves,
            uv_leaves,
            (b_mid[0], b_mid[1] + 0.18 * scale, b_mid[2]),
            rng.uniform(0.72, 0.88) * scale,
            rng,
        )

        for sub in (-1, 1):
            sang = ang + sub * rng.uniform(0.36, 0.58)
            s_end = (
                b_mid[0] + math.cos(sang) * 0.68 * scale,
                b_mid[1] + rng.uniform(0.36, 0.82) * scale,
                b_mid[2] + math.sin(sang) * 0.68 * scale,
            )
            add_organic_branch(bm_bark, b_mid, s_end, 0.030 * scale, 0.015 * scale, segs=6)
            add_leaf_sprig_star(bm_leaves, uv_leaves, s_end, rng.uniform(0.68, 0.86) * scale, rng)

        add_leaf_sprig_star(bm_leaves, uv_leaves, b_end, rng.uniform(0.74, 0.92) * scale, rng)

    # Full soft upper dome crown (7 fine overlapping clusters instead of 2 giant coarse blobs)
    for top_off in [
        (0.0, 1.48, 0.0),
        (0.42, 1.26, 0.16),
        (-0.42, 1.28, -0.14),
        (0.16, 1.24, 0.44),
        (-0.18, 1.26, -0.42),
        (0.28, 1.38, -0.26),
        (-0.28, 1.36, 0.28),
    ]:
        pt = (p3[0] + top_off[0] * scale, p3[1] + top_off[1] * scale, p3[2] + top_off[2] * scale)
        add_leaf_sprig_star(bm_leaves, uv_leaves, pt, rng.uniform(0.72, 0.92) * scale, rng)


def build_algerian_date_palm(bm_bark, bm_palm, uv_palm, base_three, height, curve_vec, seed):
    rng = random.Random(seed)
    bx, by, bz = base_three
    cx, cz = curve_vec
    # Ringed fibrous date palm trunk (16 scalloped segments for authentic palm texture!)
    segs = 16
    pts = []
    for i in range(segs + 1):
        t = i / segs
        pts.append((bx + cx * (t ** 1.45), by + height * t, bz + cz * (t ** 1.45)))

    for i in range(segs):
        t0 = i / segs
        t1 = (i + 1) / segs
        base_r0 = 0.27 - 0.095 * t0 + (0.05 if i == 0 else 0.0)
        base_r1 = 0.27 - 0.095 * t1 + (0.05 if i == segs - 1 else 0.0)
        # Subtle fibrous leaf-scar flare at top of each ring segment
        add_organic_branch(bm_bark, pts[i], pts[i + 1], base_r0 * 0.94, base_r1 * 1.05, segs=12)

    crown = pts[-1]
    tiers = [
        (10, 2.65, 0.26, -0.84),
        (8, 2.15, 0.72, -0.46),
    ]
    for tier_idx, (count, frond_len, start_pitch, droop) in enumerate(tiers):
        for i in range(count):
            yaw = (2.0 * math.pi * i / count) + tier_idx * 0.34 + rng.uniform(-0.10, 0.10)
            flen = frond_len * rng.uniform(0.92, 1.08)
            dx, dz = math.cos(yaw), math.sin(yaw)
            sx, sz = -dz, dx
            half_w = 0.64

            steps = 8
            ring_verts = []
            for s in range(steps + 1):
                v_uv = s / steps
                r_dist = flen * v_uv
                y_off = math.sin(start_pitch) * r_dist + droop * (v_uv ** 1.85) * flen * 0.56
                px = crown[0] + dx * r_dist
                py = crown[1] + y_off
                pz = crown[2] + dz * r_dist
                vl = bm_palm.verts.new(t2b(px + sx * half_w, py - 0.15, pz + sz * half_w))
                vc = bm_palm.verts.new(t2b(px, py + 0.03, pz))
                vr = bm_palm.verts.new(t2b(px - sx * half_w, py - 0.15, pz - sz * half_w))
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
    spots = [
        (-7.3, 1.48, -4.72, 1.15, 310),
        (-4.8, 1.42, -4.74, 0.92, 315),
        (-1.45, 1.46, -4.72, 1.02, 320),
        (1.65, 1.42, -4.72, 0.96, 330),
        (7.2, 1.48, -4.72, 1.15, 340),
    ]
    for cx, cy, cz, sc, seed in spots:
        rng = random.Random(seed)
        for k in range(6):
            ox = cx + (k - 2.5) * 0.30 * sc + rng.uniform(-0.08, 0.08)
            oy = cy + rng.uniform(-0.26, 0.24) * sc
            oz = cz + rng.uniform(-0.04, 0.20) * sc
            add_curved_leaf_card(
                bm_boug,
                uv_boug,
                (ox, oy, oz),
                0.96 * sc * rng.uniform(0.84, 1.14),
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
        export_jpeg_quality=88,
    )
    kb = os.path.getsize(out_path) / 1024.0
    print(f"Exported {filename}: {kb:.1f} KB ({len(col.objects)} batched meshes)")


def main():
    clear_scene()

    mats = {
        "stucco_white": make_gltf_pbr(
            "Algerian_Stucco_White",
            base_color=(1.0, 1.0, 1.0, 1.0),
            roughness=0.86,
            albedo_file="stucco_white.jpg",
            normal_file="algerian_stucco_normal.jpg",
            rough_file="stucco_roughness.jpg",
            normal_strength=0.62,
        ),
        "stucco_cream": make_gltf_pbr(
            "Algerian_Stucco_Cream",
            base_color=(1.0, 1.0, 1.0, 1.0),
            roughness=0.86,
            albedo_file="stucco_cream.jpg",
            normal_file="algerian_stucco_normal.jpg",
            rough_file="stucco_roughness.jpg",
            normal_strength=0.65,
        ),
        "stucco_ochre": make_gltf_pbr(
            "Algerian_Stucco_Ochre",
            base_color=(1.0, 1.0, 1.0, 1.0),
            roughness=0.86,
            albedo_file="stucco_ochre.jpg",
            normal_file="algerian_stucco_normal.jpg",
            rough_file="stucco_roughness.jpg",
            normal_strength=0.65,
        ),
        "stucco_terracotta": make_gltf_pbr(
            "Algerian_Stucco_Terracotta",
            base_color=(1.0, 1.0, 1.0, 1.0),
            roughness=0.86,
            albedo_file="stucco_terracotta.jpg",
            normal_file="algerian_stucco_normal.jpg",
            rough_file="stucco_roughness.jpg",
            normal_strength=0.65,
        ),
        "travertine": make_gltf_pbr(
            "Algerian_Travertine",
            base_color=(1.0, 1.0, 1.0, 1.0),
            roughness=0.68,
            albedo_file="travertine.jpg",
            normal_file="algerian_stucco_normal.jpg",
            normal_strength=0.45,
        ),
        "zellige": make_gltf_pbr(
            "Algerian_Zellige_Tile",
            base_color=(1.0, 1.0, 1.0, 1.0),
            metallic=0.04,
            roughness=0.18,
            albedo_file="algerian_zellige_albedo.jpg",
            normal_file="algerian_zellige_normal.jpg",
            normal_strength=0.60,
            coat_weight=0.85,
            coat_roughness=0.07,
        ),
        "terracotta_roof": make_gltf_pbr(
            "Terracotta_Clay_Roof",
            base_color=(1.0, 1.0, 1.0, 1.0),
            roughness=0.74,
            albedo_file="terracotta_roof_albedo.jpg",
            normal_file="terracotta_roof_normal.jpg",
            normal_strength=0.78,
        ),
        "terracotta_pot": make_gltf_pbr("Terracotta_Flower_Pot", base_color=(0.74, 0.34, 0.20, 1.0), roughness=0.72),
        "shutter_cobalt": make_gltf_pbr(
            "Shutter_Cobalt_Blue",
            base_color=(1.0, 1.0, 1.0, 1.0),
            roughness=0.52,
            albedo_file="shutter_cobalt.jpg",
            normal_file="shutter_normal.jpg",
            normal_strength=0.95,
        ),
        "shutter_teal": make_gltf_pbr(
            "Shutter_Med_Teal",
            base_color=(1.0, 1.0, 1.0, 1.0),
            roughness=0.52,
            albedo_file="shutter_teal.jpg",
            normal_file="shutter_normal.jpg",
            normal_strength=0.95,
        ),
        "shopfront": make_gltf_pbr(
            "Algerian_Cafe_Shopfront",
            base_color=(1.0, 1.0, 1.0, 1.0),
            metallic=0.12,
            roughness=0.22,
            albedo_file="shopfront_albedo.jpg",
            coat_weight=0.85,
            coat_roughness=0.08,
        ),
        "awning_emerald": make_gltf_pbr("Awning_Emerald", base_color=(1.0, 1.0, 1.0, 1.0), roughness=0.78, albedo_file="awning_emerald.jpg"),
        "awning_terracotta": make_gltf_pbr("Awning_Terracotta", base_color=(1.0, 1.0, 1.0, 1.0), roughness=0.78, albedo_file="awning_terracotta.jpg"),
        "awning_navy": make_gltf_pbr("Awning_Med_Navy", base_color=(1.0, 1.0, 1.0, 1.0), roughness=0.78, albedo_file="awning_navy.jpg"),
        "wrought_iron": make_gltf_pbr("Wrought_Iron", base_color=(0.08, 0.09, 0.11, 1.0), metallic=0.82, roughness=0.36),
        "brass": make_gltf_pbr("Fountain_Brass", base_color=(0.82, 0.64, 0.24, 1.0), metallic=0.92, roughness=0.22),
        "white_trim": make_gltf_pbr("Window_White_Trim", base_color=(0.95, 0.94, 0.90, 1.0), roughness=0.44),
        "window_glass": make_gltf_pbr("Algerian_Window_Glass", base_color=(0.11, 0.21, 0.31, 1.0), metallic=0.26, roughness=0.06, coat_weight=1.0, coat_roughness=0.03),
        "cedar_wood": make_gltf_pbr("Atlas_Cedar_Wood", base_color=(0.48, 0.27, 0.14, 1.0), roughness=0.62),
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
            normal_strength=0.88,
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

    # 1. CLOSED-IN ALGERIAN NEIGHBORHOOD
    col_nb = get_or_create_collection("Algerian_Neighborhood")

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

    # Left enclosing wing (facade along x = -9.6 facing +X, leaving hidden West street entrance at z = +2.2..+7.0!)
    build_algerian_building(
        "LeftBldg_1", (-12.4, 0.0, -5.2), 6.2, 5.6, 3, math.pi * 0.5,
        mats["stucco_white"], mats["shutter_teal"], mats["awning_emerald"], mats, col_nb, has_water_tank=True,
    )
    build_algerian_building(
        "LeftBldg_2", (-12.5, 0.0, 0.0), 4.4, 5.6, 2, math.pi * 0.5,
        mats["stucco_ochre"], mats["shutter_cobalt"], mats["awning_terracotta"], mats, col_nb, has_water_tank=False,
    )
    build_algerian_building(
        "LeftBldg_3", (-12.4, 0.0, 10.2), 6.2, 5.6, 3, math.pi * 0.5,
        mats["stucco_cream"], mats["shutter_cobalt"], mats["awning_navy"], mats, col_nb, has_water_tank=False,
    )
    # Far-West street backdrop building so looking down the hidden West side-street sees sunlit Algerian houses!
    build_algerian_building(
        "WestAlleyEnd", (-20.5, 0.0, 4.6), 7.4, 4.8, 3, math.pi * 0.5,
        mats["stucco_terracotta"], mats["shutter_teal"], mats["awning_emerald"], mats, col_nb, has_awnings=True,
    )

    # Right enclosing wing (facade along x = +9.6 facing -X, leaving hidden East street entrance at z = +2.2..+7.0!)
    build_algerian_building(
        "RightBldg_1", (12.4, 0.0, -5.2), 6.2, 5.6, 3, -math.pi * 0.5,
        mats["stucco_cream"], mats["shutter_cobalt"], mats["awning_navy"], mats, col_nb, has_water_tank=False,
    )
    build_algerian_building(
        "RightBldg_2", (12.5, 0.0, 0.0), 4.4, 5.6, 2, -math.pi * 0.5,
        mats["stucco_white"], mats["shutter_teal"], mats["awning_terracotta"], mats, col_nb, has_water_tank=True,
    )
    build_algerian_building(
        "RightBldg_3", (12.4, 0.0, 10.2), 6.2, 5.6, 3, -math.pi * 0.5,
        mats["stucco_ochre"], mats["shutter_teal"], mats["awning_emerald"], mats, col_nb, has_water_tank=False,
    )
    # Far-East street backdrop building so looking down the hidden East side-street sees sunlit Algerian houses!
    build_algerian_building(
        "EastAlleyEnd", (20.5, 0.0, 4.6), 7.4, 4.8, 3, -math.pi * 0.5,
        mats["stucco_white"], mats["shutter_cobalt"], mats["awning_terracotta"], mats, col_nb, has_awnings=True,
    )

    # Front enclosing row (facade along z = +13.6 facing -Z inward, completing the 360-degree closed Algerian square!)
    build_algerian_building(
        "FrontBldg_1", (-10.8, 0.0, 16.4), 7.2, 5.6, 3, math.pi,
        mats["stucco_ochre"], mats["shutter_cobalt"], mats["awning_emerald"], mats, col_nb, has_water_tank=False,
    )
    build_algerian_building(
        "FrontBldg_2", (-3.6, 0.0, 16.5), 7.2, 5.8, 2, math.pi,
        mats["stucco_white"], mats["shutter_teal"], mats["awning_terracotta"], mats, col_nb, has_water_tank=True,
    )
    build_algerian_building(
        "FrontBldg_3", (3.6, 0.0, 16.4), 7.2, 5.6, 3, math.pi,
        mats["stucco_cream"], mats["shutter_cobalt"], mats["awning_navy"], mats, col_nb, has_water_tank=False,
    )
    build_algerian_building(
        "FrontBldg_4", (10.8, 0.0, 16.5), 7.2, 5.8, 2, math.pi,
        mats["stucco_terracotta"], mats["shutter_teal"], mats["awning_emerald"], mats, col_nb, has_water_tank=True,
    )

    build_courtyard_elements(mats, col_nb)
    merge_collection_by_material(col_nb, "NB")

    # 2. BOTANICAL ALGERIAN TREES, PALMS & BOUGAINVILLEA
    col_trees = get_or_create_collection("Algerian_Trees")
    bm_bark = bmesh.new()
    bm_leaves = bmesh.new()
    uv_leaves = bm_leaves.loops.layers.uv.verify()
    bm_palm = bmesh.new()
    uv_palm = bm_palm.loops.layers.uv.verify()
    bm_boug = bmesh.new()
    uv_boug = bm_boug.loops.layers.uv.verify()

    citrus_specs = [
        ((-7.0, 0.36, -2.9), 101, 1.00),
        ((7.0, 0.36, -2.9), 202, 1.04),
        ((-7.7, 0.36, 2.3), 303, 0.92),
        ((7.7, 0.36, 2.3), 404, 0.96),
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
    print("HIGH_DETAIL_NEIGHBORHOOD_DONE")


if __name__ == "__main__":
    main()
