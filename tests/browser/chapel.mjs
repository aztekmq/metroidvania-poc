import assert from 'node:assert/strict';

export async function checkParry({page,diagnostics}) {
  const checks = await page.evaluate(()=>{
    const api=window.__vantaTest;
    const press=key=>window.__vantaKey('press',key);
    const lunge=(face,tick)=>{
      api.resetFixture({roomIndex:2,x:1.3,face});
      api.step(tick);
      press('k');
      return api.step(65-tick);
    };
    const timings=[], falseBlocks=[];
    // Test every K press from the start of the tell until after contact.
    for (let tick=0;tick<=64;tick++) {
      const front=lunge(1,tick), back=lunge(-1,tick);
      if (front.parryFlash>0) timings.push(tick);
      if (back.vitality!==2 || back.parryFlash || (front.parryFlash>0 ? front.vitality!==3 : front.vitality!==2)) {
        falseBlocks.push(tick);
      }
    }
    const parried=lunge(1,54);
    press('j');
    const counter=api.step(28);

    api.resetFixture({roomIndex:13,x:2,face:1});
    const incoming=api.step(140);
    press('k');
    const reflected=api.step(55);

    api.resetFixture({roomIndex:13,x:2.5,face:1});
    const cuts=[];
    for (let n=0;n<3;n++) {
      press('j');
      const state=api.step(53);
      cuts.push([state.combo,state.foes[0].hp]);
    }
    return {timings,falseBlocks,blocked:parried.vitality,stun:parried.foes[0].stagger,
      counter:counter.walkerHp,incoming:incoming.shots.length,reflected:reflected.foes[0].hp,health:reflected.vitality,cuts};
  });
  assert.deepEqual(checks.falseBlocks,[]);
  assert.deepEqual(checks.timings,Array.from({length:24},(_,i)=>34+i));
  assert.equal(checks.blocked,3);
  assert.ok(checks.stun>1);
  assert.equal(checks.counter,1);
  assert.equal(checks.incoming,1);
  assert.equal(checks.reflected,2);
  assert.equal(checks.health,3);
  assert.deepEqual(checks.cuts,[[1,3],[2,2],[3,0]]);
  assert.deepEqual(diagnostics.pageErrors,[]);
  return checks;
}

export async function checkChapel({page,diagnostics}) {
  const tap=name=>page.locator('[data-control="'+name+'"]').tap();
  const step=ticks=>page.evaluate(t=>window.__vantaTest.step(t),ticks);
  const run=async (direction,ticks)=>{
    await page.keyboard.down(direction);
    const state=await step(ticks);
    await page.keyboard.up(direction);
    return state;
  };
  await page.evaluate(()=>window.__vantaTest.resetFixture({roomIndex:4,x:-5.95,face:-1}));
  for (let i=0;i<2;i++) { await tap('slash'); await step(72); }
  await run('a',55);
  assert.equal((await step(18)).maxHp,4);
  await tap('passage');
  const entered=await step(1);
  assert.ok(entered.inChapel && !entered.groveLit && entered.foes[0].type==='cantor');
  await page.locator('.touch-map').tap();
  assert.equal(await page.locator('#rooms .here').count(),0);
  const chapel=page.locator('#side-rooms .here[data-side="chapel"]');
  assert.match(await chapel.innerText(),/Briar Chapel/i);
  await page.locator('[data-room="4"]').tap();
  await chapel.tap();
  assert.match(await page.locator('#room-card').innerText(),/Briar Chapel[\s\S]+Thorn Mantle/i);
  await page.locator('#map-resume').tap();
  await page.keyboard.down('d');
  await step(172);
  await tap('parry');
  const blocked=await step(27);
  await page.keyboard.up('d');
  assert.ok(blocked.parryFlash>0 && blocked.foes[0].stagger>0);
  await step(14);
  for (let hit=0;hit<5;hit++) {
    await tap('slash');
    await step(hit===2 ? 70 : 53);
  }
  const won=await step(1);
  assert.ok(won.groveLit && won.thornMantle && !won.deaths && !won.bossDefeated);
  await page.reload();
  await page.locator('#continue-button').tap();
  await page.locator('.touch-map').waitFor();
  const restored=await step(1);
  assert.ok(restored.roomIndex===4 && !restored.inChapel && restored.thornMantle && restored.groveLit);
  assert.equal(restored.maxHp,4);
  await page.keyboard.press('i');
  assert.match(await page.locator('#discoveries').textContent(),/Thorn Mantle/);
  await page.locator('#map-resume').tap();
  await page.keyboard.press('e');
  const quiet=await step(10);
  assert.ok(quiet.inChapel && quiet.groveLit && quiet.foes.length===0);
  await tap('passage');
  const health = await page.evaluate(()=>{
    const api=window.__vantaTest;
    const close=()=>window.__vantaSetHero(api.state().foes[0].x-1.3,1);
    api.step();
    close();
    const hit=api.step(100);
    for (let i=0;i<240 && api.state().foes[0].state!=='lunge';i++) api.step();
    close();
    window.__vantaKey('press','k');
    const healed=api.step(10);
    return [hit.vitality,healed.vitality];
  });
  assert.deepEqual(health,[3,4]);
  assert.deepEqual(diagnostics.pageErrors,[]);
  return {defeated:won.foes[0].hp===0,restored:restored.thornMantle,health};
}
