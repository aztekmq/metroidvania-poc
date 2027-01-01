import * as THREE from 'https://unpkg.com/three@0.160.0/build/three.module.js';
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
let pointerX = 0;
let pointerY = 0;
let attackPulse = 0;
let jumpPulse = 0;
let enemy;
const enemies = [];
const projectiles = [];
let roomIndex = 0;
let roomDecor;
let roomSeal;
let roomLabel;
let roomLight;
const roomSealBroken = [false, false, false];
let simCore;
const keys = new Set();
const heroState = {x: -1.2, y: 0, vx: 0, vy: 0, grounded: true, face: 1, dash: 0, attack: 0, attackCooldown: 0, hitCooldown: 0, hp: 3};
const clock = new THREE.Clock();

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

function makeTrainingEnemy(type = 'walker', startX = 2.4) {
  const group = new THREE.Group();
  const accent = type === 'sentinel' ? palette.gold : palette.pink;
  const shell = material(type === 'sentinel' ? 0x302d52 : 0x351f45, accent, .12);
  const eye = material(accent, accent, 1.4);
  box(group, [1.15, 1.7, .72], [0, 1.1, 0], shell);
  const crown = new THREE.Mesh(new THREE.ConeGeometry(.58, 1.05, 5), shell);
  crown.position.y = 2.4; crown.rotation.y = Math.PI / 4; group.add(crown);
  box(group, [.72, .12, .06], [0, 2.32, -.4], eye);
  box(group, [.28, .95, .34], [-.36, .05, 0], shell);
  box(group, [.28, .95, .34], [.36, .05, 0], shell);
  const bar = new THREE.Group();
  box(bar, [1.5, .08, .04], [0, 0, 0], material(0x130d1b));
  const fill = box(bar, [1.45, .045, .045], [0, 0, -.03], material(palette.pink, palette.pink, .5));
  bar.position.set(0, 3.35, 0);
  group.add(bar);
  const maxHp = type === 'sentinel' ? 4 : 3;
  group.userData = {type, hp: maxHp, maxHp, bar, fill, hit: 0, cooldown: 0, patrol: startX};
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

function buildRoom(index) {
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
  status.textContent = `${roomLabel} // A/D TRAVERSE // J BREAK SEALS`;
  const label = document.querySelector('.depth-hud strong'); if (label) label.textContent = roomLabel;
}

function strikeTrainingEnemy() {
  const candidates = [...enemies, roomSeal].filter(candidate => candidate && candidate.visible && candidate.userData.hp > 0);
  const target = candidates.sort((a, b) => Math.abs(a.position.x - hero.position.x) - Math.abs(b.position.x - hero.position.x))[0];
  if (!target) { status.textContent = 'ALL ECHOES BROKEN // COMBAT LOOP COMPLETE'; return; }
  const dx = target.position.x - hero.position.x;
  if (!simCore.canHit(dx, heroState.face, 2.9)) { status.textContent = 'STRIKE MISSED // FACE THE ECHO'; return; }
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
  if (target.userData.kind === 'seal' && target.userData.hp <= 0) roomSealBroken[roomIndex] = true;
  status.textContent = target.userData.hp ? `${label} HIT // ${target.userData.hp} VITALITY REMAINING` : `${label} BROKEN // PASSAGE REVEALED`;
}

function respawnLabHero(reason) {
  heroState.hp = 3;
  heroState.x = -4.8;
  heroState.y = 0;
  heroState.vx = 0;
  heroState.vy = 0;
  heroState.grounded = true;
  projectiles.splice(0).forEach(shot => scene.remove(shot.mesh));
  status.textContent = `${reason} // RESPAWNED AT ROOM ANCHOR`;
}

function updateEnemyAI(dt, elapsed) {
  for (const foe of enemies) {
    if (!foe.visible || foe.userData.hp <= 0) continue;
    foe.userData.cooldown = Math.max(0, foe.userData.cooldown - dt);
    const dx = hero.position.x - foe.position.x;
    if (foe.userData.type === 'walker') {
      const alert = Math.abs(dx) < 6;
      if (alert) foe.position.x += Math.sign(dx) * 1.05 * dt;
      else foe.position.x = foe.userData.patrol + Math.sin(elapsed * .7 + foe.userData.patrol) * 1.1;
      if (Math.abs(dx) < 1.35 && foe.userData.cooldown <= 0) { heroState.x -= Math.sign(dx) * .35; heroState.hp = Math.max(0, heroState.hp - 1); heroState.hitCooldown = .7; foe.userData.cooldown = 1.1; status.textContent = `WALKER CONTACT // VITALITY ${heroState.hp}/3`; }
    } else if (Math.abs(dx) < 8 && foe.userData.cooldown <= 0) {
      const orb = new THREE.Mesh(new THREE.SphereGeometry(.11, 8, 8), material(palette.gold, palette.gold, 1.4));
      orb.position.set(foe.position.x, 1.65, .1);
      scene.add(orb);
      projectiles.push({mesh: orb, vx: Math.sign(dx) * 3.2, life: 3});
      foe.userData.cooldown = 1.8;
      status.textContent = 'SENTINEL CAST // KEEP MOVING';
    }
    foe.position.y = Math.sin(elapsed * 2.5 + foe.userData.patrol) * .04;
    foe.scale.setScalar(foe.userData.hit > 0 ? 1.12 : 1);
    foe.userData.hit = Math.max(0, foe.userData.hit - dt);
  }
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const shot = projectiles[i]; shot.life -= dt; shot.mesh.position.x += shot.vx * dt;
    if (Math.abs(shot.mesh.position.x - hero.position.x) < .35 && Math.abs(shot.mesh.position.y - (hero.position.y + 1.3)) < 1.3) { if (heroState.hitCooldown <= 0) heroState.hp = Math.max(0, heroState.hp - 1); heroState.hitCooldown = .7; status.textContent = `ECHO BOLT HIT // VITALITY ${heroState.hp}/3`; shot.life = 0; }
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
  hero = makeHero(); scene.add(hero);
  enemy = makeTrainingEnemy('walker', 2.4); enemies.push(enemy); scene.add(enemy);
  const sentinel = makeTrainingEnemy('sentinel', 5.8); enemies.push(sentinel); scene.add(sentinel);
  window.addEventListener('resize', resize);
  window.addEventListener('pointermove', event => { pointerX = (event.clientX / window.innerWidth - .5); pointerY = (event.clientY / window.innerHeight - .5); });
  window.addEventListener('keydown', event => {
    if (root.classList.contains('hidden')) return;
    const key = event.key.toLowerCase();
    if ([' ', 'arrowleft', 'arrowright', 'a', 'd', 'j', 'l', 'shift'].includes(key)) event.preventDefault();
    if (key === 'j' && heroState.attackCooldown <= 0) { heroState.attack = .42; heroState.attackCooldown = .55; attackPulse = .55; strikeTrainingEnemy(); }
    if ((key === ' ' || key === 'w' || key === 'arrowup') && heroState.grounded) { heroState.vy = 6.4; heroState.grounded = false; jumpPulse = 1; }
    if ((key === 'l' || key === 'shift') && heroState.dash <= 0) heroState.dash = .18;
    keys.add(key);
  });
  window.addEventListener('keyup', event => keys.delete(event.key.toLowerCase()));
  status.textContent = `A/D OR ARROWS MOVE • SPACE JUMP • J STRIKE • L DASH • ${simCore.backend}`;
  initialized = true;
  resize();
  animateLoop = function animate() {
    if (root.classList.contains('hidden')) { raf = 0; return; }
    raf = requestAnimationFrame(animateLoop);
    const dt = Math.min(clock.getDelta(), .05);
    const elapsed = clock.elapsedTime;
    const parts = hero.userData.parts;
    const axis = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0);
    if (axis) heroState.face = axis;
    const speed = heroState.dash > 0 ? 11 : 4.2;
    heroState.vx = simCore.stepHorizontal(heroState.vx, axis, dt, speed);
    heroState.x += heroState.vx * dt;
    heroState.x = THREE.MathUtils.clamp(heroState.x, -8.8, 8.8);
    if (heroState.x > 8.7 && roomIndex < 2) {
      if (!roomSealBroken[roomIndex]) { heroState.x = 8.62; status.textContent = `${roomLabel} SEAL SEALED // BREAK IT TO PROCEED`; }
      else { roomIndex += 1; heroState.x = -8.3; buildRoom(roomIndex); }
    }
    if (heroState.x < -8.7 && roomIndex > 0) { roomIndex -= 1; heroState.x = 8.3; buildRoom(roomIndex); }
    heroState.dash = Math.max(0, heroState.dash - dt);
    heroState.attack = Math.max(0, heroState.attack - dt);
    heroState.attackCooldown = Math.max(0, heroState.attackCooldown - dt);
    heroState.hitCooldown = Math.max(0, heroState.hitCooldown - dt);
    if (!heroState.grounded) { heroState.vy = simCore.stepVertical(heroState.vy, -16, dt); heroState.y += heroState.vy * dt; if (heroState.y <= 0) { heroState.y = 0; heroState.vy = 0; heroState.grounded = true; } }
    hero.position.x = THREE.MathUtils.damp(hero.position.x, heroState.x, 12, dt);
    hero.position.y = THREE.MathUtils.damp(hero.position.y, heroState.y, 16, dt);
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
    updateEnemyAI(dt, elapsed);
    if (heroState.hp <= 0) respawnLabHero('VANTA FALLEN');
    if (roomSeal?.visible) { roomSeal.rotation.y += dt * 1.2; roomSeal.position.y = 2.2 + Math.sin(elapsed * 2.4) * .16; roomSeal.userData.core.rotation.y -= dt * 2.1; roomSeal.userData.hit = Math.max(0, roomSeal.userData.hit - dt); roomSeal.scale.setScalar(roomSeal.userData.hit > 0 ? 1.15 : 1); }
    camera.position.x += (pointerX * .8 - camera.position.x) * Math.min(1, dt * 2);
    camera.position.y += (3.1 - pointerY * .45 - camera.position.y) * Math.min(1, dt * 2);
    camera.lookAt(pointerX * .35, 3, 0);
    particles.rotation.y += dt * .018;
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
