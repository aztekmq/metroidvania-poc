# Echoes of Vanta regression testing

The project has a local, deterministic regression loop built from Node's test
runner, Playwright Chromium and the shipping game. Browser scenarios use a
fresh context and an ephemeral loopback server, pin Three.js 0.160.0 from
`node_modules/three`, and never use the player's profile, save data or port
4173.

## Setup

```bash
npm install
npx playwright install chromium
```

The harness uses the installed full Chromium executable and SwiftShader when
the Playwright headless shell is unavailable. No system repositories or
production services are touched.

## Commands

| Command | Purpose |
| --- | --- |
| `npm test` | Fast shipped-WASM and JavaScript-fallback contract checks |
| `npm run test:watch` | Watch only the fast unit checks; never writes the full baseline |
| `npm run test:browser` | Browser entry, manifest, combat, fallback, traversal, save, telegraph, responsive and ordinary-input checks |
| `npm run test:perf` | Legacy canvas, health DOM, enforced frame-time budget and room-transition resource checks |
| `VANTA_SEED=seed-02 npm run test:discover` | Bounded seeded discovery and outstanding-trace replay |
| `VANTA_CASE=review npm run test:browser` | Sweep both tutorial timing windows on WASM and JavaScript, corrupt completed saves, and retry WebGL startup |
| `VANTA_CASE=swordplay npm run test:browser` | Check parries in both directions, reflected bolts, combos, the hidden encounter and equipment after Continue |
| `VANTA_CASE=stale-tab npm run test:browser` | Focus the browser runner on a named production-path case |
| `npm run test:replay -- <trace-file>` | Validate and replay a recorded timed keyboard trace with its assertion |
| `npm run test:all` | **One routine command:** runs unit, browser, performance and discovery groups, compares full-run history, updates the issue index and atomically publishes the latest report |

The full runner generates a unique ID such as
`test-results/runs/full-<timestamp>-<pid>/`. Every required group writes a
fresh schema-validated report there. Missing, stale, malformed, duplicate or
incomplete reports become visible `blocked` cases and make the command fail;
independent groups still continue. The aggregate and `latest.json` are written
atomically only after all required groups finish. Partial browser, performance,
watch, replay or negative-control runs cannot replace the full-run baseline.

## Evidence and comparison

- `test-results/runs/<run-id>/run.json` records the run ID, seed, commit,
  working-tree changes, environment and test manifest.
- Each group has a separate JSON and Markdown report in that run directory.
- `aggregate.json` compares the run with the previous comparable full run and
  the last known passing reference. It reports new failures, resolved case IDs,
  added tests and removed tests/coverage drops.
- `test-results/latest.json` and `latest.md` are atomically updated copies of
  the most recent full aggregate.
- Failure traces are stored under the run's `traces/` directory. A trace has a
  version, seed, viewport, backend expectation, exact timed inputs and an
  executable assertion. `test:replay` rejects missing/unsupported versions,
  invalid event order, mismatched backends and traces that do not reproduce
  their assertion.
- The tracked [regression issue index](../tests/fixtures/regression-issues.json)
  keeps stable IDs, severity, first/last seen evidence, occurrence count,
  linked tests, environment and replay commands. A later full run must pass
  every required case for an issue to enter verified status. A missing case
  blocks the run. An observed recurrence reopens the same issue.

## Discovery loop

Each full run selects a fresh seed unless `VANTA_SEED` is supplied. The 14
probes sample six different gap rooms with varied takeoff times, six runs
with different starting positions, pauses and direction changes, and two
directional combat trials. Replay runs separately from this budget.
The suite checks vitality, visual drift and weapon attachment on each tick.

Unknown failures use a stable case ID or a fingerprint of the subsystem,
rule and scenario. A replayable discovery stores its validated inputs inside
the issue index. The discovery group executes those inputs even on later
seeds and after verification. Replay in a new context checks that the same
rule fails. A failed first attempt stays visible after a successful retry.
A passing one-off retry does not become required coverage. A failed focused
reproduction remains linked and must run again.

One symptom can have several distinct input sequences. The index retains
the first trace under `regression` and any others under `additionalRegressions`.
The seed is excluded from identity. Timings, keys, viewport, fixture, backend
and assertion are part of identity. Each retained sequence needs its own
confirmation and matching passing replay. Missing or substituted inputs
block verification.

Run `VANTA_CASE=feedback-loop npm run test:browser` to see input loss injected
only in isolated browser contexts. The test checks detection, persistence,
fresh replay, blocked and missing evidence, verification and recurrence under
one ID. The temporary issue index and browser saves are separate from yours.

Use [player-regression-report.template.json](./player-regression-report.template.json)
for a report. Required intake fields are expected behavior, actual behavior,
room and inputs; optional sanitized evidence is preserved. Unreproduced or
malformed reports remain visible as triage cases rather than being discarded.

## Historical defect coverage

| Historical defect | Executable coverage |
| --- | --- |
| WASM motion / hit boundary | `tests/unit/wasm-core.test.mjs` |
| GLB fallback combat lockout | browser / fallback |
| Sword direction and hand attachment | browser / combat |
| Gap respawn inside a pit | browser / traversal |
| Map pause advancing simulation | browser / pause |
| Malformed primary with valid backup | browser / saves |
| Inconsistent victory, rewards and backup rotation after falling | browser / review and unit / review |
| WebGL unavailable at startup | browser / review |
| Unsafe jump advice or unearned practice success | browser / review and guide |
| Distinct reproductions and transient retries | unit / review |
| Unrecoverable save bytes | browser / saves |
| Stale same-campaign tab overwrite | browser / saves + issue index |
| Full storage, failed checkpoint rotation and retry | browser / expansion |
| Bell reachable without a clapper and patrols over voids | browser / expansion |
| Briar Chapel map position and saved Thorn Mantle | browser / swordplay |
| Wall kicks, Gale Dash, Echo arches and the drained basin | browser / routes and unit / routes |
| About the Developer, decoded avatar and profile link | browser / guide |
| Warden telegraph overwrite | browser / telegraphs |
| Harrier firing after the player crosses behind it | unit / keepers and browser / routes |
| Counter prompt shown outside sword range or during recovery | browser / telegraphs and guide |
| Wall-kick cue shown before the top grip is secure | browser / routes |
| v2/v1 save migration erasing route abilities | unit / review and browser / saves |
| Narrow viewport HUD mounting | browser / responsive |
| Health DOM churn | performance / rendering |
| GPU resource growth across room batches | performance / resources |

The backend contract records the known zero-distance discrepancy: shipped WASM
considers distance `0` hittable for either facing, while the JavaScript
fallback currently rejects zero distance when facing is `-1`. The unit test keeps
that explicit rather than silently normalizing behavior.

## Checking the new routes

Run `VANTA_CASE=routes npm run test:browser`. The browser places the player at
the start of each route and uses regular combat controls against the Chain
Smith and Harrier at full health. Each fight starts in a separate campaign.
After Continue, the checks use touch controls for the wall kicks, air dash
and passage buttons. The reservoir case starts with Echo Step, visits both
ends of each Echo arch, turns the valve and reloads before walking across
all five former pits. The original campaign run still uses ordinary inputs
from the opening to the ending.

## Adding a regression

Add a focused executable case using `withCampaign()` and read-only state from
`window.__vantaTest.state()`. Targeted fixtures may use the existing test
seams, but campaign smoke must use ordinary keyboard input. Do not copy physics
or AI into tests. Add a failing reproduction before an authorized product fix;
keep the reproduction after the fix as a neighboring regression.

## Keyboard replay

Version 2 records the tick number of every press, release or key-down.
The manual clock advances the same 120 Hz simulation used by live play.
The campaign driver starts at Begin Descent, uses the current room and
combat state to choose input, and stops after 12 simulated seconds without
progress or 36,000 ticks in total. Passing requires Echo Step, the bell,
the Warden, victory in room 23 and no deaths. The replay uses only the
recorded keys. The driver never runs during replay.

A standalone movement trace can be saved and passed to `npm run test:replay -- file.json`.

Current save writes use `echoes-vanta-save-v3` and its backup. Valid v2 and v1
records are migrated in memory and rewritten into v3 on Continue; the old v2
bytes remain available as a recovery reference and cannot overwrite a valid v3
campaign. The performance group fails if the observed frame-time p95 exceeds
500 ms or any frame exceeds 1,000 ms on the regression host. These are hard
regression ceilings, not a claim that the game targets those frame times.

```json
{
  "version": 2,
  "seed": "movement-example",
  "viewport": {"width": 1280, "height": 720},
  "environment": {"backend": "C++ WASM", "fixedStepHz": 120},
  "fixture": {"roomIndex": 0, "x": -1.2, "face": 1},
  "ticks": 36,
  "assertion": {"kind": "movement", "expected": true},
  "events": [
    {"tick": 0, "kind": "down", "key": "d"},
    {"tick": 24, "kind": "up", "key": "d"}
  ]
}
```

Version 1 campaign traces convert elapsed milliseconds to the nearest tick.
The original wall-clock scheduling cannot be reconstructed exactly.
Use `VANTA_CASE=artwork npm run test:browser` for platform and sprite geometry
across all 24 rooms and four viewport sizes.
