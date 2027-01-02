// Both renderers use the same source art, foot anchors and frame boundaries.
// Sheet rows are [y, left, right] in source pixels. Some capes and blades
// extend into the next column of otherwise empty pixels.
export const sheets = {
  pilgrim: 'assets/vanta-pilgrim.png',
  walk: 'assets/vanta-walk-cycle.png',
  action: 'assets/vanta-action-cycle.png',
  choir: 'assets/ash-choir.png',
  adversaries: 'assets/vanta-adversaries.png'
};

export const images = Object.fromEntries(Object.entries(sheets).map(([key, url]) => {
  const image = new Image();
  image.src = url;
  return [key, image];
}));

function frame(sheet, pivot, floor, pixels, rows) {
  return {sheet, pivot, floor, pixels, rows, facing: sheet === 'walk' ? -1 : 1};
}

export const frames = {
  idle: frame('pilgrim', 626, 1381, 1381, [[0, 0, 1129], [1393, 0, 1129]]),
  walk0: frame('walk', 291, 669, 665, [[0, 0, 560], [680, 0, 560]]),
  walk1: frame('walk', 833, 669, 665, [[0, 565, 1080], [680, 565, 1080]]),
  walk2: frame('walk', 1357, 669, 665, [[0, 1090, 1645], [680, 1090, 1645]]),
  walk3: frame('walk', 1901, 669, 665, [[0, 1650, 2172], [680, 1650, 2172]]),
  ready: frame('action', 160, 598, 505, [[85, 0, 300], [610, 0, 300]]),
  windup: frame('action', 490, 598, 505, [[103, 307, 674], [610, 307, 674]]),
  slash: frame('action', 887, 598, 505, [[140, 675, 1200], [388, 675, 1200], [447, 675, 1080], [610, 675, 1080]]),
  follow: frame('action', 1292, 598, 505, [[160, 1205, 1480], [388, 1205, 1480], [447, 1085, 1490], [610, 1085, 1490]]),
  air: frame('action', 1672, 484, 505, [[30, 1475, 1850], [410, 1475, 1850], [494, 1475, 1788]]),
  land: frame('action', 2000, 598, 505, [[224, 1860, 2172], [400, 1860, 2172], [487, 1792, 2172], [610, 1792, 2172]]),
  walker: frame('choir', 568, 1191, 1191, [[0, 0, 1312], [1199, 0, 1312]]),
  sentinel: frame('adversaries', 287, 599, 594, [[0, 60, 500], [610, 60, 500]]),
  casting: frame('adversaries', 892, 580, 594, [[0, 550, 1254], [504, 550, 1254], [520, 550, 925], [592, 550, 925]]),
  warden: frame('adversaries', 345, 1233, 585, [[625, 0, 594], [1050, 0, 594], [1150, 0, 628], [1254, 0, 628]]),
  raised: frame('adversaries', 977, 1233, 585, [[508, 940, 1254], [595, 940, 1254], [787, 600, 1254], [1080, 600, 1254], [1160, 650, 1254], [1254, 650, 1254]])
};

export function pilgrimPose({hurt, attacking, phase, airborne, landing, walking, time, strideDistance, turning}) {
  if (hurt) return 'land';
  if (attacking) return phase < .2 ? 'windup' : phase < .52 ? 'slash' : phase < .85 ? 'follow' : 'ready';
  if (airborne) return 'air';
  if (landing) return 'land';
  if (walking) return 'walk' + (Math.floor(strideDistance == null ? time * 9 : strideDistance / .525) % 4);
  return turning ? 'ready' : 'idle';
}
