"""
ECOCHARGE 3D — Museum-Grade Photorealistic Urban E-Bike Generator with Articulated Steering Rig (Blender 5.3)
Exports public/models/ebike.glb (and blender/ecocharge_ebike.blend).

Orientation & Articulated Node Hierarchy (Three.js convention, export_yup=True):
  - Facing -Z (front wheel at z = -0.54, rear wheel at z = +0.54).
  - Ground contact at y = 0.0; wheel hub centers at y = 0.34 (27.5" urban tires).
  - EBike_Frame: Stationary hydroformed emerald-teal & matte-graphite rear/main frame, head-tube outer sleeve,
    integrated downtube battery + right-side charging socket, saddle, crankset/chain/pedals, rear fender & pannier rack.
  - Bike_Battery_LED: Emissive 5-segment battery charge bar on downtube.
  - Wheel_Rear (origin [0, 0.34, +0.54]): Spins around local X axis.
  - Steering_Tilt (origin [0, 0.805, -0.34], rotation.x = +0.33929 rad = head-tube rake axis):
      └── Steering_Pivot (origin [0, 0, 0], rest rotation [0, 0, 0] -> rotate around local Y in Three.js to steer!):
            ├── EBike_Steer_Assembly (fork crown, gold stanchions, lower fork sliders, front brake caliper,
            │   front fender + fork-mounted stays, fork headlight, stem, swept handlebars, cognac leather grips,
            │   brake levers, and cyan OLED cockpit display)
            └── Wheel_Front (origin at front axle dropout -> steers with fork AND spins around its own local X axis!)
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

# Exact head-tube steering axis in Three.js vehicle space:
# head_bot = (0.0, 0.72, -0.37) -> head_top = (0.0, 0.89, -0.31)
# Midpoint P_pivot = (0.0, 0.805, -0.34), delta = (0.0, +0.17, +0.06) -> rake = +atan2(0.06, 0.17)
STEER_PIVOT_THREE = (0.0, 0.805, -0.34)
STEER_RAKE_RAD = math.atan2(0.06, 0.17)  # +0.3392926 rad (~19.44 deg)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def t2b(x, y, z):
    """Three.js (X right, Y up, Z back/front) -> Blender (X right, Y -Z, Z Y)."""
    return Vector((x, -z, y))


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


def add_torus_yz_to_bm(bm, mat_idx, major_r, minor_r, center_three=(0, 0, 0), major_segs=42, minor_segs=16, oval_x=1.0):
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


def add_arc_fender(bm, mat_idx, hub_three, radius, width, start_deg, end_deg, segs=22):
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


def build_wheel_object(name, hub_pos_three, mats_list, mat_map, is_rear=False, parent_obj=None, parent_world_inv=None):
    """Builds a hub-centered wheel object (tire, reflective stripe, alloy rim, 24 spokes, disc rotor, hub/motor)."""
    bm = bmesh.new()

    # 1. Plump treaded urban rubber tire (outer radius = 0.296 + 0.044 = 0.34m)
    add_torus_yz_to_bm(bm, mat_map["tire"], 0.296, 0.044, (0, 0, 0), major_segs=44, minor_segs=16, oval_x=0.92)
    for i in range(36):
        a = 2.0 * math.pi * i / 36.0
        ty = math.sin(a) * 0.338
        tz = math.cos(a) * 0.338
        add_box_to_bm(bm, mat_map["tire"], (0.048, 0.010, 0.014), (0, ty, tz), rot_euler_three=(a, 0, 0))

    # 2. High-visibility urban silver reflective sidewall rings
    for sx in (-0.036, 0.036):
        add_torus_yz_to_bm(bm, mat_map["chrome"], 0.275, 0.0032, (sx, 0, 0), major_segs=36, minor_segs=6)

    # 3. Deep-profile anodized matte black alloy rim + machined silver inner bead
    add_torus_yz_to_bm(bm, mat_map["dark_metal"], 0.252, 0.018, (0, 0, 0), major_segs=40, minor_segs=12, oval_x=0.72)
    add_torus_yz_to_bm(bm, mat_map["alloy_silver"], 0.238, 0.005, (0, 0, 0), major_segs=36, minor_segs=8)

    # 4. 24 Crossed Stainless Tension Spokes
    n_spokes = 24
    r_hub = 0.068 if is_rear else 0.028
    r_rim = 0.244
    for i in range(n_spokes):
        a1 = (i / n_spokes) * 2.0 * math.pi
        side = 1.0 if i % 2 == 0 else -1.0
        a2 = a1 + side * 0.38
        p0 = (side * 0.028, math.sin(a1) * r_hub, math.cos(a1) * r_hub)
        p1 = (0.0, math.sin(a2) * r_rim, math.cos(a2) * r_rim)
        add_tube_to_bm(bm, mat_map["chrome"], p0, p1, 0.0020, 0.0020, segs=6, cap=False)

    # 5. Presta valve stem
    add_tube_to_bm(bm, mat_map["chrome"], (0, -0.24, 0), (0, -0.205, 0), 0.0032, 0.0026, segs=8)

    # 6. Drilled Stainless Hydraulic Disc Brake Rotor (left side: x = -0.044)
    add_tube_to_bm(bm, mat_map["chrome"], (-0.044, 0, 0), (-0.040, 0, 0), 0.095, 0.095, segs=28)
    add_tube_to_bm(bm, mat_map["dark_metal"], (-0.046, 0, 0), (-0.038, 0, 0), 0.062, 0.062, segs=18)

    # 7. Hub / Direct-Drive Brushless Rear E-Motor + 9-Speed Cassette
    if is_rear:
        add_tube_to_bm(bm, mat_map["dark_metal"], (-0.052, 0, 0), (0.052, 0, 0), 0.074, 0.074, segs=22)
        add_tube_to_bm(bm, mat_map["emerald_frame"], (-0.054, 0, 0), (-0.046, 0, 0), 0.076, 0.076, segs=22)
        for idx, cr in enumerate((0.054, 0.046, 0.039, 0.033, 0.027)):
            cx = 0.044 + idx * 0.0055
            add_tube_to_bm(bm, mat_map["alloy_silver"], (cx, 0, 0), (cx + 0.0035, 0, 0), cr, cr, segs=18)
    else:
        add_tube_to_bm(bm, mat_map["alloy_silver"], (-0.048, 0, 0), (0.048, 0, 0), 0.026, 0.026, segs=18)
        add_tube_to_bm(bm, mat_map["dark_metal"], (-0.056, 0, 0), (0.056, 0, 0), 0.012, 0.012, segs=12)

    # Note: wheel vertices are centered at hub_pos_three with upright axes; if parented to a tilted Steering_Pivot,
    # counter-tilt only the object rotation so Wheel_Front's local X axis remains the exact horizontal wheel axle!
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


def build_stationary_frame(mats_list, mat_map):
    """Builds the stationary hydroformed rear/main frame, integrated battery, drivetrain, saddle, rear fender & rack."""
    bm = bmesh.new()

    bb = (0.0, 0.32, 0.04)
    seat_top = (0.0, 0.80, 0.21)
    head_bot = (0.0, 0.72, -0.37)
    head_top = (0.0, 0.89, -0.31)

    # 1. HYDROFORMED SATIN EMERALD-TEAL & MATTE GRAPHITE FRAME
    add_tube_to_bm(bm, mat_map["dark_metal"], head_bot, head_top, 0.029, 0.027, segs=18)
    # Machined headset bearing cups top & bottom
    add_tube_to_bm(bm, mat_map["alloy_silver"], (0.0, 0.712, -0.373), head_bot, 0.030, 0.030, segs=18)
    add_tube_to_bm(bm, mat_map["alloy_silver"], head_top, (0.0, 0.898, -0.307), 0.028, 0.028, segs=18)

    add_tube_to_bm(bm, mat_map["emerald_frame"], seat_top, (0.0, 0.85, -0.32), 0.020, 0.025, segs=18)
    add_tube_to_bm(bm, mat_map["emerald_frame"], bb, (0.0, 0.75, -0.35), 0.038, 0.036, segs=18)
    add_box_to_bm(
        bm,
        mat_map["battery_housing"],
        (0.068, 0.064, 0.39),
        (0.0, 0.56, -0.17),
        rot_euler_three=(0.79, 0, 0),
        bevel=0.010,
    )
    # Right-side Weatherproof E-Bike Charging Port Socket (+0.042, 0.57, -0.15)
    add_tube_to_bm(bm, mat_map["alloy_silver"], (0.030, 0.57, -0.15), (0.048, 0.57, -0.15), 0.017, 0.015, segs=16)
    add_tube_to_bm(bm, mat_map["dark_metal"], (0.046, 0.57, -0.15), (0.050, 0.57, -0.15), 0.011, 0.011, segs=14)

    add_tube_to_bm(bm, mat_map["dark_metal"], bb, seat_top, 0.024, 0.022, segs=18)
    add_tube_to_bm(bm, mat_map["dark_metal"], (-0.042, 0.32, 0.04), (0.042, 0.32, 0.04), 0.034, 0.034, segs=18)

    for side in (-1, 1):
        drop = (side * 0.066, 0.34, 0.54)
        add_polyline_tube(
            bm,
            mat_map["dark_metal"],
            [(side * 0.032, 0.32, 0.04), (side * 0.062, 0.315, 0.28), drop],
            [0.015, 0.013, 0.011],
            segs=12,
        )
        add_polyline_tube(
            bm,
            mat_map["emerald_frame"],
            [(side * 0.022, 0.77, 0.20), (side * 0.060, 0.57, 0.38), drop],
            [0.013, 0.012, 0.010],
            segs=12,
        )

    # Rear hydraulic brake caliper + rear rack red LED taillight
    add_box_to_bm(bm, mat_map["dark_metal"], (0.028, 0.052, 0.045), (-0.046, 0.41, 0.48), rot_euler_three=(-0.3, 0, 0), bevel=0.005)
    add_box_to_bm(bm, mat_map["taillight_led"], (0.052, 0.022, 0.018), (0.0, 0.755, 0.805), bevel=0.004)

    # Seatpost + sculpted leather saddle
    add_tube_to_bm(bm, mat_map["alloy_silver"], seat_top, (0.0, 0.935, 0.26), 0.0155, 0.015, segs=14)
    add_tube_to_bm(bm, mat_map["dark_metal"], (0.0, 0.79, 0.206), (0.0, 0.818, 0.216), 0.026, 0.026, segs=16)
    add_box_to_bm(bm, mat_map["leather"], (0.052, 0.032, 0.12), (0.0, 0.968, 0.18), bevel=0.014)
    add_box_to_bm(bm, mat_map["leather"], (0.145, 0.038, 0.16), (0.0, 0.972, 0.30), bevel=0.018)
    for sx in (-0.022, 0.022):
        add_tube_to_bm(bm, mat_map["chrome"], (sx, 0.942, 0.21), (sx, 0.948, 0.33), 0.004, 0.004, segs=8)

    # Drivetrain: crankset, 44T chainring, chain & pedals
    add_tube_to_bm(bm, mat_map["dark_metal"], (0.046, 0.32, 0.04), (0.052, 0.32, 0.04), 0.088, 0.088, segs=28)
    add_tube_to_bm(bm, mat_map["alloy_silver"], (0.052, 0.32, 0.04), (0.055, 0.32, 0.04), 0.092, 0.092, segs=28)
    chain_pts = []
    for i in range(9):
        a = -math.pi * 0.5 + (i / 8.0) * math.pi
        chain_pts.append((0.050, 0.32 + math.sin(a) * 0.084, 0.04 - math.cos(a) * 0.084))
    for i in range(9):
        a = math.pi * 0.5 + (i / 8.0) * math.pi
        chain_pts.append((0.050, 0.34 + math.sin(a) * 0.042, 0.54 - math.cos(a) * 0.042))
    add_polyline_tube(bm, mat_map["dark_metal"], chain_pts, 0.0055, segs=8, closed=True)
    add_tube_to_bm(bm, mat_map["dark_metal"], (0.058, 0.32, 0.04), (0.062, 0.17, -0.02), 0.013, 0.010, segs=10)
    add_box_to_bm(bm, mat_map["dark_metal"], (0.088, 0.018, 0.072), (0.105, 0.17, -0.02), bevel=0.004)
    add_tube_to_bm(bm, mat_map["dark_metal"], (-0.056, 0.32, 0.04), (-0.060, 0.47, 0.10), 0.013, 0.010, segs=10)
    add_box_to_bm(bm, mat_map["dark_metal"], (0.088, 0.018, 0.072), (-0.104, 0.47, 0.10), bevel=0.004)

    # Rear fender + stays + tubular rear pannier rack
    add_arc_fender(bm, mat_map["fender_black"], (0.0, 0.34, 0.54), 0.362, 0.068, -88, 78, segs=26)
    for side in (-1, 1):
        add_tube_to_bm(bm, mat_map["chrome"], (side * 0.066, 0.34, 0.54), (side * 0.038, 0.50, 0.85), 0.003, 0.003, segs=6)
        add_tube_to_bm(bm, mat_map["dark_metal"], (side * 0.070, 0.36, 0.54), (side * 0.068, 0.74, 0.74), 0.007, 0.007, segs=8)
        add_tube_to_bm(bm, mat_map["dark_metal"], (side * 0.068, 0.74, 0.78), (side * 0.068, 0.74, 0.32), 0.008, 0.008, segs=8)
        add_tube_to_bm(bm, mat_map["dark_metal"], (side * 0.068, 0.74, 0.32), (side * 0.028, 0.72, 0.22), 0.007, 0.007, segs=8)
    for rz in (0.38, 0.54, 0.70, 0.78):
        add_tube_to_bm(bm, mat_map["dark_metal"], (-0.068, 0.74, rz), (0.068, 0.74, rz), 0.0065, 0.0065, segs=8)

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new("EBike_Frame_Mesh")
    bm.to_mesh(mesh)
    bm.free()
    for m in mats_list:
        mesh.materials.append(m)
    obj = bpy.data.objects.new("EBike_Frame", mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def build_steering_assembly(mats_list, mat_map, steering_pivot_obj, pivot_world_inv):
    """Builds the articulated front fork, front fender, headlight, stem, swept handlebars, leather grips & OLED cockpit."""
    bm = bmesh.new()

    head_bot = (0.0, 0.72, -0.37)
    head_top = (0.0, 0.89, -0.31)
    stem_top = (0.0, 0.99, -0.34)

    # 1. Steerer shaft passing cleanly along the exact head-tube axis + forged stem
    add_tube_to_bm(bm, mat_map["dark_metal"], (0.0, 0.70, -0.377), (0.0, 0.98, -0.278), 0.016, 0.016, segs=14)
    add_tube_to_bm(bm, mat_map["dark_metal"], (0.0, 0.97, -0.281), stem_top, 0.017, 0.018, segs=14)

    # 2. Telescopic suspension front fork + fork-mounted front brake caliper & fender
    add_box_to_bm(bm, mat_map["dark_metal"], (0.125, 0.036, 0.048), (0.0, 0.70, -0.38), rot_euler_three=(0.34, 0, 0), bevel=0.008)
    for side in (-1, 1):
        p_crown = (side * 0.054, 0.69, -0.38)
        p_mid = (side * 0.054, 0.54, -0.45)
        p_axle = (side * 0.054, 0.34, -0.54)
        add_tube_to_bm(bm, mat_map["fork_gold"], p_crown, p_mid, 0.016, 0.016, segs=14)
        add_tube_to_bm(bm, mat_map["dark_metal"], p_mid, p_axle, 0.021, 0.018, segs=14)
        # Fork-mounted front fender stays (turn cleanly with fork!)
        add_tube_to_bm(bm, mat_map["chrome"], (side * 0.054, 0.34, -0.54), (side * 0.036, 0.48, -0.21), 0.003, 0.003, segs=6)

    add_polyline_tube(
        bm,
        mat_map["dark_metal"],
        [(-0.054, 0.54, -0.45), (-0.048, 0.67, -0.49), (0.0, 0.71, -0.50), (0.048, 0.67, -0.49), (0.054, 0.54, -0.45)],
        0.011,
        segs=10,
    )
    add_box_to_bm(bm, mat_map["dark_metal"], (0.028, 0.055, 0.045), (-0.046, 0.40, -0.47), rot_euler_three=(0.4, 0, 0), bevel=0.005)
    add_arc_fender(bm, mat_map["fender_black"], (0.0, 0.34, -0.54), 0.362, 0.068, -42, 72, segs=22)

    # 3. Fork-crown LED projector headlight (steers into the turn!)
    add_tube_to_bm(bm, mat_map["dark_metal"], (0.0, 0.74, -0.40), (0.0, 0.75, -0.455), 0.024, 0.028, segs=16)
    add_tube_to_bm(bm, mat_map["headlight_led"], (0.0, 0.75, -0.454), (0.0, 0.75, -0.462), 0.024, 0.022, segs=16)

    # 4. Swept ergonomic urban handlebars, cognac leather grips, brake levers & OLED cockpit screen
    bar_pts = [
        (-0.31, 1.00, -0.26),
        (-0.20, 1.005, -0.31),
        (-0.09, 0.995, -0.34),
        (0.0, 0.99, -0.345),
        (0.09, 0.995, -0.34),
        (0.20, 1.005, -0.31),
        (0.31, 1.00, -0.26),
    ]
    add_polyline_tube(bm, mat_map["dark_metal"], bar_pts, 0.0125, segs=12)
    for side in (-1, 1):
        g0 = (side * 0.195, 1.004, -0.312)
        g1 = (side * 0.312, 1.00, -0.258)
        add_tube_to_bm(bm, mat_map["leather"], g0, g1, 0.0175, 0.0185, segs=14)
        add_tube_to_bm(bm, mat_map["alloy_silver"], g1, (side * 0.320, 1.00, -0.254), 0.018, 0.015, segs=12)
        add_box_to_bm(bm, mat_map["dark_metal"], (0.028, 0.030, 0.042), (side * 0.175, 0.99, -0.325), bevel=0.004)
        add_tube_to_bm(bm, mat_map["alloy_silver"], (side * 0.175, 0.985, -0.342), (side * 0.255, 0.978, -0.328), 0.0055, 0.0045, segs=8)
    add_box_to_bm(bm, mat_map["dark_metal"], (0.068, 0.018, 0.048), (0.0, 1.018, -0.345), rot_euler_three=(0.45, 0, 0), bevel=0.004)
    add_box_to_bm(bm, mat_map["oled_cyan"], (0.056, 0.005, 0.036), (0.0, 1.026, -0.342), rot_euler_three=(0.45, 0, 0))

    # Transform vertices from Blender world space into Steering_Pivot's local space!
    bmesh.ops.transform(bm, matrix=pivot_world_inv, verts=bm.verts)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)

    mesh = bpy.data.meshes.new("EBike_Steer_Assembly_Mesh")
    bm.to_mesh(mesh)
    bm.free()
    for m in mats_list:
        mesh.materials.append(m)
    obj = bpy.data.objects.new("EBike_Steer_Assembly", mesh)
    obj.parent = steering_pivot_obj
    bpy.context.scene.collection.objects.link(obj)
    return obj


def build_battery_led_object(mat_led):
    bm = bmesh.new()
    for i in range(5):
        t = (i - 2) * 0.026
        add_box_to_bm(
            bm,
            0,
            (0.016, 0.006, 0.016),
            (0.0, 0.625 + t * 0.70, -0.225 - t * 0.71),
            rot_euler_three=(0.79, 0, 0),
            bevel=0.0015,
        )
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new("Bike_Battery_LED_Mesh")
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(mat_led)
    obj = bpy.data.objects.new("Bike_Battery_LED", mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def main():
    clear_scene()

    mats_dict = {
        "emerald_frame": make_pbr("EBike_Emerald_Metallic", (0.04, 0.42, 0.26, 1.0), metallic=0.68, roughness=0.22, coat=1.0, coat_rough=0.06),
        "dark_metal": make_pbr("EBike_Anodized_Black", (0.07, 0.085, 0.10, 1.0), metallic=0.82, roughness=0.28),
        "battery_housing": make_pbr("EBike_Battery_Pack", (0.05, 0.06, 0.075, 1.0), metallic=0.45, roughness=0.36),
        "alloy_silver": make_pbr("EBike_Brushed_Alloy", (0.76, 0.80, 0.84, 1.0), metallic=0.92, roughness=0.22),
        "chrome": make_pbr("EBike_Stainless_Chrome", (0.88, 0.90, 0.93, 1.0), metallic=0.96, roughness=0.14),
        "fork_gold": make_pbr("EBike_Fork_Stanchion", (0.74, 0.60, 0.34, 1.0), metallic=0.92, roughness=0.18),
        "tire": make_pbr("EBike_Tire_Rubber", (0.06, 0.065, 0.07, 1.0), metallic=0.0, roughness=0.84),
        "fender_black": make_pbr("EBike_Matte_Fender", (0.09, 0.10, 0.12, 1.0), metallic=0.25, roughness=0.42),
        "leather": make_pbr("EBike_Cognac_Leather", (0.44, 0.22, 0.10, 1.0), metallic=0.0, roughness=0.56),
        "oled_cyan": make_pbr("EBike_Cockpit_OLED", (0.08, 0.72, 0.96, 1.0), roughness=0.15, emit_color=(0.14, 0.80, 1.0, 1.0), emit_strength=2.8),
        "headlight_led": make_pbr("EBike_Headlight_LED", (1.0, 0.96, 0.84, 1.0), roughness=0.1, emit_color=(1.0, 0.96, 0.82, 1.0), emit_strength=4.5),
        "taillight_led": make_pbr("EBike_Taillight_LED", (0.95, 0.08, 0.08, 1.0), roughness=0.15, emit_color=(1.0, 0.08, 0.08, 1.0), emit_strength=3.6),
    }
    mat_battery_led = make_pbr("EBike_Battery_LED", (0.10, 0.92, 0.46, 1.0), roughness=0.15, emit_color=(0.10, 0.94, 0.46, 1.0), emit_strength=4.2)

    mats_list = list(mats_dict.values())
    mat_map = {k: idx for idx, k in enumerate(mats_dict.keys())}

    # 1. Stationary Frame, Rear Wheel & Battery Status LED
    build_stationary_frame(mats_list, mat_map)
    build_wheel_object("Wheel_Rear", (0.0, 0.34, 0.54), mats_list, mat_map, is_rear=True)
    build_battery_led_object(mat_battery_led)

    # 2. Articulated Head-Tube Steering Rig: Steering_Tilt (fixed rake) -> Steering_Pivot (rotates around local Y in Three.js!)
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

    build_steering_assembly(mats_list, mat_map, steer_pivot, pivot_world_inv)
    build_wheel_object(
        "Wheel_Front",
        (0.0, 0.34, -0.54),
        mats_list,
        mat_map,
        is_rear=False,
        parent_obj=steer_pivot,
        parent_world_inv=pivot_world_inv,
    )

    blend_path = os.path.join(BLENDER_DIR, "ecocharge_ebike.blend")
    bpy.ops.wm.save_as_mainfile(filepath=blend_path)
    print(f"Saved Blender e-bike scene: {blend_path}")

    out_path = os.path.join(MODELS_DIR, "ebike.glb")
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_materials="EXPORT",
    )
    kb = os.path.getsize(out_path) / 1024.0
    print(f"Exported articulated ebike.glb: {kb:.1f} KB")
    print("EBIKE_BLENDER_DONE")


if __name__ == "__main__":
    main()
