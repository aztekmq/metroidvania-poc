import assert from 'node:assert/strict';

const key='echoes-vanta-save-v3';

export async function fullStorage({page,diagnostics}) {
  const bytes = ()=>page.evaluate(()=>window.__vantaTest.saveBytes());
  const dialog = page.locator('#save-error');
  const retry = page.locator('#save-retry');
  const failOn = target=>page.evaluate(target=>window.blockWrite=target,target);
  await page.evaluate(()=>{
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function(name,value) {
      if (window.blockWrite===name) throw new DOMException('Storage full','QuotaExceededError');
      return set.call(this,name,value);
    };
    window.__vantaEnterRoom(1);
  });
  for (const [target,room] of [[key+'.backup',2],[key,3]]) {
    const before=await bytes();
    await failOn(target);
    await page.evaluate(id=>window.__vantaEnterRoom(id),room);
    await dialog.waitFor({timeout:4000});
    assert.match(await dialog.innerText(),/storage is full/i);
    assert.deepEqual(await bytes(),before);
    await page.keyboard.press('Escape');
    await retry.click();
    assert.ok(await dialog.isVisible());
    const frozen=await page.evaluate(()=>{
      const api=window.__vantaTest;
      window.__vantaKey('down','d');
      return [api.state().tick,api.step(100).tick,window.__vantaEnterRoom(4)];
    });
    assert.deepEqual(frozen,[frozen[0],frozen[0],false]);
    assert.deepEqual(await bytes(),before);
    await failOn(null);
    await retry.click();
    assert.ok(await dialog.isHidden());
    const after=await bytes();
    assert.equal(after.backup,before.primary);
    assert.equal(JSON.parse(after.primary).roomIndex,room);
    assert.equal(JSON.parse(after.primary).revision,JSON.parse(before.primary).revision+1);
    assert.ok(await page.evaluate(()=>window.__vantaTest.step().tick)>frozen[0]);
  }
  await page.keyboard.press('m');
  await page.locator('#map-title').click();
  const before=await bytes();
  await failOn(key);
  page.once('dialog',prompt=>prompt.accept());
  await page.locator('#start-button').click();
  await dialog.waitFor({timeout:4000});
  assert.deepEqual(await bytes(),before);
  await failOn(null);
  await retry.click();
  await page.locator('#intro-skip').click();
  assert.equal(JSON.parse((await bytes()).primary).roomIndex,0);
  assert.deepEqual(diagnostics.pageErrors,[]);
  return {retries:3};
}

export async function earlyBell({page}) {
  const result=await page.evaluate(()=>{
    const api=window.__vantaTest, press=window.__vantaKey;
    api.resetFixture({roomIndex:8,x:6.65,face:-1});
    press('press',' ');
    const ledge=api.step(72);
    press('down','a');
    press('press',' ');
    api.step(86);
    press('up','a');
    const balcony=api.step(12);
    return {lower:ledge.heroY,upper:balcony.heroY,x:balcony.controllerX,grounded:balcony.grounded,
      echoStep:balcony.echoStep,bell:balcony.bellRung,cue:document.querySelector('#lesson').innerText};
  });
  assert.equal(result.lower,1.25);
  assert.equal(result.upper,1.78);
  assert.ok(Math.abs(result.x-3.25)<1.05 && result.grounded && !result.echoStep && !result.bell);
  assert.match(result.cue,/clapper/i);
  assert.doesNotMatch(result.cue,/too high|unreachable/i);
  return result;
}

export async function patrols({page}) {
  const checks=await page.evaluate(()=>{
    const api=window.__vantaTest;
    const {gaps}=api.campaign();
    let trials=0;
    for (const [id,list] of gaps.entries()) {
      if (!list.length) continue;
      for (const x of [1,5.65]) {
        if (list.some(gap=>x>gap.left && x<gap.right)) continue;
        api.resetFixture({roomIndex:id,x,face:1});
        for(let t=0;t<330;t++) {
          const state=api.step();
          for(const foe of state.foes) {
            trials++;
            if(list.some(gap=>foe.x>=gap.left-.45 && foe.x<=gap.right+.45)) return {id,t,foe};
          }
        }
      }
    }
    return {trials};
  });
  assert.ok(checks.trials>=2000,JSON.stringify(checks));
  return checks;
}
