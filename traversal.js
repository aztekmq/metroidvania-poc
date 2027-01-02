export const DT = 1/120;
export const RUN = 4.2;
export const LEAP = 6.4;
export const GRAVITY = -16;
export const HAZARD_HEIGHT = .28;
export const BELL_X = 3.25;
export const EAST_LEDGE = {left:5.7,right:7.7,y:1.25};
export const BALCONY = {left:1.75,right:5.15,y:1.78};

export function landedOn(platform, player, oldY) {
  return player.vy < 0 && oldY >= platform.y && player.y <= platform.y &&
    player.x >= platform.left && player.x <= platform.right;
}

export function underBell(platform, x) {
  return platform.y === BALCONY.y && Math.abs(x-BELL_X) < 1.05;
}

// A prompt promises a safe running jump. Follow the actual controller from
// this velocity until first contact, including the near side of the water.
export function runningJump(core, player, gap, water) {
  if (!player.grounded || player.dash > 0 || player.y !== 0 || player.vx <= 0) return false;
  let {x,vx} = player;
  let y = 0, vy = LEAP;
  for (let tick=0;tick<120;tick++) {
    vx = core.stepHorizontal(vx,1,DT,RUN);
    x += vx*DT;
    vy = core.stepVertical(vy,GRAVITY,DT);
    y += vy*DT;
    if (y < HAZARD_HEIGHT && x >= water.left && x <= water.right) return false;
    if (y <= 0) return x > Math.max(gap.right,water.right);
  }
  return false;
}

// Run left from the gallery entrance, as in the real return journey.
export function practiceRun() {
  return {x:7.8,y:0,vx:-RUN,vy:0,jumps:0,phase:'ready'};
}

export function practiceJump(run) {
  if (run.jumps >= 2 || run.phase === 'landed' || run.phase === 'missed') return false;
  run.jumps++;
  run.onLedge = false;
  run.vy = LEAP;
  run.phase = 'air';
  return true;
}

export function practiceTick(run,core) {
  if (run.phase !== 'air') return;
  const oldY = run.y;
  run.vx = core.stepHorizontal(run.vx,-1,DT,RUN);
  run.x += run.vx*DT;
  // A single jump just clears the lower ledge. Late second inputs can
  // take off there, or in the short fall after leaving its west end.
  if (run.onLedge) {
    if (run.x >= EAST_LEDGE.left) return;
    run.onLedge = false;
    run.vy = -.1;
  }
  run.vy = core.stepVertical(run.vy,GRAVITY,DT);
  run.y += run.vy*DT;
  if (landedOn(BALCONY,run,oldY)) {
    run.y = BALCONY.y;
    run.phase = run.jumps === 2 && underBell(BALCONY,run.x) ? 'landed' : 'missed';
  } else if (landedOn(EAST_LEDGE,run,oldY)) {
    run.onLedge = true;
    run.y = EAST_LEDGE.y;
    run.vy = 0;
  } else if (run.y <= 0) {
    run.y = 0;
    run.phase = 'missed';
  }
}
