// Every timer here advances on campaign ticks, including in a replay.
export function swordplay() {
  return {guard:0, cooldown:0, flash:0, combo:0, chain:0, connected:false};
}

export function advanceSword(sword, dt) {
  for (const timer of ['guard','cooldown','flash','chain']) {
    sword[timer] = Math.max(0,sword[timer]-dt);
  }
}

export function raiseGuard(sword, hero) {
  if (sword.cooldown || hero.attack || hero.dash || hero.dashInvuln) return false;
  sword.guard = .2;
  sword.cooldown = .65;
  return true;
}

export function parry(sword, hero, sourceX, foe, mantle) {
  if (!sword.guard || (sourceX-hero.x)*hero.face < 0) return false;
  sword.guard = 0;
  sword.flash = .3;
  hero.attackCooldown = 0;
  hero.hitCooldown = .25;
  if (mantle) hero.hp = Math.min(hero.maxHp,hero.hp+1);
  if (foe?.hp > 0) {
    foe.stagger = 1.2;
    foe.state = 'rest';
    foe.cooldown = .55;
    if (foe.boss) {
      foe.counterWindow = 1.2;
      foe.counterPrompted = true;
    }
  }
  return true;
}

export function swing(sword) {
  sword.combo = sword.chain && sword.combo < 3 ? sword.combo+1 : 1;
  sword.chain = 0;
  sword.connected = false;
}

// Only a successful hit on a living enemy chains. Gates and cracked walls
// always take their authored number of blows.
export function strikeDamage(sword, hero, foe) {
  if (foe.kind) return 1;
  const riposte = foe.stagger > 0;
  const finisher = sword.combo === 3;
  if (!sword.connected) {
    sword.connected = true;
    if (!finisher) {
      sword.chain = .92;
      hero.attackCooldown = Math.min(hero.attackCooldown,hero.attack);
    }
  }
  if (finisher && !foe.boss) foe.stagger = Math.max(foe.stagger,.55);
  return finisher || riposte ? 2 : 1;
}
