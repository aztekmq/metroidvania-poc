---
name: echoes-regression
description: Build, run, and maintain the Echoes of Vanta regression suite with deterministic gameplay tests and a real browser campaign.
agent: agent
---

# Build a permanent regression suite for Echoes of Vanta

Work as the test engineer for this repository. Implement the suite in the open workspace, execute it, inspect failures, and deliver the working commands and evidence. Start with the highest-risk reproductions below and continue through the entire scope. A plan, sample tests, or a checklist alone is incomplete. Work in runnable increments. If interrupted, resume at the first unverified requirement using the test results and documentation.

My goal is to run one command after any change and learn what broke, which room or save was involved, and how to reproduce it. Keep routine runs local, free of paid services, and practical on my Rocky Linux laptop. On subsequent invocations, reuse and extend the suite without replacing existing tests.

## 1. Inspect the project and protect existing work

- Read repository instructions, current Git status and diff, the launch path in `index.html` and `game.js`, the campaign in `three-room.js`, the save logic, `wasm/core.js`, C++ source, build script, server script, and relevant project documentation. Identify the current runtime, tooling, tests and CI before choosing dependencies. Record the tested commit and whether the tree was dirty.
- The reviewed baseline was `25c09ef`, with 24 rooms, 19 gap rooms, a 120 Hz simulation, Three.js 0.160.0/WebGL, a Pilgrim GLB, and a C++ WASM core with a JavaScript fallback. Confirm those facts against this checkout. Treat previous observations as reproductions to verify. Never hard-code a passing result or require that particular Git revision.
- Keep the current game stack, startup commands, assets, save compatibility and unrelated edits intact. Limit production changes to small, behavior-preserving test seams. Write failing tests for confirmed product bugs and leave those tests active. Only fix gameplay or save behavior if I explicitly request fixes. Never silently change game difficulty to make tests pass.
- Use synthetic saves, temporary directories, fresh browser contexts and an isolated loopback server on a free port. Never touch my browser profile, my normal saves, or my running server on port 4173. The current server script shares a PID file across ports. Start a separate test-owned process, verify it serves this checkout, and clean it up on success, failure and interruption. Do not commit, push, publish reports or install system-wide packages.

## 2. Use the same game logic players run

- Prefer the existing toolchain. If no runner exists, use Node's built-in test runner for deterministic tests and Playwright Test with Chromium for browser tests. Pin necessary development dependencies, include a lockfile, and document a clean installation. Keep test dependencies out of the production bundle.
- Exercise the production update loop. If necessary, extract one simulation tick and its input queue into an importable module used by both the game and tests. Keep initialization, time, randomness, storage and rendering replaceable at clear boundaries. Do not copy physics or AI into a second game, scrape source with regexes, or assert implementation strings as proof of behavior.
- Provide a reusable scenario runner with a seed, starting fixture, tick-indexed key-down and key-up events, fixed step count, bounded timeout, and replayable trace. Use real movement, collisions, combat, AI and progression unless a narrowly scoped test explicitly isolates a dependency. Reset all mutable state between cases.
- Capture state after enemy updates, damage, respawns and transitions. The existing `__prompt03Metrics` snapshot can precede those events. Record tick, room, position, velocity, grounded/platform state, entry side, safe footing, HP, deaths, attacks, boss state, pickups, gates, save revision and active backend. An end position alone cannot distinguish a jump from a death or teleport.
- Keep new fixture setters and time controls test-only. Use current campaign IDs, not legacy lab aliases. For targeted tests, set initial conditions once, then drive behavior through normal inputs. Run identical input traces at 30, 60 and 120 rendered frames per second with the same simulation tick schedule. Compare discrete outcomes exactly and use documented numeric tolerances for float drift.

## 3. Implement these regression cases first

### Traversal, landings and checkpoints

- Discover gaps from authored room data and run each in both directions. Print the covered room names and counts. The current baseline gives 38 directional cases per input pattern. Validate the manifest separately so disappearing rooms, gaps, or disconnected exits cannot silently shrink coverage.
- Run from each entrance and jump approximately 0.90 and 1.52 world units before the near edge. Include a deliberately short jump, a reversal back to the takeoff side, grounded walking, dash alone, jump plus dash, and Echo Step where available. Vary moving-platform phase. Assert successful jumps land stably, with zero deaths or warps. True misses must fall and recover safely. Derive expected support independently from the authored surfaces and the character crossing floor height. Never treat the game's own falling flag as the expected result.
- Pin the Bell Balcony reproduction. Enter room ID 9 from the west at x = -8.3, hold D for 270 ticks, then press Space while continuing right. The gap ends at x = 4.0. The prior run reached floor height near x = 4.245 and died. Require solid footing beyond the lip, no respawn, and continued movement. Also test a clean reversal and the genuinely short Floodline Wake jump after 94 ticks of D.
- From Reservoir Sluice near x = 3.55 with Echo Step and six vitality, hold A for 30 simulated seconds. Fail if deaths advance the route or unchanged held input repeatedly throws the player into the pit after respawn. Release, verify stability, then prove normal input can escape. Test Choir Reliquary and Flooded Steps from both sides, moving and collapsed platforms, hazardous saves, and reload after death. Require safe footing with usable clearance, no idle death cycles and no free crossing.
- Test platform support, timed collapse, moving surfaces, jumping from a ledge, map pause, focus loss and stuck keys. Verify no motion, damage, AI progression or room changes during pause, and no accumulated time burst when resuming.

### Saves, rewards and multiple tabs

- Cover no save, new game, cancel and confirm overwrite, Continue, reload, death, victory and postgame. Collect all three shards plus one optional relic in all four relative pickup positions. Require seven maximum vitality before and after reload, no duplicate reward on revisit, correct health display and accurate pickup text.
- Exercise v1 migration, v2 primary and backup, bad JSON, missing fields, wrong array types, out-of-range values, unsupported versions and failed storage writes. Use representative synthetic fixtures for `echoes-vanta-save-v2`, its `.backup` and `echoes-vanta-save-v1`. Include a primary with `progress = {}` and another with `progress.visited = {}`, each alongside a valid completed backup.
- For a recoverable save, verify restored room, abilities, shards, health, boss flags and the next reload. For unrecoverable data, assert the player receives a usable recovery choice and stored bytes remain unchanged after movement attempts, a possible death, a transition and reload until explicit overwrite confirmation. Test that a rejected write cannot masquerade as a successful save.
- Use two real pages sharing one isolated browser context. Verify that an older campaign cannot overwrite a confirmed new game. In the same campaign, advance tab A to Broken Pump with a shard, leave B at Silt Sluice, then trigger a stale save in B. Verify a fresh Continue preserves A's checkpoint, HP and progress. Test both write orders and delayed storage events. Do not rely on revision numbers alone.

### Combat and backend failures

- Run normal WASM and deliberately forced JavaScript fallback separately. Prove the requested backend actually ran. Compare horizontal and vertical motion, facing, hit range boundaries, zero-distance hits and long input traces. There is a possible disagreement at distance zero. Report it explicitly. Use the shipped binary for routine tests. Add an isolated rebuild-and-compare check when Emscripten is available, preserving tracked artifacts.
- Independently block `assets/models/pilgrim.glb` and verify the fallback character can take damage, recover, respawn, strike real targets on both sides and break a seal. Count actual target HP changes. A key press or animation alone is insufficient. Test both model paths with both physics backends.
- Verify hit cooldowns, dash immunity and expiry, one hit per swing per target, projectile cleanup, enemy resets and gate conditions. Test all Warden phases, attack warnings on rendered frames, dodge and counter timing, safe and unsafe rain lanes, and a legitimate win. At roughly 2.1 units, measure the sweep warning, counter cue, impact and first damaging sword tick. Flag misleading prompts separately from mechanical failures.
- Replay stationary J and J+L at 700 ms intervals with six vitality across the 84 starting tick offsets. Record wins and deaths. Verify a viable timed response wins. Record any stationary win as a reproducible exploit candidate with its exact starting tick. Report any proposed balance threshold separately from confirmed rules.

## 4. Prove the campaign works in the browser

- Run the actual entry page in Chromium with WebGL and the normal 3D campaign. Use pinned local copies or test-only routing for the project's exact Three.js modules and dependencies so routine runs work offline after setup. Capture uncaught errors, missing assets, unexpected network failures, shader errors and console failures. Allow only explicitly expected faults inside fault-injection tests.
- Include one continuous player-input run from Begin Descent through the seals, Echo Step, return to Choir Gallery, bell balcony, lift, Sunken Seal, Warden, Memory Crypt, Dawn Lift, victory, Return to Title and Continue. Assert the victory overlay freezes play and postgame Continue permits exploration. Test locked shortcuts before unlock. Cover all rooms and optional routes across the suite.
- For that run, use ordinary controls, real collisions and actual objective triggers. No teleporting, save injection, enemy HP setters, direct state writes, invulnerability or developer room commands. Read-only observation and controlled time are acceptable. Keep a separate real-time smoke test. Synchronize on observable state with upper bounds instead of arbitrary sleeps.
- Check representative desktop and narrow landscape sizes, including 1280×720 and 480×270. Verify the title, HUD, map, critical warnings and victory controls remain accessible. Capture stable screenshots for review. Never auto-approve a new visual baseline.

## 5. Measure performance and prevent false passes

- Verify the legacy 2D canvas draws on the title, makes zero drawing calls while the 3D campaign is active, and resumes afterward. Count actual drawing calls. After initialization, unchanged HP should produce zero health-bar DOM rewrites over 1,200 simulation ticks. A genuine HP change must update it.
- Alternate Choir Gallery and Bell Balcony at least 20 times, then repeat after warm-up. Track unique geometries, materials, textures, listeners, loops and disposed resources. Check for growth across equal batches, duplicate disposal and resources still in use. Exercise combat effects and projectile cleanup. Report actual browser renderer counters separately from mocked counts. Record frame-time percentiles and renderer details. Keep hardware-sensitive timing advisory until repeatable baselines exist.
- Prove the suite detects failures using temporary isolated negative controls for at least one landing, one save and one rendering invariant. Confirm the intended assertion fails and the process returns nonzero. Restore the control and rerun. Never damage the working tree or change expected results to force green.

## 6. Make it easy to rerun and maintain

Provide these commands or compatible aliases within the current package manager.

| Command | Required behavior |
| --- | --- |
| `npm test` | Fast deterministic checks suitable after each edit |
| `npm run test:watch` | Rerun fast tests on relevant source or test changes without triggering on generated results |
| `npm run test:browser` | Real browser smoke tests and full campaign |
| `npm run test:perf` | Resource, rendering and performance checks |
| `npm run test:all` | Run all required groups even if an earlier group fails, aggregate results, and return a meaningful exit code |
| `npm run test:replay -- <trace-file>` | Reproduce one recorded failure with its original seed and inputs |

- Add VS Code tasks for quick and full runs without overwriting existing tasks. Integrate with existing CI or supply a repository-appropriate workflow for pushes and pull requests. Keep it reproducible locally, with no cloud credentials or paid dependencies. Do not publish or trigger remote jobs yourself.
- Default to modest concurrency. Keep generated output in an ignored directory. Produce a concise terminal summary, machine-readable results, and a readable report with commit, backend, environment, seed, expected versus actual state, first failing tick, input trace, replay command, and relevant screenshots or browser traces. Use synthetic test data only.
- Return nonzero for required failures, missing required groups, zero discovered tests, or blocked required infrastructure. Distinguish product defects, harness errors, blocked checks and optional skips. No hidden retries, blanket exceptions, unconditional passes, or disabled known failures. Continue running independent checks when one prerequisite is unavailable.
- Document clean setup, quick and full runs, replay, known failures, and how to add a test for the next room or bug in `docs/regression-testing.md`. Maintain a small table mapping each historical defect to its executable test. Require a reproduction before each future fix and retain it afterward.

## Completion evidence

Run the quick and full commands and repeat the deterministic checks to verify stable results. Fix harness defects and rerun affected groups. Show the exact commands and exit codes, pass/fail/blocked counts by group, room and backend coverage, confirmed product defects ranked by impact, files changed, and one replay example. If a full browser win or another requirement is blocked, name the last verified milestone and the exact blocker. Never claim a test ran without evidence. End with the single command I should use after future edits, `npm run test:all`.
