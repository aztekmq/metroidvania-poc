import {strict as assert} from 'node:assert';
import {readFile} from 'node:fs/promises';
import {launchBrowser} from '../tests/support/browser-fixtures.mjs';

const base = new URL(process.argv[2]);
const revision = (await readFile('dist/revision.txt','utf8')).trim();
const browser = await launchBrowser();
try {
  const page = await browser.newPage({viewport:{width:1280,height:720}});
  const errors = [];
  page.on('pageerror', error=>errors.push(error.message));
  page.on('requestfailed', request=>errors.push(request.url()+' '+request.failure()?.errorText));
  page.on('request', request=>{
    if (new URL(request.url()).origin!==base.origin) errors.push('External dependency '+request.url());
  });
  // A new tag can take a few seconds to become routable at the edge.
  const endpoint = new URL('revision.txt',base).href;
  let observed;
  for (let attempt=0; attempt<12; attempt++) {
    const response = await page.request.get(endpoint);
    observed = (await response.text()).trim();
    if (response.ok() && observed===revision) break;
    await new Promise(resolve=>setTimeout(resolve,2000));
  }
  assert.equal(observed,revision,'wrong revision');
  for (const file of ['/tests/fixtures/regression-issues.json','/.git/config','/server.sh','/package.json']) {
    assert.equal((await page.request.get(new URL(file,base).href)).status(),404,file);
  }
  await page.goto(base.href);
  await page.getByRole('button',{name:/Begin descent/i}).click();
  await page.getByRole('button',{name:'Skip intro'}).click();
  // Poll from Node so the live origin can forbid JavaScript eval.
  async function waitForTickAfter(x) {
    const until = Date.now()+45000;
    while (Date.now()<until) {
      if (errors.length) throw new Error(errors.join('\n'));
      const current = await page.evaluate(()=>window.__prompt03Metrics);
      if (current?.tick>1 && (x===undefined || current.controllerX>x+.1)) return;
      await new Promise(resolve=>setTimeout(resolve,75));
    }
    throw new Error('Timed out waiting for the game to advance');
  }
  await waitForTickAfter();
  const result = await page.evaluate(async ()=>{
    const sources = [...document.images].map(img=>img.decode());
    for (const name of ['floodline','choir','reservoir','sunken','relics','stonework']) {
      const image = new Image();
      image.src = 'assets/environments/'+name+'.png';
      sources.push(image.decode());
    }
    await Promise.all(sources);
    const {backend,roomIndex,vitality,controllerX} = window.__prompt03Metrics;
    return {backend,roomIndex,vitality,controllerX,asset:document.querySelector('#depth-asset-status').textContent};
  });
  assert.equal(result.roomIndex,0);
  assert.equal(result.backend,'C++ WASM');
  assert.match(result.asset,/GLB \/ RIGGED/);
  assert.equal(result.vitality,3);
  await page.keyboard.down('d');
  await waitForTickAfter(result.controllerX);
  await page.keyboard.up('d');
  assert.deepEqual(errors,[]);
  console.log('Verified',base.origin,revision,result);
} finally {
  await browser.close();
}
