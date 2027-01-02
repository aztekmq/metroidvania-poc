import {DT, BALCONY, EAST_LEDGE, BELL_X, LEAP, practiceRun, practiceJump, practiceTick} from './traversal.js';
import * as THREE from 'three';
import {addFloor, glow, paint} from './scenery.js';
import {createCharacter, setPose} from './character-mesh.js';
import {effect} from './audio.js';

const chapters = [
  ['choir','The silent bell','Once, the great bell of Vanta rang at dawn. Each note carried the name of someone the city had lost.'],
  ['sunken','The Warden of Tides','When the flood came, the Warden stole the bell’s clapper. One by one, the living forgot the dead.'],
  ['floodline','The last Pilgrim','You still remember one name. Cross the Floodline, recover the clapper and ring the bell. Beyond it, the Warden waits.']
];
const root = document.querySelector('#depth-prototype');
const panel = document.querySelector('#vision');
const sky = document.querySelector('#vision-landscape');
const next = panel.querySelector('#vision-next');
const skip = panel.querySelector('#intro-skip');
const jump = panel.querySelector('#try-jump');
const cue = panel.querySelector('#demo-cue');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
export const inVision = () => !panel.hidden;

// Render the story and the practice jump with the same painted actors and
// renderer as the campaign. These scenes never move the real character.
export function showVision(renderer, dispose, core, training, finish) {
  if (inVision()) return;
  const camera = new THREE.PerspectiveCamera(43,1,.1,60);
  let world, actor, halo, bell, fire, motes, stage, frame, previous, elapsed;
  let manual = false, run = practiceRun(), accumulator = 0, rest = 0;
  const origin = 5.5;
  const touch = document.documentElement.classList.contains('touch-device');
  const action = touch ? 'Tap Jump' : 'Press Space';
  panel.hidden = sky.hidden = false;
  root.classList.add('watching');
  panel.classList.toggle('training',training);
  skip.hidden = training;
  jump.hidden = cue.hidden = !training;
  panel.querySelector('#vision-progress').hidden = training;
  jump.textContent = touch ? 'Jump' : 'Jump · Space';

  function shot(index) {
    if (world) dispose(world);
    world = new THREE.Scene();
    stage = index;
    elapsed = 0;
    actor = halo = bell = null;
    const [theme,title,body] = training
      ? ['reservoir','Echo Step',action + ' to leap. At the highest point, jump again. Try it here, then go left to the bell in the Choir Gallery.']
      : chapters[index];
    sky.style.backgroundImage = 'url("assets/environments/' + theme + '.png")';
    panel.querySelector('#vision-chapter').textContent = training ? 'Ability  ·  Double jump' : 'Prologue    /    0' + (index+1);
    panel.querySelector('#vision-title').textContent = title;
    panel.querySelector('#vision-text').textContent = body;
    next.textContent = training ? 'Continue' : index === 2 ? 'Enter the Floodline' : 'Next   →';
    for (const [i,bar] of panel.querySelectorAll('#vision-progress i').entries()) bar.classList.toggle('lit',i<=index);
    if (!reduced.matches) panel.querySelector('.vision-copy').animate([{opacity:.15,transform:'translateY(7px)'},{opacity:1,transform:'none'}],{duration:520});

    for (const side of [-1,1]) {
      paint(world,'pillar',side*5.9,-2,{height:14,anchor:0,z:-4,order:1,color:0x898995});
      paint(world,'banner',side*4.2,9,{height:6,anchor:1,z:-2,order:2});
    }
    const lamp = paint(world,'lamp',-2.98,9,{height:6.6,anchor:1,z:1.8,order:7});
    fire = glow(lamp,0xff9746,2.7,-4.8,.8,8);
    if (training || index > 0) {
      addFloor(world,[]);
      const boss = !training && index === 1;
      if (boss) paint(world,'gate',0,0,{height:6.9,anchor:0,z:-1,order:2});
      actor = createCharacter(boss ? 'warden' : 'idle',boss ? 4.1 : training ? 2.1 : 3.6,5);
      actor.position.z = .48;
      world.add(actor);
      halo = glow(world,boss ? 0xff562d : 0xfad284,5,2,.5,3);
      if (training) {
        for (const {left,right,y} of [BALCONY,EAST_LEDGE]) {
          paint(world,'stone',(left+right)/2-origin,y+.04,{width:right-left,anchor:1,order:2});
        }
        const target = paint(world,'bell',BELL_X-origin,5.1,{height:1.4,order:3});
        glow(target,0xffda74,2,-.2,.7,4);
        halo.material.color.setHex(0x6ff5ff);
        halo.scale.set(3,.65,1);
      }
    } else {
      bell = paint(world,'bell',0,5.75,{height:3.8,anchor:1,order:4});
      halo = glow(bell,0xffc66e,5,-2.9,.8,5);
      effect('bell');
    }
    const points = new Float32Array(240*3);
    for (let i=0;i<points.length;i+=3) {
      points[i] = Math.random()*18 - 9;
      points[i+1] = Math.random()*10-2;
      points[i+2] = Math.random()*7-4;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.BufferAttribute(points,3));
    motes = new THREE.Points(geometry,new THREE.PointsMaterial({color:0xffdc96,size:.037,transparent:true,opacity:.88,depthWrite:false,blending:THREE.AdditiveBlending}));
    motes.renderOrder = 9;
    world.add(motes);
    if (training) cue.textContent = 'Watch the second jump';
    else if (index === 1) effect('warning');
  }

  function leap(player) {
    if (player && (!manual || run.phase !== 'air')) {
      run = practiceRun();
      manual = true;
      accumulator = 0;
      previous = performance.now();
    }
    if (!practiceJump(run)) return;
    halo.position.set(run.x-origin,run.y,.5);
    cue.textContent = run.jumps === 1 ? (player ? action + ' again' : 'First jump') : 'Second jump';
    if (player) effect(run.jumps === 1 ? 'jump' : 'echo');
  }
  function practice(dt) {
    if (!manual && !reduced.matches) {
      rest += dt;
      if (run.phase !== 'air' && rest > (run.phase === 'ready' ? .6 : 1.35)) {
        run = practiceRun();
        leap(false);
      }
    }
    accumulator += manual ? dt : dt*.65;
    while (accumulator >= DT) {
      if (!manual && run.jumps === 1 && run.vy <= .55 && run.phase === 'air') leap(false);
      if (run.phase === 'air') {
        practiceTick(run,core);
        if (run.phase !== 'air') {
          rest = 0;
          const success = run.phase === 'landed';
          cue.textContent = success ? (manual ? 'Double jump complete' : 'Land beneath the bell')
            : 'Missed. Jump again at the peak.';
          if (manual) effect(success ? 'shard' : 'land');
        }
      }
      accumulator -= DT;
    }
    if (reduced.matches && !manual && run.phase === 'ready') cue.textContent = action + ' to try';
    actor.position.set(run.x-origin,run.y,.48);
    halo.material.opacity = run.phase === 'air' ? Math.max(0,run.vy/LEAP) : 0;
    setPose(actor,run.phase === 'air' ? 'air' : 'idle',-1);
  }
  function render(now) {
    if (panel.hidden) return;
    const dt = previous && !document.hidden ? Math.max(0,Math.min(training && manual ? .5 : .1,(now-previous)/1000)) : 0;
    previous = now;
    elapsed += dt;
    if (!training && !reduced.matches && elapsed > 8) {
      if (stage === 2) return close();
      shot(stage+1);
    }
    const aspect = root.clientWidth/Math.max(1,root.clientHeight);
    const portrait = aspect < 1;
    const time = reduced.matches ? 0 : elapsed;
    const dolly = 1-Math.exp(-.28*time);
    camera.aspect = aspect;
    camera.position.z = (portrait ? Math.max(14,9.4/aspect) : training ? Math.max(10.5,17/aspect) : 10) - dolly;
    const height = 2*(camera.position.z-.48)*Math.tan(camera.fov*Math.PI/360);
    camera.position.x = portrait ? 0 : -height*aspect*.226;
    camera.position.y = (training ? 2.05 : stage === 0 ? 3.45 : 1.9) - (portrait ? height*.202 : 0);
    camera.updateProjectionMatrix();
    motes.rotation.y = time*.046;
    motes.position.y = Math.sin(time*.48)*.4;
    fire.material.opacity = .75+Math.sin(time*4.7)*.14;
    if (training) practice(dt);
    else if (bell) {
      bell.rotation.z = .13*Math.sin(time*1.8)*Math.exp(-time*.33);
      halo.material.opacity = .45+.23*Math.cos(time*2.1);
    } else if (stage === 1) {
      setPose(actor,time>2.4 ? 'raised' : 'warden',-1);
      halo.material.opacity = .64+.26*Math.sin(time*1.7);
    } else if (!reduced.matches) {
      actor.position.x = Math.min(0,(time-1.5)*1.32);
      setPose(actor,time < 1.5 ? 'walk'+(Math.floor(time*7)%4) : 'idle',1);
    }
    renderer.render(world,camera);
    frame = requestAnimationFrame(render);
  }
  function close() {
    cancelAnimationFrame(frame);
    dispose(world);
    panel.hidden = sky.hidden = true;
    root.classList.remove('watching');
    window.removeEventListener('keydown',keys,true);
    next.onclick = skip.onclick = jump.onclick = null;
    finish();
  }
  function keys(event) {
    event.stopImmediatePropagation();
    if (event.key === 'Tab') return;
    if (!['Escape','Enter',' ','ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    if (event.repeat) return;
    if (event.key === 'Escape') close();
    else if (training && event.key === ' ') leap(true);
    else if (event.key === 'Enter' && panel.contains(document.activeElement)) document.activeElement.click();
    else next.click();
  }
  next.onclick = () => training || stage === 2 ? close() : shot(stage+1);
  skip.onclick = close;
  jump.onclick = () => leap(true);
  window.addEventListener('keydown',keys,true);
  shot(0);
  next.focus({preventScroll:true});
  render(performance.now());
}
