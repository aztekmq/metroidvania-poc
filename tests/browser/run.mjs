import assert from 'node:assert/strict';
import {launchBrowser, openCampaign, keyPress, routePinnedModules, state, expectedRequestFailure} from '../support/browser-fixtures.mjs';
import {startStaticServer} from '../support/static-server.mjs';
import {caseIdFor, makeReport, writeReport} from '../support/report.mjs';

import {createTrace, runTrace} from '../support/trace.mjs';
import {gapTrace} from '../support/scenarios.mjs';
import {playCampaign} from '../support/campaign.mjs';

import {issueIdFor, loadIssueIndex} from '../support/issues.mjs';
import {checkGuide, checkTouchGuide, observeSound} from './guide.mjs';
import {checkTouchControls} from './touch.mjs';
import {checkpointRecovery, retryRenderer, firstJumpWindow, echoStepWindow} from './review.mjs';
import {fullStorage,earlyBell,patrols} from './expansion.mjs';
import {checkClimb,checkGale,checkWater} from './routes.mjs';
import {checkParry,checkChapel} from './chapel.mjs';
import {verifyLoop} from './loop.mjs';

const cases = [];
const onlyCase = process.env.VANTA_CASE?.trim() || null;
let selectedCases = 0;
const browser = await launchBrowser().catch(error => ({error}));
if (browser.error) {
  const report = makeReport([{group: 'infrastructure', name: 'Chromium launch', status: 'blocked', message: browser.error.message}], {reportGroup: 'browser', kind: 'browser'});
  await writeReport(report);
  console.error(`BLOCKED: ${browser.error.message}`);
  process.exitCode = 1;
} else {
  const server = await startStaticServer();
  const linked = new Set((await loadIssueIndex()).issues.flatMap(issue => issue.linkedTests));
  const run = async (group, name, fn, metadata = {}) => {
    const caseId = caseIdFor({group, name, ...metadata}, 'browser');
    const selector = `${group}/${name}`.toLowerCase();
    const normalizedSelector = selector.replace(/[^a-z0-9]+/g, '-');
    if (onlyCase && caseId !== onlyCase && !selector.includes(onlyCase.toLowerCase()) && !normalizedSelector.includes(onlyCase.toLowerCase())) return;
    selectedCases += 1;
    async function execute(test) {
      try {
        const details = await fn();
        return {...test, status: 'pass', details};
      } catch (error) {
        const status = error.name === 'BlockedTestError' ? 'blocked' : 'fail';
        return {...test, status, message: error.message, details: error.details || {replayCommand: `VANTA_CASE=${caseId} npm run test:browser`}};
      }
    }
    const result = await execute({group, name, caseId, ...metadata});
    const replayId = `replay.focused.${caseId}`;
    const results = [result];
    if (!onlyCase && (linked.has(replayId) || (result.status === 'fail' && !result.details?.trace))) {
      // A focused reproduction actually runs the production case again in
      // its own context. A retry never replaces the original observation.
      const retry = await execute({group: 'replay', name: `focused reproduction for ${caseId}`, caseId: replayId, issueId: issueIdFor(result)});
      if (result.status === 'fail') result.details.confirmation = retry.status === 'pass' ? 'intermittent' : retry.status === 'blocked' ? 'blocked' : 'reproduced';
      // A successful one-off retry is evidence for this run, not a permanent
      // requirement. Failed reproductions and previously linked replays persist.
      retry.dynamic = !linked.has(replayId) && retry.status !== 'fail';
      results.push(retry);
    }
    for (const item of results) {
      cases.push(item);
      console.log(`${item.status.toUpperCase()} ${item.group} / ${item.name} ${item.message || ''}`);
    }
  };
  const withCampaign = async (fn, options) => {
    const session = await openCampaign(browser, server, options);
    try { return await fn(session); }
    finally { await session.close(); }
  };

  await run('browser-entry', 'Begin Descent starts the unified campaign', async () => withCampaign(async ({page, diagnostics}) => {
    const current = await state(page);
    assert.equal(current.roomIndex, 0);
    assert.equal(current.roomCount, 24);
    assert.equal(await page.locator('#touch-controls').isVisible(),false);
    assert.ok(current.backend === 'C++ WASM' || current.backend === 'JS FALLBACK');
    assert.deepEqual(diagnostics.pageErrors, []);
    assert.deepEqual(diagnostics.requestFailures.filter(item => !expectedRequestFailure(item)), []);
    return {room: current.roomIndex, backend: current.backend, diagnostics};
  }));

  await run('manifest', '24 rooms and 19 gap rooms remain discoverable', async () => withCampaign(async ({page}) => {
    const campaign = await page.evaluate(() => window.__vantaTest.campaign());
    assert.equal(campaign.rooms.length, 24);
    assert.ok(campaign.rooms.every((room, index) => room.id === index));
    assert.equal(campaign.gaps.filter(gaps => gaps.length > 0).length, 19);
    assert.equal(new Set(campaign.rooms.map(room => room.id)).size, 24);
    assert.equal(campaign.rooms.at(-1).right, null);
    return {rooms: campaign.rooms.length, gapRooms: campaign.gaps.filter(gaps => gaps.length > 0).length, directionalCases: 38};
  }));

  await run('artwork', 'painted boots, ledges, gaps and attack reach match the campaign', async () => withCampaign(async ({page, diagnostics}) => {
    const {rooms,gaps} = await page.evaluate(() => window.__vantaTest.campaign());
    const themes = new Set();
    let ledges = 0;
    const near = (a,b) => assert.ok(Math.abs(a-b) < .001, a + ' differs from ' + b);
    for (const {id:roomIndex} of rooms) {
      const art = await page.evaluate(roomIndex => {
        const api = window.__vantaTest;
        api.resetFixture({roomIndex,x:-6,face:1});
        api.step(6);
        return api.artBounds();
      },roomIndex);
      assert.match(art.art,/vanta-pilgrim\.png$/);
      themes.add(art.background);
      near(art.feet[0],-6);
      near(art.feet[1],0);
      for (const {bounds,left,right,y} of art.ledges) {
        near(bounds.left,left); near(bounds.right,right);
        near(bounds.top,y+.04); near(bounds.z,art.hero.z);
        ledges++;
      }
      for (const strip of art.floor) {
        near(strip.top,.04); near(strip.z,art.hero.z);
        assert.ok(gaps[roomIndex].every(g=>strip.left>=g.right-.001 || strip.right<=g.left+.001));
      }
      for (const gap of gaps[roomIndex]) {
        near(art.floor.findLast(strip=>strip.left<gap.left-.001).right,gap.left);
        near(art.floor.find(strip=>strip.right>gap.right+.001).left,gap.right);
      }
    }
    assert.equal(themes.size,4);
    for (const [width,height] of [[1280,720],[480,270],[390,844],[1920,760]]) {
      await page.setViewportSize({width,height});
      for (const face of [-1,1]) {
        const art = await page.evaluate(face=>{
          const api = window.__vantaTest;
          api.resetFixture({roomIndex:0,x:8.25*face,face});
          window.__vantaKey('press','j');
          api.step(22);
          api.render();
          return api.artBounds();
        },face);
        assert.equal(art.pose,'slash');
        assert.match(art.art,/vanta-action-cycle\.png$/);
        assert.ok(art.hero.onscreen, 'character clipped at ' + width);
        assert.ok((face===1 ? art.arc.right : -art.arc.left) - 8.25 >= 2.2, 'swing falls short');
      }
    }
    assert.deepEqual(diagnostics.pageErrors,[]);
    assert.deepEqual(diagnostics.requestFailures,[]);
    return {ledges, themes:themes.size, viewports:4};
  }, {manualTicks:true}));

  await run('backend', 'WASM backend is observable and simulation metrics are complete', async () => withCampaign(async ({page}) => {
    const current = await state(page);
    for (const field of ['simulationTime', 'controllerX', 'visualX', 'roomIndex', 'saveRevision', 'backend', 'deaths', 'attacks']) assert.ok(field in current, `missing ${field}`);
    assert.equal(current.backend, 'C++ WASM');
    return {backend: current.backend, fixedStepHz: current.fixedStepHz};
  }));

  await run('combat', 'stationary targets are hittable from both directions', async () => withCampaign(async ({page}) => {
    const hit = async (x, face, direction) => {
      await page.evaluate(({x, face, direction}) => { window.__vantaEnterRoom(2); window.__vantaSetHero(x, face); window.__prompt03TestStationaryEnemy(2.2, direction); }, {x, face, direction});
      await keyPress(page, 'j');
      await page.waitForFunction(() => window.__prompt03Metrics?.walkerHp < 3, null, {timeout: 1500});
      return state(page);
    };
    const right = await hit(-2.2, 1, 1);
    const left = await hit(2.2, -1, -1);
    assert.equal(right.walkerHp, 2);
    assert.equal(left.walkerHp, 2);
    assert.equal(left.weaponHandSeparation, 0);
    assert.equal(left.controllerVisualDrift, 0);
    return {rightHp: right.walkerHp, leftHp: left.walkerHp, drift: left.controllerVisualDrift};
  }));

  await run('fallback', 'forced GLB failure still permits damage recovery and attacks', async () => withCampaign(async ({page}) => {
    assert.equal(await page.locator('#depth-asset-status').textContent(), 'PILGRIM ASSET: PROVISIONAL RIG');
    const results = [];
    for (const face of [1, -1]) {
      const result = await page.evaluate(face => {
        const api = window.__vantaTest;
        api.resetFixture({roomIndex: 2, x: 1.6, face});
        const damaged = api.step(70);
        const recovered = api.step(50);
        window.__prompt03TestStationaryEnemy(1.2, face);
        window.__vantaKey('press', 'j');
        const hit = api.step(40);
        return {hp: damaged.vitality, hurt: damaged.hurtTimer, recovered: recovered.hurtTimer,
          attacks: hit.attacks, walkerHp: hit.walkerHp, deaths: hit.deaths, face: hit.face};
      }, face);
      assert.equal(result.hp, 2, 'the character must actually take damage');
      assert.ok(result.hurt > 0);
      assert.equal(result.recovered, 0);
      assert.equal(result.face, face);
      assert.equal(result.attacks, 1);
      assert.equal(result.walkerHp, 2);
      assert.equal(result.deaths, 0);
      results.push(result);
    }
    return {results};
  }, {blockPilgrim: true, manualTicks: true}));

  for (const distance of [1.52, .90]) {
    await run('traversal', `all 38 directional jumps land from ${distance.toFixed(2)} units`, async () => withCampaign(async ({page}) => {
      const {rooms, gaps} = await page.evaluate(() => window.__vantaTest.campaign());
      const trials = [];
      let firstFailure;
      for (const [room, list] of gaps.entries()) {
        if (!list.length) continue;
        for (const face of [1, -1]) {
          const trace = await gapTrace(page, room, face, distance);
          const result = await runTrace(page, trace);
          const jump = trace.events[1].tick;
          if (distance === 1.52 && room === 9 && face === 1) assert.equal(jump, 270, 'Bell Balcony control');
          trials.push({room, name: rooms[room].name, face, jump, landing: result.landing, deaths: result.final.deaths, status: result.status});
          if (result.rule && !firstFailure) firstFailure = {...result, trace};
        }
      }
      assert.equal(trials.length, 38);
      if (firstFailure) {
        const count = trials.filter(trial => trial.status === 'fail').length;
        const error = new Error(`${count}/38 failed, first in room ${firstFailure.final.roomIndex} at tick ${firstFailure.tick}: ${firstFailure.message}`);
        error.details = {...firstFailure, trials};
        throw error;
      }
      return {distance, trials};
    }, {manualTicks: true}));
  }

  await run('traversal', 'failed jumps respawn on usable safe footing', async () => withCampaign(async ({page}) => {
    await page.evaluate(() => window.__vantaTest.resetFixture({roomIndex: 16, x: -8.3, face: -1}));
    await page.keyboard.down('ArrowLeft');
    const current = await page.evaluate(() => window.__vantaTest.step(3600));
    // Holding a key also sends repeat events in a real browser.
    await page.keyboard.down('ArrowLeft');
    const held = await page.evaluate(() => window.__vantaTest.step(100));
    await page.keyboard.up('ArrowLeft');
    const idle = await page.evaluate(() => window.__vantaTest.step(240));
    for (const sample of [current, held, idle]) {
      assert.equal(sample.deaths, 1);
      assert.equal(sample.roomIndex, 15);
      assert.ok(sample.controllerX >= -3.2 + .4, `unsafe footing at ${sample.controllerX}`);
      assert.equal(sample.grounded, true);
      assert.equal(sample.vitality, sample.maxHp);
    }
    await page.keyboard.down('ArrowRight');
    const escaped = await page.evaluate(() => window.__vantaTest.step(32));
    await page.keyboard.up('ArrowRight');
    assert.equal(escaped.waitingAfterFall, false);
    assert.ok(escaped.controllerX > idle.controllerX + .5);
    assert.equal(escaped.deaths, 1);
    const trace = createTrace({kind: 'safe-respawn', seed: 'short-jump', ticks: 600,
      fixture: {roomIndex: 0, x: -1.2, face: 1}, events: [
        {tick: 0, kind: 'down', key: 'd'}, {tick: 94, kind: 'press', key: ' '}, {tick: 599, kind: 'up', key: 'd'}
      ]});
    const miss = await runTrace(page, trace);
    assert.equal(miss.status, 'pass', miss.message);
    return {deaths: current.deaths, footing: current.lastSafeFooting, shortJump: miss.death};
  }, {manualTicks: true}));

  await run('pause', 'map pause freezes simulation and room transitions', async () => withCampaign(async ({page}) => {
    await keyPress(page, 'm');
    assert.equal(await page.locator('#depth-map').evaluate(node => !node.classList.contains('hidden')), true);
    const before = await state(page);
    await page.waitForTimeout(350);
    const during = await state(page);
    assert.equal(during.simulationTime, before.simulationTime);
    assert.equal(during.roomIndex, before.roomIndex);
    await keyPress(page, 'm');
    assert.equal(await page.locator('#depth-map').evaluate(node => node.classList.contains('hidden')), true);
    return {simulationTime: during.simulationTime};
  }));

  await run('saves', 'valid backup recovers a malformed primary', async () => withCampaign(async ({page}) => {
    const original = await page.evaluate(() => localStorage.getItem('echoes-vanta-save-v3'));
    const record = JSON.parse(original);
    record.revision += 1;
    await page.evaluate(({backup}) => { localStorage.setItem('echoes-vanta-save-v3', '{broken'); localStorage.setItem('echoes-vanta-save-v3.backup', backup); }, {backup: JSON.stringify(record)});
    await page.reload();
    await page.getByRole('button', {name: /Continue descent/i}).click();
    await page.waitForFunction(() => /CONTINUE DESCENT|VANTA REMEMBERS YOU/.test(document.querySelector('#depth-status')?.textContent || ''), null, {timeout: 10000});
    await page.waitForFunction(() => /CONTINUE DESCENT|VANTA REMEMBERS YOU/.test(document.querySelector('#depth-status')?.textContent || ''), null, {timeout: 5000});
    const recovered = await page.evaluate(() => JSON.parse(localStorage.getItem('echoes-vanta-save-v3')));
    assert.equal(recovered.campaignId, record.campaignId);
    assert.equal(recovered.version, 3);
    return {campaignId: recovered.campaignId, revision: recovered.revision};
  }));

  await run('saves', 'v2 checkpoint migrates once into the v3 namespace', async () => withCampaign(async ({page}) => {
    const current = await page.evaluate(() => JSON.parse(window.__vantaTest.saveBytes().primary));
    const old = structuredClone(current);
    old.version = 2;
    for (const key of ['hooks','gale','drained','chapelVisited','kilnVisited','aerieVisited','spanVisited','thornMantle']) delete old.progress[key];
    await page.evaluate(old => {
      localStorage.removeItem('echoes-vanta-save-v3');
      localStorage.removeItem('echoes-vanta-save-v3.backup');
      localStorage.setItem('echoes-vanta-save-v2',JSON.stringify(old));
      localStorage.removeItem('echoes-vanta-save-v2.backup');
    }, old);
    await page.reload();
    await page.getByRole('button', {name: /Continue descent/i}).click();
    await page.waitForFunction(() => Boolean(window.__vantaTest?.state()));
    const migrated = await page.evaluate(() => window.__vantaTest.saveBytes());
    const record = JSON.parse(migrated.primary);
    assert.equal(record.version,3);
    assert.equal(record.campaignId,old.campaignId);
    assert.equal(record.progress.hooks,false);
    assert.equal(migrated.previous,JSON.stringify(old));
    return {from:old.version,to:record.version,campaignId:record.campaignId};
  }));

  await run('saves', 'unrecoverable bytes remain unchanged and surface recovery state', async () => withCampaign(async ({page}) => {
    const healthy = await page.evaluate(() => {
      const good = window.__vantaTest.saveBytes().primary;
    localStorage.setItem('echoes-vanta-save-v3', '{broken');
      localStorage.setItem('echoes-vanta-save-v3.backup', '{}');
      return good;
    });
    await page.reload();
    await page.locator('#continue-button').click();
    await page.locator('#launch-error[open]').waitFor();
    assert.ok(await page.locator('#depth-prototype').isHidden());
    const before = await state(page);
    await page.keyboard.down('d');
    const after = await page.evaluate(() => window.__vantaTest.step(250));
    await page.keyboard.up('d');
    assert.equal(await page.evaluate(() => window.__vantaEnterRoom(3)), false);
    for (const field of ['deaths','tick','controllerX','roomIndex']) assert.equal(after[field],before[field]);
    await page.locator('#launch-back').click();
    await page.locator('#continue-button').click();
    await page.locator('#launch-error[open]').waitFor();
    const bytes = await page.evaluate(() => window.__vantaTest.saveBytes());
    assert.deepEqual(bytes, {primary: '{broken', backup: '{}', legacy: null, previous: null, previousBackup: null});
    await page.evaluate(raw=>localStorage.setItem('echoes-vanta-save-v3.backup',raw),healthy);
    await page.locator('#launch-retry').click();
    await page.waitForFunction(()=>!document.querySelector('#depth-prototype').classList.contains('loading'));
    assert.equal(await page.evaluate(()=>window.__vantaTest.saveBytes().primary), healthy);
    assert.ok(await page.evaluate(()=>window.__vantaTest.step(5).tick) > before.tick);
    return {deaths: after.deaths, preserved: true};
  }, {manualTicks: true}));

  await run('saves', 'stale tab cannot overwrite a newer same-campaign checkpoint', async () => withCampaign(async ({page, context}) => {
    const continuePage = async () => {
      const tab = await context.newPage();
      await routePinnedModules(tab);
      await tab.goto(page.url(), {waitUntil: 'domcontentloaded'});
      await tab.getByRole('button', {name: /Continue descent/i}).click();
      await tab.waitForFunction(() => Boolean(window.__prompt03Metrics));
      return tab;
    };
    const staleTab = await continuePage();
    const checkpoint = await page.evaluate(() => {
      window.__vantaEnterRoom(2);
      window.__vantaSetHero(3.8, 1);
      window.__vantaTest.step();
      window.__vantaEnterRoom(3);
      return window.__vantaTest.saveBytes();
    });
    assert.equal(JSON.parse(checkpoint.primary).roomIndex, 3);
    assert.equal(JSON.parse(checkpoint.primary).progress.shards, 1);
    await staleTab.evaluate(() => window.__vantaEnterRoom(1));
    await page.waitForFunction(bytes => window.__vantaTest.saveBytes().primary === bytes.primary, checkpoint, {timeout: 3000});
    assert.deepEqual(await page.evaluate(() => window.__vantaTest.saveBytes()), checkpoint, 'stale tab changed checkpoint or backup');
    const freshTab = await continuePage();
    const restored = await state(freshTab);
    assert.equal(restored.roomIndex, 3);
    assert.equal(restored.shards, 1);
    assert.equal(restored.maxHp, 4);
    assert.equal(restored.vitality, 4);
    // A current tab can legitimately backtrack. The older writer is now stale.
    await freshTab.evaluate(() => window.__vantaEnterRoom(1));
    await page.evaluate(() => window.__vantaEnterRoom(4));
    await freshTab.waitForFunction(() => JSON.parse(window.__vantaTest.saveBytes().primary).roomIndex === 1, null, {timeout: 3000});
    const latest = await freshTab.evaluate(() => JSON.parse(window.__vantaTest.saveBytes().primary));
    assert.equal(latest.roomIndex, 1);
    assert.equal(latest.progress.shards, 1);
    return {restoredRoom: restored.roomIndex, backtracked: latest.roomIndex, shards: latest.progress.shards};
  }, {manualTicks: true}), {caseId: 'save.same-campaign.stale-tab-overwrite', details: {replayCommand: 'VANTA_CASE=stale-tab npm run test:browser'}});

  await run('telegraphs', 'Warden attack warning precedes counter cue and expiry', async () => withCampaign(async ({page}) => {
    await page.evaluate(() => { window.__vantaEnterRoom(21); window.__vantaSetHero(-2, 1); });
    const seen = await page.evaluate(() => {
      const seen = [];
      for (let index = 0; index < 210; index++) {
        window.__vantaTest.step();
        const text = document.querySelector('#depth-status').textContent;
        if (seen.at(-1) !== text) seen.push(text);
      }
      return seen;
    });
    const warningIndex = seen.findIndex(text => /TIDE (SWEEP|RAIN)|SURVIVE THE TIDE/.test(text));
    const counterIndex = seen.findIndex(text => /WARDEN EXPOSED/.test(text));
    assert.ok(warningIndex >= 0, `no attack warning in ${seen.join(' | ')}`);
    assert.ok(counterIndex > warningIndex, `counter cue overwrote warning: ${seen.join(' | ')}`);
    assert.ok(seen.some(text => /RESET POSITION/.test(text)), `counter cue did not expire: ${seen.join(' | ')}`);
    return {warningIndex, counterIndex, seen};
  }, {manualTicks: true}));

  await run('review','completed checkpoint survives damaged primary and fall',() =>
    withCampaign(checkpointRecovery,{manualTicks:true}),{caseId:'save.progression.backup-recovery'});
  await run('review','WebGL recovers on retry after initialization failure',() =>
    retryRenderer(browser,server),{caseId:'renderer.retry.after-init-failure'});
  for (const [name,verify] of [['first jump',firstJumpWindow],['echo step',echoStepWindow]]) {
    await run('review','full tutorial window for '+name, async () => {
      const wasm = await withCampaign(verify,{manualTicks:true});
      const js = await withCampaign(verify,{manualTicks:true,blockWasm:true});
      assert.equal(wasm.backend,'C++ WASM');
      assert.equal(js.backend,'JS FALLBACK');
      return {wasm,js};
    });
  }

  for (const [name,check] of [
    ['storage capacity failures freeze play and retry without losing progress',fullStorage],
    ['two ordinary jumps reach the silent bell without its clapper',earlyBell],
    ['patrols and lunges stay on solid ground',patrols]
  ]) await run('expansion',name,()=>withCampaign(check,{manualTicks:true}));

  for (const [name,check] of [
    ['Chain Smith grants wall kicks across both high passes',checkClimb],
    ['Harrier unlocks an airborne dash across the Skybridge',checkGale],
    ['Echo arches and reservoir valve transform old crossings',checkWater]
  ]) await run('routes',name,()=>withCampaign(check,{manualTicks:true,touch:true,viewport:{width:844,height:390}}));

  await run('swordplay','timed frontal parries, reflected bolts and three-hit chain',() =>
    withCampaign(checkParry,{manualTicks:true}));
  await run('swordplay','Briar Chapel and Thorn Mantle persist after Continue',() =>
    withCampaign(checkChapel,{manualTicks:true,touch:true,viewport:{width:844,height:390}}));

  await run('guide', 'opening, help, audio, first crossing and journal replay', () =>
    withCampaign(checkGuide,{manualTicks:true,keepIntro:true,initScript:observeSound}));
  await run('guide', 'touch map, safe double jump practice and return objective', () =>
    withCampaign(checkTouchGuide,{manualTicks:true,keepIntro:true,touch:true,viewport:{width:390,height:664}}));

  await run('touch', 'two-thumb traversal, combat, passages, pause and continue', () =>
    withCampaign(checkTouchControls,{touch:true,manualTicks:true,viewport:{width:390,height:664}}));

  await run('responsive', 'narrow landscape keeps critical HUD mounted', async () => withCampaign(async ({page}) => {
    const metrics = await page.evaluate(() => ({
      status: document.querySelector('#depth-status')?.getBoundingClientRect().toJSON(),
      vitality: document.querySelector('.depth-vitality')?.getBoundingClientRect().toJSON(),
      canvas: document.querySelector('#depth-canvas')?.getBoundingClientRect().toJSON()
    }));
    assert.ok(metrics.status.width > 0 && metrics.status.height > 0);
    assert.ok(metrics.vitality.width > 0 && metrics.vitality.height > 0);
    assert.ok(metrics.canvas.width >= 480 && metrics.canvas.height >= 270);
    return metrics;
  }, {viewport: {width: 480, height: 270}}));

  await run('campaign-smoke', 'ordinary inputs complete the campaign and unlock postgame', async () => withCampaign(async ({page}) => {
    const {events, milestones, final} = await page.evaluate(playCampaign);
    const trace = createTrace({seed: 'ordinary-input-campaign', ticks: final.tick, events, backend: final.backend, kind: 'campaign-complete'});
    const details = {...final, milestones, trace};
    if (!final.depthComplete || !final.bossDefeated || !final.echoStep || !final.bellRung || final.deaths || final.roomIndex !== 23) {
      const error = new Error(`campaign stalled in room ${final.roomIndex} at tick ${final.tick} after ${final.deaths} deaths`);
      error.details = details;
      throw error;
    }
    assert.ok(await page.locator('#depth-victory').isVisible());
    assert.equal(await page.evaluate(() => window.__vantaTest.step(240).tick), final.tick);
    await page.getByRole('button', {name: /Return to title/i}).click();
    await page.getByRole('button', {name: /Continue descent/i}).click();
    await page.waitForFunction(() => document.querySelector('#depth-status').textContent.includes('VANTA REMEMBERS YOU'));
    await page.keyboard.down('a');
    const postgame = await page.evaluate(() => window.__vantaTest.step(30));
    await page.keyboard.up('a');
    assert.ok(postgame.depthComplete && postgame.controllerX < final.controllerX);
    return details;
  }, {manualTicks: true}), {caseId: 'campaign.traversal.ordinary-input-stalls'});

  await run('feedback-loop', 'unknown input defect is retained, verified and reopened', () => verifyLoop(browser, server));

  await server.close();
  await browser.close();
  if (onlyCase && selectedCases === 0) {
    cases.push({group: 'infrastructure', name: `focused case selector ${onlyCase}`, status: 'blocked', message: 'no browser case matched VANTA_CASE'});
  }
  const report = makeReport(cases, {reportGroup: 'browser', kind: 'browser', replay: cases.find(item => item.status === 'fail' && item.details?.trace) ? 'See the per-failure tracePath in the JSON report.' : null});
  await writeReport(report);
  console.log(`\n${report.ok ? 'PASS' : 'FAIL'}: ${cases.filter(item => item.status === 'pass').length} passed, ${cases.filter(item => item.status === 'fail').length} failed, ${cases.filter(item => item.status === 'blocked').length} blocked`);
  process.exitCode = report.ok ? 0 : 1;
}
