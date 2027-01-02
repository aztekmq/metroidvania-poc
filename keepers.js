// Optional keepers share the ordinary damage, projectile and parry rules.
export function keeperStep(foe,hero,dt,time,launch,block,tell) {
  const f=foe.userData, smith=f.type==='smith';
  const delta=hero.x-foe.position.x;
  const direction=Math.sign(delta)||1;
  const close=Math.abs(delta);
  const enraged=f.hp<=f.maxHp/2;
  f.stateTime=Math.max(0,f.stateTime-dt);
  if (!smith) foe.position.y=.16+Math.sin(time*2.7)*.14;
  if (f.state==='rest') {
    if (smith && close>4) foe.position.x+=direction*dt*1.55;
    if (f.cooldown>0 || (smith && close>5.4)) return;
    f.state='windup';
    f.stateTime=smith ? .69 : .61;
    f.attackDirection=direction;
    tell(smith ? 'CHAIN SMITH // PARRY THE CHARGE' : 'HARRIER // REFLECT THE LOW BOLT');
  } else if (f.state==='windup' && !f.stateTime) {
    if (smith) {
      f.state='lunge';
      f.stateTime=.52;
    } else {
      // The Harrier covers a jump with a high shot. A reflected low shot
      // pins it long enough to run in and strike.
      // Direction is locked when the telegraph begins. The player may cross
      // behind the Harrier during the wind-up, but the projectile must still
      // match the readable attack animation.
      launch(foe,f.attackDirection,1.26,4.3,false);
      launch(foe,f.attackDirection,2.67,4.3,false);
      f.state='recovery';
      f.stateTime=enraged ? .88 : 1.23;
      f.pattern++;
    }
  } else if (f.state==='lunge') {
    if (close<1.48 && hero.y<.8 && !hero.hitCooldown && !hero.dashInvuln) {
      if (block(foe.position.x,foe)) return;
      hero.hp=Math.max(0,hero.hp-1);
      hero.hitCooldown=.75;
      tell('SMITH STRIKE // MOVE CLEAR');
    }
    if (close>1.19) foe.position.x+=f.attackDirection*dt*(enraged ? 10.2 : 8.2);
    if (!f.stateTime || close<1.2) {
      if (enraged) launch(foe,f.attackDirection,.78,4.8,true);
      f.state='recovery';
      f.stateTime=.95;
    }
  } else if (f.state==='recovery') {
    if (!smith && f.stateTime<.45 && close<3.3) foe.position.x-=direction*dt*3.7;
    if (!f.stateTime) { f.state='rest'; f.cooldown=.32; }
  }
}
