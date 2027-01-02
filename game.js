import {crops, landscape} from './environment-art.js';
import {frames, images, pilgrimPose} from './character-art.js';

import {touchDevice, titleHelp, closeGuide} from './guide.js';
import {startAudio, stopAudio} from './audio.js';
document.documentElement.classList.toggle('touch-device', touchDevice);
const canvas = document.querySelector('#game');
const ctx = canvas.getContext('2d');
const title = document.querySelector('#title-screen');
const hud = document.querySelector('#hud');
const startButton = document.querySelector('#start-button');
const depthButton = document.querySelector('#depth-button');
const continueButton = document.querySelector('#continue-button');
const replayButton = document.querySelector('#replay-button');
const toast = document.querySelector('#toast');
const bossBanner = document.querySelector('#boss-banner');
const endCard = document.querySelector('#end-card');
const pauseHint = document.querySelector('#pause-hint');
const depthPrototype = document.querySelector('#depth-prototype');
const depthClose = document.querySelector('#depth-close');
const depthVictoryClose = document.querySelector('#depth-victory-close');
const mapOverlay = document.querySelector('#map-overlay');
const keys = new Set();
let W = 0, H = 0, dpr = 1, last = 0, running = false, paused = false;
let time = 0, shake = 0, toastTimer = 0, audioCtx, ambient, lastHudState = '';
const FIXED_DT = 1 / 60;
let simulationAccumulator = 0;
let jumpQueued = false, attackQueued = false, dashQueued = false, mapOpen = false;
const legacy2d = new URLSearchParams(location.search).has('legacy2d');
function storedValue(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}
const developerDepth = new URLSearchParams(location.search).has('depthLab') || storedValue('vanta.devDepthLab') === '1';
const hasCampaignSave = () => [
  'echoes-vanta-save-v3', 'echoes-vanta-save-v3.backup',
  'echoes-vanta-save-v2', 'echoes-vanta-save-v2.backup',
  'echoes-vanta-save-v1'
].some(key => storedValue(key) !== null);
depthButton?.classList.toggle('hidden', !developerDepth);
depthClose?.classList.toggle('hidden', !developerDepth);
continueButton?.classList.toggle('hidden', !hasCampaignSave());

const world = { w: 4100, h: 1100, floor: 855 };
const player = { x:220, y:793, w:30, h:62, vx:0, vy:0, face:1, grounded:false, coyote:0, jumpBuffer:0, jumps:0, hp:3, maxHp:3, shards:0, slash:0, slashHits:new Set(), dashTimer:0, dashCooldown:0, wallLock:0, invuln:0, anim:'idle', animTimer:0, spawnX:220, spawnY:793 };
const platforms = [
  {x:0,y:855,w:760,h:70}, {x:900,y:855,w:630,h:70}, {x:1690,y:855,w:820,h:70}, {x:2700,y:855,w:1400,h:70},
  {x:380,y:700,w:220,h:28}, {x:700,y:610,w:210,h:28}, {x:980,y:700,w:190,h:28}, {x:1260,y:580,w:220,h:28}, {x:1500,y:730,w:140,h:28},
  {x:1760,y:650,w:230,h:28}, {x:2070,y:500,w:190,h:28}, {x:2320,y:690,w:260,h:28}, {x:2800,y:630,w:210,h:28}, {x:3140,y:500,w:230,h:28}, {x:3500,y:690,w:260,h:28}
];
const shards = [{x:520,y:640,got:false},{x:1350,y:520,got:false},{x:2210,y:440,got:false}];
const gates = [{x:1540,y:600,need:1,label:'ECHO GATE'}, {x:2525,y:590,need:2,label:'TIDE GATE'}];
const enemies = [
  {type:'walker',x:1060,y:790,w:34,h:50,hp:2,maxHp:2,dir:-1,range:[950,1420],cool:0,alive:true},
  {type:'stalker',x:1880,y:590,w:34,h:50,hp:3,maxHp:3,dir:1,range:[1760,2200],cool:0,alive:true},
  {type:'sentinel',x:2850,y:790,w:34,h:50,hp:3,maxHp:3,dir:1,range:[2740,3400],cool:0,alive:true}
];
const boss = {x:3620,y:730,w:68,h:90,hp:12,maxHp:12,active:false,defeated:false,attack:0,dir:-1,phase:1,pattern:0};
const projectiles = [], particles = [];
const legacyArt = {};
if (legacy2d) {
  for (const name of ['floodline','choir','reservoir','sunken','stonework','relics']) {
    legacyArt[name] = new Image();
    legacyArt[name].src = landscape(name);
  }
}

function resize(){ dpr=Math.min(devicePixelRatio||1,2); W=innerWidth; H=innerHeight; canvas.width=W*dpr; canvas.height=H*dpr; ctx.setTransform(dpr,0,0,dpr,0,0); }
addEventListener('resize',resize); resize();
document.querySelector('#title-help').onclick = titleHelp;
addEventListener('keydown',e=>{
  if (launchError.open || document.querySelector('#save-error').open) return;
  if (title.classList.contains('active') && ['F1','?'].includes(e.key)) {
    e.preventDefault();
    if (!e.repeat) titleHelp();
    return;
  }
  if(depthPrototype&&!depthPrototype.classList.contains('hidden'))return;
  const k=e.key.toLowerCase();
  if([' ','arrowup','arrowdown','arrowleft','arrowright'].includes(k))e.preventDefault();
  if(!keys.has(k)){ if(k===' '||k==='w'||k==='arrowup')jumpQueued=true; if(k==='j'||k==='k')attackQueued=true; if(k==='l'||k==='shift')dashQueued=true; }
  keys.add(k);
  if(k==='escape'&&running)paused=!paused;
  if(k==='r'&&running)resetGame();
  if(k==='m'&&running){mapOpen=!mapOpen;mapOverlay.classList.toggle('hidden',!mapOpen);}
});
addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));
const launchError = document.querySelector('#launch-error');
document.querySelector('#launch-back').onclick = () => launchError.close();
async function launchUnifiedCampaign(continueRun = false) {
  startAudio();
  title.classList.remove('active');
  document.querySelector('#game-shell').inert = true;
  depthPrototype.classList.add('loading');
  hud.classList.add('hidden');
  pauseHint.classList.add('hidden');
  depthPrototype.classList.remove('hidden');
  try {
    const lab = await import('./three-room.js');
    if (await lab.startCampaign({continueRun}) === false) {
      showLaunchError('Save recovery failed', 'The checkpoint and backup could not be restored. Your saves are unchanged. Return to the title or retry after restoring a copy.');
    }
  } catch (error) {
    showLaunchError('The world could not load', 'Check your connection and WebGL support, then retry. You can also return to the title.');
    console.error(error);
  } finally {
    depthPrototype.classList.remove('loading');
  }

  function showLaunchError(heading, message) {
    depthPrototype.classList.add('hidden');
    stopAudio();
    document.querySelector('#game-shell').inert = false;
    title.classList.add('active');
    launchError.querySelector('h2').textContent = heading;
    launchError.querySelector('p').textContent = message;
    document.querySelector('#launch-retry').onclick = () => {
      launchError.close();
      // A new run still needs the normal overwrite confirmation.
      if (continueRun) launchUnifiedCampaign(true);
      else startButton.click();
    };
    launchError.showModal();
  }
}
startButton.onclick=()=>{
  if (legacy2d) { running=true; title.classList.remove('active'); hud.classList.remove('hidden'); pauseHint.classList.remove('hidden'); resetGame(); initAudio(); return; }
  if (hasCampaignSave() && !window.confirm('A saved descent already exists. Begin a new descent and overwrite it?')) return;
  launchUnifiedCampaign(false);
};
continueButton?.addEventListener('click',()=>launchUnifiedCampaign(true));
depthButton.onclick=async()=>{depthPrototype.classList.remove('hidden');try{const lab=await import('./three-room.js');await lab.openDepthPrototype({developer:true});}catch(error){document.querySelector('#depth-status').textContent='WEBGL TEST UNAVAILABLE — CHECK NETWORK OR GPU';console.error(error);}};
depthClose.onclick=async()=>{depthPrototype.classList.add('hidden');try{const lab=await import('./three-room.js');lab.closeDepthPrototype();}catch{}};
async function returnToTitle() {
  stopAudio();
  closeGuide();
  document.querySelector('#game-shell').inert = false;
  const lab = await import('./three-room.js');
  lab.closeDepthPrototype();
  depthPrototype.classList.add('hidden');
  title.classList.add('active');
  continueButton.classList.toggle('hidden', !hasCampaignSave());
}
document.querySelector('#save-discard').onclick = () => {
  if (!window.confirm('Leave this descent and lose all progress since the last successful save?')) return;
  document.querySelector('#save-error').close();
  returnToTitle();
};
depthVictoryClose.addEventListener('click',returnToTitle);
document.querySelector('#map-title').addEventListener('click',returnToTitle);
replayButton.onclick=()=>{endCard.classList.add('hidden');resetGame();};

function initAudio(){ try{ audioCtx ||= new (window.AudioContext||window.webkitAudioContext)(); if(!ambient){ ambient=audioCtx.createOscillator(); const gain=audioCtx.createGain(); ambient.type='sine';ambient.frequency.value=48;gain.gain.value=.018;ambient.connect(gain);gain.connect(audioCtx.destination);ambient.start(); } }catch{} }
function beep(freq=260,dur=.07,type='sine',vol=.035){ if(!audioCtx)return; const o=audioCtx.createOscillator(),g=audioCtx.createGain(); o.type=type;o.frequency.value=freq;g.gain.value=vol;o.connect(g);g.connect(audioCtx.destination);o.start();g.gain.exponentialRampToValueAtTime(.001,audioCtx.currentTime+dur);o.stop(audioCtx.currentTime+dur); }
function resetGame(){ Object.assign(player,{x:220,y:793,vx:0,vy:0,hp:3,shards:0,slash:0,slashHits:new Set(),dashTimer:0,dashCooldown:0,invuln:0,jumps:0,anim:'idle',animTimer:0,spawnX:220,spawnY:793}); jumpQueued=false;attackQueued=false;dashQueued=false;keys.clear(); shards.forEach(s=>s.got=false); enemies.forEach(e=>Object.assign(e,{alive:true,hp:e.maxHp,cool:0})); Object.assign(boss,{active:false,defeated:false,hp:12,attack:0,phase:1,pattern:0}); projectiles.length=0; particles.length=0; mapOpen=false;mapOverlay.classList.add('hidden');endCard.classList.add('hidden');bossBanner.classList.add('hidden');updateHud();toastMessage('The walls are listening.','BEGIN YOUR DESCENT'); }
function updateHudLegacy(){ document.querySelector('#shard-count').textContent=player.shards; document.querySelector('#health-pips').innerHTML=Array.from({length:3},(_,i)=>`<i class="health-pip ${i>=player.hp?'empty':''}"></i>`).join(''); document.querySelector('#objective-text').textContent=player.shards<3?'Find the memory shards':boss.defeated?'Seal opened — trace complete':'The Warden has awakened'; const ability=document.querySelector('#ability-state'); ability.textContent=player.slash>0?'STRIKE':player.shards===0?'DASH SEALED':player.shards===1?'DOUBLE JUMP SEALED':player.shards===2?'WALL JUMP SEALED':'ALL ECHOES ONLINE'; document.querySelector('#zone-name').textContent=player.x<900?'THE FLOODLINE':player.x<1700?'CHOIR GALLERY':player.x<2700?'BLACK RESERVOIR':'THE SUNKEN SEAL'; }
function toastMessage(titleText,sub){ document.querySelector('#toast-title').textContent=titleText;toast.querySelector('.tiny-label').textContent=sub||'DISCOVERY';toast.classList.remove('hidden');toastTimer=3; }
function burst(x,y,color,count=10){ for(let i=0;i<count;i++)particles.push({x,y,vx:(Math.random()-.5)*250,vy:(Math.random()-.8)*230,life:.3+Math.random()*.55,max:.8,color,size:1+Math.random()*3}); }
function isGateBlocking(g){ return player.shards<g.need&&player.x+player.w>g.x&&player.x<g.x+16&&player.y+player.h>g.y; }
function nearWall(){ return platforms.some(p=>player.x+player.w>=p.x-5&&player.x+player.w<=p.x+12&&player.y+player.h>p.y+6&&player.y<p.y+p.h+10)||platforms.some(p=>player.x<=p.x+p.w+5&&player.x>=p.x+p.w-12&&player.y+player.h>p.y+6&&player.y<p.y+p.h+10); }
function doJump(){ const canDouble=player.shards>=2; if(player.grounded||player.coyote>0){player.vy=-820;player.grounded=false;player.coyote=0;player.jumps=1;player.anim='jump';player.animTimer=0;burst(player.x+15,player.y+60,'#56f5db',8);beep(410,.1,'triangle');return true;} if(canDouble&&player.jumps<2){player.vy=-760;player.jumps=2;player.anim='jump';player.animTimer=0;burst(player.x+15,player.y+60,'#ffd36e',12);beep(560,.12,'triangle');return true;} if(player.shards>=3&&nearWall()){player.vy=-720;player.vx=-player.face*520;player.face*=-1;player.wallLock=.18;player.anim='jump';player.animTimer=0;burst(player.x+15,player.y+30,'#ff5caa',14);beep(260,.1,'square');return true;} return false; }
function startSlash(){ player.slash=.20;player.slashHits=new Set();player.anim='attack';player.animTimer=0;beep(170,.08,'sawtooth',.05);burst(player.x+player.face*30+15,player.y+28,'#d9f5ea',9); }
function startDash(){ if(player.shards<1||player.dashCooldown>0)return;player.dashTimer=.16;player.dashCooldown=.65;player.invuln=.25;player.anim='dash';player.animTimer=0;player.vx=player.face*760;player.vy=0;burst(player.x+15,player.y+30,'#56f5db',16);beep(120,.12,'sawtooth',.04); }
function update(dt){
  if(paused||mapOpen){draw();return;} time+=dt;toastTimer=Math.max(0,toastTimer-dt);if(!toastTimer)toast.classList.add('hidden');shake=Math.max(0,shake-dt*2.4);
  const left=keys.has('a')||keys.has('arrowleft'),right=keys.has('d')||keys.has('arrowright');
  if(jumpQueued){player.jumpBuffer=.12;jumpQueued=false;}if(attackQueued&&player.slash<=0){startSlash();attackQueued=false;}if(dashQueued){startDash();dashQueued=false;}
  if(left){player.vx-=1900*dt;player.face=-1;}if(right){player.vx+=1900*dt;player.face=1;}if(!left&&!right&&player.dashTimer<=0)player.vx*=Math.pow(.0005,dt);if(player.dashTimer>0)player.vx=player.face*760;else player.vx=Math.max(-360,Math.min(360,player.vx));
  player.coyote=player.grounded?.11:Math.max(0,player.coyote-dt);player.jumpBuffer=Math.max(0,player.jumpBuffer-dt);player.dashCooldown=Math.max(0,player.dashCooldown-dt);player.wallLock=Math.max(0,player.wallLock-dt);
  if(player.jumpBuffer>0&&doJump())player.jumpBuffer=0;if(player.dashTimer>0)player.dashTimer=Math.max(0,player.dashTimer-dt);else player.vy+=1850*dt;
  const oldY=player.y,oldX=player.x,wasGrounded=player.grounded,oldVy=player.vy;player.x+=player.vx*dt;player.y+=player.vy*dt;player.grounded=false;player.animTimer+=dt;
  for(const g of gates){if(isGateBlocking(g)){player.x=Math.min(player.x,g.x-player.w);if(oldX<g.x&&player.x+player.w>=g.x){toastMessage(`${g.label} is sealed`,`REQUIRES ${g.need} MEMORY SHARD${g.need>1?'S':''}`);beep(80,.12,'square');}}}
  for(const p of platforms){if(player.x+player.w>p.x&&player.x<p.x+p.w&&oldY+player.h<=p.y&&player.y+player.h>=p.y&&player.vy>=0){player.y=p.y-player.h;player.vy=0;player.grounded=true;player.jumps=0;}}
  if(!wasGrounded&&player.grounded&&oldVy>160){player.anim='land';player.animTimer=0;burst(player.x+15,player.y+60,'#56f5db',5);}else if(player.slash>0)player.anim='attack';else if(!player.grounded)player.anim='jump';else if(Math.abs(player.vx)>35)player.anim='walk';else if(player.anim!=='land'||player.animTimer>.18)player.anim='idle';
  player.x=Math.max(0,Math.min(world.w-player.w,player.x));if(player.y>world.h)damage();player.slash=Math.max(0,player.slash-dt);player.invuln=Math.max(0,player.invuln-dt);
  for(const s of shards){if(!s.got&&Math.hypot(player.x+15-s.x,player.y+30-s.y)<62){s.got=true;player.shards++;burst(s.x,s.y,'#ffd36e',24);beep(700,.15,'sine');const unlock=player.shards===1?'Dash unlocked — press L':player.shards===2?'Double jump unlocked — press SPACE in the air':'Wall jump unlocked — hug a wall';toastMessage(unlock,`${player.shards} / 3 TRACE FRAGMENTS`);updateHud();}}
  if(player.shards===3&&player.x>3000&&player.spawnX<3000){player.spawnX=3000;player.spawnY=793;toastMessage('Memory anchor attuned.','WARDEN CHECKPOINT');}
  updateEnemies(dt);updateBoss(dt);updateProjectiles(dt);updateParticles(dt);updateHud();
}
function updateEnemies(dt){ for(const e of enemies){if(!e.alive)continue;e.cool=Math.max(0,e.cool-dt);const dx=player.x-e.x;if(Math.abs(dx)<360){e.dir=Math.sign(dx)||e.dir;e.x+=e.dir*(e.type==='stalker'?62:35)*dt;e.x=Math.max(e.range[0],Math.min(e.range[1],e.x));}if(e.type==='sentinel'&&Math.abs(dx)<520&&e.cool<=0){projectiles.push({x:e.x+17,y:e.y+20,vx:Math.sign(dx)*270,vy:-45,life:2,color:'#ff5caa'});e.cool=1.5;beep(100,.06,'square',.02);}if(player.slash>0&&targetInFacingArc(e.x)&&!player.slashHits.has(e)&&Math.abs(player.x+15-e.x)<72&&Math.abs(player.y+30-e.y)<82){player.slashHits.add(e);e.hp--;burst(e.x+15,e.y+25,'#ff5caa',12);shake=.22;if(e.hp<=0){e.alive=false;beep(90,.16,'sawtooth');}}if(Math.abs(player.x-e.x)<38&&Math.abs(player.y-e.y)<55&&e.cool<=0){damage();e.cool=.9;}} }
function targetInFacingArc(targetX){const dx=targetX-(player.x+player.w/2);return Math.abs(dx)<12||Math.sign(dx)===player.face;}
function renderHealthPips(){const container=document.querySelector('#health-pips');if(!container)return;container.replaceChildren(...Array.from({length:player.maxHp},(_,i)=>{const pip=document.createElement('i');pip.className=`health-pip ${i>=player.hp?'empty':''}`;pip.setAttribute('aria-label',i<player.hp?'health remaining':'empty health');return pip;}));}
function updateHud(){const zone=player.x<900?'THE FLOODLINE':player.x<1700?'CHOIR GALLERY':player.x<2700?'BLACK RESERVOIR':'THE SUNKEN SEAL';document.querySelector('#shard-count').textContent=player.shards;renderHealthPips();document.querySelector('#objective-text').textContent=player.shards<3?'Find the memory shards':boss.defeated?'Seal opened — trace complete':'The Warden has awakened';const ability=document.querySelector('#ability-state');ability.textContent=player.slash>0?'STRIKE':player.shards===0?'DASH SEALED':player.shards===1?'DOUBLE JUMP SEALED':player.shards===2?'WALL JUMP SEALED':'ALL ECHOES ONLINE';document.querySelector('#zone-name').textContent=zone;const mapZone=document.querySelector('#map-zone-name');if(mapZone)mapZone.textContent=zone;}
function updateBoss(dt){
  if(player.shards===3&&!boss.active&&!boss.defeated&&player.x>3180){boss.active=true;bossBanner.classList.remove('hidden');toastMessage('Something beneath the stone moved.','ANOMALY DETECTED');beep(55,.4,'sawtooth');setTimeout(()=>bossBanner.classList.add('hidden'),2500);}
  if(!boss.active||boss.defeated)return;boss.phase=boss.hp<=4?3:boss.hp<=8?2:1;boss.attack=Math.max(0,boss.attack-dt);boss.dir=Math.sign(player.x-boss.x)||boss.dir;const speed=50+boss.phase*22;if(Math.abs(player.x-boss.x)>110)boss.x+=boss.dir*speed*dt;
  if(boss.attack<=0){boss.pattern++;for(let i=0;i<boss.phase;i++)projectiles.push({x:boss.x+34,y:boss.y+36,vx:Math.sign(player.x-boss.x)*230,vy:(i-(boss.phase-1)/2)*120,life:2.4,color:boss.phase===3?'#ffd36e':'#ff5caa'});boss.attack=Math.max(.48,1.05-boss.phase*.18);}
  if(player.slash>0&&targetInFacingArc(boss.x)&&!player.slashHits.has('boss')&&Math.abs(player.x+15-boss.x)<105&&Math.abs(player.y+30-boss.y)<125){player.slashHits.add('boss');boss.hp--;burst(boss.x+34,boss.y+35,boss.phase===3?'#ffd36e':'#56f5db',14);shake=.25;if(boss.hp<=0){boss.defeated=true;boss.active=false;burst(boss.x+34,boss.y+35,'#ffd36e',50);toastMessage('The seal answers.','WARDEN DEFEATED');beep(520,.5,'sine');setTimeout(()=>endCard.classList.remove('hidden'),1100);}}
  if(Math.abs(player.x-boss.x)<78&&Math.abs(player.y-boss.y)<85&&boss.attack<=.2){damage();boss.attack=.9;}
}
function updateProjectiles(dt){for(let i=projectiles.length-1;i>=0;i--){const p=projectiles[i];p.life-=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=90*dt;if(Math.abs(player.x+15-p.x)<24&&Math.abs(player.y+30-p.y)<36){damage();projectiles.splice(i,1);continue;}if(p.life<=0)projectiles.splice(i,1);}}
function updateParticles(dt){for(let i=particles.length-1;i>=0;i--){const p=particles[i];p.life-=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=450*dt;if(p.life<=0)particles.splice(i,1);}}
function damage(){if(player.invuln>0)return;player.hp--;player.invuln=1.1;shake=.45;beep(70,.18,'square');burst(player.x+15,player.y+30,'#ff5caa',20);if(player.hp<=0){player.hp=3;player.x=player.spawnX;player.y=player.spawnY;player.vx=0;player.vy=0;if(boss.active){boss.active=false;boss.attack=0;boss.hp=boss.maxHp;boss.phase=1;boss.pattern=0;boss.x=3620;projectiles.length=0;bossBanner.classList.add('hidden');}toastMessage('The Vanta pulls you back.','MEMORY ANCHOR RESTORED');}else{player.vx=-player.face*250;player.vy=-400;}updateHud();}
function camera(){return{x:Math.max(0,Math.min(world.w-W,player.x-W*.42)),y:Math.max(0,Math.min(world.h-H,player.y-H*.55))};}
function draw(){const cam=camera();ctx.save();const sx=(Math.random()-.5)*shake*18,sy=(Math.random()-.5)*shake*18;ctx.translate(-cam.x+sx,-cam.y+sy);drawWorld(cam);ctx.restore();}
function drawWorld(cam){
  const image = legacyArt[player.x < 900 ? 'floodline' : player.x < 1690 ? 'choir' : player.x < 2700 ? 'reservoir' : 'sunken'];
  ctx.fillStyle='#07101b';
  ctx.fillRect(cam.x,cam.y,W,H);
  if (image?.naturalWidth) {
    const scale = Math.max(W/image.naturalWidth,H/image.naturalHeight);
    ctx.drawImage(image,cam.x-(image.naturalWidth*scale-W)/2,cam.y-(image.naturalHeight*scale-H)/2,image.naturalWidth*scale,image.naturalHeight*scale);
    ctx.fillStyle='#070e1a4a';
    ctx.fillRect(cam.x,cam.y,W,H);
  }
  if (legacyArt.stonework?.naturalWidth) for (const p of platforms) {
    const [l,t,r,b] = p.y === world.floor ? crops.bridge : crops.stone;
    const tile = p.y === world.floor ? 680 : p.w;
    for (let offset=0; offset<p.w; offset+=tile) {
      const width = Math.min(p.w-offset,tile);
      ctx.drawImage(legacyArt.stonework,l,t,(r-l)*width/tile,b-t,p.x+offset,p.y,width,(b-t)*tile/(r-l));
    }
  }
  if (legacyArt.relics?.naturalWidth) for (const gate of gates) {
    const [l,t,r,b] = crops.gate;
    ctx.globalAlpha=player.shards>=gate.need ? .42 : 1;
    const height=world.floor-gate.y, width=height*(r-l)/(b-t);
    ctx.drawImage(legacyArt.relics,l,t,r-l,b-t,gate.x-width/2,gate.y,width,height);
    ctx.globalAlpha=1;
  }
  drawRelics();
  const viewLeft=cam.x-140,viewRight=cam.x+W+140,viewTop=cam.y-160,viewBottom=cam.y+H+160;
  if(running)for(const e of enemies)if(e.alive&&e.x+e.w>viewLeft&&e.x<viewRight&&e.y+e.h>viewTop&&e.y<viewBottom)drawEnemy(e);
  for(const p of projectiles)if(p.x>viewLeft&&p.x<viewRight&&p.y>viewTop&&p.y<viewBottom)drawProjectile(p);
  if((boss.active||boss.defeated)&&boss.x+boss.w>viewLeft&&boss.x<viewRight)drawBoss();if(running)drawPlayer();drawLighting(cam);
  for(const p of particles){ctx.globalAlpha=Math.max(0,p.life/p.max);ctx.fillStyle=p.color;ctx.fillRect(p.x,p.y,p.size,p.size);ctx.globalAlpha=1;}
  drawAtmosphere(cam);
}
function drawRelics(){
  for(const s of shards){
    if(s.got)continue;
    ctx.save();ctx.translate(s.x,s.y+22);
    ctx.fillStyle='#182c35';ctx.beginPath();ctx.moveTo(-28,40);ctx.lineTo(-20,4);ctx.lineTo(-10,-5);ctx.lineTo(10,-5);ctx.lineTo(20,4);ctx.lineTo(28,40);ctx.closePath();ctx.fill();
    ctx.fillStyle='#304f50';ctx.fillRect(-20,5,40,5);ctx.fillStyle='#173a40';ctx.fillRect(-14,13,28,26);
    ctx.fillStyle='#c88b5d';ctx.fillRect(-25,1,3,12);ctx.fillRect(22,1,3,12);ctx.fillStyle='#ffd36e';ctx.shadowBlur=12;ctx.shadowColor='#ffd36e';ctx.beginPath();ctx.arc(-23,0,4,0,Math.PI*2);ctx.arc(23,0,4,0,Math.PI*2);ctx.fill();
    ctx.translate(0,-22+Math.sin(time*2+s.x)*7);ctx.rotate(time);ctx.fillStyle='#ffd36e';ctx.shadowBlur=24;ctx.shadowColor='#ffd36e';ctx.beginPath();ctx.moveTo(0,-17);ctx.lineTo(10,0);ctx.lineTo(0,17);ctx.lineTo(-10,0);ctx.closePath();ctx.fill();ctx.fillStyle='#fff5bd';ctx.fillRect(-2,-11,3,22);ctx.restore();
  }
}
function drawCharacter(pose, x, y, direction, height, opacity = 1) {
  const {sheet, pivot, floor, pixels, rows, facing} = frames[pose];
  const image = images[sheet];
  if (!image.naturalWidth) return;
  ctx.save();
  ctx.translate(x, y);
  const scale = height / pixels;
  ctx.scale(direction * facing * scale, scale);
  ctx.translate(-pivot, -floor);
  ctx.globalAlpha = opacity;
  ctx.beginPath();
  for (const [top, left] of rows) ctx.lineTo(left, top);
  for (let i = rows.length - 1; i >= 0; i--) ctx.lineTo(rows[i][2], rows[i][0]);
  ctx.clip();
  ctx.drawImage(image, 0, 0);
  ctx.restore();
}
function drawPlayer() {
  const pose = pilgrimPose({
    attacking: player.slash > 0, phase: player.animTimer / .2,
    airborne: !player.grounded || player.dashTimer > 0, landing: player.anim === 'land',
    walking: player.anim === 'walk', time
  });
  const opacity = player.invuln > 0 && Math.floor(time * 16) % 2 ? .45 : 1;
  drawCharacter(pose, player.x + player.w / 2, player.y + player.h, player.face, player.h*1.25, opacity);
}
function drawEnemy(e) {
  const sentinel = e.type === 'sentinel';
  const pose = sentinel ? (e.cool > 1.2 || e.cool < .25 ? 'casting' : 'sentinel') : 'walker';
  drawCharacter(pose, e.x + e.w / 2, e.y + e.h + (sentinel ? Math.sin(time * 3) * 5 : 0), e.dir, e.type === 'stalker' ? 112 : 92);
}
function drawProjectile(p){ctx.save();ctx.fillStyle=p.color;ctx.shadowBlur=16;ctx.shadowColor=p.color;ctx.beginPath();ctx.arc(p.x,p.y,5,0,Math.PI*2);ctx.fill();ctx.restore();}
function drawBoss() {
  const {x, y, dir, attack, defeated, hp, maxHp} = boss;
  drawCharacter(attack < .25 && !defeated ? 'raised' : 'warden', x + 34, y + 90, dir, 148, defeated ? .28 : 1);
  if (defeated) return;
  ctx.fillStyle = '#1a0e1a';
  ctx.fillRect(x - 15, y - 100, 98, 5);
  ctx.fillStyle = boss.phase === 3 ? '#ffd36e' : '#ff5caa';
  ctx.fillRect(x - 15, y - 100, 98 * hp / maxHp, 5);
}
function drawLighting(cam){
  ctx.save();ctx.globalCompositeOperation='screen';
  for(const light of [{x:player.x+15,y:player.y+28,r:190,c:'86,245,219'},{x:520,y:640,r:120,c:'255,211,110'},{x:1350,y:520,r:100,c:'255,211,110'},{x:2210,y:440,r:100,c:'255,211,110'}]){const g=ctx.createRadialGradient(light.x,light.y,0,light.x,light.y,light.r);g.addColorStop(0,`rgba(${light.c},.22)`);g.addColorStop(1,`rgba(${light.c},0)`);ctx.fillStyle=g;ctx.fillRect(light.x-light.r,light.y-light.r,light.r*2,light.r*2);}
  ctx.restore();
}
function drawAtmosphere(cam){
  ctx.save();const fog=ctx.createLinearGradient(0,cam.y,0,cam.y+H);fog.addColorStop(0,'rgba(6,10,24,0)');fog.addColorStop(.7,'rgba(6,14,25,.02)');fog.addColorStop(1,'rgba(5,7,14,.42)');ctx.fillStyle=fog;ctx.fillRect(cam.x,cam.y,W,H);
  const vignette=ctx.createRadialGradient(cam.x+W/2,cam.y+H*.46,Math.min(W,H)*.23,cam.x+W/2,cam.y+H*.46,Math.max(W,H)*.78);vignette.addColorStop(.55,'rgba(0,0,0,0)');vignette.addColorStop(1,'rgba(0,0,0,.48)');ctx.fillStyle=vignette;ctx.fillRect(cam.x,cam.y,W,H);ctx.restore();
}
function loop(t){const frameDt=Math.min(.25,(t-last)/1000||0);last=t;const unifiedVisible=depthPrototype&&!depthPrototype.classList.contains('hidden');if(!unifiedVisible){if(running){simulationAccumulator+=frameDt;while(simulationAccumulator>=FIXED_DT){update(FIXED_DT);simulationAccumulator-=FIXED_DT;}draw();}}requestAnimationFrame(loop);}requestAnimationFrame(loop);
