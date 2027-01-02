import {validateTrace} from './trace.mjs';
import {createHash} from 'node:crypto';
import {mkdir, readFile, rename, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
export const ISSUE_INDEX_PATH = process.env.VANTA_ISSUE_INDEX || path.join(ROOT, 'tests/fixtures/regression-issues.json');

const KNOWN_IDS = new Map([
  ['save.same-campaign.stale-tab-overwrite', {
    severity: 'P0',
    rule: 'newer same-campaign checkpoints are not overwritten by stale tabs',
    subsystem: 'save',
    scenario: 'two tabs write different room checkpoints'
  }],
  ['campaign.traversal.ordinary-input-stalls', {
    severity: 'P1',
    rule: 'ordinary player inputs reach the first meaningful campaign milestone',
    subsystem: 'campaign traversal',
    scenario: 'fresh campaign with timed movement, jumps, attacks and dash'
  }],
  ['traversal.gap-respawn.safe-footing', {
    severity: 'P1',
    rule: 'failed jumps respawn on usable safe footing',
    subsystem: 'traversal',
    scenario: 'gap fall and respawn under browser timing variance'
  }]
]);

const CASE_ISSUES = new Map([
  ['browser.traversal.failed-jumps-respawn-on-usable-safe-footing', 'traversal.gap-respawn.safe-footing']
]);

function hash(value) {
  return createHash('sha1').update(String(value)).digest('hex').slice(0, 12);
}

async function atomicWrite(filePath, contents) {
  await mkdir(path.dirname(filePath), {recursive: true});
  const tempPath = `${filePath}.tmp-${process.pid}-${Math.random().toString(36).slice(2)}`;
  await writeFile(tempPath, contents);
  await rename(tempPath, filePath);
}

export async function loadIssueIndex(indexPath = ISSUE_INDEX_PATH) {
  try {
    const parsed = JSON.parse(await readFile(indexPath, 'utf8'));
    if (parsed.schemaVersion !== 1 || !Array.isArray(parsed.issues)) throw new Error('invalid issue index schema');
    return parsed;
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return {schemaVersion: 1, issues: []};
  }
}

export function issueIdFor(item) {
  if (item.issueId) return item.issueId;
  if (CASE_ISSUES.has(item.caseId)) return CASE_ISSUES.get(item.caseId);
  if (item.group === 'player-report') return `player.${hash(`${item.subsystem || 'unknown'}:${item.scenario || item.name}`)}`;
  if (item.caseId && !item.dynamic) return item.caseId;
  // Identity describes the violation, not which run, random offset or tick hit it.
  const symptom = [item.subsystem || item.group, item.rule || item.expected || item.name, item.scenario || item.caseId || item.name];
  return `discovered.${hash(JSON.stringify(symptom))}`;
}

function observedState(item) {
  const details = item.details?.final || item.details || {};
  const safe = {};
  for (const key of ['roomIndex', 'roomEntrySide', 'controllerX', 'controllerVisualDrift', 'weaponHandSeparation', 'backend', 'deaths', 'attacks', 'message']) {
    if (details[key] !== undefined) safe[key] = details[key];
  }
  return safe;
}

function focusedCommand(item) {
  if (item.details?.replayCommand) return item.details.replayCommand;
  if (item.group === 'unit') return 'npm test';
  if (item.group === 'discovery') return 'npm run test:discover';
  if (item.caseId?.startsWith('performance.')) return 'npm run test:perf';
  if (item.caseId?.startsWith('browser.')) return `VANTA_CASE=${item.caseId} npm run test:browser`;
  return 'npm run test:all';
}

// Version one indexes stored the first trace under "regression". Keep that
// case ID stable and retain every different input stream alongside it.
function reproductions(issue) {
  return [issue.regression,...(issue.additionalRegressions || [])].filter(record=>record?.trace);
}

function fingerprint(trace) {
  const {seed, ...replay} = validateTrace(trace);
  const canonical = JSON.stringify(replay, (_, value) =>
    value && typeof value === 'object' && !Array.isArray(value)
      ? Object.fromEntries(Object.keys(value).sort().map(key=>[key,value[key]]))
      : value);
  return hash(canonical);
}

export function regressionCases(index) {
  return index.issues.flatMap(issue => reproductions(issue).map(record => ({
    caseId: record.caseId, issueId: issue.id, group:'replay',
    name: 'retained regression for ' + issue.id, trace:record.trace, rule:record.rule
  })));
}

function keepRegression(issue, item) {
  const details = item.details || {};
  const linked = new Set(issue.linkedTests);
  if (item.caseId && !item.dynamic) linked.add(item.caseId);
  const input = details.trace || item.trace;
  if (input) {
    try {
      const trace = validateTrace(input);
      const key = fingerprint(trace);
      let record = reproductions(issue).find(entry => fingerprint(entry.trace) === key);
      if (!record) {
        const first = !issue.regression?.trace;
        record = {
          caseId:first ? 'regression.' + issue.id : 'regression.' + key + '.' + issue.id,
          trace, rule:item.rule || details.rule || trace.assertion.kind, confirmed:false
        };
        if (first) issue.regression = record;
        else (issue.additionalRegressions ??= []).push(record);
      }
      if (details.confirmation === 'reproduced' ||
          (item.caseId === record.caseId && details.rule === record.rule)) record.confirmed = true;
      linked.add(record.caseId);
      delete issue.traceError;
    } catch (error) {
      issue.traceError = error.message;
    }
  }
  if (!issue.regression && linked.size) issue.regression = {caseId: [...linked][0], kind:'linked'};
  issue.linkedTests = [...linked];
}

export async function updateIssueIndex(cases, runMeta = {}, options = {}) {
  const indexPath = options.indexPath || ISSUE_INDEX_PATH;
  const index = await loadIssueIndex(indexPath);
  const byId = new Map(index.issues.map(issue => [issue.id, issue]));
  const observations = [];
  const changes = {new: [], stillFailing: [], reopened: [], verified: [], blocked: [], untested: [], intermittent: [], awaitingRegression: []};
  const missing = new Set();
  const seen = new Set();
  const results = new Map();
  const retained = new Map(regressionCases(index).map(item=>[item.caseId,item.trace]));
  const now = runMeta.timestamp || new Date().toISOString();
  const runId = runMeta.runId || null;

  for (const item of cases) {
    if (item.historicalFromRunId) continue;
    const id = issueIdFor(item);
    const caseId = item.caseId || id;
    // A retry or duplicate can never erase adverse evidence in the same run.
    let status = item.status;
    if (status === 'pass' && retained.has(caseId)) {
      try {
        if (fingerprint(item.details?.trace || item.trace) !== fingerprint(retained.get(caseId))) status = 'mismatch';
      } catch { status = 'mismatch'; }
    }
    if (!results.has(caseId) || status !== 'pass') results.set(caseId,status);
    if (item.status !== 'fail' && item.group !== 'player-report') continue;
    let issue = byId.get(id);
    const known = KNOWN_IDS.get(id) || {};
    if (!issue) {
      issue = {
        id, severity: known.severity || item.severity || 'P2',
        rule: known.rule || item.rule || item.expected || item.name,
        subsystem: known.subsystem || item.subsystem || item.group,
        scenario: known.scenario || item.scenario || item.name,
        status: item.status === 'fail' ? 'open' : 'blocked',
        firstSeen: now, firstRunId: runId, occurrenceCount: 0, linkedTests: []
      };
      byId.set(id, issue);
      changes.new.push(id);
    } else if (!seen.has(id) && item.status === 'fail') {
      changes[issue.status === 'verified' ? 'reopened' : 'stillFailing'].push(id);
    }
    if (item.status === 'fail') {
      issue.status = 'open';
      keepRegression(issue, {...item, caseId});
    }
    if (!seen.has(id)) {
      if (!runId || issue.lastRunId !== runId) issue.occurrenceCount += 1;
      issue.lastSeen = now;
      issue.lastRunId = runId;
      issue.environment = runMeta.environment || issue.environment || {};
      issue.lastObserved = observedState(item);
      issue.expected = item.expected || issue.rule;
      issue.actual = item.actual || item.message || null;
      issue.evidence = {
        runId, timestamp: now, seed: item.details?.seed || runMeta.seed,
        tick: item.details?.tick, tracePath: item.details?.tracePath || null,
        replayCommand: focusedCommand(item)
      };
      if (item.details?.confirmation === 'intermittent') changes.intermittent.push(id);
    }
    observations.push({id, status: item.status, caseId});
    seen.add(id);
  }

  for (const issue of byId.values()) {
    const {id, linkedTests} = issue;
    const absent = linkedTests.filter(caseId => !results.has(caseId) || results.get(caseId) === 'mismatch');
    const unconfirmed = reproductions(issue).some(record => record.confirmed === false);
    const blocked = linkedTests.some(caseId => results.has(caseId) && !['fail', 'pass'].includes(results.get(caseId)));
    if (blocked || issue.status === 'blocked') changes.blocked.push(id);
    if (!linkedTests.length || issue.traceError || unconfirmed) changes.awaitingRegression.push(id);
    if (runMeta.kind !== 'full') continue;
    if (absent.length) {
      changes.untested.push(id);
      for (const caseId of absent) missing.add(caseId);
    }
    if (issue.status !== 'open' || seen.has(id) || !linkedTests.length || issue.traceError || !runId || issue.lastRunId === runId) continue;
    if (!linkedTests.every(caseId => results.get(caseId) === 'pass')) continue;
    if (unconfirmed) {
      changes.intermittent.push(id);
      continue;
    }
    issue.status = 'verified';
    issue.verifiedRunId = runId;
    issue.verifiedAt = now;
    changes.verified.push(id);
    observations.push({id, status: 'verified'});
  }
  index.updatedAt = now;
  index.issues = [...byId.values()].sort((a, b) => a.id.localeCompare(b.id));
  await atomicWrite(indexPath, `${JSON.stringify(index, null, 2)}\n`);
  return {
    index, observations, changes, missing: [...missing],
    open: index.issues.filter(issue => issue.status !== 'verified').map(issue => issue.id),
    verified: index.issues.filter(issue => issue.status === 'verified').map(issue => issue.id)
  };
}

export function summarizeIssueIndex(index) {
  return {
    total: index.issues.length,
    open: index.issues.filter(issue => issue.status === 'open').length,
    blocked: index.issues.filter(issue => issue.status === 'blocked').length,
    verified: index.issues.filter(issue => issue.status === 'verified').length,
    ids: index.issues.map(issue => issue.id)
  };
}
