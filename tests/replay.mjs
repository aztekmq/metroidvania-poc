import {readFile} from 'node:fs/promises';
import {launchBrowser, openCampaign} from './support/browser-fixtures.mjs';
import {startStaticServer} from './support/static-server.mjs';
import {runTrace, validateTrace} from './support/trace.mjs';

let browser;
let server;
try {
  const tracePath = process.argv[2];
  if (!tracePath) throw new Error('Usage: npm run test:replay -- <trace-file>');
  const trace = validateTrace(JSON.parse(await readFile(tracePath, 'utf8')));
  browser = await launchBrowser();
  server = await startStaticServer();
  const session = await openCampaign(browser, server, {
    manualTicks: true, viewport: trace.viewport, blockPilgrim: trace.environment.blockPilgrim,
    blockWasm: trace.environment.backend === 'JS FALLBACK'
  });
  const result = await runTrace(session.page, trace);
  console.log(JSON.stringify({tracePath, seed: trace.seed, ...result}, null, 2));
  process.exitCode = result.status === 'pass' ? 0 : 1;
} catch (error) {
  console.error(`Replay blocked: ${error.message}`);
  process.exitCode = 2;
} finally {
  await browser?.close();
  await server?.close();
}
