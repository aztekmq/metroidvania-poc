// All destinations refer to campaign rooms, including the return journey.
// The journal and map read the existing save data. They have no second save.
const titleCase = value => value.toLowerCase().replace(/\b[a-z]/g, char => char.toUpperCase());
import {effect} from './audio.js';
import {chambers,climbs,echoes,highRoute,doors,discoverable,drains} from './routes.js';
export const touchDevice = navigator.maxTouchPoints > 0 || matchMedia('(any-pointer: coarse)').matches;
const touch = touchDevice;
const jump = touch ? 'Jump' : 'Space';
const parry = touch ? 'Parry' : 'K';
const strike = touch ? 'Slash' : 'J';
const dash = touch ? 'Dash' : 'Shift';
const right = touch ? '▶' : 'D';
const guide = document.querySelector('#depth-map');
const lesson = document.querySelector('#lesson');
const hintsButton = document.querySelector('#toggle-hints');
let hints = true;
try { hints = localStorage.getItem('vanta.hints') !== 'off'; } catch {}
function reflectHints() {
  hintsButton.setAttribute('aria-pressed', String(hints));
  hintsButton.textContent = hints ? 'Hints on' : 'Hints off';
}
reflectHints();
hintsButton.onclick = () => {
  hints = !hints;
  try { localStorage.setItem('vanta.hints', hints ? 'on' : 'off'); } catch {}
  reflectHints();
};

export function objective(id, progress, seals, complete) {
  const {echoStep, bellRung, bossDefeated} = progress;
  if (complete) return [23, 'Vanta remembers', 'The depths are open. Revisit the rooms on your map to search for memories and hidden relics.'];
  if (bossDefeated) return [23, 'Reach the Dawn Lift', 'Head right through the Memory Crypt. Cross the last gap and walk to the far end of the lift.'];
  if ([5,11,17,20].includes(id) && !seals[id]) return [id, 'Break the golden seal', 'Face the gold disc from a few paces away. Hit it twice with ' + strike + ' to open the way.'];
  if (id === 21) return [21, 'Defeat the Warden', 'Evade the incoming tide. Stay within sword reach and strike as soon as the Warden is exposed.'];
  if (!echoStep) {
    if (id === 0) return [1, 'Cross the Floodline', 'Run right and press ' + jump + ' at the gold mark. Keep moving right in the air and continue past the edge.'];
    if (id < 5) return [5, 'Reach the Submerged Gate', 'Follow the path right. Gather memory shards for extra health and look for golden seals.'];
    if (id < 8) return [8, 'Find the silent bell', 'Walk right through the Choir Gallery. Look for the bell above a high balcony.'];
    if (id === 17 && seals[id]) return [17, 'Recover the clapper', 'Walk up to the golden tuning fork beside the broken seal.'];
    return [17, 'Find the lost clapper', 'Follow the path right to the Reservoir Sluice. Break the seal to recover the missing voice of the bell.'];
  }
  if (!bellRung) {
    if (id === 8) return [8, 'Ring the silent bell', 'Jump toward the balcony. Press ' + jump + ' again at the top of your jump and land directly beneath the bell.'];
    return [8, 'Return to the Choir Gallery', 'Travel ' + (id > 8 ? 'left' : 'right') + ' to the silent bell. Use Echo Step to reach the high balcony.'];
  }
  if (id === 8) return [8, 'Ride the bell lift', 'Walk to the bright arch on the right and ' + (touch ? 'tap Use lift.' : 'press E.')];
  if (id < 12) return [8, 'Find the bell lift', 'Go ' + (id > 8 ? 'left' : 'right') + ' to the Choir Gallery. A lift awaits at the right arch.'];
  if (id < 20 && !seals[20]) return [20, 'Find the Sunken Seal', 'Travel right into the Sunken Seal. Break the last golden disc to reach the Warden.'];
  return [21, 'Face the Warden', 'Go right through the Sunken Seal and confront the keeper of the stolen memories.'];
}

function note(tag, title, body) {
  const block = document.createElement('article');
  for (const [element, text] of [['small',tag],['h3',title],['p',body]]) {
    const node = document.createElement(element);
    node.textContent = text;
    block.append(node);
  }
  return block;
}

function drawRooms(rooms, progress, seals, current, goal, designs, side) {
  const branches = guide.querySelector('#side-rooms');
  branches.replaceChildren();
  const grid = guide.querySelector('#rooms');
  const svg = guide.querySelector('svg');
  const card = guide.querySelector('#room-card');
  grid.replaceChildren();
  svg.replaceChildren();
  // Each row is one region. Fold the route at each gate so neighbouring
  // chambers stay connected even on a small screen.
  function point(id) {
    const row = Math.floor(id/6);
    return [50 + 100*(row%2 ? 5-id%6 : id%6), 50 + 100*row];
  }
  function connect(a,b,via = '',style = '') {
    const line = document.createElementNS(svg.namespaceURI, 'path');
    line.setAttribute('d','M' + point(a) + via + 'L' + point(b));
    line.setAttribute('class',style || (progress.visited[a] && progress.visited[b] ? 'explored' : ''));
    line.setAttribute('vector-effect','non-scaling-stroke');
    svg.append(line);
  }
  if (progress.liftOpen) connect(8,20,'H400 V350','lift');
  function pass([a,b],bend,style) {
    const [x,y]=point(a), [tx,ty]=point(b);
    connect(a,b,'H'+(x+bend)+' V'+(y+ty)/2+' H'+(tx+bend)+' V'+ty,style);
  }
  if (progress.hooks) climbs.forEach(pair=>pass(pair,-23,'pass'));
  if (progress.echoStep) echoes.forEach(pair=>pass(pair,22,'wind'));
  if (progress.drained) pass([3,12],-34,'lift');
  if (progress.gale) pass([7,16],30,'wind');

  let selected;
  function highlight(button) {
    selected?.setAttribute('aria-pressed','false');
    selected = button;
    button.setAttribute('aria-pressed','true');
  }
  for (const room of rooms) {
    const {id, name, region, up, down, right:next} = room;
    const known = progress.visited[id];
    const target = id === goal;
    const here = id === current && !side;
    const [x,y] = point(id);
    if (next != null) connect(id,next);
    if (up != null && known) {
      const [tx] = point(up);
      const high = y + (id%2 ? -37 : 37);
      connect(id,up,'V'+high+' H'+tx,'shortcut');
    }
    const label = known || target ? titleCase(name) : 'Unexplored';
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.room = id;
    button.style.gridArea = Math.ceil(y/100) + ' / ' + Math.ceil(x/100);
    button.classList.toggle('known', Boolean(known));
    button.classList.toggle('goal',target);
    button.classList.toggle('here',here);
    const landmark = known && (room.bell ? 'Bell' : room.boss ? 'Warden' : room.sealed && !seals[id] ? 'Seal' : null);
    const mark = document.createElement('span');
    mark.textContent = here ? '◆' : known ? '●' : '○';
    button.append(mark);
    if (here || target || landmark) {
      const small = document.createElement('b');
      small.textContent = here ? 'You' : target ? 'Goal' : landmark;
      button.append(small);
    }
    button.setAttribute('aria-label', 'Room ' + (id+1) + ', ' + label + (here ? ', you are here' : '') + (target ? ', objective' : ''));
    button.setAttribute('aria-pressed','false');
    function select() {
      highlight(button);
      const exits = [];
      if (known) {
        if (room.sealed) exits.push(seals[id] ? 'Seal broken.' : 'Golden seal intact.');
        if (up != null || down != null) exits.push((up != null ? 'Ascend' : 'Descend') + ' at the edge to room ' + ((up ?? down)+1) + '.');
        if (room.bell && progress.liftOpen) exits.push('Lift to the Sunken Seal.');
        for (const branch of doors(id,progress)) {
          const direction = branch.doors[id]<0 ? 'West' : 'East';
          exits.push(direction + ' arch to ' + branch.name + (branch===chambers.span && !progress.gale ? ' requires Gale Dash.' : '.'));
        }
        const high=highRoute(id);
        if (high && id!==12) exits.push(progress[high.need]
          ? high.label + ' to ' + titleCase(rooms[high.to].name) + '.'
          : high.need==='hooks' ? 'Gold wall requires Climbing Hooks.' : 'High arch requires Echo Step.');
        if (id===12 && !progress.drained) exits.push('Reach the valve above with Echo Step.');
        if (progress.drained && drains.includes(id)) exits.push('The water has receded.');
        if (progress.drained && (id===3 || id===12)) exits.push('Pump lift at the east arch.');
        if (progress.optionalRewards[id]) exits.push('Relic recovered.');
        if (progress.collectedShards[id]) exits.push('Shard recovered.');
      }
      const description = known ? designs[id].story : target ? 'Follow the marked route to reach this chamber.' : 'Visit this chamber to record it in your journal.';
      card.replaceChildren(note('Room ' + (id+1) + (known || target ? '  ·  ' + region : ''), label, [description,...exits].join(' ')));
    }
    button.onclick = select;
    if (here) select();
    grid.append(button);
  }
  for (const branch of Object.values(chambers)) {
    if (!discoverable(branch,progress)) continue;
    const parents=Object.keys(branch.doors);
    const here=side===branch, visited=progress[branch.key+'Visited'];
    const button=document.createElement('button');
    button.type='button';
    button.dataset.side=branch.key;
    button.classList.toggle('known',visited);
    button.classList.toggle('here',here);
    button.setAttribute('aria-pressed','false');
    const link=document.createElement('span');
    link.textContent=(here ? '◆ You' : visited ? '●' : '○')+'  ·  '+parents.map(id=>Number(id)+1).join(' ↔ ');
    button.append(link,branch.name);
    button.onclick=()=>{
      highlight(button);
      const region=parents.map(id=>titleCase(rooms[id].name)).join(' ↔ ');
      const reward=branch.item && progress[branch.reward];
      const detail=reward ? branch.item+' equipped.' : branch.clue;
      card.replaceChildren(note(region,branch.name,detail));
    };
    if (here) button.onclick();
    branches.append(button);
  }
}

function writeJournal(rooms, designs, progress, seals, complete) {
  const entries = guide.querySelector('#discoveries');
  const discoveries = [];
  const record = (...args) => discoveries.unshift(note(...args));
  record('The Floodline', 'The last Pilgrim', 'The bell once called every name in Vanta. I will carry those voices out of the flood.');
  if (progress.visited[2] || progress.visited[4]) record('Field note', 'Ash Walker', 'Face the Walker. Parry as the crook lunges to stagger it, then land a heavy counter. Jumping also clears the attack.');
  if (progress.visited[8]) record('Choir Gallery', 'The empty bell', 'Only a socket remains inside the bell. Its clapper was washed down to the Black Reservoir.');
  if (progress.visited[13]) record('Field note', 'Reservoir Sentinel', 'Opening petals signal a bolt. Face it and parry just before impact to send it back at the Sentinel.');
  for (const room of rooms) {
    const {id,name} = room;
    if (seals[id]) record(name, 'Seal broken', 'Two blows shattered the gold disc. The way through this chamber stays open.');
    if (progress.collectedShards[id]) record(name, 'Memory shard', 'I heard a voice beneath the water. My maximum vitality grew by one diamond.');
    if (progress.optionalRewards[id]) record(name,titleCase(designs[id].breakable?.optionalReward || 'Hidden relic'), 'Behind the cracked wall I found a relic. It restored my health and added one vitality diamond.');
  }
  if (progress.brokenWalls[4]) record('Moss Gallery','Briar Chapel',progress.thornMantle
    ? 'The Cantor has fallen. The chapel lamps burn green again.'
    : 'A hymn drifts through the west arch. Enter with ' + (touch ? 'Enter chapel' : 'E') + '. Parry the Cantor’s gold bolt and jump the low pink wave.');
  if (progress.thornMantle) record('Equipped','Thorn Mantle','The Cantor’s mantle mends one vitality diamond whenever I parry a blow.');
  if (progress.echoStep) record('Ability', 'Echo Step', 'The clapper answers my footsteps. Press ' + jump + ' a second time in the air to reach the bell balcony.');
  for (const branch of [chambers.kiln,chambers.aerie,chambers.span]) {
    if (discoverable(branch,progress) && !progress[branch.reward]) record(branch.region,branch.name,branch.clue);
  }
  if (progress.hooks) record('Equipped','Climbing Hooks','Hold left and jump against a gold wall. At the top release left and jump again. High passes link Silt Sluice to Choir Nave and Choir Vestibule to Pumpworks.');
  if (progress.gale) record('Ability','Gale Dash','Press '+dash+' once in the air. The Skybridge wind parts between Choir Nave and Clapper Alcove.');
  if (progress.echoStep) record('Exploration','Echo arches','Double jump from ledge to ledge. Return to Floodline Wake and Submerged Gate to cross to East Passage and Reservoir Sluice. A valve waits above Reservoir Intake.');
  if (progress.drained) record('Reservoir Intake','The basin drains','The pump lift now connects Broken Pump and Reservoir Intake. Dry crossings have appeared in both rooms, Silt Sluice, Pumpworks and Flooded Steps.');
  if (progress.bellRung) record('Choir Gallery', 'The bell sings', 'The arch at the east end of the gallery is a lift. It leads to the Sunken Seal.');
  if (progress.visited[21]) record('Field note', 'Warden of Tides', 'Jump over low waves. Dash through bolts and move between falling drops. The Warden is vulnerable just after each attack.');
  if (progress.bossDefeated) record('The Sunken Seal', 'The Warden falls', 'The crypt stands open. A shaft of daylight marks the road out.');
  if (complete) record('Dawn Lift', 'Vanta remembers', 'At dawn the names rose out of the water. I can return to seek the memories I left behind.');
  entries.replaceChildren(...discoveries);
  guide.querySelector('#replay-step').hidden = !progress.echoStep;
}

function controls({echoStep,hooks,gale}={}) {
  const rows = [
    [touch ? '◀  ▶' : 'A / D or ← →','Hold to run'],
    [jump,echoStep ? 'Jump again in the air for Echo Step' : 'Jump while running to clear gaps'],
    [strike,'Chain three hits in quick succession for a heavy final cut'],
    [parry,'Face a lunge or bolt and parry just before impact. Strike while the foe staggers.'],
    [touch ? 'Dash' : 'Shift or L',gale ? 'Dash once in midair or burst through danger on foot' : 'Hold a direction to burst through danger'],
    ...(hooks ? [[jump,'Hold left and jump against a gold wall. Release left and jump again to kick off.']] : []),
    [touch ? 'Ascend / Descend' : 'W / S or ↑ ↓','Use a side passage near a room’s edge'],
    [touch ? 'Use lift / Passage' : 'E','Use the nearby lift, arch or valve'],
    [touch ? 'Map' : 'M or Esc','Pause and open the map'],
    [touch ? 'Map → Journal' : 'I','Review discoveries']
  ];
  document.querySelector('#control-list').replaceChildren(...rows.map(([key,action]) => {
    const row = document.createElement('div');
    const cap = document.createElement('kbd');
    cap.textContent = key;
    row.append(cap,action);
    return row;
  }));
}

export function showPage(page) {
  for (const button of guide.querySelectorAll('[data-page]')) {
    const active = button.dataset.page === page;
    button.setAttribute('aria-pressed', String(active));
    const panel = document.getElementById(button.getAttribute('aria-controls'));
    panel.hidden = !active;
    if (active) button.focus({preventScroll:true});
  }
  guide.querySelector('.atlas-pages').scrollTop = 0;
}

for (const button of guide.querySelectorAll('[data-page]')) button.onclick = () => { effect('page'); showPage(button.dataset.page); };

export function openGuide(page, rooms, designs, id, progress, seals, complete, resume, side) {
  const [target,title,body] = side
    ? [null,side.title || 'Cross the Skybridge',side===chambers.span ? 'Cross the wind to reach the arch on the opposite bank.'
        : progress[side.reward] ? 'Return through the west arch to explore with your new ability.'
        : 'Defeat '+side.title+' to claim the '+side.item+'.']
    : objective(id,progress,seals,complete);
  guide.querySelector('[data-goal-title]').textContent = title;
  guide.querySelector('[data-map-goal]').textContent = body;
  guide.querySelector('[data-map-progress]').textContent =
    progress.visited.filter(Boolean).length + '/24 rooms   ·   ' + progress.shards + '/3 memories';
  guide.style.setProperty('--region', 'url("assets/environments/' + (side || rooms[id]).theme + '.png")');
  drawRooms(rooms,progress,seals,id,target,designs,side);
  writeJournal(rooms,designs,progress,seals,complete);
  controls(progress);
  present(page,resume);
}

// A prompt changes only when the player reaches the relevant point or
// performs the action. An idle player never misses a timed tutorial card.
function instruction(id, p, hero, gap, enemy, seal, waiting, passage, done, safeJump, sword, side) {
  const {x,grounded} = hero;
  const use = touch ? 'Tap '+passage : 'Press E';
  if (side===chambers.span) {
    if (passage) return ['passage','Skybridge',use+' to leave, or jump and dash across the wind.'];
    if (hero.galeTime) return ['','Gale Dash','Hold your direction until you land.'];
    if (!grounded && !hero.airSpent) return ['dash','Through the wind','Press '+dash+' at the top of your jump.'];
    return ['jump','Skybridge','Run and jump at the blue mark. Dash through the light.'];
  }
  if (side && p[side.reward]) return ['left',side.item+' equipped',side===chambers.chapel
    ? 'Parries now heal one diamond. Leave by the west arch.'
    : side===chambers.kiln ? 'Leave left. Jump against a gold wall to climb.' : 'Leave left. Press '+dash+' in midair to cross the Skybridge.'];
  if (!side && passage && !['w','s','e'].includes(passage)) {
    if (passage==='Drain basin') return ['passage','Reservoir valve',use+' to lower the water and restart the pump lift.'];
    const destination=passage==='Enter chapel' ? 'Briar Chapel' : passage;
    return ['passage',destination,use+' to take this route.'];
  }
  if (hero.climbing) return hero.y<3.5 || !hero.gripSecure
    ? ['left','Climbing Hooks','Keep holding left until the grip locks at the top.']
    : ['jump','Wall kick','Release left and press '+jump+' to leap onto the ledge.'];
  if (enemy?.visible && enemy.userData.stagger>0) {
    const distance = Math.abs(enemy.position.x - hero.x);
    const facing = Math.sign(enemy.position.x - hero.x) === hero.face || distance < .001;
    if (distance > 2.9) return ['right','Close the gap','Move within sword range before pressing ' + strike + '.'];
    if (!facing) return ['right','Face the foe','Turn toward the staggered enemy, then press ' + strike + '.'];
    if (hero.attack > 0 || hero.attackCooldown > 0) return ['','Recover','Let the blade recover, then press ' + strike + '.'];
    return ['slash','Staggered','Press ' + strike + ' now for a heavy counter.'];
  }
  if (sword.chain && enemy?.visible) return ['slash',sword.combo===2 ? 'Finishing cut' : 'Chain a second cut','Press ' + strike + ' as your blade settles.'];
  if (side?.foe && passage && x< -6.2) return ['right',side.title,'Move right to fight for the '+side.item+', or leave through the west arch.'];
  if (side===chambers.kiln) return ['parry',side.title,'Face the charge. Press '+parry+' just before contact, then strike. Jump low waves.'];
  if (side===chambers.aerie) return ['parry',side.title,'Stay low. Press '+parry+' just as the lower bolt reaches you.'];
  if (side===chambers.chapel) {
    if (enemy?.userData.state==='windup' && enemy.userData.pattern%2===1) return ['jump','Thorn wave','Jump the pink wave when it reaches you.'];
    return ['parry','Briar Cantor','Face gold bolts and press ' + parry + ' just before impact. Jump pink waves.'];
  }
  if (id===4 && !p.brokenWalls[4] && x < -5) {
    if (x < -7.2) return ['right','A hollow wall','Step to the right of the cracked stone, then turn left.'];
    return ['slash','A hollow wall','Face left and strike the cracked stone twice.'];
  }
  const ascent=highRoute(id);
  if (ascent?.need==='hooks' && x< -6.4 && p.hooks && grounded)
    return ['jump','Gold wall','Hold left and jump against the chain to climb.'];
  if (ascent?.need==='echoStep' && p.echoStep && grounded && hero.y>0 && x>=ascent.ledge.left && x<=ascent.ledge.right)
    return ['jump',id===12?'Reservoir valve':'Echo arch','Double jump from this ledge to reach the arch above.'];
  if ((id===7 || id===16) && !p.gale && x>4.2 && x<6.4)
    return ['','Skybridge sealed','Seek Gale Dash in the Wind Foundry in Choir Vestibule.'];
  if (done) return;
  if (waiting) return ['jump','Try again', 'Hold a direction and press ' + jump + ' just before the edge.'];
  if (id === 0 && !p.visited[1]) {
    if (!grounded && hero.y >= 0 && x > 1) return ['right','In the air','Keep holding ' + right + ' until you land.'];
    if (x < 1.3) return ['right','Cross the Floodline','Hold ' + right + ' to run toward the gold mark.'];
    if (safeJump) return ['jump','Jump now','Keep holding ' + right + ' and press ' + jump + '.'];
    if (grounded && x >= gap.left-.55 && x < gap.left) return ['left','Back up','Take a running start so you can clear the water.'];
    if (x < gap.left) return ['right','Get ready','Keep running. Jump from the gold mark.'];
    if (grounded && x > gap.right) {
      if (hero.hp < hero.maxHp) return ['right','Water damage','Jump at the gold mark to avoid the thorns. Keep moving right.'];
      return ['right','Across safely','Keep running right to enter the next room.'];
    }
  }
  if (id === 8 && p.bellRung) {
    if (passage === 'e') return ['passage','The bell lift', touch ? 'Tap Use lift to reach the Sunken Seal.' : 'Press E to ride to the Sunken Seal.'];
    return ['right','The bell rings','Reach the arch on the right to ride the lift.'];
  }
  if (p.echoStep && !p.bellRung) {
    if (id === 8) {
      if (!grounded && !hero.jumpsUsed) return ['jump','Echo Step','Press ' + jump + ' again near the top of your jump.'];
      return ['jump','Ring the bell','Double jump onto the ledge beneath the bell.'];
    }
    if (id === 17 || id === 16 || id === 9) return ['left','Return to the bell','Go left to the Choir Gallery. Jump twice to reach the bell.'];
  }
  if (id === 17 && enemy?.visible && seal.visible && x < enemy.position.x) return ['slash','The last sentry','Jump over bolts. Defeat the Sentinel guarding the seal.'];
  if (seal.visible) {
    if (x < 1.8 && id === 5) return ['dash','The Submerged Gate','Evade the thorns. Look for the golden disc ahead.'];
    if (seal.userData.hp === 1) return ['slash','The seal cracks','Wait for your blade to settle, then strike again.'];
    return ['slash','Break the seal','Face the gold disc. Press ' + strike + ' twice within sword reach.'];
  }
  if (id === 17 && !p.echoStep) return ['','The lost clapper','Walk up to the golden fork by the broken seal.'];
  if (enemy?.visible && enemy.userData.boss) {
    return enemy.userData.counterWindow > 0
      ? ['slash','Exposed','Face the Warden and press ' + strike + ' now.']
      : ['dash','Warden of Tides','Evade the tide. Strike just after each attack.'];
  }
  if (p.bossDefeated && id >= 21) return ['right','The way is clear','Continue right through the crypt to the Dawn Lift.'];
  if (id === 1 && gap && !p.visited[2]) {
    if (x < -4.5 && passage) return ['passage','A hidden route','Go right for the vault, or ' + (touch ? 'tap Ascend' : 'press W') + ' for a shortcut.'];
    if (x < gap.left) return ['jump','Cross the sluice','Run right. Press ' + jump + ' at the gold mark.'];
    if (hero.dash > 0 || (x > 8 && grounded)) return ['','Clear of danger','Your dash needs a moment to recharge.'];
    if (x > gap.right) return ['dash','Dash through thorns','Hold ' + right + ' and press ' + dash + ' just before red spikes.'];
  }
  if (enemy?.visible && (id === 2 || id === 4 || id === 13)) {
    const {state,type} = enemy.userData;
    if (type === 'sentinel') return ['parry','Sentinel','Face the bolt and press ' + parry + ' just before impact to send it back.'];
    if (state === 'windup' || state === 'lunge') return ['parry','Parry the crook','Press ' + parry + ' just before the lunge hits, or jump clear.'];
    if (state === 'recovery') return ['slash','Counter now','Face the Walker and press ' + strike + ' within sword reach.'];
    if (x < enemy.position.x+1) return ['slash','Ash Walker','Jump the lunge, then press ' + strike + ' to slash.'];
  }
  if (id === 2 && !p.collectedShards[id]) return ['','Memory shard','Touch the bright shard to heal and gain a vitality diamond.'];
  if ((id === 2 || id === 4) && !p.brokenWalls[id]) return ['slash','Behind the cracks','Hit cracked stone twice with ' + strike + ' to uncover a relic.'];
  if (id === 3 && !p.visited[4]) return ['','Unsteady stone','Cracked ledges crumble. Keep moving after you land.'];
  if (id === 8 && !p.echoStep) return ['right',hero.onBalcony ? 'The clapper is missing' : 'A silent bell','Even here the bell needs its clapper. Seek it to the right in Reservoir Sluice.'];
  if (id === 6 && !p.visited[7]) return ['','Your journal', touch ? 'Open Map → Journal to review your discoveries.' : 'Press I to read your journal. M shows your next goal.'];
  if (passage && !touch) return ['','Side passage', passage === 'w' ? 'Press W to ascend.' : 'Press S to descend.'];
}

let lastTitle, lastBody, glowing;
export function teach(id, progress, hero, gap, enemy, seal, waiting, passage, complete, safeJump, sword, side) {
  const cue = hints && instruction(id,progress,hero,gap,enemy,seal,waiting,passage,complete,safeJump,sword,side);
  const [action,title,body] = cue || [];
  if (title === lastTitle && body === lastBody) return;
  lastTitle = title;
  lastBody = body;
  glowing?.classList.remove('suggested');
  glowing = touch && action ? document.querySelector('[data-control="' + action + '"]') : null;
  glowing?.classList.add('suggested');
  lesson.hidden = !title;
  if (title) {
    lesson.firstElementChild.textContent = title;
    lesson.lastElementChild.textContent = body;
  }
}

export function learningGap(id, progress) {
  return hints && (id === 0 || id === 1) && !progress.visited[id+1];
}

const resumeButton = guide.querySelector('#map-resume');
const help = document.querySelector('#title-help');
guide.querySelector('#help-tip').textContent = touch
  ? 'During play, tap Map to pause, see your goal or read the journal. Turn your phone sideways for a wider view.'
  : 'Press M for the map, I for your journal or F1 for help. Escape takes you back.';
guide.querySelector('#learn-controls').onclick = () => showPage('controls');

function present(page,resume) {
  const fromTitle = !resume;
  guide.classList.toggle('from-title',fromTitle);
  guide.querySelector('#map-title').hidden = fromTitle;
  for (const name of ['map','journal']) guide.querySelector('[data-page="'+name+'"]').hidden = fromTitle;
  resumeButton.textContent = fromTitle ? 'Back to title' : 'Resume';
  resumeButton.onclick = resume || (() => { closeGuide(); help.focus(); });
  document.querySelector('#depth-prototype').inert = true;
  document.querySelector('#game-shell').inert = true;
  guide.classList.remove('hidden');
  effect('page');
  showPage(page);
}

export function closeGuide() {
  document.querySelector('#depth-prototype').inert = false;
  if (guide.classList.contains('from-title')) document.querySelector('#game-shell').inert = false;
  guide.classList.add('hidden');
}

export function titleHelp() {
  controls();
  present('about');
}

// Keep ordinary browser keyboard interaction with buttons and range inputs.
window.addEventListener('keydown',event => {
  if (guide.classList.contains('hidden')) return;
  event.stopImmediatePropagation();
  const key = event.key.toLowerCase();
  if (event.metaKey || event.ctrlKey || event.altKey || !['escape','f1','?','i','m'].includes(key)) return;
  event.preventDefault();
  if (event.repeat) return;
  if (key === 'f1' || key === '?') showPage('about');
  else if (key === 'i' && !guide.classList.contains('from-title') && guide.querySelector('#journal-panel').hidden) showPage('journal');
  else resumeButton.click();
},true);
