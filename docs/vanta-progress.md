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
- Browser verification passed at the local game page with the GLB/rigger asset status and no page errors or failed requests. The reusable browser evidence is organized under [`docs/evidence/character/`](./evidence/character/).

### Prompt 02A correction pass

- Rebuilt the exported actions with keyed tracks on every armature bone so idle is no longer a constant-track clip. Added takeoff, ascent, apex, fall, landing, dash, turn, hurt and recovery clips.
- Added a dedicated visual orientation root so left/right facing preserves uniform model scale and remains separate from the physical movement controller.
- Corrected exported socket placement to world-authored positions, preserved foot/blade markers, and replaced the detached provisional blade display with a hand-level visual attachment on the orientation root.
- Delayed Depth Lab strike resolution until the 85–200 ms sword-contact window; keypress now starts anticipation and does not deal immediate damage.
- Added independent mantle swing weighting/secondary motion in the runtime pass.
- Captured and visually inspected the browser acceptance set under [`docs/evidence/prompt-02a/`](./evidence/prompt-02a/).
- Ran simulated frame pacing at 30 FPS, 60 FPS, and 120 FPS, saving the corresponding evidence under [`docs/evidence/prompt-02a/`](./evidence/prompt-02a/). The browser run reported no page errors or failed requests.
- Final current-build browser smoke capture: [`prompt02a-final-browser.png`](./evidence/prompt-02a/prompt02a-final-browser.png), loading `PILGRIM ASSET: GLB / RIGGED / 13 CLIPS` with zero page errors and zero failed requests.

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

- [`prompt03-left.png`](./evidence/prompt-03/prompt03-left.png)
- [`prompt03-right.png`](./evidence/prompt-03/prompt03-right.png)
- [`prompt03-contact.png`](./evidence/prompt-03/prompt03-contact.png)
- [`prompt03-right-hit.png`](./evidence/prompt-03/prompt03-right-hit.png)

The live browser reported `PILGRIM ASSET: GLB / RIGGED / 13 CLIPS` with no page errors or failed requests. A headless GLB inspection confirmed exactly one `Pale_Blade` mesh node. Prompt 03 was implemented in the 2.5D Depth Lab only; the original 2D campaign and WASM core were not modified.

### Focused correction verification

- Fixed-step telemetry ran at 120 Hz while render pacing was varied through 30, 60 and 120 FPS. Attack outcomes were identical in all three runs.
- Ten seconds of continuous movement ended with `controllerVisualDrift: 0` and `weaponHandSeparation: 0`.
- Twenty direction reversals ended with `controllerVisualDrift: 0` and `weaponHandSeparation: 0`.
- Dash-then-attack, attack-then-respawn, and stationary-enemy-at-2.2-unit scenarios were exercised in-browser with no page errors or failed requests.
- Final visual captures: [`prompt03-corrected-left.png`](./evidence/prompt-03/prompt03-corrected-left.png), [`prompt03-corrected-right.png`](./evidence/prompt-03/prompt03-corrected-right.png), and [`prompt03-focused-socketed.png`](./evidence/prompt-03/prompt03-focused-socketed.png).
- Directional isolated combat now hits at 0.5, 1.0, 1.5, 1.75 and 2.2 units in both right-facing and left-facing tests. Final captures: [`prompt03-final-left-attack.png`](./evidence/prompt-03/prompt03-final-left-attack.png) and [`prompt03-final-right-directional.png`](./evidence/prompt-03/prompt03-final-right-directional.png).

## Prompt 04 — Ash Choir encounters

### Implemented

- Replaced the generic Depth Lab enemy mesh with two room-specific silhouettes: the hunched Walker carries a wine-colored cowl, cracked mask, ember cage and hooked crook; the Sentinel is a suspended censer with split brass petals, a violet slit and hanging chains.
- Added readable fixed-step encounter states. The Walker uses a 450 ms crook wind-up, floor lunge/contact and 550 ms recovery. The Sentinel opens and locks its petals for 650 ms, releases one visible bolt, then closes through a 500 ms recovery.
- Scoped spawns by room and unique spawn ID: Choir Gallery contains only the Walker, Black Reservoir contains only the Sentinel, and Sunken Seal contains neither. Room rebuilds clear existing enemies and projectiles before spawning the new room set.
- Kept the encounter logic in [`three-room.js`](../three-room.js) so the original 2D campaign and WASM simulation remain unchanged. Added a browser-only room-entry hook for deterministic verification without changing player controls.

### Browser evidence

- Walker rest/wind-up/contact/recovery captures: [`prompt04-gallery-rest.png`](./evidence/prompt-04/prompt04-gallery-rest.png), [`prompt04-gallery-windup-verified.png`](./evidence/prompt-04/prompt04-gallery-windup-verified.png), [`prompt04-gallery-contact.png`](./evidence/prompt-04/prompt04-gallery-contact.png), and [`prompt04-gallery-recovery.png`](./evidence/prompt-04/prompt04-gallery-recovery.png).
- Sentinel rest/wind-up/bolt/recovery captures: [`prompt04-reservoir-rest.png`](./evidence/prompt-04/prompt04-reservoir-rest.png), [`prompt04-reservoir-windup.png`](./evidence/prompt-04/prompt04-reservoir-windup.png), [`prompt04-reservoir-bolt.png`](./evidence/prompt-04/prompt04-reservoir-bolt.png), and [`prompt04-reservoir-recovery.png`](./evidence/prompt-04/prompt04-reservoir-recovery.png).
- Final transition captures: [`prompt04-gallery-rest-final.png`](./evidence/prompt-04/prompt04-gallery-rest-final.png), [`prompt04-gallery-lunge-final.png`](./evidence/prompt-04/prompt04-gallery-lunge-final.png), and [`prompt04-reservoir-bolt-final.png`](./evidence/prompt-04/prompt04-reservoir-bolt-final.png).
- Live browser verification showed the Prompt 04 HUD, distinct Walker and Sentinel silhouettes, room transitions, visible Sentinel bolt, and cleanup/repopulation on room changes. The status telemetry advanced through `WIND-UP → LUNGE/BOLT → RECOVERY → REST` for both enemies. JavaScript syntax checks passed, workspace diagnostics found no errors, and no browser page errors or failed requests were observed during the verification run.

Prompt 05 was intentionally not started.

### Prompt 04 correction pass

- Lowered the Sentinel bolt to a jumpable lane and tightened vertical collision bounds so a normal jump can clear it. Dash now has a separate 420 ms invulnerability grace window that protects against both Sentinel bolts and Walker contact.
- Changed Walker recovery feedback to `COUNTER NOW` and corrected the hit response to push the Pilgrim away from the Walker instead of toward it.
- Added a real Sunken Seal outcome: breaking the final seal opens an animated cyan/gold gate, walking into it produces `VANTA DEPTH COMPLETE // MEMORY RESTORED`, and the player is held at the completed passage rather than sliding offscreen.
- Browser verification passed: jump evasion retained `VITALITY 3/3`; a timed dash through the Sentinel bolt retained `VITALITY 3/3`; the final seal displayed `PASSAGE REVEALED // ENTER THE SUNKEN GATE` and entering the gate displayed `VANTA DEPTH COMPLETE // MEMORY RESTORED`.
- Completion capture: [`prompt04-sunken-complete.png`](./evidence/prompt-04/prompt04-sunken-complete.png). Prompt 05 remains intentionally deferred.

## Prompt 04 regression fixes and Prompt 05 — Light the Choir Gallery

### Regression fixes

- Added a distinct 650 ms `dashCooldown`; repeated `L` key events cannot renew the 420 ms dash invulnerability window. Browser telemetry showed the cooldown remaining active after five rapid presses while vitality stayed at `3/3`.
- Scoped the completed-room position clamp to `depthComplete && roomIndex === 2`, restoring backtracking from the completed Sunken Seal into Black Reservoir.
- Walker defeats now report `WALKER DEFEATED // ROOM CLEAR`; only seal destruction reports passage revelation.

### Prompt 05 implemented

- Rebuilt the Choir Gallery depth dressing in [`three-room.js`](../three-room.js) as reusable in-engine authored geometry: a large bronze bell with chipped lip, engraved bands, forked missing clapper and cold crack-light; paired timber/brass supports; a high future balcony; eastbound brass conduits; recessed ribs; a collapsed loft; a low-contrast rose window; shadow mass; and foreground tracery.
- The bell is intentionally unreachable in the current movement pass, while the existing low seal and Walker attack lane remain clear. The cold cyan crack-light and warm bronze edge keep the hero and active combat readable with the current bloom-free materials.
- Updated [`index.html`](../index.html) to identify the Prompt 05 composition and its visual anchors.

### Prompt 05 evidence and verification

- Before/after comparison: [`prompt04-gallery-rest.png`](./evidence/prompt-04/prompt04-gallery-rest.png) and [`prompt05-gallery-after.png`](./evidence/prompt-05/prompt05-gallery-after.png).
- Desktop captures: [`prompt05-gallery-1280.png`](./evidence/prompt-05/prompt05-gallery-1280.png) and [`prompt05-gallery-1920.png`](./evidence/prompt-05/prompt05-gallery-1920.png).
- Readability checks: [`prompt05-gallery-grayscale.png`](./evidence/prompt-05/prompt05-gallery-grayscale.png) and [`prompt05-gallery-thumbnail.png`](./evidence/prompt-05/prompt05-gallery-thumbnail.png).
- Browser verification held the Choir Gallery for five seconds with no page errors or failed requests. Regression tests covered rapid dash presses, jump/dash Sentinel evasion, final-room completion and post-completion backtracking.
- The art is an authored in-engine geometry pass rather than a final textured production environment; UV-painted masks and physically authored texture atlases remain future work.

## Prompt 05 correction and Prompt 06 — A journey that rewards returning

### Prompt 05 artistic correction

- Reoriented the bell's bronze bands and lip into horizontal engraved rings, enlarged the bell relative to the Pilgrim, strengthened bronze/timber/stone material separation, and moved the cold crack light onto the camera-facing shell surface.
- Removed Prompt 05 development copy from the normal room HUD. It now lives in an optional backquote-toggled debug panel; the player-facing HUD shows only the current room. The bell correction capture is [`prompt05-bell-corrected.png`](./evidence/prompt-05/prompt05-bell-corrected.png).

### Prompt 06 implemented

- Added persistent Depth Lab run state in [`three-room.js`](../three-room.js): visited rooms, broken seals, Echo Step, bell discovery/ringing, lift/shortcut state, memory reward and final completion. Death and room rebuilds preserve earned progress; [`__prompt06ResetRun`](../three-room.js) provides a deliberate fresh run reset for verification.
- Black Reservoir now contains an accessible forked clapper relic. Collecting it grants Echo Step. A fresh second Space press in the air performs one additional jump; landing resets the air-jump allowance.
- Choir Gallery now has a walkable high balcony at approximately `y = 1.78`. With Echo Step, landing there while grounded rings the bell, warms its crack, records the memory and opens the east grille/return shortcut state without taking control away from the player.
- Cleared seals now report `PASSAGE OPEN` on re-entry instead of asking the player to break them again. The existing low seal, attack lane and room transitions remain intact.
- Added a compact Depth Lab map on `M`, driven by the same room/progression state: current room, Echo Step/bell state and seal states. Unknown progress remains summarized rather than exposing future content.

### Prompt 06 verification

- Browser run collected Echo Step in Black Reservoir, backtracked to Choir Gallery, executed the second jump and landed on the high balcony; telemetry reported `echoStep: true`, `bellRung: true`, `visitedRooms: [true, true, false]` and zero controller/visual drift.
- The map opened in-browser and displayed `CHOIR GALLERY`, `ECHO STEP / BELL RUNG`, and the live seal state. The bell-rung capture is [`prompt06-bell-rung.png`](./evidence/prompt-06/prompt06-bell-rung.png); the map capture is [`prompt06-map-bell-rung.png`](./evidence/prompt-06/prompt06-map-bell-rung.png).
- Syntax checks passed for [`three-room.js`](../three-room.js) and [`game.js`](../game.js). Browser setup and a five-second Gallery hold reported no page errors or failed requests.
- Still provisional: the balcony collision is authored as a focused Depth Lab platform proof, and final production textures/UV masks remain future art work.

## Prompt 06 correction pass

- Final-room access is now gated by `labProgress.bellRung`. A Reservoir player with a broken local seal but a silent bell receives `EAST LIFT SEALED // RING THE BELL IN CHOIR GALLERY` and cannot enter the Sunken Seal.
- The bell unlocks a visible animated lift shaft in Choir Gallery; crossing its east route transfers directly to the Sunken Seal and reports `BELL LIFT // RISING TO THE SUNKEN SEAL`.
- Echo Step is no longer present on first Reservoir entry. Breaking the Reservoir seal exposes the forked clapper; only then can the relic be collected.
- The Depth Lab map now maps its marker to the active room, refreshes seal/relic/bell state immediately, and sits below the Close Lab control so it does not obscure it.
- Bell ringing now adds three expanding gold shockwaves, a warm room-light pulse, bell swing and a persistent illuminated crack. The bell was raised to keep its lower edge clear of the Pilgrim's helmet on the balcony.

### Correction verification

- Browser smoke test confirmed first Reservoir entry reports `echoStep: false`, the current map marker moves to node `2`, seal state refreshes from the same run state, and the map remains below Close Lab at 480×270 with zero page errors or failed requests. Captures: [`prompt06-gated-map.png`](./evidence/prompt-06/prompt06-gated-map.png) and [`prompt06-map-480.png`](./evidence/prompt-06/prompt06-map-480.png).
- Syntax checks passed for [`three-room.js`](../three-room.js) and [`game.js`](../game.js); workspace diagnostics remain clear. Prompt 07 was not started.

## Prompt 07 — Make the world remember

### Implemented

- Finished Black Reservoir as a distinct consequence of the bell catastrophe: a half-submerged bronze turbine, bent aqueduct, ivory waterline, calm dark water, safe stone edge, ripples, drain steps and reflection layer now frame the playable plane. Breaking its seal lowers the water and exposes the clapper route.
- Finished The Sunken Seal as a drowned tribunal: fractured circular roof arcs, indigo negative space, kneeling monumental figure, radial aged-gold ring, violet stone statues, restrained floor reflection, and visibly different lift/sluice entrances.
- Split the post-bell route into intentional choices. Walking east from Choir Gallery returns to Black Reservoir. Pressing `E` while grounded at the visible lift shaft transfers directly to The Sunken Seal. The Reservoir east route remains bell-gated.
- Paused the fixed-step simulation while the Depth Lab map is open. The map no longer allows movement, enemy attacks or progression underneath it.
- Raised the Choir Gallery bell again to keep its lower rim clear of the Pilgrim's helmet and retained the bell shockwave/warm-light response.

### Browser evidence

- Gallery, Reservoir and Sunken Seal camera captures: [`prompt07-gallery.png`](./evidence/prompt-07/prompt07-gallery.png), [`prompt07-reservoir-flooded.png`](./evidence/prompt-07/prompt07-reservoir-flooded.png), and [`prompt07-sunken-seal.png`](./evidence/prompt-07/prompt07-sunken-seal.png).
- Map pause verification held `controllerX` constant while ArrowRight was held for 900 ms with the map open. The run reported no page errors or failed requests.
- The environment remains an authored in-engine geometry pass with reusable materials and animated low-cost lighting; production texture atlases and final sculpted meshes remain future polish work.

## Unified 2.5D campaign migration

- Moved the player-facing `Begin descent` flow from the legacy Canvas campaign to the Three.js/WebGL runtime. The original Canvas game remains available only through the explicit `?legacy2d=1` fallback flag; the developer test entry is hidden unless `?depthLab=1` or `vanta.devDepthLab=1` is enabled.
- Replaced the three-room test loop with a 24-room campaign graph spanning The Floodline, Choir Gallery, Black Reservoir and The Sunken Seal. Rooms have distinct authored layout variants, vertical platform routes, gateway seals, hidden/branch routes, hazards, memory rewards and ability-gated progression.
- Integrated the existing Pilgrim GLB/animation system, deterministic 120 Hz WASM/JS simulation, combat, enemies, dash, Echo Step, bell/lift shortcut, world map, checkpoints and Warden arena into the same runtime.
- Added three persistent memory shards, a Warden victory route, a Dawn Lift victory room and a meaningful `VANTA REMEMBERS YOU` completion sequence. Save data is stored under `echoes-vanta-save-v1`; the title screen exposes Continue only when a save exists.
- Removed the player-facing Close Lab control and renamed the map to `VANTA MAP`. Developer exit remains available only from the explicit developer test flag.

### Unified campaign verification

- `Begin descent` was playtested in the browser and opened The Floodline directly with no page errors. The developer entry and exit controls remained hidden in the normal title/campaign UI.
- All 24 room descriptors were entered through the browser runtime test hook; each updated the active room label and room index without an exception. The Warden was damaged and defeated through the active sword-contact window, then the run advanced through Memory Crypt to Dawn Lift and displayed `VANTA DEPTH COMPLETE // MEMORY RESTORED`.
- Reloading after room traversal exposed Continue descent and restored the saved room index. The map displayed `VANTA MAP / M`, and the campaign preserved the 120 Hz simulation telemetry with zero measured controller/visual drift.

Prompt 08 is now superseded by the unified campaign migration.

## Campaign correction and authored-room overhaul

- Moved the Bell requirement from East Passage to Reservoir Sluice. East Passage is now reachable after its own seal is broken; Reservoir Sluice remains the Bell-gated threshold, preserving the intended Echo Step return loop without creating a deadlock.
- Added explicit authored blueprints for all 24 rooms. Each room now carries its own collision platforms, vertical elevations, moving or collapsing structures, hazards, destructible walls, optional relic rewards and environmental-story cue. The room graph remains interconnected through ordinary movement and the existing vertical passages.
- Added persistent progression for broken walls and optional relic rewards. Memory shards now increase maximum vitality and refill the Pilgrim; hidden relics provide an additional vitality upgrade.
- Fixed map input so opening the map clears movement input and pauses the fixed-step simulation. Room transitions cannot occur underneath the map.
- Added confirmation before `Begin descent` overwrites an existing save. Continue remains the non-destructive route.
- Added camera-follow bounds and room-authoring support to keep the Pilgrim within readable screen space. Warden and Sentinel projectiles now carry and integrate vertical velocity.
- Made save writes monotonic for earned progress and added a cross-tab storage repair guard. Shards, seals, Bell/Echo Step, boss defeat and campaign completion cannot be erased by a stale room snapshot. Loaded vitality now respects the earned maximum.

### Correction verification

- Started from a fresh save through the player-facing `Begin descent` path and played with ordinary keyboard input: traversal reached all 24 rooms, broke the Floodline, East Passage, Reservoir Sluice and Sunken Seal gates, collected Echo Step, returned to ring the Bell, defeated the Warden and reached Dawn Lift.
- The completed run displayed `VANTA DEPTH COMPLETE // MEMORY RESTORED` and the `VANTA REMEMBERS YOU` victory sequence. Browser telemetry reported `visitedRooms` true for all 24 rooms, `bossDefeated: true`, `depthComplete: true`, zero controller/visual drift and zero weapon/hand separation.
- Reloading after victory exposed Continue and restored Dawn Lift, the completed state and the victory overlay. Cancelling the Begin-descent overwrite confirmation left the completed save intact.
- With the map open, holding ArrowLeft left the room index and controller position unchanged; closing the map resumed ordinary movement. The final browser reload/Continue smoke test reported no page errors.
