"""
ECOCHARGE 3D — Museum-Grade Photorealistic Urban Electric Kick-Scooter Generator with Articulated Steering Rig (Blender 5.3)
Exports public/models/escooter.glb (and blender/ecocharge_escooter.blend).

Orientation & Articulated Node Hierarchy (Three.js convention, export_yup=True):
  - Standardized to face -Z (front wheel at z = -0.41, rear wheel at z = +0.41), matching ebike.glb!
  - Ground contact at y = 0.0; 10.5-inch urban pneumatic tire hubs at y = 0.135.
  - EScooter_Deck_Frame: Extruded charcoal-graphite aluminum battery deck, anti-slip textured grip mat,
    forged diagonal neck gusset + head-tube outer collar, left-side weatherproof charging socket [-0.044, 0.44, -0.30],
    retractable kickstand, rear kick-tail fender, rear brake caliper & flush red LED brake taillight.
  - Scooter_Battery_LED: Glowing emerald side deck LED strips & charging ring (named with 'Battery_LED' so ColabVehicleGlb pulses it!).
  - Wheel_Rear (origin [0, 0.135, +0.41]): 10.5" pneumatic tire, emerald rim accent, rear brushless hub motor & disc rotor -> spins around X.
  - Steering_Tilt (origin [0, 0.415, -0.3524], rotation.x = +0.20288 rad = exact steering-column rake axis):
      └── Steering_Pivot (origin [0, 0, 0] -> rotate around local Y in Three.js to steer!):
            ├── EScooter_Steer_Assembly (angled octagonal steering column passing through ScooterBay stem clamp [0, 0.53, -0.33],
            │   quick-release folding collar, front telescopic fork blades, front mudguard, LED projector headlight,
            │   ergonomic T-bar handlebars [-0.22..+0.22, 1.01, -0.23], ribbed rubber grips, emerald-ring thumb throttle,
            │   alloy brake lever + front brake cable, and central cyan OLED digital speedometer)
            └── Wheel_Front (origin [0, 0.135, -0.41] -> steers with stem/handlebars AND spins around its own local X axis!)
"""

import math
import os
import bpy
import bmesh
from mathutils import Euler, Matrix, Vector

PROJECT_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
MODELS_DIR = os.path.join(PROJECT_ROOT, "public", "models")
BLENDER_DIR = os.path.join(PROJECT_ROOT, "blender")

os.makedirs(MODELS_DIR, exist_ok=True)
os.makedirs(BLENDER_DIR, exist_ok=True)

# Collinear steering axis from front axle (0, 0.135, -0.410) right up to T-bar clamp (0, 1.010, -0.230):
# dz / dy = (+0.180) / (+0.875) -> rake = +atan2(0.180, 0.875) = +0.20288 rad (~11.62 deg)
STEER_PIVOT_THREE = (0.0, 0.415, -0.3524)
STEER_RAKE_RAD = math.atan2(0.180, 0.875)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def t2b(x, y, z):
    return Vector((x, -z, y))


def steer_z_at_y(y):
    return -0.410 + (y - 0.135) * (0.180 / 0.875)


def make_pbr(name, color, metallic=0.0, roughness=0.5, coat=0.0, coat_rough=0.08, emit_color=None, emit_strength=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = color
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if coat > 0.0 and "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat
        bsdf.inputs["Coat Roughness"].default_value = coat_rough
    if emit_color is not None and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = emit_color
        bsdf.inputs["Emission Strength"].default_value = emit_strength
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def add_tube_to_bm(bm, mat_idx, p0, p1, r0, r1, segs=16, cap=True):
    v0 = t2b(*p0)
    v1 = t2b(*p1)
    axis = v1 - v0
    if axis.length < 1e-5:
        return
    z_dir = axis.normalized()
    up_ref = Vector((1, 0, 0)) if abs(z_dir.z) > 0.9 else Vector((0, 0, 1))
    x_dir = z_dir.cross(up_ref).normalized()
    y_dir = z_dir.cross(x_dir).normalized()

    ring0, ring1 = [], []
    for i in range(segs):
        a = 2.0 * math.pi * i / segs
        ca, sa = math.cos(a), math.sin(a)
        ring0.append(bm.verts.new(v0 + (x_dir * ca + y_dir * sa) * r0))
        ring1.append(bm.verts.new(v1 + (x_dir * ca + y_dir * sa) * r1))

    for i in range(segs):
        ni = (i + 1) % segs
        f = bm.faces.new((ring0[i], ring0[ni], ring1[ni], ring1[i]))
        f.material_index = mat_idx
        f.smooth = True

    if cap:
        f0 = bm.faces.new(list(reversed(ring0)))
        f0.material_index = mat_idx
        f1 = bm.faces.new(ring1)
        f1.material_index = mat_idx


def add_polyline_tube(bm, mat_idx, points_three, radius, segs=12, closed=False):
    pts = [t2b(*p) for p in points_three]
    n = len(pts)
    if n < 2:
        return
    rings = []
    for i, pt in enumerate(pts):
        if closed:
            t_dir = (pts[(i + 1) % n] - pts[(i - 1) % n]).normalized()
        elif i == 0:
            t_dir = (pts[1] - pts[0]).normalized()
        elif i == n - 1:
            t_dir = (pts[-1] - pts[-2]).normalized()
        else:
            t_dir = (pts[i + 1] - pts[i - 1]).normalized()

        up_ref = Vector((1, 0, 0)) if abs(t_dir.z) > 0.9 else Vector((0, 0, 1))
        x_dir = t_dir.cross(up_ref).normalized()
        y_dir = t_dir.cross(x_dir).normalized()
        r_i = radius[i] if isinstance(radius, (list, tuple)) else radius
        ring = []
        for s in range(segs):
            a = 2.0 * math.pi * s / segs
            ring.append(bm.verts.new(pt + (x_dir * math.cos(a) + y_dir * math.sin(a)) * r_i))
        rings.append(ring)

    end_idx = n if closed else n - 1
    for i in range(end_idx):
        ni = (i + 1) % n
        for s in range(segs):
            ns = (s + 1) % segs
            f = bm.faces.new((rings[i][s], rings[i][ns], rings[ni][ns], rings[ni][s]))
            f.material_index = mat_idx
            f.smooth = True


def add_box_to_bm(bm, mat_idx, size_three, pos_three, rot_euler_three=(0, 0, 0), bevel=0.0):
    sx, sy, sz = size_three
    tmp = bmesh.new()
    bmesh.ops.create_cube(tmp, size=1.0)
    bmesh.ops.scale(tmp, vec=(sx, sz, sy), verts=tmp.verts)
    if bevel > 0.0:
        bmesh.ops.bevel(tmp, geom=list(tmp.edges), offset=bevel, offset_type="OFFSET", segments=2, profile=0.5, affect="EDGES")
    rx, ry, rz = rot_euler_three
    rot_m = Euler((rx, -rz, ry), "XYZ").to_matrix().to_4x4()
    trans_m = Matrix.Translation(t2b(*pos_three))
    bmesh.ops.transform(tmp, matrix=trans_m @ rot_m, verts=tmp.verts)

    vmap = {v.index: bm.verts.new(v.co) for v in tmp.verts}
    for f in tmp.faces:
        nf = bm.faces.new([vmap[v.index] for v in f.verts])
        nf.material_index = mat_idx
        nf.smooth = bevel > 0.0
    tmp.free()


def add_torus_yz_to_bm(bm, mat_idx, major_r, minor_r, center_three=(0, 0, 0), major_segs=36, minor_segs=14, oval_x=1.0):
    c_bl = t2b(*center_three)
    rings = []
    for i in range(major_segs):
        a = 2.0 * math.pi * i / major_segs
        ca, sa = math.cos(a), math.sin(a)
        ring = []
        for j in range(minor_segs):
            b = 2.0 * math.pi * j / minor_segs
            cb, sb = math.cos(b), math.sin(b)
            r = major_r + cb * minor_r
            pt = c_bl + Vector((sb * minor_r * oval_x, r * ca, r * sa))
            ring.append(bm.verts.new(pt))
        rings.append(ring)
    for i in range(major_segs):
        ni = (i + 1) % major_segs
        for j in range(minor_segs):
            nj = (j + 1) % minor_segs
            f = bm.faces.new((rings[i][j], rings[ni][j], rings[ni][nj], rings[i][nj]))
            f.material_index = mat_idx
            f.smooth = True


def add_arc_fender(bm, mat_idx, hub_three, radius, width, start_deg, end_deg, segs=18):
    hx, hy, hz = hub_three
    rings = []
    prof_n = 5
    for i in range(segs + 1):
        ang = math.radians(start_deg + (end_deg - start_deg) * (i / segs))
        cy = hy + math.cos(ang) * radius
        cz = hz + math.sin(ang) * radius
        rad_y = math.cos(ang)
        rad_z = math.sin(ang)
        row = []
        for k in range(prof_n):
            u = (k / (prof_n - 1)) * 2.0 - 1.0
            lx = hx + u * (width * 0.5)
            drop = (1.0 - u * u) * 0.014
            py = cy + rad_y * drop
            pz = cz + rad_z * drop
            row.append(bm.verts.new(t2b(lx, py, pz)))
        rings.append(row)

    for i in range(segs):
        for k in range(prof_n - 1):
            f = bm.faces.new((rings[i][k], rings[i + 1][k], rings[i + 1][k + 1], rings[i][k + 1]))
            f.material_index = mat_idx
            f.smooth = True


def build_scooter_wheel(name, hub_pos_three, mats_list, mat_map, is_rear=False, parent_obj=None, parent_world_inv=None):
    """Builds a 10.5-inch urban scooter wheel (outer radius = 0.135m) with 5 alloy mag spokes, emerald rim ring & disc rotor."""
    bm = bmesh.new()

    # 1. Chunky pneumatic urban rubber tire (0.100 + 0.035 = 0.135m radius)
    add_torus_yz_to_bm(bm, mat_map["tire"], 0.100, 0.035, (0, 0, 0), major_segs=36, minor_segs=14, oval_x=0.92)
    for i in range(24):
        a = 2.0 * math.pi * i / 24.0
        ty = math.sin(a) * 0.134
        tz = math.cos(a) * 0.134
        add_box_to_bm(bm, mat_map["tire"], (0.046, 0.006, 0.010), (0, ty, tz), rot_euler_three=(a, 0, 0))

    # 2. Emerald anodized rim pinstripe on both sidewalls + cast black alloy rim
    for sx in (-0.024, 0.024):
        add_torus_yz_to_bm(bm, mat_map["emerald_trim"], 0.080, 0.0028, (sx, 0, 0), major_segs=32, minor_segs=6)
    add_torus_yz_to_bm(bm, mat_map["dark_metal"], 0.072, 0.012, (0, 0, 0), major_segs=32, minor_segs=10, oval_x=1.2)

    # 3. 5 Split-Y Forged Alloy Mag Spokes (makes wheel spin super visible!)
    for i in range(5):
        a = (i / 5.0) * 2.0 * math.pi
        for off in (-0.16, 0.16):
            p0 = (0.0, math.sin(a) * 0.030, math.cos(a) * 0.030)
            p1 = (0.0, math.sin(a + off) * 0.070, math.cos(a + off) * 0.070)
            add_tube_to_bm(bm, mat_map["alloy_silver"], p0, p1, 0.0065, 0.0055, segs=8)

    # 4. Hub / Direct-Drive Rear Motor + Left Disc Brake Rotor
    if is_rear:
        add_tube_to_bm(bm, mat_map["dark_metal"], (-0.034, 0, 0), (0.034, 0, 0), 0.048, 0.048, segs=20)
        add_tube_to_bm(bm, mat_map["chrome"], (-0.038, 0, 0), (-0.035, 0, 0), 0.062, 0.062, segs=22)
    else:
        add_tube_to_bm(bm, mat_map["alloy_silver"], (-0.032, 0, 0), (0.032, 0, 0), 0.028, 0.028, segs=18)

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name + "_Mesh")
    bm.to_mesh(mesh)
    bm.free()
    for m in mats_list:
        mesh.materials.append(m)
    obj = bpy.data.objects.new(name, mesh)
    world_m = Matrix.Translation(t2b(*hub_pos_three))
    if parent_obj is not None and parent_world_inv is not None:
        obj.parent = parent_obj
        local_m = parent_world_inv @ world_m
        obj.location = local_m.to_translation()
        obj.rotation_euler = local_m.to_euler("XYZ")
    else:
        obj.location = t2b(*hub_pos_three)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def build_deck_and_neck(mats_list, mat_map):
    """Builds the stationary low-slung aluminum battery deck, diagonal neck gusset, charging socket & rear fender."""
    bm = bmesh.new()

    # 1. Low-slung extruded charcoal-graphite battery deck (y = 0.102..0.150, z = -0.25..+0.31)
    add_box_to_bm(bm, mat_map["dark_metal"], (0.184, 0.046, 0.54), (0.0, 0.126, 0.03), bevel=0.016)
    # Rounded front & rear bumper caps
    add_tube_to_bm(bm, mat_map["emerald_trim"], (-0.072, 0.126, -0.24), (0.072, 0.126, -0.24), 0.022, 0.022, segs=16)
    add_tube_to_bm(bm, mat_map["dark_metal"], (-0.072, 0.126, 0.30), (0.072, 0.126, 0.30), 0.022, 0.022, segs=16)

    # 2. Anti-slip matte rubber deck grip mat + subtle diagonal grip ribs
    add_box_to_bm(bm, mat_map["grip_rubber"], (0.158, 0.006, 0.48), (0.0, 0.151, 0.03), bevel=0.003)
    for idx in range(7):
        rz = -0.17 + idx * 0.066
        add_box_to_bm(bm, mat_map["emerald_trim"], (0.132, 0.0025, 0.008), (0.0, 0.1545, rz), bevel=0.001)

    # 3. Sculpted forged aluminum front diagonal neck gusset + fixed steering head-tube sleeve
    head_bot = (0.0, 0.340, steer_z_at_y(0.340))
    head_top = (0.0, 0.490, steer_z_at_y(0.490))
    add_box_to_bm(
        bm,
        mat_map["emerald_trim"],
        (0.064, 0.056, 0.28),
        (0.0, 0.245, -0.295),
        rot_euler_three=(0.88, 0, 0),
        bevel=0.010,
    )
    add_tube_to_bm(bm, mat_map["dark_metal"], head_bot, head_top, 0.030, 0.029, segs=18)
    add_tube_to_bm(bm, mat_map["alloy_silver"], (0.0, 0.332, steer_z_at_y(0.332)), head_bot, 0.032, 0.032, segs=18)
    add_tube_to_bm(bm, mat_map["alloy_silver"], head_top, (0.0, 0.498, steer_z_at_y(0.498)), 0.031, 0.031, segs=18)

    # 4. Left-side Weatherproof Charging Port Socket on fixed upper neck collar: (-0.038, 0.46, -0.34)
    add_tube_to_bm(bm, mat_map["alloy_silver"], (-0.026, 0.46, -0.34), (-0.044, 0.46, -0.34), 0.016, 0.014, segs=16)
    add_tube_to_bm(bm, mat_map["dark_metal"], (-0.042, 0.46, -0.34), (-0.046, 0.46, -0.34), 0.010, 0.010, segs=14)

    # 5. Twin Rear Dropout Swingarms, Rear Mudguard Fender & Flush Red LED Brake Taillight
    for side in (-1, 1):
        add_box_to_bm(
            bm,
            mat_map["dark_metal"],
            (0.022, 0.034, 0.16),
            (side * 0.056, 0.132, 0.35),
            bevel=0.005,
        )
    add_box_to_bm(bm, mat_map["dark_metal"], (0.024, 0.038, 0.038), (-0.042, 0.175, 0.38), bevel=0.004)
    add_arc_fender(bm, mat_map["fender_black"], (0.0, 0.135, 0.41), 0.154, 0.068, -72, 68, segs=18)
    add_box_to_bm(bm, mat_map["taillight_led"], (0.042, 0.016, 0.014), (0.0, 0.215, 0.555), rot_euler_three=(0.35, 0, 0), bevel=0.003)

    # Folded aluminum side kickstand
    add_tube_to_bm(bm, mat_map["alloy_silver"], (-0.088, 0.11, 0.10), (-0.092, 0.095, 0.23), 0.006, 0.005, segs=8)

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new("EScooter_Deck_Frame_Mesh")
    bm.to_mesh(mesh)
    bm.free()
    for m in mats_list:
        mesh.materials.append(m)
    obj = bpy.data.objects.new("EScooter_Deck_Frame", mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def build_scooter_steering_assembly(mats_list, mat_map, steering_pivot_obj, pivot_world_inv):
    """Builds the steerable front fork, front fender, angled steering column, projector headlight, T-bar handlebars & OLED display."""
    bm = bmesh.new()

    fork_crown = (0.0, 0.305, steer_z_at_y(0.305))
    stem_top = (0.0, 1.010, steer_z_at_y(1.010))  # (0, 1.010, -0.230)

    # 1. Telescopic Twin Front Fork Legs + Front Mudguard
    add_box_to_bm(bm, mat_map["dark_metal"], (0.104, 0.028, 0.046), fork_crown, rot_euler_three=(STEER_RAKE_RAD, 0, 0), bevel=0.006)
    for side in (-1, 1):
        add_tube_to_bm(
            bm,
            mat_map["dark_metal"],
            (side * 0.044, 0.30, steer_z_at_y(0.30)),
            (side * 0.044, 0.135, -0.410),
            0.014,
            0.012,
            segs=12,
        )
    add_arc_fender(bm, mat_map["fender_black"], (0.0, 0.135, -0.410), 0.154, 0.066, -42, 56, segs=16)

    # 2. Sturdy Anodized Steering Column + Quick-Release Folding Collar + Stem Clamp Zone (y = 0.53)
    add_tube_to_bm(bm, mat_map["dark_metal"], fork_crown, stem_top, 0.021, 0.019, segs=16)
    # Emerald quick-release folding latch collar
    add_tube_to_bm(
        bm,
        mat_map["emerald_trim"],
        (0.0, 0.515, steer_z_at_y(0.515)),
        (0.0, 0.565, steer_z_at_y(0.565)),
        0.0245,
        0.0245,
        segs=16,
    )

    # 3. High-Mounted Projector LED Headlight (turns into curve with steering!)
    hy = 0.935
    hz = steer_z_at_y(hy)
    add_tube_to_bm(bm, mat_map["dark_metal"], (0.0, hy, hz - 0.010), (0.0, hy, hz - 0.044), 0.020, 0.022, segs=16)
    add_tube_to_bm(bm, mat_map["headlight_led"], (0.0, hy, hz - 0.043), (0.0, hy, hz - 0.050), 0.019, 0.018, segs=16)

    # 4. Ergonomic T-Bar Handlebars + Ribbed Grips + Thumb Throttle + Alloy Brake Lever + Flush Cyan OLED Speedometer!
    bar_z = stem_top[2]  # -0.230
    bar_pts = [
        (-0.225, 1.010, bar_z + 0.018),
        (-0.120, 1.012, bar_z),
        (0.0, 1.012, bar_z - 0.004),
        (0.120, 1.012, bar_z),
        (0.225, 1.010, bar_z + 0.018),
    ]
    add_polyline_tube(bm, mat_map["dark_metal"], bar_pts, 0.013, segs=12)

    for side in (-1, 1):
        g0 = (side * 0.122, 1.012, bar_z + 0.001)
        g1 = (side * 0.226, 1.010, bar_z + 0.018)
        add_tube_to_bm(bm, mat_map["grip_rubber"], g0, g1, 0.018, 0.0185, segs=14)
        add_tube_to_bm(bm, mat_map["emerald_trim"], g1, (side * 0.233, 1.010, bar_z + 0.019), 0.018, 0.015, segs=12)

    # Left brake lever + front brake cable routing down stem
    add_box_to_bm(bm, mat_map["dark_metal"], (0.024, 0.026, 0.036), (-0.112, 1.004, bar_z - 0.014), bevel=0.004)
    add_tube_to_bm(bm, mat_map["alloy_silver"], (-0.112, 0.998, bar_z - 0.028), (-0.185, 0.992, bar_z - 0.020), 0.005, 0.004, segs=8)
    # Right thumb throttle pod with emerald ring
    add_tube_to_bm(bm, mat_map["emerald_trim"], (0.098, 1.012, bar_z), (0.118, 1.012, bar_z), 0.021, 0.021, segs=14)

    # Central Angled OLED Digital Speedometer Head Unit
    add_box_to_bm(bm, mat_map["dark_metal"], (0.056, 0.020, 0.082), (0.0, 1.024, bar_z - 0.004), rot_euler_three=(0.32, 0, 0), bevel=0.006)
    add_box_to_bm(bm, mat_map["oled_cyan"], (0.042, 0.005, 0.064), (0.0, 1.033, bar_z - 0.003), rot_euler_three=(0.32, 0, 0))

    bmesh.ops.transform(bm, matrix=pivot_world_inv, verts=bm.verts)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)

    mesh = bpy.data.meshes.new("EScooter_Steer_Assembly_Mesh")
    bm.to_mesh(mesh)
    bm.free()
    for m in mats_list:
        mesh.materials.append(m)
    obj = bpy.data.objects.new("EScooter_Steer_Assembly", mesh)
    obj.parent = steering_pivot_obj
    bpy.context.scene.collection.objects.link(obj)
    return obj


def build_scooter_led_object(mat_led):
    """Emissive emerald side deck accent strips (material named EScooter_Battery_LED so ScooterBay pulses it on charge!)."""
    bm = bmesh.new()
    for side in (-1, 1):
        add_box_to_bm(bm, 0, (0.006, 0.010, 0.44), (side * 0.093, 0.126, 0.03), bevel=0.002)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new("Scooter_Battery_LED_Mesh")
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(mat_led)
    obj = bpy.data.objects.new("Scooter_Battery_LED", mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def main():
    clear_scene()

    mats_dict = {
        "dark_metal": make_pbr("EScooter_Anodized_Graphite", (0.075, 0.09, 0.11, 1.0), metallic=0.82, roughness=0.28),
        "emerald_trim": make_pbr("EScooter_Emerald_Metallic", (0.05, 0.48, 0.28, 1.0), metallic=0.65, roughness=0.22, coat=1.0, coat_rough=0.06),
        "alloy_silver": make_pbr("EScooter_Brushed_Alloy", (0.76, 0.80, 0.84, 1.0), metallic=0.92, roughness=0.22),
        "chrome": make_pbr("EScooter_Stainless_Chrome", (0.88, 0.90, 0.93, 1.0), metallic=0.96, roughness=0.14),
        "tire": make_pbr("EScooter_Tire_Rubber", (0.055, 0.06, 0.065, 1.0), metallic=0.0, roughness=0.84),
        "grip_rubber": make_pbr("EScooter_Grip_Rubber", (0.10, 0.11, 0.125, 1.0), metallic=0.0, roughness=0.76),
        "fender_black": make_pbr("EScooter_Matte_Fender", (0.085, 0.095, 0.115, 1.0), metallic=0.25, roughness=0.42),
        "oled_cyan": make_pbr("EScooter_Cockpit_OLED", (0.08, 0.84, 0.72, 1.0), roughness=0.15, emit_color=(0.12, 0.92, 0.78, 1.0), emit_strength=2.8),
        "headlight_led": make_pbr("EScooter_Headlight_LED", (1.0, 0.96, 0.84, 1.0), roughness=0.1, emit_color=(1.0, 0.96, 0.82, 1.0), emit_strength=4.5),
        "taillight_led": make_pbr("EScooter_Taillight_LED", (0.95, 0.08, 0.08, 1.0), roughness=0.15, emit_color=(1.0, 0.08, 0.08, 1.0), emit_strength=3.6),
    }
    mat_battery_led = make_pbr("EScooter_Battery_LED", (0.10, 0.94, 0.48, 1.0), roughness=0.15, emit_color=(0.10, 0.96, 0.48, 1.0), emit_strength=3.8)

    mats_list = list(mats_dict.values())
    mat_map = {k: idx for idx, k in enumerate(mats_dict.keys())}

    # 1. Stationary Deck, Neck, Rear Wheel & Emerald Deck LED Strips
    build_deck_and_neck(mats_list, mat_map)
    build_scooter_wheel("Wheel_Rear", (0.0, 0.135, 0.410), mats_list, mat_map, is_rear=True)
    build_scooter_led_object(mat_battery_led)

    # 2. Articulated Steering Rig: Steering_Tilt (fixed rake) -> Steering_Pivot (rotates around local Y in Three.js!)
    steer_tilt = bpy.data.objects.new("Steering_Tilt", None)
    steer_tilt.location = t2b(*STEER_PIVOT_THREE)
    steer_tilt.rotation_euler = Euler((STEER_RAKE_RAD, 0.0, 0.0), "XYZ")
    bpy.context.scene.collection.objects.link(steer_tilt)

    steer_pivot = bpy.data.objects.new("Steering_Pivot", None)
    steer_pivot.parent = steer_tilt
    bpy.context.scene.collection.objects.link(steer_pivot)

    bpy.context.view_layer.update()
    pivot_world_m = steer_tilt.matrix_world.copy()
    pivot_world_inv = pivot_world_m.inverted()

    build_scooter_steering_assembly(mats_list, mat_map, steer_pivot, pivot_world_inv)
    build_scooter_wheel(
        "Wheel_Front",
        (0.0, 0.135, -0.410),
        mats_list,
        mat_map,
        is_rear=False,
        parent_obj=steer_pivot,
        parent_world_inv=pivot_world_inv,
    )

    blend_path = os.path.join(BLENDER_DIR, "ecocharge_escooter.blend")
    bpy.ops.wm.save_as_mainfile(filepath=blend_path)
    print(f"Saved Blender e-scooter scene: {blend_path}")

    out_path = os.path.join(MODELS_DIR, "escooter.glb")
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_materials="EXPORT",
    )
    kb = os.path.getsize(out_path) / 1024.0
    print(f"Exported articulated escooter.glb: {kb:.1f} KB")
    print("ESCOOTER_BLENDER_DONE")


if __name__ == "__main__":
    main()
