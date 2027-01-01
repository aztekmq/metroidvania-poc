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
let animationState = 'idle';
let enemy;
const enemies = [];
const projectiles = [];
let roomIndex = 0;
let roomDecor;
let roomSeal;
let passageGate;
let roomLabel;
let roomLight;
const roomSealBroken = [false, false, false];
let depthComplete = false;
let simCore;
const keys = new Set();
const heroState = {x: -1.2, y: 0, vx: 0, vy: 0, grounded: true, face: 1, dash: 0, attack: 0, attackCooldown: 0, hitCooldown: 0, hp: 3, jumpPhase: 'idle'};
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

function buildRoom(index) {
  if (hero?.userData?.asset) hero.userData.asset.position.x = 0;
  bladeSample = null;
  turnTimer = 0;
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
    roomLabel = 'CHOIR GALLERY';
  } else if (index === 1) {
    for (let x = -8; x <= 8; x += 3) {
      const pipe = box(roomDecor, [.28, 5.2, .28], [x, 3.6, .3], material(0x285d5a, 0x143c3b, .4));
      pipe.rotation.z = Math.sin(x) * .12;
      box(roomDecor, [1.4, .18, 1.1], [x, 1.05, .3], material(0x207d6e, 0x78e7a9, .8));
    }
    roomLabel = 'BLACK RESERVOIR';
  } else {
    for (let x = -8; x <= 8; x += 4) {
      const statue = new THREE.Mesh(new THREE.ConeGeometry(.72, 3.8, 5), material(0x4d3154, palette.pink, .12));
      statue.position.set(x, 1.8, -.2); roomDecor.add(statue);
      const rune = new THREE.Mesh(new THREE.TorusGeometry(.65, .06, 6, 24), material(palette.gold, palette.gold, .8));
      rune.position.set(x, 4.2, -.5); roomDecor.add(rune);
    }
    roomLabel = 'THE SUNKEN SEAL';
  }
  scene.add(roomDecor);
  if (roomSeal) scene.remove(roomSeal);
  roomSeal = makeRoomSeal(); roomSeal.visible = !roomSealBroken[index]; if (roomSealBroken[index]) roomSeal.userData.hp = 0; scene.add(roomSeal);
  if (passageGate) scene.remove(passageGate);
  passageGate = index === 2 ? makePassageGate(roomSealBroken[index]) : null;
  if (passageGate) scene.add(passageGate);
  if (scene) spawnRoomEnemies(index);
  status.textContent = `${roomLabel} // A/D TRAVERSE // J BREAK SEALS`;
  const label = document.querySelector('.depth-hud strong'); if (label) label.textContent = roomLabel;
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
    const targetY = candidate.position.y + 1.2;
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
    if (roomIndex === 2) {
      if (passageGate) passageGate.visible = true;
      status.textContent = 'PASSAGE REVEALED // ENTER THE SUNKEN GATE';
    }
  }
  emitImpactBurst(target.position, target.userData.kind === 'seal' ? palette.gold : palette.cyan);
  heroState.x = THREE.MathUtils.clamp(heroState.x - heroState.face * .08, -8.8, 8.8);
  if (target.userData.hp) status.textContent = `${label} HIT // ${target.userData.hp} VITALITY REMAINING`;
  else if (target.userData.kind !== 'seal' || roomIndex !== 2) status.textContent = `${label} BROKEN // PASSAGE REVEALED`;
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
        if (Math.abs(dx) < 1.25 && heroState.hitCooldown <= 0 && heroState.y < .55) {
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
    if (Math.abs(shot.mesh.position.x - hero.position.x) < .35 && Math.abs(shot.mesh.position.y - (hero.position.y + 1.3)) < .72) { if (heroState.dash <= 0 && heroState.hitCooldown <= 0) { heroState.hp = Math.max(0, heroState.hp - 1); hurtTimer = .18; updateLabHealth(); status.textContent = `ECHO BOLT HIT // VITALITY ${heroState.hp}/3`; } heroState.hitCooldown = .7; shot.life = 0; }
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
    if ([' ', 'arrowleft', 'arrowright', 'a', 'd', 'j', 'l', 'shift'].includes(key)) event.preventDefault();
    if (key === 'j' && heroState.attackCooldown <= 0 && hurtTimer <= 0) { heroState.attack = .42; attackElapsed = 0; attackMissReported = false; attackHitTargets.clear(); bladeSample = bladeWorldEndpoints(); heroState.attackCooldown = .55; attackPulse = .55; }
    if ((key === ' ' || key === 'w' || key === 'arrowup') && heroState.grounded) { heroState.vy = 6.4; heroState.grounded = false; heroState.jumpPhase = 'Takeoff'; jumpPulse = 1; }
    if ((key === 'l' || key === 'shift') && heroState.dash <= 0) heroState.dash = .18;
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
      else { roomIndex += 1; heroState.x = -8.3; buildRoom(roomIndex); }
    }
    if (roomIndex === 2 && roomSealBroken[2] && passageGate?.visible && heroState.x > 8.7 && !depthComplete) {
      depthComplete = true;
      heroState.x = 8.2;
      status.textContent = 'VANTA DEPTH COMPLETE // MEMORY RESTORED';
    }
    if (depthComplete) heroState.x = Math.min(heroState.x, 8.2);
    if (heroState.x < -8.7 && roomIndex > 0) { roomIndex -= 1; heroState.x = 8.3; buildRoom(roomIndex); }
    heroState.dash = Math.max(0, heroState.dash - dt);
    heroState.attack = Math.max(0, heroState.attack - dt);
    heroState.attackCooldown = Math.max(0, heroState.attackCooldown - dt);
    heroState.hitCooldown = Math.max(0, heroState.hitCooldown - dt);
    if (!heroState.grounded) {
      heroState.vy = simCore.stepVertical(heroState.vy, -16, dt);
      heroState.y += heroState.vy * dt;
      if (heroState.y <= 0) { heroState.y = 0; heroState.vy = 0; heroState.grounded = true; heroState.jumpPhase = 'Landing'; landingPulse = .18; }
    }
    if (!heroState.grounded && heroState.jumpPhase === 'Takeoff' && heroState.vy < 5.2) heroState.jumpPhase = 'Ascent';
    if (!heroState.grounded && heroState.vy <= 2.2 && heroState.vy >= -2.2) heroState.jumpPhase = 'Apex';
    if (!heroState.grounded && heroState.vy < -2.2) heroState.jumpPhase = 'Fall';
    landingPulse = Math.max(0, landingPulse - dt);
    hero.position.x = heroState.x;
    hero.position.y = heroState.y;
    hero.scale.set(1, 1, 1);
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
      face: heroState.face,
      bladeBaseX: bladePoint.x,
      bladeTipX: bladeWorldEndpoints().tip.x,
      walkerHp: enemies.find(foe => foe.userData.type === 'walker')?.userData.hp ?? null,
      attackElapsed
    };
    updateEnemyAI(dt, elapsed);
    if (heroState.hp <= 0) respawnLabHero('VANTA FALLEN');
    if (roomSeal?.visible) { roomSeal.rotation.y += dt * 1.2; roomSeal.position.y = 2.2 + Math.sin(elapsed * 2.4) * .16; roomSeal.userData.core.rotation.y -= dt * 2.1; roomSeal.userData.hit = Math.max(0, roomSeal.userData.hit - dt); roomSeal.scale.setScalar(roomSeal.userData.hit > 0 ? 1.15 : 1); }
    if (passageGate?.visible) { passageGate.userData.ring.rotation.z += dt * 1.4; passageGate.scale.setScalar(1 + Math.sin(elapsed * 3) * .04); }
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
}
