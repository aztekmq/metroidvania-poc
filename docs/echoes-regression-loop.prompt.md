---
name: echoes-regression-loop
description: Extend Echoes of Vanta's existing regression suite to discover new bugs, replay them, and verify fixes across consecutive runs.
agent: agent
---

# Make every regression run improve the next one

Implement and verify this feedback loop in the open Echoes of Vanta repository. Extend the existing suite in place. If this is a later invocation, first review new findings and promote confirmed bugs that still lack coverage. Preserve previous requirements, tests, commands and unrelated edits.

Read repository instructions, Git status, `docs/echoes-regression.prompt.md`, `docs/regression-testing.md`, `package.json`, and the current test code. Check for changes since this prompt was written. Treat filenames and observations below as leads to verify. Work locally with the shipping simulation, synthetic data, isolated browser contexts and a test-owned loopback server. Leave the player's profile, saves, port 4173, and other running processes alone. Do not change gameplay or save behavior without an explicit request. Do not commit, push or publish.

## 1. Give each run its own evidence

- Inspect `tests/run-all.mjs` and `tests/support/report.mjs`. Reading the shared `test-results/latest.json` after each child can count an earlier group's results again. Give each run a unique ID and each required group a fresh report path under `test-results/runs/<run-id>/`. Include actual Node unit results. Validate run ID, group, unique case IDs, completion and child exit status before aggregation.
- A missing, stale, duplicate, malformed, empty or interrupted required report must visibly fail or block the run. Continue independent groups. Produce one final aggregate and update the latest report atomically. Preserve individual histories. Never let a partial, watch, replay or negative-control run replace the full comparison baseline.
- Record version, working-tree changes, test manifest, environment, backend, seed and coverage. Compare with the previous comparable full run, including failures, and the last known passing reference when available. Keep open findings across branches and environments distinguishable. Show first runs as baseline collection. Flag removed tests and coverage drops.

## 2. Search for new bugs on every full run

Keep `npm run test:all` as the single entry point. It must run known tests, replay outstanding cases, and run a bounded discovery pass even when all known checks pass. Add `npm run test:discover` for focused exploration and a documented seed override. Run a small deterministic subset during quick or watch cycles. Require no AI service at runtime.

- Combine fixed boundary cases with a rotating, recorded seed. Give changed code and previously fragile mechanics extra trials. Include untouched areas on a rotation. Log which inputs and scenarios were actually new. Cap work by scenario and tick counts and use a wall-clock safety timeout. Report exhausted or missed coverage honestly.
- Vary takeoff by a tick on either side of landing boundaries, reverse over gaps, change moving-platform phase, keep a direction held across respawn, and combine movement with pause or focus loss. Vary combat timing, model failures, WASM versus JavaScript, pickup order, interrupted saves and two-tab write order. Exercise the same production paths as real players.
- Use independent checks for impossible states, such as death on solid ground without another damage source, death granting progression, duplicate pickups, lost earned rewards, stale checkpoints, permanently disabled attacks, movement during pause or divergent backend outcomes. Check outcomes after damage and respawn processing. A changed screenshot, unusual result or timing difference alone is a lead until verified.
- Accept player-reported bugs through a simple local intake template with expected and actual behavior, room, build, inputs and optional sanitized evidence. Feed these into the same triage process. Keep unreproduced reports visible.

## 3. Remember and replay findings

Maintain a persistent local issue index outside the replaceable latest report. Give each symptom a stable ID based on the violated rule, relevant subsystem and scenario. Keep seeds, run IDs and timestamps as evidence rather than identity. Link duplicates without discarding distinct failure modes. Include severity, first and last seen, occurrence count, environment, expected and observed state, linked tests and current status.

- Capture the first failing tick, preconditions, room, synthetic save, viewport, backend, exact input events and relevant diagnostics before teardown. For suitable failures, shorten the trace while preserving the same violation. Retain the original too. Keep evidence for open issues through cleanup.
- Inspect `tests/browser/run.mjs` and `tests/replay.mjs`. Write a real per-failure trace before showing a replay command. Restore the correct initial fixture, replay using simulation ticks when supported and re-evaluate the violated assertion. Printing final state alone is insufficient. A missing trace, unsupported format or mismatched environment must give a clear error. Supply a focused test command for failures that cannot use a keyboard trace.
- Reproduce each candidate in a fresh isolated session. Track intermittent failures, harness problems and infrastructure blocks separately. Keep the first failed result even if a retry passes. Confirmed reproducible failures should be queued automatically as validated data fixtures for the next run. Never execute generated source from a trace.

## 4. Turn discoveries into permanent protection

The ordinary runner must save, deduplicate and replay evidence without rewriting tracked code. During each VS Code agent review, read the queue and player reports. For every confirmed product bug, add or link a minimal permanent executable test with its issue ID. Include nearby cases and a valid control to detect an overcorrection. Make these tests discoverable on a clean checkout without relying on ignored local history. If a general test already covers the defect, preserve its minimal triggering fixture instead of duplicating the test.

Demonstrate the failure on an affected build when available. Keep the test active. After an authorized fix, rerun the original reproduction, its neighboring cases and the complete suite. Mark the specific bug verified only when the reproduction and linked tests genuinely ran and passed. Report overall suite health separately. A missing, skipped or blocked test cannot close an issue. Reopen a recurrence under the same ID. Never weaken assertions, silently update expected behavior, erase adverse history or auto-approve visual changes.

For example, if a jump from 0.90 units succeeds but an earlier jump clears Bell Balcony and kills the player on landing, keep both jump timings, a real miss, and a midair reversal as permanent cases. The next discovery pass should probe neighboring ticks.

## 5. Prove the loop works

Run an isolated, repeatable demonstration with a temporary injected fault and its own history. No changes to the player's game or real results are needed.

1. Establish a passing control and introduce a new failure detected by discovery.
2. Rerun with different exploration inputs. Show the saved case replaying and the same ID marked still failing, without a duplicate issue.
3. Block its test once. Prove the issue stays open. Remove the fault and show the retained regression passing.
4. Reintroduce the fault. Prove the same issue reopens. Remove the fault, leave the workspace clean of injected changes and rerun the real suite.
5. Test stale-report rejection, missing groups, invalid traces and interrupted runs. Verify a reported replay command actually executes its assertion.

Update the documentation and terminal, Markdown and JSON reports. After each full run, show new issues, still failing, verified fixes, reopened, intermittent, blocked or untested, and confirmed bugs awaiting permanent tests. Include changes in coverage, actionable replay commands, and the next investigation by severity. Clearly label newly observed failures when their introduction date is unknown. Required failures and missing required evidence must return nonzero.

Finish by reporting actual commands, exit codes, changed files, demonstration evidence and unresolved findings. Distinguish automated work performed every run from agent work performed during review. Leave me one routine command, `npm run test:all`.
