import assert from 'node:assert/strict';
import {launchBrowser, openCampaign, keyPress, state} from '../support/browser-fixtures.mjs';
import {startStaticServer} from '../support/static-server.mjs';
import {makeReport, writeReport} from '../support/report.mjs';

const cases = [];
// Headless WebGL on the supported development laptop is intentionally noisy,
// so these are hard regression ceilings rather than a claim of 60 FPS. A run
// that crosses either ceiling fails the required performance group.
const PERFORMANCE_BUDGET = Object.freeze({p95Ms: 500, maxMs: 1000});
const browser = await launchBrowser().catch(error => ({error}));
if (browser.error) {
  cases.push({group: 'infrastructure', name: 'Chromium launch', status: 'blocked', message: browser.error.message});
} else {
  const server = await startStaticServer();
  const session = await openCampaign(browser, server, {initScript: `(() => {
    const counters = {drawImage: 0, fillRect: 0, stroke: 0, fill: 0};
    for (const method of Object.keys(counters)) {
      const original = CanvasRenderingContext2D.prototype[method];
      if (typeof original !== 'function') continue;
      CanvasRenderingContext2D.prototype[method] = function (...args) { counters[method] += 1; return original.apply(this, args); };
    }
    window.__canvasCounters = counters;
  })()`});
  try {
    await session.page.evaluate(() => { for (const key of Object.keys(window.__canvasCounters)) window.__canvasCounters[key] = 0; });
    await session.page.waitForTimeout(750);
    const canvasCalls = await session.page.evaluate(() => ({...window.__canvasCounters}));
    assert.equal(Object.values(canvasCalls).reduce((sum, value) => sum + value, 0), 0);
    cases.push({group: 'rendering', name: 'legacy canvas is not active in 3D campaign', status: 'pass', details: canvasCalls});

    const holder = session.page.locator('#depth-health-pips');
    const domChanges = await session.page.evaluate(async () => {
      const node = document.querySelector('#depth-health-pips');
      let changes = 0;
      const observer = new MutationObserver(() => changes += 1);
      observer.observe(node, {childList: true, subtree: true, attributes: true, characterData: true});
      await new Promise(resolve => setTimeout(resolve, 10000));
      observer.disconnect();
      return {changes, html: node.innerHTML};
    });
    assert.equal(await holder.count(), 1);
    assert.equal(domChanges.changes, 0);
    cases.push({group: 'rendering', name: 'unchanged health avoids DOM rewrites', status: 'pass', details: domChanges});

    const frameStats = await session.page.evaluate(async () => new Promise(resolve => {
      const samples = [];
      let previous = performance.now();
      const sample = now => {
        samples.push(now - previous);
        previous = now;
        if (samples.length < 120) requestAnimationFrame(sample);
        else {
          const sorted = samples.slice().sort((a, b) => a - b);
          resolve({frames: samples.length, p50: sorted[59], p95: sorted[113], max: sorted.at(-1)});
        }
      };
      requestAnimationFrame(sample);
    }));
    assert.ok(frameStats.p95 <= PERFORMANCE_BUDGET.p95Ms,
      `frame p95 ${frameStats.p95.toFixed(2)}ms exceeded ${PERFORMANCE_BUDGET.p95Ms}ms`);
    assert.ok(frameStats.max <= PERFORMANCE_BUDGET.maxMs,
      `frame max ${frameStats.max.toFixed(2)}ms exceeded ${PERFORMANCE_BUDGET.maxMs}ms`);
    const frameDetails = {budget: PERFORMANCE_BUDGET, ...frameStats};
    cases.push({group: 'performance', name: 'frame-time percentile stays within budget', status: 'pass',
      caseId: 'performance.performance.frame-time-percentile-stays-within-budget', details: frameDetails});
    // Preserve the original required case ID so historical baselines remain
    // covered after the assertion was strengthened.
    cases.push({group: 'performance', name: 'frame-time percentile is recorded', status: 'pass',
      caseId: 'performance.performance.frame-time-percentile-is-recorded', details: frameDetails});

    const before = await session.page.evaluate(() => window.__vantaTest.rendererInfo());
    for (let index = 0; index < 20; index += 1) await session.page.evaluate(room => window.__vantaEnterRoom(room), index % 24);
    await session.page.waitForTimeout(500);
    const afterFirst = await session.page.evaluate(() => window.__vantaTest.rendererInfo());
    for (let index = 0; index < 20; index += 1) await session.page.evaluate(room => window.__vantaEnterRoom(room), index % 24);
    await session.page.waitForTimeout(500);
    const afterSecond = await session.page.evaluate(() => window.__vantaTest.rendererInfo());
    assert.ok(afterSecond.memory.geometries <= afterFirst.memory.geometries + 2, `geometry growth ${afterFirst.memory.geometries} -> ${afterSecond.memory.geometries}`);
    assert.ok(afterSecond.memory.textures <= afterFirst.memory.textures + 2, `texture growth ${afterFirst.memory.textures} -> ${afterSecond.memory.textures}`);
    cases.push({group: 'resources', name: 'room transition batches do not grow GPU resources', status: 'pass', details: {before, afterFirst, afterSecond, state: await state(session.page)}});
  } catch (error) {
    cases.push({group: 'performance', name: 'performance checks', status: 'fail', message: error.message});
  } finally {
    await session.close();
    await server.close();
    await browser.close();
  }
}
const report = makeReport(cases, {reportGroup: 'performance', kind: 'performance'});
await writeReport(report);
console.log(JSON.stringify(report, null, 2));
process.exitCode = report.ok ? 0 : 1;
