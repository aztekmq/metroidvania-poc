"""Build the provisional Echoes of Vanta Pilgrim rig and export a GLB.

This is an editable local source for the Depth Lab until an artist replaces it
with a production sculpt. It creates real meshes, a weighted armature, sockets,
and named animation actions for Three.js AnimationMixer.
"""
import bpy
import math
import os
from mathutils import Vector

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, "assets", "models", "pilgrim.glb")

CYAN = (0.05, 0.92, 0.78, 1)
GOLD = (0.82, 0.45, 0.08, 1)
STEEL = (0.12, 0.20, 0.24, 1)
IRON = (0.025, 0.045, 0.065, 1)
IVORY = (0.72, 0.84, 0.79, 1)
OX = (0.22, 0.035, 0.10, 1)


def mat(name, color, metallic=0.0, roughness=0.6, emission=None):
    m = bpy.data.materials.new(name)
    m.diffuse_color = color
    m.use_nodes = True
    p = m.node_tree.nodes.get("Principled BSDF")
    p.inputs["Base Color"].default_value = color
    p.inputs["Metallic"].default_value = metallic
    p.inputs["Roughness"].default_value = roughness
    if emission:
        p.inputs["Emission Color"].default_value = emission
        p.inputs["Emission Strength"].default_value = 3.0
    return m


STEEL_MAT = mat("Pilgrim_Worn_Iron", STEEL, .72, .34)
IRON_MAT = mat("Pilgrim_Matte_Cloth", IRON, .05, .9)
BRASS_MAT = mat("Pilgrim_Rubbed_Brass", GOLD, .82, .3)
MANTLE_MAT = mat("Pilgrim_Torn_Ivory", IVORY, .05, .82)
BROCADE_MAT = mat("Pilgrim_Oxblood_Brocade", OX, .08, .7)
VISOR_MAT = mat("Pilgrim_Cyan_Visor", CYAN, .18, .2, CYAN)


def plate(name, outline, depth, location, material):
    """Create a beveled, UV-bearing extruded silhouette plate."""
    verts = [(x, y, -depth / 2) for x, y in outline] + [(x, y, depth / 2) for x, y in outline]
    n = len(outline)
    faces = [tuple(range(n)), tuple(range(n, 2 * n))[::-1]]
    for i in range(n):
        j = (i + 1) % n
        faces.append((i, j, n + j, n + i))
    mesh = bpy.data.meshes.new(f"{name}_Mesh")
    mesh.from_pydata(verts, [], faces)
    mesh.materials.append(material)
    mesh.uv_layers.new(name="UVMap")
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.location = location
    bevel = obj.modifiers.new("Rolled_Edges", "BEVEL")
    bevel.width = min(depth * .18, .08)
    bevel.segments = 3
    return obj


def cylinder(name, radius, depth, location, material, vertices=12):
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices, radius=radius, depth=depth, location=location)
    obj = bpy.context.object
    obj.name = name
    obj.data.materials.append(material)
    bevel = obj.modifiers.new("Soft_Wear", "BEVEL")
    bevel.width = .035
    bevel.segments = 2
    return obj


def skin(obj, armature, bone):
    group = obj.vertex_groups.new(name=bone)
    group.add(list(range(len(obj.data.vertices))), 1.0, "REPLACE")
    modifier = obj.modifiers.new("Pilgrim_Weighted_Armature", "ARMATURE")
    modifier.object = armature


def bone(armature, name, head, tail, parent=None):
    b = armature.data.edit_bones.new(name)
    b.head = head
    b.tail = tail
    if parent:
        b.parent = armature.data.edit_bones.get(parent)
    return b


def make_armature():
    data = bpy.data.armatures.new("Pilgrim_Armature")
    arm = bpy.data.objects.new("Pilgrim_Rig", data)
    bpy.context.collection.objects.link(arm)
    bpy.context.view_layer.objects.active = arm
    arm.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    bone(arm, "root", (0, 0, 0), (0, .25, 0))
    bone(arm, "pelvis", (0, .25, 0), (0, 1.0, 0), "root")
    bone(arm, "spine", (0, 1.0, 0), (0, 2.15, 0), "pelvis")
    bone(arm, "chest", (0, 1.65, 0), (0, 2.5, 0), "spine")
    bone(arm, "neck", (0, 2.5, 0), (0, 2.72, 0), "chest")
    bone(arm, "head", (0, 2.72, 0), (0, 3.45, 0), "neck")
    bone(arm, "upper_arm.L", (-.42, 2.08, 0), (-.92, 1.62, 0), "chest")
    bone(arm, "forearm.L", (-.92, 1.62, 0), (-1.12, .96, 0), "upper_arm.L")
    bone(arm, "hand.L", (-1.12, .96, 0), (-1.14, .78, 0), "forearm.L")
    bone(arm, "upper_arm.R", (.42, 2.08, 0), (.92, 1.62, 0), "chest")
    bone(arm, "forearm.R", (.92, 1.62, 0), (1.12, .96, 0), "upper_arm.R")
    bone(arm, "hand.R", (1.12, .96, 0), (1.14, .78, 0), "forearm.R")
    bone(arm, "thigh.L", (-.28, .4, 0), (-.34, -.22, 0), "pelvis")
    bone(arm, "shin.L", (-.34, -.22, 0), (-.34, -.85, 0), "thigh.L")
    bone(arm, "foot.L", (-.34, -.85, 0), (-.34, -1.05, -.18), "shin.L")
    bone(arm, "thigh.R", (.28, .4, 0), (.34, -.22, 0), "pelvis")
    bone(arm, "shin.R", (.34, -.22, 0), (.34, -.85, 0), "thigh.R")
    bone(arm, "foot.R", (.34, -.85, 0), (.34, -1.05, -.18), "shin.R")
    bone(arm, "mantle.L", (-.2, 1.8, .2), (-.9, .45, .28), "chest")
    bone(arm, "mantle.R", (.2, 1.8, .2), (.9, .45, .28), "chest")
    bone(arm, "sword_grip", (1.14, .78, -.18), (1.28, .62, -.18), "hand.R")
    bone(arm, "blade_base", (1.28, .62, -.18), (1.33, .88, -.18), "sword_grip")
    bone(arm, "blade_tip", (1.33, .88, -.18), (1.38, 2.45, -.18), "blade_base")
    bpy.ops.object.mode_set(mode="OBJECT")
    return arm


def socket(armature, name, bone_name, location):
    obj = bpy.data.objects.new(name, None)
    obj.empty_display_type = "SPHERE"
    obj.empty_display_size = .08
    bpy.context.collection.objects.link(obj)
    obj.parent = armature
    obj.parent_type = "BONE"
    obj.parent_bone = bone_name
    obj.location = location
    return obj


def action(armature, name, keys):
    act = bpy.data.actions.new(name)
    armature.animation_data_create()
    armature.animation_data.action = act
    for frame, pose in keys:
        for bone_name, rotation in pose.items():
            pb = armature.pose.bones.get(bone_name)
            if not pb:
                continue
            pb.rotation_mode = "XYZ"
            pb.rotation_euler = rotation
            pb.keyframe_insert(data_path="rotation_euler", frame=frame)
    act.use_fake_user = True
    return act


def build():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    arm = make_armature()
    meshes = []
    meshes.append((plate("Chest_Plate", [(-.62, -.62), (-.48, .62), (0, .82), (.48, .62), (.62, -.62), (.34, -.83), (-.34, -.83)], .5, (0, 1.58, 0), STEEL_MAT), "chest"))
    meshes.append((plate("Helm_Crest", [(-.5, -.36), (-.38, .7), (0, 1.55), (.38, .7), (.5, -.36), (.28, -.68), (-.28, -.68)], .48, (0, 2.78, 0), STEEL_MAT), "head"))
    meshes.append((plate("Visor", [(-.36, -.06), (-.22, .12), (.36, .06), (.22, -.12)], .06, (0, 2.72, -.28), VISOR_MAT), "head"))
    meshes.append((plate("Sunburst_Brass", [(-.14, -.28), (0, .34), (.14, -.28), (0, -.45)], .06, (0, 2.48, -.3), BRASS_MAT), "head"))
    meshes.append((plate("Mantle_Cloth", [(-.86, .65), (-.6, -.85), (-.18, -.64), (0, -.98), (.18, -.64), (.6, -.85), (.86, .65)], .1, (0, 1.1, .34), MANTLE_MAT), "chest"))
    meshes.append((plate("Brocade_Underlayer", [(-.64, .45), (-.46, -.7), (0, -.84), (.46, -.7), (.64, .45)], .12, (0, 1.12, .28), BROCADE_MAT), "spine"))
    for side, s in (("L", -1), ("R", 1)):
        meshes.append((cylinder(f"UpperArm_{side}", .16, .7, (s * .7, 1.78, 0), STEEL_MAT), f"upper_arm.{side}"))
        meshes.append((cylinder(f"Forearm_{side}", .14, .64, (s * .98, 1.2, -.01), STEEL_MAT), f"forearm.{side}"))
        meshes.append((plate(f"Greave_{side}", [(-.17, -.5), (-.13, .5), (.13, .5), (.17, -.5)], .34, (s * .3, .0, 0), IRON_MAT), f"shin.{side}"))
        meshes.append((plate(f"Boot_{side}", [(-.2, -.2), (-.18, .16), (.18, .16), (.28, -.2)], .44, (s * .3, -.78, -.08), STEEL_MAT), f"foot.{side}"))
    blade = plate("Pale_Blade", [(-.08, 0), (-.14, 1.7), (0, 2.15), (.14, 1.7), (.08, 0)], .08, (1.28, .62, -.18), MANTLE_MAT)
    meshes.append((blade, "blade_base"))
    pommel = cylinder("Heavy_Clasp", .18, .14, (1.12, .78, -.18), BRASS_MAT, 10)
    pommel.rotation_euler[1] = math.pi / 2
    meshes.append((pommel, "hand.R"))
    for obj, bone_name in meshes:
        skin(obj, arm, bone_name)
    for name, bone_name, loc in (("socket_grip", "sword_grip", (1.28, .62, -.18)), ("socket_blade_base", "blade_base", (1.33, .88, -.18)), ("socket_blade_tip", "blade_tip", (1.38, 2.45, -.18)), ("socket_left_foot", "foot.L", (-.3, -1.05, 0)), ("socket_right_foot", "foot.R", (.3, -1.05, 0))):
        socket(arm, name, bone_name, loc)
    action(arm, "Pilgrim_Idle", [(1, {}), (30, {"chest": (0, 0, .025), "mantle.L": (0, .04, -.04), "mantle.R": (0, -.04, .04)}), (60, {})])
    action(arm, "Pilgrim_Run", [(1, {"thigh.L": (.65, 0, 0), "thigh.R": (-.65, 0, 0), "upper_arm.L": (-.4, 0, 0), "upper_arm.R": (.4, 0, 0)}), (8, {"thigh.L": (-.65, 0, 0), "thigh.R": (.65, 0, 0), "upper_arm.L": (.4, 0, 0), "upper_arm.R": (-.4, 0, 0)}), (16, {"thigh.L": (.65, 0, 0), "thigh.R": (-.65, 0, 0), "upper_arm.L": (-.4, 0, 0), "upper_arm.R": (.4, 0, 0)})])
    action(arm, "Pilgrim_Slash", [(1, {"chest": (0, .0, -.24), "upper_arm.R": (.0, -.5, -.55), "forearm.R": (.0, -.7, -.8), "blade_base": (.0, 0, -1.0)}), (6, {"chest": (0, .0, .2), "upper_arm.R": (.0, .2, .9), "forearm.R": (.0, .2, 1.1), "blade_base": (.0, .0, 1.4)}), (13, {"chest": (0, .0, -.12), "upper_arm.R": (.0, -.1, -.3), "forearm.R": (.0, -.2, -.5), "blade_base": (.0, 0, -.2)}), (25, {})])
    action(arm, "Pilgrim_Jump", [(1, {"thigh.L": (-.25, 0, 0), "thigh.R": (-.25, 0, 0), "chest": (-.12, 0, 0)}), (12, {"thigh.L": (-.55, 0, 0), "thigh.R": (-.55, 0, 0), "chest": (-.18, 0, 0)}), (24, {})])
    bpy.context.scene.frame_start = 1
    bpy.context.scene.frame_end = 60
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT, "assets", "models", "pilgrim_source.blend"))
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLB", export_animations=True, export_skins=True, export_apply=False)
    print(f"PILGRIM_GLB {OUT}")


if __name__ == "__main__":
    build()
