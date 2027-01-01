import * as THREE from 'https://unpkg.com/three@0.160.0/build/three.module.js';
import {GLTFLoader} from 'https://unpkg.com/three@0.160.0/examples/jsm/loaders/GLTFLoader.js';
import {loadVantaCore} from './wasm/core.js';

const root = document.querySelector('#depth-prototype');
const canvas = document.querySelector('#depth-canvas');
const status = document.querySelector('#depth-status');
let renderer;
let scene;
let camera;
let hero;
let blade;
let initialized = false;
let raf = 0;
let setupPromise = null;
let animateLoop = null;
let pilgrimMixer = null;
let pilgrimActions = {};
let pilgrimActionName = '';
let pilgrimAssetStatus = 'PROVISIONAL RIG';
let pointerX = 0;
let pointerY = 0;
let attackPulse = 0;
let jumpPulse = 0;
let attackElapsed = 0;
let attackMissReported = false;
const attackHitTargets = new Set();
let previousFace = 1;
let landingPulse = 0;
let turnTimer = 0;
let hurtTimer = 0;
let recoveryTimer = 0;
let attackTrail;
let bladeSample = null;
let attackCanDamage = false;
const impactBursts = [];
const bellWaves = [];
let bellWarmPulse = 0;
let animationState = 'idle';
let enemy;
const enemies = [];
const projectiles = [];
let roomIndex = 0;
let roomDecor;
let roomPlatforms = [];
let roomHazards = [];
let roomGaps = [];
let roomBreakables = [];
let optionalRelic;
let hazardCooldown = 0;
let roomSeal;
let passageGate;
let eastGrille;
let liftShaft;
let echoClapper;
let memoryShard;
let bellAssembly;
let roomLabel;
let roomLight;
let depthMapOpen = false;
let victoryOverlayOpen = false;
const SAVE_VERSION = 2;
const SAVE_KEY = 'echoes-vanta-save-v2';
const LEGACY_SAVE_KEY = 'echoes-vanta-save-v1';
const BACKUP_SAVE_KEY = 'echoes-vanta-save-v2.backup';
let campaignId = null;
let saveRevision = 0;
let roomEntrySide = 'left';
let lastSafeFooting = {x: -1.2, y: 0};
const LEGACY_ROOM_ALIASES = [8, 13, 20];
const CAMPAIGN_ROOMS = [
  {id: 0, name: 'FLOODLINE WAKE', region: 'THE FLOODLINE', theme: 'floodline', right: 1, layout: 'wake', reward: 'movement' },
  {id: 1, name: 'SILT SLUICE', region: 'THE FLOODLINE', theme: 'floodline', right: 2, layout: 'sluice', up: 3, reward: 'hazard' },
  {id: 2, name: 'ECHO VAULT', region: 'THE FLOODLINE', theme: 'floodline', right: 3, layout: 'vault', up: 4, reward: 'memory' },
  {id: 3, name: 'BROKEN PUMP', region: 'THE FLOODLINE', theme: 'floodline', right: 4, layout: 'pump', down: 1, reward: 'shortcut' },
  {id: 4, name: 'MOSS GALLERY', region: 'THE FLOODLINE', theme: 'floodline', right: 5, layout: 'moss', down: 2, reward: 'hidden chamber' },
  {id: 5, name: 'SUBMERGED GATE', region: 'THE FLOODLINE', theme: 'floodline', right: 6, layout: 'gate', sealed: true, reward: 'choir access' },
  {id: 6, name: 'CHOIR VESTIBULE', region: 'CHOIR GALLERY', theme: 'choir', right: 7, layout: 'vestibule', reward: 'map' },
  {id: 7, name: 'CHOIR NAVE', region: 'CHOIR GALLERY', theme: 'choir', right: 8, layout: 'nave', up: 9, reward: 'balcony route' },
  {id: 8, name: 'CHOIR GALLERY', region: 'CHOIR GALLERY', theme: 'choir', right: 9, layout: 'bell', bell: true, reward: 'bell' },
  {id: 9, name: 'BELL BALCONY', region: 'CHOIR GALLERY', theme: 'choir', right: 10, layout: 'balcony', down: 7, reward: 'bell return' },
  {id: 10, name: 'CHOIR RELIQUARY', region: 'CHOIR GALLERY', theme: 'choir', right: 11, layout: 'reliquary', reward: 'memory' },
  {id: 11, name: 'EAST PASSAGE', region: 'CHOIR GALLERY', theme: 'choir', right: 12, layout: 'passage', sealed: true, reward: 'reservoir access' },
  {id: 12, name: 'RESERVOIR INTAKE', region: 'BLACK RESERVOIR', theme: 'reservoir', right: 13, layout: 'intake', reward: 'machinery' },
  {id: 13, name: 'TURBINE HALL', region: 'BLACK RESERVOIR', theme: 'reservoir', right: 14, layout: 'turbine', up: 15, reward: 'dash route' },
  {id: 14, name: 'PUMPWORKS', region: 'BLACK RESERVOIR', theme: 'reservoir', right: 15, layout: 'pumpworks', up: 16, reward: 'hazard' },
  {id: 15, name: 'FLOODED STEPS', region: 'BLACK RESERVOIR', theme: 'reservoir', right: 16, layout: 'steps', down: 13, reward: 'vertical route' },
  {id: 16, name: 'CLAPPER ALCOVE', region: 'BLACK RESERVOIR', theme: 'reservoir', right: 17, layout: 'clapper', down: 14, reward: 'echo step' },
  {id: 17, name: 'RESERVOIR SLUICE', region: 'BLACK RESERVOIR', theme: 'reservoir', right: 18, layout: 'sluice', sealed: true, reward: 'sunken access' },
  {id: 18, name: 'SUNKEN ANTECHAMBER', region: 'THE SUNKEN SEAL', theme: 'sunken', right: 19, layout: 'antechamber', up: 20, reward: 'ritual clue' },
  {id: 19, name: 'TRIBUNAL HALL', region: 'THE SUNKEN SEAL', theme: 'sunken', right: 20, layout: 'tribunal', up: 21, reward: 'boss route' },
  {id: 20, name: 'THE SUNKEN SEAL', region: 'THE SUNKEN SEAL', theme: 'sunken', right: 21, layout: 'seal', sealed: true, reward: 'warden gate' },
  {id: 21, name: 'WARDEN ARENA', region: 'THE SUNKEN SEAL', theme: 'sunken', right: 22, layout: 'arena', boss: true, reward: 'victory path' },
  {id: 22, name: 'MEMORY CRYPT', region: 'THE SUNKEN SEAL', theme: 'sunken', right: 23, layout: 'crypt', reward: 'memory restored' },
  {id: 23, name: 'DAWN LIFT', region: 'THE SUNKEN SEAL', theme: 'sunken', right: null, layout: 'dawn', reward: 'campaign victory' }
];
// Authored gameplay blueprints. These are intentionally explicit per room so
// room identity is carried by collision, traversal, hazards and secrets, not
// only by a different background material.
const ROOM_DESIGNS = [
  {platforms: [{left:-7.4,right:-4.1,y:1.15},{left:-2.4,right:.4,y:1.65}], hazards:[{left:4.2,right:6.3,kind:'cold water'}], story:'A drowned wake beneath the first flood marker.'},
  {platforms: [{left:-6.8,right:-3.8,y:1.35},{left:-1.8,right:1.2,y:2.05},{left:3.2,right:6.2,y:1.15}], moving:[{left:-.2,right:2.0,y:2.75,amplitude:1.35,speed:.8,phase:1.1}], hazards:[{left:6.6,right:8.1,kind:'sluice teeth'}], story:'Silt gates pulse with a route above the waterline.'},
  {platforms: [{left:-6.9,right:-4.2,y:1.2},{left:-2.6,right:.2,y:2.05},{left:2.2,right:5.3,y:1.25}], breakable:{x:6.5,y:1.25,width:1.15,optionalReward:'floodline rune'}, story:'A sealed memory vault hides a route behind cracked masonry.'},
  {platforms: [{left:-7.6,right:-5.0,y:1.7},{left:-3.9,right:-1.1,y:1.1},{left:1.0,right:3.8,y:2.45},{left:5.0,right:7.4,y:1.2}], collapse:[{left:1.0,right:3.8,y:2.45,collapseDelay:.65}], hazards:[{left:-.7,right:.2,kind:'steam vent'}], story:'The broken pump still remembers its pressure cycle.'},
  {platforms: [{left:-7.1,right:-4.5,y:1.05},{left:-3.2,right:-.5,y:1.85},{left:.8,right:3.3,y:1.2},{left:4.4,right:7.2,y:2.2}], breakable:{x:-7.9,y:1.5,width:.7,optionalReward:'moss reliquary'}, hazards:[{left:3.5,right:4.1,kind:'thorn water'}], story:'Moss has swallowed a side chapel and its hidden reliquary.'},
  {platforms: [{left:-6.8,right:-4.1,y:1.3},{left:-2.8,right:.1,y:2.0},{left:1.8,right:4.5,y:1.15},{left:5.2,right:7.8,y:2.25}], hazards:[{left:-1.1,right:-.3,kind:'flood surge'}], story:'The submerged gate is the first passage that demands a blade.'},
  {platforms: [{left:-7.2,right:-4.2,y:1.1},{left:-2.5,right:.4,y:1.8},{left:2.0,right:4.8,y:1.15},{left:5.5,right:7.6,y:2.1}], moving:[{left:-.5,right:1.6,y:2.8,amplitude:1.1,speed:.55,phase:2.2}], story:'The Choir begins as a vestibule of drowned votive lamps.'},
  {platforms: [{left:-7.6,right:-5.0,y:1.6},{left:-4.0,right:-1.3,y:2.3},{left:.1,right:2.8,y:1.15},{left:3.8,right:7.2,y:2.0}], collapse:[{left:-4.0,right:-1.3,y:2.3,collapseDelay:.5}], hazards:[{left:2.9,right:3.6,kind:'falling masonry'}], story:'The nave forces a choice between a high aisle and a safe floor.'},
  {platforms: [{left:-7.2,right:-4.8,y:1.25},{left:-2.7,right:-.1,y:2.05},{left:1.75,right:5.15,y:1.78},{left:5.7,right:7.7,y:1.25}], hazards:[{left:-4.1,right:-3.3,kind:'bell resonance'}], story:'A cracked bell waits above the Gallery, out of reach until Echo Step.'},
  {platforms: [{left:-7.3,right:-4.5,y:1.15},{left:-3.4,right:-.8,y:2.35},{left:.1,right:2.3,y:1.3},{left:3.2,right:6.5,y:2.0}], moving:[{left:-1.2,right:1.0,y:3.05,amplitude:1.05,speed:.7,phase:.4}], story:'The balcony route makes the bell a physical return objective.'},
  {platforms: [{left:-7.2,right:-4.8,y:1.35},{left:-3.5,right:-.5,y:1.9},{left:.9,right:3.3,y:1.15},{left:4.3,right:7.3,y:2.4}], breakable:{x:-7.9,y:1.2,width:.75,optionalReward:'choir sigil'}, hazards:[{left:3.4,right:4.1,kind:'hanging bell'}], story:'The Reliquary rewards the player who returns after the bell changes.'},
  {platforms: [{left:-7.3,right:-4.4,y:1.0},{left:-2.9,right:-.2,y:2.1},{left:1.0,right:3.7,y:1.15},{left:4.7,right:7.8,y:2.2}], collapse:[{left:4.7,right:7.8,y:2.2,collapseDelay:.7}], hazards:[{left:-.4,right:.4,kind:'choir drop'}], story:'The East Passage is a deliberate threshold, not a bell deadlock.'},
  {platforms: [{left:-7.4,right:-4.5,y:1.25},{left:-3.4,right:-.7,y:2.2},{left:.4,right:3.0,y:1.1},{left:4.0,right:7.2,y:1.85}], hazards:[{left:3.1,right:4.0,kind:'reservoir runoff'}], story:'The intake reveals the machinery beneath Black Reservoir.'},
  {platforms: [{left:-7.2,right:-4.2,y:1.1},{left:-3.2,right:-.6,y:2.0},{left:.4,right:2.8,y:2.85},{left:4.0,right:7.4,y:1.25}], moving:[{left:.4,right:2.6,y:2.85,amplitude:1.25,speed:.65,phase:1.6}], story:'A turbine hall turns its upper walkway in a slow mechanical orbit.'},
  {platforms: [{left:-7.4,right:-5.0,y:1.7},{left:-4.1,right:-1.5,y:1.0},{left:-.4,right:2.4,y:2.25},{left:3.3,right:7.3,y:1.2}], collapse:[{left:-7.4,right:-5.0,y:1.7,collapseDelay:.55}], hazards:[{left:2.5,right:3.25,kind:'pressure jet'}], story:'Pumpworks alternates safe stone with vents that punish autopilot.'},
  {platforms: [{left:-7.2,right:-4.2,y:1.2},{left:-3.5,right:-.4,y:2.45},{left:.6,right:3.0,y:1.25},{left:4.0,right:7.5,y:2.0}], moving:[{left:-3.5,right:-.5,y:2.45,amplitude:1.15,speed:.5,phase:.9}], hazards:[{left:-.3,right:.5,kind:'black water'}], story:'Flooded steps descend toward the exposed clapper.'},
  {platforms: [{left:-7.4,right:-5.0,y:1.1},{left:-4.1,right:-1.3,y:1.9},{left:.1,right:2.7,y:1.2},{left:3.5,right:7.3,y:2.25}], breakable:{x:-7.8,y:1.35,width:.7,optionalReward:'clapper cache'}, hazards:[{left:2.8,right:3.5,kind:'echo current'}], story:'The clapper alcove is an optional return chamber with a clear reward.'},
  {platforms: [{left:-7.3,right:-4.5,y:1.4},{left:-3.3,right:-.5,y:2.2},{left:.8,right:3.0,y:1.1},{left:4.0,right:7.4,y:2.0}], collapse:[{left:4.0,right:7.4,y:2.0,collapseDelay:.6}], hazards:[{left:-.4,right:.45,kind:'sluice impact'}], story:'The Reservoir Sluice is the final water gate and the Echo Step threshold.'},
  {platforms: [{left:-7.5,right:-4.7,y:1.15},{left:-3.5,right:-.8,y:2.35},{left:.2,right:2.8,y:1.25},{left:3.8,right:7.5,y:2.1}], moving:[{left:-3.0,right:-.9,y:2.35,amplitude:1.25,speed:.6,phase:1.4}], hazards:[{left:2.9,right:3.7,kind:'sunken mist'}], story:'The Antechamber drops the player into the tribunal route.'},
  {platforms: [{left:-7.4,right:-4.8,y:1.35},{left:-3.7,right:-.9,y:2.2},{left:.2,right:2.6,y:1.1},{left:3.7,right:7.3,y:2.5}], breakable:{x:-7.8,y:1.3,width:.75,optionalReward:'tribunal witness'}, collapse:[{left:3.7,right:7.3,y:2.5,collapseDelay:.8}], story:'The Tribunal hides testimony behind a destructible stone witness wall.'},
  {platforms: [{left:-7.2,right:-4.3,y:1.1},{left:-3.2,right:-.4,y:2.0},{left:.6,right:3.0,y:1.2},{left:4.0,right:7.4,y:2.2}], hazards:[{left:-.5,right:.35,kind:'ritual flame'}], story:'A monumental seal chamber turns the route into a final combat approach.'},
  {platforms: [{left:-7.5,right:-4.7,y:1.4},{left:-3.6,right:-.6,y:2.1},{left:.2,right:3.2,y:1.2},{left:4.0,right:7.4,y:2.0}], moving:[{left:.2,right:2.7,y:2.85,amplitude:1.0,speed:.45,phase:2.8}], hazards:[{left:-.5,right:.4,kind:'warden tide'}], story:'The Warden arena is a wide combat room with a moving safe lane.'},
  {platforms: [{left:-7.2,right:-4.4,y:1.2},{left:-3.1,right:-.2,y:2.3},{left:.8,right:3.5,y:1.15},{left:4.4,right:7.5,y:2.15}], collapse:[{left:-3.1,right:-.2,y:2.3,collapseDelay:.55}], hazards:[{left:3.6,right:4.3,kind:'memory ash'}], story:'The crypt is a quiet post-boss climb through recovered memories.'},
  {platforms: [{left:-7.3,right:-4.8,y:1.15},{left:-3.6,right:-.8,y:2.25},{left:.3,right:2.8,y:1.25},{left:4.0,right:7.4,y:2.1}], breakable:{x:6.7,y:1.2,width:.85,optionalReward:'warden sigil'}, hazards:[{left:-.6,right:.35,kind:'last tide'}], story:'The Dawn Lift preserves one final hidden witness before escape.'}
];
// The floor is not a guaranteed route. These authored chasms force the player
// to use the jump/dash verbs in otherwise open rooms instead of holding D.
const ROOM_GAPS = [
  [{left:4.1,right:5.9,kind:'flooded chasm'}],
  [{left:2.2,right:3.8,kind:'sluice gap'}],
  [{left:5.4,right:7.1,kind:'collapsed vault'}],
  [{left:-.9,right:.8,kind:'pump shaft'}],
  [{left:3.5,right:4.9,kind:'moss drop'}],
  [],
  [{left:1.0,right:2.6,kind:'choir break'}],
  [{left:-1.0,right:.8,kind:'nave void'}],
  [{left:-4.3,right:-2.6,kind:'bell shaft'}],
  [{left:2.4,right:4.0,kind:'balcony break'}],
  [{left:-5.6,right:-4.0,kind:'reliquary drop'}],
  [],
  [{left:3.0,right:4.6,kind:'reservoir gap'}],
  [{left:-1.2,right:.4,kind:'turbine shaft'}],
  [{left:2.4,right:4.0,kind:'pressure trench'}],
  [{left:-4.8,right:-3.2,kind:'flooded steps'}],
  [{left:2.6,right:4.0,kind:'clapper trench'}],
  [],
  [{left:-1.0,right:.6,kind:'sunken drop'}],
  [{left:3.0,right:4.5,kind:'tribunal break'}],
  [],
  [],
  [{left:-2.5,right:-1.0,kind:'memory fissure'}],
  [{left:3.2,right:4.8,kind:'last lift gap'}]
];
const roomSealBroken = Array.from({length: CAMPAIGN_ROOMS.length}, () => false);
let depthComplete = false;
const labProgress = {visited: Array.from({length: CAMPAIGN_ROOMS.length}, (_, index) => index === 0), shards: 0, collectedShards: Array.from({length: CAMPAIGN_ROOMS.length}, () => false), brokenWalls: Array.from({length: CAMPAIGN_ROOMS.length}, () => false), optionalRewards: Array.from({length: CAMPAIGN_ROOMS.length}, () => false), echoStep: false, bellFound: false, bellRung: false, liftOpen: false, memory: false, bossDefeated: false};
let simCore;
const keys = new Set();
const heroState = {x: -1.2, y: 0, vx: 0, vy: 0, grounded: true, onBalcony: false, platformY: 0, jumpsUsed: 0, face: 1, dash: 0, dashInvuln: 0, dashCooldown: 0, attack: 0, attackCooldown: 0, hitCooldown: 0, maxHp: 3, hp: 3, jumpPhase: 'idle'};
function earnedMaxHp() {
  return 3 + labProgress.collectedShards.filter(Boolean).length + labProgress.optionalRewards.filter(Boolean).length;
}
const clock = new THREE.Clock();
const FIXED_DT = 1 / 120;
let simAccumulator = 0;
let simulationTime = 0;

const palette = {
  void: 0x050914,
  stone: 0x12243a,
  stoneLight: 0x285062,
  cyan: 0x56f5db,
  gold: 0xffd36e,
  pink: 0xff5caa,
  robe: 0x351b3d,
  steel: 0x496b77
};

function currentRoom() { return CAMPAIGN_ROOMS[roomIndex] || CAMPAIGN_ROOMS[0]; }
function gapAt(x) { return roomGaps.find(gap => x >= gap.left && x <= gap.right); }

function createCampaignId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return `vanta-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

function parseCampaignSave(raw, legacy = false) {
  try {
    const record = JSON.parse(raw || 'null');
    if (!record || typeof record !== 'object' || !record.progress || !Array.isArray(record.roomSealBroken)) return null;
    if (legacy) return {...record, version: SAVE_VERSION, campaignId: `legacy-${record.timestamp || Date.now()}`, revision: 0};
    if (record.version !== SAVE_VERSION || typeof record.campaignId !== 'string' || !record.campaignId) return null;
    return record;
  } catch {
    return null;
  }
}

function hasCampaignSaveRecord() {
  return [SAVE_KEY, BACKUP_SAVE_KEY, LEGACY_SAVE_KEY].some(key => localStorage.getItem(key) !== null);
}

function readCampaignSave() {
  const primaryRaw = localStorage.getItem(SAVE_KEY);
  const primary = parseCampaignSave(primaryRaw);
  if (primary) return primary;
  const backupRaw = localStorage.getItem(BACKUP_SAVE_KEY);
  const backup = parseCampaignSave(backupRaw);
  if (backup) {
    try { localStorage.setItem(SAVE_KEY, backupRaw); } catch {}
    return backup;
  }
  return parseCampaignSave(localStorage.getItem(LEGACY_SAVE_KEY), true);
}

function saveCampaign() {
  try {
    const primaryRaw = localStorage.getItem(SAVE_KEY);
    const previous = parseCampaignSave(primaryRaw) || parseCampaignSave(localStorage.getItem(BACKUP_SAVE_KEY));
    if (!campaignId) campaignId = previous?.campaignId || createCampaignId();
    if (previous?.campaignId && previous.campaignId !== campaignId) return false;
    const previousProgress = previous?.progress || {};
    const mergeFlags = (current, saved) => Boolean(current || saved);
    const mergeArray = (current, saved) => current.map((value, index) => Boolean(value || saved?.[index]));
    const mergedCollectedShards = mergeArray(labProgress.collectedShards, previousProgress.collectedShards);
    const mergedOptionalRewards = mergeArray(labProgress.optionalRewards, previousProgress.optionalRewards);
    const mergedShards = mergedCollectedShards.filter(Boolean).length;
    const nextRevision = Math.max(saveRevision, Number(previous?.revision) || 0) + 1;
    const record = {
      version: SAVE_VERSION,
      campaignId,
      revision: nextRevision,
      roomIndex,
      hero: {
        x: heroState.x,
        y: heroState.y,
        hp: heroState.hp,
        maxHp: Math.max(heroState.maxHp, 3 + mergedShards + mergedOptionalRewards.filter(Boolean).length, Number(previous?.hero?.maxHp) || 3)
      },
      roomSealBroken: roomSealBroken.map((broken, index) => Boolean(broken || previous?.roomSealBroken?.[index])),
      progress: {
        ...labProgress,
        visited: mergeArray(labProgress.visited, previousProgress.visited),
        collectedShards: mergedCollectedShards,
        brokenWalls: mergeArray(labProgress.brokenWalls, previousProgress.brokenWalls),
        optionalRewards: mergedOptionalRewards,
        shards: mergedShards,
        echoStep: mergeFlags(labProgress.echoStep, previousProgress.echoStep),
        bellFound: mergeFlags(labProgress.bellFound, previousProgress.bellFound),
        bellRung: mergeFlags(labProgress.bellRung, previousProgress.bellRung),
        liftOpen: mergeFlags(labProgress.liftOpen, previousProgress.liftOpen),
        memory: mergeFlags(labProgress.memory, previousProgress.memory),
        bossDefeated: mergeFlags(labProgress.bossDefeated, previousProgress.bossDefeated)
      },
      depthComplete: mergeFlags(depthComplete, previous?.depthComplete),
      timestamp: Date.now()
    };
    if (primaryRaw && parseCampaignSave(primaryRaw)) localStorage.setItem(BACKUP_SAVE_KEY, primaryRaw);
    localStorage.setItem(SAVE_KEY, JSON.stringify(record));
    saveRevision = nextRevision;
    return true;
  } catch (error) { console.warn('Vanta save unavailable', error); return false; }
}

// A player can have the title page open in another browser tab while the
// campaign is running. Older tabs may emit a stale snapshot after a room
// transition, so repair only regressions observed through the storage event.
window.addEventListener('storage', event => {
  if (event.key !== SAVE_KEY || !event.newValue || !initialized) return;
  try {
    const incoming = parseCampaignSave(event.newValue);
    if (!incoming || incoming.campaignId !== campaignId || Number(incoming.revision) <= saveRevision) return;
    const incomingProgress = incoming.progress || {};
    const currentIsAhead =
      (depthComplete && !incoming.depthComplete) ||
      (labProgress.bossDefeated && !incomingProgress.bossDefeated) ||
      (labProgress.shards > (Number(incomingProgress.shards) || 0)) ||
      (labProgress.bellRung && !incomingProgress.bellRung) ||
      (labProgress.echoStep && !incomingProgress.echoStep);
    if (currentIsAhead) saveCampaign();
  } catch {}
});

function loadCampaign() {
  try {
    const saved = readCampaignSave();
    if (!saved || !Array.isArray(saved.roomSealBroken) || !saved.progress) return false;
    campaignId = saved.campaignId || createCampaignId();
    saveRevision = Number(saved.revision) || 0;
    roomIndex = THREE.MathUtils.clamp(Number(saved.roomIndex) || 0, 0, CAMPAIGN_ROOMS.length - 1);
    roomSealBroken.fill(false);
    saved.roomSealBroken.slice(0, roomSealBroken.length).forEach((broken, index) => { roomSealBroken[index] = Boolean(broken); });
    labProgress.visited.fill(false);
    saved.progress.visited?.slice(0, labProgress.visited.length).forEach((visited, index) => { labProgress.visited[index] = Boolean(visited); });
    labProgress.collectedShards.fill(false);
    saved.progress.collectedShards?.slice(0, labProgress.collectedShards.length).forEach((collected, index) => { labProgress.collectedShards[index] = Boolean(collected); });
    labProgress.brokenWalls.fill(false);
    saved.progress.brokenWalls?.slice(0, labProgress.brokenWalls.length).forEach((broken, index) => { labProgress.brokenWalls[index] = Boolean(broken); });
    labProgress.optionalRewards.fill(false);
    saved.progress.optionalRewards?.slice(0, labProgress.optionalRewards.length).forEach((collected, index) => { labProgress.optionalRewards[index] = Boolean(collected); });
    Object.assign(labProgress, {
      shards: labProgress.collectedShards.filter(Boolean).length,
      echoStep: Boolean(saved.progress.echoStep), bellFound: Boolean(saved.progress.bellFound),
      bellRung: Boolean(saved.progress.bellRung), liftOpen: Boolean(saved.progress.liftOpen),
      memory: Boolean(saved.progress.memory), bossDefeated: Boolean(saved.progress.bossDefeated)
    });
    heroState.maxHp = Math.max(earnedMaxHp(), Number(saved.hero?.maxHp) || 3);
    depthComplete = Boolean(saved.depthComplete);
    const savedX = Number(saved.hero?.x);
    const savedY = Number(saved.hero?.y);
    heroState.x = Number.isFinite(savedX) ? savedX : -1.2;
    heroState.y = Number.isFinite(savedY) ? savedY : 0;
    heroState.hp = THREE.MathUtils.clamp(Number(saved.hero?.hp) || heroState.maxHp, 1, heroState.maxHp);
    heroState.grounded = heroState.y <= 0;
    heroState.onBalcony = false;
    heroState.platformY = 0;
    heroState.vx = 0;
    heroState.vy = heroState.grounded ? 0 : 0;
    roomEntrySide = heroState.x > 0 ? 'right' : 'left';
    lastSafeFooting = {x: heroState.x, y: heroState.y};
    return true;
  } catch (error) { console.warn('Vanta save is invalid', error); return false; }
}

function clearCampaignSave() {
  try {
    localStorage.removeItem(SAVE_KEY);
    localStorage.removeItem(BACKUP_SAVE_KEY);
    localStorage.removeItem(LEGACY_SAVE_KEY);
  } catch {}
}

function regionTint(room) {
  if (room.theme === 'floodline') return {light: palette.cyan, background: palette.void, intensity: 11};
  if (room.theme === 'choir') return {light: palette.pink, background: 0x0c1020, intensity: 14};
  return room.theme === 'reservoir'
    ? {light: 0x78e7a9, background: 0x06130f, intensity: 15}
    : {light: palette.gold, background: 0x100c16, intensity: 18};
}

function material(color, emissive = 0x000000, intensity = 0) {
  return new THREE.MeshStandardMaterial({color, emissive, emissiveIntensity: intensity, roughness: .72, metalness: .28});
}

function disposeObject3D(object) {
  if (!object) return;
  object.traverse(child => {
    child.geometry?.dispose?.();
    const materials = child.material ? (Array.isArray(child.material) ? child.material : [child.material]) : [];
    materials.forEach(entry => {
      Object.values(entry).forEach(value => value?.isTexture && value.dispose?.());
      entry.dispose?.();
    });
  });
  object.parent?.remove(object);
}

function box(parent, size, position, mat, bevel = 0) {
  const geometry = bevel ? new THREE.BoxGeometry(...size).toNonIndexed() : new THREE.BoxGeometry(...size);
  const mesh = new THREE.Mesh(geometry, mat);
  mesh.position.set(...position);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function makeHero() {
  const group = new THREE.Group();
  const armor = material(palette.steel, palette.cyan, .12);
  const dark = material(0x0a101f);
  const cloth = material(palette.robe, palette.pink, .08);
  const glow = material(palette.gold, palette.gold, 1.6);

  const torso = box(group, [1.25, 1.55, .62], [0, 1.65, 0], armor);
  torso.rotation.z = -.03;
  const mantle = new THREE.Mesh(new THREE.ConeGeometry(1.2, 1.35, 5, 1, true), cloth);
  mantle.scale.set(1, 1, .62);
  mantle.rotation.z = Math.PI;
  mantle.position.set(0, .95, .02);
  mantle.castShadow = true;
  group.add(mantle);
  const helm = new THREE.Mesh(new THREE.ConeGeometry(.56, 1.55, 4), armor);
  helm.scale.set(.9, 1.18, .72);
  helm.position.set(0, 2.92, 0);
  helm.rotation.y = Math.PI / 4;
  helm.castShadow = true;
  group.add(helm);
  const visor = box(group, [.68, .18, .66], [0, 2.78, -.39], dark);
  visor.rotation.x = -.12;
  const shard = new THREE.Mesh(new THREE.OctahedronGeometry(.18, 0), glow);
  shard.position.set(0, 2.82, -.51);
  shard.scale.y = 1.7;
  group.add(shard);
  const leftLeg = box(group, [.31, 1.12, .36], [-.34, .15, 0], dark);
  const rightLeg = box(group, [.31, 1.12, .36], [.34, .15, 0], dark);
  const leftArm = box(group, [.28, 1.2, .32], [-.82, 1.58, 0], armor);
  const rightArm = box(group, [.28, 1.2, .32], [.82, 1.58, 0], armor);
  leftArm.rotation.z = -.18;
  rightArm.rotation.z = .18;
  const cape = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 2.35, 8, 8), cloth);
  cape.position.set(0, 1.3, .42);
  cape.rotation.x = -.14;
  cape.scale.z = .1;
  group.add(cape);

  blade = new THREE.Group();
  const grip = box(blade, [.13, .55, .13], [0, -.55, -.08], dark);
  grip.rotation.z = -.2;
  const sword = new THREE.Mesh(new THREE.BoxGeometry(.13, 1.9, .06), material(0xd9f5ea, palette.cyan, .2));
  sword.position.set(0, .47, -.08);
  sword.rotation.z = -.2;
  blade.add(sword);
  blade.position.set(.86, 1.55, -.25);
  blade.rotation.z = -.55;
  group.add(blade);
  group.userData.parts = {torso, mantle, helm, leftLeg, rightLeg, leftArm, rightArm, cape, shard};
  group.position.set(-1.2, 0, .2);
  return group;
}

async function loadPilgrimAsset(fallback) {
  const loader = new GLTFLoader();
  const gltf = await new Promise((resolve, reject) => loader.load('assets/models/pilgrim.glb', resolve, undefined, reject));
  const model = gltf.scene;
  model.name = 'Pilgrim_GLTF_Rig';
  const importedBounds = new THREE.Box3().setFromObject(model);
  model.scale.setScalar(.84);
  // Blender's bone-parent export carries the authored XY silhouette through
  // the glTF bone basis. Convert that basis once at the visual root so the
  // runtime contract is Y-up, +X gameplay-facing and +Z camera-facing.
  model.rotation.x = Math.PI / 2;
  model.rotation.y = .16;
  const floorTop = -.225;
  model.position.set(0, floorTop + importedBounds.max.z * .84, 0);
  model.traverse(node => {
    if (node.isMesh) {
      node.castShadow = true;
      node.receiveShadow = true;
      if (node.name.includes('Visor') || node.name.includes('Sunburst')) {
        node.material.side = THREE.DoubleSide;
        node.material.needsUpdate = true;
      }
    }
  });
  const find = (...names) => names.map(name => model.getObjectByName(name)).find(Boolean) || model;
  const parts = {
    leftLeg: find('thigh.L', 'Greave_L_Mesh'), rightLeg: find('thigh.R', 'Greave_R_Mesh'),
    leftArm: find('upper_arm.L', 'UpperArm_L_Mesh'), rightArm: find('upper_arm.R', 'UpperArm_R_Mesh'),
    cape: find('mantle.L', 'Mantle_Cloth_Mesh'), mantle: find('mantle.L'), mantleR: find('mantle.R'), shard: find('Sunburst_Brass_Mesh'),
    torso: find('chest', 'Chest_Plate_Mesh'), helm: find('head', 'Helm_Crest_Mesh'), footL: find('foot.L'), footR: find('foot.R')
  };
  const visualRoot = new THREE.Group();
  visualRoot.name = 'Pilgrim_VisualOrientationRoot';
  visualRoot.position.set(-1.2, 0, .2);
  visualRoot.userData.parts = parts;
  visualRoot.userData.asset = model;
  visualRoot.userData.sockets = {
    grip: find('socket_grip'),
    bladeBase: find('socket_blade_base'),
    bladeTip: find('socket_blade_tip'),
    leftFoot: find('socket_left_foot'),
    rightFoot: find('socket_right_foot')
  };
  visualRoot.add(model);
  const exportedBlade = find('Pale_Blade');
  if (exportedBlade && exportedBlade !== model) exportedBlade.visible = false;
  blade = new THREE.Group();
  const grip = box(blade, [.11, .48, .11], [0, -.2, -.08], material(0x0a101f));
  grip.rotation.z = -.2;
  const sword = new THREE.Mesh(new THREE.BoxGeometry(.12, 1.85, .055), material(0xd9f5ea, palette.cyan, .2));
  sword.position.set(0, .8, -.08);
  sword.rotation.z = -.2;
  sword.castShadow = true;
  blade.add(sword);
  // The one visible weapon is a child of the exported right-hand grip socket;
  // it inherits every hand pose instead of being independently positioned.
  const gripSocket = visualRoot.userData.sockets.grip;
  (gripSocket || visualRoot).add(blade);
  blade.position.set(0, 0, 0);
  blade.rotation.z = -.2;
  visualRoot.userData.parts.blade = blade;
  model.userData.parts = parts;
  pilgrimMixer = new THREE.AnimationMixer(model);
  pilgrimActions = {};
  for (const clip of gltf.animations) {
    const action = pilgrimMixer.clipAction(clip);
    if (clip.name !== 'Pilgrim_Idle' && clip.name !== 'Pilgrim_Run') { action.loop = THREE.LoopOnce; action.clampWhenFinished = true; }
    if (clip.name === 'Pilgrim_Slash') action.setDuration(.42);
    pilgrimActions[clip.name] = action;
  }
  pilgrimActionName = '';
  if (fallback) fallback.visible = false;
  return visualRoot;
}

function updatePilgrimClips(dt, axis) {
  turnTimer = Math.max(0, turnTimer - dt);
  hurtTimer = Math.max(0, hurtTimer - dt);
  recoveryTimer = Math.max(0, recoveryTimer - dt);
  if (!pilgrimMixer) return;
  const airPhase = heroState.grounded ? '' : heroState.vy > 2.2 ? 'Ascent' : heroState.vy < -2.2 ? 'Fall' : 'Apex';
  const desired = hurtTimer > 0 ? 'Pilgrim_Hurt' : recoveryTimer > 0 ? 'Pilgrim_Recovery' : heroState.attack > 0 ? 'Pilgrim_Slash' : heroState.dash > 0 ? 'Pilgrim_Dash' : !heroState.grounded ? `Pilgrim_${heroState.jumpPhase || airPhase}` : landingPulse > 0 ? 'Pilgrim_Landing' : turnTimer > 0 ? 'Pilgrim_Turn' : axis ? 'Pilgrim_Run' : 'Pilgrim_Idle';
  const next = pilgrimActions[desired] ? desired : (desired.includes('Pilgrim_') && desired !== 'Pilgrim_Idle' ? 'Pilgrim_Jump' : desired);
  if (next !== pilgrimActionName && pilgrimActions[next]) {
    const previous = pilgrimActions[pilgrimActionName];
    const current = pilgrimActions[next];
    if (previous) previous.fadeOut(.08);
    current.reset().fadeIn(.08).play();
    pilgrimActionName = next;
  }
  const mantleL = hero?.userData.parts?.mantle;
  const mantleR = hero?.userData.parts?.mantleR;
  const clothSwing = Math.sin(clock.elapsedTime * 7) * (heroState.dash > 0 ? .16 : axis ? .07 : .025);
  if (mantleL) mantleL.rotation.z = clothSwing;
  if (mantleR) mantleR.rotation.z = -clothSwing;
  if (blade) {
    const slashProgress = heroState.attack > 0 ? THREE.MathUtils.clamp(attackElapsed / .42, 0, 1) : 0;
    const rightFacing = heroState.face > 0;
    const rightAngle = heroState.attack > 0 ? THREE.MathUtils.lerp(-1.05, .92, slashProgress) : .05;
    orientBladeWorld(rightFacing ? rightAngle : Math.PI - rightAngle);
    blade.position.set(0, 0, 0);
  }
  // Keep the asset on an immutable neutral transform. Foot planting is
  // authored by the run clip; no cumulative model translation is permitted.
  if (hero.userData.asset) hero.userData.asset.position.x = 0;
  pilgrimMixer.update(dt);
}

function makeTrainingEnemy(type = 'walker', startX = 2.4) {
  const group = new THREE.Group();
  const accent = type === 'sentinel' ? palette.gold : palette.pink;
  const shell = material(type === 'sentinel' ? 0x302d52 : 0x351f45, accent, .12);
  const dark = material(0x0b101c);
  const violet = material(0x8b45d6, 0x8b45d6, 1.2);
  const eye = material(accent, accent, 1.4);
  const visual = new THREE.Group();
  const parts = {};
  if (type === 'walker') {
    parts.body = box(visual, [1.02, 1.45, .72], [0, 1.05, 0], shell);
    parts.body.rotation.z = -.12;
    parts.mask = new THREE.Mesh(new THREE.ConeGeometry(.48, .72, 5), material(0xc7c4d0, 0x291f3d, .12));
    parts.mask.position.set(.08, 2.16, -.04); parts.mask.rotation.z = -.08; visual.add(parts.mask);
    parts.cowl = new THREE.Mesh(new THREE.ConeGeometry(.7, 1.1, 6, 1, true), material(0x5a1d3f, palette.pink, .08));
    parts.cowl.position.set(.08, 1.85, .18); parts.cowl.rotation.z = Math.PI; visual.add(parts.cowl);
    parts.cage = new THREE.Mesh(new THREE.TorusGeometry(.35, .07, 6, 12), material(0x8d663a, palette.gold, .15));
    parts.cage.position.set(-.54, 1.75, -.16); visual.add(parts.cage);
    parts.ember = new THREE.Mesh(new THREE.OctahedronGeometry(.2), violet); parts.ember.position.set(-.54, 1.75, -.22); visual.add(parts.ember);
    parts.crook = new THREE.Group();
    box(parts.crook, [.12, 1.55, .12], [0, -.62, 0], material(0x9a7046, palette.gold, .12));
    const hook = new THREE.Mesh(new THREE.TorusGeometry(.22, .06, 6, 12, Math.PI * 1.25), material(0xc28d55, palette.gold, .15));
    hook.position.y = -1.38; hook.rotation.z = Math.PI; parts.crook.add(hook); parts.crook.position.set(.62, 1.1, -.18); parts.crook.rotation.z = -.2; visual.add(parts.crook);
    parts.legL = box(visual, [.28, .8, .35], [-.28, .1, 0], dark); parts.legR = box(visual, [.28, .8, .35], [.28, .1, 0], dark);
  } else {
    parts.shroud = new THREE.Mesh(new THREE.ConeGeometry(.62, 1.5, 7, 1, true), material(0xc4d5d0, 0x1b5662, .08));
    parts.shroud.position.y = 1.15; parts.shroud.rotation.z = Math.PI; visual.add(parts.shroud);
    parts.slit = box(visual, [.16, .72, .08], [0, 1.95, -.4], violet); parts.slit.rotation.z = .04;
    parts.petalL = box(visual, [.18, .9, .1], [-.42, 2.05, -.18], shell); parts.petalL.rotation.z = -.42;
    parts.petalR = box(visual, [.18, .9, .1], [.42, 2.05, -.18], shell); parts.petalR.rotation.z = .42;
    parts.petalTop = new THREE.Mesh(new THREE.ConeGeometry(.25, .65, 4), shell); parts.petalTop.position.y = 2.65; visual.add(parts.petalTop);
    parts.chainL = new THREE.Mesh(new THREE.CylinderGeometry(.025, .025, 1.3, 6), material(0xa27a40, palette.gold, .1)); parts.chainL.position.set(-.35, .1, .1); visual.add(parts.chainL);
    parts.chainR = parts.chainL.clone(); parts.chainR.position.x = .35; visual.add(parts.chainR);
  }
  group.add(visual);
  const bar = new THREE.Group();
  box(bar, [1.5, .08, .04], [0, 0, 0], material(0x130d1b));
  const fill = box(bar, [1.45, .045, .045], [0, 0, -.03], material(palette.pink, palette.pink, .5));
  bar.position.set(0, type === 'sentinel' ? 3.35 : 3.25, 0);
  group.add(bar);
  const maxHp = type === 'sentinel' ? 4 : 3;
  bar.visible = false;
  group.userData = {type, hp: maxHp, maxHp, bar, fill, hit: 0, cooldown: 0, patrol: startX, spawnId: `${type}-room-${roomIndex}`, state: 'rest', stateTime: 0, attackDirection: 1, visual, parts, testStationary: false};
  fill.scale.x = maxHp / 3;
  group.position.set(startX, 0, .2);
  return group;
}

function makeWarden() {
  const group = new THREE.Group();
  const shell = material(0x493958, palette.gold, .2);
  const metal = material(0x765b48, palette.gold, .3);
  const glow = material(palette.cyan, palette.cyan, 1.5);
  const body = box(group, [1.55, 2.35, .9], [0, 1.35, 0], shell);
  body.rotation.z = -.04;
  const mantle = new THREE.Mesh(new THREE.ConeGeometry(1.35, 1.8, 6, 1, true), material(0x24182e, palette.pink, .08));
  mantle.position.set(0, .72, .12); mantle.rotation.z = Math.PI; mantle.scale.z = .7; group.add(mantle);
  const helm = new THREE.Mesh(new THREE.ConeGeometry(.72, 1.2, 6), metal);
  helm.position.set(0, 3.05, 0); group.add(helm);
  const visor = box(group, [.82, .16, .1], [0, 2.94, -.66], glow);
  const armL = box(group, [.35, 1.6, .38], [-1.03, 1.55, 0], metal); armL.rotation.z = -.22;
  const armR = box(group, [.35, 1.6, .38], [1.03, 1.55, 0], metal); armR.rotation.z = .22;
  const halo = new THREE.Mesh(new THREE.TorusGeometry(1.25, .08, 8, 32), material(palette.gold, palette.gold, .8));
  halo.position.set(0, 2.2, -.4); halo.rotation.x = Math.PI / 2; group.add(halo);
  const bar = new THREE.Group();
  box(bar, [2.2, .1, .04], [0, 0, 0], material(0x130d1b));
  const fill = box(bar, [2.12, .055, .045], [0, 0, -.03], material(palette.gold, palette.gold, .8));
  bar.position.set(0, 3.75, 0); group.add(bar); bar.visible = true;
  group.position.set(3.2, 0, .15);
  group.userData = {type: 'warden', hp: 12, maxHp: 12, bar, fill, hit: 0, cooldown: .8, pattern: 0, counterWindow: 0, counterPromptDelay: 0, counterPrompted: false, patrol: 3.2, spawnId: 'warden-arena', state: 'rest', stateTime: 0, attackDirection: 1, visual: group, parts: {body, mantle, helm, visor, halo}, testStationary: false, boss: true};
  return group;
}

function makeRoomSeal() {
  const group = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.TorusGeometry(.72, .1, 8, 32), material(palette.gold, palette.gold, .6));
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(.48, 0), material(palette.cyan, palette.cyan, 1.2));
  group.add(ring, core);
  group.position.set(5.2, 2.2, .1);
  group.userData = {kind: 'seal', hp: 2, maxHp: 2, hit: 0, ring, core};
  return group;
}

function makePassageGate(open = false) {
  const gate = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.05, .1, 8, 32), material(palette.gold, palette.gold, .8));
  const core = new THREE.Mesh(new THREE.CircleGeometry(.82, 24), new THREE.MeshBasicMaterial({color: palette.pink, transparent: true, opacity: .18, side: THREE.DoubleSide}));
  const beam = box(gate, [.08, 3.2, .08], [0, 0, .1], material(palette.cyan, palette.cyan, 1.4));
  ring.rotation.y = Math.PI / 2;
  core.rotation.y = Math.PI / 2;
  gate.add(ring, core, beam);
  gate.position.set(8.25, 2.1, .1);
  gate.visible = open;
  gate.userData.ring = ring;
  return gate;
}

function makeLiftShaft(open = false) {
  const lift = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.TorusGeometry(.82, .08, 8, 28), material(palette.gold, palette.gold, .8));
  const beam = box(lift, [.08, 3.4, .08], [0, 0, .1], material(palette.cyan, palette.cyan, 1.3));
  ring.rotation.y = Math.PI / 2;
  lift.add(ring, beam);
  lift.position.set(7.25, 2.3, .05);
  lift.visible = open;
  lift.userData.ring = ring;
  return lift;
}

function makeEchoClapper() {
  const relic = new THREE.Group();
  const fork = box(relic, [.12, .8, .12], [0, 0, 0], material(0xb98445, palette.gold, .5));
  const tineL = box(relic, [.08, .34, .08], [-.18, -.35, 0], material(0xffd36e, palette.gold, .8)); tineL.rotation.z = -.3;
  const tineR = box(relic, [.08, .34, .08], [.18, -.35, 0], material(0xffd36e, palette.gold, .8)); tineR.rotation.z = .3;
  relic.add(fork, tineL, tineR);
  relic.position.set(3.55, .62, .1);
  relic.userData.spin = 0;
  return relic;
}

function makeMemoryShard() {
  const relic = new THREE.Group();
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(.28, 1), material(palette.gold, palette.gold, 1.6));
  const halo = new THREE.Mesh(new THREE.TorusGeometry(.48, .025, 6, 24), material(palette.cyan, palette.cyan, 1.2));
  halo.rotation.x = Math.PI / 2; relic.add(core, halo);
  relic.userData.core = core;
  return relic;
}

function ringBellVisual() {
  if (!bellAssembly) return;
  bellWarmPulse = 1.8;
  bellAssembly.rotation.z = .08;
  const origin = new THREE.Vector3();
  bellAssembly.getWorldPosition(origin);
  for (let i = 0; i < 3; i++) {
    const wave = new THREE.Mesh(new THREE.TorusGeometry(.45 + i * .18, .035, 6, 32), new THREE.MeshBasicMaterial({color: palette.gold, transparent: true, opacity: .9, blending: THREE.AdditiveBlending}));
    wave.position.copy(origin); wave.position.z += .45; wave.rotation.x = Math.PI / 2;
    scene.add(wave); bellWaves.push({mesh: wave, life: 1 + i * .12, delay: i * .12});
  }
}

function updateBellVisual(dt) {
  if (bellWarmPulse > 0) {
    bellWarmPulse = Math.max(0, bellWarmPulse - dt);
    if (bellAssembly) bellAssembly.rotation.z = THREE.MathUtils.damp(bellAssembly.rotation.z, 0, 7, dt);
    roomLight.intensity = 12 + bellWarmPulse * 8;
  }
  for (let i = bellWaves.length - 1; i >= 0; i--) {
    const wave = bellWaves[i];
    wave.delay -= dt;
    if (wave.delay > 0) continue;
    wave.life -= dt;
    const progress = 1 - Math.max(0, wave.life);
    wave.mesh.scale.setScalar(1 + progress * 2.8);
    wave.mesh.material.opacity = Math.max(0, wave.life);
    if (wave.life <= 0) { disposeObject3D(wave.mesh); bellWaves.splice(i, 1); }
  }
}

function updateDepthMap() {
  const map = document.querySelector('#depth-map');
  if (!map) return;
  const room = currentRoom();
  map.querySelector('[data-map-room]')?.replaceChildren(document.createTextNode(`${room.region} / ${room.name}`));
  map.querySelector('[data-map-progress]')?.replaceChildren(document.createTextNode(`${labProgress.shards}/3 MEMORY / ${labProgress.echoStep ? 'ECHO STEP' : 'UNKNOWN RELIC'} / ${labProgress.bellRung ? 'BELL RUNG' : 'BELL SILENT'}`));
  const gatewayRooms = [5, 11, 17, 20];
  map.querySelector('[data-map-seals]')?.replaceChildren(document.createTextNode(gatewayRooms.map(index => `${index + 1}:${roomSealBroken[index] ? 'OPEN' : 'SEALED'}`).join('  ')));
  const regionStarts = [0, 6, 12, 18];
  map.querySelectorAll('[data-map-node]').forEach(node => {
    const index = Number(node.dataset.mapNode);
    const labRoom = regionStarts[index] ?? 0;
    const region = CAMPAIGN_ROOMS[labRoom]?.region;
    const visited = labProgress.visited.slice(labRoom, labRoom + 6).some(Boolean);
    node.classList.toggle('current', region === room.region);
    node.classList.toggle('visited', visited);
    node.classList.toggle('unknown', !visited);
  });
}

function clearRoomEnemies() {
  enemies.splice(0).forEach(disposeObject3D);
  projectiles.splice(0).forEach(shot => disposeObject3D(shot.mesh));
}

function spawnRoomEnemies(index) {
  clearRoomEnemies();
  const room = CAMPAIGN_ROOMS[index];
  if (!room || room.reward === 'movement' || room.layout === 'dawn') return;
  if (room.boss) {
    if (labProgress.bossDefeated) return;
    enemy = makeWarden();
    enemies.push(enemy); scene.add(enemy);
    return;
  }
  if (['floodline', 'choir'].includes(room.theme) && index % 2 === 0) {
    enemy = makeTrainingEnemy('walker', 2.6);
    enemies.push(enemy); scene.add(enemy);
  }
  if (['reservoir', 'sunken'].includes(room.theme) && index % 2 === 1) {
    const sentinel = makeTrainingEnemy('sentinel', 4.4);
    enemies.push(sentinel); scene.add(sentinel);
  }
  if (room.layout === 'arena') {
    enemy = makeWarden();
    enemies.push(enemy); scene.add(enemy);
  }
}

function addCampaignRoomSet(parent, room) {
  const accent = room.theme === 'floodline' ? palette.cyan : room.theme === 'choir' ? palette.pink : room.theme === 'reservoir' ? 0x78e7a9 : palette.gold;
  const darkStone = material(room.theme === 'sunken' ? 0x39243f : 0x13283b, accent, .08);
  if (room.theme === 'floodline') {
    const water = new THREE.Mesh(new THREE.PlaneGeometry(18, .8), new THREE.MeshBasicMaterial({color: 0x155e6e, transparent: true, opacity: .3, side: THREE.DoubleSide}));
    water.position.set(0, .08, .55); water.rotation.x = -Math.PI / 2; parent.add(water);
    for (let x = -7; x <= 7; x += 2.8) {
      const arch = new THREE.Mesh(new THREE.TorusGeometry(1.25 + (room.id % 3) * .12, .08, 6, 20, Math.PI), material(0x1e5361, accent, .18));
      arch.position.set(x, 2.35 + (room.id % 2) * .3, -1.1); arch.rotation.z = Math.PI; parent.add(arch);
      const drip = box(parent, [.06, .75 + (room.id % 4) * .12, .06], [x + .35, 4.9, -.9], material(accent, accent, .45));
      drip.rotation.z = Math.sin(x + room.id) * .2;
    }
    const layouts = {wake: [-5.8, 0, 5.8], sluice: [-6.2, -1.4, 4.4], vault: [-4.8, 2.2, 6.4], pump: [-6.4, -2.8, 2.8], moss: [-5.5, 1.1, 5.4], gate: [-6.8, -1, 6.8]};
    for (const x of layouts[room.layout] || []) {
      const ruin = box(parent, [.7 + (room.id % 2) * .25, 1.3 + (room.id % 3) * .35, .6], [x, .65, -.55], darkStone);
      ruin.rotation.z = Math.sin(x * 2) * .09;
    }
  } else if (room.theme === 'choir') {
    if (room.id === 8 || room.id === 9) addChoirGallerySet(parent);
    else {
      for (let x = -7.5; x <= 7.5; x += 3.75) {
        const window = new THREE.Mesh(new THREE.PlaneGeometry(1.35, 3.6), new THREE.MeshBasicMaterial({color: x % 2 ? palette.cyan : palette.pink, transparent: true, opacity: .18, side: THREE.DoubleSide}));
        window.position.set(x, 4.5 + (room.id % 2) * .35, -1.1); parent.add(window);
        const rib = new THREE.Mesh(new THREE.TorusGeometry(1.1, .07, 6, 24, Math.PI), material(0x6e506a, accent, .2));
        rib.position.set(x, 3.05, -.9); rib.rotation.z = Math.PI; parent.add(rib);
      }
      box(parent, [5.2, .22, 1.1], [room.id % 2 ? 2.6 : -2.8, 1.52, -.4], darkStone);
    }
    if (room.id === 9) { box(parent, [3.3, .18, 1.1], [3.45, 1.78, -.35], darkStone); for (const x of [2.1, 3.45, 4.8]) box(parent, [.08, .65, .08], [x, 1.42, -.35], material(palette.gold, palette.gold, .35)); }
  } else if (room.theme === 'reservoir') {
    addReservoirSet(parent, room.id >= 17);
    for (let x = -7; x <= 7; x += 3.5) {
      const machine = new THREE.Mesh(new THREE.CylinderGeometry(.32 + (room.id % 2) * .12, .42, 1.5 + (room.id % 3) * .4, 10), material(0x244e48, accent, .25));
      machine.position.set(x, .8, -.75); machine.rotation.z = Math.PI / 2; parent.add(machine);
      const gauge = new THREE.Mesh(new THREE.TorusGeometry(.32, .06, 6, 20), material(palette.gold, palette.gold, .6));
      gauge.position.set(x, 1.55, -.5); gauge.rotation.x = Math.PI / 2; parent.add(gauge);
    }
  } else {
    if (room.id === 20) addSunkenSealSet(parent);
    for (let x = -7.5; x <= 7.5; x += 3.75) {
      const statue = new THREE.Mesh(new THREE.ConeGeometry(.58 + (room.id % 3) * .08, 2.8 + (room.id % 2) * .4, 6), darkStone);
      statue.position.set(x, 1.4, -.9); parent.add(statue);
      const halo = new THREE.Mesh(new THREE.TorusGeometry(.65, .06, 6, 20), material(palette.gold, palette.gold, .5));
      halo.position.set(x, 3.1, -.8); halo.rotation.x = Math.PI / 2; parent.add(halo);
    }
    if (room.id === 21) {
      for (const x of [-6.4, 6.4]) { const pillar = box(parent, [1.1, 5.5, 1], [x, 2.7, -.8], material(0x4f2c53, palette.pink, .14)); pillar.rotation.z = x < 0 ? -.08 : .08; }
      const arenaRing = new THREE.Mesh(new THREE.TorusGeometry(4.8, .05, 6, 48), material(palette.gold, palette.gold, .75)); arenaRing.position.y = .05; arenaRing.rotation.x = -Math.PI / 2; parent.add(arenaRing);
    }
  }
}

function moveToRoom(target, spawnX = -8.3, reason = 'DESCENT CONTINUES') {
  const destination = CAMPAIGN_ROOMS[target];
  if (!destination) return false;
  roomIndex = destination.id;
  heroState.x = spawnX;
  heroState.y = 0;
  heroState.vx = 0;
  heroState.vy = 0;
  heroState.grounded = true;
  heroState.onBalcony = false;
  heroState.platformY = 0;
  heroState.jumpsUsed = 0;
  roomEntrySide = spawnX > 0 ? 'right' : 'left';
  lastSafeFooting = {x: spawnX, y: 0};
  bladeSample = null;
  turnTimer = 0;
  buildRoom(roomIndex);
  status.textContent = `${roomLabel} // ${reason}`;
  saveCampaign();
  return true;
}

function resetCampaign() {
  clearCampaignSave();
  campaignId = createCampaignId();
  saveRevision = 0;
  roomEntrySide = 'left';
  lastSafeFooting = {x: -1.2, y: 0};
  roomSealBroken.fill(false);
  labProgress.visited.fill(false); labProgress.visited[0] = true;
  labProgress.collectedShards.fill(false);
  labProgress.brokenWalls.fill(false);
  labProgress.optionalRewards.fill(false);
  Object.assign(labProgress, {shards: 0, echoStep: false, bellFound: false, bellRung: false, liftOpen: false, memory: false, bossDefeated: false});
  depthComplete = false;
  victoryOverlayOpen = false;
  depthMapOpen = false;
  roomIndex = 0;
  Object.assign(heroState, {x: -1.2, y: 0, vx: 0, vy: 0, grounded: true, onBalcony: false, platformY: 0, jumpsUsed: 0, face: 1, dash: 0, dashInvuln: 0, dashCooldown: 0, attack: 0, attackCooldown: 0, hitCooldown: 0, maxHp: 3, hp: 3, jumpPhase: 'idle'});
  document.querySelector('#depth-map')?.classList.add('hidden');
  document.querySelector('#depth-victory')?.classList.add('hidden');
  if (scene) buildRoom(0);
  status.textContent = 'NEW DESCENT // THE FLOODLINE REMEMBERS';
  updateDepthMap();
}

function addChoirGallerySet(parent) {
  const bronze = material(0x5b3926, 0x241208, .16);
  const bronzeEdge = material(0xd09a52, palette.gold, .34);
  const timber = material(0x33231f, 0x160d12, .05);
  const limestone = material(0x263b45, 0x10252e, .08);
  const coldBeam = new THREE.MeshBasicMaterial({color: palette.cyan, transparent: true, opacity: .18, blending: THREE.AdditiveBlending});

  const bell = new THREE.Group();
  bell.position.set(3.25, 6.9, -1.05);
  bell.scale.setScalar(1.28);
  const shell = new THREE.Mesh(new THREE.CylinderGeometry(1.12, 1.58, 1.45, 16, 2, true), bronze);
  shell.scale.z = .78;
  bell.add(shell);
  const lip = new THREE.Mesh(new THREE.TorusGeometry(1.48, .13, 8, 28), bronzeEdge);
  lip.position.y = -.72; lip.scale.z = .78; lip.rotation.x = Math.PI / 2; bell.add(lip);
  const band = new THREE.Mesh(new THREE.TorusGeometry(1.19, .055, 6, 24), bronzeEdge);
  band.position.y = .38; band.scale.z = .78; band.rotation.x = Math.PI / 2; bell.add(band);
  const crown = box(bell, [.42, .28, .42], [0, .9, 0], bronzeEdge);
  crown.rotation.z = Math.PI / 4;
  const crack = box(bell, [.09, 1.18, .035], [.18, -.02, 1.22], coldBeam);
  crack.rotation.z = -.24;
  const crackBranch = box(bell, [.07, .5, .04], [-.05, -.05, 1.24], coldBeam);
  crackBranch.rotation.z = .58;
  const fork = new THREE.Group();
  box(fork, [.09, .8, .09], [0, -.95, 0], bronzeEdge);
  const forkL = box(fork, [.07, .42, .07], [-.16, -1.28, 0], bronzeEdge); forkL.rotation.z = -.35;
  const forkR = box(fork, [.07, .42, .07], [.16, -1.28, 0], bronzeEdge); forkR.rotation.z = .35;
  bell.add(fork); bell.userData.crack = crack; bell.userData.fork = fork; parent.add(bell);
  parent.userData.bell = bell;

  for (const [x, lean] of [[1.55, -.09], [4.95, .09]]) {
    const support = box(parent, [.3, 4.7, .34], [x, 3.2, -.72], timber);
    support.rotation.z = lean;
    const brace = box(parent, [.18, 3.6, .2], [x + (lean < 0 ? .28 : -.28), 3.2, -.58], bronzeEdge);
    brace.rotation.z = -lean * 1.2;
  }
  const balcony = box(parent, [3.2, .18, 1.1], [3.45, 1.78, -.35], limestone);
  balcony.receiveShadow = true;
  for (const x of [2.05, 3.45, 4.85]) box(parent, [.09, .55, .09], [x, 1.43, -.35], bronzeEdge);

  const conduit = new THREE.Group();
  const pipe = new THREE.Mesh(new THREE.CylinderGeometry(.09, .09, 3.9, 8), bronzeEdge);
  pipe.rotation.z = Math.PI / 2; pipe.position.set(6.2, 4.55, -.72); conduit.add(pipe);
  const pipeGlow = new THREE.Mesh(new THREE.CylinderGeometry(.025, .025, 3.55, 6), new THREE.MeshBasicMaterial({color: palette.gold, transparent: true, opacity: .7}));
  pipeGlow.rotation.z = Math.PI / 2; pipeGlow.position.set(6.2, 4.55, -.83); conduit.add(pipeGlow);
  parent.add(conduit);

  const rose = new THREE.Mesh(new THREE.RingGeometry(1.05, 1.28, 12), new THREE.MeshBasicMaterial({color: 0x37677b, transparent: true, opacity: .18, side: THREE.DoubleSide}));
  rose.position.set(-5.25, 5.05, -2.65); parent.add(rose);
  for (const x of [-7.8, -5.25, -2.7]) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(2.1, .065, 6, 24, Math.PI), limestone);
    rib.position.set(x, 3.1, -1.85); rib.rotation.z = Math.PI; parent.add(rib);
  }
  const loft = box(parent, [3.8, .22, .9], [-5.9, 2.15, -1.35], limestone);
  loft.rotation.z = -.03;
  const shadowMass = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 4.2), new THREE.MeshBasicMaterial({color: 0x02050b, transparent: true, opacity: .48, side: THREE.DoubleSide}));
  shadowMass.position.set(-7.5, 2.4, -2.1); parent.add(shadowMass);
  for (const x of [-9.2, 9.2]) {
    const edge = new THREE.Mesh(new THREE.TorusGeometry(2.7, .11, 6, 24, Math.PI), limestone);
    edge.position.set(x, 2.45, -.05); edge.rotation.z = x < 0 ? Math.PI / 2 : -Math.PI / 2; parent.add(edge);
  }
}

function addReservoirSet(parent, drained) {
  const copper = material(0x3d5b57, 0x102c2b, .22);
  const copperEdge = material(0x9e7a4b, palette.gold, .18);
  const wetStone = material(0x203941, 0x0a2528, .12);
  const ivory = material(0xd0d6b9, 0x4a4c33, .08);
  const water = new THREE.Mesh(new THREE.BoxGeometry(22, .06, 5.8), new THREE.MeshStandardMaterial({color: 0x103b46, emissive: 0x07232b, emissiveIntensity: .6, roughness: .2, metalness: .1, transparent: true, opacity: .72}));
  water.position.set(0, drained ? -.02 : .22, .4); parent.add(water);
  const waterline = box(parent, [22, .06, .12], [0, drained ? .08 : .37, -.1], ivory);
  const turbine = new THREE.Group(); turbine.position.set(-3.8, 3.05, -1.0);
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(1.55, .18, 8, 28), copperEdge); turbine.add(wheel);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(.3, .3, .35, 12), copper); hub.rotation.x = Math.PI / 2; turbine.add(hub);
  for (let i = 0; i < 6; i++) { const spoke = box(turbine, [.16, 2.5, .14], [0, 0, 0], copper); spoke.rotation.z = i * Math.PI / 3; turbine.add(spoke); }
  const floodShadow = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 3.8), new THREE.MeshBasicMaterial({color: 0x020b10, transparent: true, opacity: .52, side: THREE.DoubleSide}));
  floodShadow.position.set(-3.8, 2.7, -2.0); parent.add(floodShadow); parent.add(turbine);
  const aqueduct = new THREE.Group();
  box(aqueduct, [.34, 4.4, .34], [5.7, 3.0, -.5], copper);
  const bend = box(aqueduct, [2.4, .34, .34], [6.75, 5.05, -.5], copper); bend.rotation.z = -.08;
  const mouth = new THREE.Mesh(new THREE.TorusGeometry(.42, .1, 8, 20), copperEdge); mouth.position.set(7.9, 4.82, -.5); mouth.rotation.y = Math.PI / 2; aqueduct.add(mouth); parent.add(aqueduct);
  const safeEdge = box(parent, [4.6, .22, 1.15], [1.0, .12, -.3], wetStone);
  safeEdge.receiveShadow = true;
  const ripples = [];
  for (const x of [-5.8, -1.8, 2.7]) { const ripple = new THREE.Mesh(new THREE.TorusGeometry(.55, .025, 6, 24), new THREE.MeshBasicMaterial({color: palette.cyan, transparent: true, opacity: .22})); ripple.rotation.x = Math.PI / 2; ripple.position.set(x, drained ? .12 : .27, .1); parent.add(ripple); ripples.push(ripple); }
  const drainSteps = new THREE.Group();
  for (let i = 0; i < 3; i++) box(drainSteps, [1.1, .16, .8], [3.6 + i * .55, .16 + i * .16, .25], ivory);
  parent.add(drainSteps);
  parent.userData.reservoir = {water, waterline, turbine, ripples, drained};
}

function addSunkenSealSet(parent) {
  const stone = material(0x493958, 0x1a1028, .12);
  const stoneLight = material(0x75506d, 0x30183a, .16);
  const gold = material(0xb48a50, palette.gold, .25);
  const indigo = new THREE.Mesh(new THREE.PlaneGeometry(18, 8), new THREE.MeshBasicMaterial({color: 0x120f2c, transparent: true, opacity: .72, side: THREE.DoubleSide}));
  indigo.position.set(0, 3.7, -2.5); parent.add(indigo);
  const roof = new THREE.Group();
  for (const [x, rot] of [[-4.3, .13], [0, 0], [4.3, -.13]]) { const arc = new THREE.Mesh(new THREE.TorusGeometry(3.1, .13, 8, 32, Math.PI * .7), stoneLight); arc.position.set(x, 6.35, -1.5); arc.rotation.z = Math.PI + rot; roof.add(arc); }
  parent.add(roof);
  const tribunal = new THREE.Group(); tribunal.position.set(-3.2, 0, -.8);
  const knees = box(tribunal, [1.35, .55, .85], [0, .32, 0], stone); knees.rotation.z = -.12;
  const torso = box(tribunal, [.95, 1.55, .75], [0, 1.2, 0], stoneLight); torso.rotation.z = -.24;
  const head = new THREE.Mesh(new THREE.ConeGeometry(.48, .82, 6), stone); head.position.set(.1, 2.35, 0); head.rotation.z = -.18; tribunal.add(head);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.15, .1, 8, 32), gold); ring.position.set(0, 1.8, -.45); ring.rotation.x = .12; tribunal.add(ring); parent.add(tribunal);
  const radial = new THREE.Mesh(new THREE.TorusGeometry(1.9, .11, 8, 36), gold); radial.position.set(1.4, 3.55, -.85); radial.rotation.x = Math.PI / 2; parent.add(radial);
  for (const x of [-7.1, 7.1]) {
    const statue = new THREE.Group();
    const robe = new THREE.Mesh(new THREE.ConeGeometry(.85, 3.4, 6), stone); robe.position.y = 1.7; statue.add(robe);
    const halo = new THREE.Mesh(new THREE.TorusGeometry(.72, .08, 8, 24), gold); halo.position.y = 3.9; halo.rotation.x = Math.PI / 2; statue.add(halo);
    box(statue, [1.8, .22, 1.2], [0, .1, 0], stoneLight); statue.position.set(x, 0, -1.1); parent.add(statue);
  }
  const liftArch = new THREE.Mesh(new THREE.TorusGeometry(1.15, .1, 8, 28, Math.PI), material(palette.gold, palette.gold, .55)); liftArch.position.set(-8.1, 2.1, -.3); liftArch.rotation.z = Math.PI; parent.add(liftArch);
  const sluiceArch = new THREE.Mesh(new THREE.TorusGeometry(1.15, .1, 8, 28, Math.PI), material(palette.cyan, palette.cyan, .45)); sluiceArch.position.set(8.1, 2.1, -.3); sluiceArch.rotation.z = Math.PI; parent.add(sluiceArch);
  const reflection = new THREE.Mesh(new THREE.PlaneGeometry(7.5, 1.2), new THREE.MeshBasicMaterial({color: 0x496080, transparent: true, opacity: .14, side: THREE.DoubleSide})); reflection.position.set(1.4, .03, .2); reflection.rotation.x = -Math.PI / 2; parent.add(reflection);
}

function buildRoom(index) {
  const room = CAMPAIGN_ROOMS[index] || CAMPAIGN_ROOMS[0];
  roomIndex = room.id;
  labProgress.visited[room.id] = true;
  bellWaves.splice(0).forEach(wave => disposeObject3D(wave.mesh));
  bellWarmPulse = 0;
  if (hero?.userData?.asset) hero.userData.asset.position.x = 0;
  bladeSample = null;
  turnTimer = 0;
  heroState.onBalcony = false;
  heroState.platformY = 0;
  roomHazards = [];
  roomBreakables = [];
  hazardCooldown = 0;
  if (roomDecor) disposeObject3D(roomDecor);
  if (optionalRelic) disposeObject3D(optionalRelic);
  optionalRelic = null;
  roomDecor = new THREE.Group();
  roomDecor.position.z = -.4;
  const tint = regionTint(room);
  roomLight.color.setHex(tint.light);
  roomLight.intensity = tint.intensity;
  scene.background.setHex(tint.background);
  scene.fog.color.setHex(tint.background);
  addCampaignRoomSet(roomDecor, room);
  const design = ROOM_DESIGNS[index] || ROOM_DESIGNS[0];
  roomGaps = (ROOM_GAPS[index] || []).map(gap => ({
    ...gap,
    falling: false,
    direction: 0,
    crossed: heroState.x > gap.right
  }));
  roomGaps.forEach(gap => {
    gap.mesh = box(roomDecor, [gap.right - gap.left, .12, 1.8], [(gap.left + gap.right) / 2, -.16, .42], material(0x02050e, tint.light, .3));
    box(roomDecor, [Math.max(.12, gap.right - gap.left - .16), .035, .78], [(gap.left + gap.right) / 2, -.08, .42], material(0x0a2635, tint.light, 1.05));
    const rim = box(roomDecor, [gap.right - gap.left + .14, .07, .11], [(gap.left + gap.right) / 2, -.04, -.05], material(tint.light, tint.light, .85));
    rim.userData.gap = gap;
  });
  const collapsePlatforms = design.collapse || [];
  const permanentPlatforms = (design.platforms || []).filter(platform => !collapsePlatforms.some(collapse =>
    Math.abs(collapse.y - platform.y) < .05 && collapse.left === platform.left && collapse.right === platform.right
  ));
  roomPlatforms = [...permanentPlatforms, ...(design.moving || []), ...collapsePlatforms].map(platform => ({
    ...platform, baseLeft: platform.left, baseRight: platform.right, active: true, collapseTimer: 0
  }));
  roomPlatforms.forEach(platform => {
    const platformMaterial = platform.collapseDelay ? material(0x5d3d57, palette.pink, .2) : platform.amplitude ? material(0x3b6b73, tint.light, .3) : material(0x263b45, tint.light, .12);
    platform.mesh = box(roomDecor, [platform.right - platform.left, .18, 1.1], [(platform.left + platform.right) / 2, platform.y, -.35], platformMaterial);
    platform.mesh.userData.platform = platform;
  });
  roomHazards = (design.hazards || []).map(hazard => {
    const entry = {...hazard, cooldown: 0};
    const hazardColor = /water|flood|reservoir|mist|current|drop|trench|shaft/i.test(entry.kind)
      ? tint.light
      : /steam|pressure|flame|impact|tide|masonry/i.test(entry.kind)
        ? palette.gold
        : palette.pink;
    entry.mesh = box(roomDecor, [entry.right - entry.left, .08, 1.45], [(entry.left + entry.right) / 2, .04, .42], material(0x151a2a, hazardColor, .42));
    const hazardCore = box(roomDecor, [Math.max(.08, entry.right - entry.left - .12), .025, .14], [(entry.left + entry.right) / 2, .1, .42], material(hazardColor, hazardColor, 1.1));
    hazardCore.userData.hazard = entry;
    entry.mesh.userData.hazard = entry;
    return entry;
  });
  if (design.breakable && !labProgress.brokenWalls[index]) {
    const wall = design.breakable;
    const mesh = box(roomDecor, [wall.width, 1.9, .72], [wall.x, .95, -.1], material(0x5b3d53, palette.pink, .1));
    mesh.userData = {kind: 'wall', hp: 2, maxHp: 2, hit: 0, reward: wall.optionalReward};
    roomBreakables.push(mesh);
  } else if (design.breakable && !labProgress.optionalRewards[index]) {
    optionalRelic = makeMemoryShard();
    optionalRelic.userData.optional = true;
    optionalRelic.userData.reward = design.breakable.optionalReward;
    optionalRelic.position.set(design.breakable.x, 1.5, .15);
    optionalRelic.userData.core.material = material(palette.cyan, palette.cyan, 1.5);
    scene.add(optionalRelic);
  }
  roomLabel = `${room.region} // ${room.name}`;
  scene.add(roomDecor);
  bellAssembly = room.bell ? roomDecor.userData.bell || null : null;
  if (bellAssembly && labProgress.bellRung) {
    bellAssembly.userData.rung = true;
    bellAssembly.userData.crack.material = material(palette.gold, palette.gold, 1.2);
  }
  if (eastGrille) disposeObject3D(eastGrille);
  eastGrille = null;
  if (liftShaft) disposeObject3D(liftShaft);
  liftShaft = null;
  if (room.id === 8) {
    eastGrille = new THREE.Group();
    for (let i = 0; i < 5; i++) box(eastGrille, [.08, 2.1, .08], [7.9 + i * .25, 1.05, .15], material(0x2b4b55, 0x122a32, .18));
    eastGrille.visible = !labProgress.liftOpen;
    scene.add(eastGrille);
    liftShaft = makeLiftShaft(labProgress.liftOpen);
    scene.add(liftShaft);
  }
  if (echoClapper) disposeObject3D(echoClapper);
  echoClapper = null;
  if (room.id === 17 && roomSealBroken[17] && !labProgress.echoStep) { echoClapper = makeEchoClapper(); scene.add(echoClapper); }
  if (memoryShard) disposeObject3D(memoryShard);
  memoryShard = null;
  if ([2, 10, 19].includes(room.id) && !labProgress.collectedShards[room.id]) {
    memoryShard = makeMemoryShard();
    memoryShard.position.set(room.id === 2 ? 3.8 : room.id === 10 ? -2.2 : 2.7, room.id === 19 ? 1.8 : 1.05, .15);
    scene.add(memoryShard);
  }
  if (roomSeal) disposeObject3D(roomSeal);
  roomSeal = makeRoomSeal();
  roomSeal.visible = Boolean(room.sealed && !roomSealBroken[index]);
  if (!room.sealed || roomSealBroken[index]) roomSeal.userData.hp = 0;
  scene.add(roomSeal);
  if (passageGate) disposeObject3D(passageGate);
  passageGate = room.id === 20 ? makePassageGate(roomSealBroken[index]) : null;
  if (passageGate) scene.add(passageGate);
  if (scene) spawnRoomEnemies(index);
  status.textContent = room.sealed && !roomSealBroken[index] ? `${roomLabel} // GATE SEALED // J BREAK SEAL` : `${roomLabel} // A/D TRAVERSE`;
  const label = document.querySelector('.depth-hud strong'); if (label) label.textContent = roomLabel;
  updateDepthMap();
}

function updateLabHealth() {
  const holder = document.querySelector('#depth-health-pips');
  if (!holder) return;
  const signature = `${heroState.hp}/${heroState.maxHp}`;
  if (holder.dataset.signature === signature) return;
  holder.dataset.signature = signature;
  holder.innerHTML = Array.from({length: heroState.maxHp}, (_, index) => `<span class="health-pip${index < heroState.hp ? '' : ' empty'}"></span>`).join('');
}

function bladeWorldEndpoints() {
  if (!blade) return {base: hero.position.clone(), tip: hero.position.clone()};
  return {base: blade.localToWorld(new THREE.Vector3(0, -.18, -.08)), tip: blade.localToWorld(new THREE.Vector3(0, 1.74, -.08))};
}

function orientBladeWorld(angle) {
  if (!blade?.parent) return;
  const parentQuaternion = new THREE.Quaternion();
  blade.parent.getWorldQuaternion(parentQuaternion);
  const worldDirection = new THREE.Vector3(Math.cos(angle), Math.sin(angle), 0);
  const localDirection = worldDirection.applyQuaternion(parentQuaternion.invert());
  blade.rotation.set(0, 0, Math.atan2(-localDirection.x, localDirection.y));
}

function emitImpactBurst(position, color = palette.cyan) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(.07, 8, 8), material(color, color, 1.8));
  mesh.position.copy(position);
  scene.add(mesh);
  impactBursts.push({mesh, life: .18});
}

function updateImpactBursts(dt) {
  for (let i = impactBursts.length - 1; i >= 0; i--) {
    const burst = impactBursts[i];
    burst.life -= dt;
    burst.mesh.scale.setScalar(1 + (0.18 - Math.max(0, burst.life)) * 5);
    if (burst.life <= 0) { disposeObject3D(burst.mesh); impactBursts.splice(i, 1); }
  }
}

function strikeTrainingEnemy(previous, current) {
  const minX = Math.min(previous.base.x, previous.tip.x, current.base.x, current.tip.x) - .12;
  const maxX = Math.max(previous.base.x, previous.tip.x, current.base.x, current.tip.x) + .12;
  const minY = Math.min(previous.base.y, previous.tip.y, current.base.y, current.tip.y) - .45;
  const maxY = Math.max(previous.base.y, previous.tip.y, current.base.y, current.tip.y) + .45;
  const candidates = [...enemies, roomSeal, ...roomBreakables].filter(candidate => {
    if (!candidate || !candidate.visible || candidate.userData.hp <= 0 || attackHitTargets.has(candidate)) return false;
    if (candidate.userData.boss && candidate.userData.counterWindow <= 0) return false;
    const dx = candidate.position.x - hero.position.x;
    const targetY = candidate.userData.kind === 'seal' ? candidate.position.y - .7 : candidate.userData.kind === 'wall' ? candidate.position.y + .95 : candidate.position.y + 1.2;
    return simCore.canHit(dx, heroState.face, 2.9) && candidate.position.x >= minX && candidate.position.x <= maxX && targetY >= minY && targetY <= maxY;
  });
  const target = candidates.sort((a, b) => Math.abs(a.position.x - hero.position.x) - Math.abs(b.position.x - hero.position.x))[0];
  if (!target) return false;
  attackHitTargets.add(target);
  target.userData.hp -= 1;
  target.userData.hit = .24;
  if (target.userData.kind === 'wall') {
    target.material.emissiveIntensity = .9;
    target.scale.setScalar(1.06);
  } else if (target.userData.fill) {
    target.userData.fill.scale.x = Math.max(0.01, target.userData.hp / target.userData.maxHp);
    target.userData.fill.position.x = -(.72 * (1 - target.userData.hp / target.userData.maxHp));
  } else {
    target.userData.core.scale.setScalar(Math.max(.25, target.userData.hp / target.userData.maxHp));
    target.userData.ring.rotation.x += .4;
  }
  if (target.userData.hp <= 0) {
    target.visible = false;
    if (target.userData.kind === 'wall') {
      labProgress.brokenWalls[roomIndex] = true;
      const design = ROOM_DESIGNS[roomIndex];
      if (design?.breakable && !labProgress.optionalRewards[roomIndex]) {
        optionalRelic = makeMemoryShard();
        optionalRelic.userData.optional = true;
        optionalRelic.userData.reward = design.breakable.optionalReward;
        optionalRelic.position.set(design.breakable.x, 1.5, .15);
        optionalRelic.userData.core.material = material(palette.cyan, palette.cyan, 1.5);
        scene.add(optionalRelic);
      }
      status.textContent = `${design?.breakable?.optionalReward?.toUpperCase() || 'HIDDEN CHAMBER'} REVEALED`;
      saveCampaign();
    }
    if (target.userData.boss) {
      labProgress.bossDefeated = true;
      depthComplete = false;
      projectiles.splice(0).forEach(shot => disposeObject3D(shot.mesh));
      status.textContent = 'WARDEN DEFEATED // MEMORY CRYPT OPEN';
      saveCampaign();
    }
  }
  const label = target.userData.kind === 'seal' ? 'ECHO SEAL' : target.userData.kind === 'wall' ? 'DESTRUCTIBLE WALL' : target.userData.type.toUpperCase();
  if (target.userData.kind === 'seal' && target.userData.hp <= 0) {
    roomSealBroken[roomIndex] = true;
    if (eastGrille) eastGrille.visible = false;
    if (roomIndex === 17 && !labProgress.echoStep && !echoClapper) {
      echoClapper = makeEchoClapper();
      scene.add(echoClapper);
    }
    if (roomIndex >= 12 && roomIndex <= 17 && roomDecor?.userData.reservoir) {
      const reservoir = roomDecor.userData.reservoir;
      reservoir.drained = true;
      reservoir.water.position.y = -.02;
      reservoir.waterline.position.y = .08;
      status.textContent = 'PUMP SEAL BROKEN // WATER DROPS / CLAPPER EXPOSED';
    }
    if (roomIndex === 20) {
      if (passageGate) passageGate.visible = true;
      status.textContent = 'PASSAGE REVEALED // ENTER THE SUNKEN GATE';
    }
    saveCampaign();
    updateDepthMap();
  }
  emitImpactBurst(target.position, target.userData.kind === 'seal' ? palette.gold : target.userData.kind === 'wall' ? palette.pink : palette.cyan);
  heroState.x = THREE.MathUtils.clamp(heroState.x - heroState.face * .08, -8.8, 8.8);
  if (target.userData.kind === 'wall' && target.userData.hp <= 0) status.textContent = `${label} BROKEN // HIDDEN CHAMBER OPEN`;
  else if (target.userData.hp) status.textContent = `${label} HIT // ${target.userData.hp} VITALITY REMAINING`;
  else if (target.userData.kind !== 'seal') status.textContent = `${label} DEFEATED // ROOM CLEAR`;
  else if (roomIndex === 17) status.textContent = 'PUMP SEAL BROKEN // WATER DROPS / CLAPPER EXPOSED';
  else if (roomIndex !== 20) status.textContent = `${label} BROKEN // PASSAGE REVEALED`;
  return true;
}

function respawnLabHero(reason) {
  const warden = enemies.find(foe => foe.userData.boss);
  if (warden && !labProgress.bossDefeated) {
    warden.userData.hp = warden.userData.maxHp;
    warden.userData.cooldown = .8;
    warden.userData.pattern = 0;
    warden.userData.counterWindow = 0;
    warden.userData.counterPromptDelay = 0;
    warden.userData.counterPrompted = false;
    warden.userData.stateTime = 0;
    warden.position.set(3.2, 0, .15);
    warden.visible = true;
    warden.userData.fill.scale.x = 1;
    projectiles.splice(0).forEach(shot => disposeObject3D(shot.mesh));
  }
  const sideAnchor = roomEntrySide === 'right' ? 8.3 : roomIndex === 0 ? -1.2 : -7.8;
  const footingPlatform = lastSafeFooting.y > .01
    ? roomPlatforms.find(platform => platform.active && Math.abs(platform.y - lastSafeFooting.y) < .05 && lastSafeFooting.x >= platform.left && lastSafeFooting.x <= platform.right)
    : null;
  const footingIsSafe = lastSafeFooting.y <= .01
    ? !gapAt(lastSafeFooting.x) && !roomHazards.some(hazard => lastSafeFooting.x >= hazard.left && lastSafeFooting.x <= hazard.right)
    : Boolean(footingPlatform);
  const respawnX = footingIsSafe ? lastSafeFooting.x : sideAnchor;
  const respawnY = footingIsSafe ? lastSafeFooting.y : 0;
  lastSafeFooting = {x: respawnX, y: respawnY};
  heroState.hp = heroState.maxHp;
  heroState.x = respawnX;
  heroState.y = respawnY;
  heroState.vx = 0;
  heroState.vy = 0;
  heroState.grounded = true;
  heroState.onBalcony = respawnY > .01;
  heroState.platformY = respawnY;
  heroState.attack = 0;
  heroState.attackCooldown = 0;
  heroState.dashInvuln = 0;
  heroState.dashCooldown = 0;
  attackHitTargets.clear();
  attackElapsed = 0;
  attackCanDamage = false;
  attackTrail.visible = false;
  hurtTimer = .18;
  recoveryTimer = .24;
  if (hero?.userData?.asset) hero.userData.asset.position.x = 0;
  bladeSample = null;
  turnTimer = 0;
  roomGaps.forEach(gap => {
    gap.falling = false;
    gap.direction = 0;
    gap.crossed = heroState.x > gap.right;
  });
  projectiles.splice(0).forEach(shot => disposeObject3D(shot.mesh));
  updateLabHealth();
  status.textContent = `${reason} // RESPAWNED AT ${roomEntrySide === 'right' ? 'EAST' : 'WEST'} SAFE FOOTING`;
  saveCampaign();
}

function updateEnemyAI(dt, elapsed) {
  for (const foe of enemies) {
    if (!foe.visible || foe.userData.hp <= 0) continue;
    foe.userData.cooldown = Math.max(0, foe.userData.cooldown - dt);
    foe.userData.counterWindow = Math.max(0, (foe.userData.counterWindow || 0) - dt);
    foe.userData.counterPromptDelay = Math.max(0, (foe.userData.counterPromptDelay || 0) - dt);
    const dx = hero.position.x - foe.position.x;
    if (foe.userData.type === 'warden') {
      const parts = foe.userData.parts;
      const phase = foe.userData.hp <= 4 ? 3 : foe.userData.hp <= 8 ? 2 : 1;
      if (foe.userData.counterWindow > 0 && foe.userData.counterPromptDelay <= 0 && !foe.userData.counterPrompted) {
        foe.userData.counterPrompted = true;
        status.textContent = 'WARDEN EXPOSED // COUNTER NOW';
      } else if (foe.userData.counterWindow <= 0 && foe.userData.counterPrompted) {
        foe.userData.counterPrompted = false;
        if (status.textContent === 'WARDEN EXPOSED // COUNTER NOW') status.textContent = 'WARDEN TIDE // RESET POSITION';
      }
      parts.halo.rotation.z += dt * (1.2 + phase * .35);
      parts.halo.scale.setScalar(foe.userData.counterWindow > 0 ? 1.16 : 1);
      parts.mantle.rotation.y = Math.sin(elapsed * 2.2) * .08;
      if (Math.abs(dx) > 2.1) foe.position.x += Math.sign(dx) * (1.3 + phase * .25) * dt;
      foe.position.x = THREE.MathUtils.clamp(foe.position.x, -5.4, 5.4);
      if (foe.userData.cooldown <= 0) {
        const direction = Math.sign(hero.position.x - foe.position.x) || 1;
        const pattern = foe.userData.pattern++ % (phase >= 3 ? 3 : 2);
        if (pattern === 0) {
          for (let shotIndex = 0; shotIndex < phase; shotIndex++) {
            const orb = new THREE.Mesh(new THREE.SphereGeometry(.14, 10, 10), material(shotIndex % 2 ? palette.gold : palette.pink, shotIndex % 2 ? palette.gold : palette.pink, 1.6));
            orb.position.set(foe.position.x, foe.position.y + 1.75, .1); scene.add(orb);
            projectiles.push({mesh: orb, vx: direction * 3.4, vy: (shotIndex - (phase - 1) / 2) * .7, gravity: 0, life: 3.2, spawnId: foe.userData.spawnId});
          }
          status.textContent = `WARDEN PHASE ${phase} // SURVIVE THE TIDE`;
        } else if (pattern === 1) {
          const wave = new THREE.Mesh(new THREE.SphereGeometry(.24, 12, 12), material(palette.pink, palette.pink, 1.9));
          wave.position.set(foe.position.x, .92, .1); scene.add(wave);
          projectiles.push({mesh: wave, vx: direction * 4.8, vy: 0, gravity: 0, life: 2.6, spawnId: foe.userData.spawnId, groundWave: true});
          status.textContent = 'TIDE SWEEP // JUMP OR DASH';
        } else {
          for (let shotIndex = 0; shotIndex < phase + 1; shotIndex++) {
            const rain = new THREE.Mesh(new THREE.SphereGeometry(.12, 10, 10), material(palette.gold, palette.gold, 1.8));
            rain.position.set(hero.position.x + (shotIndex - phase / 2) * 1.05, 4.9, .1); scene.add(rain);
            projectiles.push({mesh: rain, vx: direction * 1.2, vy: -.6, gravity: -8.5, life: 2.4, spawnId: foe.userData.spawnId});
          }
          status.textContent = 'TIDE RAIN // MOVE TO A SAFE LANE';
        }
        foe.userData.counterWindow = .72;
        foe.userData.counterPromptDelay = .28;
        foe.userData.counterPrompted = false;
        foe.userData.cooldown = Math.max(1.05, 1.55 - phase * .16);
      }
      if (Math.abs(dx) < 1.1 && Math.abs(heroState.y) < .8 && heroState.dashInvuln <= 0 && heroState.hitCooldown <= 0) {
        heroState.hp = Math.max(0, heroState.hp - 1); hurtTimer = .18; heroState.hitCooldown = .75;
        status.textContent = `WARDEN CONTACT // VITALITY ${heroState.hp}/${heroState.maxHp}`;
      }
    } else if (foe.userData.type === 'walker') {
      const parts = foe.userData.parts;
      if (foe.userData.state === 'rest' && !foe.userData.testStationary && Math.abs(dx) < 6 && foe.userData.cooldown <= 0) {
        foe.userData.state = 'windup'; foe.userData.stateTime = .45; foe.userData.attackDirection = Math.sign(dx) || 1;
        status.textContent = 'WALKER WIND-UP // JUMP THE CROOK';
      } else if (foe.userData.state === 'windup') {
        foe.userData.stateTime -= dt;
        parts.crook.rotation.z = -.2 - foe.userData.attackDirection * .7 * (1 - Math.max(0, foe.userData.stateTime) / .45);
        parts.cage.rotation.z = Math.sin(elapsed * 18) * .08;
        if (foe.userData.stateTime <= 0) { foe.userData.state = 'lunge'; foe.userData.stateTime = .18; status.textContent = 'WALKER CROOK LUNGE // JUMP CLEAR'; }
      } else if (foe.userData.state === 'lunge') {
        foe.position.x += foe.userData.attackDirection * 3.8 * dt;
        foe.userData.stateTime -= dt;
        parts.crook.rotation.z = -.2 + foe.userData.attackDirection * .25;
        if (Math.abs(dx) < 1.25 && heroState.dashInvuln <= 0 && heroState.hitCooldown <= 0 && heroState.y < .55) {
          heroState.x = THREE.MathUtils.clamp(heroState.x + Math.sign(dx) * .22, -8.8, 8.8); heroState.hp = Math.max(0, heroState.hp - 1); hurtTimer = .18; heroState.hitCooldown = .7; updateLabHealth(); status.textContent = `WALKER CROOK HIT // VITALITY ${heroState.hp}/${heroState.maxHp}`;
        }
        if (foe.userData.stateTime <= 0) { foe.userData.state = 'recovery'; foe.userData.stateTime = .55; status.textContent = 'WALKER RECOVERY // COUNTER NOW'; }
      } else if (foe.userData.state === 'recovery') {
        foe.userData.stateTime -= dt;
        parts.crook.rotation.z = THREE.MathUtils.damp(parts.crook.rotation.z, -.2, 10, dt);
        if (foe.userData.stateTime <= 0) { foe.userData.state = 'rest'; foe.userData.cooldown = .7; status.textContent = 'WALKER REST // NEXT TELL ARMED'; }
      } else if (!foe.userData.testStationary) {
        foe.position.x = foe.userData.patrol + Math.sin(elapsed * .7 + foe.userData.patrol) * .55;
      }
    } else {
      const parts = foe.userData.parts;
      foe.position.y = .18 + Math.sin(elapsed * 2.2 + foe.userData.patrol) * .12;
      if (foe.userData.state === 'rest' && Math.abs(dx) < 8 && foe.userData.cooldown <= 0) {
        foe.userData.state = 'windup'; foe.userData.stateTime = .65; status.textContent = 'SENTINEL PETALS OPEN // EVADE THE AIM';
      } else if (foe.userData.state === 'windup') {
        foe.userData.stateTime -= dt;
        const progress = 1 - Math.max(0, foe.userData.stateTime) / .65;
        parts.petalL.rotation.z = -.42 - progress * .55;
        parts.petalR.rotation.z = .42 + progress * .55;
        parts.petalTop.rotation.z = progress * .2;
        if (foe.userData.stateTime <= 0) {
          const orb = new THREE.Mesh(new THREE.SphereGeometry(.11, 8, 8), material(palette.gold, palette.gold, 1.4));
          orb.position.set(foe.position.x, foe.position.y + .88, .1);
          scene.add(orb);
          projectiles.push({mesh: orb, vx: Math.sign(dx) * 3.2, vy: 0, gravity: 0, life: 3, spawnId: foe.userData.spawnId});
          foe.userData.state = 'recovery'; foe.userData.stateTime = .5; foe.userData.cooldown = 1.8;
          status.textContent = 'SENTINEL BOLT // RECOVERY / KEEP MOVING';
        }
      } else if (foe.userData.state === 'recovery') {
        foe.userData.stateTime -= dt;
        parts.petalL.rotation.z = THREE.MathUtils.damp(parts.petalL.rotation.z, -.42, 10, dt);
        parts.petalR.rotation.z = THREE.MathUtils.damp(parts.petalR.rotation.z, .42, 10, dt);
        if (foe.userData.stateTime <= 0) { foe.userData.state = 'rest'; status.textContent = 'SENTINEL REST // CENSER LOCKED'; }
      }
    }
    foe.scale.setScalar(foe.userData.hit > 0 ? 1.12 : 1);
    foe.userData.hit = Math.max(0, foe.userData.hit - dt);
  }
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const shot = projectiles[i]; shot.life -= dt; shot.mesh.position.x += shot.vx * dt; shot.mesh.position.y += (shot.vy || 0) * dt; shot.vy = (shot.vy || 0) + (shot.gravity || 0) * dt;
    if (Math.abs(shot.mesh.position.x - hero.position.x) < .35 && Math.abs(shot.mesh.position.y - (hero.position.y + 1.3)) < .72) { if (heroState.dashInvuln <= 0 && heroState.hitCooldown <= 0) { heroState.hp = Math.max(0, heroState.hp - 1); hurtTimer = .18; updateLabHealth(); status.textContent = `ECHO BOLT HIT // VITALITY ${heroState.hp}/${heroState.maxHp}`; } heroState.hitCooldown = .7; shot.life = 0; }
    if (shot.life <= 0 || shot.mesh.position.y < -.8 || shot.mesh.position.y > 7.5) { disposeObject3D(shot.mesh); projectiles.splice(i, 1); }
  }
}

function addArchitecture() {
  const back = new THREE.Group();
  back.position.z = -4;
  box(back, [24, 12, .5], [0, 5, 0], material(palette.void));
  for (let x = -10; x <= 10; x += 4) {
    const pillar = box(back, [1.1, 8.5, .8], [x, 3.8, -.2], material(palette.stone));
    const capital = box(back, [1.8, .35, 1], [x, 8.1, -.2], material(palette.stoneLight));
    capital.rotation.z = Math.sin(x) * .08;
    const window = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 4.4), new THREE.MeshBasicMaterial({color: x % 8 === 0 ? palette.pink : palette.cyan, transparent: true, opacity: .16, side: THREE.DoubleSide}));
    window.position.set(x, 5.4, -.58);
    back.add(window);
    pillar.castShadow = true;
  }
  const arch = new THREE.Mesh(new THREE.TorusGeometry(5.5, .18, 8, 64, Math.PI), material(palette.stoneLight, palette.cyan, .08));
  arch.position.set(0, 2.2, -.7);
  arch.rotation.z = Math.PI;
  back.add(arch);
  scene.add(back);

  const mid = new THREE.Group();
  mid.position.z = -1.7;
  for (let x = -9; x <= 9; x += 3) {
    const chain = new THREE.Mesh(new THREE.CylinderGeometry(.025, .025, 4.6, 6), material(palette.stoneLight));
    chain.position.set(x + Math.sin(x) * .2, 5, 0);
    mid.add(chain);
    const bell = new THREE.Mesh(new THREE.ConeGeometry(.28, .38, 10), material(palette.gold, palette.gold, .22));
    bell.position.set(chain.position.x, 2.65, 0);
    mid.add(bell);
  }
  scene.add(mid);
  const floor = box(scene, [24, .45, 7], [0, -.45, 0], material(palette.stone));
  floor.receiveShadow = true;
  for (let x = -11; x <= 11; x += 1.2) box(scene, [.7, .06, 6], [x, -.2, .2], material(0x1b3c48));
}

function addParticles() {
  const count = 260;
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) { positions[i * 3] = (Math.random() - .5) * 21; positions[i * 3 + 1] = Math.random() * 9 - .2; positions[i * 3 + 2] = Math.random() * 4 - 3; }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const points = new THREE.Points(geometry, new THREE.PointsMaterial({color: palette.cyan, size: .035, transparent: true, opacity: .55, blending: THREE.AdditiveBlending}));
  scene.add(points);
  return points;
}

function resize() {
  if (!renderer || !camera) return;
  const width = root.clientWidth;
  const height = root.clientHeight;
  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
}

async function setup() {
  simCore = await loadVantaCore();
  renderer = new THREE.WebGLRenderer({canvas, antialias: true, alpha: true, powerPreference: 'high-performance'});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.25;
  scene = new THREE.Scene();
  scene.background = new THREE.Color(palette.void);
  scene.fog = new THREE.FogExp2(palette.void, .045);
  camera = new THREE.PerspectiveCamera(42, 1, .1, 80);
  camera.position.set(0, 3.1, 13);
  camera.lookAt(0, 3, 0);
  scene.add(new THREE.HemisphereLight(0x79cfff, 0x050711, 1.3));
  const key = new THREE.DirectionalLight(0x9fffee, 3.1);
  key.position.set(-4, 8, 7); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); scene.add(key);
  roomLight = new THREE.PointLight(palette.cyan, 12, 8, 2);
  roomLight.position.set(0, 3, 2); scene.add(roomLight);
  const pink = new THREE.PointLight(palette.pink, 12, 10, 2);
  pink.position.set(5, 2.5, -1); scene.add(pink);
  addArchitecture();
  buildRoom(roomIndex);
  const particles = addParticles();
  const fallbackHero = makeHero(); hero = fallbackHero; scene.add(hero);
  try {
    const loadedHero = await loadPilgrimAsset(fallbackHero);
    disposeObject3D(fallbackHero);
    hero = loadedHero;
    scene.add(hero);
    pilgrimAssetStatus = `PILGRIM GLB / ${Object.keys(pilgrimActions).length} CLIPS`;
    const assetStatus = document.querySelector('#depth-asset-status'); if (assetStatus) assetStatus.textContent = `PILGRIM ASSET: GLB / RIGGED / ${Object.keys(pilgrimActions).length} CLIPS`;
  } catch (error) {
    console.warn('Pilgrim GLB unavailable; using articulated in-engine fallback.', error);
    const assetStatus = document.querySelector('#depth-asset-status'); if (assetStatus) assetStatus.textContent = 'PILGRIM ASSET: PROVISIONAL RIG';
    status.textContent = `PILGRIM PROVISIONAL RIG // ${simCore.backend}`;
  }
  attackTrail = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({color: 0xbfffe9, transparent: true, opacity: .9, blending: THREE.AdditiveBlending}));
  attackTrail.visible = false;
  scene.add(attackTrail);
  updateLabHealth();
  spawnRoomEnemies(roomIndex);
  window.__prompt04EnterRoom = index => {
    const target = LEGACY_ROOM_ALIASES[index] ?? index;
    if (target < 0 || target >= CAMPAIGN_ROOMS.length) return false;
    heroState.x = target === 0 ? -1.2 : -8.3;
    moveToRoom(target, heroState.x, 'TEST ROOM');
    return true;
  };
  window.__vantaEnterRoom = index => {
    if (index < 0 || index >= CAMPAIGN_ROOMS.length) return false;
    return moveToRoom(index, index === 0 ? -1.2 : -8.3, 'DEVELOPER TEST');
  };
  window.__vantaCampaignState = () => ({
    roomIndex, roomCount: CAMPAIGN_ROOMS.length, room: currentRoom(),
    seals: [...roomSealBroken], progress: {...labProgress, visited: [...labProgress.visited], collectedShards: [...labProgress.collectedShards]},
    depthComplete, controllerX: heroState.x
  });
  window.__vantaSetHero = (x = heroState.x, face = heroState.face) => {
    heroState.x = THREE.MathUtils.clamp(Number(x) || 0, -8.3, 8.3);
    heroState.face = face < 0 ? -1 : 1;
    heroState.y = 0; heroState.vx = 0; heroState.vy = 0; heroState.grounded = true;
    lastSafeFooting = {x: heroState.x, y: 0};
    return true;
  };
  window.__vantaSetEnemyHp = (type = 'warden', hp = 1) => {
    const target = enemies.find(foe => foe.userData.type === type);
    if (!target) return false;
    target.userData.hp = Math.max(1, Number(hp) || 1);
    target.visible = true;
    return true;
  };
  window.__prompt06ResetRun = () => {
    resetCampaign();
    return true;
  };
  window.__prompt03TestStationaryEnemy = (distance = 2.2, direction = 1) => {
    const target = enemies.find(foe => foe.userData.type === 'walker');
    if (!target) return false;
    target.userData.testStationary = true;
    target.userData.cooldown = 999;
    target.userData.hp = target.userData.maxHp;
    target.visible = true;
    target.position.x = heroState.x + distance * direction;
    return true;
  };
  window.addEventListener('resize', resize);
  window.addEventListener('pointermove', event => { pointerX = (event.clientX / window.innerWidth - .5); pointerY = (event.clientY / window.innerHeight - .5); });
  window.addEventListener('keydown', event => {
    if (root.classList.contains('hidden')) return;
    const key = event.key.toLowerCase();
    if ([' ', 'arrowleft', 'arrowright', 'arrowup', 'arrowdown', 'a', 'd', 'w', 's', 'j', 'l', 'shift', 'm', 'e', '`'].includes(key)) event.preventDefault();
    if (event.repeat && [' ', 'j', 'l', 'shift', 'm'].includes(key)) return;
    if (victoryOverlayOpen) return;
    if (key === 'm') { const map = document.querySelector('#depth-map'); if (map) { depthMapOpen = !depthMapOpen; if (depthMapOpen) keys.clear(); map.classList.toggle('hidden', !depthMapOpen); updateDepthMap(); } return; }
    if (key === '`') { document.querySelector('#depth-debug')?.classList.toggle('hidden'); return; }
    if (depthMapOpen || victoryOverlayOpen) return;
    if (key === 'e' && roomIndex === 8 && labProgress.liftOpen && heroState.grounded && Math.abs(heroState.x - 7.25) < 1.35) {
      moveToRoom(20, -8.3, 'BELL LIFT // RISING TO THE SUNKEN SEAL');
      return;
    }
    const room = currentRoom();
    if ((key === 'w' || key === 'arrowup') && heroState.grounded && room.up != null && Math.abs(heroState.x) > 6.2) {
      if (room.up === 21 && !roomSealBroken[20]) {
        status.textContent = 'WARDEN GATE SEALED // BREAK THE SUNKEN SEAL';
        return;
      }
      moveToRoom(room.up, -8.3, 'VERTICAL PASSAGE');
      return;
    }
    if ((key === 's' || key === 'arrowdown') && heroState.grounded && room.down != null && Math.abs(heroState.x) > 6.2) {
      moveToRoom(room.down, 8.3, 'VERTICAL RETURN');
      return;
    }
    if (key === 'j' && heroState.attackCooldown <= 0 && hurtTimer <= 0 && heroState.dash <= 0 && heroState.dashInvuln <= 0) {
      heroState.attack = .42;
      attackElapsed = 0;
      attackCanDamage = true;
      attackMissReported = false;
      attackHitTargets.clear();
      bladeSample = bladeWorldEndpoints();
      heroState.attackCooldown = .55;
      attackPulse = .55;
    }
    if (key === ' ' || key === 'w' || key === 'arrowup') {
      if (heroState.grounded) { heroState.vy = 6.4; heroState.grounded = false; heroState.onBalcony = false; heroState.jumpsUsed = 0; heroState.jumpPhase = 'Takeoff'; jumpPulse = 1; }
      else if (labProgress.echoStep && heroState.jumpsUsed < 1) { heroState.vy = 6.4; heroState.jumpsUsed = 1; heroState.jumpPhase = 'Takeoff'; status.textContent = 'ECHO STEP // SECOND JUMP'; }
    }
    if ((key === 'l' || key === 'shift') && heroState.dash <= 0 && heroState.dashCooldown <= 0) {
      heroState.dash = .18;
      heroState.dashInvuln = .24;
      heroState.dashCooldown = 1.05;
      attackCanDamage = false;
    }
    keys.add(key);
  });
  window.addEventListener('keyup', event => keys.delete(event.key.toLowerCase()));
  status.textContent = `A/D OR ARROWS MOVE • SPACE JUMP • J STRIKE • L DASH • ${pilgrimAssetStatus} • ${simCore.backend}`;
  initialized = true;
  resize();
  animateLoop = function animate() {
    if (root.classList.contains('hidden')) { raf = 0; return; }
    raf = requestAnimationFrame(animateLoop);
    const frameDt = Math.min(clock.getDelta(), 1);
    if (depthMapOpen || victoryOverlayOpen) { renderer.render(scene, camera); return; }
    simAccumulator += frameDt;
    let stepCount = 0;
    while (simAccumulator >= FIXED_DT && stepCount < 240) {
    const dt = FIXED_DT;
    const elapsed = simulationTime;
    const parts = hero.userData.parts;
    const axis = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0);
    if (axis && axis !== heroState.face) { previousFace = heroState.face; heroState.face = axis; turnTimer = .14; }
    const speed = heroState.dash > 0 ? 11 : 4.2;
    heroState.vx = simCore.stepHorizontal(heroState.vx, axis, dt, speed);
    heroState.x += heroState.vx * dt;
    heroState.x = THREE.MathUtils.clamp(heroState.x, -8.8, 8.8);
    const activeRoom = currentRoom();
    for (const platform of roomPlatforms) {
      if (platform.amplitude && platform.active) {
        const shift = Math.sin(elapsed * platform.speed + platform.phase) * platform.amplitude;
        platform.left = platform.baseLeft + shift;
        platform.right = platform.baseRight + shift;
        platform.mesh.position.x = (platform.left + platform.right) / 2;
      }
      if (platform.collapseTimer > 0) {
        platform.collapseTimer = Math.max(0, platform.collapseTimer - dt);
        if (platform.collapseTimer === 0) { platform.active = false; platform.mesh.visible = false; status.textContent = 'STRUCTURE COLLAPSED // FIND ANOTHER ROUTE'; }
      }
    }
    const baseGap = gapAt(heroState.x);
    if (heroState.grounded && heroState.y <= 0 && baseGap) {
      baseGap.falling = true;
      baseGap.direction = heroState.vx < 0 ? -1 : 1;
      heroState.grounded = false;
      heroState.onBalcony = false;
      heroState.platformY = 0;
      heroState.vy = -.4;
      heroState.jumpPhase = 'Fall';
      status.textContent = `${baseGap.kind.toUpperCase()} // JUMP OR DASH`;
    }
    if (!heroState.grounded && baseGap && !baseGap.falling) {
      baseGap.falling = true;
      baseGap.direction = heroState.vx < 0 ? -1 : 1;
    }
    roomGaps.forEach(gap => {
      if (gap.falling && heroState.y > .55 && ((gap.direction > 0 && heroState.x > gap.right) || (gap.direction < 0 && heroState.x < gap.left))) {
        gap.falling = false;
        gap.crossed = true;
      } else if (!gap.falling && heroState.y > .55 && heroState.x > gap.right) {
        gap.crossed = true;
      }
    });
    if (heroState.x > 8.7) {
      if (activeRoom.right == null) {
        if (roomIndex === CAMPAIGN_ROOMS.length - 1 && labProgress.bossDefeated) {
          depthComplete = true;
          labProgress.memory = true;
          heroState.x = 8.2;
          victoryOverlayOpen = true;
          document.querySelector('#depth-victory')?.classList.remove('hidden');
          status.textContent = 'VANTA DEPTH COMPLETE // MEMORY RESTORED';
          saveCampaign();
        } else heroState.x = 8.62;
      } else if (activeRoom.sealed && !roomSealBroken[roomIndex]) {
        heroState.x = 8.62;
        status.textContent = `${roomLabel} // GATE SEALED // BREAK THE ECHO SEAL`;
      } else if (roomIndex === 17 && !labProgress.bellRung) {
        heroState.x = 8.62;
        status.textContent = 'RESERVOIR SLUICE SEALED // RETURN AND RING THE BELL';
      } else if (roomIndex === 20 && !roomSealBroken[20]) {
        heroState.x = 8.62;
        status.textContent = 'WARDEN GATE SEALED // BREAK THE SUNKEN SEAL';
      } else if (roomIndex === 21 && !labProgress.bossDefeated) {
        heroState.x = 8.62;
        status.textContent = 'THE WARDEN STILL STANDS // DEFEAT IT TO OPEN THE CRYPT';
      } else {
        moveToRoom(activeRoom.right, -8.3);
      }
    }
    if (heroState.x < -8.7 && activeRoom.id > 0) {
      moveToRoom(activeRoom.id - 1, 8.3, 'BACKTRACK');
    }
    heroState.dash = Math.max(0, heroState.dash - dt);
    heroState.dashInvuln = Math.max(0, heroState.dashInvuln - dt);
    heroState.dashCooldown = Math.max(0, heroState.dashCooldown - dt);
    heroState.attack = Math.max(0, heroState.attack - dt);
    heroState.attackCooldown = Math.max(0, heroState.attackCooldown - dt);
    heroState.hitCooldown = Math.max(0, heroState.hitCooldown - dt);
    const standingPlatform = roomPlatforms.find(platform => platform.active && heroState.x >= platform.left && heroState.x <= platform.right);
    if (heroState.grounded && heroState.onBalcony && (!standingPlatform || Math.abs(standingPlatform.y - heroState.platformY) > .02)) {
      heroState.grounded = false; heroState.onBalcony = false; heroState.platformY = 0; heroState.vy = -.1;
    }
    if (!heroState.grounded) {
      const previousY = heroState.y;
      heroState.vy = simCore.stepVertical(heroState.vy, -16, dt);
      heroState.y += heroState.vy * dt;
      const landingPlatform = roomPlatforms.find(platform => platform.active && heroState.vy < 0 && previousY >= platform.y && heroState.y <= platform.y && heroState.x >= platform.left && heroState.x <= platform.right);
      if (landingPlatform) {
        heroState.y = landingPlatform.y; heroState.platformY = landingPlatform.y; heroState.vy = 0; heroState.grounded = true; heroState.onBalcony = true; heroState.jumpsUsed = 0; heroState.jumpPhase = 'Landing'; landingPulse = .18;
        roomGaps.forEach(gap => {
          if (gap.falling && heroState.y > .55) { gap.falling = false; gap.crossed = true; }
        });
        if (landingPlatform.collapseDelay && landingPlatform.collapseTimer <= 0) { landingPlatform.collapseTimer = landingPlatform.collapseDelay; status.textContent = 'STONE GIVES WAY // MOVE NOW'; }
        const bellX = bellAssembly?.position.x ?? 3.25;
        const bellBalcony = landingPlatform && landingPlatform.y > 1.6 && Math.abs(heroState.x - bellX) < 1.05;
        if (roomIndex === 8 && bellBalcony && labProgress.echoStep && !labProgress.bellRung) {
          labProgress.bellRung = true; labProgress.liftOpen = true; labProgress.memory = true;
          if (bellAssembly) { bellAssembly.userData.rung = true; bellAssembly.userData.crack.material = material(palette.gold, palette.gold, 1.2); }
          if (liftShaft) liftShaft.visible = true;
          ringBellVisual();
          status.textContent = 'BELL RUNG // EAST PASSAGE UNSEALED';
          saveCampaign();
          updateDepthMap();
        }
      } else if (heroState.y <= 0) {
        const fallingGap = roomGaps.find(gap => gap.falling);
        if (fallingGap || gapAt(heroState.x)) {
          if (heroState.y < -1.8) respawnLabHero('VANTA FALLEN');
        } else {
          heroState.y = 0; heroState.vy = 0; heroState.grounded = true; heroState.onBalcony = false; heroState.platformY = 0; heroState.jumpsUsed = 0; heroState.jumpPhase = 'Landing'; landingPulse = .18;
        }
      }
    }
    if (!heroState.grounded && heroState.jumpPhase === 'Takeoff' && heroState.vy < 5.2) heroState.jumpPhase = 'Ascent';
    if (!heroState.grounded && heroState.vy <= 2.2 && heroState.vy >= -2.2) heroState.jumpPhase = 'Apex';
    if (!heroState.grounded && heroState.vy < -2.2) heroState.jumpPhase = 'Fall';
    const unsafeFooting = roomHazards.some(hazard => heroState.x >= hazard.left && heroState.x <= hazard.right && heroState.y < .28);
    if (heroState.grounded && !gapAt(heroState.x) && !unsafeFooting) {
      lastSafeFooting = {x: heroState.x, y: heroState.y};
    }
    landingPulse = Math.max(0, landingPulse - dt);
    hero.position.x = heroState.x;
    hero.position.y = heroState.y;
    hero.scale.set(1, 1, 1);
    hazardCooldown = Math.max(0, hazardCooldown - dt);
    const activeHazard = roomHazards.find(hazard => heroState.x >= hazard.left && heroState.x <= hazard.right && heroState.y < .28);
    if (activeHazard && hazardCooldown <= 0 && heroState.dashInvuln <= 0) {
      heroState.hp = Math.max(0, heroState.hp - 1);
      heroState.hitCooldown = .7;
      hazardCooldown = .8;
      hurtTimer = .18;
      status.textContent = `${activeHazard.kind.toUpperCase()} // VITALITY ${heroState.hp}/${heroState.maxHp}`;
      updateLabHealth();
    }
    if (echoClapper && Math.abs(heroState.x - echoClapper.position.x) < .7 && heroState.y < 1.1) {
      labProgress.echoStep = true;
      labProgress.bellFound = true;
      disposeObject3D(echoClapper);
      echoClapper = null;
      status.textContent = 'ECHO STEP ACQUIRED // RETURN TO THE SILENT BELL';
      saveCampaign();
      updateDepthMap();
    }
    if (echoClapper) { echoClapper.userData.spin += dt * 2; echoClapper.rotation.y = echoClapper.userData.spin; echoClapper.position.y = .62 + Math.sin(elapsed * 3) * .08; }
    if (memoryShard && Math.hypot(heroState.x - memoryShard.position.x, heroState.y + 1 - memoryShard.position.y) < .9) {
      const previousMaxHp = heroState.maxHp;
      labProgress.collectedShards[roomIndex] = true;
      labProgress.shards = labProgress.collectedShards.filter(Boolean).length;
      heroState.maxHp = Math.max(heroState.maxHp, earnedMaxHp());
      heroState.hp = heroState.maxHp;
      disposeObject3D(memoryShard);
      memoryShard = null;
      status.textContent = `MEMORY SHARD RECOVERED // ${heroState.maxHp > previousMaxHp ? 'VITALITY +1' : 'VITALITY RETAINED'} // ${labProgress.shards}/3`;
      updateLabHealth();
      saveCampaign();
      updateDepthMap();
    }
    if (memoryShard) { memoryShard.rotation.y += dt * 2.2; memoryShard.userData.core.position.y = Math.sin(elapsed * 3) * .08; }
    if (optionalRelic && Math.hypot(heroState.x - optionalRelic.position.x, heroState.y + 1 - optionalRelic.position.y) < .9) {
      const previousMaxHp = heroState.maxHp;
      labProgress.optionalRewards[roomIndex] = true;
      heroState.maxHp = Math.max(heroState.maxHp, earnedMaxHp());
      heroState.hp = heroState.maxHp;
      const reward = optionalRelic.userData.reward || 'hidden relic';
      disposeObject3D(optionalRelic); optionalRelic = null;
      status.textContent = `${reward.toUpperCase()} RECOVERED // ${heroState.maxHp > previousMaxHp ? 'VITALITY +1' : 'VITALITY RETAINED'}`;
      updateLabHealth(); saveCampaign();
    }
    if (optionalRelic) { optionalRelic.rotation.y -= dt * 1.8; optionalRelic.userData.core.position.y = Math.cos(elapsed * 2.6) * .08; }
    hero.rotation.y = heroState.face > 0 ? .16 : -.16;
    if (hero.userData.asset) hero.userData.asset.scale.set(heroState.face > 0 ? .84 : -.84, .84, .84);
    if (pilgrimMixer) updatePilgrimClips(dt, axis);
    else {
      const move = Math.sin(elapsed * 5.2);
      const walking = Boolean(axis) || heroState.dash > 0;
      parts.leftLeg.rotation.x = (walking ? move : Math.sin(elapsed * 1.8) * .08) * .28;
      parts.rightLeg.rotation.x = -parts.leftLeg.rotation.x;
      parts.leftArm.rotation.x = -parts.leftLeg.rotation.x * .55;
      parts.rightArm.rotation.x = parts.leftLeg.rotation.x * .55;
      parts.cape.rotation.y = Math.sin(elapsed * 1.7) * .08;
      parts.cape.rotation.z = Math.sin(elapsed * 1.2) * .03;
      parts.shard.rotation.y += dt * 2.4;
      parts.shard.scale.y = 1.7 + Math.sin(elapsed * 4) * .15;
      parts.torso.position.y = 1.65 + (walking ? Math.abs(move) * .035 : Math.sin(elapsed * 2) * .025);
      parts.helm.rotation.z = heroState.grounded ? Math.sin(elapsed * 2.2) * .018 : -.1 * Math.sign(heroState.vy);
      attackPulse = Math.max(0, attackPulse - dt * 2.3);
      blade.rotation.z = -.55 - attackPulse * 2.7;
      blade.rotation.y = attackPulse * .35;
    }
    if (heroState.attack > 0) {
      attackElapsed += dt;
      const currentBlade = bladeWorldEndpoints();
      if (!bladeSample) bladeSample = currentBlade;
      if (attackCanDamage && attackElapsed >= .085 && attackElapsed <= .2) strikeTrainingEnemy(bladeSample, currentBlade);
      bladeSample = {base: currentBlade.base.clone(), tip: currentBlade.tip.clone()};
      if (attackElapsed > .2 && !attackMissReported && attackHitTargets.size === 0) { attackMissReported = true; status.textContent = 'STRIKE MISSED // CLEAN FOLLOW-THROUGH'; }
    }
    if (heroState.attack <= 0) attackCanDamage = false;
    if (attackTrail) {
      if (heroState.attack > 0) {
        const endpoints = bladeWorldEndpoints();
        attackTrail.geometry.setFromPoints([endpoints.base, endpoints.tip]);
        attackTrail.visible = true;
      } else attackTrail.visible = false;
    }
    updateImpactBursts(dt);
    updateLabHealth();
    const gripPoint = new THREE.Vector3();
    const bladePoint = new THREE.Vector3();
    hero.userData.sockets?.grip?.getWorldPosition(gripPoint);
    blade?.getWorldPosition(bladePoint);
    window.__prompt03Metrics = {
      fixedStepHz: 120,
      simulationTime,
      controllerX: heroState.x,
      visualX: hero.position.x,
      controllerVisualDrift: Math.abs(hero.position.x - heroState.x),
      weaponHandSeparation: gripPoint.distanceTo(bladePoint),
      roomIndex,
      roomEntrySide,
      lastSafeFooting: {...lastSafeFooting},
      heroY: heroState.y,
      grounded: heroState.grounded,
      maxHp: heroState.maxHp,
      unclearedGaps: roomGaps.filter(gap => !gap.crossed).length,
      vitality: heroState.hp,
      dashCooldown: heroState.dashCooldown,
      depthComplete,
      echoStep: labProgress.echoStep,
      bellRung: labProgress.bellRung,
      visitedRooms: [...labProgress.visited],
      face: heroState.face,
      bladeBaseX: bladePoint.x,
      bladeTipX: bladeWorldEndpoints().tip.x,
      bladeBaseY: bladePoint.y,
      bladeTipY: bladeWorldEndpoints().tip.y,
      sealX: roomSeal?.position.x ?? null,
      sealY: roomSeal?.position.y ?? null,
      sealHp: roomSeal?.userData.hp ?? null,
      sealVisible: roomSeal?.visible ?? false,
      walkerHp: enemies.find(foe => foe.userData.type === 'walker')?.userData.hp ?? null,
      wardenHp: enemies.find(foe => foe.userData.type === 'warden')?.userData.hp ?? null,
      attackElapsed
    };
    updateEnemyAI(dt, elapsed);
    if (heroState.hp <= 0) respawnLabHero('VANTA FALLEN');
    if (roomSeal?.visible) { roomSeal.rotation.y += dt * 1.2; roomSeal.position.y = 2.2 + Math.sin(elapsed * 2.4) * .16; roomSeal.userData.core.rotation.y -= dt * 2.1; roomSeal.userData.hit = Math.max(0, roomSeal.userData.hit - dt); roomSeal.scale.setScalar(roomSeal.userData.hit > 0 ? 1.15 : 1); }
    if (roomDecor?.userData.reservoir) {
      const reservoir = roomDecor.userData.reservoir;
      reservoir.turbine.rotation.z += dt * (reservoir.drained ? .7 : .12);
      reservoir.ripples.forEach((ripple, index) => ripple.scale.setScalar(1 + Math.sin(elapsed * 2 + index) * .08));
    }
    if (passageGate?.visible) { passageGate.userData.ring.rotation.z += dt * 1.4; passageGate.scale.setScalar(1 + Math.sin(elapsed * 3) * .04); }
    if (liftShaft?.visible) { liftShaft.userData.ring.rotation.z += dt * 1.6; liftShaft.scale.setScalar(1 + Math.sin(elapsed * 4) * .035); }
    updateBellVisual(dt);
    simulationTime += dt;
    simAccumulator -= dt;
    stepCount += 1;
    }
    const cameraTargetX = THREE.MathUtils.clamp(hero.position.x * .42 + pointerX * .8, -3.6, 3.6);
    camera.position.x += (cameraTargetX - camera.position.x) * Math.min(1, frameDt * 3.5);
    camera.position.y += (3.1 - pointerY * .45 - camera.position.y) * Math.min(1, frameDt * 2);
    camera.lookAt(hero.position.x * .25 + pointerX * .35, 3, 0);
    particles.rotation.y += frameDt * .018;
    renderer.render(scene, camera);
  }
  animateLoop();
}

export async function openDepthPrototype() {
  if (!initialized && !setupPromise) setupPromise = setup();
  if (setupPromise) await setupPromise;
  if (initialized && raf === 0 && animateLoop) animateLoop();
}

export async function startCampaign({continueRun = false} = {}) {
  await openDepthPrototype();
  const saveRecordExists = hasCampaignSaveRecord();
  const restored = continueRun && loadCampaign();
  if (continueRun && saveRecordExists && !restored) {
    victoryOverlayOpen = false;
    root.classList.remove('hidden');
    document.querySelector('#depth-victory')?.classList.add('hidden');
    status.textContent = 'SAVE CORRUPTED // RECOVERY FAILED // BEGIN A NEW DESCENT';
    return false;
  }
  if (!restored) resetCampaign();
  else {
    buildRoom(roomIndex);
    status.textContent = depthComplete ? 'VANTA REMEMBERS YOU // THE DEPTHS REMAIN OPEN' : `${roomLabel} // CONTINUE DESCENT`;
    updateDepthMap();
  }
  root.classList.remove('hidden');
  victoryOverlayOpen = depthComplete && !continueRun;
  document.querySelector('#depth-victory')?.classList.toggle('hidden', !victoryOverlayOpen);
  saveCampaign();
}

export function closeDepthPrototype() {
  if (raf) cancelAnimationFrame(raf);
  raf = 0;
  depthMapOpen = false;
  victoryOverlayOpen = false;
  document.querySelector('#depth-map')?.classList.add('hidden');
}
