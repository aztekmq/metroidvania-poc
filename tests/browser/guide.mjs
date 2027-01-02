import assert from 'node:assert/strict';

// Observe decoded sources at the Web Audio boundary. A successful request
// alone would miss silent files, a locked AudioContext or a broken cue.
export function observeSound() {
  window.startedSounds = [];
  const start = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (...args) {
    const result = start.apply(this,args);
    const samples = this.buffer.getChannelData(0);
    const from = Math.floor((args[1] || 0)*this.buffer.sampleRate);
    const to = Math.min(samples.length,from+Math.floor((args[2] || 1)*this.buffer.sampleRate));
    const audible = samples.subarray(from,to).some(value => Math.abs(value) > .001);
    window.startedSounds.push({loop:this.loop,offset:args[1],audible,state:this.context.state});
    return result;
  };
}

export async function checkGuide({page, diagnostics}) {
  const step = count => page.evaluate(count => window.__vantaTest.step(count),count);
  const readSave = () => page.evaluate(()=>localStorage.getItem('echoes-vanta-save-v3'));
  const save = await readSave();
  const initial = (await step(120)).tick;
  assert.equal(initial,0);
  assert.match(await page.locator('#vision-title').textContent(),/silent bell/i);
  await page.locator('#vision-next').click();
  assert.match(await page.locator('#vision-title').textContent(),/Warden/);
  await page.keyboard.press('Enter');
  assert.match(await page.locator('#vision-title').textContent(),/Pilgrim/);
  await page.keyboard.press('Enter');
  assert.equal(await page.locator('#vision').isVisible(),false);
  await page.waitForFunction(()=>window.startedSounds.filter(s=>s.loop).length===6);
  assert.equal(await page.evaluate(()=>window.__vantaAudio.currentCue()),'floodline');
  await page.keyboard.press('F1');
  assert.ok(await page.locator('#about-panel').isVisible());
  assert.match(await page.locator('#developer').innerText(),/Rob Lee[\s\S]+Middleware\/Software Engineer[\s\S]+never been a gamer[\s\S]+never even played[\s\S]+prove a point/i);
  assert.equal(await page.locator('#developer img').evaluate(async img=>{ await img.decode(); return img.naturalWidth; }),460);
  assert.equal(await page.locator('#developer a').getAttribute('href'),'https://github.com/aztekmq');
  await page.locator('#learn-controls').click();
  assert.match(await page.locator('#control-list').textContent(),/Space/);
  await page.locator('[data-page="map"]').click();
  assert.equal(await page.locator('#rooms button').count(),24);
  assert.equal(await page.locator('.here').getAttribute('data-room'),'0');
  assert.equal(await page.locator('.goal').getAttribute('data-room'),'1');
  await page.locator('[data-room="6"]').click();
  assert.match(await page.locator('#room-card').textContent(),/Unexplored/);
  await page.locator('[data-page="sound"]').click();
  await page.locator('#mute-all').click();
  assert.equal(await page.locator('#mute-all').getAttribute('aria-pressed'),'true');
  await page.locator('#mute-all').click();
  await page.locator('[data-page="journal"]').click();
  assert.equal(await page.locator('#replay-step').isVisible(),false);
  await page.locator('#replay-intro').click();
  await page.locator('#intro-skip').click();
  assert.ok(await page.locator('#journal-panel').isVisible());
  assert.equal((await step(120)).tick,initial);
  assert.equal(await readSave(),save);
  await page.keyboard.press('Escape');
  await page.keyboard.down('d');
  await step(136);
  assert.match(await page.locator('#lesson strong').textContent(),/Jump now/);
  await page.keyboard.press('Space');
  await step(32);
  assert.match(await page.locator('#lesson strong').textContent(),/In the air/);
  const landed = await step(70);
  await page.keyboard.up('d');
  assert.ok(landed.grounded && landed.deaths===0 && landed.vitality===3);
  assert.match(await page.locator('#lesson strong').textContent(),/Across safely/);
  const sounds = await page.evaluate(()=>window.startedSounds);
  assert.ok(sounds.some(s=>!s.loop && s.offset===.58 && s.audible && s.state==='running'));
  assert.ok(sounds.filter(s=>s.loop).every(s=>s.audible));
  await page.keyboard.press('i');
  await page.locator('#map-title').click();
  await page.keyboard.press('?');
  assert.ok(await page.locator('#about-panel').isVisible());
  assert.ok(!await page.locator('[data-page="map"]').isVisible());
  await page.keyboard.press('Escape');
  await page.locator('#continue-button').click();
  await page.waitForFunction(()=>document.querySelector('#depth-status').textContent.includes('CONTINUE DESCENT'));
  assert.ok(!await page.locator('#vision').isVisible());
  await page.evaluate(()=>window.__vantaEnterRoom(6));
  await page.waitForFunction(()=>window.__vantaAudio.currentCue()==='choir');
  await page.evaluate(()=>window.__vantaEnterRoom(12));
  await page.waitForFunction(()=>window.__vantaAudio.currentCue()==='reservoir');
  await page.evaluate(()=>window.__vantaEnterRoom(21));
  await page.waitForFunction(()=>window.__vantaAudio.currentCue()==='warden');
  assert.deepEqual(diagnostics.pageErrors,[]);
  return {rooms:24, loops:sounds.filter(s=>s.loop).length, cues:['opening','floodline','choir','reservoir','warden'], deaths:landed.deaths};
}

export async function checkTouchGuide({page, diagnostics}) {
  const tap = selector => page.locator(selector).tap();
  await tap('#intro-skip');
  await tap('.touch-map');
  for (const [width,height] of [[320,568],[390,664],[667,320],[844,390]]) {
    await page.setViewportSize({width,height});
    const bad = await page.locator('#rooms button, .atlas nav button, #map-resume').evaluateAll(nodes=>
      nodes.filter(node=>{
        const r=node.getBoundingClientRect();
        return r.left<0 || r.right>innerWidth || !node.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
      }).map(node=>node.getAttribute('aria-label') || node.textContent));
    assert.deepEqual(bad,[]);
    await tap('[data-room="1"]');
    assert.match(await page.locator('#room-card').textContent(),/Silt Sluice/);
  }
  await tap('[data-page="about"]');
  await tap('#learn-controls');
  assert.match(await page.locator('#control-list').textContent(),/Use lift/);
  await tap('#map-resume');
  const state = await page.evaluate(()=>{
    const api = window.__vantaTest;
    api.resetFixture({roomIndex:17,x:2.98,face:1});
    for (let i=0;i<2;i++) {
      window.__vantaKey('press','j');
      api.step(70);
    }
    // Each impact pushes the sword arm back. Step up to the exposed clapper.
    if (api.state().sealHp !== 0) throw new Error('Seal stayed closed');
    window.__vantaKey('down','d');
    api.step(32);
    window.__vantaKey('up','d');
    return api.state();
  });
  assert.ok(state.echoStep && !state.deaths);
  await page.evaluate(()=>{
    const jump = document.querySelector('#try-jump');
    jump.click();
    jump.click();
  });
  await page.waitForFunction(()=>document.querySelector('#demo-cue').textContent.includes('Missed'));
  await tap('#try-jump');
  await page.waitForFunction(()=>document.querySelector('#demo-cue').textContent.includes('again'));
  assert.equal(await page.evaluate(()=>window.__vantaTest.step(300).tick),state.tick);
  await tap('#vision-next');
  await tap('.touch-map');
  assert.equal(await page.locator('.goal').getAttribute('data-room'),'8');
  await tap('[data-page="journal"]');
  await tap('#replay-step');
  await tap('#vision-next');
  await tap('#map-resume');
  assert.equal(await page.evaluate(()=>window.__vantaTest.step(1).tick),state.tick+1);
  assert.deepEqual(diagnostics.pageErrors,[]);
  return {viewports:4, ability:state.echoStep};
}
