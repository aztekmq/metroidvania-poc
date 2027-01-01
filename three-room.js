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
const impactBursts = [];
const bellWaves = [];
let bellWarmPulse = 0;
let animationState = 'idle';
let enemy;
const enemies = [];
const projectiles = [];
let roomIndex = 0;
let roomDecor;
let roomSeal;
let passageGate;
let eastGrille;
let liftShaft;
let echoClapper;
let bellAssembly;
let roomLabel;
let roomLight;
let depthMapOpen = false;
const roomSealBroken = [false, false, false];
let depthComplete = false;
const labProgress = {visited: [true, false, false], echoStep: false, bellFound: false, bellRung: false, liftOpen: false, memory: false};
let simCore;
const keys = new Set();
const heroState = {x: -1.2, y: 0, vx: 0, vy: 0, grounded: true, onBalcony: false, jumpsUsed: 0, face: 1, dash: 0, dashInvuln: 0, dashCooldown: 0, attack: 0, attackCooldown: 0, hitCooldown: 0, hp: 3, jumpPhase: 'idle'};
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

function material(color, emissive = 0x000000, intensity = 0) {
  return new THREE.MeshStandardMaterial({color, emissive, emissiveIntensity: intensity, roughness: .72, metalness: .28});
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
  turnTimer = Math.max(0, turnTimer - dt);
  hurtTimer = Math.max(0, hurtTimer - dt);
  recoveryTimer = Math.max(0, recoveryTimer - dt);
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
    if (wave.life <= 0) { scene.remove(wave.mesh); bellWaves.splice(i, 1); }
  }
}

function updateDepthMap() {
  const map = document.querySelector('#depth-map');
  if (!map) return;
  map.querySelector('[data-map-room]')?.replaceChildren(document.createTextNode(roomLabel));
  map.querySelector('[data-map-progress]')?.replaceChildren(document.createTextNode(`${labProgress.echoStep ? 'ECHO STEP' : 'UNKNOWN RELIC'} / ${labProgress.bellRung ? 'BELL RUNG' : 'BELL SILENT'}`));
  map.querySelector('[data-map-seals]')?.replaceChildren(document.createTextNode(roomSealBroken.map((broken, index) => `${index + 1}:${broken ? 'OPEN' : 'SEALED'}`).join('  ')));
  map.querySelectorAll('[data-map-node]').forEach(node => {
    const index = Number(node.dataset.mapNode);
    const labRoom = index === 0 ? null : index - 1;
    const visited = index === 0 || Boolean(labProgress.visited[labRoom]);
    node.classList.toggle('current', labRoom === roomIndex);
    node.classList.toggle('visited', visited);
    node.classList.toggle('unknown', !visited);
  });
}

function clearRoomEnemies() {
  enemies.splice(0).forEach(foe => scene.remove(foe));
  projectiles.splice(0).forEach(shot => scene.remove(shot.mesh));
}

function spawnRoomEnemies(index) {
  clearRoomEnemies();
  if (index === 0) {
    enemy = makeTrainingEnemy('walker', 2.6);
    enemies.push(enemy); scene.add(enemy);
  } else if (index === 1) {
    const sentinel = makeTrainingEnemy('sentinel', 4.4);
    enemies.push(sentinel); scene.add(sentinel);
  }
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
  labProgress.visited[index] = true;
  bellWaves.splice(0).forEach(wave => scene?.remove(wave.mesh));
  bellWarmPulse = 0;
  if (hero?.userData?.asset) hero.userData.asset.position.x = 0;
  bladeSample = null;
  turnTimer = 0;
  heroState.onBalcony = false;
  if (roomDecor) scene.remove(roomDecor);
  roomDecor = new THREE.Group();
  roomDecor.position.z = -.4;
  const tint = index === 0 ? palette.cyan : index === 1 ? 0x78e7a9 : palette.gold;
  roomLight.color.setHex(tint);
  roomLight.intensity = index === 0 ? 12 : index === 1 ? 15 : 18;
  scene.background.setHex(index === 0 ? palette.void : index === 1 ? 0x06130f : 0x100c16);
  scene.fog.color.setHex(index === 0 ? palette.void : index === 1 ? 0x06130f : 0x100c16);
  if (index === 0) {
    for (let x = -8; x <= 8; x += 2.2) {
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 3.5), new THREE.MeshBasicMaterial({color: x % 4 === 0 ? palette.pink : palette.cyan, transparent: true, opacity: .22, side: THREE.DoubleSide}));
      pane.position.set(x, 4.8, -.3); roomDecor.add(pane);
      const bell = new THREE.Mesh(new THREE.ConeGeometry(.22, .3, 10), material(palette.gold, palette.gold, .3));
      bell.position.set(x, 2.2, .2); roomDecor.add(bell);
    }
    addChoirGallerySet(roomDecor);
    roomLabel = 'CHOIR GALLERY';
  } else if (index === 1) {
    for (let x = -8; x <= 8; x += 3) {
      const pipe = box(roomDecor, [.28, 5.2, .28], [x, 3.6, .3], material(0x285d5a, 0x143c3b, .4));
      pipe.rotation.z = Math.sin(x) * .12;
      box(roomDecor, [1.4, .18, 1.1], [x, 1.05, .3], material(0x207d6e, 0x78e7a9, .8));
    }
    addReservoirSet(roomDecor, roomSealBroken[1]);
    roomLabel = 'BLACK RESERVOIR';
  } else {
    for (let x = -8; x <= 8; x += 4) {
      const statue = new THREE.Mesh(new THREE.ConeGeometry(.72, 3.8, 5), material(0x4d3154, palette.pink, .12));
      statue.position.set(x, 1.8, -.2); roomDecor.add(statue);
      const rune = new THREE.Mesh(new THREE.TorusGeometry(.65, .06, 6, 24), material(palette.gold, palette.gold, .8));
      rune.position.set(x, 4.2, -.5); roomDecor.add(rune);
    }
    addSunkenSealSet(roomDecor);
    roomLabel = 'THE SUNKEN SEAL';
  }
  scene.add(roomDecor);
  bellAssembly = index === 0 ? roomDecor.userData.bell || null : null;
  if (bellAssembly && labProgress.bellRung) {
    bellAssembly.userData.rung = true;
    bellAssembly.userData.crack.material = material(palette.gold, palette.gold, 1.2);
  }
  if (eastGrille) scene.remove(eastGrille);
  eastGrille = null;
  if (liftShaft) scene.remove(liftShaft);
  liftShaft = null;
  if (index === 0) {
    eastGrille = new THREE.Group();
    for (let i = 0; i < 5; i++) box(eastGrille, [.08, 2.1, .08], [7.9 + i * .25, 1.05, .15], material(0x2b4b55, 0x122a32, .18));
    eastGrille.visible = !roomSealBroken[index];
    scene.add(eastGrille);
    liftShaft = makeLiftShaft(labProgress.liftOpen);
    scene.add(liftShaft);
  }
  if (echoClapper) scene.remove(echoClapper);
  echoClapper = null;
  if (index === 1 && roomSealBroken[1] && !labProgress.echoStep) { echoClapper = makeEchoClapper(); scene.add(echoClapper); }
  if (roomSeal) scene.remove(roomSeal);
  roomSeal = makeRoomSeal(); roomSeal.visible = !roomSealBroken[index]; if (roomSealBroken[index]) roomSeal.userData.hp = 0; scene.add(roomSeal);
  if (passageGate) scene.remove(passageGate);
  passageGate = index === 2 ? makePassageGate(roomSealBroken[index]) : null;
  if (passageGate) scene.add(passageGate);
  if (scene) spawnRoomEnemies(index);
  status.textContent = roomSealBroken[index] ? `${roomLabel} // PASSAGE OPEN // A/D TRAVERSE` : `${roomLabel} // A/D TRAVERSE // J BREAK SEALS`;
  const label = document.querySelector('.depth-hud strong'); if (label) label.textContent = roomLabel;
  updateDepthMap();
}

function updateLabHealth() {
  const holder = document.querySelector('#depth-health-pips');
  if (!holder) return;
  holder.innerHTML = [0, 1, 2].map(index => `<span class="health-pip${index < heroState.hp ? '' : ' empty'}"></span>`).join('');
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
    if (burst.life <= 0) { scene.remove(burst.mesh); impactBursts.splice(i, 1); }
  }
}

function strikeTrainingEnemy(previous, current) {
  const minX = Math.min(previous.base.x, previous.tip.x, current.base.x, current.tip.x) - .12;
  const maxX = Math.max(previous.base.x, previous.tip.x, current.base.x, current.tip.x) + .12;
  const minY = Math.min(previous.base.y, previous.tip.y, current.base.y, current.tip.y) - .45;
  const maxY = Math.max(previous.base.y, previous.tip.y, current.base.y, current.tip.y) + .45;
  const candidates = [...enemies, roomSeal].filter(candidate => {
    if (!candidate || !candidate.visible || candidate.userData.hp <= 0 || attackHitTargets.has(candidate)) return false;
    const dx = candidate.position.x - hero.position.x;
    const targetY = candidate.userData.kind === 'seal' ? candidate.position.y - .7 : candidate.position.y + 1.2;
    return simCore.canHit(dx, heroState.face, 2.9) && candidate.position.x >= minX && candidate.position.x <= maxX && targetY >= minY && targetY <= maxY;
  });
  const target = candidates.sort((a, b) => Math.abs(a.position.x - hero.position.x) - Math.abs(b.position.x - hero.position.x))[0];
  if (!target) return false;
  attackHitTargets.add(target);
  target.userData.hp -= 1;
  target.userData.hit = .24;
  if (target.userData.fill) {
    target.userData.fill.scale.x = Math.max(0.01, target.userData.hp / target.userData.maxHp);
    target.userData.fill.position.x = -(.72 * (1 - target.userData.hp / target.userData.maxHp));
  } else {
    target.userData.core.scale.setScalar(Math.max(.25, target.userData.hp / target.userData.maxHp));
    target.userData.ring.rotation.x += .4;
  }
  if (target.userData.hp <= 0) target.visible = false;
  const label = target.userData.kind === 'seal' ? 'ECHO SEAL' : target.userData.type.toUpperCase();
  if (target.userData.kind === 'seal' && target.userData.hp <= 0) {
    roomSealBroken[roomIndex] = true;
    if (eastGrille) eastGrille.visible = false;
    if (roomIndex === 1 && !labProgress.echoStep && !echoClapper) {
      echoClapper = makeEchoClapper();
      scene.add(echoClapper);
    }
    if (roomIndex === 1 && roomDecor?.userData.reservoir) {
      const reservoir = roomDecor.userData.reservoir;
      reservoir.drained = true;
      reservoir.water.position.y = -.02;
      reservoir.waterline.position.y = .08;
      status.textContent = 'PUMP SEAL BROKEN // WATER DROPS / CLAPPER EXPOSED';
    }
    if (roomIndex === 2) {
      if (passageGate) passageGate.visible = true;
      status.textContent = 'PASSAGE REVEALED // ENTER THE SUNKEN GATE';
    }
    updateDepthMap();
  }
  emitImpactBurst(target.position, target.userData.kind === 'seal' ? palette.gold : palette.cyan);
  heroState.x = THREE.MathUtils.clamp(heroState.x - heroState.face * .08, -8.8, 8.8);
  if (target.userData.hp) status.textContent = `${label} HIT // ${target.userData.hp} VITALITY REMAINING`;
  else if (target.userData.kind !== 'seal') status.textContent = `${label} DEFEATED // ROOM CLEAR`;
  else if (roomIndex === 1) status.textContent = 'PUMP SEAL BROKEN // WATER DROPS / CLAPPER EXPOSED';
  else if (roomIndex !== 2) status.textContent = `${label} BROKEN // PASSAGE REVEALED`;
  return true;
}

function respawnLabHero(reason) {
  heroState.hp = 3;
  heroState.x = -4.8;
  heroState.y = 0;
  heroState.vx = 0;
  heroState.vy = 0;
  heroState.grounded = true;
  heroState.attack = 0;
  heroState.attackCooldown = 0;
  heroState.dashInvuln = 0;
  heroState.dashCooldown = 0;
  attackHitTargets.clear();
  attackElapsed = 0;
  attackTrail.visible = false;
  hurtTimer = .18;
  recoveryTimer = .24;
  if (hero?.userData?.asset) hero.userData.asset.position.x = 0;
  bladeSample = null;
  turnTimer = 0;
  projectiles.splice(0).forEach(shot => scene.remove(shot.mesh));
  updateLabHealth();
  status.textContent = `${reason} // RESPAWNED AT ROOM ANCHOR`;
}

function updateEnemyAI(dt, elapsed) {
  for (const foe of enemies) {
    if (!foe.visible || foe.userData.hp <= 0) continue;
    foe.userData.cooldown = Math.max(0, foe.userData.cooldown - dt);
    const dx = hero.position.x - foe.position.x;
    if (foe.userData.type === 'walker') {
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
          heroState.x = THREE.MathUtils.clamp(heroState.x + Math.sign(dx) * .22, -8.8, 8.8); heroState.hp = Math.max(0, heroState.hp - 1); hurtTimer = .18; heroState.hitCooldown = .7; updateLabHealth(); status.textContent = `WALKER CROOK HIT // VITALITY ${heroState.hp}/3`;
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
          projectiles.push({mesh: orb, vx: Math.sign(dx) * 3.2, life: 3, spawnId: foe.userData.spawnId});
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
    const shot = projectiles[i]; shot.life -= dt; shot.mesh.position.x += shot.vx * dt;
    if (Math.abs(shot.mesh.position.x - hero.position.x) < .35 && Math.abs(shot.mesh.position.y - (hero.position.y + 1.3)) < .72) { if (heroState.dashInvuln <= 0 && heroState.hitCooldown <= 0) { heroState.hp = Math.max(0, heroState.hp - 1); hurtTimer = .18; updateLabHealth(); status.textContent = `ECHO BOLT HIT // VITALITY ${heroState.hp}/3`; } heroState.hitCooldown = .7; shot.life = 0; }
    if (shot.life <= 0) { scene.remove(shot.mesh); projectiles.splice(i, 1); }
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
    scene.remove(fallbackHero);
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
    if (index < 0 || index > 2) return false;
    roomIndex = index;
    heroState.x = index === 0 ? -1.2 : -8.3;
    buildRoom(roomIndex);
    return true;
  };
  window.__prompt06ResetRun = () => {
    roomSealBroken.fill(false);
    labProgress.visited.fill(false); labProgress.visited[0] = true;
    Object.assign(labProgress, {echoStep: false, bellFound: false, bellRung: false, liftOpen: false, memory: false});
    depthComplete = false;
    depthMapOpen = false;
    roomIndex = 0; heroState.x = -1.2; heroState.y = 0; heroState.grounded = true; heroState.onBalcony = false; heroState.jumpsUsed = 0;
    document.querySelector('#depth-map')?.classList.add('hidden');
    buildRoom(0); status.textContent = 'NEW DESCENT // THE BELL IS SILENT';
    updateDepthMap();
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
    if ([' ', 'arrowleft', 'arrowright', 'a', 'd', 'j', 'l', 'shift', 'm', 'e', '`'].includes(key)) event.preventDefault();
    if (event.repeat && [' ', 'j', 'l', 'shift', 'm'].includes(key)) return;
    if (key === 'm') { const map = document.querySelector('#depth-map'); if (map) { depthMapOpen = !depthMapOpen; map.classList.toggle('hidden', !depthMapOpen); updateDepthMap(); } return; }
    if (key === '`') { document.querySelector('#depth-debug')?.classList.toggle('hidden'); return; }
    if (key === 'e' && roomIndex === 0 && labProgress.liftOpen && heroState.grounded && Math.abs(heroState.x - 7.25) < 1.35) {
      roomIndex = 2;
      heroState.x = -8.3;
      buildRoom(roomIndex);
      status.textContent = 'BELL LIFT // RISING TO THE SUNKEN SEAL';
      return;
    }
    if (key === 'j' && heroState.attackCooldown <= 0 && hurtTimer <= 0) { heroState.attack = .42; attackElapsed = 0; attackMissReported = false; attackHitTargets.clear(); bladeSample = bladeWorldEndpoints(); heroState.attackCooldown = .55; attackPulse = .55; }
    if (key === ' ' || key === 'w' || key === 'arrowup') {
      if (heroState.grounded) { heroState.vy = 6.4; heroState.grounded = false; heroState.onBalcony = false; heroState.jumpsUsed = 0; heroState.jumpPhase = 'Takeoff'; jumpPulse = 1; }
      else if (labProgress.echoStep && heroState.jumpsUsed < 1) { heroState.vy = 6.4; heroState.jumpsUsed = 1; heroState.jumpPhase = 'Takeoff'; status.textContent = 'ECHO STEP // SECOND JUMP'; }
    }
    if ((key === 'l' || key === 'shift') && heroState.dash <= 0 && heroState.dashCooldown <= 0) { heroState.dash = .18; heroState.dashInvuln = .42; heroState.dashCooldown = .65; }
    keys.add(key);
  });
  window.addEventListener('keyup', event => keys.delete(event.key.toLowerCase()));
  status.textContent = `A/D OR ARROWS MOVE • SPACE JUMP • J STRIKE • L DASH • ${pilgrimAssetStatus} • ${simCore.backend}`;
  initialized = true;
  resize();
  animateLoop = function animate() {
    if (root.classList.contains('hidden')) { raf = 0; return; }
    raf = requestAnimationFrame(animateLoop);
    const frameDt = Math.min(clock.getDelta(), .1);
    if (depthMapOpen) { renderer.render(scene, camera); return; }
    simAccumulator += frameDt;
    let stepCount = 0;
    while (simAccumulator >= FIXED_DT && stepCount < 8) {
    const dt = FIXED_DT;
    const elapsed = simulationTime;
    const parts = hero.userData.parts;
    const axis = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0);
    if (axis && axis !== heroState.face) { previousFace = heroState.face; heroState.face = axis; turnTimer = .14; }
    const speed = heroState.dash > 0 ? 11 : 4.2;
    heroState.vx = simCore.stepHorizontal(heroState.vx, axis, dt, speed);
    heroState.x += heroState.vx * dt;
    heroState.x = THREE.MathUtils.clamp(heroState.x, -8.8, 8.8);
    if (heroState.x > 8.7 && roomIndex < 2) {
      if (!roomSealBroken[roomIndex]) { heroState.x = 8.62; status.textContent = `${roomLabel} SEAL SEALED // BREAK IT TO PROCEED`; }
      else if (roomIndex === 1 && !labProgress.bellRung) { heroState.x = 8.62; status.textContent = 'EAST LIFT SEALED // RING THE BELL IN CHOIR GALLERY'; }
      else {
        roomIndex += 1;
        heroState.x = -8.3;
        buildRoom(roomIndex);
        status.textContent = `${roomLabel} // DESCENT CONTINUES`;
      }
    }
    if (roomIndex === 2 && roomSealBroken[2] && passageGate?.visible && heroState.x > 8.7 && !depthComplete) {
      depthComplete = true;
      heroState.x = 8.2;
      status.textContent = 'VANTA DEPTH COMPLETE // MEMORY RESTORED';
    }
    if (depthComplete && roomIndex === 2) heroState.x = Math.min(heroState.x, 8.2);
    if (heroState.x < -8.7 && roomIndex > 0) { roomIndex -= 1; heroState.x = 8.3; buildRoom(roomIndex); }
    heroState.dash = Math.max(0, heroState.dash - dt);
    heroState.dashInvuln = Math.max(0, heroState.dashInvuln - dt);
    heroState.dashCooldown = Math.max(0, heroState.dashCooldown - dt);
    heroState.attack = Math.max(0, heroState.attack - dt);
    heroState.attackCooldown = Math.max(0, heroState.attackCooldown - dt);
    heroState.hitCooldown = Math.max(0, heroState.hitCooldown - dt);
    if (heroState.grounded && heroState.onBalcony && (roomIndex !== 0 || heroState.x < 1.75 || heroState.x > 5.15)) { heroState.grounded = false; heroState.onBalcony = false; heroState.vy = -.1; }
    if (!heroState.grounded) {
      const previousY = heroState.y;
      heroState.vy = simCore.stepVertical(heroState.vy, -16, dt);
      heroState.y += heroState.vy * dt;
      const balconyLanding = roomIndex === 0 && heroState.vy < 0 && previousY >= 1.78 && heroState.y <= 1.78 && heroState.x >= 1.75 && heroState.x <= 5.15;
      if (balconyLanding) {
        heroState.y = 1.78; heroState.vy = 0; heroState.grounded = true; heroState.onBalcony = true; heroState.jumpsUsed = 0; heroState.jumpPhase = 'Landing'; landingPulse = .18;
        if (labProgress.echoStep && !labProgress.bellRung) {
          labProgress.bellRung = true; labProgress.liftOpen = true; labProgress.memory = true;
          if (bellAssembly) { bellAssembly.userData.rung = true; bellAssembly.userData.crack.material = material(palette.gold, palette.gold, 1.2); }
          if (liftShaft) liftShaft.visible = true;
          ringBellVisual();
          status.textContent = 'BELL RUNG // WARM LIGHT FLOWS EAST';
          updateDepthMap();
        }
      } else if (heroState.y <= 0) { heroState.y = 0; heroState.vy = 0; heroState.grounded = true; heroState.onBalcony = false; heroState.jumpsUsed = 0; heroState.jumpPhase = 'Landing'; landingPulse = .18; }
    }
    if (!heroState.grounded && heroState.jumpPhase === 'Takeoff' && heroState.vy < 5.2) heroState.jumpPhase = 'Ascent';
    if (!heroState.grounded && heroState.vy <= 2.2 && heroState.vy >= -2.2) heroState.jumpPhase = 'Apex';
    if (!heroState.grounded && heroState.vy < -2.2) heroState.jumpPhase = 'Fall';
    landingPulse = Math.max(0, landingPulse - dt);
    hero.position.x = heroState.x;
    hero.position.y = heroState.y;
    hero.scale.set(1, 1, 1);
    if (echoClapper && Math.abs(heroState.x - echoClapper.position.x) < .7 && heroState.y < 1.1) {
      labProgress.echoStep = true;
      labProgress.bellFound = true;
      scene.remove(echoClapper);
      echoClapper = null;
      status.textContent = 'ECHO STEP ACQUIRED // RETURN TO THE SILENT BELL';
      updateDepthMap();
    }
    if (echoClapper) { echoClapper.userData.spin += dt * 2; echoClapper.rotation.y = echoClapper.userData.spin; echoClapper.position.y = .62 + Math.sin(elapsed * 3) * .08; }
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
      if (attackElapsed >= .085 && attackElapsed <= .2) strikeTrainingEnemy(bladeSample, currentBlade);
      bladeSample = {base: currentBlade.base.clone(), tip: currentBlade.tip.clone()};
      if (attackElapsed > .2 && !attackMissReported && attackHitTargets.size === 0) { attackMissReported = true; status.textContent = 'STRIKE MISSED // CLEAN FOLLOW-THROUGH'; }
    }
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
      controllerX: heroState.x,
      visualX: hero.position.x,
      controllerVisualDrift: Math.abs(hero.position.x - heroState.x),
      weaponHandSeparation: gripPoint.distanceTo(bladePoint),
      roomIndex,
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
    camera.position.x += (pointerX * .8 - camera.position.x) * Math.min(1, frameDt * 2);
    camera.position.y += (3.1 - pointerY * .45 - camera.position.y) * Math.min(1, frameDt * 2);
    camera.lookAt(pointerX * .35, 3, 0);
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

export function closeDepthPrototype() {
  if (raf) cancelAnimationFrame(raf);
  raf = 0;
  depthMapOpen = false;
  document.querySelector('#depth-map')?.classList.add('hidden');
}
