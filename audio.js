// Regions share an exploration score. The boss and ambience run on their
// own gain nodes so changing rooms never cuts off a tail or restarts a cue.
// These are original instrumental cues shaped by the requested classical
// moods, not copies of any composition or recording:
// opening / Mozart-like requiem sorrow, Floodline / Beethoven-like moonlit
// unease, Choir / Bach-like gothic counterpoint, Reservoir / Vivaldi-like
// winter turbulence, and Warden / Mussorgsky-like apocalyptic terror.
const settings = {music:55, effects:75, muted:false};
const key = 'vanta.audio.v1';
try {
  const saved = JSON.parse(localStorage.getItem(key));
  for (const name of ['music','effects']) {
    if (Number.isFinite(saved?.[name])) settings[name] = Math.max(0,Math.min(100,saved[name]));
  }
  settings.muted = saved?.muted === true;
} catch {}

let context;
let playing = false;
let boss = false;
let paused = false;
let score = 'opening';
let effects;
let master;
let foley;
const loops = {};
const lastPlayed = {};
const SCORE_CUES = ['opening','floodline','choir','reservoir','warden'];
const mute = document.querySelector('#mute-all');
const music = document.querySelector('#score-volume');
const sounds = document.querySelector('#effect-volume');

function mix() {
  if (!context) return;
  const time = context.currentTime;
  const volume = playing && !settings.muted && !document.hidden ? 1 : 0;
  master.gain.setTargetAtTime(volume, time, .025);
  effects.gain.setTargetAtTime(settings.effects/100,time,.03);
  const level = (paused ? .32 : .7) * settings.music/100;
  const activeCue = boss ? 'warden' : (score === 'sunken' ? 'opening' : score);
  for (const [name,bus] of Object.entries(loops)) {
    const target = name === 'ruins' ? (paused ? .1 : .32) * settings.effects/100
      : (name === activeCue ? level : 0);
    bus.gain.setTargetAtTime(target,time,.24);
  }
}

function refresh() {
  for (const [slider,value] of [[music,settings.music],[sounds,settings.effects]]) {
    slider.value = value;
    slider.previousElementSibling.value = value + '%';
  }
  mute.textContent = settings.muted ? 'Unmute all' : 'Mute all';
  mute.setAttribute('aria-pressed',String(settings.muted));
  mix();
}

function set(name,value) {
  settings[name] = value;
  try { localStorage.setItem(key, JSON.stringify(settings)); } catch {}
  refresh();
}
music.oninput = () => set('music',music.valueAsNumber);
sounds.oninput = () => set('effects',sounds.valueAsNumber);
sounds.onchange = () => effect('shard');
mute.onclick = () => set('muted',!settings.muted);
refresh();

async function load(name) {
  try {
    const response = await fetch('assets/audio/' + name + '.mp3');
    if (!response.ok) throw new Error(response.status);
    const data = await context.decodeAudioData(await response.arrayBuffer());
    if (name === 'foley') {
      foley = data;
      return;
    }
    const source = context.createBufferSource();
    source.buffer = data;
    source.loop = true;
    const bus = loops[name] = context.createGain();
    bus.gain.value = 0;
    source.connect(bus).connect(master);
    source.start();
    mix();
  } catch (error) {
    console.warn('Audio unavailable',name,error);
  }
}

// Called synchronously in the title button gesture, including on iOS.
export function startAudio() {
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) return;
  playing = true;
  paused = boss = false;
  score = 'opening';
  if (!context) {
    try { context = new Audio(); } catch { return; }
    master = context.createGain();
    master.gain.value = 0;
    master.connect(context.destination);
    effects = context.createGain();
    effects.connect(master);
    for (const name of ['foley','ruins',...SCORE_CUES]) load(name);
  }
  context.resume().catch(()=>{});
  mix();
}

export function stopAudio() {
  playing = false;
  mix();
  context?.suspend().catch(()=>{});
}

export function scoreMode(inBattle, inGuide, region = 'floodline') {
  if (boss === inBattle && paused === inGuide && score === region) return;
  boss = inBattle;
  paused = inGuide;
  score = SCORE_CUES.includes(region) || region === 'sunken' ? region : 'floodline';
  mix();
}

function currentCue() {
  return boss ? 'warden' : (score === 'sunken' ? 'opening' : score);
}

if (new URLSearchParams(location.search).has('vantaTest')) {
  window.__vantaAudio = {currentCue};
}

function recover() {
  if (playing && !document.hidden && context && context.state !== 'running') {
    context.resume().catch(()=>{});
  }
}
document.addEventListener('pointerdown',recover);
document.addEventListener('keydown',recover);
document.addEventListener('visibilitychange',()=>{
  if (!playing || !context) return;
  mix();
  if (document.hidden) context.suspend().catch(()=>{});
  else recover();
});

// Start, duration at source speed, playback rate and gain in the effects reel.
const cuts = {
  step:[.085,.34,1.28,.34], land:[1.44,.46,.88,.68],
  jump:[.58,.48,1.42,.83], slash:[2.94,.65,1.26,.68],
  dash:[2.15,.6,.93,.95], hit:[6,.84,1.3,.62],
  hurt:[9.08,.9,.86,1.12], bolt:[.56,.5,.64,.75],
  break:[5.99,1.45,.82,.86], shard:[13.62,.99,1,.93],
  fall:[15.05,1.38,.87,.93], page:[12.02,.48,1,.85],
  bell:[16.55,4.25,1,.98], echo:[13.62,.99,1.55,.8],
  warning:[15.09,1.33,1.55,.68]
};
export function effect(name) {
  if (!playing || !foley || !settings.effects || settings.muted || context.state !== 'running') return;
  const t = context.currentTime;
  if (t - lastPlayed[name] < .065) return;
  lastPlayed[name] = t;
  const [offset,duration,rate,volume] = cuts[name];
  const source = context.createBufferSource();
  source.buffer = foley;
  source.playbackRate.value = rate;
  const trim = context.createGain();
  const end = t + duration/rate;
  trim.gain.setValueAtTime(0,t);
  trim.gain.linearRampToValueAtTime(volume,t+.004);
  trim.gain.setValueAtTime(volume,end-.055);
  trim.gain.linearRampToValueAtTime(0,end);
  source.connect(trim).connect(effects);
  source.start(t,offset,duration);
}
