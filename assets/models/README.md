# Pilgrim character asset

`pilgrim.glb` is the local, repeatable Pilgrim character deliverable for Prompts 01 and 02. It is loaded by the Depth Lab from `assets/models/pilgrim.glb` through `GLTFLoader`; `three-room.js` keeps the existing articulated rig as a visible fallback if the GLB cannot load. The current correction pass uses explicit bone-owned mesh sections to avoid the invalid inverse-bind/floor-collapse produced by the first provisional export.

## Replacement contract

- Root at the boot soles; Y is up; +X faces the right edge; the camera looks from +Z.
- Keep the visual root separate from the gameplay controller and collision dimensions.
- Preserve or recreate named sockets: `socket_grip`, `socket_blade_base`, `socket_blade_tip`, `socket_left_foot`, `socket_right_foot`.
- Preserve these action names: `Pilgrim_Idle`, `Pilgrim_Run`, `Pilgrim_Slash`, `Pilgrim_Jump`, `Pilgrim_Takeoff`, `Pilgrim_Ascent`, `Pilgrim_Apex`, `Pilgrim_Fall`, `Pilgrim_Landing`, `Pilgrim_Dash`, `Pilgrim_Turn`, `Pilgrim_Hurt`, and `Pilgrim_Recovery`.
- The current runtime maps the named body nodes into `hero.userData.parts` and drives the clips with one `THREE.AnimationMixer`.

## Editable source and generator

- Editable Blender scene: `pilgrim_source.blend`
- Repeatable generator/export script: `pilgrim_blender.py`
- Runtime asset: `pilgrim.glb` (Prompt 03 pass; 249,480 bytes; 19 mesh objects; 480 estimated triangle primitives; 8 materials; 23 armature bones; 13 named actions)

The model is an original provisional technical-art pass: worn iron plates, ivory mantle, oxblood cloth, brass details, cyan visor and a pale sword. It is intended to make the rig, sockets and animation integration testable. Production sculpting, authored texture maps, facial detail and a final art-direction review remain open work.

## Prompt 02 motion integration

`three-room.js` chooses the clip from the live controller state: slash, takeoff/ascent/apex/fall, landing, dash, turn, run, or idle. Movement remains owned by `simCore`/the existing controller; the mixer only supplies the visual pose. The runtime visual orientation root preserves uniform model scale and turns the Pilgrim without mutating the physical controller. The fallback rig uses the same state selection and keeps the lab playable during asset failures. Sword damage is delayed to the 85–200 ms contact window and is driven separately from the keypress edge.
