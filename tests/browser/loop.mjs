import assert from 'node:assert/strict';
import {mkdtemp, rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {openCampaign} from '../support/browser-fixtures.mjs';
import {issueIdFor, loadIssueIndex, regressionCases, updateIssueIndex} from '../support/issues.mjs';
import {probe, replayCase, replayFresh} from '../support/discovery.mjs';
import {createTrace, runTrace} from '../support/trace.mjs';

// Drop one direction before the game can handle it. This fault is confined
// to isolated page contexts, and is never written into a trace or game file.
function dropMovement() {
  window.addEventListener('keydown', event => {
    if (window.dropRight !== false && event.key === 'd') event.stopImmediatePropagation();
  }, true);
}

export async function verifyLoop(browser, server) {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'vanta-feedback-'));
  const indexPath = path.join(dir, 'index.json');
  const history = [];
  const trace = createTrace({
    seed: 'control', kind: 'movement', fixture: {roomIndex: 0, x: -1.2, face: 1},
    events: [{tick: 0, kind: 'down', key: 'd'}, {tick: 24, kind: 'up', key: 'd'}], ticks: 36
  });
  const session = await openCampaign(browser, server, {manualTicks: true, initScript: dropMovement});
  try {
    await session.page.evaluate(() => { window.dropRight = false; });
    assert.equal((await runTrace(session.page, trace)).status, 'pass');
    await session.page.evaluate(() => { window.dropRight = true; });
    const failure = await probe(session.page, trace, data => replayFresh(browser, server, data, {initScript: dropMovement}));
    assert.equal(failure.status, 'fail');
    assert.equal(failure.details.confirmation, 'reproduced');
    assert.equal(failure.issueId, undefined);
    const id = issueIdFor(failure);
    const record = async (stage, cases) => {
      const result = await updateIssueIndex(cases, {kind: 'full', runId: `demo-${stage}`, seed: stage}, {indexPath});
      assert.equal(result.index.issues.length, 1);
      const [issue] = result.index.issues;
      assert.equal(issue.id, id);
      history.push({stage, status: issue.status, count: issue.occurrenceCount});
      return result;
    };
    assert.deepEqual((await record('unknown', [failure])).changes.new, [id]);
    const check = async replay => {
      const queue = regressionCases(await loadIssueIndex(indexPath));
      assert.equal(queue.length, 1);
      return replayCase(queue[0], replay);
    };
    const broken = data => runTrace(session.page, data);
    const retry = await check(broken);
    assert.equal(retry.status, 'fail');
    assert.deepEqual((await record('replay', [retry])).changes.stillFailing, [id]);
    const blocked = await check(() => { throw new Error('temporary browser outage'); });
    assert.equal(blocked.status, 'blocked');
    assert.deepEqual((await record('blocked', [blocked])).open, [id]);
    assert.deepEqual((await record('absent', [])).missing, [retry.caseId]);
    const fixed = await check(data => replayFresh(browser, server, data));
    assert.equal(fixed.status, 'pass');
    assert.deepEqual((await record('fixed', [fixed])).changes.verified, [id]);
    const recurrence = await record('recurrence', [await check(broken)]);
    assert.deepEqual(recurrence.changes.reopened, [id]);
    assert.equal(recurrence.index.issues[0].occurrenceCount, 3);
    return {id, history, replayCaseId: retry.caseId};
  } finally {
    await session.close();
    await rm(dir, {recursive: true, force: true});
  }
}
