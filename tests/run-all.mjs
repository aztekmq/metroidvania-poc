import {spawn} from 'node:child_process';
import {execFileSync} from 'node:child_process';
import {mkdir, readdir, readFile, rename, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {
  OUTPUT,
  ROOT,
  createRunId,
  reportContext,
  compareRuns,
  parseTap,
  makeReport,
  validateReport,
  workingTree,
  writeReport
} from './support/report.mjs';
import {summarizeIssueIndex, updateIssueIndex} from './support/issues.mjs';

const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const requiredGroups = [
  {name: 'unit', script: null},
  {name: 'browser', script: 'test:browser'},
  {name: 'performance', script: 'test:perf'},
  {name: 'discovery', script: 'test:discover'}
];
const runId = createRunId();
const {seed} = reportContext();
if (process.env.VANTA_CASE) throw new Error('Use test:browser for a focused run. A full run cannot filter cases.');
const runDir = path.join(OUTPUT, 'runs', runId);
const runStarted = new Date().toISOString();
process.env.VANTA_RUN_ID = runId;
process.env.VANTA_RUN_KIND = 'full';
process.env.VANTA_REPORT_DIR = runDir;
process.env.VANTA_SEED = seed;

async function atomicWrite(filePath, contents) {
  await mkdir(path.dirname(filePath), {recursive: true});
  const tempPath = `${filePath}.tmp-${process.pid}-${Math.random().toString(36).slice(2)}`;
  await writeFile(tempPath, contents);
  await rename(tempPath, filePath);
}

async function listFiles(directory) {
  const result = [];
  async function visit(current) {
    for (const entry of await readdir(current, {withFileTypes: true})) {
      const filePath = path.join(current, entry.name);
      if (entry.isDirectory()) await visit(filePath);
      else result.push(path.relative(ROOT, filePath));
    }
  }
  await visit(directory);
  return result.sort();
}

async function readPreviousAggregates() {
  const root = path.join(OUTPUT, 'runs');
  const found = [];
  try {
    for (const name of await readdir(root)) {
      if (name === runId) continue;
      try {
        const report = JSON.parse(await readFile(path.join(root, name, 'aggregate.json'), 'utf8'));
        if (report.kind === 'full' && report.complete === true) found.push(report);
      } catch {}
    }
  } catch {}
  return found.sort((a, b) => Number(b.timestamp) - Number(a.timestamp));
}

async function runProcess(command, args, env, capture = false) {
  return new Promise(resolve => {
    const child = spawn(command, args, {cwd: ROOT, env, shell: false, stdio: capture ? ['ignore', 'pipe', 'pipe'] : 'inherit'});
    let stdout = '';
    let stderr = '';
    if (capture) {
      child.stdout.on('data', chunk => { stdout += chunk; });
      child.stderr.on('data', chunk => { stderr += chunk; });
    }
    child.on('close', code => resolve({code: code ?? 1, stdout, stderr}));
    child.on('error', error => resolve({code: 1, stdout, stderr: `${stderr}${error.message}`}));
  });
}

async function persistGroupReport(group, report, childExitCode) {
  const validation = validateReport(report, {runId, reportGroup: group, childExitCode});
  if (validation.ok) return report;
  const fallback = makeReport([{
    group: 'infrastructure',
    name: `${group} report validation`,
    status: 'blocked',
    message: validation.errors.join('; '),
    details: {originalReport: report || null}
  }], {reportGroup: group, kind: 'full', runId});
  fallback.childExitCode = childExitCode;
  await writeReport(fallback, {outputDir: runDir, filename: `${group}.json`, markdownFilename: `${group}.md`});
  return fallback;
}

await mkdir(path.dirname(runDir), {recursive: true});
await mkdir(runDir);
const previousRuns = await readPreviousAggregates();
const previous = previousRuns[0] || null;
const lastPassingReference = previousRuns.find(report => report.ok) || null;
const manifest = {
  schemaVersion: 1,
  runId,
  kind: 'full',
  startedAt: runStarted,
  seed,
  requiredGroups: requiredGroups.map(group => group.name),
  commit: (() => { try { return execFileSync('git', ['rev-parse', '--short', 'HEAD'], {cwd: ROOT, encoding: 'utf8'}).trim(); } catch { return 'unknown'; } })(),
  workingTree: workingTree(),
  environment: {node: process.version, platform: process.platform, arch: process.arch},
  testManifest: await listFiles(path.join(ROOT, 'tests'))
};
await atomicWrite(path.join(runDir, 'run.json'), `${JSON.stringify(manifest, null, 2)}\n`);

const reports = [];
console.log(`Regression run ${runId} (seed ${seed})`);

console.log('\n>>> Node unit tests with TAP evidence');
const unitFiles = (await listFiles(path.join(ROOT, 'tests/unit'))).filter(file => file.endsWith('.test.mjs')).map(file => path.join(ROOT, file));
const unitResult = await runProcess(process.execPath, ['--test', '--test-reporter=tap', ...unitFiles], process.env, true);
process.stdout.write(unitResult.stdout);
process.stderr.write(unitResult.stderr);
const unitCases = parseTap(`${unitResult.stdout}\n${unitResult.stderr}`, unitResult.code);
const unitReport = makeReport(unitCases, {reportGroup: 'unit', kind: 'full', runId, details: {exitCode: unitResult.code}});
unitReport.childExitCode = unitResult.code;
await writeReport(unitReport, {outputDir: runDir, filename: 'unit.json', markdownFilename: 'unit.md'});
reports.push(unitReport);

for (const group of requiredGroups.slice(1)) {
  console.log(`\n>>> npm run ${group.script}`);
  const childEnv = {...process.env, VANTA_GROUP: group.name, VANTA_RUN_ID: runId, VANTA_RUN_KIND: 'full', VANTA_REPORT_DIR: runDir, VANTA_SEED: seed};
  const result = await runProcess(npm, ['run', group.script], childEnv);
  const reportPath = path.join(runDir, `${group.name}.json`);
  let report;
  try {
    report = JSON.parse(await readFile(reportPath, 'utf8'));
  } catch (error) {
    report = null;
    console.error(`Missing ${group.name} report after child exit ${result.code}: ${error.message}`);
  }
  reports.push(await persistGroupReport(group.name, report, result.code));
}

let allCases = reports.flatMap(report => report.cases || []);
const seenIds = new Set();
allCases = allCases.map((item, index) => {
  if (!seenIds.has(item.caseId)) { seenIds.add(item.caseId); return item; }
  return {...item, caseId: `aggregate.duplicate-${item.caseId}-${index}`, status: 'blocked', message: `duplicate case ID in aggregate: ${item.caseId}`};
});
const reportRunMeta = {runId, kind: 'full', seed, timestamp: new Date().toISOString(), environment: manifest.environment};
const currentCaseIds = new Set(allCases.map(item => item.caseId));
const comparison = compareRuns(previous, allCases);
const issueUpdate = await updateIssueIndex(allCases, reportRunMeta);
// Missing required cases remain blocked across runs. Never recycle a past
// failure as if it had been observed in the current build.
const missing = new Set(issueUpdate.missing);
for (const item of previous?.cases || []) {
  if (!currentCaseIds.has(item.caseId) && !item.dynamic && !['infrastructure', 'player-report'].includes(item.group)) missing.add(item.caseId);
}
for (const caseId of missing) {
  allCases.push({caseId, group: 'coverage', name: 'required case did not run', status: 'blocked', message: 'Missing current evidence'});
}
const aggregate = makeReport(allCases, {
  reportGroup: 'aggregate',
  kind: 'full',
  runId,
  seed,
  requiredGroups: requiredGroups.map(group => group.name),
  subreports: reports.map(report => ({reportGroup: report.reportGroup, ok: report.ok, childExitCode: report.childExitCode, caseIds: report.caseIds})),
  manifest,
  backend: allCases.find(item => item.details?.backend)?.details.backend || allCases.find(item => item.details?.state?.backend)?.details.state.backend || 'observed by browser group',
  comparison: {...comparison, lastKnownPassingReference: lastPassingReference?.runId || null},
  issueSummary: {...summarizeIssueIndex(issueUpdate.index), observations: issueUpdate.observations, changes: issueUpdate.changes},
  replay: allCases.some(item => item.group === 'replay' && item.status !== 'pass') ? 'Inspect the per-case tracePath or focused reproduction command in the run report.' : null
});
await writeReport(aggregate, {outputDir: runDir, filename: 'aggregate.json', markdownFilename: 'aggregate.md'});
await writeReport(aggregate, {outputDir: OUTPUT, filename: 'latest.json', markdownFilename: 'latest.md'});
await atomicWrite(path.join(runDir, 'run.json'), `${JSON.stringify({...manifest, completedAt: new Date().toISOString(), exitCode: aggregate.ok ? 0 : 1, aggregate: 'aggregate.json'}, null, 2)}\n`);

console.log(`\n${aggregate.ok ? 'PASS' : 'FAIL'}: ${allCases.filter(item => item.status === 'pass').length} passed, ${allCases.filter(item => item.status === 'fail').length} failed, ${allCases.filter(item => item.status === 'blocked').length} blocked`);
for (const [label, ids] of Object.entries(issueUpdate.changes)) if (ids.length) console.log(`${label}: ${ids.join(', ')}`);
console.log(`Run evidence: ${path.relative(ROOT, path.join(runDir, 'aggregate.json'))}`);
console.log(`Regression suite exit code: ${aggregate.ok ? 0 : 1}`);
process.exitCode = aggregate.ok ? 0 : 1;
