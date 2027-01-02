import assert from 'node:assert/strict';

async function atEntrance(page,id,x) {
  return page.evaluate(({id,x})=>{
    window.__vantaEnterRoom(id);
    window.__vantaSetHero(x,1);
    return window.__vantaTest.step();
  },{id,x});
}

const advance=(page,n=1)=>page.evaluate(n=>window.__vantaTest.step(n),n);
async function passage(page,label) {
  const door=page.locator('.touch-passage');
  assert.equal(await door.textContent(),label);
  await door.tap();
  return advance(page);
}
async function resume(page) {
  assert.equal(await page.locator('#save-error').isVisible(),false);
  await page.reload();
  await page.locator('#continue-button').tap();
  await page.locator('.touch-map').waitFor();
  return advance(page);
}

// Only the starting room and position are fixtures. Read the tell or
// incoming shot, parry, then close in and strike using the regular controls.
async function duel(page,ability) {
  const result=await page.evaluate(()=>{
    const api=window.__vantaTest;
    let s=api.step(),foe=s.foes[0],parried=false,approaching=false;
    const moves=new Set(),start=foe.hp;
    for(let i=0;i<1200 && foe.hp>0 && !s.deaths;i++) {
      const distance=foe.x-s.controllerX;
      const approach=distance>1.95;
      if (approach!==approaching) window.__vantaKey(approach?'down':'up','d');
      approaching=approach;
      moves.add(foe.state);
      const bolt=s.shots.some(shot=>shot.vx<0 && shot.y<1.8 && shot.x>s.controllerX && shot.x-s.controllerX<1.1);
      if ((foe.state==='lunge' && distance<2.4) || bolt) window.__vantaKey('press','k');
      if (!s.guard && !s.attackCooldown && distance<2.3 && (foe.stagger || foe.state==='recovery' || s.combo))
        window.__vantaKey('press','j');
      s=api.step();
      foe=s.foes[0];
      parried ||= s.parryFlash>0;
    }
    window.__vantaKey('up','d');
    const {hooks,gale,deaths,vitality}=api.step(65);
    return {type:foe.type,start,end:foe.hp,parried,moves:[...moves],deaths,hooks,gale,vitality};
  });
  assert.ok(result[ability] && result.parried && result.start>=7 && !result.end && !result.deaths,JSON.stringify(result));
  assert.ok(result.moves.includes('windup'));
  return result;
}

export async function checkClimb({page,diagnostics}) {
  await atEntrance(page,1,-6.6);
  const ascend=async()=>{
    await page.keyboard.down('a');
    await page.locator('[data-control=jump]').tap();
    const held=await advance(page,166);
    await page.keyboard.up('a');
    return held;
  };
  // Stop on the wall before ordinary movement would leave the room.
  await page.keyboard.down('a');
  await page.keyboard.press('Space');
  const locked=await advance(page,43);
  await page.keyboard.up('a');
  assert.ok(!locked.climbing && locked.roomIndex===1 && locked.heroY<1.3);
  await atEntrance(page,3,-4.4);
  assert.equal((await passage(page,'Hookworks')).area,'kiln');
  const smith=await duel(page,'hooks');
  assert.equal(smith.type,'smith');
  assert.ok(smith.moves.includes('lunge'));
  const restored=await resume(page);
  assert.ok(restored.hooks && !restored.gale && restored.roomIndex===3 && !restored.area);
  assert.equal((await passage(page,'Hookworks')).foes.length,0);
  await passage(page,'Return');
  const crossed=[];
  for (const [id,to] of [[1,7],[7,1],[6,14],[14,6]]) {
    await atEntrance(page,id,-6.6);
    assert.ok((await ascend()).climbing);
    assert.ok((await advance(page,45)).climbing,'lost grip while releasing left');
    await page.locator('[data-control=jump]').tap();
    const ledge=await advance(page,106);
    assert.ok(ledge.grounded && ledge.heroY>4 && !ledge.deaths);
    const exit=await passage(page,'High pass');
    assert.equal(exit.roomIndex,to);
    crossed.push([id,to]);
  }
  assert.deepEqual(diagnostics.pageErrors,[]);
  return {smith,crossed};
}

export async function checkGale({page,diagnostics}) {
  const locked=await atEntrance(page,7,4.85);
  assert.equal(locked.passage,'');
  await page.keyboard.press('Space');
  await page.keyboard.press('l');
  assert.ok(!(await advance(page,10)).dashCooldown);
  await atEntrance(page,6,-4.6);
  assert.equal((await passage(page,'Wind Foundry')).area,'aerie');
  const lockedVolley = await page.evaluate(() => {
    const api=window.__vantaTest;
    const initial=api.state();
    const foe=initial.foes[0];
    window.__vantaSetHero(foe.x+3,1);
    api.step();
    window.__vantaSetHero(foe.x-3,-1);
    const released=api.step(80);
    return {state:released.foes[0].state,shots:released.shots.map(shot=>shot.vx)};
  });
  assert.equal(lockedVolley.state,'recovery');
  assert.deepEqual(lockedVolley.shots,[4.3,4.3]);
  // Start the ordinary duel from a fresh optional-room state so the isolated
  // direction check cannot change the next player's projectile timing.
  await atEntrance(page,6,-4.6);
  assert.equal((await passage(page,'Wind Foundry')).area,'aerie');
  const harrier=await duel(page,'gale');
  assert.equal(harrier.type,'harrier');
  const restored=await resume(page);
  assert.ok(!restored.hooks && restored.gale && restored.roomIndex===6);
  await atEntrance(page,7,4.85);
  const crossed=[];
  for (const [dir,name,to] of [['d','Clapper Alcove',16],['a','Choir Nave',7]]) {
    assert.equal((await passage(page,'Skybridge')).area,'span');
    await page.keyboard.down(dir);
    const lip=await advance(page,112);
    assert.ok(lip.grounded && Math.abs(lip.controllerX)<4);
    await page.locator('[data-control=jump]').tap();
    await advance(page,38);
    await page.locator('[data-control=dash]').tap();
    const dash=await advance(page,18);
    assert.equal(dash.travelMode,'dash');
    assert.ok(!dash.grounded && dash.heroY>1);
    const landed=await advance(page,149);
    await page.keyboard.up(dir);
    assert.ok(landed.grounded && landed.area==='span' && !landed.deaths && landed.vitality===3);
    assert.equal((await passage(page,name)).roomIndex,to);
    crossed.push(to);
  }
  await page.locator('.touch-map').tap();
  await page.locator('[data-side=span]').tap();
  assert.match(await page.locator('#room-card').innerText(),/Skybridge/i);
  await page.locator('#map-resume').tap();
  assert.deepEqual(diagnostics.pageErrors,[]);
  return {harrier,lockedVolley,crossed};
}

export async function checkWater({page,diagnostics}) {
  const trial=await page.evaluate(()=>{
    const api=window.__vantaTest;
    const press=key=>window.__vantaKey('press',key);
    const leap=()=>{press(' ');api.step(46);press(' ');return api.step(115);};
    api.resetFixture({roomIndex:0,x:-1.2,face:1});
    const locked=leap();
    api.resetFixture({roomIndex:0,x:-1.2,face:1,bellApproach:true});
    const routes=[];
    for (const [id,x] of [[0,-1.2],[11,-1.7],[5,6],[17,6],[12,-2]]) {
      window.__vantaEnterRoom(id);
      window.__vantaSetHero(x,1);
      const lower=leap(),upper=leap();
      press('e');
      const exit=api.step();
      routes.push({id,first:lower.heroY,second:upper.heroY,gate:upper.passage,to:exit.roomIndex});
    }
    const {drained,deaths,passage}=api.step();
    return {locked:locked.heroY,routes,drained,deaths,passage};
  });
  assert.equal(trial.locked,0);
  assert.deepEqual(trial.routes.map(r=>r.to),[11,0,17,5,12]);
  assert.ok(trial.routes.every(r=>r.first>1 && r.second-r.first>1.3));
  assert.equal(trial.routes.at(-1).gate,'Drain basin');
  assert.ok(trial.drained && !trial.deaths && trial.passage==='Pump lift');
  const restored=await resume(page);
  assert.ok(restored.drained && restored.roomIndex===12);
  assert.equal((await passage(page,'Pump lift')).roomIndex,3);
  const dry=await page.evaluate(()=>{
    const api=window.__vantaTest;
    return [1,3,12,14,15].map(id=>{
      window.__vantaEnterRoom(id);
      const {left,right}=api.campaign().gaps[id][0];
      window.__vantaSetHero(left-.65,1);
      window.__vantaKey('down','d');
      const crossed=api.step(92);
      window.__vantaKey('up','d');
      return crossed.grounded && !crossed.deaths && crossed.controllerX>right && crossed.heroY===0 && crossed.vitality===3;
    });
  });
  assert.deepEqual(dry,[true,true,true,true,true]);
  assert.deepEqual(diagnostics.pageErrors,[]);
  return {...trial,dry:dry.length};
}
