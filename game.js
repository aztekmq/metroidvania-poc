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
const pilgrimSprite = new Image();
let pilgrimReady = false;
pilgrimSprite.onload = () => { pilgrimReady = true; };
pilgrimSprite.src = 'assets/vanta-pilgrim.png';
const pilgrimWalkSprite = new Image();
let pilgrimWalkReady = false;
pilgrimWalkSprite.onload = () => { pilgrimWalkReady = true; };
pilgrimWalkSprite.src = 'assets/vanta-walk-cycle.png';
const pilgrimActionSprite = new Image();
let pilgrimActionReady = false;
pilgrimActionSprite.onload = () => { pilgrimActionReady = true; };
pilgrimActionSprite.src = 'assets/vanta-action-cycle.png';
const ashChoirSprite = new Image();
let ashChoirReady = false;
ashChoirSprite.onload = () => { ashChoirReady = true; };
ashChoirSprite.src = 'assets/ash-choir.png';
const keys = new Set();
let W = 0, H = 0, dpr = 1, last = 0, running = false, paused = false;
let time = 0, shake = 0, toastTimer = 0, audioCtx, ambient, lastHudState = '';
const FIXED_DT = 1 / 60;
let simulationAccumulator = 0;
let jumpQueued = false, attackQueued = false, dashQueued = false, mapOpen = false;
const legacy2d = new URLSearchParams(location.search).has('legacy2d');
const developerDepth = new URLSearchParams(location.search).has('depthLab') || localStorage.getItem('vanta.devDepthLab') === '1';
const hasCampaignSave = () => ['echoes-vanta-save-v2', 'echoes-vanta-save-v2.backup', 'echoes-vanta-save-v1'].some(key => localStorage.getItem(key) !== null);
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
const stars = Array.from({length:130},(_,i)=>({x:(i*97)%4100,y:(i*53)%700+40,s:(i%3)+1,a:(i%7)/10+.25}));

function resize(){ dpr=Math.min(devicePixelRatio||1,2); W=innerWidth; H=innerHeight; canvas.width=W*dpr; canvas.height=H*dpr; ctx.setTransform(dpr,0,0,dpr,0,0); }
addEventListener('resize',resize); resize();
addEventListener('keydown',e=>{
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
async function launchUnifiedCampaign(continueRun = false) {
  title.classList.remove('active');
  hud.classList.add('hidden');
  pauseHint.classList.add('hidden');
  depthPrototype.classList.remove('hidden');
  try {
    const lab = await import('./three-room.js');
    await lab.startCampaign({continueRun});
  } catch (error) {
    depthPrototype.classList.add('hidden');
    title.classList.add('active');
    document.querySelector('#depth-status').textContent='WEBGL CAMPAIGN UNAVAILABLE — CHECK NETWORK OR GPU';
    console.error(error);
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
depthVictoryClose?.addEventListener('click',async()=>{depthPrototype.classList.add('hidden');title.classList.add('active');continueButton?.classList.remove('hidden');try{const lab=await import('./three-room.js');lab.closeDepthPrototype();}catch{}});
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
  const grad=ctx.createLinearGradient(0,cam.y,0,cam.y+H);grad.addColorStop(0,'#111b35');grad.addColorStop(.42,'#091522');grad.addColorStop(1,'#090711');ctx.fillStyle=grad;ctx.fillRect(cam.x,cam.y,W,H);
  drawStars();
  drawArchitecture(cam);
  drawRegionSetPieces(cam);
  ctx.fillStyle='#081b2a';ctx.fillRect(cam.x,855,W,245);ctx.fillStyle='#10404a';for(let x=Math.floor(cam.x/70)*70;x<cam.x+W+100;x+=70){ctx.fillRect(x,884+Math.sin(x)*3,35,2);ctx.fillRect(x+30,920,54,1);ctx.fillStyle='#1f6570';ctx.fillRect(x+8,888,2,22);ctx.fillStyle='#10404a';}
  for(const p of platforms)drawPlatform(p);
  for(const g of gates){const open=player.shards>=g.need;ctx.save();ctx.strokeStyle=open?'#ffd36e':'#ff5caa';ctx.globalAlpha=open?.28:.9;ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(g.x,855);ctx.lineTo(g.x,g.y);for(let y=850;y>g.y;y-=25){ctx.fillStyle=open?'#ffd36e':'#ff5caa';ctx.fillRect(g.x-3,y,6,4);}ctx.stroke();ctx.restore();}
  ctx.save();ctx.strokeStyle=boss.defeated?'#ffd36e':'#275461';ctx.lineWidth=4;ctx.beginPath();ctx.arc(4000,770,54,Math.PI,0);ctx.stroke();ctx.lineWidth=1;ctx.beginPath();ctx.arc(4000,770,42,Math.PI,0);ctx.stroke();ctx.restore();
  drawRelics();
  const viewLeft=cam.x-140,viewRight=cam.x+W+140,viewTop=cam.y-160,viewBottom=cam.y+H+160;
  for(const e of enemies)if(e.alive&&e.x+e.w>viewLeft&&e.x<viewRight&&e.y+e.h>viewTop&&e.y<viewBottom)drawEnemy(e);
  for(const p of projectiles)if(p.x>viewLeft&&p.x<viewRight&&p.y>viewTop&&p.y<viewBottom)drawProjectile(p);
  if((boss.active||boss.defeated)&&boss.x+boss.w>viewLeft&&boss.x<viewRight)drawBoss();if(running)drawPlayer();drawLighting(cam);
  for(const p of particles){ctx.globalAlpha=Math.max(0,p.life/p.max);ctx.fillStyle=p.color;ctx.fillRect(p.x,p.y,p.size,p.size);ctx.globalAlpha=1;}
  drawAtmosphere(cam);
}
function drawStars(){ctx.save();for(const s of stars){ctx.globalAlpha=s.a+Math.sin(time*1.2+s.x)*.08;ctx.fillStyle=s.s===3?'#d8fff5':'#8fd9df';ctx.fillRect(s.x,s.y,s.s,s.s);}ctx.restore();}
function drawRegionSetPieces(cam){
  const focus=cam.x+W*.5;ctx.save();
  if(focus<900){ctx.globalAlpha=.38;ctx.strokeStyle='#56f5db';ctx.lineWidth=2;for(let x=130;x<860;x+=180){ctx.beginPath();ctx.moveTo(x,270);ctx.bezierCurveTo(x-25,380,x+32,470,x-8,590);ctx.stroke();ctx.fillStyle='#56f5db';ctx.fillRect(x-11,580,6,18);}}
  else if(focus<1700){for(let x=980;x<1700;x+=220){ctx.fillStyle='#142e49';ctx.fillRect(x,250,132,310);ctx.strokeStyle='#3c7587';ctx.lineWidth=5;ctx.strokeRect(x+10,260,112,285);ctx.fillStyle=x%440===100?'#ff5caa':'#56f5db';ctx.globalAlpha=.32;ctx.beginPath();ctx.moveTo(x+22,530);ctx.lineTo(x+66,300);ctx.lineTo(x+110,530);ctx.closePath();ctx.fill();ctx.globalAlpha=.7;ctx.strokeStyle='#ffd36e';ctx.lineWidth=3;ctx.beginPath();ctx.arc(x+66,610,24,0,Math.PI*2);ctx.stroke();ctx.fillStyle='#ffd36e';ctx.fillRect(x+64,578,4,32);}}
  else if(focus<2700){ctx.strokeStyle='#2c7c78';ctx.lineWidth=12;ctx.globalAlpha=.6;for(let x=1760;x<2700;x+=250){ctx.beginPath();ctx.moveTo(x,320);ctx.lineTo(x+120,320);ctx.lineTo(x+120,570);ctx.stroke();ctx.strokeStyle='#56f5db';ctx.lineWidth=3;ctx.stroke();ctx.strokeStyle='#2c7c78';ctx.lineWidth=12;ctx.fillStyle='#78e7a9';ctx.globalAlpha=.18;ctx.fillRect(x+35,760,90,12);}}
  else {ctx.globalAlpha=.5;for(let x=2860;x<4050;x+=300){ctx.fillStyle='#172535';ctx.fillRect(x,410,74,445);ctx.fillStyle='#2a4952';ctx.beginPath();ctx.moveTo(x-18,410);ctx.lineTo(x+37,330);ctx.lineTo(x+92,410);ctx.closePath();ctx.fill();ctx.strokeStyle='#ffd36e';ctx.lineWidth=2;ctx.beginPath();ctx.arc(x+37,480,22,0,Math.PI*2);ctx.stroke();}ctx.globalAlpha=.28;ctx.strokeStyle='#ffd36e';ctx.lineWidth=5;ctx.beginPath();ctx.arc(4000,690,190,Math.PI,0);ctx.stroke();}
  ctx.restore();
}
function drawArchitecture(cam){
  ctx.save();
  ctx.globalAlpha=.28;ctx.strokeStyle='#315f77';ctx.lineWidth=4;
  for(let x=-300;x<world.w+300;x+=260){ctx.beginPath();ctx.moveTo(x,855);ctx.quadraticCurveTo(x+130,215,x+260,855);ctx.stroke();ctx.beginPath();ctx.moveTo(x+33,855);ctx.quadraticCurveTo(x+130,330,x+227,855);ctx.stroke();}
  ctx.globalAlpha=.42;ctx.fillStyle='#0d2137';
  for(let x=-200;x<world.w+300;x+=190){const h=120+(x*13%170);ctx.beginPath();ctx.moveTo(x,855);ctx.lineTo(x+24,855-h);ctx.lineTo(x+58,855-h-38);ctx.lineTo(x+92,855-h);ctx.lineTo(x+135,855);ctx.closePath();ctx.fill();ctx.fillStyle='#193749';ctx.fillRect(x+54,855-h-24,6,9);ctx.fillStyle='#0d2137';}
  ctx.globalAlpha=.55;for(let x=-200;x<world.w+400;x+=310){const y=420+(x%110);ctx.fillStyle='#1b5364';ctx.fillRect(x,y,5,210);ctx.fillStyle='#2da0a2';ctx.fillRect(x+1,y+18,3,34);ctx.fillStyle='#1b5364';ctx.fillRect(x-12,y+28,28,4);}
  ctx.globalAlpha=.3;for(let x=-100;x<world.w+250;x+=360){const y=270+(x%90);ctx.fillStyle='#2b5366';ctx.fillRect(x,y,56,3);ctx.fillRect(x+26,y,3,122);ctx.fillStyle='#4b8d90';ctx.fillRect(x+8,y+18,4,8);ctx.fillRect(x+44,y+18,4,8);}
  ctx.restore();
  ctx.save();ctx.globalAlpha=.24;ctx.fillStyle='#0a1723';for(let x=Math.floor(cam.x/160)*160;x<cam.x+W+200;x+=160){ctx.beginPath();ctx.moveTo(x,855);ctx.lineTo(x+38,600);ctx.lineTo(x+76,855);ctx.closePath();ctx.fill();}ctx.restore();
}
function drawPlatform(p){
  const g=ctx.createLinearGradient(0,p.y,0,p.y+p.h);g.addColorStop(0,'#315b5e');g.addColorStop(.08,'#17383f');g.addColorStop(1,'#0a1824');ctx.fillStyle=g;ctx.fillRect(p.x,p.y,p.w,p.h);
  ctx.fillStyle='#79c9b5';ctx.fillRect(p.x,p.y,p.w,3);ctx.fillStyle='#19454d';ctx.fillRect(p.x,p.y+4,p.w,3);
  for(let x=p.x+12;x<p.x+p.w;x+=28){ctx.fillStyle='#0c2631';ctx.fillRect(x,p.y+14,2,p.h-16);ctx.fillStyle='#274e50';ctx.fillRect(x+4,p.y+16,10,2);ctx.fillRect(x+4,p.y+29,5,2);}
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
function drawAttackBlade(){if(player.slash<=0)return;ctx.save();ctx.strokeStyle='#f4fff9';ctx.lineWidth=4;ctx.shadowBlur=18;ctx.shadowColor='#56f5db';ctx.beginPath();ctx.moveTo(-10,-17);ctx.lineTo(-52,-58);ctx.stroke();ctx.strokeStyle='#ffd36e';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(-8,-18);ctx.lineTo(-50,-60);ctx.stroke();ctx.restore();}
function drawPlayer(){
  const bob=player.grounded?Math.sin(time*8)*1.5:0,x=player.x,y=player.y+bob;ctx.save();ctx.translate(x+15,y+27);ctx.scale(-player.face*1.2,1.35);ctx.globalAlpha=player.invuln>0&&Math.floor(time*16)%2?.35:1;
  if(player.anim==='land'){ctx.translate(0,7);ctx.scale(1.12,.82);}else if(player.anim==='jump'){ctx.rotate(Math.sign(player.vx||player.face)*-.07);ctx.scale(.96,1.06);}else if(player.anim==='attack'){const phase=Math.min(1,player.animTimer/.20);ctx.translate(phase*8,0);ctx.rotate(-.12+phase*.24);ctx.scale(1.06,.98);}
  if(pilgrimReady){
    ctx.save();ctx.scale(1/1.2,1/1.35);ctx.globalAlpha=.22;ctx.filter='blur(8px) saturate(1.4)';ctx.globalCompositeOperation='screen';ctx.drawImage(pilgrimSprite,-50,-87,100,120);ctx.restore();
    ctx.globalAlpha=1;ctx.filter='contrast(1.08) saturate(1.12)';ctx.shadowBlur=18;ctx.shadowColor='#56f5db';ctx.save();ctx.scale(1/1.2,1/1.35);
    const walking=player.anim==='walk'&&player.grounded&&Math.abs(player.vx)>35;
    if(walking&&pilgrimWalkReady){const frameW=pilgrimWalkSprite.naturalWidth/4;const frame=Math.floor(time*(7+Math.min(5,Math.abs(player.vx)/80)))%4;ctx.drawImage(pilgrimWalkSprite,frame*frameW,0,frameW,pilgrimWalkSprite.naturalHeight,-50,-87,100,120);}
    else if(pilgrimActionReady){const frameW=pilgrimActionSprite.naturalWidth/6;let frame=0;if(player.anim==='attack'){const phase=Math.min(.999,player.animTimer/.20);frame=phase<.3?1:phase<.62?2:3;}else if(player.anim==='jump'||player.dashTimer>0)frame=4;else if(player.anim==='land')frame=5;ctx.drawImage(pilgrimActionSprite,frame*frameW,0,frameW,pilgrimActionSprite.naturalHeight,-50,-87,100,120);}
    else {if(!player.grounded)ctx.rotate(Math.sign(player.vx||player.face)*-.06);ctx.drawImage(pilgrimSprite,-50,-87,100,120);}
    ctx.restore();ctx.filter='none';
    if(player.dashTimer>0){ctx.strokeStyle='#56f5db';ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(-82,8);ctx.lineTo(-52,8);ctx.stroke();}
    drawAttackBlade();if(player.slash>0){ctx.strokeStyle='#d9f5ea';ctx.lineWidth=5;ctx.shadowBlur=25;ctx.beginPath();ctx.arc(-8,-35,49,-.85,.85);ctx.stroke();}
    ctx.restore();return;
  }
  ctx.shadowBlur=28;ctx.shadowColor='#56f5db';
  // Tall penitential silhouette: pointed helm, layered mantle, and plated torso.
  ctx.fillStyle='#c5fff1';ctx.beginPath();ctx.moveTo(-12,26);ctx.lineTo(-13,4);ctx.lineTo(-10,-12);ctx.lineTo(-5,-25);ctx.lineTo(0,-43);ctx.lineTo(5,-25);ctx.lineTo(11,-12);ctx.lineTo(12,26);ctx.closePath();ctx.fill();
  ctx.fillStyle='#4f9c99';ctx.beginPath();ctx.moveTo(-14,25);ctx.lineTo(-18,9);ctx.lineTo(-10,1);ctx.lineTo(-6,15);ctx.lineTo(0,7);ctx.lineTo(6,15);ctx.lineTo(10,1);ctx.lineTo(18,9);ctx.lineTo(13,25);ctx.closePath();ctx.fill();
  ctx.fillStyle='#17323b';ctx.fillRect(-8,-13,16,17);ctx.fillStyle='#07121f';ctx.fillRect(-6,-9,12,8);ctx.fillStyle='#56f5db';ctx.fillRect(2,-6,5,2);
  ctx.fillStyle='#d9f5ea';ctx.fillRect(-9,14,18,3);ctx.fillStyle='#8ad6c6';ctx.fillRect(-10,19,20,3);ctx.fillStyle='#183740';ctx.fillRect(-4,21,3,5);ctx.fillRect(3,21,3,5);
  ctx.strokeStyle='#ffd36e';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(-7,2);ctx.lineTo(-7,15);ctx.moveTo(7,2);ctx.lineTo(7,15);ctx.stroke();
  ctx.strokeStyle='#edfef8';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(10,-2);ctx.lineTo(26,16);ctx.stroke();ctx.fillStyle='#ffd36e';ctx.fillRect(24,14,4,4);
  ctx.strokeStyle='#ffd36e';ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(-6,5);ctx.lineTo(-6,24);ctx.moveTo(6,5);ctx.lineTo(6,24);ctx.stroke();ctx.fillStyle='#ff5caa';ctx.fillRect(-8,25,4,2);ctx.fillRect(5,25,4,2);
  if(player.dashTimer>0){ctx.strokeStyle='#56f5db';ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(-40,5);ctx.lineTo(-16,5);ctx.stroke();}
  drawAttackBlade();if(player.slash>0){ctx.strokeStyle='#d9f5ea';ctx.lineWidth=5;ctx.shadowBlur=25;ctx.beginPath();ctx.arc(-7,0,42,-.85,.85);ctx.stroke();}
  ctx.restore();
}
function drawEnemy(e){
  if(ashChoirReady){
    ctx.save();const scale=e.type==='stalker'?1.02:e.type==='sentinel'?.9:.84;const w=84*scale,h=104*scale;ctx.translate(e.x+17,e.y+50);ctx.scale(e.dir,1);ctx.globalAlpha=.2;ctx.globalCompositeOperation='screen';ctx.filter='blur(7px) saturate(1.5)';ctx.drawImage(ashChoirSprite,-w/2,-h,w,h);ctx.restore();
    ctx.save();ctx.translate(e.x+17,e.y+50);ctx.scale(e.dir,1);ctx.filter=e.type==='sentinel'?'hue-rotate(55deg) saturate(1.35)':e.type==='stalker'?'hue-rotate(-24deg) saturate(1.15)':'contrast(1.1) saturate(1.1)';ctx.shadowBlur=14;ctx.shadowColor=e.type==='sentinel'?'#7356ff':e.type==='stalker'?'#ff8a5b':'#e33f78';ctx.drawImage(ashChoirSprite,-w/2,-h,w,h);ctx.filter='none';ctx.restore();return;
  }
  ctx.save();ctx.translate(e.x+17,e.y+25);const color=e.type==='sentinel'?'#7356ff':e.type==='stalker'?'#ff8a5b':'#e33f78';ctx.shadowBlur=18;ctx.shadowColor=color;
  if(e.type==='walker'){ctx.fillStyle='#341a31';ctx.beginPath();ctx.moveTo(-17,25);ctx.lineTo(-14,-8);ctx.lineTo(-7,-19);ctx.lineTo(0,-31);ctx.lineTo(7,-19);ctx.lineTo(14,-8);ctx.lineTo(17,25);ctx.closePath();ctx.fill();ctx.fillStyle=color;ctx.fillRect(-12,-4,24,25);ctx.fillStyle='#ffd0de';ctx.fillRect(3,1,5,3);ctx.fillStyle='#7d2d5d';ctx.fillRect(-18,15,7,3);ctx.fillRect(11,15,7,3);}
  else if(e.type==='stalker'){ctx.fillStyle='#381f29';ctx.beginPath();ctx.moveTo(-18,25);ctx.lineTo(-20,4);ctx.lineTo(-8,-18);ctx.lineTo(0,-26);ctx.lineTo(8,-18);ctx.lineTo(20,4);ctx.lineTo(18,25);ctx.closePath();ctx.fill();ctx.fillStyle=color;ctx.fillRect(-11,-3,22,20);ctx.strokeStyle='#ffd36e';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(-17,9);ctx.lineTo(-28,20);ctx.moveTo(17,9);ctx.lineTo(28,20);ctx.stroke();ctx.fillStyle='#ffe9cf';ctx.fillRect(3,0,5,3);}
  else {ctx.fillStyle='#171733';ctx.beginPath();ctx.moveTo(-20,25);ctx.lineTo(-18,-8);ctx.lineTo(-10,-17);ctx.lineTo(-10,-28);ctx.lineTo(0,-20);ctx.lineTo(10,-28);ctx.lineTo(10,-17);ctx.lineTo(18,-8);ctx.lineTo(20,25);ctx.closePath();ctx.fill();ctx.fillStyle=color;ctx.fillRect(-12,-5,24,22);ctx.fillStyle='#f2d8ff';ctx.fillRect(3,-1,6,3);ctx.strokeStyle=color;ctx.lineWidth=2;ctx.beginPath();ctx.arc(0,-4,23,Math.PI,0);ctx.stroke();}
  ctx.restore();
}
function drawProjectile(p){ctx.save();ctx.fillStyle=p.color;ctx.shadowBlur=16;ctx.shadowColor=p.color;ctx.beginPath();ctx.arc(p.x,p.y,5,0,Math.PI*2);ctx.fill();ctx.restore();}
function drawBoss(){const x=boss.x,y=boss.y;ctx.save();ctx.translate(x+34,y+45);ctx.scale(boss.dir,1);ctx.fillStyle=boss.defeated?'#765f3d':'#42244e';ctx.shadowBlur=30;ctx.shadowColor='#ff5caa';ctx.beginPath();ctx.moveTo(-34,45);ctx.lineTo(-29,-17);ctx.lineTo(-21,-33);ctx.lineTo(-12,-42);ctx.lineTo(-5,-59);ctx.lineTo(0,-48);ctx.lineTo(5,-59);ctx.lineTo(12,-42);ctx.lineTo(21,-33);ctx.lineTo(29,-17);ctx.lineTo(34,45);ctx.closePath();ctx.fill();ctx.fillStyle='#24152c';ctx.fillRect(-22,5,44,34);ctx.fillStyle='#ff5caa';ctx.fillRect(-14,-9,28,5);ctx.fillStyle='#ffd36e';ctx.fillRect(-5,-1,10,15);ctx.fillStyle='#8c3f69';ctx.fillRect(-19,18,5,20);ctx.fillRect(-3,18,5,20);ctx.fillRect(13,18,5,20);ctx.strokeStyle='#d9f5ea';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(-31,8);ctx.lineTo(-47,27);ctx.moveTo(31,8);ctx.lineTo(47,27);ctx.stroke();ctx.restore();if(!boss.defeated){ctx.fillStyle='#1a0e1a';ctx.fillRect(x-15,y-22,98,5);ctx.fillStyle=boss.phase===3?'#ffd36e':'#ff5caa';ctx.fillRect(x-15,y-22,98*(boss.hp/boss.maxHp),5);}}
function drawLighting(cam){
  ctx.save();ctx.globalCompositeOperation='screen';
  for(const light of [{x:player.x+15,y:player.y+28,r:190,c:'86,245,219'},{x:520,y:640,r:120,c:'255,211,110'},{x:1350,y:520,r:100,c:'255,211,110'},{x:2210,y:440,r:100,c:'255,211,110'}]){const g=ctx.createRadialGradient(light.x,light.y,0,light.x,light.y,light.r);g.addColorStop(0,`rgba(${light.c},.22)`);g.addColorStop(1,`rgba(${light.c},0)`);ctx.fillStyle=g;ctx.fillRect(light.x-light.r,light.y-light.r,light.r*2,light.r*2);}
  ctx.restore();
}
function drawAtmosphere(cam){
  ctx.save();const fog=ctx.createLinearGradient(0,cam.y,0,cam.y+H);fog.addColorStop(0,'rgba(6,10,24,0)');fog.addColorStop(.7,'rgba(6,14,25,.02)');fog.addColorStop(1,'rgba(5,7,14,.42)');ctx.fillStyle=fog;ctx.fillRect(cam.x,cam.y,W,H);
  const vignette=ctx.createRadialGradient(cam.x+W/2,cam.y+H*.46,Math.min(W,H)*.23,cam.x+W/2,cam.y+H*.46,Math.max(W,H)*.78);vignette.addColorStop(.55,'rgba(0,0,0,0)');vignette.addColorStop(1,'rgba(0,0,0,.48)');ctx.fillStyle=vignette;ctx.fillRect(cam.x,cam.y,W,H);ctx.restore();
}
function loop(t){const frameDt=Math.min(.25,(t-last)/1000||0);last=t;const unifiedVisible=depthPrototype&&!depthPrototype.classList.contains('hidden');if(!unifiedVisible){if(running){simulationAccumulator+=frameDt;while(simulationAccumulator>=FIXED_DT){update(FIXED_DT);simulationAccumulator-=FIXED_DT;}draw();}else{time+=frameDt;draw();}}requestAnimationFrame(loop);}requestAnimationFrame(loop);
