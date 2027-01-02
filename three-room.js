import {keeperStep} from './keepers.js';
import {chambers, permanent, routeProgress, highRoute, drains, skyGap, crossing, resetTravel, kickOff, galeDash, travel} from './routes.js';
import {buildRouteArt, animateRouteArt} from './route-art.js';
import {lightGrove} from './landmarks.js';
import {createMantle} from './mantle.js';
import {swordplay, advanceSword, raiseGuard, parry, swing, strikeDamage} from './combat.js';
import {DT as FIXED_DT, LEAP, RUN, GRAVITY, HAZARD_HEIGHT, EAST_LEDGE, BALCONY, landedOn, underBell, runningJump} from './traversal.js';
import {chooseCheckpoint, parseCheckpoint, preservesProgress, validCheckpoint, SAVE_VERSION, SHARD_ROOMS} from './checkpoint.js';
import * as THREE from 'https://unpkg.com/three@0.160.0/build/three.module.js';
import {GLTFLoader} from 'https://unpkg.com/three@0.160.0/examples/jsm/loaders/GLTFLoader.js';
import {openGuide, closeGuide, teach, learningGap} from './guide.js';
import {effect, scoreMode} from './audio.js';
import {showVision, inVision} from './visions.js';
import {bindTouchControls} from './touch-controls.js';
import {pilgrimPose} from './character-art.js';
import {createCharacter, loadCharacterArt, setPose} from './character-mesh.js';
import {addFloor, addHazard, addLedge, animateScenery, dressRoom, gateAt, glow, loadScenery, makeSlashArc, paint} from './scenery.js';
import {loadVantaCore} from './wasm/core.js';

const root = document.querySelector('#depth-prototype');
const canvas = document.querySelector('#depth-canvas');
const status = document.querySelector('#depth-status');
let renderer;
let scene;
let camera;
let hero;
let pilgrimArt;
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
let strideDistance = 0;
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
let sideRoom = null;
let ascent;
let travelMode = '';
const sword = swordplay();
let guardArc, mantle;
let chapelDoor;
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
const SAVE_KEY = 'echoes-vanta-save-v3';
const LEGACY_SAVE_KEY = 'echoes-vanta-save-v1';
const BACKUP_SAVE_KEY = 'echoes-vanta-save-v3.backup';
const PREVIOUS_SAVE_KEY = 'echoes-vanta-save-v2';
const PREVIOUS_BACKUP_SAVE_KEY = 'echoes-vanta-save-v2.backup';
let campaignId = null;
let saveRevision = 0;
let saveLocked = false;
let lastCheckpoint = null;
let pendingMigration = false;
let waitingAfterFall = false;
let roomEntrySide = 'left';
let lastSafeFooting = {x: -1.2, y: 0};
let deathCount = 0;
let attackCount = 0;
const params = new URLSearchParams(location.search);
const testMode = params.has('vantaTest');
const manualTicks = testMode && params.has('manualTicks');
const replayTrace = testMode && params.has('replayTrace');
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
  {platforms: [{left:-7.4,right:-4.1,y:1.15},{left:-2.4,right:.4,y:1.65}], hazards:[{left:4.2,right:6.3,kind:'cold water'}], story:'The broken causeway leads east. Gold dust traces a safe arc over the water.'},
  {platforms: [{left:-6.8,right:-3.8,y:1.35},{left:-1.8,right:1.2,y:2.05},{left:3.2,right:6.2,y:1.15}], moving:[{left:-.2,right:2.0,y:2.75,amplitude:1.35,speed:.8,phase:1.1}], hazards:[{left:6.6,right:8.1,kind:'sluice teeth'}], story:'Red teeth guard the far bank. Dash just before they touch your boots.'},
  {platforms: [{left:-6.9,right:-4.2,y:1.2},{left:-2.6,right:.2,y:2.05},{left:2.2,right:5.3,y:1.25}], breakable:{x:6.5,y:1.25,width:1.15,optionalReward:'floodline rune'}, story:'There is a glint behind the stone suspended over the pit.'},
  {platforms: [{left:-7.6,right:-5.0,y:1.7},{left:-3.9,right:-1.1,y:1.1},{left:1.0,right:3.8,y:2.45},{left:5.0,right:7.4,y:1.2}], collapse:[{left:1.0,right:3.8,y:2.45,collapseDelay:.65}], hazards:[{left:-.7,right:.2,kind:'steam vent'}], story:'Some ledges still bear the scars of the flood. Cross them quickly.'},
  {platforms: [{left:-7.1,right:-4.5,y:1.05},{left:-3.2,right:-.5,y:1.85},{left:.8,right:3.3,y:1.2},{left:4.4,right:7.2,y:2.2}], breakable:{x:-7.9,y:1.5,width:.7,optionalReward:'moss reliquary'}, hazards:[{left:3.5,right:4.1,kind:'thorn water'}], story:'A hollow knock echoes from the wall by the west entrance.'},
  {platforms: [{left:-6.8,right:-4.1,y:1.3},{left:-2.8,right:.1,y:2.0},{left:1.8,right:4.5,y:1.15},{left:5.2,right:7.8,y:2.25}], hazards:[{left:-1.1,right:-.3,kind:'flood surge'}], story:'The gold disc holds back the water. Two blows will break it.'},
  {platforms: [{left:-7.2,right:-4.2,y:1.1},{left:-2.5,right:.4,y:1.8},{left:2.0,right:4.8,y:1.15},{left:5.5,right:7.6,y:2.1}], moving:[{left:-.5,right:1.6,y:2.8,amplitude:1.1,speed:.55,phase:2.2}], story:'The votive lamps mark the path to the gallery.'},
  {platforms: [{left:-7.6,right:-5.0,y:1.6},{left:-4.0,right:-1.3,y:2.3},{left:.1,right:2.8,y:1.15},{left:3.8,right:7.2,y:2.0}], collapse:[{left:-4.0,right:-1.3,y:2.3,collapseDelay:.5}], hazards:[{left:2.9,right:3.6,kind:'falling masonry'}], story:'Look up at the edges of the nave for a passage to the balcony.'},
  {platforms: [{left:-7.2,right:-4.8,y:1.25},{left:-2.7,right:-.1,y:2.05},BALCONY,EAST_LEDGE], hazards:[{left:-4.1,right:-3.3,kind:'bell resonance'}], story:'The old bell hangs high above the east balcony.'},
  {platforms: [{left:-7.3,right:-4.5,y:1.15},{left:-3.4,right:-.8,y:2.35},{left:.1,right:2.3,y:1.3},{left:3.2,right:6.5,y:2.0}], moving:[{left:-1.2,right:1.0,y:3.05,amplitude:1.05,speed:.7,phase:.4}], story:'A high passage leads back to the nave.'},
  {platforms: [{left:-7.2,right:-4.8,y:1.35},{left:-3.5,right:-.5,y:1.9},{left:.9,right:3.3,y:1.15},{left:4.3,right:7.3,y:2.4}], breakable:{x:-7.9,y:1.2,width:.75,optionalReward:'choir sigil'}, hazards:[{left:3.4,right:4.1,kind:'hanging bell'}], story:'A memory glows below the moving platform.'},
  {platforms: [{left:-7.3,right:-4.4,y:1.0},{left:-2.9,right:-.2,y:2.1},{left:1.0,right:3.7,y:1.15},{left:4.7,right:7.8,y:2.2}], collapse:[{left:4.7,right:7.8,y:2.2,collapseDelay:.7}], hazards:[{left:-.4,right:.4,kind:'choir drop'}], story:'The clapper was swept east with the water. The seal guards the reservoir.'},
  {platforms: [{left:-7.4,right:-4.5,y:1.25},{left:-3.4,right:-.7,y:2.2},{left:.4,right:3.0,y:1.1},{left:4.0,right:7.2,y:1.85}], hazards:[{left:3.1,right:4.0,kind:'reservoir runoff'}], story:'The pumps still draw water from the city.'},
  {platforms: [{left:-7.2,right:-4.2,y:1.1},{left:-3.2,right:-.6,y:2.0},{left:.4,right:2.8,y:2.85},{left:4.0,right:7.4,y:1.25}], moving:[{left:.4,right:2.6,y:2.85,amplitude:1.25,speed:.65,phase:1.6}], story:'Watch the Sentinel open its petals before it fires.'},
  {platforms: [{left:-7.4,right:-5.0,y:1.7},{left:-4.1,right:-1.5,y:1.0},{left:-.4,right:2.4,y:2.25},{left:3.3,right:7.3,y:1.2}], collapse:[{left:-7.4,right:-5.0,y:1.7,collapseDelay:.55}], hazards:[{left:2.5,right:3.25,kind:'pressure jet'}], story:'The upper route leads to the alcove.'},
  {platforms: [{left:-7.2,right:-4.2,y:1.2},{left:-3.5,right:-.4,y:2.45},{left:.6,right:3.0,y:1.25},{left:4.0,right:7.5,y:2.0}], moving:[{left:-3.5,right:-.5,y:2.45,amplitude:1.15,speed:.5,phase:.9}], hazards:[{left:-.3,right:.5,kind:'black water'}], story:'Look for crumbling edges and the surge below.'},
  {platforms: [{left:-7.4,right:-5.0,y:1.1},{left:-4.1,right:-1.3,y:1.9},{left:.1,right:2.7,y:1.2},{left:3.5,right:7.3,y:2.25}], breakable:{x:-7.8,y:1.35,width:.7,optionalReward:'clapper cache'}, hazards:[{left:2.8,right:3.5,kind:'echo current'}], story:'The empty socket bears a trail of gold leading east.'},
  {platforms: [{left:-7.3,right:-4.5,y:1.4},{left:-3.3,right:-.5,y:2.2},{left:.8,right:3.0,y:1.1},{left:4.0,right:7.4,y:2.0}], collapse:[{left:4.0,right:7.4,y:2.0,collapseDelay:.6}], hazards:[{left:-.4,right:.45,kind:'sluice impact'}], story:'The clapper lies behind the pump seal.'},
  {platforms: [{left:-7.5,right:-4.7,y:1.15},{left:-3.5,right:-.8,y:2.35},{left:.2,right:2.8,y:1.25},{left:3.8,right:7.5,y:2.1}], moving:[{left:-3.0,right:-.9,y:2.35,amplitude:1.25,speed:.6,phase:1.4}], hazards:[{left:2.9,right:3.7,kind:'sunken mist'}], story:'The high passage leads to the last seal.'},
  {platforms: [{left:-7.4,right:-4.8,y:1.35},{left:-3.7,right:-.9,y:2.2},{left:.2,right:2.6,y:1.1},{left:3.7,right:7.3,y:2.5}], breakable:{x:-7.8,y:1.3,width:.75,optionalReward:'tribunal witness'}, collapse:[{left:3.7,right:7.3,y:2.5,collapseDelay:.8}], story:'The witnesses left a relic behind stone in the west wall.'},
  {platforms: [{left:-7.2,right:-4.3,y:1.1},{left:-3.2,right:-.4,y:2.0},{left:.6,right:3.0,y:1.2},{left:4.0,right:7.4,y:2.2}], hazards:[{left:-.5,right:.35,kind:'ritual flame'}], story:'Beyond the last seal lies the Warden’s chamber.'},
  {platforms: [{left:-7.5,right:-4.7,y:1.4},{left:-3.6,right:-.6,y:2.1},{left:.2,right:3.2,y:1.2},{left:4.0,right:7.4,y:2.0}], moving:[{left:.2,right:2.7,y:2.85,amplitude:1.0,speed:.45,phase:2.8}], hazards:[{left:-.5,right:.4,kind:'warden tide'}], story:'The tide leaves the Warden exposed after each attack.'},
  {platforms: [{left:-7.2,right:-4.4,y:1.2},{left:-3.1,right:-.2,y:2.3},{left:.8,right:3.5,y:1.15},{left:4.4,right:7.5,y:2.15}], collapse:[{left:-3.1,right:-.2,y:2.3,collapseDelay:.55}], hazards:[{left:3.6,right:4.3,kind:'memory ash'}], story:'The stolen names are carved into the walls. Daylight shines to the east.'},
  {platforms: [{left:-7.3,right:-4.8,y:1.15},{left:-3.6,right:-.8,y:2.25},{left:.3,right:2.8,y:1.25},{left:4.0,right:7.4,y:2.1}], breakable:{x:6.7,y:1.2,width:.85,optionalReward:'warden sigil'}, hazards:[{left:-.6,right:.35,kind:'last tide'}], story:'A final relic waits behind the cracked stone near the lift.'}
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
const labProgress = {...routeProgress(),visited: Array.from({length: CAMPAIGN_ROOMS.length}, (_, index) => index === 0), shards: 0, collectedShards: Array.from({length: CAMPAIGN_ROOMS.length}, () => false), brokenWalls: Array.from({length: CAMPAIGN_ROOMS.length}, () => false), optionalRewards: Array.from({length: CAMPAIGN_ROOMS.length}, () => false), echoStep: false, bellFound: false, bellRung: false, liftOpen: false, memory: false, thornMantle:false, bossDefeated: false};
let simCore;
const keys = new Set();
let touchPad;
function releaseInputs() {
  keys.clear();
  touchPad?.reset();
}

// Use the same availability check for the prompt and the actual transition.
function availablePassage() {
  if (!heroState.grounded) return '';
  const portal=crossing(roomIndex,labProgress,heroState,sideRoom);
  if (portal || sideRoom) return portal?.label || '';
  if (roomIndex === 8 && labProgress.liftOpen && Math.abs(heroState.x - 7.25) < 1.35) return 'e';
  if (Math.abs(heroState.x) <= 6.2) return '';
  const room = currentRoom();
  return room.up != null ? 'w' : room.down != null ? 's' : '';
}

function updateTouchControls() {
  touchPad?.show(!saveLocked && !saveError.open && !depthMapOpen && !victoryOverlayOpen && !inVision(), availablePassage(),sword.cooldown>0 && !sword.guard);
}

const heroState = {x: -1.2, y: 0, vx: 0, vy: 0, grounded: true, onBalcony: false, platformY: 0, jumpsUsed: 0, face: 1, dash: 0, dashInvuln: 0, dashCooldown: 0, attack: 0, attackCooldown: 0, hitCooldown: 0, maxHp: 3, hp: 3, jumpPhase: 'idle', gripTicks: 0, gripSecure: false};
resetTravel(heroState);
function earnedMaxHp() {
  return 3 + labProgress.collectedShards.filter(Boolean).length + labProgress.optionalRewards.filter(Boolean).length;
}
const clock = new THREE.Clock();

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

function currentRoom() { return sideRoom || CAMPAIGN_ROOMS[roomIndex] || CAMPAIGN_ROOMS[0]; }
function gapAt(x) { return roomGaps.find(gap => x >= gap.left && x <= gap.right); }

function createCampaignId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return `vanta-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

function parseCampaignSave(raw, legacy = false) {
  return parseCheckpoint(raw,CAMPAIGN_ROOMS,ROOM_DESIGNS,legacy);
}

const saveError = document.querySelector('#save-error');
let pendingStart, pendingVision, pendingRepair;

function warnSave(message) {
  releaseInputs();
  status.textContent = 'PROGRESS NOT SAVED // RETRY SAVE';
  saveError.querySelector('p').textContent = message;
  if (!saveError.open) saveError.showModal();
  updateTouchControls();
  return false;
}

function storageWarning(error) {
  return warnSave(error?.name === 'QuotaExceededError'
    ? 'Browser storage is full. Free some space without clearing this game’s site data, then retry. This descent is paused until you decide.'
    : 'The browser could not store this checkpoint. Allow site storage and retry before closing this tab.');
}

saveError.oncancel = event=>event.preventDefault();
document.querySelector('#save-retry').onclick = () => {
  if (!saveCampaign()) return;
  saveError.close();
  status.textContent = 'CHECKPOINT SAVED';
  clock.getDelta();
  if (pendingVision != null) {
    const training = pendingVision;
    pendingVision = null;
    watch(training);
  }
  updateTouchControls();
  if (manualTicks) window.__vantaTest.publishState();
};

function readCampaignSave() {
  pendingMigration = false;
  const readPair = (primaryKey, backupKey) => {
    const primaryRaw = localStorage.getItem(primaryKey);
    const backupRaw = localStorage.getItem(backupKey);
    const primary = parseCampaignSave(primaryRaw);
    const backup = parseCampaignSave(backupRaw);
    const saved = chooseCheckpoint(primary,backup);
    if (saved && saved === backup) {
      // Copy from a validated source. Never swap damaged bytes into the backup.
      try { localStorage.setItem(primaryKey,backupRaw); }
      catch (error) { pendingRepair = error; }
    }
    return {primaryRaw,backupRaw,primary,backup,saved};
  };
  const current = readPair(SAVE_KEY,BACKUP_SAVE_KEY);
  if (current.saved || current.primary || current.backup) return current.saved;
  const previous = readPair(PREVIOUS_SAVE_KEY,PREVIOUS_BACKUP_SAVE_KEY);
  if (previous.saved || previous.primary || previous.backup) {
    pendingMigration = Boolean(previous.saved);
    return previous.saved;
  }
  return parseCampaignSave(localStorage.getItem(LEGACY_SAVE_KEY),true);
}

function saveCampaign() {
  if (saveLocked) return false;
  try {
    const primaryRaw = localStorage.getItem(SAVE_KEY);
    const backupRaw = localStorage.getItem(BACKUP_SAVE_KEY);
    const current = parseCampaignSave(primaryRaw);
    const backup = parseCampaignSave(backupRaw);
    // A confirmed restart replaces the previous descent only after the first
    // new checkpoint fits. A retry must also respect a different tab's work.
    if (pendingStart) {
      pendingStart.snapshot ??= {primaryRaw,backupRaw};
      if (pendingStart.snapshot.primaryRaw !== primaryRaw || pendingStart.snapshot.backupRaw !== backupRaw) {
        return warnSave('A different tab changed this descent. Return to the title and use Continue to keep its checkpoint.');
      }
    }
    const previous = pendingStart ? null : chooseCheckpoint(current,backup);
    // Re-read storage at the write, even when a background tab missed the
    // storage event. Room numbers cannot order checkpoints during backtracking.
    if (!pendingStart && !previous && (primaryRaw !== null || backupRaw !== null) &&
        !(saveRevision === 0 && !current && !backup && campaignId?.startsWith('legacy-'))) return warnSave('Your saved copies conflict or could not be read. Restore a valid copy and retry.');
    if (previous && previous.revision > saveRevision) {
      return warnSave('Another tab saved newer progress. Use Continue from the title to load it.');
    }
    if (!campaignId) campaignId = previous?.campaignId || createCampaignId();
    if (previous?.campaignId && previous.campaignId !== campaignId) return warnSave('Another descent has replaced this one. Return to the title to load it.');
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
        // Continue just outside the optional fight, on safe ground.
        x: sideRoom ? sideRoom.doors[roomIndex] : heroState.x,
        y: sideRoom ? 0 : heroState.y,
        hp: heroState.hp,
        maxHp: Math.max(heroState.maxHp, 3 + mergedShards + mergedOptionalRewards.filter(Boolean).length, Number(previous?.hero?.maxHp) || 3)
      },
      roomSealBroken: roomSealBroken.map((broken, index) => Boolean(broken || previous?.roomSealBroken?.[index])),
      progress: {
        ...labProgress,
        ...Object.fromEntries(permanent.map(key=>[key,mergeFlags(labProgress[key],previousProgress[key])])),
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
        thornMantle: mergeFlags(labProgress.thornMantle,previousProgress.thornMantle),
        bossDefeated: mergeFlags(labProgress.bossDefeated, previousProgress.bossDefeated)
      },
      depthComplete: mergeFlags(depthComplete, previous?.depthComplete),
      timestamp: Date.now()
    };
    if (!validCheckpoint(record,CAMPAIGN_ROOMS,ROOM_DESIGNS) || !preservesProgress(record,previous)) {
      return warnSave('This checkpoint could not be validated. Your previous save is unchanged.');
    }
    const rotating = previous && previous === current;
    const primary = JSON.stringify(record);
    if (rotating) localStorage.setItem(BACKUP_SAVE_KEY,primaryRaw);
    try { localStorage.setItem(SAVE_KEY,primary); }
    catch (error) {
      if (rotating && localStorage.getItem(SAVE_KEY)===primaryRaw && localStorage.getItem(BACKUP_SAVE_KEY)===primaryRaw) {
        if (backupRaw == null) localStorage.removeItem(BACKUP_SAVE_KEY);
        else localStorage.setItem(BACKUP_SAVE_KEY,backupRaw);
      }
      throw error;
    }
    if (pendingStart) {
      pendingStart = null;
      localStorage.removeItem(BACKUP_SAVE_KEY);
      localStorage.removeItem(LEGACY_SAVE_KEY);
    }
    lastCheckpoint = {primary, backup: localStorage.getItem(BACKUP_SAVE_KEY), record};
    saveRevision = nextRevision;
    return true;
  } catch (error) { return storageWarning(error); }
}

// Background renderers can briefly read an old localStorage snapshot. If two
// writes race, keep the higher revision, or the first writer of a tied revision.
// Never repair a different campaign, a deleted save or a later replacement.
window.addEventListener('storage', event => {
  if (event.key !== SAVE_KEY || saveLocked || !lastCheckpoint) return;
  const incoming = parseCampaignSave(event.newValue);
  if (!incoming || incoming.campaignId !== campaignId) return;
  const {primary, backup, record} = lastCheckpoint;
  if (incoming.revision > record.revision ||
      (incoming.revision === record.revision && (incoming.timestamp < record.timestamp ||
       (incoming.timestamp === record.timestamp && event.newValue <= primary)))) {
    lastCheckpoint = null;
    return;
  }
  if (event.newValue === primary || localStorage.getItem(SAVE_KEY) !== event.newValue) return;
  try {
    // Never restore an invalid or regressive snapshot over a good copy.
    const stored = parseCampaignSave(localStorage.getItem(BACKUP_SAVE_KEY));
    if (stored?.campaignId === campaignId && !preservesProgress(record,stored)) return;
    const candidate = parseCampaignSave(backup);
    if (candidate && preservesProgress(record,candidate) && preservesProgress(candidate,stored)) {
      localStorage.setItem(BACKUP_SAVE_KEY,backup);
    }
    localStorage.setItem(SAVE_KEY, primary);
  } catch (error) { storageWarning(error); }
});

function loadCampaign() {
  try {
    const saved = readCampaignSave();
    if (!saved || !Array.isArray(saved.roomSealBroken) || !saved.progress) return false;
    sideRoom = null;
    Object.assign(sword,swordplay());
    Object.assign(heroState,{attack:0,attackCooldown:0,hitCooldown:0,dash:0,dashCooldown:0,dashInvuln:0,jumpsUsed:0});
    hurtTimer = attackElapsed = landingPulse = recoveryTimer = 0;
    attackTrail.visible = attackCanDamage = false;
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
    Object.assign(labProgress,routeProgress(saved.progress), {
      shards: labProgress.collectedShards.filter(Boolean).length,
      echoStep: Boolean(saved.progress.echoStep), bellFound: Boolean(saved.progress.bellFound),
      bellRung: Boolean(saved.progress.bellRung), liftOpen: Boolean(saved.progress.liftOpen),
      thornMantle: Boolean(saved.progress.thornMantle),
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
    if (child.userData.sharedArt) {
      child.material.dispose();
      return;
    }
    child.geometry?.dispose?.();
    const materials = child.material ? (Array.isArray(child.material) ? child.material : [child.material]) : [];
    materials.forEach(entry => {
      Object.values(entry).forEach(value => value?.isTexture && !value.userData.shared && value.dispose?.());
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
  const gripSocket = new THREE.Group();
  gripSocket.position.set(.86, 1.55, -.25);
  blade.rotation.z = -.55;
  gripSocket.add(blade);
  group.add(gripSocket);
  group.userData.sockets = {grip: gripSocket};
  group.userData.parts = {torso, mantle, helm, leftLeg, rightLeg, leftArm, rightArm, cape, shard};
  group.position.set(-1.2, 0, .2);
  return group;
}

async function loadPilgrimAsset(fallback) {
  const loader = new GLTFLoader();
  const response = await fetch('assets/models/pilgrim.glb');
  if (!response.ok) throw new Error('Failed to load Pilgrim rig (' + response.status + ')');
  const gltf = await loader.parseAsync(await response.arrayBuffer(), 'assets/models/');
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

function makeEnemy(type, startX) {
  // Keep the feet of each patrol on one continuous bank, including lunges.
  let west=-8.25,east=8.25;
  for (const {left,right} of roomGaps) {
    if (startX >= left-.6 && startX <= right+.6) {
      startX = startX < (left+right)/2 ? left-1.2 : right+1.2;
    }
    if (startX < left) east = Math.min(east,left-.55);
    else west = Math.max(west,right+.55);
  }
  const group = new THREE.Group();
  const boss = type === 'warden';
  const cantor = type === 'cantor';
  const keeper=Boolean(sideRoom?.foe);
  const smith=type==='smith', harrier=type==='harrier';
  const maxHp = smith ? 8 : harrier ? 7 : cantor ? 10 : boss ? 12 : type === 'sentinel' ? 4 : 3;
  const height = smith ? 3.55 : harrier ? 3.2 : cantor ? 3.45 : boss ? 3.85 : type === 'sentinel' ? 2.55 : 2.4;
  const skin = smith ? 'warden' : harrier || cantor ? 'sentinel' : type;
  const visual = createCharacter(skin,height,4);
  if (harrier) {
    const halo = paint(group,'seal',0,2.25,{width:3.8,z:-.56,color:0x8aaeff,order:1});
    glow(halo,0x7ebcff,4.2,0,.9,3);
  }
  if (cantor) {
    const halo = paint(group,'seal',0,2.65,{width:3.5,z:-.55,color:0x7ae7ba,order:2});
    glow(halo,0x43ffd9,5,0,.68,3);
  }
  visual.position.set(0, 0, 0);
  group.add(visual);
  const bar = new THREE.Group();
  const width = boss || keeper ? 2.4 : 1.45;
  box(bar, [width + .08, .1, .04], [0, 0, 0], material(0x130d1b));
  const color = cantor ? palette.cyan : boss ? palette.gold : palette.pink;
  const fill = box(bar, [width, .055, .045], [0, 0, .03], material(color, color, .8));
  bar.position.set(0, height + (boss ? 1.05 : .22), .25);
  bar.visible = boss;
  group.add(bar);
  group.position.set(startX, 0, .48);
  group.userData = {
    type, skin, boss, cantor, keeper, stagger:0, hp: maxHp, maxHp, bar, fill, visual, hit: 0, cooldown: boss ? .8 : 0,
    pattern: 0, counterWindow: 0, counterPromptDelay: 0, counterPrompted: false,
    west, east, patrol: startX, spawnId: boss ? 'warden-arena' : `${type}-room-${roomIndex}`,
    state: 'rest', stateTime: 0, attackDirection: 1, testStationary: false
  };
  return group;
}

function updateCharacterArt() {
  const bracing = heroState.grounded && !heroState.attack && !hurtTimer &&
    (turnTimer>.07 || (landingPulse>0 && landingPulse<.055) || recoveryTimer>0);
  const pose = sword.guard || bracing ? 'ready' : pilgrimPose({
    hurt: hurtTimer > 0, attacking: heroState.attack > 0, phase: attackElapsed / .42,
    airborne: !heroState.grounded || heroState.dash > 0, landing: landingPulse > 0,
    walking: Math.abs(heroState.vx) > .45, strideDistance, time: simulationTime, turning: turnTimer > 0
  });
  setPose(pilgrimArt, pose, heroState.face);
  // The GLB supplies the attack sockets. The artwork already includes the sword.
  hero.visible = !pilgrimArt.visible;
  pilgrimArt.position.set(heroState.x, heroState.y, .48);
  pilgrimArt.material.color.setHex(hurtTimer > 0 ? 0xff958c : sword.flash || heroState.galeTime ? 0x92ffed : 0xffffff);
  guardArc.visible = Boolean(sword.guard || sword.flash);
  if (guardArc.visible) {
    const wave = sword.flash ? 1-sword.flash/.3 : 0;
    guardArc.position.set(heroState.x,heroState.y+1.28,.56);
    guardArc.scale.set(heroState.face*(1.18+wave*1.2),1.45+wave,1);
    guardArc.material.opacity = sword.guard ? .86 : 1-wave;
    guardArc.material.color.setHex(sword.flash ? 0x68ffff : 0xfff4dc);
  }
  for (const foe of enemies) {
    const {type, state, visual, hit, hp, maxHp, boss, cooldown, counterWindow, attackDirection} = foe.userData;
    const direction = state === 'lunge' || state === 'windup' ? attackDirection : Math.sign(heroState.x - foe.position.x) || 1;
    let pose = foe.userData.skin;
    if (pose === 'sentinel' && (state === 'windup' || (state === 'recovery' && foe.userData.stateTime > .34))) pose = 'casting';
    if ((boss && (cooldown < .36 || counterWindow > .56)) || (type==='smith' && state==='windup')) pose = 'raised';
    setPose(visual, pose, direction);
    visual.material.color.setHex(hit > 0 ? 0xff9786 : foe.userData.stagger ? 0x71ffeb : state === 'windup' ? 0xffcb7f : foe.userData.cantor ? 0x91ffcf : type==='smith' ? 0xffb477 : type==='harrier' ? 0x9bcfff : 0xffffff);
    visual.rotation.z = state === 'windup' ? direction * .04 : state === 'lunge' ? -direction * .07 : 0;
    foe.userData.bar.visible = boss || foe.userData.keeper || hp < maxHp;
  }
}

function makeRoomSeal() {
  const group = new THREE.Group();
  const core = paint(group,'seal',0,0,{width:1.95,z:0,order:3});
  group.position.set(5.2, 2.2, .48);
  group.userData = {kind:'seal', hp:2, maxHp:2, hit:0, core, light:glow(group,0xffae49,2.7,0,.72,3)};
  return group;
}

function makeEchoClapper() {
  const relic = new THREE.Group();
  const fork = box(relic, [.12, .8, .12], [0, 0, 0], material(0xb98445, palette.gold, .5));
  const tineL = box(relic, [.08, .34, .08], [-.18, -.35, 0], material(0xffd36e, palette.gold, .8)); tineL.rotation.z = -.3;
  const tineR = box(relic, [.08, .34, .08], [.18, -.35, 0], material(0xffd36e, palette.gold, .8)); tineR.rotation.z = .3;
  relic.add(fork, tineL, tineR);
  relic.position.set(3.55, .62, .1);
  glow(relic,0xffd67a,2.4);
  relic.userData.spin = 0;
  return relic;
}

function makeMemoryShard() {
  const relic = new THREE.Group();
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(.28, 1), material(palette.gold, palette.gold, 1.6));
  const halo = new THREE.Mesh(new THREE.TorusGeometry(.48, .025, 6, 24), material(palette.cyan, palette.cyan, 1.2));
  halo.rotation.x = Math.PI / 2; relic.add(core, halo);
  glow(relic,0xffbf62,1.85);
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

function updateScore() {
  const region = inVision() ? 'opening' : currentRoom().theme;
  scoreMode((sideRoom ? Boolean(sideRoom.foe && !labProgress[sideRoom.reward]) : roomIndex === 21 && !labProgress.bossDefeated) && !inVision(), depthMapOpen && !inVision(), region);
}

function setGuide(page) {
  releaseInputs();
  depthMapOpen = Boolean(page);
  if (page) openGuide(page, CAMPAIGN_ROOMS, ROOM_DESIGNS, roomIndex, labProgress, roomSealBroken, depthComplete, () => setGuide(null),sideRoom);
  else closeGuide();
  updateTouchControls();
  updateScore();
  clock.getDelta();
}

function watch(training, replay = false) {
  if (replayTrace && training) {
    releaseInputs();
    return;
  }
  if (saveError.open) { pendingVision = training; return; }
  if (replay) closeGuide();
  releaseInputs();
  showVision(renderer, disposeObject3D, simCore, training, () => {
    clock.getDelta();
    releaseInputs();
    if (replay) setGuide('journal');
    else {
      updateTouchControls();
      updateScore();
    }
  });
  updateTouchControls();
  updateScore();
}

function markJump(parent, gap) {
  const path = new THREE.Group();
  const start = gap.left - .55;
  const mark = glow(path,0xffb84b,1.75,.08,.96,4);
  mark.scale.y = .45;
  mark.position.x = start;
  // Sample the actual running jump parabola (4.2 horizontal, 6.4 launch).
  for (let i=0; i<=14; i++) {
    const t = .8*i/14;
    const point = glow(path,0xffce67,i ? .32 : .6,.13+LEAP*t+GRAVITY*t*t/2,.98,4);
    point.position.x = start + RUN*t;
  }
  parent.add(path);
  parent.userData.jumpPath = path;
}

function clearRoomEnemies() {
  enemies.splice(0).forEach(disposeObject3D);
  projectiles.splice(0).forEach(shot => disposeObject3D(shot.mesh));
}

function spawnRoomEnemies(index) {
  clearRoomEnemies();
  if (sideRoom) {
    if (sideRoom.foe && !labProgress[sideRoom.reward]) {
      enemy = makeEnemy(sideRoom.foe,2.1);
      enemies.push(enemy);
      scene.add(enemy);
    }
    return;
  }
  const room = CAMPAIGN_ROOMS[index];
  if (!room || room.reward === 'movement' || room.layout === 'dawn') return;
  if (room.boss) {
    if (labProgress.bossDefeated) return;
    enemy = makeEnemy('warden', 3.2);
    enemies.push(enemy); scene.add(enemy);
    return;
  }
  if (['floodline', 'choir'].includes(room.theme) && index % 2 === 0) {
    enemy = makeEnemy('walker', 2.6);
    enemies.push(enemy); scene.add(enemy);
  }
  if (['reservoir', 'sunken'].includes(room.theme) && index % 2 === 1) {
    const sentinel = makeEnemy('sentinel', 4.4);
    enemies.push(sentinel); scene.add(sentinel);
  }
  if (room.layout === 'arena') {
    enemy = makeEnemy('warden', 3.2);
    enemies.push(enemy); scene.add(enemy);
  }
}

function moveToRoom(target, spawnX = -8.3, reason = 'DESCENT CONTINUES', area = null) {
  if (saveLocked || saveError.open) return false;
  const destination = CAMPAIGN_ROOMS[target];
  if (!destination) return false;
  sideRoom = area;
  roomIndex = destination.id;
  Object.assign(sword,swordplay());
  waitingAfterFall = false;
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
  sideRoom = null;
  Object.assign(sword,swordplay());
  pendingStart = {};
  campaignId = createCampaignId();
  saveRevision = 0;
  saveLocked = false;
  lastCheckpoint = null;
  waitingAfterFall = false;
  deathCount = 0;
  attackCount = 0;
  roomEntrySide = 'left';
  lastSafeFooting = {x: -1.2, y: 0};
  roomSealBroken.fill(false);
  labProgress.visited.fill(false); labProgress.visited[0] = true;
  labProgress.collectedShards.fill(false);
  labProgress.brokenWalls.fill(false);
  labProgress.optionalRewards.fill(false);
  Object.assign(labProgress,routeProgress(), {shards: 0, echoStep: false, bellFound: false, bellRung: false, liftOpen: false, memory: false, thornMantle:false, bossDefeated: false});
  depthComplete = false;
  victoryOverlayOpen = false;
  depthMapOpen = false;
  roomIndex = 0;
  Object.assign(heroState, {x: -1.2, y: 0, vx: 0, vy: 0, grounded: true, onBalcony: false, platformY: 0, jumpsUsed: 0, face: 1, dash: 0, dashInvuln: 0, dashCooldown: 0, attack: 0, attackCooldown: 0, hitCooldown: 0, maxHp: 3, hp: 3, jumpPhase: 'idle', gripTicks: 0, gripSecure: false});
  document.querySelector('#depth-map')?.classList.add('hidden');
  document.querySelector('#depth-victory')?.classList.add('hidden');
  if (scene) buildRoom(0);
  status.textContent = touchPad ? 'TAP MAP FOR GOALS AND HELP' : 'M   ·   MAP AND JOURNAL     /     F1   ·   HELP';
  updateScore();
}

function buildRoom(index) {
  const room = sideRoom ? {...sideRoom,id:index} : CAMPAIGN_ROOMS[index] || CAMPAIGN_ROOMS[0];
  if (sideRoom) labProgress[sideRoom.key+'Visited']=true;
  ascent=sideRoom ? null : highRoute(index);
  resetTravel(heroState);
  travelMode='';
  roomIndex = room.id;
  mantle?.reset();
  landingPulse = strideDistance = 0;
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
  cameraNeedsSnap = true;
  const tint = regionTint(room);
  roomLight.color.setHex(tint.light);
  roomLight.intensity = tint.intensity;
  scene.fog.color.setHex(tint.background);
  dressRoom(roomDecor, room, roomSealBroken[index],labProgress);
  chapelDoor = null;
  if (index === 4) {
    chapelDoor = gateAt(-7.7,Boolean(sideRoom) || labProgress.brokenWalls[4]);
    chapelDoor.userData.light.material.color.setHex(0x77ffcd);
    roomDecor.add(chapelDoor);
  }
  const restored = !sideRoom && labProgress.drained && drains.includes(index);
  const design = sideRoom ? {} : ROOM_DESIGNS[index] || ROOM_DESIGNS[0];
  const gaps = sideRoom?.key==='span' ? [skyGap] : sideRoom || restored ? [] : ROOM_GAPS[index];
  roomGaps = gaps.map(gap => ({
    ...gap,
    crossed: heroState.x > gap.right
  }));
  addFloor(roomDecor, roomGaps);
  if (index < 2 && roomGaps.length) markJump(roomDecor,roomGaps[0]);
  buildRouteArt(roomDecor,index,sideRoom,labProgress,ascent,restored,ROOM_GAPS[index]);
  const collapsePlatforms = design.collapse || [];
  const permanentPlatforms = (design.platforms || []).filter(platform => !collapsePlatforms.some(collapse =>
    Math.abs(collapse.y - platform.y) < .05 && collapse.left === platform.left && collapse.right === platform.right
  ));
  roomPlatforms = [...permanentPlatforms, ...(design.moving || []), ...collapsePlatforms].map(platform => ({
    ...platform, baseLeft: platform.left, baseRight: platform.right, active: true, collapseTimer: 0
  }));
  if (ascent) roomPlatforms.push({...ascent.ledge,active:true,collapseTimer:0});
  roomPlatforms.forEach(platform => {
    platform.mesh = addLedge(roomDecor, platform);
  });
  roomHazards = (restored ? [] : design.hazards || []).map(hazard => {
    addHazard(roomDecor, hazard, roomGaps);
    return {...hazard};
  });
  if (design.breakable && !labProgress.brokenWalls[index]) {
    const wall = design.breakable;
    if (gapAt(wall.x)) {
      // The Echo Vault's suspended wall can be struck from the lip of the gap.
      for (const dx of [-.28,.28]) {
        for (let y=1.47; y<10; y+=1.76) paint(roomDecor,'lamp',wall.x+dx,y,
          {height:1.79,anchor:0,crop:[648,42,684,309],color:0xc4b5a6});
      }
    }
    const mesh = paint(roomDecor,'wall',wall.x,.95,{height:1.95,order:3});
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
    bellAssembly.userData.light.material.opacity = 1;
  }
  if (eastGrille) disposeObject3D(eastGrille);
  eastGrille = null;
  if (liftShaft) disposeObject3D(liftShaft);
  liftShaft = null;
  if (room.id === 8) {
    eastGrille = gateAt(7.25, !labProgress.liftOpen);
    eastGrille.userData.light.visible = false;
    scene.add(eastGrille);
    liftShaft = gateAt(7.25, labProgress.liftOpen);
    scene.add(liftShaft);
  }
  if (echoClapper) disposeObject3D(echoClapper);
  echoClapper = null;
  if (room.id === 17 && roomSealBroken[17] && !labProgress.echoStep) { echoClapper = makeEchoClapper(); scene.add(echoClapper); }
  if (memoryShard) disposeObject3D(memoryShard);
  memoryShard = null;
  if (SHARD_ROOMS.includes(room.id) && !labProgress.collectedShards[room.id]) {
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
  passageGate = room.id === 20 ? gateAt(8.25, roomSealBroken[index]) : null;
  if (passageGate) scene.add(passageGate);
  if (scene) spawnRoomEnemies(index);
  status.textContent = room.sealed && !roomSealBroken[index] ? 'SLASH THE ECHO SEAL TO OPEN THE GATE' : roomLabel;
  document.querySelector('.depth-hud span').textContent = room.region;
  document.querySelector('.depth-hud strong').textContent = room.name.toLowerCase();
  updateScore();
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
  glow(mesh,color,1.8,1,.75,6);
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
  applyImpact(target,strikeDamage(sword,heroState,target.userData));
  heroState.x = THREE.MathUtils.clamp(heroState.x - heroState.face * .08, -8.8, 8.8);
  return true;
}

function applyImpact(target,damage) {
  target.userData.hp = Math.max(0,target.userData.hp-damage);
  effect(!target.userData.hp && target.userData.kind ? 'break' : 'hit');
  target.userData.hit = .24;
  if (target.userData.kind === 'wall') {
    target.material.color.setHex(0xff8f75);
  } else if (target.userData.fill) {
    target.userData.fill.scale.x = Math.max(0.01, target.userData.hp / target.userData.maxHp);
    target.userData.fill.position.x = -target.userData.fill.geometry.parameters.width * .5 * (1 - target.userData.hp / target.userData.maxHp);
  } else {
    target.userData.core.material.color.setHex(0xffb585);
  }
  if (target.userData.hp <= 0) {
    target.visible = false;
    if (target.userData.kind === 'wall') {
      labProgress.brokenWalls[roomIndex] = true;
      if (chapelDoor) chapelDoor.visible = true;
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
    if (target.userData.keeper) {
      labProgress[sideRoom.reward] = true;
      if (sideRoom===chambers.chapel) lightGrove(roomDecor);
      heroState.hp = heroState.maxHp;
      updateScore();
      effect('bell');
      saveCampaign();
    }
    if (target.userData.boss) {
      labProgress.bossDefeated = true;
      updateScore();
      effect('bell');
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
      status.textContent = 'PUMP SEAL BROKEN // WATER DROPS / CLAPPER EXPOSED';
    }
    if (roomIndex === 20) {
      if (passageGate) passageGate.visible = true;
      status.textContent = 'PASSAGE REVEALED // ENTER THE SUNKEN GATE';
    }
    saveCampaign();
  }
  emitImpactBurst(target.position, target.userData.kind === 'seal' ? palette.gold : target.userData.kind === 'wall' ? palette.pink : palette.cyan);
  if (target.userData.keeper && target.userData.hp <= 0) status.textContent = sideRoom.item.toUpperCase()+' ACQUIRED // WEST ARCH TO RETURN';
  else if (target.userData.kind === 'wall' && target.userData.hp <= 0) status.textContent = `${label} BROKEN // HIDDEN CHAMBER OPEN`;
  else if (target.userData.hp) status.textContent = `${label} HIT // ${target.userData.hp} VITALITY REMAINING`;
  else if (target.userData.kind !== 'seal') status.textContent = `${label} DEFEATED // ROOM CLEAR`;
  else if (roomIndex === 17) status.textContent = 'PUMP SEAL BROKEN // WATER DROPS / CLAPPER EXPOSED';
  else if (roomIndex !== 20) status.textContent = `${label} BROKEN // PASSAGE REVEALED`;
}

function tryParry(sourceX,foe) {
  if (!parry(sword,heroState,sourceX,foe?.userData,labProgress.thornMantle)) return false;
  effect('echo');
  emitImpactBurst(hero.position,palette.gold);
  const counter = counterReadiness(foe);
  status.textContent = counter === 'ready'
    ? 'PARRY // COUNTER NOW'
    : counter === 'face'
      ? 'PARRY SUCCESS // FACE THE FOE'
      : 'PARRY SUCCESS // CLOSE THE DISTANCE';
  return true;
}

function counterReadiness(foe) {
  if (!foe) return 'far';
  const dx = foe.position.x - heroState.x;
  if (Math.abs(dx) > 2.9) return 'far';
  if (Math.sign(dx) && Math.sign(dx) !== heroState.face) return 'face';
  if (heroState.attack > 0 || heroState.attackCooldown > 0 || hurtTimer > 0 || heroState.dash > 0) return 'busy';
  return 'ready';
}

function respawnLabHero(reason) {
  deathCount += 1;
  mantle.reset();
  landingPulse = strideDistance = 0;
  Object.assign(sword,swordplay());
  resetTravel(heroState);
  if (sideRoom?.foe && !labProgress[sideRoom.reward]) {
    spawnRoomEnemies(roomIndex);
    lastSafeFooting = {x:-6.8,y:0};
  }
  effect('fall');
  // Stay safe from incoming bolts while waiting for fresh input on the ledge.
  waitingAfterFall = heroState.y < -1.8;
  const warden = enemies.find(foe => foe.userData.boss);
  if (warden && !labProgress.bossDefeated) {
    warden.userData.hp = warden.userData.maxHp;
    warden.userData.cooldown = .8;
    warden.userData.stagger = 0;
    warden.userData.pattern = 0;
    warden.userData.counterWindow = 0;
    warden.userData.counterPromptDelay = 0;
    warden.userData.counterPrompted = false;
    warden.userData.stateTime = 0;
    warden.position.set(3.2, 0, .15);
    warden.visible = true;
    warden.userData.fill.scale.x = 1;
    warden.userData.fill.position.x = 0;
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
  heroState.dash = 0;
  heroState.dashInvuln = 0;
  heroState.dashCooldown = 0;
  heroState.jumpsUsed = 0;
  // A held direction must be released and pressed again after a fall.
  releaseInputs();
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
    gap.crossed = heroState.x > gap.right;
  });
  projectiles.splice(0).forEach(shot => disposeObject3D(shot.mesh));
  updateLabHealth();
  status.textContent = `${reason} // RESPAWNED AT ${roomEntrySide === 'right' ? 'EAST' : 'WEST'} SAFE FOOTING`;
  saveCampaign();
}

function addBolt(mesh) {
  mesh.material.transparent = true;
  mesh.material.depthTest = false;
  mesh.renderOrder = 6;
  glow(mesh,mesh.material.color,mesh.geometry.parameters.radius*10,0,.9,6);
  scene.add(mesh);
}

function keeperBolt(foe,direction,y,speed,groundWave) {
  const color=groundWave ? palette.pink : y>2 ? palette.cyan : palette.gold;
  const orb=new THREE.Mesh(new THREE.SphereGeometry(groundWave ? .22 : .14,12,10),material(color,color,1.55));
  orb.position.set(foe.position.x,y,.2);
  addBolt(orb);
  effect('bolt');
  projectiles.push({mesh:orb,vx:direction*speed,vy:0,gravity:0,life:4,spawnId:foe.userData.spawnId,groundWave});
}
function tellKeeper(message) {
  status.textContent=message;
  effect('warning');
}

function updateEnemyAI(dt, elapsed) {
  for (const foe of enemies) {
    if (!foe.visible || foe.userData.hp <= 0) continue;
    if (foe.userData.keeper && heroState.x < -6.2 && foe.userData.state==='rest' && !foe.userData.stagger) continue;
    if (foe.userData.stagger > 0) {
      foe.userData.stagger = Math.max(0,foe.userData.stagger-dt);
      foe.userData.hit = Math.max(0,foe.userData.hit-dt);
      if (foe.userData.boss) foe.userData.counterWindow = foe.userData.stagger;
      continue;
    }
    foe.userData.cooldown = Math.max(0, foe.userData.cooldown - dt);
    foe.userData.counterWindow = Math.max(0, (foe.userData.counterWindow || 0) - dt);
    foe.userData.counterPromptDelay = Math.max(0, (foe.userData.counterPromptDelay || 0) - dt);
    const dx = hero.position.x - foe.position.x;
    if (foe.userData.keeper && !foe.userData.cantor) {
      const hp = heroState.hp;
      keeperStep(foe,heroState,dt,elapsed,keeperBolt,tryParry,tellKeeper);
      if (heroState.hp<hp) hurtTimer=.18;
    } else if (foe.userData.type === 'warden') {
      const phase = foe.userData.hp <= 4 ? 3 : foe.userData.hp <= 8 ? 2 : 1;
      if (foe.userData.counterWindow > 0 && foe.userData.counterPromptDelay <= 0) {
        const readiness = counterReadiness(foe);
        const prompt = readiness === 'ready'
          ? 'WARDEN EXPOSED // COUNTER NOW'
          : readiness === 'face'
            ? 'WARDEN EXPOSED // FACE THE WARDEN'
            : 'WARDEN EXPOSED // CLOSE THE DISTANCE';
        if (!foe.userData.counterPrompted || !status.textContent.startsWith('WARDEN EXPOSED')) status.textContent = prompt;
        foe.userData.counterPrompted = true;
      } else if (foe.userData.counterWindow <= 0 && foe.userData.counterPrompted) {
        foe.userData.counterPrompted = false;
        if (status.textContent.startsWith('WARDEN EXPOSED')) status.textContent = 'WARDEN TIDE // RESET POSITION';
      }
      if (Math.abs(dx) > 2.1) foe.position.x += Math.sign(dx) * (1.3 + phase * .25) * dt;
      foe.position.x = THREE.MathUtils.clamp(foe.position.x, -5.4, 5.4);
      if (foe.userData.cooldown <= 0) {
        const direction = Math.sign(hero.position.x - foe.position.x) || 1;
        const pattern = foe.userData.pattern++ % (phase >= 3 ? 3 : 2);
        if (pattern === 0) {
          for (let shotIndex = 0; shotIndex < phase; shotIndex++) {
            const orb = new THREE.Mesh(new THREE.SphereGeometry(.14, 10, 10), material(shotIndex % 2 ? palette.gold : palette.pink, shotIndex % 2 ? palette.gold : palette.pink, 1.6));
            orb.position.set(foe.position.x, foe.position.y + 1.75, .1); addBolt(orb);
            projectiles.push({mesh: orb, vx: direction * 3.4, vy: (shotIndex - (phase - 1) / 2) * .7, gravity: 0, life: 3.2, spawnId: foe.userData.spawnId});
          }
          status.textContent = `WARDEN PHASE ${phase} // SURVIVE THE TIDE`;
        } else if (pattern === 1) {
          const wave = new THREE.Mesh(new THREE.SphereGeometry(.24, 12, 12), material(palette.pink, palette.pink, 1.9));
          wave.position.set(foe.position.x, .92, .1); addBolt(wave);
          projectiles.push({mesh: wave, vx: direction * 4.8, vy: 0, gravity: 0, life: 2.6, spawnId: foe.userData.spawnId, groundWave: true});
          status.textContent = 'TIDE SWEEP // JUMP OR DASH';
        } else {
          for (let shotIndex = 0; shotIndex < phase + 1; shotIndex++) {
            const rain = new THREE.Mesh(new THREE.SphereGeometry(.12, 10, 10), material(palette.gold, palette.gold, 1.8));
            rain.position.set(hero.position.x + (shotIndex - phase / 2) * 1.05, 4.9, .1); addBolt(rain);
            projectiles.push({mesh: rain, vx: direction * 1.2, vy: -.6, gravity: -8.5, life: 2.4, spawnId: foe.userData.spawnId});
          }
          status.textContent = 'TIDE RAIN // MOVE TO A SAFE LANE';
        }
        effect('warning');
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
      if (foe.userData.state === 'rest' && !foe.userData.testStationary && Math.abs(dx) < 6 && foe.userData.cooldown <= 0) {
        foe.userData.state = 'windup'; foe.userData.stateTime = .45; foe.userData.attackDirection = Math.sign(dx) || 1;
        status.textContent = 'WALKER WIND-UP // JUMP THE CROOK';
      } else if (foe.userData.state === 'windup') {
        foe.userData.stateTime -= dt;
        if (foe.userData.stateTime <= 0) { foe.userData.state = 'lunge'; foe.userData.stateTime = .18; status.textContent = 'WALKER CROOK LUNGE // JUMP CLEAR'; }
      } else if (foe.userData.state === 'lunge') {
        foe.position.x = THREE.MathUtils.clamp(foe.position.x+foe.userData.attackDirection*3.8*dt,foe.userData.west,foe.userData.east);
        foe.userData.stateTime -= dt;
        if (Math.abs(dx) < 1.25 && heroState.dashInvuln <= 0 && heroState.hitCooldown <= 0 && heroState.y < .55) {
          if (tryParry(foe.position.x,foe)) continue;
          heroState.x = THREE.MathUtils.clamp(heroState.x + Math.sign(dx) * .22, -8.8, 8.8); heroState.hp = Math.max(0, heroState.hp - 1); hurtTimer = .18; heroState.hitCooldown = .7; updateLabHealth(); status.textContent = `WALKER CROOK HIT // VITALITY ${heroState.hp}/${heroState.maxHp}`;
        }
        if (foe.userData.stateTime <= 0) { foe.userData.state = 'recovery'; foe.userData.stateTime = .55; status.textContent = 'WALKER RECOVERY // COUNTER NOW'; }
      } else if (foe.userData.state === 'recovery') {
        foe.userData.stateTime -= dt;
        if (foe.userData.stateTime <= 0) { foe.userData.state = 'rest'; foe.userData.cooldown = .7; status.textContent = 'WALKER REST // NEXT TELL ARMED'; }
      } else if (!foe.userData.testStationary) {
        foe.position.x = foe.userData.patrol + Math.sin(elapsed * .7 + foe.userData.patrol) * .55;
      }
    } else {
      foe.position.y = .18 + Math.sin(elapsed * 2.2 + foe.userData.patrol) * .12;
      const cantor = foe.userData.cantor;
      if (cantor && foe.userData.state === 'rest' && Math.abs(dx)>2.2) {
        foe.position.x += Math.sign(dx)*1.1*dt;
      }
      if (foe.userData.state === 'rest' && Math.abs(dx) < (cantor ? 15 : 8) && foe.userData.cooldown <= 0) {
        foe.userData.state = 'windup';
        foe.userData.stateTime = cantor && foe.userData.hp<=5 ? .42 : .65;
        foe.userData.attackDirection = Math.sign(dx) || 1;
        status.textContent = cantor ? (foe.userData.pattern%2 ? 'THORN WAVE // PREPARE TO JUMP' : 'BRIAR CANTOR // FACE THE GOLDEN BOLT') : 'SENTINEL PETALS OPEN // EVADE THE AIM';
      } else if (foe.userData.state === 'windup') {
        foe.userData.stateTime -= dt;
        if (foe.userData.stateTime <= 0) {
          effect('bolt');
          // The Cantor alternates a reflected bolt with a low thorn wave.
          const sweep = cantor && foe.userData.pattern++ % 2 === 1;
          const color = sweep ? palette.pink : palette.gold;
          const orb = new THREE.Mesh(new THREE.SphereGeometry(sweep ? .24 : .12, 12, 10),material(color,color,1.5));
          orb.position.set(foe.position.x, sweep ? .75 : foe.position.y + .88, .1);
          addBolt(orb);
          projectiles.push({mesh:orb,vx:(Math.sign(dx)||1)*(cantor ? sweep ? 5.8 : 4.25 : 3.2),
            vy:0,gravity:0,life:4,spawnId:foe.userData.spawnId,groundWave:sweep});
          foe.userData.state = 'recovery';
          foe.userData.stateTime = .5;
          foe.userData.cooldown = cantor ? 1.08 : 1.8;
          status.textContent = sweep ? 'THORN WAVE // JUMP CLEAR' : 'GOLDEN BOLT // PARRY TO RETURN';
        }
      } else if (foe.userData.state === 'recovery') {
        foe.userData.stateTime -= dt;
        if (foe.userData.stateTime <= 0) {
          foe.userData.state = 'rest';
          if (!cantor) status.textContent = 'SENTINEL REST // CENSER LOCKED';
        }
      }
    }

    if (!foe.userData.testStationary) foe.position.x = THREE.MathUtils.clamp(foe.position.x,foe.userData.west,foe.userData.east);
    foe.userData.hit = Math.max(0, foe.userData.hit - dt);
  }
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const shot = projectiles[i];
    shot.life -= dt;
    const point = shot.mesh.position;
    const source = enemies.find(foe=>foe.userData.spawnId===shot.spawnId);
    if (shot.reflected) {
      if (!source?.visible) shot.life = 0;
      else {
        const dx = source.position.x-point.x, dy = source.position.y + 1.4-point.y;
        const distance = Math.hypot(dx,dy);
        if (distance < .28) {
          applyImpact(source,2);
          shot.life = 0;
        } else {
          point.x += dx/distance * dt * 12;
          point.y += dy/distance * dt * 12;
        }
      }
    } else {
      point.x += shot.vx*dt;
      point.y += shot.vy*dt;
      shot.vy += shot.gravity*dt;
      if (source?.userData.keeper && !source.visible) shot.life = 0;
      else if (Math.abs(point.x-hero.position.x)<.35 && Math.abs(point.y-hero.position.y-1.3)<.72) {
        const blocked = !shot.groundWave && !shot.gravity && tryParry(point.x,source);
        if (blocked) {
          shot.life = 0;
          if (source?.visible && !source.userData.boss) {
            shot.reflected = true;
            shot.life = 2;
            shot.mesh.material.color.setHex(palette.cyan);
            shot.mesh.scale.setScalar(1.6);
          }
        } else {
          if (heroState.dashInvuln<=0 && heroState.hitCooldown<=0) {
            heroState.hp = Math.max(0,heroState.hp-1);
            hurtTimer = .18;
            updateLabHealth();
            status.textContent = 'ECHO BOLT HIT // VITALITY ' + heroState.hp + '/' + heroState.maxHp;
          }
          heroState.hitCooldown = .7;
          shot.life = 0;
        }
      }
    }
    if (shot.life <= 0 || shot.mesh.position.y < -.8 || shot.mesh.position.y > 7.5) { disposeObject3D(shot.mesh); projectiles.splice(i, 1); }
  }
}

function addParticles() {
  const count = 180;
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) { positions[i * 3] = (Math.random() - .5) * 21; positions[i * 3 + 1] = Math.random() * 9 - .2; positions[i * 3 + 2] = Math.random() * 4 - 3; }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const points = new THREE.Points(geometry, new THREE.PointsMaterial({color: 0xffe5ac, size: .043, transparent: true, opacity: .65, blending: THREE.AdditiveBlending}));
  points.renderOrder = 2;
  scene.add(points);
  return points;
}

let cameraNeedsSnap = true;
function renderWorld(dt) {
  mantle.draw(labProgress.thornMantle);
  const follow = THREE.MathUtils.clamp(1.98 - camera.aspect, touchPad ? .56 : .26, 1);
  const target = heroState.x * follow + pointerX * .3;
  camera.position.x = cameraNeedsSnap ? target : THREE.MathUtils.damp(camera.position.x,target,6,dt);
  // A dash or room transition must never move the player's feet off-screen.
  const halfWidth = (camera.position.z-.48) * Math.tan(camera.fov*Math.PI/360) * camera.aspect;
  const margin = Math.max(0, halfWidth - (touchPad ? Math.max(2.35,halfWidth*.56) : 1.95));
  camera.position.x = THREE.MathUtils.clamp(camera.position.x, heroState.x-margin, heroState.x+margin);
  const rise = Math.max(0,heroState.y-1.45);
  const cameraY = (touchPad ? 2.67 : 3.08) + rise*.87 - pointerY*.2;
  camera.position.y = cameraNeedsSnap ? cameraY : THREE.MathUtils.damp(camera.position.y,cameraY,9,dt);
  camera.rotation.set(0,0,0);
  cameraNeedsSnap = false;
  animateScenery(roomDecor,camera,simulationTime);
  animateRouteArt(roomDecor,simulationTime);
  renderer.render(scene,camera);
}

function resize() {
  if (!renderer || !camera) return;
  const width = root.clientWidth;
  const height = root.clientHeight;
  if (!width || !height) return;
  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  camera.fov = THREE.MathUtils.clamp(42 + (1.18-camera.aspect)*19,42,58);
  if (touchPad && camera.aspect < 1) {
    // Leave enough forward visibility to see the opposite side of a pit.
    const minFov = 2*Math.atan(3.8 / ((camera.position.z-.48)*camera.aspect)) * 180/Math.PI;
    camera.fov = Math.max(camera.fov, Math.min(77,minFov));
  }
  cameraNeedsSnap = true;
  camera.updateProjectionMatrix();
}

async function setup() {
  [simCore] = await Promise.all([loadVantaCore(), loadCharacterArt(), loadScenery()]);
  renderer = new THREE.WebGLRenderer({canvas, antialias: true, alpha: true, powerPreference: 'high-performance'});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.25;
  scene = new THREE.Scene();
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
  pilgrimArt = createCharacter('idle', 2.75, 5);
  mantle = createMantle(scene);
  guardArc = makeSlashArc();
  scene.add(guardArc);
  scene.add(pilgrimArt);
  updateCharacterArt();
  attackTrail = makeSlashArc();
  scene.add(attackTrail);
  updateLabHealth();
  spawnRoomEnemies(roomIndex);
  // A targeted late-room trial needs a coherent set of prerequisites too.
  function prepareRoom(index) {
    if (index < 18 || saveLocked || saveError.open) return;
    labProgress.visited[8] = labProgress.visited[17] = roomSealBroken[17] = true;
    labProgress.echoStep = labProgress.bellFound = labProgress.bellRung = true;
    labProgress.memory = labProgress.liftOpen = true;
    if (index >= 21) labProgress.visited[20] = roomSealBroken[20] = true;
    if (index >= 22) labProgress.visited[21] = labProgress.bossDefeated = true;
  }
  window.__prompt04EnterRoom = index => {
    const target = LEGACY_ROOM_ALIASES[index] ?? index;
    if (target < 0 || target >= CAMPAIGN_ROOMS.length) return false;
    prepareRoom(target);
    heroState.x = target === 0 ? -1.2 : -8.3;
    moveToRoom(target, heroState.x, 'TEST ROOM');
    return true;
  };
  window.__vantaEnterRoom = index => {
    if (index < 0 || index >= CAMPAIGN_ROOMS.length) return false;
    prepareRoom(index);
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
  if (testMode) {
    window.__vantaTest = {
      ...(manualTicks && {
        step(count = 1) {
          if (!Number.isInteger(count) || count < 0 || count > 36000) throw new RangeError('Invalid tick count');
          for (let i = 0; i < count && !saveLocked && !saveError.open && !depthMapOpen && !victoryOverlayOpen && !inVision() && !root.classList.contains('hidden'); i++) simulateTick();
          return window.__prompt03Metrics;
        },
        // Targeted trials share a page but never inherit inputs, cooldowns or progression.
        resetFixture({roomIndex, x, face, bellApproach = false}) {
          resetCampaign();
          releaseInputs();
          simulationTime = hurtTimer = recoveryTimer = landingPulse = attackElapsed = attackPulse = 0;
          attackHitTargets.clear();
          attackCanDamage = false;
          pilgrimMixer?.stopAllAction();
          pilgrimActionName = '';
          prepareRoom(roomIndex);
          if (bellApproach) {
            labProgress.visited[17] = roomSealBroken[17] = true;
            labProgress.echoStep = labProgress.bellFound = true;
          }
          moveToRoom(roomIndex, x, 'TEST ROOM');
          if (bellApproach) heroState.vx = -RUN;
          heroState.face = face;
          hero.position.set(x, 0, .2);
          publishState();
        },
        publishState,
        render: () => { resize(); renderWorld(0); },
        artBounds() {
          const bounds = mesh => {
            mesh.geometry.computeBoundingBox();
            const box = mesh.geometry.boundingBox.clone().applyMatrix4(mesh.matrixWorld);
            const lo = box.min.clone().project(camera), hi = box.max.clone().project(camera);
            return {left:box.min.x, right:box.max.x, top:box.max.y, z:box.max.z,
              onscreen:lo.x>=-1 && hi.x<=1 && lo.y>=-1 && hi.y<=1};
          };
          scene.updateMatrixWorld();
          return {
            hero:bounds(pilgrimArt), feet:pilgrimArt.position.toArray(), pose:pilgrimArt.name,
            art:pilgrimArt.material.map?.image.src, background:document.querySelector('.depth-landscape').style.backgroundImage,
            ledges:roomPlatforms.map(({left,right,y,mesh}) => ({left,right,y,bounds:bounds(mesh)})),
            floor:roomDecor.children.filter(m=>m.name==='bridge').map(bounds),
            arc:attackTrail.visible ? bounds(attackTrail) : null
          };
        }
      }),
      state: () => ({...window.__prompt03Metrics}),
      campaign: () => ({
        rooms: CAMPAIGN_ROOMS.map(({id, name, region, right, up, down, sealed, boss}) => ({id, name, region, right, up, down, sealed: Boolean(sealed), boss: Boolean(boss)})),
        gaps: ROOM_GAPS.map(gaps => gaps.map(({left, right, kind}) => ({left, right, kind})))
      }),
      saveBytes: () => ({
        primary: localStorage.getItem(SAVE_KEY),
        backup: localStorage.getItem(BACKUP_SAVE_KEY),
        legacy: localStorage.getItem(LEGACY_SAVE_KEY),
        previous: localStorage.getItem(PREVIOUS_SAVE_KEY),
        previousBackup: localStorage.getItem(PREVIOUS_BACKUP_SAVE_KEY)
      }),
      rendererInfo: () => ({
        memory: {...renderer.info.memory},
        render: {...renderer.info.render}
      })
    };
  }
  window.addEventListener('resize', resize);
  window.addEventListener('pointermove', event => {
    if (event.pointerType !== 'mouse') return;
    pointerX = event.clientX / window.innerWidth - .5;
    pointerY = event.clientY / window.innerHeight - .5;
  });
  window.addEventListener('keydown', event => {
    if (saveError.open || root.classList.contains('hidden')) return;
    const key = event.key.toLowerCase();
    if (['escape', 'f1', '?', 'i', ' ', 'arrowleft', 'arrowright', 'arrowup', 'arrowdown', 'a', 'd', 'w', 's', 'j', 'k', 'l', 'shift', 'm', 'e', '`'].includes(key)) event.preventDefault();
    if (event.repeat && (!keys.has(key) || [' ', 'j', 'k', 'l', 'shift', 'm', 'e'].includes(key))) return;
    press(key,true);
  });
  function press(key, keyboard = false) {
    if (saveLocked || saveError.open || victoryOverlayOpen || root.classList.contains('hidden')) return;
    if (inVision()) return;
    if (['m','escape','i','f1','?'].includes(key)) {
      setGuide(key === 'i' ? 'journal' : key === 'f1' || key === '?' ? 'about' : 'map');
      return;
    }
    if (key === '`') { document.querySelector('#depth-debug')?.classList.toggle('hidden'); return; }
    if (depthMapOpen) return;
    if (['escape', 'f1', '?', 'i', ' ', 'arrowleft', 'arrowright', 'arrowup', 'arrowdown', 'a', 'd', 'w', 's', 'j', 'k', 'l', 'shift', 'e'].includes(key)) waitingAfterFall = false;
    const portal=key==='e' && crossing(roomIndex,labProgress,heroState,sideRoom);
    if (portal) {
      if (portal.valve) {
        labProgress.drained=true;
        effect('bell');
        moveToRoom(12,6.4,'BASIN DRAINED // PUMP LIFT ONLINE');
      } else {
        effect('page');
        moveToRoom(portal.to,portal.at,portal.door?.title || portal.label.toUpperCase(),portal.door);
      }
      return;
    }
    if (key === 'e' && availablePassage() === 'e') {
      effect('bell');
      moveToRoom(20, -8.3, 'BELL LIFT // RISING TO THE SUNKEN SEAL');
      return;
    }
    const room = currentRoom();
    if ((key === 'w' || key === 'arrowup') && availablePassage() === 'w') {
      if (room.up === 21 && !roomSealBroken[20]) {
        status.textContent = 'WARDEN GATE SEALED // BREAK THE SUNKEN SEAL';
        return;
      }
      moveToRoom(room.up, -8.3, 'VERTICAL PASSAGE');
      return;
    }
    if ((key === 's' || key === 'arrowdown') && availablePassage() === 's') {
      moveToRoom(room.down, 8.3, 'VERTICAL RETURN');
      return;
    }
    if (key === 'k' && hurtTimer <= 0 && raiseGuard(sword,heroState)) effect('page');
    if (key === 'j' && !sword.guard && heroState.attackCooldown <= 0 && hurtTimer <= 0 && heroState.dash <= 0 && heroState.dashInvuln <= 0) {
      swing(sword);
      attackCount += 1;
      effect('slash');
      heroState.attack = .42;
      attackElapsed = 0;
      attackTrail.userData.reach = 0;
      attackCanDamage = true;
      attackMissReported = false;
      attackHitTargets.clear();
      bladeSample = bladeWorldEndpoints();
      heroState.attackCooldown = .55;
      attackPulse = .55;
    }
    if (key === ' ' || key === 'w' || key === 'arrowup') {
      if (heroState.climbing) {
        kickOff(heroState);
        effect('jump');
      } else if (heroState.grounded) { effect('jump'); heroState.vy = LEAP; heroState.grounded = false; heroState.onBalcony = false; heroState.jumpsUsed = 0; heroState.jumpPhase = 'Takeoff'; jumpPulse = 1; }
      else if (labProgress.echoStep && !heroState.galeTime && heroState.jumpsUsed < 1) { effect('echo'); heroState.vy = LEAP; heroState.jumpsUsed = 1; heroState.jumpPhase = 'Takeoff'; status.textContent = 'ECHO STEP // SECOND JUMP'; }
    }
    if ((key === 'l' || key === 'shift') && heroState.dash <= 0 && heroState.dashCooldown <= 0) {
      if (!heroState.grounded) {
        if (!labProgress.gale || heroState.airSpent || heroState.climbing || heroState.y<0) return;
        galeDash(heroState,movementAxis());
        effect('echo');
      } else {
        heroState.dash = .18;
        heroState.dashInvuln = .24;
        heroState.dashCooldown = 1.05;
      }
      effect('dash');
      sword.guard = 0;
      attackCanDamage = false;
    }
    if (keyboard) keys.add(key);
  }
  document.querySelector('#guide-open').onclick = () => press('m');
  document.querySelector('#replay-intro').onclick = () => watch(false,true);
  document.querySelector('#replay-step').onclick = () => watch(true,true);
  if (document.documentElement.classList.contains('touch-device')) {
    touchPad = bindTouchControls(press);
    updateTouchControls();
  }
  window.addEventListener('keyup', event => keys.delete(event.key.toLowerCase()));
  window.addEventListener('blur', releaseInputs);
  window.addEventListener('pagehide', releaseInputs);
  document.addEventListener('visibilitychange', () => {
    releaseInputs();
    if (document.hidden && touchPad && !depthMapOpen && !victoryOverlayOpen && !inVision() && !root.classList.contains('hidden')) press('m');
    clock.getDelta();
  });
  status.textContent = `A/D OR ARROWS MOVE • SPACE JUMP • J STRIKE • K PARRY • L DASH • ${pilgrimAssetStatus} • ${simCore.backend}`;
  initialized = true;
  resize();
  function publishState() {
    updateCharacterArt();
    updateTouchControls();
    const safeJump = roomIndex === 0 && heroState.x > 2.5 && heroState.x < roomGaps[0].left &&
      runningJump(simCore,heroState,roomGaps[0],roomHazards[0]);
    teach(roomIndex,labProgress,heroState,roomGaps[0],enemies[0],roomSeal,waitingAfterFall,availablePassage(),depthComplete,safeJump,sword,sideRoom);
    const path = roomDecor.userData.jumpPath;
    if (path) path.visible = learningGap(roomIndex,labProgress) && heroState.x < roomGaps[0].right;
    const gripPoint = new THREE.Vector3();
    const bladePoint = new THREE.Vector3();
    hero.userData.sockets?.grip?.getWorldPosition(gripPoint);
    blade?.getWorldPosition(bladePoint);
    const warden = enemies.find(foe => foe.userData.boss);
    window.__prompt03Metrics = {
      tick: Math.round(simulationTime / FIXED_DT),
      ...(manualTicks && {guard:sword.guard,parryFlash:sword.flash,combo:sword.combo,chain:sword.chain,inChapel:sideRoom===chambers.chapel,
        area:sideRoom?.key || null,hooks:labProgress.hooks,gale:labProgress.gale,drained:labProgress.drained,
        climbing:heroState.climbing,travelMode,passage:availablePassage(),
        gripTicks:heroState.gripTicks,gripSecure:heroState.gripSecure,
        thornMantle:labProgress.thornMantle,groveLit:roomDecor.userData.grove?.lit,foes:enemies.map(({userData:f,position})=>
          ({type:f.type,x:position.x,hp:f.hp,stagger:f.stagger,state:f.state}))}),
      vx: heroState.vx, vy: heroState.vy,
      onBalcony: heroState.onBalcony,
      hurtTimer, waitingAfterFall, attackCooldown: heroState.attackCooldown,
      bossDefeated: labProgress.bossDefeated,
      wardenX: warden?.position.x ?? null,
      ...(manualTicks && {shots: projectiles.map(({mesh, vx, vy}) => ({x: mesh.position.x, y: mesh.position.y, vx, vy}))}),
      counterWindow: warden?.userData.counterWindow ?? 0,
      liftOpen: labProgress.liftOpen,
      shards: labProgress.shards,
      ...(testMode && {
        heroPose: pilgrimArt.name,
        paintedHero: pilgrimArt.visible && !hero.visible,
        artX: pilgrimArt.position.x,
        enemyPoses: enemies.filter(foe => foe.visible).map(foe => foe.userData.visual.name)
      }),
      fixedStepHz: 120,
      simulationTime,
      controllerX: heroState.x,
      visualX: pilgrimArt.visible ? pilgrimArt.position.x : hero.position.x,
      controllerVisualDrift: Math.abs((pilgrimArt.visible ? pilgrimArt.position.x : hero.position.x) - heroState.x),
      weaponHandSeparation: gripPoint.distanceTo(bladePoint),
      roomIndex,
      roomCount: CAMPAIGN_ROOMS.length,
      roomEntrySide,
      lastSafeFooting: {...lastSafeFooting},
      deaths: deathCount,
      attacks: attackCount,
      saveRevision,
      backend: simCore?.backend || null,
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
  }

  function movementAxis() {
    return (keys.has('d') || keys.has('arrowright') || touchPad?.right ? 1 : 0)
      - (keys.has('a') || keys.has('arrowleft') || touchPad?.left ? 1 : 0);
  }

  function simulateTick() {
    const dt = FIXED_DT;
    const elapsed = simulationTime;
    advanceSword(sword,dt);
    const beforeX = heroState.x;
    const beforeRoom = roomIndex;
    const beforeHealth = heroState.hp;
    const inAir = !heroState.grounded;
    const parts = hero.userData.parts;
    const axis=movementAxis();
    travelMode=travel(heroState,axis,dt,labProgress.hooks && ascent?.need==='hooks');
    if (!travelMode && axis && axis !== heroState.face) { previousFace = heroState.face; heroState.face = axis; turnTimer = .14; }
    const speed = heroState.dash > 0 ? 11 : RUN;
    if (!travelMode) heroState.vx = simCore.stepHorizontal(heroState.vx, axis, dt, speed);
    heroState.x += heroState.vx * dt;
    if (travelMode==='dash' && !heroState.galeTime) heroState.vx=heroState.dashFace*RUN;
    // The updraft only parts when a Gale Dash passes through it.
    if (sideRoom===chambers.span && beforeX*heroState.x<=0 && beforeX!==heroState.x &&
        (travelMode!=='dash' || heroState.y<.35)) {
      heroState.x=Math.sign(beforeX)*.08;
      heroState.vx=0;
      heroState.vy=Math.min(-1,heroState.vy);
      status.textContent='HEADWIND // DASH THROUGH THE LIGHT';
    }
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
      heroState.grounded = false;
      heroState.onBalcony = false;
      heroState.platformY = 0;
      heroState.vy = -.4;
      heroState.jumpPhase = 'Fall';
      status.textContent = `${baseGap.kind.toUpperCase()} // JUMP OR DASH`;
    }
    // Only the surface under the feet at floor height decides a landing.
    // Flying over a gap does not commit the player to a fall.
    if (heroState.y >= 0) {
      for (const gap of roomGaps) if (heroState.x > gap.right) gap.crossed = true;
    }
    if (heroState.x > 8.7) {
      if (sideRoom===chambers.span) moveToRoom(16,5.55,'SKYBRIDGE');
      else if (activeRoom.right == null) {
        if (roomIndex === CAMPAIGN_ROOMS.length - 1 && labProgress.bossDefeated) {
          depthComplete = true;
          labProgress.memory = true;
          heroState.x = 8.2;
          victoryOverlayOpen = true;
          releaseInputs();
          document.querySelector('#depth-victory')?.classList.remove('hidden');
          effect('bell');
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
    if (heroState.x < -8.7 && (sideRoom || activeRoom.id > 0)) {
      if (sideRoom) moveToRoom(sideRoom===chambers.span ? 7 : roomIndex,sideRoom===chambers.span ? 4.85 : sideRoom.doors[roomIndex]+.9,'RETURN');
      else moveToRoom(activeRoom.id - 1, 8.3, 'BACKTRACK');
    }
    heroState.dash = Math.max(0, heroState.dash - dt);
    heroState.dashInvuln = Math.max(0, heroState.dashInvuln - dt);
    heroState.dashCooldown = Math.max(0, heroState.dashCooldown - dt);
    heroState.attack = Math.max(0, heroState.attack - dt);
    heroState.attackCooldown = Math.max(0, heroState.attackCooldown - dt);
    heroState.hitCooldown = waitingAfterFall ? dt : Math.max(0, heroState.hitCooldown - dt);
    const standingPlatform = roomPlatforms.find(platform => platform.active && heroState.x >= platform.left && heroState.x <= platform.right && Math.abs(platform.y-heroState.platformY)<.02);
    if (heroState.grounded && heroState.onBalcony && !standingPlatform) {
      heroState.grounded = false; heroState.onBalcony = false; heroState.platformY = 0; heroState.vy = -.1;
    }
    if (!heroState.grounded && travelMode!=='climb' && travelMode!=='dash') {
      const previousY = heroState.y;
      heroState.vy = simCore.stepVertical(heroState.vy, GRAVITY, dt);
      heroState.y += heroState.vy * dt;
      const landingPlatform = roomPlatforms.find(platform => platform.active && landedOn(platform,heroState,previousY));
      if (landingPlatform) {
        heroState.y = landingPlatform.y; heroState.platformY = landingPlatform.y; heroState.vy = 0; heroState.grounded = true; heroState.onBalcony = true; heroState.jumpsUsed = 0; heroState.jumpPhase = 'Landing'; landingPulse = .18;
        if (landingPlatform.collapseDelay && landingPlatform.collapseTimer <= 0) { landingPlatform.collapseTimer = landingPlatform.collapseDelay; status.textContent = 'STONE GIVES WAY // MOVE NOW'; }
        if (roomIndex === 8 && underBell(landingPlatform,heroState.x) && labProgress.echoStep && !labProgress.bellRung) {
          labProgress.bellRung = true; labProgress.liftOpen = true; labProgress.memory = true;
          if (bellAssembly) { bellAssembly.userData.rung = true; bellAssembly.userData.light.material.opacity = 1; }
          if (eastGrille) eastGrille.visible = false;
          if (liftShaft) liftShaft.visible = true;
          ringBellVisual();
          effect('bell');
          status.textContent = 'BELL RUNG // EAST PASSAGE UNSEALED';
          saveCampaign();
        }
      } else if (heroState.y <= 0) {
        // Once below the lip a missed jump cannot land by walking out underwater.
        if (previousY < 0 || gapAt(heroState.x)) {
          if (heroState.y < -1.8) respawnLabHero('VANTA FALLEN');
        } else {
          heroState.y = 0; heroState.vy = 0; heroState.grounded = true; heroState.onBalcony = false; heroState.platformY = 0; heroState.jumpsUsed = 0; heroState.jumpPhase = 'Landing'; landingPulse = .18;
        }
      }
    }
    if (heroState.grounded) heroState.airSpent=false;
    if (!heroState.grounded && heroState.jumpPhase === 'Takeoff' && heroState.vy < 5.2) heroState.jumpPhase = 'Ascent';
    if (!heroState.grounded && heroState.vy <= 2.2 && heroState.vy >= -2.2) heroState.jumpPhase = 'Apex';
    if (!heroState.grounded && heroState.vy < -2.2) heroState.jumpPhase = 'Fall';
    const unsafeFooting = roomHazards.some(hazard => heroState.x >= hazard.left && heroState.x <= hazard.right && heroState.y < HAZARD_HEIGHT);
    const nearGap = roomGaps.some(gap => heroState.x >= gap.left - .45 && heroState.x <= gap.right + .45);
    if (heroState.grounded && !nearGap && !unsafeFooting) {
      lastSafeFooting = {x: heroState.x, y: heroState.y};
    }
    landingPulse = Math.max(0, landingPulse - dt);
    hero.position.x = heroState.x;
    hero.position.y = heroState.y;
    hero.scale.set(1, 1, 1);
    hazardCooldown = Math.max(0, hazardCooldown - dt);
    const activeHazard = roomHazards.find(hazard => heroState.x >= hazard.left && heroState.x <= hazard.right && heroState.y < HAZARD_HEIGHT);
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
      effect('shard');
      watch(true);
    }
    if (echoClapper) { echoClapper.userData.spin += dt * 2; echoClapper.rotation.y = echoClapper.userData.spin; echoClapper.position.y = .62 + Math.sin(elapsed * 3) * .08; }
    if (memoryShard && Math.hypot(heroState.x - memoryShard.position.x, heroState.y + 1 - memoryShard.position.y) < .9) {
      effect('shard');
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
    }
    if (memoryShard) { memoryShard.rotation.y += dt * 2.2; memoryShard.userData.core.position.y = Math.sin(elapsed * 3) * .08; }
    if (optionalRelic && Math.hypot(heroState.x - optionalRelic.position.x, heroState.y + 1 - optionalRelic.position.y) < .9) {
      effect('shard');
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
    updatePilgrimClips(dt, axis);
    if (!pilgrimMixer) {
      hero.scale.x = heroState.face;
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
      if (attackCanDamage && attackElapsed >= .085 && attackElapsed <= .2) {
        const reach = Math.max(...[bladeSample.tip, currentBlade.tip].map(point => (point.x-heroState.x)*heroState.face));
        attackTrail.userData.reach = Math.min(2.9, Math.max(attackTrail.userData.reach, reach+.12));
        strikeTrainingEnemy(bladeSample, currentBlade);
      }
      bladeSample = {base: currentBlade.base.clone(), tip: currentBlade.tip.clone()};
      if (attackElapsed > .2 && !attackMissReported && attackHitTargets.size === 0) { attackMissReported = true; status.textContent = 'STRIKE MISSED // CLEAN FOLLOW-THROUGH'; }
    }
    if (heroState.attack <= 0) attackCanDamage = false;
    attackTrail.visible = Boolean(heroState.attack > 0 && attackCanDamage && attackTrail.userData.reach && attackElapsed < .28);
    if (attackTrail.visible) {
      attackTrail.position.set(heroState.x, heroState.y+1.31, .48);
      attackTrail.scale.set(heroState.face * attackTrail.userData.reach,sword.combo===2 ? -1.24 : sword.combo===3 ? 1.5 : 1.19,1);
      attackTrail.rotation.z = heroState.face*(sword.combo===2 ? 1 : -1)*(attackElapsed-.16)*1.5;
      attackTrail.material.color.setHex(sword.combo===3 ? 0x87fffb : 0xffffff);
      attackTrail.material.opacity = Math.min(.78,(.28-attackElapsed)*9);
    }
    updateImpactBursts(dt);
    updateEnemyAI(dt, elapsed);
    if (heroState.hp < beforeHealth) {
      recoveryTimer = .26;
      sword.chain = sword.guard = 0;
      effect('hurt');
    }
    if (heroState.grounded && roomIndex === beforeRoom && !waitingAfterFall) {
      if (inAir) effect('land');
      else if (!heroState.dash && Math.abs(heroState.vx)>.45) {
        // Two contacts per four painted poses. Use distance so braking or
        // pushing against a gate cannot keep playing a full-speed run.
        const contact = Math.floor(strideDistance/1.05);
        strideDistance += Math.min(Math.abs(heroState.x-beforeX),RUN*dt);
        if (Math.floor(strideDistance/1.05)!==contact) effect('step');
      }
    }
    if (heroState.hp <= 0) respawnLabHero('VANTA FALLEN');
    // Combat recoil and respawns can move the controller after posing the model.
    hero.position.x = heroState.x;
    hero.position.y = heroState.y;
    updateLabHealth();
    if (roomSeal?.visible) {
      roomSeal.userData.hit = Math.max(0, roomSeal.userData.hit - dt);
      roomSeal.userData.core.rotation.z = .06 * Math.sin(elapsed*1.8);
      roomSeal.userData.light.material.opacity = .7 + .15*Math.sin(elapsed*3) + roomSeal.userData.hit;
    }
    for (const gate of [passageGate, liftShaft]) {
      if (gate?.visible) gate.userData.light.material.opacity = .75 + .2*Math.sin(elapsed*3);
    }
    updateBellVisual(dt);
    simulationTime += dt;
    publishState();
    mantle.update(heroState,pilgrimArt,simulationTime,dt,attackElapsed,hurtTimer,sword,landingPulse);
  }

  if (manualTicks) return;
  animateLoop = function animate() {
    if (root.classList.contains('hidden')) { raf = 0; return; }
    raf = requestAnimationFrame(animateLoop);
    const frameDt = Math.min(clock.getDelta(), 1);
    if (saveError.open || inVision()) return;
    if (depthMapOpen || victoryOverlayOpen) { renderer.render(scene, camera); return; }
    // Give a new player a little extra reaction time at the first takeoff.
    // Only the wall clock changes. Every physics step is still 1/120 second.
    const focus = roomIndex === 0 && learningGap(roomIndex,labProgress) &&
      heroState.grounded && heroState.vx > 0 && heroState.x > 2.7 && heroState.x < 4.1;
    simAccumulator += frameDt * (focus ? .38 : 1);
    let stepCount = 0;
    while (simAccumulator >= FIXED_DT && stepCount < 240) {
      simulateTick();
      simAccumulator -= FIXED_DT;
      if (saveError.open || inVision() || victoryOverlayOpen) { simAccumulator = 0; return; }
      stepCount += 1;
    }
    particles.rotation.y += frameDt * .018;
    renderWorld(frameDt);
  }
}

async function ensureScene() {
  if (initialized) return;
  setupPromise ??= setup().catch(error => {
    setupPromise = null;
    renderer?.dispose();
    renderer = null;
    throw error;
  });
  await setupPromise;
}

function startLoop() {
  clock.getDelta();
  simAccumulator = 0;
  if (!raf && animateLoop) animateLoop();
}

export async function openDepthPrototype() {
  await ensureScene();
  startLoop();
}

export async function startCampaign({continueRun = false} = {}) {
  await ensureScene();
  releaseInputs();
  lastCheckpoint = null;
  waitingAfterFall = false;
  pendingVision = pendingStart = pendingRepair = null;
  const restored = continueRun && loadCampaign();
  saveLocked = continueRun && !restored;
  if (saveLocked) {
    victoryOverlayOpen = false;
    closeDepthPrototype();
    root.classList.add('hidden');
    document.querySelector('#depth-victory')?.classList.add('hidden');
    if (manualTicks) window.__vantaTest.publishState();
    status.textContent = 'SAVE CORRUPTED // RECOVERY FAILED // BEGIN A NEW DESCENT';
    return false;
  }
  if (!restored) resetCampaign();
  else {
    buildRoom(roomIndex);
    status.textContent = depthComplete ? 'VANTA REMEMBERS YOU // THE DEPTHS REMAIN OPEN' : `${roomLabel} // CONTINUE DESCENT`;
  }
  root.classList.remove('hidden');
  victoryOverlayOpen = depthComplete && !continueRun;
  document.querySelector('#depth-victory')?.classList.toggle('hidden', !victoryOverlayOpen);
  // Merely opening Continue must not invalidate the active tab's revision.
  if (pendingRepair) storageWarning(pendingRepair);
  else if (!restored || saveRevision === 0 || pendingMigration) {
    if (pendingMigration) pendingMigration = false;
    saveCampaign();
  }
  if (manualTicks) window.__vantaTest.publishState();
  if (!continueRun) watch(false);
  else updateTouchControls();
  startLoop();
  return true;
}

export function closeDepthPrototype() {
  releaseInputs();
  touchPad?.show(false, '');
  if (raf) cancelAnimationFrame(raf);
  raf = 0;
  depthMapOpen = false;
  victoryOverlayOpen = false;
  closeGuide();
  document.querySelector('#depth-map')?.classList.add('hidden');
}
