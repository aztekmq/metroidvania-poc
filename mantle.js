import * as THREE from 'three';

// Two narrow bands of cloth hang from the back of the collar. Simulate in
// world space so turning and taking off carry the loose ends along naturally.
// Shoulder location relative to the boot pivot in each action frame.
const collars = {
  idle:[-.17,1.85],ready:[-.11,1.8],windup:[-.11,1.7],slash:[.29,1.55],
  follow:[.13,1.48],air:[.12,1.49],land:[.17,1.18]
};
const runningCollar=[-.14,1.74];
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
    transparent:true,opacity:.84,depthWrite:false,depthTest:false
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

  function update(hero, time, dt, reset, lean, swing, pose) {
    const {face,x,y,vx} = hero;
    const top = nodes[0];
    const [dx,dy]=collars[pose] || runningCollar;
    top.set(x+face*dx-lean*dy,y+dy-index*.11,.41-index*.05);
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
  // Reuse three fading silhouettes. Sample on simulation ticks so the
  // spacing stays constant across displays and deterministic replays.
  const echoes=[];
  let next=0, interval=0;
  function trail(art,dt,active) {
    for (const copy of echoes) {
      if (!copy.visible) continue;
      copy.material.opacity-=dt*1.8;
      copy.visible=copy.material.opacity>0;
    }
    interval=Math.max(0,interval-dt);
    if (interval || !active || !art.visible) return;
    if (!echoes[next]) {
      const copy=art.clone();
      copy.material=art.material.clone();
      copy.material.blending=THREE.AdditiveBlending;
      copy.material.color.setHex(0x68dfff);
      copy.material.alphaTest=.01;
      copy.renderOrder=4.4;
      copy.castShadow=false;
      echoes.push(copy);
      scene.add(copy);
    }
    const copy=echoes[next];
    copy.geometry=art.geometry;
    copy.material.map=art.material.map;
    copy.material.opacity=.29;
    copy.position.copy(art.position);
    copy.rotation.copy(art.rotation);
    copy.scale.copy(art.scale);
    copy.visible=true;
    next=(next+1)%3;
    interval=.05;
  }
  let lean=0, velocity=0, lastSpeed=0, reset=true;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  return {
    reset() {
      reset=true;
      lean=velocity=lastSpeed=interval=0;
      for (const strip of bands) strip.hide();
      for (const copy of echoes) copy.visible=false;
    },
    update(hero, art, time, dt, attackTime, hurt, sword, landing) {
      const phase = hero.attack ? attackTime/.42 : 0;
      const strike = phase > .2 && phase < .6 ? Math.sin((phase-.2)*Math.PI/.4) : 0;
      // Wind back over the heel, drive into the cut, then settle over the boots.
      const acceleration=THREE.MathUtils.clamp((hero.vx-lastSpeed)/dt,-40,40);
      lastSpeed=hero.vx;
      let target = -.008*hero.vx-.0016*acceleration+.005*Math.sin(time*2.7);
      if (hurt) target = hero.face*(.07+.095*hurt/.18);
      else if (sword.guard) target = .055*hero.face;
      else if (hero.attack) {
        const windup=phase<.2 ? .11*Math.sin(phase*Math.PI/.32) : 0;
        const recoil=sword.connected && phase>.4 ? .055*Math.sin((phase-.4)*Math.PI/.6) : 0;
        target += hero.face*(windup-strike*(sword.combo===3 ? .128 : .082)+recoil);
      } else if (hero.climbing) target=hero.face*(-.085+.052*Math.sin(hero.y*9));
      else if (hero.dash) target = (hero.galeTime ? -.21 : -.105)*hero.face;
      else if (!hero.grounded) target -= hero.face*.009*hero.vy;
      else if (landing) target -= .084*hero.face*Math.sin(Math.PI*landing/.18);
      if (reduced.matches) target=0;
      velocity += ((target-lean)*1900-velocity*72)*dt;
      lean += velocity*dt;
      art.rotation.z=lean;
      trail(art,dt,hero.galeTime && !reduced.matches);
      for (const strip of bands) strip.update(hero,time,dt,reset || reduced.matches,lean,strike,art.name);
      reset=false;
    },
    draw(equipped) { if (!reset) for (const strip of bands) strip.draw(equipped); }
  };
}
