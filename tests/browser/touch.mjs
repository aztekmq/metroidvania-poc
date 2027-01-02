import assert from 'node:assert/strict';

// Use real hit testing and simultaneous contacts. A click or a synthetic
// keyboard event would still pass if another layer covered the controls.
export async function checkTouchControls({page, context, diagnostics}) {
  const client = await context.newCDPSession(page);
  const control = name => page.locator('[data-control="' + name + '"]');
  const step = ticks => page.evaluate(ticks => window.__vantaTest.step(ticks), ticks);
  const point = async (name, id = 1) => {
    const rect = await control(name).boundingBox();
    assert.ok(rect && rect.width>=44 && rect.height>=44, name + ' needs a usable touch target');
    return {x:rect.x+rect.width/2, y:rect.y+rect.height/2, id};
  };
  const touch = (type,...touchPoints) => client.send('Input.dispatchTouchEvent',{type,touchPoints});

  for (const [width,height] of [[390,664],[320,568],[667,320],[844,390]]) {
    await page.setViewportSize({width,height});
    const obscured = await page.locator('#touch-controls button:visible').evaluateAll(buttons =>
      buttons.filter(button => {
        const {left,right,top,bottom,width,height} = button.getBoundingClientRect();
        return left<0 || right>innerWidth || top<0 || bottom>innerHeight || width<44 || height<44 ||
          !button.contains(document.elementFromPoint(left+width/2,top+height/2));
      }).map(button=>button.outerHTML.slice(0,90)));
    assert.deepEqual(obscured,[]);
    assert.equal(await page.locator('#touch-controls button:visible').count(),7);
  }

  await control('parry').tap();
  assert.ok((await step(1)).guard>0);
  await page.evaluate(()=>window.__vantaTest.resetFixture({roomIndex:0,x:-1.2,face:1}));
  const right = await point('right');
  const left = await point('left');
  const jump = await point('jump',2);
  await touch('touchStart',right);
  const run = await step(136);
  assert.ok(run.controllerX>3 && run.controllerX<4.1);
  await touch('touchStart',right,jump);
  const air = await step(36);
  assert.ok(air.heroY>.9 && air.controllerX>4.1);
  const landed = await step(66);
  assert.ok(landed.grounded && landed.controllerX>6.3 && landed.vitality===3 && !landed.deaths);
  await touch('touchEnd');
  assert.ok(Math.abs((await step(55)).vx)<.02);

  // Sliding and interruptions must release the last direction.
  await page.evaluate(()=>window.__vantaTest.resetFixture({roomIndex:0,x:0,face:1}));
  await touch('touchStart',right);
  assert.ok((await step(15)).vx>0);
  await touch('touchMove',left);
  assert.ok((await step(30)).vx<0);
  await touch('touchCancel');
  assert.ok(Math.abs((await step(60)).vx)<.02);
  await control('slash').tap();
  assert.equal((await step(1)).attacks,1);
  await control('dash').tap();
  const dash = await step(1);
  assert.ok(dash.dashCooldown>0);
  await page.locator('.touch-map').tap();
  assert.equal((await step(60)).tick,dash.tick);
  assert.equal(await control('jump').isVisible(),false);
  await page.locator('#map-resume').tap();
  assert.ok((await step(3)).tick>dash.tick);

  await page.evaluate(()=>window.__vantaTest.resetFixture({roomIndex:1,x:-7.5,face:1}));
  assert.match(await control('passage').innerText(),/ascend/i);
  await control('passage').tap();
  assert.equal((await step(1)).roomIndex,3);
  assert.match(await control('passage').innerText(),/descend/i);
  await control('passage').tap();
  assert.equal((await step(1)).roomIndex,1);
  await page.locator('.touch-map').tap();
  await page.locator('#map-title').tap();
  await page.locator('#continue-button').tap();
  await control('right').waitFor();
  assert.equal((await step(1)).roomIndex,1);
  assert.deepEqual(diagnostics.pageErrors,[]);
  return {viewports:4, gapLanding:landed.controllerX, deaths:landed.deaths, continued:1};
}
