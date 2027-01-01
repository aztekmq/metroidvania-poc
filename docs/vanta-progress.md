# Echoes of Vanta progress

## Prompts 01–02 — Pilgrim rig and motion

### Implemented

- Installed the official Blender 5.3.0 Linux x64 standalone distribution locally at `/mnt/sdb_new/dev/blender`.
- Added the repeatable Blender generator at [`assets/models/pilgrim_blender.py`](../assets/models/pilgrim_blender.py), editable source scene at [`assets/models/pilgrim_source.blend`](../assets/models/pilgrim_source.blend), and runtime GLB at [`assets/models/pilgrim.glb`](../assets/models/pilgrim.glb).
- Built an armature with 23 bones, articulated bone-owned mesh sections, weapon/foot sockets, and 13 named actions covering idle, run, slash, jump phases, dash, turn, hurt and recovery.
- Integrated the GLB through one `GLTFLoader` and one `THREE.AnimationMixer` in [`three-room.js`](../three-room.js). The existing articulated hero remains an explicit fallback when the asset fails to load.
- Added the current asset contract and measured asset facts to [`assets/models/README.md`](../assets/models/README.md).
- Updated the Depth Lab HUD in [`index.html`](../index.html) to identify the Prompt 01–02 rig and motion pass.

### Tested

- Official archive checksum: `sha256sum -c` reported `blender-5.3.0-linux-x64.tar.xz: OK` using the official `blender-5.3.0.sha256` manifest.
- Blender headless launch: Blender 5.3.0 reported successfully.
- Headless `bpy` scripting and GLB export: `BPY_OK 5.3.0`; the exported file was identified as a glTF binary model, version 2.
- GLB re-import: 19 mesh objects, 480 estimated triangle primitives, 8 materials, 23 armature bones, and 13 authored actions were found.
- JavaScript syntax checks passed for [`three-room.js`](../three-room.js) and [`game.js`](../game.js); workspace problem scan reported no errors for the touched runtime files and [`index.html`](../index.html).
- Browser verification passed at the local game page with the GLB/rigger asset status and no page errors or failed requests. A live capture was saved as [`pilgrim-glb-live.png`](../pilgrim-glb-live.png).

### Prompt 02A correction pass

- Rebuilt the exported actions with keyed tracks on every armature bone so idle is no longer a constant-track clip. Added takeoff, ascent, apex, fall, landing, dash, turn, hurt and recovery clips.
- Added a dedicated visual orientation root so left/right facing preserves uniform model scale and remains separate from the physical movement controller.
- Corrected exported socket placement to world-authored positions, preserved foot/blade markers, and replaced the detached provisional blade display with a hand-level visual attachment on the orientation root.
- Delayed Depth Lab strike resolution until the 85–200 ms sword-contact window; keypress now starts anticipation and does not deal immediate damage.
- Added independent mantle swing weighting/secondary motion in the runtime pass.
- Captured and visually inspected the browser acceptance set: [`prompt02a-standing-left.png`](../prompt02a-standing-left.png), [`prompt02a-standing-right.png`](../prompt02a-standing-right.png), [`prompt02a-running-left.png`](../prompt02a-running-left.png), [`prompt02a-running-right.png`](../prompt02a-running-right.png), [`prompt02a-jump-apex.png`](../prompt02a-jump-apex.png), [`prompt02a-landing.png`](../prompt02a-landing.png), [`prompt02a-dash.png`](../prompt02a-dash.png), [`prompt02a-sword-anticipation.png`](../prompt02a-sword-anticipation.png), [`prompt02a-sword-contact.png`](../prompt02a-sword-contact.png), and [`prompt02a-sword-recovery.png`](../prompt02a-sword-recovery.png).
- Ran simulated frame pacing at 30 FPS (34 ms steps), 60 FPS (17 ms steps), and 120 FPS (9 ms steps), saving [`prompt02a-fps-30.png`](../prompt02a-fps-30.png), [`prompt02a-fps-60.png`](../prompt02a-fps-60.png), and [`prompt02a-fps-120.png`](../prompt02a-fps-120.png). The browser run reported no page errors or failed requests.
- Final current-build browser smoke capture: [`prompt02a-final-browser.png`](../prompt02a-final-browser.png), loading `PILGRIM ASSET: GLB / RIGGED / 13 CLIPS` with zero page errors and zero failed requests.

### Still unverified / next pass

- The character is a functional original technical-art pass, not a final production sculpt. A human art review should still judge silhouette, cloth behavior, material detail and gameplay-size readability.
- The current correction pass verifies the required clip set exists and is selected by runtime state, but a full frame-by-frame art review at 30/60/120 simulated FPS remains open.

## Prompt 03 — Blade contact pass

### Implemented

- Removed the duplicate sword path by hiding the exported `Pale_Blade` node and keeping one visible runtime blade on the visual orientation root.
- Added a camera-facing three-quarter model basis, computed boot-floor grounding, facing-safe visor visibility, and separate visual/physical roots.
- Added active Takeoff, Hurt, Recovery, timed Turn, and planted-foot correction states.
- Retimed the exported 1.042-second slash clip to the 420 ms gameplay attack.
- Added continuous swept blade-segment checks during the 85–200 ms contact window with one hit per target per swing; misses continue through the full window.
- Added blade trail, impact burst, recoil, directional facing checks, persistent three-segment Depth Lab vitality, shared contact/projectile invulnerability, and respawn cleanup.
- Split mantle geometry into independently bone-owned left/right panels and retained runtime secondary cloth motion.

### Browser evidence

- [`prompt03-left.png`](../prompt03-left.png)
- [`prompt03-right.png`](../prompt03-right.png)
- [`prompt03-contact.png`](../prompt03-contact.png)
- [`prompt03-right-hit.png`](../prompt03-right-hit.png)

The live browser reported `PILGRIM ASSET: GLB / RIGGED / 13 CLIPS` with no page errors or failed requests. A headless GLB inspection confirmed exactly one `Pale_Blade` mesh node. Prompt 03 was implemented in the 2.5D Depth Lab only; the original 2D campaign and WASM core were not modified.

### Focused correction verification

- Fixed-step telemetry ran at 120 Hz while render pacing was varied through 30, 60 and 120 FPS. Attack outcomes were identical in all three runs.
- Ten seconds of continuous movement ended with `controllerVisualDrift: 0` and `weaponHandSeparation: 0`.
- Twenty direction reversals ended with `controllerVisualDrift: 0` and `weaponHandSeparation: 0`.
- Dash-then-attack, attack-then-respawn, and stationary-enemy-at-2.2-unit scenarios were exercised in-browser with no page errors or failed requests.
- Final visual captures: [`prompt03-corrected-left.png`](../prompt03-corrected-left.png), [`prompt03-corrected-right.png`](../prompt03-corrected-right.png), and [`prompt03-focused-socketed.png`](../prompt03-focused-socketed.png).
- Directional isolated combat now hits at 0.5, 1.0, 1.5, 1.75 and 2.2 units in both right-facing and left-facing tests. Final captures: [`prompt03-final-left-attack.png`](../prompt03-final-left-attack.png) and [`prompt03-final-right-directional.png`](../prompt03-final-right-directional.png).

## Prompt 04 — Ash Choir encounters

### Implemented

- Replaced the generic Depth Lab enemy mesh with two room-specific silhouettes: the hunched Walker carries a wine-colored cowl, cracked mask, ember cage and hooked crook; the Sentinel is a suspended censer with split brass petals, a violet slit and hanging chains.
- Added readable fixed-step encounter states. The Walker uses a 450 ms crook wind-up, floor lunge/contact and 550 ms recovery. The Sentinel opens and locks its petals for 650 ms, releases one visible bolt, then closes through a 500 ms recovery.
- Scoped spawns by room and unique spawn ID: Choir Gallery contains only the Walker, Black Reservoir contains only the Sentinel, and Sunken Seal contains neither. Room rebuilds clear existing enemies and projectiles before spawning the new room set.
- Kept the encounter logic in [`three-room.js`](../three-room.js) so the original 2D campaign and WASM simulation remain unchanged. Added a browser-only room-entry hook for deterministic verification without changing player controls.

### Browser evidence

- Walker rest/wind-up/contact/recovery captures: [`prompt04-gallery-rest.png`](../prompt04-gallery-rest.png), [`prompt04-gallery-windup-verified.png`](../prompt04-gallery-windup-verified.png), [`prompt04-gallery-contact.png`](../prompt04-gallery-contact.png), and [`prompt04-gallery-recovery.png`](../prompt04-gallery-recovery.png).
- Sentinel rest/wind-up/bolt/recovery captures: [`prompt04-reservoir-rest.png`](../prompt04-reservoir-rest.png), [`prompt04-reservoir-windup.png`](../prompt04-reservoir-windup.png), [`prompt04-reservoir-bolt.png`](../prompt04-reservoir-bolt.png), and [`prompt04-reservoir-recovery.png`](../prompt04-reservoir-recovery.png).
- Final transition captures: [`prompt04-gallery-rest-final.png`](../prompt04-gallery-rest-final.png), [`prompt04-gallery-lunge-final.png`](../prompt04-gallery-lunge-final.png), and [`prompt04-reservoir-bolt-final.png`](../prompt04-reservoir-bolt-final.png).
- Live browser verification showed the Prompt 04 HUD, distinct Walker and Sentinel silhouettes, room transitions, visible Sentinel bolt, and cleanup/repopulation on room changes. The status telemetry advanced through `WIND-UP → LUNGE/BOLT → RECOVERY → REST` for both enemies. JavaScript syntax checks passed, workspace diagnostics found no errors, and no browser page errors or failed requests were observed during the verification run.

Prompt 05 was intentionally not started.
