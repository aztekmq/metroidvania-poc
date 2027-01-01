import * as THREE from 'three';
import {frames, images} from './character-art.js';

const textures = {};
const geometries = new Map();

export async function loadCharacterArt() {
  await Promise.all(Object.entries(images).map(async ([sheet, image]) => {
    try {
      await image.decode();
      const texture = new THREE.Texture(image);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.needsUpdate = true;
      textures[sheet] = texture;
    } catch (error) {
      console.warn(`Character sheet unavailable: ${sheet}`, error);
    }
  }));
}

// Every vertex keeps its original pixel coordinates relative to the boots.
// Clipping the irregular gaps between poses avoids bleeding adjacent artwork.
function geometryFor(pose) {
  if (geometries.has(pose)) return geometries.get(pose);
  const {sheet, pivot, floor, pixels, rows} = frames[pose];
  const image = images[sheet];
  const shape = new THREE.PlaneGeometry(1, 1, 1, rows.length - 1);
  const {position, uv} = shape.attributes;
  rows.forEach(([y, left, right], row) => {
    for (const [side, x] of [left, right].entries()) {
      position.setXYZ(2 * row + side, (x - pivot) / pixels, (floor - y) / pixels, 0);
      uv.setXY(2 * row + side, x / image.naturalWidth, 1 - y / image.naturalHeight);
    }
  });
  geometries.set(pose, shape);
  return shape;
}

export function createCharacter(pose, height, order) {
  const material = new THREE.MeshBasicMaterial({
    transparent: true, alphaTest: .09, depthTest: false, depthWrite: false, toneMapped: false, fog: false
  });
  const mesh = new THREE.Mesh(geometryFor(pose), material);
  // Geometry and textures live for the campaign, each actor owns its material.
  mesh.userData.sharedArt = true;
  mesh.userData.height = height;
  mesh.castShadow = true;
  mesh.renderOrder = order;
  setPose(mesh, pose, 1);
  return mesh;
}

export function setPose(mesh, pose, direction) {
  if (!textures[frames[pose].sheet]) {
    pose = mesh.renderOrder === 5 ? (textures.pilgrim ? 'idle' : 'ready') : 'walker';
  }
  const frame = frames[pose];
  const height = mesh.userData.height;
  mesh.scale.set(height * frame.facing * direction, height, 1);
  if (mesh.name === pose) return;
  mesh.name = pose;
  mesh.visible = Boolean(textures[frame.sheet]);
  if (mesh.visible) {
    mesh.material.map = textures[frame.sheet];
    mesh.geometry = geometryFor(pose);
  }
}
