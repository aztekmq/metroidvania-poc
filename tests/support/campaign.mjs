// Runs in the browser. Read the live campaign and feed only normal key events.
// The recorded inputs, not the decisions below, are used during replay.
export function playCampaign() {
  const api = window.__vantaTest;
  const {gaps} = api.campaign();
  const events = [];
  const milestones = [];
  let state = api.state();
  let held = null;
  let bellJump = null;
  let previousProgress = '';
  let lastProgressTick = 0;

  const send = (kind, key) => {
    events.push({tick: state.tick, kind, key});
    window.__vantaKey(kind, key);
  };
  const press = key => send('press', key);
  const move = key => {
    if (held === key) return;
    if (held) send('up', held);
    if (key) send('down', key);
    held = key;
  };

  while (!state.depthComplete && state.tick < 36000) {
    const {roomIndex: room, controllerX: x, grounded, echoStep, bellRung, sealVisible, wardenHp, tick} = state;
    const progress = [room, state.sealHp, echoStep, bellRung, wardenHp].join('/');
    if (progress !== previousProgress) {
      milestones.push({room, tick, echoStep, bellRung, sealHp: state.sealHp, wardenHp, hp: state.vitality, deaths: state.deaths});
      previousProgress = progress;
      lastProgressTick = tick;
    }
    // Allow 12 simulated seconds per objective, including an entire room
    // crossing or several Warden counter windows.
    if (tick - lastProgressTick > 1440 || state.deaths) break;
    if (!document.querySelector('#vision').hidden) {
      if (!echoStep || !document.querySelector('#vision').classList.contains('training')) throw new Error('Unexpected screen during the campaign');
      move(null);
      press('Enter');
      if (!document.querySelector('#vision').hidden) throw new Error('Could not leave Echo Step practice');
    }
    const returning = echoStep && !bellRung;
    const direction = returning ? -1 : 1;
    const gap = gaps[room][0];
    const nearGap = gap && (direction > 0 ? gap.left - x : x - gap.right);
    const canAttack = state.attackCooldown === 0 && !state.hurtTimer;

    if (sealVisible && x >= state.sealX - 2.25) {
      move(null);
      if (canAttack) press('j');
    } else if (room === 21 && !state.bossDefeated && x >= -2.8) {
      move(null);
      const distance = state.wardenX - x;

      if (state.counterWindow > .48 && distance < 2.32 && canAttack) press('j');
      const danger = state.shots.some(shot =>
        Math.abs(shot.x - x) < .68 && shot.y > .5 && shot.y < (shot.vy < -2 ? 2.5 : 2.1));
      if (danger && !state.dashCooldown) press('l');
    } else {
      move(returning ? 'a' : 'd');
      if (room === 8 && returning) {
        if (grounded && x <= 7.8 && bellJump === null) {
          press(' ');
          bellJump = tick;
        } else if (tick - bellJump === 44) press(' ');
      } else if (room === 8 && bellRung && grounded && x > 6.3) {
        press('e');
      } else if (grounded && room === 10 && returning && x < 5.1 && x > 4.1) {
        press(' ');
      } else if (grounded && room === 15 && Math.abs(x) < 1.2) {
        press(' ');
      } else if (grounded && nearGap > 0 && nearGap <= .9) {
        press(' ');
      } else if (grounded && !state.dashCooldown && (
        (room === 1 && x > 6.3) ||
        ([5, 11, 15, 17, 20, 21].includes(room) && Math.abs(x) < 1.3) ||
        ([13, 15, 17].includes(room) && direction > 0 && x > 1.6 && x < 2.4) ||
        ([13, 15].includes(room) && direction < 0 && x < 5.5 && x > 4) ||
        (room === 7 && x > 2.5) ||
        (room === 10 && x > 3 && direction > 0) ||
        (room === 23 && Math.abs(x) < 1))) {
        press('l');
      } else if (state.walkerHp > 0 && canAttack) press('j');
    }
    const previous = state;
    state = api.step();
    if (state.vitality < previous.vitality) milestones.push({room, tick, hp: state.vitality, x, reason: document.querySelector('#depth-status').textContent});
  }
  move(null);
  return {events, milestones, final: state};
}
