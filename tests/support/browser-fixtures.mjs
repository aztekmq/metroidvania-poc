import path from 'node:path';
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
import {startStaticServer} from './static-server.mjs';

export const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const THREE_ENTRY = 'https://unpkg.com/three@0.160.0/build/three.module.js';
const GLTF_ENTRY = 'https://unpkg.com/three@0.160.0/examples/jsm/loaders/GLTFLoader.js';

export async function routePinnedModules(page) {
  await page.route(THREE_ENTRY, route => route.fulfill({path: path.join(ROOT, 'node_modules/three/build/three.module.js')}));
  await page.route(GLTF_ENTRY, route => route.fulfill({path: path.join(ROOT, 'node_modules/three/examples/jsm/loaders/GLTFLoader.js')}));
  await page.route(new URL('../utils/BufferGeometryUtils.js', GLTF_ENTRY).href, route => route.fulfill({path: path.join(ROOT, 'node_modules/three/examples/jsm/utils/BufferGeometryUtils.js')}));
  await page.route(/fonts\.googleapis\.com|fonts\.gstatic\.com/, route => route.abort());
}

export async function launchBrowser() {
  const localBrowserRoot = path.join(ROOT,'.playwright-browsers');
  const localChromium = fs.existsSync(localBrowserRoot)
    ? fs.readdirSync(localBrowserRoot).filter(name => /^chromium-\d+$/.test(name)).sort().at(-1)
    : null;
  const candidates = [
    process.env.VANTA_BROWSER_EXECUTABLE,
    chromium.executablePath(),
    localChromium && path.join(localBrowserRoot,localChromium,'chrome-linux','chrome'),
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable'
  ].filter(Boolean);
  const executablePath = candidates.find(candidate => fs.existsSync(candidate));
  return chromium.launch({
    executablePath,
    headless: true,
    args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist']
  });
}

export async function openCampaign(browser, server, options = {}) {
  const context = await browser.newContext({
    viewport: options.viewport || {width: 1280, height: 720},
    hasTouch: Boolean(options.touch), isMobile: Boolean(options.touch),
    serviceWorkers: 'block'
  });
  const page = await context.newPage();
  const consoleErrors = [];
  const pageErrors = [];
  const requestFailures = [];
  page.on('console', message => { if (message.type() === 'error') consoleErrors.push(message.text()); });
  page.on('pageerror', error => pageErrors.push(String(error)));
  page.on('requestfailed', request => requestFailures.push(`${request.url()} :: ${request.failure()?.errorText || 'failed'}`));
  await routePinnedModules(page);
  if (options.blockPilgrim) await page.route('**/assets/models/pilgrim.glb', route => route.abort());
  if (options.blockWasm) await page.route('**/wasm/echoes_core.js', route => route.abort());
  if (options.manualTicks) await page.addInitScript(() => {
    window.__vantaKey = (kind, key) => {
      const send = type => window.dispatchEvent(new KeyboardEvent(type, {key, bubbles: true, cancelable: true}));
      if (kind !== 'up') send('keydown');
      if (kind !== 'down') send('keyup');
    };
  });
  if (options.initScript) await page.addInitScript(options.initScript);
  try {
    await page.goto(`${server.url}?vantaTest=1${options.manualTicks ? '&manualTicks=1' : ''}${options.replayTrace ? '&replayTrace=1' : ''}`, {waitUntil: 'domcontentloaded'});
    const begin = page.getByRole('button', {name:/Begin descent/i});
    if (options.touch) await begin.tap();
    else await begin.click();
    const skip = page.getByRole('button', {name:'Skip intro'});
    await skip.waitFor({timeout:20000});
    if (!options.keepIntro) {
      if (options.touch) await skip.tap();
      else await skip.click();
    }
    await page.waitForFunction(() => Boolean(window.__prompt03Metrics), null, {timeout: 15000});
  } catch (error) {
    await context.close();
    throw error;
  }
  return {
    page,
    context,
    diagnostics: {consoleErrors, pageErrors, requestFailures},
    close: () => context.close()
  };
}

export async function keyPress(page, key) {
  await page.keyboard.press(key);
}

export async function holdKey(page, key, milliseconds) {
  await page.keyboard.down(key);
  await page.waitForTimeout(milliseconds);
  await page.keyboard.up(key);
}

export async function state(page) {
  return page.evaluate(() => window.__vantaTest?.state?.() || window.__prompt03Metrics || null);
}

export async function waitForState(page, predicate, timeout = 5000) {
  await page.waitForFunction(predicate, null, {timeout});
  return state(page);
}

export function expectedRequestFailure(url) {
  return /fonts\.googleapis\.com|fonts\.gstatic\.com/.test(url);
}
