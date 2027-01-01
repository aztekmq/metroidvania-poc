# Echoes of Vanta
## The broken bell

**Nine implementation prompts for VS Code AI Chat**

Give the player one mystery they can see from the first screen. A cracked bell hangs just out of reach. The Pilgrim finds its missing clapper in the drowned machinery below. When the player returns and rings the bell, the cathedral moves.

This is a proposed expansion for the **2.5D Depth Lab**. Keep the existing **Begin Descent** campaign intact. The design assumes a side camera, three-dimensional characters and two-dimensional movement. The bell, Echo Step, shortcut and new boss encounter are design proposals. The commands ask the coding agent to build them.

### How to use the prompts

Open the project root `/mnt/sdb_new/dev/metroidvania-poc` in VS Code. Use a chat agent with workspace editing and terminal access. Choose one method.

- **Paste directly.** Copy one complete text block at a time, starting with 01. Each contains its own working instructions, so you can use a fresh chat between steps.
- **Use the optional command pack.** Extract the companion ZIP at the project root, preserving its hidden `.github/skills/` directory. Start a fresh Copilot chat. Type `/vanta` and select the numbered entry. If your chat client does not list the commands, use the text blocks below.

Each stage records a handoff in `docs/vanta-progress.md`. Review the visual check under each heading before continuing. You can rerun a stage with a specific criticism. The prompts are designed for local asset production. A coding agent's ability to deliver a finished GLB depends on the modeling tools, editable assets and time available. An articulated preview is useful for testing. It still needs an artist's review before production.

| Stage | Deliverable | Optional command |
|---|---|---|
| 1 | Build the Pilgrim | `/vanta-01-pilgrim` |
| 2 | Make the armor feel heavy | `/vanta-02-motion` |
| 3 | Make the hit match the blade | `/vanta-03-combat` |
| 4 | Give the Ash Choir two distinct enemies | `/vanta-04-choir` |
| 5 | Light the Choir Gallery | `/vanta-05-gallery` |
| 6 | Build a journey that rewards returning | `/vanta-06-echo-step` |
| 7 | Make the world remember | `/vanta-07-reservoir` |
| 8 | Stage the Warden of Tides | `/vanta-08-warden` |
| 9 | Review the whole journey | `/vanta-09-polish` |

**Start small.** Run 01 and 02. Watch the character in motion at normal gameplay size. If the helmet, stance and sword fail to read there, fix them before creating the rest of the cast.

### What should survive every pass

- The original Pilgrim and Ash Choir artwork in `assets/` guides the models. Preserve the source images.
- Cyan identifies the Pilgrim, gold marks interaction, and violet warns of hostile magic. Reinforce color with shape and motion.
- The hero should read in silhouette, a threat should read before impact, and a route should read before a tooltip.
- The project has a static browser entry point and a local `server.sh`. Reuse the running server or run `./server.sh start` from the project root when appropriate. Open [the local game](http://127.0.0.1:4173/) and choose **Enter 2.5D Depth Lab**.

## 01 · Build the Pilgrim

**Visual check** — Can you identify the Pilgrim by the helm, torn mantle and blade at gameplay size, facing either way?

```text
Act as a character sculptor and real-time technical artist. Give the Depth Lab a hero worth putting on the cover. Deliver a playable character in this pass.

Read three-room.js, game.js, index.html, styles.css and wasm/core.js. Open assets/vanta-pilgrim.png at full size, then inspect vanta-walk-cycle.png and vanta-action-cycle.png for poses. Save a before view from the actual camera. The previous lab put the cape between camera and face. Check the camera and coordinate system before modeling.

Build the Pilgrim around a single visual idea. A shattered cathedral reliquary has been hammered into a suit of travel armor. Preserve the tall engraved helm, narrow cyan visor, incomplete brass sunburst, torn ivory mantle over oxblood brocade and long pale blade. Temper the silhouette with a low sword shoulder, a heavy clasp on the opposite side and a missing halo spoke. Leave air between the blade, leg and cloak. Make the visor the brightest small shape. Give the eye a quiet area of dark fabric below it.

Use the best available local pipeline. Check for Blender, a working bpy environment or an existing asset tool. If available, author a reusable source scene and repeatable export script. Produce assets/models/pilgrim.glb with real mesh topology, UVs, a weighted armature and named weapon sockets. If no DCC can run, implement the strongest usable in-engine rig with custom lofted cross-sections, shaped plate shells, tapered limbs, a folded cloth mesh and articulated joints. Save its editable generator and a documented GLB replacement interface. Label that result provisional. Never represent a missing export as a completed model.

Model the silhouette, rolled edges and overlapping plates. Use painted or baked maps for shallow etching, rivets and directional wear. Use broad roughness variation to separate worn iron, rubbed brass and matte wool. Concentrate wear around hems, knuckles and the grip. Keep geometry out of the inside of flexible joints. Do not flatten the PNG onto a plane or build a final body from visible boxes and cones.

Keep the physical controller, visual root and weapon sockets distinct. Root at the soles, Y up in Three.js, +X toward the right edge, camera looking from +Z. Show a readable three-quarter profile in both directions, with the mantle behind the chest. Keep handedness consistent and bind the sword to the hand. Preserve collision dimensions independently of the halo and cloth. Expose grip, blade base, blade tip, feet and cloak joints for later animation.

Integrate the asset in makeHero or its successor. Use a GLTFLoader matched to the project's actual Three.js version and module resolution. Avoid introducing a second Three.js or an unresolved bare import. Retain a clearly reported fallback if loading fails. Keep the depth lab launchable after any partial tool failure.

Show front, side, back and both in-game facings, including a small grayscale silhouette at 120 pixels tall. Report the actual rig, mesh, triangle and material counts, asset size and load path. Review the images and refine the weakest silhouette before finishing. The boots must meet the floor and the camera must see visor, hand and blade together.

Work in the open Echoes of Vanta repository. Inspect the current code, project instructions, working tree and docs/vanta-progress.md if present. Implement this stage directly in the 2.5D Depth Lab. Preserve existing user changes, untracked files, the playable 2D campaign, its controls, the local server and the WASM / JavaScript fallback. Adapt to changes since this brief. Reuse work that already passes. Keep the current browser stack and a single Three.js instance. Use original work and the supplied project art. Keep production local and do not upload assets, publish, reset the repository or use paid services.

Run the relevant checks, inspect the result in the game camera when possible and correct visible defects. Append a short handoff to docs/vanta-progress.md with actual paths, decisions, tests, visual evidence and anything still blocked. Report what changed and how I can try it. Distinguish implemented, tested and unverified work. Stop at the end of this stage.
```

## 02 · Make the armor feel heavy

**Visual check** — Do boots stay planted, does the blade stay in the hand, and can you see the precise instant the strike lands?

```text
Act as a gameplay animator. Give the Pilgrim the weight of soaked cloth over iron while keeping the controls responsive. Use the real rig and asset paths from stage 1. Inspect any existing clips with their actual names and bindings. If a rig is missing, make a usable articulated preview and explicitly identify the missing production work.

Replace the lab's independent limb oscillations with authored poses and a small state machine. Use AnimationMixer for compatible skeletal clips or joint-local quaternion tracks for the articulated rig. Keep root travel under simCore and the player controller. Only apply locomotion once. Record a single facing convention for the visual root, sword, dash, contacts and hit tests.

Author distinct idle, start, run, stop, turn, jump takeoff, rising, apex, fall, light landing, heavy landing, dash, slash, hurt, defeat and recovery poses. Blend related states. Let push-off begin as soon as jump input is accepted. On reversal, plant the outside foot, lower the pelvis and turn the chest before the trailing fabric settles. An airborne hero should tuck the knees and look toward the landing. Separate the silhouette at each extreme.

Match run cadence to distance traveled. Lock a planted foot in world space through stance, releasing it before swing. Compensate gently at the hips. Measure foot drift in a side-view run. Aim for under 3% of body height per planted interval on level ground. Blend soft and hard landings using impact velocity. Keep buffered input responsive during recovery.

Choreograph one excellent right-handed cut. Start with a coiled torso, drive through the hips, let the shoulder pull the elbow and let the blade finish last. Start with a 420 ms clip. Aim for anticipation from 0–85 ms, contact from 85–200 ms and recovery through 420 ms. Preserve the existing cooldown unless playtesting gives a reason to change it. Drive damage timing and the trail from the same normalized markers. Keep all markers in one place. Interrupt safely on death and room transitions.

Give the torn mantle a short chain of damped joints with restricted angles. A dash pulls it into a long taper. It swings past the body once on stopping and settles. The helmet, feet and hand need stable pivots. Prevent the blade from clipping the helm and the cloth from covering the face. Provide a reduced-motion option for camera effects.

Check both directions at 30, 60 and 120 simulated frames per second. Inspect eight equally spaced poses of a run and a cut. Show the stance foot, wrist, sword tip and physical root in a debug view that defaults off. Correct drift, snapping and any visible pose that contradicts travel before reporting.

Work in the open Echoes of Vanta repository. Inspect the current code, project instructions, working tree and docs/vanta-progress.md if present. Implement this stage directly in the 2.5D Depth Lab. Preserve existing user changes, untracked files, the playable 2D campaign, its controls, the local server and the WASM / JavaScript fallback. Adapt to changes since this brief. Reuse work that already passes. Keep the current browser stack and a single Three.js instance. Use original work and the supplied project art. Keep production local and do not upload assets, publish, reset the repository or use paid services.

Run the relevant checks, inspect the result in the game camera when possible and correct visible defects. Append a short handoff to docs/vanta-progress.md with actual paths, decisions, tests, visual evidence and anything still blocked. Report what changed and how I can try it. Distinguish implemented, tested and unverified work. Stop at the end of this stage.
```

## 03 · Make the hit match the blade

**Visual check** — With one enemy behind you and a seal ahead, does the visible forward cut connect with the seal exactly once?

```text
Act as a combat designer and gameplay engineer. Work from the Pilgrim's actual poses. A player who pauses at impact should be able to explain exactly why the strike connected.

Inspect strikeTrainingEnemy, the current movement loop, respawnLabHero, the WASM binding and the JS fallback. Honor the existing working seal and room logic. Keep simCore responsible for the calculations it already owns. Use a stable simulation clock, bounded substeps and a single gameplay authority for position and facing. Align visible poses with interpolated movement. Eliminate any extra lag that makes the rendered hero trail their hitbox.

On J, start the motion. Test contact only while the blade is active. Sweep the blade segment between the previous and current sampled poses so narrow targets survive a dropped frame only when genuinely missed. Resolve gameplay in the X/Y plane. Check range, vertical overlap, legal facing, occlusion and already-hit state before choosing a target. A closer walker behind the hero must never consume a forward swing. Check both directions, close overlap and the exact zero-distance case in both JS and WASM. Keep one damage event per target per swing. Document whether the cut can cleave multiple valid targets.

Make the thin trail follow the sword's actual base and tip. Brighten only the leading edge. Let a successful hit produce a tiny directional burst, a short recoil and optional 35–55 ms hit pause. Keep input buffering live during it. On a miss, give a clean follow-through without an impact flash. On a seal, show a hairline fracture on the first hit, then separate the ring, drop its pieces and physically reveal the passage on the second.

Display three persistent, readable vitality segments separate from transient status text. Verify shared invulnerability for projectiles and contact. At zero, stop accepting attacks, trigger exactly one defeat and return to a safe anchor. Clear stale velocity, queued input, active hits and stray shots. Update the visible pose immediately on respawn. Keep earned abilities and broken seals. Ignore input in hidden modes and clear held keys on blur.

Test overlapping targets, a target behind a wall, a high jump above a walker, simultaneous contact and projectile damage, two strikes on a seal, death mid-swing and switching modes after pressing Space. Show slow-motion frame evidence or state traces of contact and miss. Preserve the 2D campaign's separate combat timing.

Work in the open Echoes of Vanta repository. Inspect the current code, project instructions, working tree and docs/vanta-progress.md if present. Implement this stage directly in the 2.5D Depth Lab. Preserve existing user changes, untracked files, the playable 2D campaign, its controls, the local server and the WASM / JavaScript fallback. Adapt to changes since this brief. Reuse work that already passes. Keep the current browser stack and a single Three.js instance. Use original work and the supplied project art. Keep production local and do not upload assets, publish, reset the repository or use paid services.

Run the relevant checks, inspect the result in the game camera when possible and correct visible defects. Append a short handoff to docs/vanta-progress.md with actual paths, decisions, tests, visual evidence and anything still blocked. Report what changed and how I can try it. Distinguish implemented, tested and unverified work. Stop at the end of this stage.
```

## 04 · Give the Ash Choir two distinct enemies

**Visual check** — Hide the health bars. Can you tell which enemy will lunge and which will fire, even in silhouette?

```text
Act as creature artist, rigger and encounter designer. Inspect assets/ash-choir.png, the Pilgrim and the actual fighting distance. Build two game-ready members of the same order. Use the stage 1 source and export workflow. Integrate them in the lab and revise their encounters. Preserve original art files.

The Walker is a hunched bell bearer. One shoulder carries a tarnished cage containing violet embers. A torn wine-colored cowl trails behind its cracked porcelain mask. A long hooked crook shifts its weight forward. Make the load asymmetrical and the spine bowed. Brass, rope binding and the soot line above the cage tell the story. Clothe the parts revealed by the side camera. Give the hook a continuous sharpened profile.

The Sentinel is a narrow suspended censer. Three split brass petals frame a vertical violet slit and an empty socket shaped like a bell clapper. A pale shroud tapers to a few weighted chains. Use negative space between petals so the open and closed silhouettes are distinct. Keep the player's cyan visor and the gold seal visually unique in the encounter.

Build separate geometry and motion for each. Use fitted masks and relief shapes, deliberate cloth folds and shared packed material maps. Squint-test both against the darkest and brightest rooms. Keep the Pilgrim recognizable during overlaps. Frame each threat so its weapon, feet or floating pivot and attack direction are visible.

Animate a readable combat sentence for each foe. The Walker plants its crook, lowers the cage for about 450 ms, then lunges along the floor. Let a timed jump clear it and expose its back during recovery. The Sentinel's petals open and lock aim for roughly 650 ms before one visible bolt. A dash or jump can evade it. Close the petals to signal recovery. Tune using actual movement speeds. Communicate attack timing through pose and shape even with sound muted and colors removed.

Keep encounters scoped by room and unique spawn ID. Place one Walker in the Gallery after a safe opening and one Sentinel over a clear stretch of Reservoir floor. Protect return doors and checkpoints from instant attacks. Leaving a room removes its projectiles and deactivates its enemies. Do not let clearing one room empty the next. Declare the revisit rule explicitly and preserve it across travel.

Capture each enemy at rest, wind-up, contact and recovery next to the hero. Test winning by reading the tell, dodging without attacking, dying, respawning and returning. Revise any overlap that hides a critical cue.

Work in the open Echoes of Vanta repository. Inspect the current code, project instructions, working tree and docs/vanta-progress.md if present. Implement this stage directly in the 2.5D Depth Lab. Preserve existing user changes, untracked files, the playable 2D campaign, its controls, the local server and the WASM / JavaScript fallback. Adapt to changes since this brief. Reuse work that already passes. Keep the current browser stack and a single Three.js instance. Use original work and the supplied project art. Keep production local and do not upload assets, publish, reset the repository or use paid services.

Run the relevant checks, inspect the result in the game camera when possible and correct visible defects. Append a short handoff to docs/vanta-progress.md with actual paths, decisions, tests, visual evidence and anything still blocked. Report what changed and how I can try it. Distinguish implemented, tested and unverified work. Stop at the end of this stage.
```

## 05 · Light the Choir Gallery

**Visual check** — In a silent five-second view, can you spot the hero, the route forward and the unreachable bell?

```text
Act as an environment artist and lighting director. Rebuild the Choir Gallery as one carefully composed room in the current Depth Lab. Save the old camera view for comparison. The core image is a colossal cracked bell hanging above a side balcony. A blade of cold light catches one edge of the crack. Beneath it, the Pilgrim is small enough to make the bell feel impossibly heavy.

Ground the architecture in how the bell once worked. Sculpt a bronze lip with a chipped section, engraved bands, a cleft through the casting, a fork-shaped missing clapper and two strained timber supports. Carry a pair of narrow brass conduits into the wall toward the east. The player should remember this shape when they find the matching relic in Black Reservoir. Keep the bell quiet and incomplete until the return sequence.

Create three depth layers. Use broken tracery and dark, out-of-focus stone at the extreme foreground edges. The playable plane gets worn limestone with warm beveled edges, damp seams and visible load-bearing supports. Recess a procession of Gothic ribs, a collapsed choir loft and a single damaged stained-glass rose window into blue haze. Vary bay width, elevation and damage with intention. Reuse modular pieces with instances where appropriate. Give the room one large asymmetry and at least one restful shadow mass.

Paint or generate authored texture masks for chipped corners, water stains under leaks, soot above lamps and brass polished by touch. Apply real UV scale. Use material variation and baked ambient shading for depth. Keep the cyan rim on the hero readable, reserve saturated gold for the active seal and use a softer warm edge on the distant bell. Let a few dust motes cross the beam. Give feet and platform undersides contact shadows. Limit expensive shadow casters and transparency. The screen must hold up with bloom disabled.

Frame the starting anchor, low exit and high bell in the first view. Use the existing side view with restrained perspective. Give the camera gentle look-ahead, vertical room bounds and a quiet zone around jumps. Foreground dressing must never conceal a telegraph or imply an unreachable ledge is solid. Mark the bell balcony as a future one-way landing, approximately 1.9 world units above the floor if the current jump tuning survives. Publish its actual coordinates for the next stage. Keep a clear route to the low seal.

Inspect the real 1280×720 and 1920×1080 views, a grayscale frame and a small thumbnail. If the rose window attracts attention before the hero or hides the bell, lower its contrast. Return paired before and after views from the same camera, plus a list of reusable assets and their editable sources.

Work in the open Echoes of Vanta repository. Inspect the current code, project instructions, working tree and docs/vanta-progress.md if present. Implement this stage directly in the 2.5D Depth Lab. Preserve existing user changes, untracked files, the playable 2D campaign, its controls, the local server and the WASM / JavaScript fallback. Adapt to changes since this brief. Reuse work that already passes. Keep the current browser stack and a single Three.js instance. Use original work and the supplied project art. Keep production local and do not upload assets, publish, reset the repository or use paid services.

Run the relevant checks, inspect the result in the game camera when possible and correct visible defects. Append a short handoff to docs/vanta-progress.md with actual paths, decisions, tests, visual evidence and anything still blocked. Report what changed and how I can try it. Distinguish implemented, tested and unverified work. Stop at the end of this stage.
```

## 06 · Build a journey that rewards returning

**Visual check** — Can a new player discover the bell, earn the second jump, return to ring it and unlock a shortcut without a checklist?

```text
Act as a Metroidvania level designer and gameplay engineer. Implement a complete loop in the Depth Lab using the existing Choir Gallery, Black Reservoir and Sunken Seal. Keep the original 2D campaign progression independent. Preserve the lab's current seal flags, respawn behavior and input contracts wherever they already work.

1. Enter Choir Gallery. Show the cracked bell high on a one-way balcony. A normal jump should just miss it. A ground slash, dash or nearby prop cannot ring it. The low seal remains reachable. Its second hit retracts a physical grille and opens the east route.
2. In Black Reservoir, break the accessible pump seal. Lower the water and expose a two-pronged brass clapper that grants Echo Step. No prior air jump is required to collect it. Demonstrate one extra Space press in the air with a safe ledge, a visible landing and instant recovery below. A matching broken-bell motif on the east door and a light moving west through the conduit invite a return. Always leave the west exit open. Never make the return depend on a pickup that can disappear before collection.
3. Back in Choir Gallery, let the player reach the balcony using Echo Step. Ring the bell only on a grounded landing there with the clapper. The missing piece seats itself. A wave of moving dust, a deflection in the chain and a band of warm light travel through the pipework. The transformation remains visible. No cutscene steals movement.
4. The bell opens both a lift from Gallery to Sunken Seal and the Reservoir's east route. Let the player choose either, travel back and recognize changed architecture in both rooms. The final chamber should remain completable before the later boss pass. Its last seal produces an explicit ending and a way back.

Implement real walkable platform geometry with matching collision. Verify current values before tuning. With takeoff 6.4 and gravity 16, the continuous single-jump rise is about 1.28 units. An air jump that resets vertical speed near the apex can approach 2.56. Start a balcony near 1.9, then measure reach with the shipped controller. Support swept descending foot crossings, deliberate pass-through on ascent, edge grace and a short jump buffer. Require a fresh key press for the air jump. Prevent auto-repeat, dash and ceiling exploits. Reset it on a legitimate landing. Support both WASM and fallback movement.

Use room IDs, named entry anchors and explicit connections. Record visited rooms, broken seals, relic, bell, lift and completion in one run state. Death and backtracking keep earned progress. A deliberate new run clears it. Show visited rooms, current marker, known gates, bell and shortcut on a compact lab map. Keep unknown spaces mysterious. Generate lines from the same connections that drive travel. Show one optional side alcove accessible with Echo Step. Reward curiosity with a short memory about who silenced the bell and a permanent visual change to the halo for this run.

Prove the intended route, early return before pickup, death just after pickup, backtracking after the bell, both entrances to the final chamber and restart. Test jump reach and locked-route attempts at 30, 60 and 120 simulated FPS with both backends. Report any unreachable state, fix it and provide a concise playable walkthrough.

Work in the open Echoes of Vanta repository. Inspect the current code, project instructions, working tree and docs/vanta-progress.md if present. Implement this stage directly in the 2.5D Depth Lab. Preserve existing user changes, untracked files, the playable 2D campaign, its controls, the local server and the WASM / JavaScript fallback. Adapt to changes since this brief. Reuse work that already passes. Keep the current browser stack and a single Three.js instance. Use original work and the supplied project art. Keep production local and do not upload assets, publish, reset the repository or use paid services.

Run the relevant checks, inspect the result in the game camera when possible and correct visible defects. Append a short handoff to docs/vanta-progress.md with actual paths, decisions, tests, visual evidence and anything still blocked. Report what changed and how I can try it. Distinguish implemented, tested and unverified work. Stop at the end of this stage.
```

## 07 · Make the world remember

**Visual check** — Can you tell which room you are in and whether you have changed it with all HUD labels hidden?

```text
Act as a cinematic environment artist working inside a playable side view. Finish Black Reservoir and the Sunken Seal in the Depth Lab. Follow the real progression flags from the bell and Echo Step. Keep all gameplay anchors, ledges, sightlines and attack lanes usable. Treat each room as a different consequence of the same catastrophe.

Black Reservoir once regulated the water that turned the cathedral's bell machinery. Compose the frame around a stationary half-submerged bronze turbine, one bent aqueduct and the ivory waterline left by earlier floods. Place dark oxidized copper in front of desaturated sea-green haze. Use fine ripples near the inlet and a deliberately calm dark area around the player. Distinguish a safe stone edge with shape and value. A reflection can shimmer below it but must never look like another walkable platform.

When the pump seal breaks, shudder the wheel once, let it turn under load and lower the water in two readable steps. Reveal the bright fork-shaped clapper on wet steps. Let water stream off the steps and leave a glossy band that slowly dulls. Route a warm pulse west on pickup. On re-entry restore the settled depleted state without replaying the drain sequence. Make every newly exposed ledge agree with collision. Allow collection and departure even if the player dies during the reveal.

At the Sunken Seal, build a drowned tribunal beneath a fractured circular roof. One enormous kneeling figure holds the missing segment of a stone ring. Cut an indigo negative space behind the fighting plane. Use aged gold on the ring, violet light through cracks and a restrained reflection at floor level. Make the Gallery lift and Reservoir sluice visibly different entrances, with safe anchors. The background needs a broad quiet area behind the Warden's weapon. Let the completed bell warm the radial joints. On victory rotate the missing stone into place and reveal the first daylight of the game.

Make assets with editable mesh sources, purposeful bevels and physically plausible texture scale. Share recurring brass and limestone materials across rooms. Use economical animated normals or painted reflection layers for water, baked shading, instancing and texture atlases where useful. Keep the critical visual story in the low graphics preset too. Release uniquely owned meshes, textures and materials when a room is discarded and retain shared assets correctly.

Show matched before and after frames for the flood, bell and final ring using the runtime camera. Travel back and forth ten times, check for duplicated props or increasing live resources, and verify that hero, pickups and attack cues stay legible with motion effects disabled.

Work in the open Echoes of Vanta repository. Inspect the current code, project instructions, working tree and docs/vanta-progress.md if present. Implement this stage directly in the 2.5D Depth Lab. Preserve existing user changes, untracked files, the playable 2D campaign, its controls, the local server and the WASM / JavaScript fallback. Adapt to changes since this brief. Reuse work that already passes. Keep the current browser stack and a single Three.js instance. Use original work and the supplied project art. Keep production local and do not upload assets, publish, reset the repository or use paid services.

Run the relevant checks, inspect the result in the game camera when possible and correct visible defects. Append a short handoff to docs/vanta-progress.md with actual paths, decisions, tests, visual evidence and anything still blocked. Report what changed and how I can try it. Distinguish implemented, tested and unverified work. Stop at the end of this stage.
```

## 08 · Stage the Warden of Tides

**Visual check** — Can you dodge every attack from its animation alone, then see the world change when you win?

```text
Act as a boss encounter designer, character artist and combat animator. Give the 2.5D Sunken Seal a finished Warden of Tides encounter. Reuse the existing campaign's boss identity. Keep that campaign independently playable. Integrate the lab boss with its actual room state, final seal and both entrances.

Build an original heavy guardian from drowned ceremonial armor. Use a broken bronze diving bell as a shoulder, a small recessed face behind a salt-streaked visor and a long tide staff hung with a single counterweight. A cracked circular brace on its back completes the arena's missing ring for one instant when the fight starts. Make the Warden's mass legible at about 1.5 times the Pilgrim's height. Keep staff and crown on screen through the full attack. Use the established rig and material pipeline. Rig the weight as a delayed pendulum, with a clear silhouette and short settling arc. Make its stance feel anchored through the front heel.

Let breaking the final seal wake the Warden. Transfer the prior provisional ending to victory. Lock the arena only after the player reaches safe footing. Install a safe retry anchor outside attack reach. Use a central encounter state with explicit intro, combat, defeat, retry and victory transitions. Keep both entry routes and the bell unlock intact.

Choreograph three escalating phrases. First the Warden raises the counterweight for a low wave the player jumps over. Then the visor tracks the hero and visibly locks direction before a thrust the player evades. Finally the Warden combines already learned moves with a clear recovery period. Echo Step should create a useful opening. Preview every danger with a distinct body pose and a matching ground cue. Start around 600 ms of warning, then test actual escape time and adjust. Never force damage through unavoidable combinations. Keep the camera controllable and the HUD outside the weapon path.

On death, clear hostile shots and hazards, restore the player's vitality, reset this boss to phase one at full health and prevent nearby room enemies from entering the anchor. Skip repeated long introductions. Victory fires once, resolves the broken ring, lights the route home and leaves the arena open for exploration. Keep the optional halo reward visible.

Test a no-input defeat, repeated deaths in every phase, re-entry through each route, a fair win and a revisit after victory. Show the last anticipation frame and first damaging frame for each move with debug collision drawn. Fix misleading edges. Record one successful encounter or clearly identify what you could not playtest.

Work in the open Echoes of Vanta repository. Inspect the current code, project instructions, working tree and docs/vanta-progress.md if present. Implement this stage directly in the 2.5D Depth Lab. Preserve existing user changes, untracked files, the playable 2D campaign, its controls, the local server and the WASM / JavaScript fallback. Adapt to changes since this brief. Reuse work that already passes. Keep the current browser stack and a single Three.js instance. Use original work and the supplied project art. Keep production local and do not upload assets, publish, reset the repository or use paid services.

Run the relevant checks, inspect the result in the game camera when possible and correct visible defects. Append a short handoff to docs/vanta-progress.md with actual paths, decisions, tests, visual evidence and anything still blocked. Report what changed and how I can try it. Distinguish implemented, tested and unverified work. Stop at the end of this stage.
```

## 09 · Review the whole journey

**Visual check** — Can you play the complete route twice, recognize each room instantly and finish without unexplained damage or stutter?

```text
Act as a demanding art director, playtester and browser performance engineer. Review the current playable Depth Lab from a clean start, then implement the highest-impact corrections you can verify. Keep it a separate menu option and leave Begin Descent usable. Respect any more recent design decisions documented by the project.

Play the complete route with no debug skips. Show the early blocked bell, first seal, Reservoir drain, Echo Step, return to the balcony, bell transformation, optional memory, shortcut and Warden victory. Try to break it. Visit doors early, die while collecting the clapper, jump during a transition, hold J and Space, switch tabs, close and reopen the lab ten times and begin the original campaign. Compare both movement backends. Run an actual browser smoke test of the campaign controls, map, health display and first shard. A missing tool or simulated test must be labeled.

Review contact sheets at gameplay scale with the HUD hidden and then restored. Inspect the hero in both facings, planted feet, sword contact, foe warnings, room contrast, silhouettes, door states and camera edges. Compare each room before and after its world change. Find the three defects most likely to make a player miss a jump, misunderstand damage or lose the route. Fix those first and capture matched evidence. Reduce generic debug text in normal play. Keep room name, vitality and a useful contextual hint readable. Put backend, build and timing details in a developer overlay.

Measure on the available hardware. Target the user's GTX 980M laptop at 1280×720 first. If testing elsewhere, name that hardware or mark it unknown. Record canvas drawing size, browser, renderer where available, device pixel ratio, active backend and quality setting. After warmup, sample frame intervals for at least 30 seconds in traversal and combat at a fixed resolution. Report median and 95th percentile milliseconds, frames over 33.3 ms, draw calls, triangles and live texture counts. Distinguish real display measurements from synthetic simulation tests. Treat 16.7 ms as the 60 FPS target and never invent results or credit WASM without a matched comparison.

Profile before optimizing. Suspend the covered 2D renderer during the lab and stop hidden lab work on exit. Avoid duplicate setup, key listeners, mixers and render loops. Bound particle counts, shader variants and dynamic shadow cost. Provide a lean preset that retains silhouettes, hazard timing, landmarks and all progression cues. Confirm that resources stabilize on repeat visits. Re-test the same route after changes.

Return a short release assessment with the strongest frame, weakest frame, comparison data, any blocked tests and three precise remaining fixes. Never mark a procedural stand-in as a finished rig or a render as proof of gameplay.

Work in the open Echoes of Vanta repository. Inspect the current code, project instructions, working tree and docs/vanta-progress.md if present. Implement this stage directly in the 2.5D Depth Lab. Preserve existing user changes, untracked files, the playable 2D campaign, its controls, the local server and the WASM / JavaScript fallback. Adapt to changes since this brief. Reuse work that already passes. Keep the current browser stack and a single Three.js instance. Use original work and the supplied project art. Keep production local and do not upload assets, publish, reset the repository or use paid services.

Run the relevant checks, inspect the result in the game camera when possible and correct visible defects. Append a short handoff to docs/vanta-progress.md with actual paths, decisions, tests, visual evidence and anything still blocked. Report what changed and how I can try it. Distinguish implemented, tested and unverified work. Stop at the end of this stage.
```

## When a result looks unfinished

Reuse this after any stage. Attach a gameplay image when possible.

```text
Review the last completed Echoes of Vanta stage against its visual check. Inspect the actual in-game result at the normal camera distance and the original project art. Identify the single most visible weakness. Show me where it occurs, name its cause and change the underlying geometry, pose, material, light, collision or route that caused it. Preserve the qualities that already work. Keep the scope to that stage. Capture the same pose or room view again at the same resolution and explain the visible improvement. If the correction needs art or tools you do not have, specify the exact missing source and the remaining handoff. Do not substitute extra glow, particles, camera shake or a different camera angle for the fix.
```
