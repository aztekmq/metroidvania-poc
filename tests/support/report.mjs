import {randomUUID} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {mkdir, readFile, rename, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

export const ROOT = fileURLToPath(new URL('../../', import.meta.url));
export const OUTPUT = path.resolve(process.env.VANTA_RESULTS_DIR || path.join(ROOT, 'test-results'));
const defaultSeed = randomUUID();
export const REPORT_SCHEMA = 2;

const slug = value => String(value || 'case')
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, '-')
  .replace(/^-+|-+$/g, '')
  .slice(0, 96) || 'case';

export function validRunId(runId) {
  return typeof runId === 'string' && /^[a-z0-9][a-z0-9-]{7,95}$/.test(runId);
}

export function createRunId() {
  const requested = process.env.VANTA_RUN_ID;
  if (requested && validRunId(requested)) return requested;
  const timestamp = new Date().toISOString().replace(/[-:.TZ]/g, '').toLowerCase();
  return `full-${timestamp}-${process.pid}`;
}

export function reportContext() {
  const kind = process.env.VANTA_RUN_KIND || 'standalone';
  const runId = process.env.VANTA_RUN_ID || null;
  const reportGroup = process.env.VANTA_GROUP || null;
  return {
    kind,
    runId,
    reportGroup,
    seed: process.env.VANTA_SEED || defaultSeed,
    outputDir: process.env.VANTA_REPORT_DIR || OUTPUT
  };
}

export function caseIdFor(item, reportGroup) {
  return item.caseId || item.issueId || `${slug(reportGroup || 'suite')}.${slug(item.group)}.${slug(item.name)}`;
}

function normalizeCases(cases, reportGroup) {
  return cases.map(item => ({
    ...item,
    caseId: caseIdFor(item, reportGroup),
    status: ['pass', 'fail', 'blocked'].includes(item.status) ? item.status : 'blocked'
  }));
}

export function currentCommit() {
  try { return execFileSync('git', ['rev-parse', '--short', 'HEAD'], {cwd: ROOT, encoding: 'utf8'}).trim(); }
  catch { return 'unknown'; }
}

export function workingTree() {
  try {
    return execFileSync('git', ['status', '--short'], {cwd: ROOT, encoding: 'utf8'})
      .split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  } catch { return []; }
}

export function makeReport(cases, extra = {}) {
  const context = reportContext();
  const reportGroup = extra.reportGroup || context.reportGroup || extra.group || null;
  const normalizedCases = normalizeCases(cases, reportGroup);
  const ids = normalizedCases.map(item => item.caseId);
  const duplicateIds = ids.filter((id, index) => ids.indexOf(id) !== index);
  if (duplicateIds.length) throw new Error(`duplicate case ids: ${[...new Set(duplicateIds)].join(', ')}`);
  const groups = [...new Set(normalizedCases.map(item => item.group))].map(name => {
    const items = normalizedCases.filter(item => item.group === name);
    return {
      name,
      pass: items.filter(item => item.status === 'pass').length,
      fail: items.filter(item => item.status === 'fail').length,
      blocked: items.filter(item => item.status === 'blocked').length
    };
  });
  const ok = normalizedCases.length > 0 && normalizedCases.every(item => item.status === 'pass');
  return {
    schemaVersion: REPORT_SCHEMA,
    runId: context.runId,
    kind: context.kind,
    reportGroup,
    complete: true,
    childExitCode: ok ? 0 : 1,
    commit: currentCommit(),
    runtime: `Node ${process.version}`,
    environment: {
      platform: process.platform,
      arch: process.arch,
      node: process.version
    },
    seed: context.seed,
    timestamp: Date.now(),
    ok,
    groups,
    caseIds: ids,
    cases: normalizedCases,
    ...extra,
    reportGroup,
    kind: extra.kind || context.kind,
    runId: extra.runId || context.runId
  };
}

export function validateReport(report, {runId = null, reportGroup = null, childExitCode = null} = {}) {
  const errors = [];
  if (!report || typeof report !== 'object') errors.push('report is not an object');
  if (report?.schemaVersion !== REPORT_SCHEMA) errors.push(`schemaVersion ${report?.schemaVersion ?? 'missing'} != ${REPORT_SCHEMA}`);
  if (!validRunId(report?.runId || 'standalone-0000000')) errors.push('invalid runId');
  if (runId && report?.runId !== runId) errors.push(`runId ${report?.runId} != ${runId}`);
  if (reportGroup && report?.reportGroup !== reportGroup) errors.push(`reportGroup ${report?.reportGroup} != ${reportGroup}`);
  if (report?.complete !== true) errors.push('report is incomplete');
  if (!Array.isArray(report?.cases) || report.cases.length === 0) errors.push('cases are missing or empty');
  const cases = Array.isArray(report?.cases) ? report.cases : [];
  if (cases.some(item => !['pass', 'fail', 'blocked'].includes(item?.status))) errors.push('invalid case status');
  const ids = cases.map(item => item?.caseId).filter(id => typeof id === 'string' && id.trim());
  if (ids.length !== (report?.cases?.length || 0)) errors.push('a case is missing caseId');
  if (new Set(ids).size !== ids.length) errors.push('duplicate caseId');
  if (Array.isArray(report?.caseIds) && JSON.stringify(report.caseIds) !== JSON.stringify(ids)) errors.push('caseIds manifest does not match cases');
  if (!Number.isInteger(report?.childExitCode) || report.childExitCode < 0) errors.push('childExitCode is missing or invalid');
  if (childExitCode !== null && report?.childExitCode !== childExitCode) errors.push(`childExitCode ${report?.childExitCode} != process exit ${childExitCode}`);
  if (report?.ok !== (cases.every(item => item?.status === 'pass') && cases.length > 0)) errors.push('ok does not match case statuses');
  if (report?.ok && report.childExitCode !== 0) errors.push('passing report has a failing exit code');
  return {ok: errors.length === 0, errors};
}

async function atomicWrite(filePath, contents) {
  await mkdir(path.dirname(filePath), {recursive: true});
  const tempPath = `${filePath}.tmp-${process.pid}-${Math.random().toString(36).slice(2)}`;
  await writeFile(tempPath, contents);
  await rename(tempPath, filePath);
}

function markdown(report) {
  const lines = [
    '# Echoes of Vanta Regression Report',
    '',
    `- Run: \`${report.runId || 'standalone'}\``,
    `- Kind: ${report.kind}`,
    `- Commit: \`${report.commit}\``,
    `- Runtime: ${report.runtime}`,
    `- Seed: \`${report.seed}\``,
    `- Generated: ${new Date(report.timestamp).toISOString()}`,
    `- Result: **${report.ok ? 'PASS' : 'FAIL'}**`,
    '',
    '## Groups',
    '',
    '| Group | Pass | Fail | Blocked |',
    '| --- | ---: | ---: | ---: |',
    ...report.groups.map(group => `| ${group.name} | ${group.pass} | ${group.fail} | ${group.blocked} |`),
    '',
    '## Cases',
    '',
    ...report.cases.map(item => `- **${item.status.toUpperCase()}** \`${item.caseId}\` ${item.group} / ${item.name}${item.message ? ` — ${item.message}` : ''}`),
    '',
    '## Replay',
    '',
    ...report.cases.filter(item => item.details?.replayCommand).map(item => `- \`${item.caseId}\` — \`${item.details.replayCommand}\``),
    report.replay || '',
    ...(report.issueSummary ? ['## Issue history', '', ...Object.entries(report.issueSummary.changes).map(([name, ids]) => `- ${name} — ${ids.join(', ') || 'none'}`), ''] : []),
    '',
    '## Evidence',
    ...(report.comparison?.removedTests?.length ? [`- Missing tests — ${report.comparison.removedTests.join(', ')}`] : []),
    '',
    report.comparison ? `- Compared with full run \`${report.comparison.previousRunId || 'none'}\`; new failures: ${report.comparison.newFailures?.length || 0}; resolved case IDs: ${report.comparison.resolvedCases?.length || 0}.` : '- This report does not have a full-run comparison.'
  ];
  return `${lines.join('\n')}\n`;
}

export async function writeReport(report, options = {}) {
  const context = reportContext();
  const outputDir = options.outputDir || context.outputDir;
  const reportGroup = report.reportGroup || context.reportGroup || 'suite';
  const defaultName = context.kind === 'full' ? `${reportGroup}.json` : `${slug(report.kind || reportGroup)}-latest.json`;
  const filename = options.filename || defaultName;
  const jsonPath = path.join(outputDir, filename);
  const markdownName = options.markdownFilename || filename.replace(/\.json$/i, '.md');

  const serializable = structuredClone(report);
  const traceDir = path.join(outputDir, 'traces');
  for (const item of serializable.cases || []) {
    const trace = item.details?.trace;
    if (!trace || item.details.tracePath) continue;
    const traceName = `${slug(item.caseId)}.json`;
    const tracePath = path.join(traceDir, traceName);
    await atomicWrite(tracePath, `${JSON.stringify(trace, null, 2)}\n`);
    item.details.tracePath = path.relative(ROOT, tracePath);
    item.details.replayCommand = `npm run test:replay -- ${item.details.tracePath}`;
  }
  await atomicWrite(jsonPath, `${JSON.stringify(serializable, null, 2)}\n`);
  await atomicWrite(path.join(outputDir, markdownName), markdown(serializable));
  return {jsonPath, markdownPath: path.join(outputDir, markdownName), report: serializable};
}

export async function readJson(filePath) {
  return JSON.parse(await readFile(filePath, 'utf8'));
}

function temporaryCase(item) {
  // Older reports did not flag one-off retries. An orphaned placeholder
  // should disappear too, unless the issue index still requires the case.
  return item.dynamic || (item.caseId.startsWith('replay.focused.') && item.status !== 'fail');
}

export function missingRequired(previous, cases, linkedMissing = []) {
  const current = new Set(cases.map(item=>item.caseId));
  const missing = new Set(linkedMissing);
  for (const item of previous?.cases || []) {
    if (current.has(item.caseId) || temporaryCase(item) || ['infrastructure','player-report'].includes(item.group)) continue;
    missing.add(item.caseId);
  }
  return missing;
}

export function compareRuns(previous, cases) {
  if (!previous) return {firstRun: true, previousRunId: null, newFailures: [], resolvedCases: [], addedTests: cases.map(item => item.caseId), removedTests: [], coverageDrop: false};
  const previousIds = new Set(previous.cases.filter(item=>!temporaryCase(item)).map(item=>item.caseId));
  const currentIds = new Set(cases.filter(item=>!temporaryCase(item) && item.group!=='coverage').map(item=>item.caseId));
  const previousFailures = new Set(previous.cases.filter(item => item.status !== 'pass').map(item => item.caseId));
  const passed = new Set(cases.filter(item => item.status === 'pass').map(item => item.caseId));
  const currentFailures = new Set(cases.filter(item => item.status !== 'pass').map(item => item.caseId));
  return {
    firstRun: false,
    previousRunId: previous.runId,
    newFailures: [...currentFailures].filter(id => !previousFailures.has(id)),
    resolvedCases: [...previousFailures].filter(id => passed.has(id)),
    addedTests: [...currentIds].filter(id => !previousIds.has(id)),
    removedTests: [...previousIds].filter(id => !currentIds.has(id)),
    coverageDrop: [...previousIds].some(id => !currentIds.has(id))
  };
}

export function parseTap(output, exitCode) {
  const cases = [];
  for (const match of output.matchAll(/^(ok|not ok)\s+\d+\s+-\s+(.+)$/gm)) {
    const skipped = /\s+#\s*(skip|todo)\b/i.test(match[2]);
    cases.push({
      group: 'unit',
      name: match[2].replace(/\s+#\s*(skip|todo)\b.*/i, '').trim(),
      status: skipped ? 'blocked' : match[1] === 'ok' ? 'pass' : 'fail',
      details: {reporter: 'node:test tap'}
    });
  }
  if (!cases.length) cases.push({group: 'unit', name: 'Node test reporter emitted no subtests', status: 'blocked', message: `exit ${exitCode}; no TAP subtests were recorded`});
  if (exitCode !== 0 && cases.every(item => item.status === 'pass')) cases.push({group: 'unit', name: 'Node test process exit', status: 'fail', message: `exit ${exitCode}`});
  return cases;
}
