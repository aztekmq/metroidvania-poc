const keys = new Set(['Enter', ' ', 'a', 'd', 'w', 's', 'm', 'j', 'k', 'l', 'e', 'Shift', 'ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown']);
const rules = new Set(['campaign-complete', 'gap-crossing', 'attack-hit', 'movement', 'safe-respawn', 'invariants']);
const maxTicks = 36000;

export function createTrace({seed, fixture, ticks, events, kind, backend = 'C++ WASM', blockPilgrim = false}) {
  return {
    version: 2, seed, viewport: {width: 1280, height: 720},
    environment: {backend, fixedStepHz: 120, blockPilgrim},
    fixture, ticks, events, assertion: {kind, expected: true}
  };
}

export function validateTrace(trace) {
  if (!trace || typeof trace !== 'object') throw new Error('trace must be a JSON object');
  if (![1, 2].includes(trace.version)) throw new Error(`unsupported trace version: ${trace.version ?? 'missing'}`);
  const legacy = trace.version === 1;
  const time = legacy ? 'atMs' : 'tick';
  if (!Array.isArray(trace.events) || !trace.events.length || trace.events.length > 10000) throw new Error('trace.events must be a non-empty bounded array');
  let previous = 0;
  for (const [index, event] of trace.events.entries()) {
    if (!event || !['down', 'up', 'press'].includes(event.kind)) throw new Error(`event ${index} has an unsupported kind`);
    if (!keys.has(event.key)) throw new Error(`event ${index} has an unsupported key`);
    if (!Number.isFinite(event[time]) || event[time] < previous) throw new Error(`event ${index} has a non-monotonic ${time}`);
    if (!legacy && !Number.isInteger(event.tick)) throw new Error('event tick must be an integer');
    previous = event[time];
  }
  if (!['C++ WASM', 'JS FALLBACK'].includes(trace.environment?.backend) || trace.environment.fixedStepHz !== 120) throw new Error('trace requires a supported backend at 120 Hz');
  if (!['width', 'height'].every(key => Number.isInteger(trace.viewport?.[key]) && trace.viewport[key] > 0 && trace.viewport[key] <= 4096)) throw new Error('invalid trace viewport');
  if (!rules.has(trace.assertion?.kind) || trace.assertion.expected !== true) throw new Error('missing or unsupported trace assertion');
  const ticks = legacy ? Math.ceil(previous * .12) : trace.ticks;
  if (!Number.isInteger(ticks) || ticks < 1 || ticks > maxTicks || (!legacy && previous > ticks)) throw new Error('invalid trace tick budget');
  const fixture = trace.fixture;
  if (trace.assertion.kind === 'campaign-complete') {
    if (fixture) throw new Error('campaign replay must start at Begin Descent');
  } else {
    if (legacy || !Number.isInteger(fixture?.roomIndex) || fixture.roomIndex < 0 || fixture.roomIndex > 23 ||
        ![1, -1].includes(fixture.face) || !Number.isFinite(fixture.x) || Math.abs(fixture.x) > 8.3) throw new Error('invalid trace fixture');
    if (trace.assertion.kind === 'attack-hit' && !(fixture.roomIndex === 2 && Number.isFinite(fixture.distance) && fixture.distance > 0 && fixture.distance <= 2.9)) throw new Error('invalid combat fixture');
  }
  if (!legacy) return trace;
  // Old reports have no simulation clock. Preserve their inputs at the nearest tick.
  return {...trace, version: 2, ticks, events: trace.events.map(({atMs, kind, key}) => ({tick: Math.round(atMs * .12), kind, key}))};
}

// This function runs inside the game page. The driver only sends keyboard events
// and advances the production loop. Assertions observe state after each tick.
export function playTicks(trace) {
  const api = window.__vantaTest;
  const input = window.__vantaKey;
  const {fixture, assertion, events, ticks, environment} = trace;
  if (api.state().backend !== environment.backend) throw new Error(`backend mismatch: expected ${environment.backend}, got ${api.state().backend}`);
  if (fixture) api.resetFixture(fixture);
  if (assertion.kind === 'attack-hit' && !window.__prompt03TestStationaryEnemy(fixture.distance, fixture.face)) throw new Error('walker fixture unavailable');
  const gap = fixture && api.campaign().gaps[fixture.roomIndex][0];
  const crosses = assertion.kind === 'gap-crossing';
  const respawns = assertion.kind === 'safe-respawn';
  if ((crosses || respawns) && !gap) throw new Error('gap fixture unavailable');
  let current = api.state();
  let cursor = 0;
  let airborne = false;
  let landing = null;
  let death = null;
  let paused = false;
  const failure = (rule, message, tick) => ({rule, message, tick, final: current, landing, death});
  const supported = state => state.grounded && (state.onBalcony || (state.heroY === 0 && (state.controllerX < gap.left || state.controllerX > gap.right)));
  const beyond = x => fixture.face > 0 ? x > gap.right : x < gap.left;
  for (let tick = 0; tick <= ticks; tick++) {
    while (events[cursor]?.tick === tick) {
      const {kind, key} = events[cursor++];
      input(kind, key);
      if (key === 'm' && kind !== 'up') paused = !paused;
    }
    if (tick === ticks) break;
    const before = current;
    current = api.step();
    const fail = (rule, message) => failure(rule, message, tick + 1);
    if (paused && (current.tick !== before.tick || current.controllerX !== before.controllerX)) return fail('pause', 'simulation advanced under the map');
    if (!(current.vitality > 0 && current.vitality <= current.maxHp)) return fail('health', 'vitality outside live range');
    if (!(current.controllerVisualDrift <= .01)) return fail('controller-drift', 'controller and visual diverged');
    if (!(current.weaponHandSeparation <= .01)) return fail('weapon-grip', 'weapon separated from grip');
    if (crosses || respawns) {
      if (current.roomIndex !== fixture.roomIndex) return fail('warp', 'unexpected room transition');
      if (!current.grounded) airborne = true;
      if (current.deaths !== before.deaths) {
        death = {tick: tick + 1, x: current.controllerX, y: current.heroY};
        if (crosses) return fail('gap-crossing', 'died before a stable landing');
        if (current.deaths !== 1 || !supported(current) || beyond(current.controllerX)) return fail('safe-respawn', 'repeated or unsafe respawn');
      }
      if (airborne && supported(current) && !landing) landing = {tick: tick + 1, x: current.controllerX, y: current.heroY};
      if (respawns && death && (!supported(current) || beyond(current.controllerX))) return fail('safe-respawn', 'held input carried player off respawn footing');
    }
  }
  let passed;
  switch (assertion.kind) {
    case 'campaign-complete': passed = current.depthComplete && current.bossDefeated && current.echoStep && current.bellRung && current.roomIndex === 23 && current.deaths === 0; break;
    case 'gap-crossing': passed = landing && supported(current) && beyond(current.controllerX) && current.deaths === 0; break;
    case 'safe-respawn': passed = death && current.deaths === 1 && supported(current) && !beyond(current.controllerX); break;
    case 'attack-hit': passed = current.attacks === 1 && current.walkerHp === 2 && !current.deaths; break;
    case 'movement': passed = (current.controllerX - fixture.x) * fixture.face > .1 && !current.deaths; break;
    case 'invariants': passed = current.tick > 0; break;
    default: throw new Error('unsupported assertion');
  }
  if (!passed) return failure(assertion.kind, `${assertion.kind} assertion failed in room ${current.roomIndex}`, ticks);
  return {final: current, landing, death};
}

export async function runTrace(page, trace) {
  const checked = validateTrace(trace);
  const observed = await page.evaluate(playTicks, checked);
  return {status: observed.rule ? 'fail' : 'pass', ...observed};
}
