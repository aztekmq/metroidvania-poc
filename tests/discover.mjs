import {readdir} from 'node:fs/promises';
import path from 'node:path';
import {launchBrowser, openCampaign} from './support/browser-fixtures.mjs';
import {startStaticServer} from './support/static-server.mjs';
import {makeReport, OUTPUT, readJson, reportContext, ROOT, writeReport} from './support/report.mjs';
import {issueIdFor, loadIssueIndex, regressionCases, updateIssueIndex} from './support/issues.mjs';
import {explorationPlan, gapTrace} from './support/scenarios.mjs';
import {probe, replayCase, replayFresh} from './support/discovery.mjs';

const context = reportContext();
const {seed} = context;
const cases = [];
const coverage = {bounded: true, scenarioCap: 14, scenarios: [], replayedTraces: 0};
const index = await loadIssueIndex();
const queue = regressionCases(index);
const passedCurrentTraces = [];
const linked = new Set(index.issues.flatMap(issue=>issue.linkedTests));
const full = context.kind === 'full';

function traceKey(trace) {
  return JSON.stringify(trace, (_, value) => value && typeof value === 'object' && !Array.isArray(value)
    ? Object.fromEntries(Object.keys(value).sort().map(key => [key, value[key]]))
    : value);
}

async function readOptionalJson(filePath) {
  try { return await readJson(filePath); } catch { return null; }
}

if (full) {
  const browserReport = await readOptionalJson(path.join(context.outputDir, 'browser.json'));
  if (browserReport?.runId === context.runId && browserReport.complete) {
    for (const item of browserReport.cases) {
      if (!item.details?.tracePath) continue;
      const issueId = issueIdFor(item);
      // Replay the current campaign inputs even on a successful playthrough.
      const test = {caseId: `replay.${item.caseId}`, group: 'replay', name: `replay ${item.caseId}`, issueId};
      // A trace captured only on failure may disappear when the source
      // passes. Its permanent reproduction is queued from the index above.
      test.dynamic = item.caseId !== 'campaign.traversal.ordinary-input-stalls' && !linked.has(test.caseId);
      const trace = await readOptionalJson(path.resolve(ROOT, item.details.tracePath));
      if (trace) {
        if (item.status === 'pass') passedCurrentTraces.push({caseId: item.caseId, trace});
        queue.push({...test, trace});
      }
      else cases.push({...test, status: 'blocked', message: `missing trace: ${item.details.tracePath}`});
    }
  }
}

let browser;
let server;
let timeout;
try {
  browser = await launchBrowser();
  server = await startStaticServer();
  const replay = trace => replayFresh(browser, server, trace);
  // Closing the browser also interrupts pending evaluations if a driver hangs.
  timeout = setTimeout(() => { void browser.close(); }, 120000);
  for (const test of queue) {
    const currentPass = passedCurrentTraces.find(item => traceKey(item.trace) === traceKey(test.trace));
    if (currentPass) {
      cases.push({...test, status: 'pass', message: `identical trace already passed as ${currentPass.caseId}`,
        details: {trace: test.trace, reusedCaseId: currentPass.caseId, replayAttempts: 0}});
      coverage.replayedTraces++;
      continue;
    }
    const item = await replayCase(test, replay);
    cases.push(item);
    if (item.status !== 'blocked') coverage.replayedTraces++;
  }

  const session = await openCampaign(browser, server, {manualTicks: true});
  try {
    const gaps = await session.page.evaluate(() => window.__vantaTest.campaign().gaps);
    const plan = explorationPlan(seed, gaps);
    for (const [index, spec] of plan.entries()) {
      try {
        const trace = spec.version ? spec : await gapTrace(session.page, spec.roomIndex, spec.face, spec.distance, {...spec, seed});
        const item = await probe(session.page, trace, replay);
        const scenario = {index, ...spec, events: trace.events, status: item.status, observedRoom: item.details.final.roomIndex};
        coverage.scenarios.push(scenario);
        if (item.status !== 'pass') cases.push({...item, caseId: `discovery.probe-${index}.${issueIdFor(item)}`});
      } catch (error) {
        cases.push({group: 'infrastructure', name: `discovery probe ${index}`, status: 'blocked', message: error.message, details: {spec}});
      }
    }
    for (const [name, combat, count] of [
      ['seeded boundary and impossible-state probes', false, 12],
      ['rotating directional combat probes', true, 2]
    ]) {
      const scenarios = coverage.scenarios.filter(item => (item.assertion?.kind === 'attack-hit') === combat);
      const complete = scenarios.length === count && scenarios.every(item => item.status === 'pass');
      cases.push({group: 'discovery', name, status: complete ? 'pass' : 'blocked',
        message: complete ? undefined : 'See individual failed or blocked probes', details: {seed, scenarioCount: scenarios.length, scenarios}});
    }
  } finally {
    await session.close();
  }
} catch (error) {
  cases.push({group: 'infrastructure', name: 'discovery session', status: 'blocked', message: error.message});
} finally {
  clearTimeout(timeout);
  await browser?.close();
  await server?.close();
}

const playerReportDir = path.join(OUTPUT, 'player-reports');
try {
  for (const name of await readdir(playerReportDir)) {
    if (!name.endsWith('.json')) continue;
    const file = path.join(playerReportDir, name);
    const report = await readOptionalJson(file);
    const missing = ['expected', 'actual', 'room', 'inputs'].filter(field => report?.[field] === undefined);
    cases.push({
      group: 'player-report', name: report?.reportId || name, status: 'blocked',
      subsystem: report?.subsystem, scenario: report?.scenario,
      expected: report?.expected, actual: report?.actual,
      message: !report ? 'invalid JSON intake report' : missing.length ? `missing intake fields: ${missing.join(', ')}` : 'unreproduced player report queued for triage',
      details: {reportPath: path.relative(ROOT, file), evidence: report?.evidence || null}
    });
  }
} catch (error) {
  if (error.code !== 'ENOENT') cases.push({group: 'infrastructure', name: 'player report intake', status: 'blocked', message: error.message});
}
coverage.playerReportsScanned = cases.filter(item => item.group === 'player-report').length;
const {report} = await writeReport(makeReport(cases, {reportGroup: 'discovery', kind: 'discovery', seed, coverage}));
if (!full) await updateIssueIndex(report.cases, {runId: report.runId, seed, timestamp: new Date(report.timestamp).toISOString(), environment: report.environment});
console.log(`Discovery seed ${seed}, ${coverage.scenarios.length}/${coverage.scenarioCap} explored, ${coverage.replayedTraces} replayed`);
for (const item of report.cases) console.log(`${item.status} ${item.caseId} ${item.message || ''}`);
process.exitCode = report.ok ? 0 : 1;
