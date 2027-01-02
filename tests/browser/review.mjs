import assert from 'node:assert/strict';
import {routePinnedModules} from '../support/browser-fixtures.mjs';
import {playCampaign} from '../support/campaign.mjs';

const key = 'echoes-vanta-save-v3';

export async function checkpointRecovery({page}) {
  const {final} = await page.evaluate(playCampaign);
  assert.ok(final.depthComplete && final.shards === 2 && !final.deaths);
  const bytes = () => page.evaluate(()=>window.__vantaTest.saveBytes());
  const good = (await bytes()).primary;
  const original = JSON.parse(good);
  const progress = original.progress;
  const verify = raw => {
    const record = JSON.parse(raw);
    assert.equal(record.campaignId, original.campaignId);
    assert.ok(record.depthComplete && record.progress.bossDefeated && record.progress.echoStep);
    assert.deepEqual(record.progress,progress);
    assert.deepEqual(record.roomSealBroken,original.roomSealBroken);
  };
  // In addition to missing fields, exercise well-typed contradictions and
  // a coherent-looking copy that silently rolled back a permanent reward.
  const lostShard = structuredClone(original);
  lostShard.progress.collectedShards[progress.collectedShards.findIndex(Boolean)] = false;
  lostShard.progress.shards--;
  lostShard.hero.maxHp--;
  lostShard.hero.hp = Math.min(lostShard.hero.hp,lostShard.hero.maxHp);
  const damaged = [
    {...original,progress:{visited:progress.visited}},
    {...original,progress:{...progress,echoStep:false,bossDefeated:false}},
    lostShard
  ];
  for (const changed of damaged) {
    changed.revision++;
    await page.evaluate(({key,good,changed})=>{
      localStorage.setItem(key+'.backup',good);
      localStorage.setItem(key,JSON.stringify(changed));
    },{key,good,changed});
    await page.reload();
    await page.locator('#continue-button').click();
    await page.waitForFunction(()=>window.__vantaTest?.state()?.depthComplete);
    const recovered = await page.evaluate(()=>window.__vantaTest.state());
    assert.ok(recovered.echoStep && recovered.bossDefeated && recovered.shards===2);
    assert.equal((await bytes()).primary,good);
    const after = await page.evaluate(()=>{
      window.__vantaSetHero(4);
      window.__vantaKey('down','d');
      return window.__vantaTest.step(120);
    });
    assert.equal(after.deaths,1);
    const saved = await bytes();
    verify(saved.primary);
    verify(saved.backup);
    assert.ok(JSON.parse(saved.primary).revision>original.revision);
  }
  return {mutations:damaged.length, shards:final.shards};
}

export async function retryRenderer(browser,server) {
  const context = await browser.newContext();
  try {
    const page = await context.newPage();
    await routePinnedModules(page);
    await page.addInitScript(()=>{
      const get = HTMLCanvasElement.prototype.getContext;
      window.rejectGraphics = true;
      HTMLCanvasElement.prototype.getContext = function(kind,...args) {
        if (window.rejectGraphics && kind.includes('webgl')) return null;
        return get.call(this,kind,...args);
      };
    });
    await page.goto(server.url+'?vantaTest=1&manualTicks=1');
    await page.locator('#start-button').click();
    await page.locator('#launch-error[open]').waitFor();
    assert.equal(await page.evaluate(key=>localStorage.getItem(key),key),null);
    await page.evaluate(()=>{window.rejectGraphics=false;});
    await page.locator('#launch-retry').click();
    await page.locator('#intro-skip').click();
    await page.keyboard.down('d');
    const state = await page.evaluate(()=>window.__vantaTest.step(40));
    assert.ok(state.controllerX>-.75 && !state.deaths);
    assert.equal(await page.locator('#launch-error').isVisible(),false);
    return {tick:state.tick};
  } finally {await context.close();}
}

export async function firstJumpWindow({page,diagnostics}) {
  const summary = await page.evaluate(async ()=>{
    const api=window.__vantaTest, key=window.__vantaKey;
    const lesson=document.querySelector('#lesson');
    const title=()=>lesson.hidden ? '' : lesson.firstElementChild.textContent;
    const start=()=>{ api.resetFixture({roomIndex:0,x:-1.2,face:1}); key('down','d'); };
    start();
    const offered=[];
    let lastGrounded=0;
    for (let t=1;t<=200;t++) {
      const state=api.step();
      if (state.grounded) lastGrounded=t;
      if (title()==='Jump now') offered.push(t);
      if (!state.grounded) break;
    }
    const bad=[], falseSuccess=[];
    let safe=0;
    for (let t=1;t<=lastGrounded;t++) {
      start();
      api.step(t);
      key('press',' ');
      let landed,claimed=false;
      for (let i=0;i<104;i++) {
        landed=api.step();
        if (title()==='Across safely') claimed=true;
      }
      const crossed=landed.controllerX>6.3 && landed.grounded && !landed.deaths && landed.vitality===3;
      if (crossed) safe++;
      if (offered.includes(t) && (!crossed || !claimed)) bad.push(t);
      if (claimed && !crossed) falseSuccess.push(t);
    }
    return {backend:api.state().backend,lastGrounded,offered,bad,falseSuccess,safe};
  });
  assert.deepEqual(summary.bad,[]);
  assert.deepEqual(summary.falseSuccess,[]);
  assert.ok(summary.offered.length>=20 && summary.offered.length===summary.safe,JSON.stringify(summary));
  assert.deepEqual(diagnostics.pageErrors,[]);
  return summary;
}

export async function echoStepWindow({page,diagnostics}) {
  const summary = await page.evaluate(async ()=>{
    const api=window.__vantaTest, key=window.__vantaKey;
    const {practiceRun,practiceTick,practiceJump} = await import('/traversal.js');
    const {loadVantaCore} = await import('/wasm/core.js');
    const core=await loadVantaCore();
    const mismatches=[], wins=[];
    const start=()=>{
      api.resetFixture({roomIndex:8,x:7.8,face:-1,bellApproach:true});
      key('down','a');
      key('press',' ');
    };
    start();
    let groundTick=0;
    do {
      api.step();
      groundTick++;
    } while (!(api.state().grounded && api.state().heroY===0) && groundTick < 160);
    for (let delay=0;delay<groundTick;delay++) {
      start();
      const run=practiceRun();
      practiceJump(run);
      for (let tick=0;tick<180;tick++) {
        if (tick===delay) { key('press',' '); practiceJump(run); }
        practiceTick(run,core);
        api.step();
      }
      const landed=run.phase==='landed';
      if (landed) wins.push(delay);
      if (api.state().bellRung !== landed) mismatches.push(delay);
    }
    return {backend:api.state().backend,groundTick,wins,mismatches};
  });
  assert.ok(summary.groundTick>=95 && summary.groundTick<160);
  assert.ok(!summary.wins.includes(8) && summary.wins.includes(44));
  assert.deepEqual(summary.mismatches,[]);
  assert.deepEqual(diagnostics.pageErrors,[]);
  return summary;
}
