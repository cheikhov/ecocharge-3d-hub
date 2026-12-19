import os
import math
import bpy
import bmesh
from mathutils import Vector, Euler

# ==============================================================================
# ECOCHARGE — Blender 5.3 Architectural & Product Digital Twin Builder
# Coordinate mapping (Three.js -> Blender, so glTF export_yup=True matches 1:1):
#   Blender X =  Three X
#   Blender Y = -Three Z
#   Blender Z =  Three Y
# ==============================================================================

PROJECT_ROOT = r"C:\Users\Administrator\.gemini\antigravity\scratch\ecocharge-3d-hub"
TEX_DIR = os.path.join(PROJECT_ROOT, "public", "textures")
MODELS_DIR = os.path.join(PROJECT_ROOT, "public", "models")
BLENDER_DIR = os.path.join(PROJECT_ROOT, "blender")
RENDERS_DIR = os.path.join(BLENDER_DIR, "renders")

os.makedirs(BLENDER_DIR, exist_ok=True)
os.makedirs(RENDERS_DIR, exist_ok=True)
os.makedirs(MODELS_DIR, exist_ok=True)


def t2b(x, y, z):
    """Convert Three.js (x, y, z) to Blender (x, -z, y)."""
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


def load_image_cached(filename):
    path = os.path.join(TEX_DIR, filename)
    if not os.path.exists(path):
        return None
    for img in bpy.data.images:
        if os.path.abspath(img.filepath) == os.path.abspath(path):
            return img
    return bpy.data.images.load(path)


def make_pbr_material(
    name,
    base_color=(0.12, 0.14, 0.18, 1.0),
    metallic=0.85,
    roughness=0.28,
    tex_filename=None,
    tex_scale=(1.0, 1.0, 1.0),
    coat_weight=0.0,
    coat_roughness=0.1,
    alpha=1.0,
    transmission=0.0,
    ior=1.45,
):
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    out.location = (400, 0)

    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.location = (100, 0)
    bsdf.inputs["Base Color"].default_value = base_color
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat_weight
        bsdf.inputs["Coat Roughness"].default_value = coat_roughness
    if "Alpha" in bsdf.inputs:
        bsdf.inputs["Alpha"].default_value = alpha
    if "Transmission Weight" in bsdf.inputs and transmission > 0:
        bsdf.inputs["Transmission Weight"].default_value = transmission
    if "IOR" in bsdf.inputs:
        bsdf.inputs["IOR"].default_value = ior

    if alpha < 1.0:
        mat.blend_method = "BLEND"

    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    if tex_filename:
        img = load_image_cached(tex_filename)
        if img:
            tex_coord = nt.nodes.new("ShaderNodeTexCoord")
            tex_coord.location = (-600, 0)
            mapping = nt.nodes.new("ShaderNodeMapping")
            mapping.location = (-400, 0)
            mapping.inputs["Scale"].default_value = tex_scale
            tex = nt.nodes.new("ShaderNodeTexImage")
            tex.location = (-200, 0)
            tex.image = img

            mix = nt.nodes.new("ShaderNodeMix")
            mix.data_type = "RGBA"
            mix.blend_type = "MULTIPLY"
            mix.location = (-20, 150)
            mix.inputs["Factor"].default_value = 0.45
            mix.inputs["B"].default_value = base_color

            nt.links.new(tex_coord.outputs["Generated"], mapping.inputs["Vector"])
            nt.links.new(mapping.outputs["Vector"], tex.inputs["Vector"])
            nt.links.new(tex.outputs["Color"], mix.inputs["A"])
            nt.links.new(mix.outputs["Result"], bsdf.inputs["Base Color"])

            # Subtle bump from texture luminance
            bump = nt.nodes.new("ShaderNodeBump")
            bump.location = (-20, -150)
            bump.inputs["Strength"].default_value = 0.08
            bump.inputs["Distance"].default_value = 0.005
            nt.links.new(tex.outputs["Color"], bump.inputs["Height"])
            nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])

    return mat


def make_emissive_material(name, color=(0.13, 0.77, 0.37, 1.0), strength=4.0):
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    out.location = (300, 0)
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.location = (0, 0)
    bsdf.inputs["Base Color"].default_value = color
    bsdf.inputs["Roughness"].default_value = 0.2
    if "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = color
    if "Emission Strength" in bsdf.inputs:
        bsdf.inputs["Emission Strength"].default_value = strength
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def create_beveled_box(name, size_three, pos_three, mat, col, bevel_width=0.018, bevel_segments=3, rot_euler_three=None):
    """Create a beveled box using Three.js size (w, h, d) and position (x, y, z)."""
    sx, sy, sz = size_three
    mesh = bpy.data.meshes.new(name + "_Mesh")
    bm = bmesh.new()
    # In Blender: X=sx, Y=sz (Three Z), Z=sy (Three Y)
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(sx, sz, sy), verts=bm.verts)
    if bevel_width > 0:
        bmesh.ops.bevel(
            bm,
            geom=list(bm.edges),
            offset=bevel_width,
            segments=bevel_segments,
            profile=0.5,
            affect="EDGES",
        )
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    obj.location = t2b(*pos_three)
    if rot_euler_three:
        rx, ry, rz = rot_euler_three
        obj.rotation_euler = Euler((rx, -rz, ry), "XYZ")
    if mat:
        obj.data.materials.append(mat)
    # Smooth shading with weighted normals / auto smooth
    for p in obj.data.polygons:
        p.use_smooth = True
    link_obj(obj, col)
    return obj


def create_cylinder(name, radius, height, pos_three, mat, col, segments=24, rot_three=(0, 0, 0), bevel=0.004):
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
            bmesh.ops.bevel(bm, geom=cap_edges, offset=bevel, segments=2, profile=0.5, affect="EDGES")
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


def create_rounded_slab(name, w, d_three, h_three, corner_r, pos_three, mat, col, bevel=0.02):
    """Create a rounded-corner architectural slab (plinth, sub-tray) centered in X/Z, resting from 0..h_three."""
    mesh = bpy.data.meshes.new(name + "_Mesh")
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(w, d_three, h_three), verts=bm.verts)
    # Bevel vertical edges for corner radius
    vert_edges = [e for e in bm.edges if abs(e.verts[0].co.z - e.verts[1].co.z) > h_three * 0.5]
    bmesh.ops.bevel(bm, geom=vert_edges, offset=corner_r, segments=6, profile=0.5, affect="EDGES")
    # Bevel top & bottom perimeter
    horiz_edges = [e for e in bm.edges if abs(e.verts[0].co.z - e.verts[1].co.z) < 1e-4]
    bmesh.ops.bevel(bm, geom=horiz_edges, offset=bevel, segments=3, profile=0.5, affect="EDGES")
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
        "anodized_dark": make_pbr_material(
            "Anodized_Dark_Metal",
            base_color=(0.075, 0.09, 0.115, 1.0),
            metallic=0.88,
            roughness=0.26,
            tex_filename="brushed_metal_albedo.jpg",
            tex_scale=(2.0, 2.0, 2.0),
        ),
        "anodized_mid": make_pbr_material(
            "Anodized_Mid_Metal",
            base_color=(0.14, 0.17, 0.21, 1.0),
            metallic=0.85,
            roughness=0.30,
            tex_filename="brushed_metal_albedo.jpg",
            tex_scale=(2.0, 2.0, 2.0),
        ),
        "stainless": make_pbr_material(
            "Brushed_Stainless",
            base_color=(0.68, 0.72, 0.77, 1.0),
            metallic=0.92,
            roughness=0.20,
        ),
        "brass": make_pbr_material(
            "Brass_Contact",
            base_color=(0.82, 0.65, 0.25, 1.0),
            metallic=0.95,
            roughness=0.18,
        ),
        "concrete": make_pbr_material(
            "Precast_Concrete",
            base_color=(0.84, 0.87, 0.90, 1.0),
            metallic=0.03,
            roughness=0.66,
            tex_filename="concrete_plinth_albedo.jpg",
            tex_scale=(3.0, 1.5, 1.0),
        ),
        "solar_pv": make_pbr_material(
            "Monocrystalline_Solar",
            base_color=(0.03, 0.06, 0.13, 1.0),
            metallic=0.88,
            roughness=0.14,
            tex_filename="solar_panel_albedo.jpg",
            tex_scale=(1.0, 1.0, 1.0),
            coat_weight=1.0,
            coat_roughness=0.04,
        ),
        "dark_glass": make_pbr_material(
            "Tempered_Dark_Glass",
            base_color=(0.02, 0.03, 0.05, 1.0),
            metallic=0.1,
            roughness=0.06,
            coat_weight=1.0,
            coat_roughness=0.03,
        ),
        "clear_glass": make_pbr_material(
            "Tempered_Clear_Glass",
            base_color=(0.85, 0.92, 0.98, 1.0),
            metallic=0.0,
            roughness=0.04,
            alpha=0.28,
            transmission=0.85,
            ior=1.52,
        ),
        "moss_soil": make_pbr_material(
            "Planter_Moss",
            base_color=(0.18, 0.34, 0.12, 1.0),
            metallic=0.0,
            roughness=0.88,
            tex_filename="moss_grass_albedo.jpg",
            tex_scale=(2.0, 2.0, 2.0),
        ),
        "asphalt": make_pbr_material(
            "Urban_Asphalt",
            base_color=(0.12, 0.13, 0.15, 1.0),
            metallic=0.0,
            roughness=0.82,
            tex_filename="asphalt_albedo.jpg",
            tex_scale=(8.0, 8.0, 1.0),
        ),
        "neon_emerald": make_emissive_material("Neon_Emerald", (0.12, 0.85, 0.42, 1.0), strength=5.5),
        "neon_cyan": make_emissive_material("Neon_Cyan", (0.18, 0.72, 0.98, 1.0), strength=4.5),
        "warm_led": make_emissive_material("Warm_Downlight_LED", (1.0, 0.86, 0.58, 1.0), strength=6.0),
        "oled_screen": make_emissive_material("OLED_Display_Glow", (0.06, 0.32, 0.24, 1.0), strength=2.2),
    }


def build_plinth(mats, col):
    # Anodized sub-frame tray
    create_rounded_slab("Plinth_SubTray", 7.24, 3.04, 0.08, 0.20, (0, -0.09, 0), mats["anodized_dark"], col, bevel=0.015)
    # Precast concrete plinth
    create_rounded_slab("Plinth_Concrete", 7.00, 2.80, 0.26, 0.16, (0, 0.0, 0), mats["concrete"], col, bevel=0.022)
    # Front LED underglow channel
    create_beveled_box("Plinth_Front_LED", (6.50, 0.025, 0.025), (0, 0.04, 1.41), mats["neon_emerald"], col, bevel_width=0.004)
    # 4 corner anodized bumpers + stainless bolts
    for cx in (-3.38, 3.38):
        for cz in (-1.30, 1.30):
            create_beveled_box(f"Plinth_Bumper_{cx:.1f}_{cz:.1f}", (0.26, 0.30, 0.24), (cx, 0.14, cz), mats["anodized_dark"], col, bevel_width=0.024)
            create_cylinder(f"Plinth_Bolt_{cx:.1f}_{cz:.1f}", 0.016, 0.02, (cx, 0.295, cz), mats["stainless"], col, segments=6)

    # Left & Right Planter Beds
    for px in (-2.95, 2.95):
        create_beveled_box(f"Planter_Frame_{px:.1f}", (0.78, 0.10, 0.56), (px, 0.30, 0.92), mats["anodized_dark"], col, bevel_width=0.012)
        create_beveled_box(f"Planter_Moss_{px:.1f}", (0.70, 0.06, 0.48), (px, 0.33, 0.92), mats["moss_soil"], col, bevel_width=0.01)


def build_canopy(mats, col):
    # Left & Right structural columns + baseplates + braces + vertical LEDs
    for side, cx, sign in [("Left", -2.96, -1), ("Right", 2.96, 1)]:
        # Baseplate
        create_beveled_box(f"Canopy_Baseplate_{side}", (0.28, 0.036, 0.30), (cx, 0.306, -0.34), mats["anodized_dark"], col, bevel_width=0.006)
        # 4 anchor bolts
        for bx in (-0.10, 0.10):
            for bz in (-0.11, 0.11):
                create_cylinder(f"Canopy_Bolt_{side}_{bx}_{bz}", 0.012, 0.025, (cx + bx, 0.33, -0.34 + bz), mats["stainless"], col, segments=6)
        # Main vertical H-column
        create_beveled_box(f"Canopy_Column_{side}", (0.15, 2.96, 0.17), (cx, 1.77, -0.34), mats["anodized_dark"], col, bevel_width=0.018)
        # Diagonal brace connecting column to canopy roof
        create_beveled_box(
            f"Canopy_Brace_{side}",
            (0.095, 0.72, 0.105),
            (cx - sign * 0.14, 2.94, -0.14),
            mats["anodized_dark"],
            col,
            bevel_width=0.012,
            rot_euler_three=(0.55, 0.0, -sign * 0.36),
        )
        # Vertical emerald LED strip
        create_beveled_box(
            f"Canopy_ColLED_{side}",
            (0.016, 2.84, 0.024),
            (cx - sign * 0.076, 1.77, -0.278),
            mats["neon_emerald"],
            col,
            bevel_width=0.003,
        )

    # Canopy roof structural deck
    create_beveled_box("Canopy_Roof_Deck", (6.48, 0.16, 1.98), (0, 3.24, -0.05), mats["anodized_dark"], col, bevel_width=0.024)
    # Front fascia header
    create_beveled_box("Canopy_Fascia", (6.48, 0.36, 0.12), (0, 3.36, 0.89), mats["anodized_dark"], col, bevel_width=0.02)
    # Front glowing emerald trim bar
    create_beveled_box("Canopy_Fascia_Inset", (6.36, 0.28, 0.02), (0, 3.36, 0.948), mats["dark_glass"], col, bevel_width=0.006)
    # Perimeter emerald neon strips
    create_beveled_box("Canopy_Neon_Front", (6.46, 0.024, 0.024), (0, 3.155, 0.93), mats["neon_emerald"], col, bevel_width=0.004)
    create_beveled_box("Canopy_Neon_Left", (0.024, 0.024, 1.96), (-3.235, 3.155, -0.04), mats["neon_emerald"], col, bevel_width=0.004)
    create_beveled_box("Canopy_Neon_Right", (0.024, 0.024, 1.96), (3.235, 3.155, -0.04), mats["neon_emerald"], col, bevel_width=0.004)

    # 4 recessed ceiling downlights
    for idx, dx in enumerate((-2.05, -0.95, 0.95, 2.05)):
        create_cylinder(f"Canopy_Downlight_Bezel_{idx}", 0.115, 0.022, (dx, 3.155, 0.25), mats["anodized_mid"], col, segments=24)
        create_cylinder(f"Canopy_Downlight_LED_{idx}", 0.088, 0.014, (dx, 3.148, 0.25), mats["warm_led"], col, segments=24)

    # Sloped 4-panel monocrystalline PV array (tilt 0.25 rad around X)
    tilt = 0.25
    pivot_y, pivot_z = 3.57, -0.10
    # Backing frame
    create_beveled_box("Solar_SubFrame", (6.28, 0.05, 1.78), (0, pivot_y - 0.03 * math.cos(tilt), pivot_z - 0.03 * math.sin(tilt)), mats["anodized_dark"], col, bevel_width=0.012, rot_euler_three=(tilt, 0, 0))
    for idx, px in enumerate((-2.28, -0.76, 0.76, 2.28)):
        create_beveled_box(f"Solar_Panel_Frame_{idx}", (1.46, 0.048, 1.66), (px, pivot_y + 0.015, pivot_z), mats["anodized_mid"], col, bevel_width=0.01, rot_euler_three=(tilt, 0, 0))
        create_beveled_box(f"Solar_Panel_Cell_{idx}", (1.38, 0.012, 1.58), (px, pivot_y + 0.038 * math.cos(tilt), pivot_z + 0.038 * math.sin(tilt)), mats["solar_pv"], col, bevel_width=0.003, rot_euler_three=(tilt, 0, 0))


def build_kiosk(mats, col):
    kz = -0.05
    # Rear structural core
    create_beveled_box("Kiosk_RearCore", (0.98, 2.86, 0.16), (0, 1.72, kz - 0.22), mats["anodized_dark"], col, bevel_width=0.022)
    # Left & Right chamfered cladding shells + neon edge strips + cooling louvers
    for side, sx, sign in [("Left", -0.48, -1), ("Right", 0.48, 1)]:
        create_beveled_box(f"Kiosk_Shell_{side}", (0.10, 2.86, 0.52), (sx, 1.72, kz), mats["anodized_dark"], col, bevel_width=0.02)
        create_beveled_box(f"Kiosk_Neon_{side}", (0.022, 2.74, 0.026), (sx + sign * 0.055, 1.72, kz + 0.18), mats["neon_emerald"], col, bevel_width=0.004)
        # Cooling louver fins
        for lidx in range(5):
            create_beveled_box(f"Kiosk_Louver_{side}_{lidx}", (0.02, 0.025, 0.22), (sx + sign * 0.052, 0.72 + lidx * 0.06, kz - 0.05), mats["anodized_mid"], col, bevel_width=0.003)

    # Base underglow skirt
    create_beveled_box("Kiosk_BaseSkirt", (1.08, 0.032, 0.58), (0, 0.31, kz + 0.04), mats["neon_emerald"], col, bevel_width=0.006)
    # Front anodized door
    create_beveled_box("Kiosk_FrontDoor", (0.96, 2.84, 0.08), (0, 1.72, kz + 0.25), mats["anodized_mid"], col, bevel_width=0.022)
    # Glowing LED bezel around OLED
    create_beveled_box("Kiosk_Screen_BezelLED", (0.84, 1.56, 0.022), (0, 2.02, kz + 0.292), mats["neon_emerald"], col, bevel_width=0.006)
    # Dark glass recess
    create_beveled_box("Kiosk_Screen_Glass", (0.78, 1.50, 0.022), (0, 2.02, kz + 0.30), mats["dark_glass"], col, bevel_width=0.005)
    # OLED active surface (for Blender renders; web app overlays live CanvasTexture)
    create_beveled_box("Kiosk_OLED_Surface", (0.73, 1.44, 0.008), (0, 2.02, kz + 0.312), mats["oled_screen"], col, bevel_width=0.002)

    # Lower Hardware Outlet Panel (220V Schuko + Dual USB-C/A)
    pz = kz + 0.295
    create_beveled_box("Kiosk_Outlet_Plate", (0.80, 0.56, 0.028), (0, 0.78, pz), mats["anodized_mid"], col, bevel_width=0.012)
    # 220V Schuko socket
    create_beveled_box("Kiosk_Schuko_Housing", (0.28, 0.28, 0.022), (-0.20, 0.80, pz + 0.018), mats["anodized_dark"], col, bevel_width=0.008)
    create_cylinder("Kiosk_Schuko_Cup", 0.092, 0.022, (-0.20, 0.80, pz + 0.028), mats["dark_glass"], col, segments=24, rot_three=(math.pi / 2, 0, 0))
    create_cylinder("Kiosk_Schuko_PinL", 0.012, 0.016, (-0.236, 0.80, pz + 0.036), mats["stainless"], col, segments=12, rot_three=(math.pi / 2, 0, 0))
    create_cylinder("Kiosk_Schuko_PinR", 0.012, 0.016, (-0.164, 0.80, pz + 0.036), mats["stainless"], col, segments=12, rot_three=(math.pi / 2, 0, 0))
    create_cylinder("Kiosk_Schuko_Ground", 0.008, 0.028, (-0.20, 0.846, pz + 0.042), mats["brass"], col, segments=10, rot_three=(math.pi / 2, 0, 0))
    create_cylinder("Kiosk_Schuko_LED", 0.012, 0.012, (-0.10, 0.90, pz + 0.030), mats["neon_emerald"], col, segments=12, rot_three=(math.pi / 2, 0, 0))

    # Dual USB fast-charge module
    create_beveled_box("Kiosk_USB_Housing", (0.28, 0.28, 0.022), (0.20, 0.80, pz + 0.018), mats["stainless"], col, bevel_width=0.008)
    for uy in (0.86, 0.755):
        create_beveled_box(f"Kiosk_USB_Slot_{uy:.2f}", (0.12, 0.045, 0.016), (0.20, uy, pz + 0.030), mats["dark_glass"], col, bevel_width=0.003)
        create_beveled_box(f"Kiosk_USB_Tongue_{uy:.2f}", (0.09, 0.014, 0.010), (0.20, uy, pz + 0.036), mats["neon_cyan"], col, bevel_width=0.002)
    create_cylinder("Kiosk_USB_LED", 0.012, 0.012, (0.30, 0.90, pz + 0.030), mats["neon_emerald"], col, segments=12, rot_three=(math.pi / 2, 0, 0))


def build_locker(mats, col):
    lx, ly, lz = 2.68, 0.31, -0.05
    # Main beveled anodized housing
    create_beveled_box("Locker_Housing", (0.96, 1.76, 0.34), (lx, ly + 0.88, lz - 0.10), mats["anodized_dark"], col, bevel_width=0.026)
    # Emerald edge strips
    create_beveled_box("Locker_LED_L", (0.016, 1.66, 0.018), (lx - 0.465, ly + 0.88, lz + 0.072), mats["neon_emerald"], col, bevel_width=0.003)
    create_beveled_box("Locker_LED_R", (0.016, 1.66, 0.018), (lx + 0.465, ly + 0.88, lz + 0.072), mats["neon_emerald"], col, bevel_width=0.003)
    # Dark interior recess
    create_beveled_box("Locker_Interior", (0.80, 1.08, 0.16), (lx, ly + 0.84, lz + 0.01), mats["dark_glass"], col, bevel_width=0.008)
    # Interior LED bar
    create_beveled_box("Locker_Interior_LED", (0.72, 0.018, 0.025), (lx, ly + 1.35, lz + 0.05), mats["neon_cyan"], col, bevel_width=0.003)
    # Center shelf divider
    create_beveled_box("Locker_Shelf", (0.80, 0.032, 0.20), (lx, ly + 0.84, lz + 0.04), mats["anodized_mid"], col, bevel_width=0.006)
    # Top header frame
    create_beveled_box("Locker_Header", (0.84, 0.30, 0.04), (lx, ly + 1.56, lz + 0.08), mats["anodized_dark"], col, bevel_width=0.012)
    # Hinge pins
    for hy in (-0.36, 0.36):
        create_cylinder(f"Locker_Hinge_{hy:.2f}", 0.014, 0.07, (lx - 0.415, ly + 0.84 + hy, lz + 0.155), mats["stainless"], col, segments=12)

    # 6 Portable Power Bank Units inside slots (for Blender render)
    slot_coords = [
        (-0.24, 1.07), (0.0, 1.07), (0.24, 1.07),
        (-0.24, 0.62), (0.0, 0.62), (0.24, 0.62),
    ]
    for idx, (sx, sy) in enumerate(slot_coords):
        create_beveled_box(f"PowerBank_Unit_{idx}", (0.135, 0.33, 0.14), (lx + sx, ly + sy, lz + 0.03), mats["anodized_mid"], col, bevel_width=0.014)
        create_beveled_box(f"PowerBank_Cap_{idx}", (0.125, 0.016, 0.12), (lx + sx, ly + sy + 0.168, lz + 0.03), mats["stainless"], col, bevel_width=0.003)
        for pip in range(4):
            create_beveled_box(f"PowerBank_LED_{idx}_{pip}", (0.018, 0.034, 0.008), (lx + sx + 0.042, ly + sy - 0.09 + pip * 0.06, lz + 0.102), mats["neon_emerald"], col, bevel_width=0.001)

    # Tempered glass door
    create_beveled_box("Locker_Glass_Door", (0.82, 1.10, 0.014), (lx, ly + 0.84, lz + 0.155), mats["clear_glass"], col, bevel_width=0.003)
    create_beveled_box("Locker_Door_RailTop", (0.84, 0.036, 0.022), (lx, ly + 1.39, lz + 0.161), mats["anodized_dark"], col, bevel_width=0.006)
    create_beveled_box("Locker_Door_RailBot", (0.84, 0.036, 0.022), (lx, ly + 0.29, lz + 0.161), mats["anodized_dark"], col, bevel_width=0.006)
    create_beveled_box("Locker_Door_Handle", (0.035, 0.12, 0.03), (lx + 0.37, ly + 0.84, lz + 0.177), mats["anodized_mid"], col, bevel_width=0.006)


def build_totem(mats, col):
    tx, ty, tz = -2.92, 0.31, 0.36
    create_beveled_box("Totem_Concrete", (0.72, 1.44, 0.24), (tx, ty + 0.72, tz), mats["concrete"], col, bevel_width=0.028)
    create_beveled_box("Totem_PlanterTray", (0.64, 0.045, 0.20), (tx, ty + 1.45, tz), mats["anodized_dark"], col, bevel_width=0.01)
    create_beveled_box("Totem_Bezel", (0.64, 1.34, 0.025), (tx, ty + 0.72, tz + 0.115), mats["anodized_dark"], col, bevel_width=0.012)
    create_beveled_box("Totem_NeonHalo", (0.66, 1.36, 0.008), (tx, ty + 0.72, tz + 0.125), mats["neon_emerald"], col, bevel_width=0.002)
    create_beveled_box("Totem_Faceplate", (0.61, 1.29, 0.006), (tx, ty + 0.72, tz + 0.132), mats["dark_glass"], col, bevel_width=0.002)


def build_bays(mats, col):
    # Bike Bay (-1.44, 0.30, 0.14) & Scooter Bay (1.36, 0.30, 0.14)
    for name, bx, bz in [("BikeBay", -1.44, 0.14), ("ScooterBay", 1.36, 0.14)]:
        # Overhead sign arm + frame
        create_beveled_box(f"{name}_SignArm", (0.06, 0.90, 0.05), (bx, 2.77, bz - 0.49), mats["anodized_dark"], col, bevel_width=0.008)
        create_beveled_box(f"{name}_SignFrame", (0.92, 0.34, 0.055), (bx, 2.32, bz - 0.35), mats["anodized_dark"], col, bevel_width=0.014)
        create_beveled_box(f"{name}_SignGlow", (0.88, 0.30, 0.01), (bx, 2.32, bz - 0.32), mats["neon_emerald"], col, bevel_width=0.002)
        # Floor dock rail + charging bollard
        create_beveled_box(f"{name}_DockBase", (0.56, 0.05, 1.15), (bx, 0.325, bz + 0.12), mats["anodized_dark"], col, bevel_width=0.01)
        create_beveled_box(f"{name}_DockLED", (0.52, 0.015, 0.02), (bx, 0.355, bz + 0.68), mats["neon_emerald"], col, bevel_width=0.003)
        create_beveled_box(f"{name}_Stanchion", (0.16, 0.68, 0.16), (bx, 0.64, bz - 0.36), mats["anodized_mid"], col, bevel_width=0.016)
        create_beveled_box(f"{name}_JawL", (0.06, 0.18, 0.24), (bx - 0.10, 0.44, bz - 0.18), mats["stainless"], col, bevel_width=0.008)
        create_beveled_box(f"{name}_JawR", (0.06, 0.18, 0.24), (bx + 0.10, 0.44, bz - 0.18), mats["stainless"], col, bevel_width=0.008)


def import_vehicles(col):
    """Import existing ebike.glb and escooter.glb into Blender for showcase renders."""
    for vname, fname, pos_three, target_scale in [
        ("EBike", "ebike.glb", (-1.44, 0.34, 0.18), 1.0),
        ("EScooter", "escooter.glb", (1.36, 0.34, 0.26), 1.0),
    ]:
        fpath = os.path.join(MODELS_DIR, fname)
        if not os.path.exists(fpath):
            continue
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=fpath)
        imported = [o for o in bpy.data.objects if o not in before]
        # Create parent empty at bay position
        empty = bpy.data.objects.new(f"{vname}_Root", None)
        empty.location = t2b(*pos_three)
        empty.scale = (target_scale, target_scale, target_scale)
        link_obj(empty, col)
        for o in imported:
            if o.parent is None:
                o.parent = empty
            link_obj(o, col)


def build_environment_and_lighting(mats, env_col, light_col):
    # Ground urban plaza plane
    bpy.ops.mesh.primitive_plane_add(size=45.0, location=t2b(0, -0.13, 0))
    ground = bpy.context.active_object
    ground.name = "Urban_Plaza_Ground"
    ground.data.materials.append(mats["asphalt"])
    link_obj(ground, env_col)

    # World sky / ambient
    world = bpy.data.worlds.new("EcoCharge_World")
    bpy.context.scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputWorld")
    bg = nt.nodes.new("ShaderNodeBackground")
    bg.inputs["Color"].default_value = (0.045, 0.065, 0.095, 1.0)
    bg.inputs["Strength"].default_value = 0.85
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])

    # Key Sun Light (golden architectural sunlight)
    sun_data = bpy.data.lights.new("Sun_Key", type="SUN")
    sun_data.energy = 3.2
    sun_data.color = (1.0, 0.94, 0.86)
    sun_data.angle = math.radians(2.5)
    sun_obj = bpy.data.objects.new("Sun_Key", sun_data)
    sun_obj.location = t2b(8, 12, 10)
    sun_obj.rotation_euler = Euler((math.radians(52), 0, math.radians(-35)), "XYZ")
    link_obj(sun_obj, light_col)

    # Cool Rim Area Light
    rim_data = bpy.data.lights.new("Rim_Cool", type="AREA")
    rim_data.energy = 420.0
    rim_data.size = 6.0
    rim_data.color = (0.65, 0.85, 1.0)
    rim_obj = bpy.data.objects.new("Rim_Cool", rim_data)
    rim_obj.location = t2b(-6, 5, -6)
    direction = Vector(t2b(0, 1.6, 0)) - rim_obj.location
    rim_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    link_obj(rim_obj, light_col)

    # Soft Front Fill Area Light
    fill_data = bpy.data.lights.new("Fill_Soft", type="AREA")
    fill_data.energy = 180.0
    fill_data.size = 5.0
    fill_data.color = (0.92, 0.96, 1.0)
    fill_obj = bpy.data.objects.new("Fill_Soft", fill_data)
    fill_obj.location = t2b(4, 3.2, 6.5)
    direction = Vector(t2b(0, 1.4, 0)) - fill_obj.location
    fill_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    link_obj(fill_obj, light_col)

    # Warm Canopy Under-Light
    under_data = bpy.data.lights.new("Canopy_Downlight_Point", type="POINT")
    under_data.energy = 120.0
    under_data.color = (1.0, 0.88, 0.65)
    under_data.shadow_soft_size = 0.6
    under_obj = bpy.data.objects.new("Canopy_Downlight_Point", under_data)
    under_obj.location = t2b(0, 2.8, 0.25)
    link_obj(under_obj, light_col)


def setup_camera(name, pos_three, target_three, lens=35.0, col=None):
    cam_data = bpy.data.cameras.new(name)
    cam_data.lens = lens
    cam_data.clip_start = 0.1
    cam_data.clip_end = 200.0
    cam_obj = bpy.data.objects.new(name, cam_data)
    cam_obj.location = t2b(*pos_three)
    direction = Vector(t2b(*target_three)) - cam_obj.location
    cam_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    if col:
        link_obj(cam_obj, col)
    return cam_obj


def configure_render_and_compositor():
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 14
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 4
    scene.cycles.diffuse_bounces = 2
    scene.cycles.glossy_bounces = 2
    scene.cycles.transmission_bounces = 2
    scene.cycles.transparent_max_bounces = 4
    scene.render.resolution_x = 960
    scene.render.resolution_y = 540
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"

    scene.view_settings.view_transform = "AgX" if "AgX" in [i.identifier for i in scene.view_settings.bl_rna.properties["view_transform"].enum_items] else "Filmic"
    scene.view_settings.look = "Medium High Contrast" if scene.view_settings.view_transform == "AgX" else "None"

    # Compositor Glare (Bloom) for emissive neon strips (Blender 4.x/5.x safe)
    nt = getattr(scene, "node_tree", None)
    if nt is not None:
        scene.use_nodes = True
        nt.nodes.clear()
        rl = nt.nodes.new("CompositorNodeRLayers")
        rl.location = (-300, 0)
        glare = nt.nodes.new("CompositorNodeGlare")
        glare.location = (0, 0)
        glare.glare_type = "BLOOM" if "BLOOM" in [i.identifier for i in glare.bl_rna.properties["glare_type"].enum_items] else "FOG_GLOW"
        glare.quality = "HIGH"
        glare.threshold = 1.1
        glare.size = 7
        comp = nt.nodes.new("CompositorNodeComposite")
        comp.location = (300, 0)
        nt.links.new(rl.outputs["Image"], glare.inputs["Image"])
        nt.links.new(glare.outputs["Image"], comp.inputs["Image"])


def export_collection_glb(col, filename):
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
    )
    print(f"Exported GLB: {out_path}")


def main():
    clear_scene()
    mats = build_materials()

    col_plinth = get_or_create_collection("EcoCharge_Plinth")
    col_canopy = get_or_create_collection("EcoCharge_Canopy")
    col_kiosk = get_or_create_collection("EcoCharge_Kiosk")
    col_locker = get_or_create_collection("EcoCharge_Locker")
    col_totem = get_or_create_collection("EcoCharge_Totem")
    col_bays = get_or_create_collection("EcoCharge_Bays")
    col_vehicles = get_or_create_collection("EcoCharge_Vehicles")
    col_env = get_or_create_collection("Environment")
    col_studio = get_or_create_collection("Studio_Lights_Cameras")

    build_plinth(mats, col_plinth)
    build_canopy(mats, col_canopy)
    build_kiosk(mats, col_kiosk)
    build_locker(mats, col_locker)
    build_totem(mats, col_totem)
    build_bays(mats, col_bays)
    import_vehicles(col_vehicles)
    build_environment_and_lighting(mats, col_env, col_studio)

    cam_hero = setup_camera("Cam_Hero_3Quarter", (5.4, 2.5, 6.2), (0.0, 1.5, 0.0), lens=34.0, col=col_studio)
    cam_kiosk = setup_camera("Cam_Kiosk_Closeup", (0.85, 1.45, 2.05), (0.0, 1.35, 0.20), lens=42.0, col=col_studio)
    cam_locker = setup_camera("Cam_Locker_Side", (3.85, 1.55, 2.25), (2.40, 1.15, 0.0), lens=40.0, col=col_studio)

    configure_render_and_compositor()
    bpy.context.scene.camera = cam_hero

    # Save .blend file
    blend_path = os.path.join(BLENDER_DIR, "ecocharge_station.blend")
    bpy.ops.wm.save_as_mainfile(filepath=blend_path)
    print(f"Saved Blender scene: {blend_path}")

    # Export modular GLBs for the web app
    export_collection_glb(col_plinth, "ecocharge_plinth.glb")
    export_collection_glb(col_canopy, "ecocharge_canopy.glb")
    export_collection_glb(col_kiosk, "ecocharge_kiosk.glb")
    export_collection_glb(col_locker, "ecocharge_locker.glb")
    export_collection_glb(col_totem, "ecocharge_totem.glb")
    export_collection_glb(col_bays, "ecocharge_bays.glb")

    # Render Hero 3/4 Still
    bpy.context.scene.camera = cam_hero
    bpy.context.scene.render.filepath = os.path.join(RENDERS_DIR, "hero_3quarter.png")
    bpy.ops.render.render(write_still=True)

    # Render Kiosk Close-up Still
    bpy.context.scene.camera = cam_kiosk
    bpy.context.scene.render.filepath = os.path.join(RENDERS_DIR, "kiosk_closeup.png")
    bpy.ops.render.render(write_still=True)

    # Render Twilight Night Glow Still (dim sun, boost world twilight)
    sun_obj = bpy.data.objects.get("Sun_Key")
    if sun_obj and sun_obj.data:
        sun_obj.data.energy = 0.25
    bg_node = bpy.context.scene.world.node_tree.nodes.get("Background")
    if bg_node:
        bg_node.inputs["Color"].default_value = (0.012, 0.02, 0.038, 1.0)
        bg_node.inputs["Strength"].default_value = 0.35
    bpy.context.scene.camera = cam_locker
    bpy.context.scene.render.filepath = os.path.join(RENDERS_DIR, "night_glow.png")
    bpy.ops.render.render(write_still=True)

    print("ALL_BLENDER_TASKS_COMPLETE")


if __name__ == "__main__":
    main()
