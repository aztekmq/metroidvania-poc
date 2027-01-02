// One set of connections drives collisions, door prompts, the atlas and saves.
// Side chambers share a checkpoint with their entrance on the main map.
export const chambers = {
  chapel:{key:'chapel',name:'Briar Chapel',short:'Briar',region:'Moss Gallery',theme:'choir',layout:'chapel',
    doors:{4:-7.7}, foe:'cantor',reward:'thornMantle',item:'Thorn Mantle',title:'Briar Cantor',
    clue:'Parry gold bolts and jump pink waves. The Thorn Mantle heals you on each parry.'},
  kiln:{key:'kiln',name:'Hookworks',short:'Hooks',region:'Broken Pump',theme:'reservoir',layout:'kiln',
    doors:{3:-4.4},foe:'smith',reward:'hooks',item:'Climbing Hooks',title:'The Chain Smith',
    clue:'Parry the Smith’s charge, then close in. The hooks grip gold walls in Silt Sluice and the Choir.'},
  aerie:{key:'aerie',name:'Wind Foundry',short:'Wind',region:'Choir Vestibule',theme:'sunken',layout:'aerie',
    doors:{6:-4.6},foe:'harrier',reward:'gale',item:'Gale Dash',title:'The Harrier',
    clue:'Reflect the low bolt of each volley. Gale Dash carries you across the Skybridge in Choir Nave.'},
  span:{key:'span',name:'Skybridge',short:'Sky',region:'Choir to Reservoir',theme:'choir',layout:'span',
    doors:{7:4.85,16:5.55},clue:'Run and jump from the lip. Dash through the wind at midair height. The far arch crosses between the Nave and Clapper Alcove.'}
};
export const abilities = ['hooks','gale','drained'];
export const permanent = [...abilities,...Object.keys(chambers).map(key=>key+'Visited')];
export function routeProgress(saved={}) {
  return Object.fromEntries(permanent.map(key=>[key,Boolean(saved[key] || (key==='chapelVisited' && saved.thornMantle))]));
}

export function validRoutes(p) {
  // Existing v2 saves predate these routes. Once present the group is atomic.
  if (!permanent.some(key=>key in p)) return true;
  if (!permanent.every(key=>typeof p[key]==='boolean')) return false;
  for (const room of Object.values(chambers)) {
    const visited=p[room.key+'Visited'];
    if (visited && !Object.keys(room.doors).some(id=>p.visited[id])) return false;
    if (room.reward && p[room.reward] && !visited) return false;
  }
  return (!p.chapelVisited || p.brokenWalls[4]===true) && (!p.spanVisited || p.gale) &&
    (!p.drained || (p.visited[12]===true && p.echoStep===true));
}

export const climbs = [[1,7],[6,14]];
export const echoes = [[0,11],[5,17]];
export const drains = [1,3,12,14,15];
export const SHAFT_X = -7.85;
export const CLIMB_TOP = 3.58;
export const skyGap = {left:-3.25,right:3.25,kind:'wind chasm'};
export const landing = {
  0:{left:-2.55,right:.6,y:3.65},
  5:{left:4.65,right:7.65,y:4.1},
  11:{left:-3.2,right:.1,y:4},
  12:{left:-3.5,right:-.35,y:4.05},
  17:{left:4.15,right:7.2,y:3.95}
};
export const hookLedge={left:-6.8,right:-4.28,y:4.2};

function other(pairs,id) {
  return pairs.find(pair=>pair.includes(id))?.find(to=>to!==id);
}
export function highRoute(id) {
  const to=other(climbs,id);
  if (to!=null) return {to,ledge:hookLedge,need:'hooks',label:'High pass'};
  if (id===12) return {to:3,ledge:landing[id],need:'echoStep',label:'Drain basin'};
  if (landing[id]) return {to:other(echoes,id),ledge:landing[id],need:'echoStep',label:'Echo arch'};
}

export function discoverable(room,p) {
  return room.key==='chapel' ? p.brokenWalls[4] : Object.keys(room.doors).some(id=>p.visited[id]);
}
export function doors(id,p) {
  return Object.values(chambers).filter(room=>room.doors[id]!=null && discoverable(room,p));
}
export function crossing(id,p,hero,side) {
  if (!hero.grounded) return;
  const {x,y}=hero;
  if (side?.key==='span') {
    if (Math.abs(x)>6.2) return {to:x<0?7:16,label:x<0?'Choir Nave':'Clapper Alcove',at:side.doors[x<0?7:16]};
    return;
  }
  if (side) {
    if (x < -6.2) return {to:id,label:side.key==='chapel'?'Exit chapel':'Return',at:side.doors[id]+.9};
    return;
  }
  const high=highRoute(id);
  if (high && p[high.need] && y===high.ledge.y && x>=high.ledge.left && x<=high.ledge.right) {
    if (id===12 && !p.drained) return {valve:true,label:'Drain basin'};
    return {to:high.to,label:id===12?'Pump lift':high.label,at:-6};
  }
  if (p.drained && (id===3 || id===12) && y===0 && Math.abs(x-6.4)<1.05)
    return {to:id===3?12:3,at:6.4,label:'Pump lift'};
  if (y!==0) return;
  for (const door of doors(id,p)) {
    if (Math.abs(x-door.doors[id])>1.5 || (door.key==='span' && !p.gale)) continue;
    const at=door.key==='span' ? (id===16 ? 7.4 : -7.4) : -6.8;
    return {door,at,to:id,label:door.key==='chapel'?'Enter chapel':door.name};
  }
}

// A wall kick carries the player away from the wall even after the thumb
// releases the arrow. No extra air jump is granted by reattaching.
export function resetTravel(hero) {
  Object.assign(hero,{climbing:false,gripTicks:0,gripSecure:false,kick:0,galeTime:0,dashFace:1,airSpent:false});
}
export function kickOff(hero) {
  hero.climbing=false;
  hero.gripTicks=0;
  hero.gripSecure=false;
  hero.kick=.37;
  hero.face=1;
  hero.vx=5.4;
  hero.vy=6.4;
  hero.jumpsUsed=1;
  hero.jumpPhase='Takeoff';
}
export function galeDash(hero,axis) {
  hero.dashFace=axis || hero.face;
  hero.face=hero.dashFace;
  hero.galeTime=.25;
  hero.airSpent=true;
  hero.vy=0;
  hero.dash=.25;
  hero.dashInvuln=.29;
  hero.dashCooldown=1.05;
}
export function travel(hero,axis,dt,rail) {
  if (hero.grounded) { hero.airSpent=false; hero.kick=0; }
  if (hero.galeTime>0) {
    hero.face=hero.dashFace;
    hero.vx=hero.dashFace*17.4;
    hero.galeTime=Math.max(0,hero.galeTime-dt);
    if (hero.galeTime<.0001) hero.galeTime=0;
    return 'dash';
  }
  if (hero.kick>0) {
    hero.kick=Math.max(0,hero.kick-dt);
    hero.face=1;
    hero.vx=5.4;
    return 'kick';
  }
  // Hold the top grip while the player transfers a thumb to Jump. Pushing
  // away from the wall releases it immediately.
  const gripping=axis<0 || (hero.climbing && hero.y===CLIMB_TOP && axis===0);
  hero.climbing=Boolean(rail && gripping && !hero.grounded && hero.y>.08 && hero.y<=CLIMB_TOP+.05 &&
      hero.x<=SHAFT_X+.38 && hero.x>=SHAFT_X-.55 && !hero.dash);
  if (hero.climbing) {
    hero.x=SHAFT_X;
    hero.vx=hero.vy=0;
    hero.y=Math.min(CLIMB_TOP,hero.y+dt*3.1);
    // Require three fixed simulation ticks at the top before showing the
    // release cue. This makes the instruction agree with the locked pose at
    // 30/60/120 rendered FPS instead of appearing during the final approach.
    hero.gripTicks = hero.y >= CLIMB_TOP - .001 ? (hero.gripTicks || 0) + 1 : 0;
    hero.gripSecure = hero.gripTicks >= 3;
    return 'climb';
  }
  hero.gripTicks=0;
  hero.gripSecure=false;
}
