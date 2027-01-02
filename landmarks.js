import * as THREE from 'three';

// Paint the brasswork and trailing ivy once at load. Each instance below
// is a world-space prop behind the playable ledges, with its own depth.
let brass, ivy;
function texture(draw) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1024;
  draw(canvas.getContext('2d'));
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.userData.shared = true;
  return map;
}

function millwheel(ctx) {
  ctx.translate(512,512);
  const tau = Math.PI*2;
  const metal = ctx.createLinearGradient(-180,-435,180,415);
  for (const [k,c] of [[0,'#aa8460'],[.15,'#4e3e32'],[.31,'#242837'],[.48,'#926144'],[.53,'#302735'],[.76,'#67503d'],[1,'#151821']]) metal.addColorStop(k,c);
  const repeat = (n,fn)=>{
    ctx.save();
    for (let i=0;i<n;i++) { fn(i); ctx.rotate(tau/n); }
    ctx.restore();
  };
  function relief(path,w) {
    for (const [size,ink] of [[w+10,'#090f18'],[w+5,'#a67b50'],[w,metal],[w*.6,'#151d24'],[w*.36,metal]]) {
      ctx.lineWidth=size;
      ctx.strokeStyle=ink;
      ctx.stroke(path);
    }
  }
  function rim(radius,w) {
    const path = new Path2D();
    path.arc(0,0,radius,0,tau);
    relief(path,w);
  }
  function stud(x,y,r) {
    ctx.beginPath();
    ctx.arc(x,y,r,0,tau);
    ctx.fillStyle='#16171f';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x-1,y-1,r*.62,0,tau);
    ctx.fillStyle='#b6915c';
    ctx.fill();
  }
  repeat(72,()=>{
    const tooth=new Path2D('M -16 448 L -13 489 L -9 498 L 9 498 L 13 489 L 16 448 Z');
    ctx.fillStyle=metal;
    ctx.fill(tooth);
    ctx.lineWidth=4;
    ctx.strokeStyle='#161824';
    ctx.stroke(tooth);
    ctx.fillStyle='#916d49';
    ctx.fillRect(-10,488,20,4);
  });
  repeat(12,()=>{
    relief(new Path2D('M 0 68 L 0 401'),31);
    relief(new Path2D('M 0 170 Q 0 260 100 375 Q 130 370 146 329'),11);
    ctx.save();
    ctx.scale(-1,1);
    relief(new Path2D('M 0 170 Q 0 260 100 375 Q 130 370 146 329'),11);
    ctx.restore();
    relief(new Path2D('M 0 232 L -23 282 L 0 324 L 23 282 Z'),9);
    stud(0,282,10);
  });
  for (const [radius,weight] of [[456,26],[427,12],[382,35],[171,8],[128,25],[76,52],[35,9]]) rim(radius,weight);
  repeat(96,i=>{
    stud(0,382,6);
    stud(0,456,5);
    ctx.fillStyle='#b49463';
    ctx.fillRect(-1,411,2,i%4===0 ? 13 : 6);
  });
  repeat(24,()=>{
    stud(0,128,6);
    relief(new Path2D('M -16 402 L 0 422 L 16 402'),4);
  });
  stud(0,0,26);
}

function foliage(ctx) {
  let seed=743;
  const random=()=>((seed=seed*16807%2147483647)/2147483647);
  for (let i=0;i<48;i++) {
    const length=120+random()**2*860;
    const x=random()*935+42;
    const phase=random()*6;
    let px=x, py=-12;
    for (let y=0;y<length;y+=7+random()*12) {
      const dx=x+Math.sin(y*.02+phase)*14+Math.sin(y*.006)*18;
      ctx.beginPath();
      ctx.moveTo(px,py);
      ctx.lineTo(dx,y+2);
      ctx.lineWidth=1.8+(1-y/length)*3;
      ctx.strokeStyle='#302e22';
      ctx.stroke();
      px=dx; py=y;
      ctx.save();
      ctx.translate(dx,y);
      ctx.rotate((random()-.5)*2.6);
      const size=.28+random()*.8;
      ctx.scale(size,size);
      ctx.beginPath();
      ctx.moveTo(0,0);
      ctx.bezierCurveTo(20,7,6,29,0,36);
      ctx.bezierCurveTo(-5,28,-21,6,0,0);
      ctx.fillStyle=['#132221','#456041','#1a3930','#526640','#283827','#17232c'][Math.floor(random()*6)];
      ctx.fill();
      ctx.fillStyle='#ddd57259';
      ctx.fillRect(-.7,1,1.4,26);
      ctx.restore();
    }
  }
}

export function loadLandmarks() {
  brass ??= texture(millwheel);
  ivy ??= texture(foliage);
}

export function placeLandmarks(parent,room,progress,paint,glow) {
  const props=[];
  parent.userData.machinery = props;
  const cleared = progress.thornMantle;
  const layer=(map,x,y,z,size,color)=>{
    const object=new THREE.Mesh(new THREE.PlaneGeometry(size,size),
      new THREE.MeshBasicMaterial({map,color,transparent:true,alphaTest:.04,depthWrite:false,toneMapped:false,fog:false}));
    object.renderOrder=-4;
    object.position.set(x,y,z);
    parent.add(object);
    return object;
  };
  const wheel=(x,y,size,speed,depth=-4.7)=>{
    // Bearing piers extend behind the bridge, even in a wide viewport.
    if (depth===-4.7 || depth===-5) {
      paint(parent,'pillar',x,-3.2,{height:y+3.7,anchor:0,z:depth-.55,color:0x776c61,order:-5});
    }
    const mesh=layer(brass,x,y,depth,size,room.theme==='reservoir'?0x8baca8:0xbda698);
    mesh.name='millwheel';
    mesh.material.opacity=room.theme==='floodline' ? .79 : .88;
    props.push({mesh,speed:progress.drained && room.id===3 ? (speed || .1) : speed});
  };
  const arch=(x,h,color=0x968199)=>{
    paint(parent,'gate',x,-2.4,{height:h+1.75,anchor:0,z:-5.4,color,order:-5});
  };
  const votive=(x,h,size=1.4)=>{
    const lamp=paint(parent,'lamp',x,h,{height:size*4,anchor:1,z:-3.6,order:-2});
    const light=glow(lamp,0xffae58,size*1.65,-size*2.9,.77,-1);
    parent.userData.lights.push({lamp,light,side:x});
  };
  const shrine=(x,size)=>{
    arch(x,size,0xb8a398);
    const glass=paint(parent,'seal',x,size*.61,{width:size*.26,z:-4.9,color:0x94879b,order:-4});
    glow(glass,0xffb365,size*.52,0,.56,-3);
  };
  if (room.layout==='chapel' || room.id===4) {
    const sanctuary=room.layout==='chapel';
    const lamps=[];
    for (const side of [-1,1]) {
      const curtain=layer(ivy,side*6.8,8.1,-2.2,9.4,0xbbe5d4);
      curtain.scale.x=side;
      curtain.renderOrder=-1;
      if (sanctuary) arch(side*5.8,9.8,0x868775);
      for (let i=0;i<3;i++) {
        votive(side*(3.55+i*1.55),9.4,1.24-i*.15);
        lamps.push(parent.userData.lights.at(-1).light);
      }
    }
    parent.userData.grove = {lamps,lit:false};
    if (cleared) lightGrove(parent);
    return;
  }

  if (room.layout==='kiln') {
    wheel(-5.4,5.2,8,-.15);
    wheel(2,3.9,7.4,.17);
    wheel(6.4,7.22,4,-.25);
    for (const x of [-3,0,3]) votive(x,10,1.2);
    return;
  }
  if (room.layout==='aerie') {
    for (const x of [-7,0,7]) arch(x,x ? 8.4 : 11.6,0x908dc8);
    for (const x of [-4.5,4.5]) {
      const pennant=paint(parent,'banner',x,9.4,{height:6.3,z:-3.9,anchor:1,color:0xa3cbff,order:-2});
      glow(pennant,0x75bfff,5.8,-5,.63,-1);
    }
    return;
  }
  if (room.layout==='span') {
    for (const x of [-5,5]) {
      paint(parent,'bell',x,6.45,{height:2.75,z:-4.9,order:-4,color:0xb9bef3});
      paint(parent,'lamp',x,7.2,{height:6,width:.18,anchor:0,crop:[648,42,684,309],z:-5,order:-5});
    }
    return;
  }

  switch (room.id) {
    case 1: wheel(-6.4,1.35,8,.087); break;
    case 2: shrine(4.3,8.7); arch(-5.5,6.4); break;
    case 3: wheel(-2.8,3.2,9,0); wheel(3.35,5.15,4.45,-.19); break;
    case 5: arch(6.2,11,0xdecca7); wheel(6.2,6.25,3.8,.06); break;
    case 6: for (let i=-3;i<=3;i++) votive(1.55*i,9,1.28+Math.abs(i)*.29); break;
    case 7: arch(0,13,0xd5c3af); arch(-5,9); arch(5,9); break;
    case 9:
      for (const x of [-4.8,0,4.8]) {
        paint(parent,'lamp',x,7.2,{height:5,anchor:0,crop:[648,42,684,309],width:.19,z:-5.1,color:0x8f8295,order:-5});
        const bell=paint(parent,'bell',x,x ? 6.65 : 5.7,{height:x ? 2.1 : 3,z:-5,color:0x8f8295,order:-4});
        if (progress.bellRung) glow(bell,0xffca63,4,-.8,.65,-3);
      }
      break;
    case 10: shrine(-2.7,8.6); shrine(2.7,8.6); break;
    case 11: arch(5.7,10); for (const x of [-5.7,-3.7,-1.7]) votive(x,10,2+x*.12); break;
    case 12: wheel(-4,1.6,6,-.24); wheel(4,1.6,6,.24); break;
    case 13: wheel(0,4.6,13,.13,-5); wheel(0,4.6,4.6,-.22,-3.8); break;
    case 14: wheel(-4.3,4.9,6,.28); wheel(.05,5.8,3.2,-.52); wheel(4.5,4.8,6.2,.27); break;
    case 15: arch(-4.5,11); wheel(5,1.2,9,.22); break;
    case 16: shrine(1.45,10); wheel(-6.3,4.5,4.1,0); break;
    case 17: wheel(-5,2.9,10,.18); arch(6,9.2); break;
    case 18: for (const x of [-8,-4,0,4,8]) arch(x,6.8+Math.abs(x)*.38); break;
    case 19: for (const x of [-5,0,5]) shrine(x,x ? 8 : 10.5); break;
    case 20: arch(5,12,0xf5ce9b); votive(-2,9,1.9); votive(1,9,1.6); break;
    case 21: if (!progress.bossDefeated) shrine(0,12); break;
    case 22: for (let i=-4;i<=4;i++) votive(i*1.8,9,2+.58*Math.cos(i*1.5)); break;
    case 23: {
      const dawn=glow(parent,0xffdb8e,12,5,.8,-2);
      dawn.position.x=6.5;
      arch(7,11.8,0xffdeba);
      break;
    }
  }
}

export function lightGrove(parent) {
  const grove=parent.userData.grove;
  if (!grove || grove.lit) return;
  grove.lit=true;
  for (const light of grove.lamps) {
    light.material.color.setHex(0x54ffbd);
    light.scale.multiplyScalar(1.9);
  }
}
