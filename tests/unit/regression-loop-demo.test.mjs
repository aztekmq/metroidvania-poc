import assert from 'node:assert/strict';
import {mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {makeReport, validateReport} from '../support/report.mjs';
import {loadIssueIndex, updateIssueIndex, regressionCases, issueIdFor} from '../support/issues.mjs';
import {createTrace, validateTrace} from '../support/trace.mjs';

test('loop demo preserves one issue ID through fail, block, pass and recurrence', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'vanta-loop-demo-'));
  const indexPath = path.join(directory, 'issues.json');
  try {
    const issueId = 'demo.injected-fault.stable-id';
    const failure = {caseId: issueId, group: 'demo', name: 'temporary injected fault', status: 'fail', message: 'injected failure'};
    const first = await updateIssueIndex([failure], {runId: 'full-20270101-demo-01', timestamp: '2027-01-01T00:00:00.000Z'}, {indexPath});
    assert.equal(first.index.issues[0].id, issueId);
    assert.equal(first.index.issues[0].occurrenceCount, 1);

    const blocked = await updateIssueIndex([{...failure, status: 'blocked', message: 'blocked once'}], {runId: 'full-20270101-demo-02', timestamp: '2027-01-01T00:01:00.000Z'}, {indexPath});
    assert.equal(blocked.index.issues[0].id, issueId);
    assert.equal(blocked.index.issues[0].status, 'open');
    assert.equal(blocked.index.issues[0].occurrenceCount, 1);

    const passingControl = await updateIssueIndex([{...failure, status: 'pass'}], {runId: 'full-20270101-demo-03', timestamp: '2027-01-01T00:02:00.000Z'}, {indexPath});
    assert.equal(passingControl.index.issues[0].status, 'open', 'a passing retry must not auto-close a finding');

    const verified = await updateIssueIndex([{...failure, status: 'pass'}], {kind: 'full', runId: 'full-fixed'}, {indexPath});
    assert.deepEqual(verified.changes.verified, [issueId]);
    const reopened = await updateIssueIndex([failure], {runId: 'full-20270101-demo-04', timestamp: '2027-01-01T00:03:00.000Z'}, {indexPath});
    assert.deepEqual(reopened.changes.reopened, [issueId]);
    assert.equal(reopened.index.issues[0].id, issueId);
    assert.equal(reopened.index.issues[0].occurrenceCount, 2);
    assert.match(await readFile(indexPath, 'utf8'), /demo\.injected-fault\.stable-id/);
  } finally {
    await rm(directory, {recursive: true, force: true});
  }
});

test('full-run validation rejects stale, incomplete and malformed evidence', () => {
  const report = makeReport([{group: 'demo', name: 'control', status: 'pass'}], {reportGroup: 'demo', kind: 'full', runId: 'full-20270101-demo-01'});
  assert.equal(validateReport(report, {runId: report.runId, reportGroup: 'demo', childExitCode: 0}).ok, true);
  assert.equal(validateReport(report, {runId: 'full-20270101-demo-02', reportGroup: 'demo', childExitCode: 0}).ok, false);
  assert.equal(validateReport({...report, complete: false}, {runId: report.runId, reportGroup: 'demo', childExitCode: 0}).ok, false);
  assert.equal(validateReport({...report, cases: [], caseIds: []}, {runId: report.runId, reportGroup: 'demo', childExitCode: 0}).ok, false);
});

test('replay rejects an unsupported trace before opening a browser', () => {
  assert.throws(() => validateTrace({version: 99, events: []}), /unsupported trace version/);
  assert.throws(() => validateTrace({version: 1, events: [{atMs: 10, kind: 'up', key: 'd'}, {atMs: 9, kind: 'down', key: 'a'}]}), /non-monotonic/);
});

test('an unknown discovery becomes a standalone regression independent of the seed and run reports', async t => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'vanta-unknown-'));
  t.after(() => rm(directory, {recursive: true, force: true}));
  const indexPath = path.join(directory, 'issues.json');
  const trace = createTrace({seed: 'first', kind: 'movement', fixture: {roomIndex: 9, x: 0, face: 1},
    ticks: 50, events: [{tick: 1, kind: 'down', key: 'd'}]});
  const failure = {group: 'discovery', dynamic: true, name: 'movement', rule: 'movement', scenario: 'room 9 right',
    status: 'fail', details: {trace, confirmation: 'reproduced'}};
  const update = (runId, cases) => updateIssueIndex(cases, {kind: 'full', runId}, {indexPath});
  const first = await update('one', [failure, failure]);
  const [id] = first.changes.new;
  assert.ok(id);
  assert.equal(first.index.issues[0].occurrenceCount, 1);
  const queue = regressionCases(await loadIssueIndex(indexPath));
  assert.equal(queue.length, 1);
  assert.deepEqual(queue[0].trace, trace);
  const again = await update('two', [{...failure, caseId: 'random-slot-8', details: {trace: {...trace, seed: 'second'}}}]);
  assert.deepEqual(again.changes.stillFailing, [id]);
  assert.equal(again.index.issues.length, 1);
  assert.notEqual(issueIdFor({...failure, rule: 'death'}), id);
  assert.notEqual(issueIdFor({...failure, scenario: 'room 9 left'}), id);
  assert.deepEqual((await update('absent', [])).missing, [queue[0].caseId]);
  assert.deepEqual((await update('skip', [{...queue[0], status: 'blocked'}])).open, [id]);
  const passed = {...queue[0], status: 'pass'};
  assert.deepEqual((await update('fixed', [passed])).changes.verified, [id]);
  assert.equal(regressionCases(await loadIssueIndex(indexPath)).length, 1);
  const recurrence = await update('broken', [{...queue[0], status: 'fail', details: {trace, rule: 'movement'}}]);
  assert.deepEqual(recurrence.changes.reopened, [id]);
  assert.equal(recurrence.index.issues[0].occurrenceCount, 3);
  await writeFile(indexPath, '{invalid');
  await assert.rejects(update('invalid', []), SyntaxError);
  assert.equal(await readFile(indexPath, 'utf8'), '{invalid');
});

test('traces require an executable assertion and bounded tick-ordered inputs', () => {
  const trace = createTrace({kind: 'campaign-complete', seed: 'control', ticks: 40, events: [{tick: 0, kind: 'down', key: 'a'}]});
  assert.equal(validateTrace(trace), trace);
  for (const bad of [{assertion: null}, {assertion: {kind: 'unsupported'}}, {ticks: 0}, {ticks: 40000},
    {events: [{tick: 41, kind: 'press', key: 'j'}]}, {environment: {backend: 'unknown'}}, {fixture: {roomIndex: 23}}]) {
    assert.throws(() => validateTrace({...trace, ...bad}));
  }
});
