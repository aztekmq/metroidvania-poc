import {loadLandmarks, placeLandmarks} from './landmarks.js';
import {BELL_X} from './traversal.js';
import * as THREE from 'three';
import {crops, landscape} from './environment-art.js';

const textures = {};
const background = document.querySelector('.depth-landscape');
const playZ = .48;
const tileWidth = 12;
const relics = new Set(['pillar','lamp','banner','gate']);

export async function loadScenery() {
  loadLandmarks();
  const loader = new THREE.TextureLoader();
  await Promise.all(['stonework','relics'].map(async sheet => {
    const map = await loader.loadAsync(landscape(sheet));
    map.colorSpace = THREE.SRGBColorSpace;
    map.userData.shared = true;
    textures[sheet] = map;
  }));
  // One soft light falloff shared by lanterns, spells and pickups.
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const light = ctx.createRadialGradient(64,64,0,64,64,64);
  for (const [radius, alpha] of [[0,1],[.1,.76],[.3,.32],[.7,.06],[1,0]]) {
    light.addColorStop(radius, 'rgba(255,255,255,' + alpha + ')');
  }
  ctx.fillStyle = light;
  ctx.fillRect(0,0,128,128);
  textures.glow = new THREE.CanvasTexture(canvas);
  textures.glow.userData.shared = true;
}

export function glow(parent, color, size, y = 0, opacity = .7, order = 2) {
  const mat = new THREE.SpriteMaterial({map:textures.glow, color, transparent:true,
    blending:THREE.AdditiveBlending, opacity, depthWrite:false, depthTest:false, toneMapped:false, fog:false});
  const sprite = new THREE.Sprite(mat);
  sprite.position.y = y;
  sprite.scale.set(size, size, 1);
  sprite.renderOrder = order;
  parent.add(sprite);
  return sprite;
}

export function paint(parent, name, x, y, {width, height, z = playZ, anchor = .5, color = 0xffffff,
    order = 1, crop = crops[name]} = {}) {
  const [left,top,right,bottom] = crop;
  const ratio = (right-left)/(bottom-top);
  width ??= height * ratio;
  height ??= width / ratio;
  const map = textures[relics.has(name) ? 'relics' : 'stonework'];
  const geometry = new THREE.PlaneGeometry(width, height);
  geometry.translate(0, height * (.5 - anchor), 0);
  const uv = geometry.attributes.uv;
  for (let i=0; i<4; i++) {
    uv.setXY(i, (i%2 ? right : left) / map.image.width, 1 - (i<2 ? top : bottom) / map.image.height);
  }
  const material = new THREE.MeshBasicMaterial({map, color, transparent:true, alphaTest:.045,
    depthWrite:false, toneMapped:false, fog:false});
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = name;
  mesh.position.set(x,y,z);
  mesh.renderOrder = order;
  parent.add(mesh);
  return mesh;
}

// Slice the bridge texture at the collision edges. Never stretch a whole
// arch into a short remnant of stone or fill the space below a pit.
export function addFloor(parent, gaps) {
  let left = -24;
  for (const gap of [...gaps, {left:24}]) {
    while (left < gap.left) {
      const right = Math.min(gap.left, (Math.floor(left/tileWidth)+1)*tileWidth);
      const u = (left/tileWidth - Math.floor(left/tileWidth))*1536;
      const width = right-left;
      paint(parent,'bridge',(left+right)/2,.04,{width, anchor:1,
        color:0xcccccf, crop:[u,49,u + width*1536/tileWidth,350]});
      left = right;
    }
    left = gap.right;
  }
}

export function addLedge(parent, platform) {
  const name = platform.collapseDelay ? 'cracked' : platform.amplitude ? 'chain' : 'stone';
  return paint(parent, name, (platform.left+platform.right)/2, platform.y+.04,
    {width:platform.right-platform.left, anchor:1, order:2});
}

export function addHazard(parent, entry, gaps) {
  // Exposed hazards sit at the damage threshold. In a pit the red teeth
  // remain well below the walkable surface so they never resemble a bridge.
  const cuts = [entry.left, ...gaps.flatMap(g=>[g.left,g.right]).filter(x=>x>entry.left && x<entry.right), entry.right];
  for (let i=1; i<cuts.length; i++) {
    const width = cuts[i]-cuts[i-1], x = (cuts[i]+cuts[i-1])/2;
    const pit = gaps.some(g=>x>=g.left && x<=g.right);
    const height = pit ? .55 : .32;
    const sourceWidth = Math.min(412, width*141/height);
    const thorns = paint(parent,'thorns', x, pit ? -.87 : .28, {width, height, anchor:1,
      crop:[1325-sourceWidth/2,821,1325+sourceWidth/2,962], order:3});
    glow(thorns, 0xff301e, width*1.25, -.16, .48, 3);
  }
}

export function gateAt(x, open) {
  const root = new THREE.Group();
  root.position.set(x,0,.04);
  paint(root,'gate',0,0,{height:5.1,anchor:0,z:0});
  root.userData.light = glow(root,0xffac49,3.2,1.2);
  root.visible = open;
  return root;
}

export function dressRoom(parent, room, drained, progress) {
  const variant = room.id % 6;
  const tone = [0xa5bdc7,0xc4b8bf,0x92b4af,0xc6aea6][Math.floor(room.id/6)];
  background.style.backgroundImage = 'url("' + landscape(room.theme) + '")';
  background.style.backgroundPosition = [50,24,72,34,84,44][variant] + '% 40%';
  parent.userData.zoom = [1.06,1.34,1.18,1.22,1.38,1.1][variant];
  parent.userData.lights = [];
  for (const side of [-1,1]) {
    const inset = variant === (side === -1 ? 1 : 4);
    const column = paint(parent,'pillar',side*(inset ? 8.6 : 11.2),-1.9,
      {height:13.6,z:-4.2,anchor:0,color:tone,order:-3});
    column.scale.x = -side;
    if (room.boss || (variant + side + 1) % 3 === 0 || room.theme === 'choir') {
      paint(parent,'banner',side*(inset ? 6.6 : 9.1),11.5,
        {height:room.boss ? 8 : 6.5,z:-3.4,anchor:1,color:tone,order:-2});
    }
    if (room.bell && side === 1) continue;
    const height = 4.6 + ((variant+side+1)%3)*.77;
    const lamp = paint(parent,'lamp',side*(variant===2 ? 4.9 : 6.3),9.75,
      {height,z:-1.65,anchor:1,order:-1});
    const light = glow(lamp,0xff952d,2.45,-height*.725,.8,-1);
    parent.userData.lights.push({lamp,light,side});
  }
  placeLandmarks(parent,room,progress,paint,glow);
  if (room.bell) {
    const bell = paint(parent,'bell',BELL_X,6.6,{height:2.95,z:0});
    bell.userData.light = glow(bell,0xffbe57,3.4,-.7,.25);
    parent.userData.bell = bell;
  }
  if (room.id === 17) {
    const water = glow(parent,0x36dfc4,1,.25,.46,0);
    water.scale.set(22,2,1);
    water.position.y = drained ? -1 : .25;
    parent.userData.reservoir = {water,drained};
  }
}

export function animateScenery(parent, camera, time) {
  const {zoom,lights,reservoir,machinery} = parent.userData;
  for (const {mesh,speed} of machinery) mesh.rotation.z = time*speed;
  background.style.transform = 'translate(' + (-camera.position.x*.28) + '%,0) scale(' + zoom + ')';
  for (const {lamp,light,side} of lights) {
    lamp.rotation.z = .032*Math.sin(time*1.4+side);
    light.material.opacity = .73 + .095*Math.sin(time*5.6+side) + .07*Math.sin(time*13);
  }
  if (reservoir) reservoir.water.position.y = (reservoir.drained ? -1 : .25) + .07*Math.sin(time*1.4);
}

// A tapered arc extends the painted blade to the outer edge sampled by the
// combat rig. Scale and mirror it about the player's pivot during each strike.
export function makeSlashArc() {
  const shape = new THREE.PlaneGeometry(1,1,32,2);
  const {position} = shape.attributes;
  const colors = [];
  for (let row=0; row<3; row++) {
    for (let i=0; i<=32; i++) {
      const angle = (i/32 - .5)*2.26;
      const taper = Math.sin(Math.PI*i/32);
      const radius = 1 - [0,.024,.33][row]*taper;
      position.setXYZ(row*33+i, Math.cos(angle)*radius, Math.sin(angle)*radius,0);
      const brightness = [1,.8,.42][row];
      colors.push(brightness,brightness*(row ? .52 : .97),brightness*(row ? .18 : .84),[1,.67,0][row]*taper);
    }
  }
  shape.setAttribute('color',new THREE.Float32BufferAttribute(colors,4));
  const mesh = new THREE.Mesh(shape,new THREE.MeshBasicMaterial({
    vertexColors:true, transparent:true, depthTest:false, depthWrite:false, side:THREE.DoubleSide,
    blending:THREE.AdditiveBlending, toneMapped:false, fog:false
  }));
  mesh.visible = false;
  mesh.renderOrder = 6;
  return mesh;
}
