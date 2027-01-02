import * as THREE from 'three';

// Two narrow bands of cloth hang from the back of the collar. Simulate in
// world space so turning and taking off carry the loose ends along naturally.
const segments = 12;
const width = [1,.83,.54,.04,-.78,-1];
const embroidery = [0x401219,0xe9ba65,0x852c27,0xbf5141,0x521629,0x311020];
const briar = [0x153037,0xffdf88,0x258779,0x62d0a5,0x16534f,0x15212b];

function band(scene, index) {
  const geometry = new THREE.PlaneGeometry(1,1,width.length-1,segments);
  const positions = geometry.attributes.position;
  positions.setUsage(THREE.DynamicDrawUsage);
  const colors = new THREE.BufferAttribute(new Float32Array(positions.count*3),3);
  geometry.setAttribute('color',colors);
  const cloth = new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({
    side:THREE.DoubleSide,vertexColors:true,toneMapped:false,fog:false,
    transparent:true,depthWrite:false,depthTest:false
  }));
  cloth.frustumCulled = false;
  cloth.visible = false;
  cloth.renderOrder = 4.5;
  scene.add(cloth);
  const rest = (index ? 1.67 : 2.03)/segments;
  const nodes = Array.from({length:segments+1},()=>new THREE.Vector3());
  const old = nodes.map(p=>p.clone());
  const delta = new THREE.Vector3();
  let lastPalette;

  function update(hero, time, dt, reset, lean, swing) {
    const {face,x,y,vx} = hero;
    const top = nodes[0];
    top.set(x-face*.32-lean*1.9,y+1.94-index*.13,.41-index*.05);
    for (let i=1;i<=segments;i++) {
      const p = nodes[i];
      if (reset) {
        p.set(top.x-face*i*rest*.48,top.y-i*rest*.87,top.z);
      } else {
        delta.subVectors(p,old[i]).multiplyScalar(.964);
        const gust = Math.sin(time*4.8-i*.5+index);
        const wind = -face*(8+index*8+gust*5+swing*36)-vx*3;
        delta.x += wind*dt*dt;
        delta.y += (-24+4*gust+Math.abs(vx)*2.3+swing*19)*dt*dt;
        delta.z += gust*5*dt*dt;
      }
      old[i].copy(p);
      if (!reset) p.add(delta);
    }
    // Correct the length of each link while keeping the collar pinned.
    for (let pass=0;pass<4;pass++) {
      for (let i=1;i<=segments;i++) {
        const p=nodes[i], previous=nodes[i-1];
        delta.subVectors(p,previous);
        const factor = (1-rest/Math.max(.0001,delta.length()))*(i===1 ? 1 : .5);
        if (i>1) previous.addScaledVector(delta,factor);
        p.addScaledVector(delta,-factor);
        p.y=Math.max(p.y,y+.09);
      }
    }
  }

  function draw(equipped) {
    cloth.visible = true;
    const palette = equipped ? briar : embroidery;
    for (let i=0;i<=segments;i++) {
      const p=nodes[i];
      delta.subVectors(nodes[Math.min(i+1,segments)],nodes[Math.max(0,i-1)]).normalize();
      const size=(index ? .083 : .13)*(1-.44*i/segments)*(i===segments ? .05 : 1);
      for (let j=0;j<width.length;j++) {
        const at=i*width.length+j;
        positions.setXYZ(at,p.x-delta.y*width[j]*size,p.y+delta.x*width[j]*size,p.z+Math.abs(width[j])*.045);
        if (palette!==lastPalette) {
          const color = new THREE.Color(palette[j]).multiplyScalar(.76+.24*Math.sin(i+index));
          colors.setXYZ(at,color.r,color.g,color.b);
        }
      }
    }
    if (palette!==lastPalette) colors.needsUpdate=true;
    lastPalette=palette;
    positions.needsUpdate=true;
  }
  return {update,draw,hide:()=>{ cloth.visible=false; }};
}

export function createMantle(scene) {
  const bands=[band(scene,0),band(scene,1)];
  let lean=0, velocity=0, reset=true;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  return {
    reset() { reset=true; lean=velocity=0; for (const strip of bands) strip.hide(); },
    update(hero, art, time, dt, attackTime, hurt, guard, combo) {
      const phase = hero.attack ? attackTime/.42 : 0;
      const strike = phase > .2 && phase < .6 ? Math.sin((phase-.2)*Math.PI/.4) : 0;
      // Wind back over the heel, drive into the cut, then settle over the boots.
      let target = -.008*hero.vx+.005*Math.sin(time*2.7);
      if (hurt) target = .115*hero.face;
      else if (guard) target = .055*hero.face;
      else if (hero.attack) target += hero.face*(phase<.2 ? .09 : -strike*(combo===3 ? .128 : .082));
      else if (hero.dash) target = -.105*hero.face;
      if (reduced.matches) target=0;
      velocity += ((target-lean)*1900-velocity*72)*dt;
      lean += velocity*dt;
      art.rotation.z=lean;
      for (const strip of bands) strip.update(hero,time,dt,reset || reduced.matches,lean,strike);
      reset=false;
    },
    draw(equipped) { if (!reset) for (const strip of bands) strip.draw(equipped); }
  };
}
