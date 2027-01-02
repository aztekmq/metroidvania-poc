import assert from 'node:assert/strict';
import test from 'node:test';
import {keeperStep} from '../../keepers.js';

function harrier() {
  return {position:{x:0,y:0},userData:{type:'harrier',hp:7,maxHp:7,cooldown:0,state:'rest',stateTime:0,attackDirection:1,pattern:0}};
}

test('Harrier projectiles keep the telegraphed direction when the player crosses behind it', () => {
  const foe=harrier();
  const hero={x:4,y:0,hp:3,hitCooldown:0,dashInvuln:0};
  const shots=[];
  const tells=[];
  keeperStep(foe,hero,1/120,0,(_foe,direction,y,speed)=>shots.push({direction,y,speed}),()=>false,message=>tells.push(message));
  assert.equal(foe.userData.state,'windup');
  assert.equal(foe.userData.attackDirection,1);
  hero.x=-4;
  for(let tick=0;tick<74;tick++) keeperStep(foe,hero,1/120,(tick+1)/120,(_foe,direction,y,speed)=>shots.push({direction,y,speed}),()=>false,message=>tells.push(message));
  assert.equal(shots.length,2);
  assert.deepEqual(shots.map(shot=>shot.direction),[1,1]);
  assert.equal(tells[0],'HARRIER // REFLECT THE LOW BOLT');
});
