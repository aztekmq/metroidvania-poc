import * as THREE from 'three';
import {gateAt,paint,glow} from './scenery.js';
import {chambers,doors,SHAFT_X} from './routes.js';

function door(parent,x,y,color,active,scale=1) {
  const arch=gateAt(x,true);
  arch.position.set(x,y,-.4);
  arch.scale.setScalar(scale);
  arch.userData.light.material.color.setHex(color);
  arch.userData.light.visible=active;
  parent.add(arch);
  const crest=paint(parent,'seal',x,y+3.45*scale,{width:.83*scale,z:-.2,order:1,color:active?color:0x59536b});
  if (active) glow(crest,color,1.62*scale,0,.65,2);
  return arch;
}

export function buildRouteArt(parent,id,side,p,ascent,restored,gaps) {
  if (side===chambers.chapel) return;
  const brass=0xffb64b, ice=0x76eeff;
  if (side) {
    door(parent,-7.65,0,ice,true);
    if (side===chambers.span) {
      door(parent,7.65,0,ice,true);
      const wind=new THREE.Group();
      parent.add(wind);
      parent.userData.wind=wind;
      for (let i=0;i<26;i++) {
        const mote=glow(wind,ice,1.3,i/3-1,.83,4);
        mote.scale.set(.12,.85+i%4*.33,1);
      }
      for (const sign of [-1,1]) {
        const mark=glow(parent,ice,1.5,.08,.93,4);
        mark.scale.y=.47;
        mark.position.x=sign*3.84;
      }
    }
    return;
  }
  for (const place of doors(id,p)) {
    if (place===chambers.chapel) continue;
    door(parent,place.doors[id],0,place===chambers.kiln ? brass : ice,place!==chambers.span || p.gale,.93);
  }
  if (ascent) {
    const {ledge,need}=ascent;
    const middle=(ledge.left+ledge.right)/2;
    if (need==='hooks') {
      paint(parent,'pillar',SHAFT_X-.48,-1.5,{height:8,z:-.6,anchor:0,order:1,color:0xaa936c});
      for (let i=0;i<8;i++) {
        paint(parent,'lamp',SHAFT_X-.16,.05+i*.63,
          {width:.18,height:.69,anchor:0,z:.1,crop:[648,42,684,222],color:0xffc64d,order:3});
        const glint=glow(parent,brass,.54,.12+i*.63,.94,4);
        glint.position.x=SHAFT_X-.15;
      }
    }
    door(parent,middle,ledge.y,need==='hooks'?brass:ice,p[need],.74);
    if (id===12 && !p.drained) {
      parent.userData.valve=paint(parent,'seal',middle,ledge.y+1.06,{width:1.7,z:.3,order:3});
      glow(parent.userData.valve,brass,2.2,0,.6,3);
    }
  }
  if (restored) {
    if (id===3 || id===12) door(parent,6.4,0,0x77ffbd,true);
    for (const {left,right} of gaps) {
      const n=Math.ceil((right-left)*5);
      for(let i=0;i<=n;i++) {
        const glint=glow(parent,0x81ffe7,.43,-.055,.68,3);
        glint.position.x=THREE.MathUtils.lerp(left,right,i/n);
      }
    }
  }
}

export function animateRouteArt(parent,time) {
  const {wind,valve}=parent.userData;
  if (wind) wind.children.forEach((mote,i)=>{
    mote.position.y=(i*.35+time*(1.9+i%4))%9-1.8;
    mote.position.x=.38*Math.sin(time*3+i*21);
    mote.material.rotation=.2*Math.sin(i+time);
  });
  if (valve) valve.rotation.z=.16*Math.sin(time);
}
