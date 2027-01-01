import assert from 'node:assert/strict';
import test from 'node:test';
import {makeReport, validateReport, validRunId} from '../support/report.mjs';

test('full-run reports have stable unique case IDs and validate their exit status', () => {
  const report = makeReport([
    {group: 'unit', name: 'control', status: 'pass'}
  ], {reportGroup: 'unit', kind: 'full', runId: 'full-20270101-1234'});
  assert.equal(validRunId(report.runId), true);
  assert.deepEqual(validateReport(report, {runId: report.runId, reportGroup: 'unit', childExitCode: 0}), {ok: true, errors: []});
});

test('duplicate case IDs are rejected before aggregation', () => {
  assert.throws(() => makeReport([
    {caseId: 'same.case', group: 'unit', name: 'one', status: 'pass'},
    {caseId: 'same.case', group: 'unit', name: 'two', status: 'pass'}
  ], {reportGroup: 'unit', kind: 'full', runId: 'full-20270101-1234'}), /duplicate case ids/);
});

test('only an observed pass resolves a case, skipped and removed coverage stays visible', async () => {
  const {compareRuns, parseTap} = await import('../support/report.mjs');
  const previous = {runId: 'first', cases: ['missing', 'blocked', 'fixed'].map(caseId => ({caseId, status: 'fail'}))};
  const comparison = compareRuns(previous, [{caseId: 'blocked', status: 'blocked'}, {caseId: 'fixed', status: 'pass'}]);
  assert.deepEqual(comparison.resolvedCases, ['fixed']);
  assert.deepEqual(comparison.removedTests, ['missing']);
  assert.equal(comparison.coverageDrop, true);
  assert.deepEqual(parseTap('ok 1 - missing # SKIP\nnot ok 2 - later # TODO\nok 3 - good', 0).map(item => item.status), ['blocked', 'blocked', 'pass']);
  assert.equal(validateReport(null).ok, false);
  assert.equal(validateReport({cases: {}}).ok, false);
});

test('the same discovery seed repeats the inputs and a new seed changes them', async () => {
  const {explorationPlan} = await import('../support/scenarios.mjs');
  const rooms = Array.from({length: 24}, (_, i) => i < 19 ? [{}] : []);
  const plan = explorationPlan('test-1', rooms);
  assert.deepEqual(plan, explorationPlan('test-1', rooms));
  assert.equal(plan.length, 14);
  assert.notDeepEqual(plan.slice(0, 6), explorationPlan('test-2', rooms).slice(0, 6));
  assert.notDeepEqual(plan.slice(6).map(item => item.events), explorationPlan('test-2', rooms).slice(6).map(item => item.events));
});
