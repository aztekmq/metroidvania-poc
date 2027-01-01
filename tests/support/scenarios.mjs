import {createTrace} from './trace.mjs';

// Measure the approach using the live controller, then replay from the same
// entrance with the jump recorded as a concrete tick, independent of frame rate.
export async function gapTrace(page, roomIndex, face, distance, {offset = 0, seed = 'traversal', backend} = {}) {
  const fixture = {roomIndex, face, x: -8.3 * face};
  const key = face > 0 ? 'd' : 'a';
  const approach = await page.evaluate(({fixture, key, distance}) => {
    const api = window.__vantaTest;
    const gap = api.campaign().gaps[fixture.roomIndex][0];
    const edge = fixture.face > 0 ? gap.left : gap.right;
    api.resetFixture(fixture);
    window.__vantaKey('down', key);
    let current = api.state();
    while ((edge - current.controllerX) * fixture.face > distance && current.tick < 600) current = api.step();
    window.__vantaKey('up', key);
    if (current.tick === 600 || current.deaths) throw new Error('could not reach takeoff');
    return current.tick;
  }, {fixture, key, distance});
  const jump = Math.max(0, approach + offset);
  return createTrace({seed, fixture, backend, ticks: jump + 155, kind: 'gap-crossing', events: [
    {tick: 0, kind: 'down', key}, {tick: jump, kind: 'press', key: ' '}, {tick: jump + 94, kind: 'up', key}
  ]});
}

function seededRandom(value) {
  let hash = 2166136261;
  for (const char of String(value)) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return () => {
    hash += 0x6D2B79F5;
    let t = hash;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function explorationPlan(seed, gaps) {
  const random = seededRandom(seed);
  const pick = limit => Math.floor(random() * limit);
  const rooms = gaps.flatMap((list, room) => list.length ? [room] : []);
  const plan = [];
  for (let i = 0; i < 6; i++) {
    const roomIndex = rooms.splice(pick(rooms.length), 1)[0];
    plan.push({roomIndex, face: random() < .5 ? 1 : -1, distance: i % 2 ? .9 : 1.4, offset: pick(3) - 1});
  }
  for (let i = 0; i < 6; i++) {
    const face = random() < .5 ? 1 : -1;
    const key = face > 0 ? 'd' : 'a';
    const pause = 8 + pick(16);
    const fixture = {roomIndex: pick(gaps.length), x: Number((random() * 15 - 7.5).toFixed(3)), face};
    plan.push(createTrace({seed, fixture, kind: 'invariants', ticks: 80 + pick(60), events: [
      {tick: 0, kind: 'down', key}, {tick: pick(7), kind: 'press', key: ' '},
      {tick: pause, kind: 'press', key: 'm'}, {tick: pause + 15, kind: 'press', key: 'm'},
      {tick: pause + 16, kind: 'up', key}, {tick: pause + 17, kind: 'down', key: face > 0 ? 'a' : 'd'}
    ]}));
  }
  for (const face of [1, -1]) {
    const fixture = {roomIndex: 2, x: -2.2 * face, face, distance: 1.6 + pick(7) / 10};
    plan.push(createTrace({seed, fixture, kind: 'attack-hit', ticks: 85, events: [{tick: 1 + pick(35), kind: 'press', key: 'j'}]}));
  }
  return plan;
}
