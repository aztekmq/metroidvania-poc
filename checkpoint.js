import {permanent,validRoutes} from './routes.js';

// Checkpoints contain permanent discoveries. Position, health and revision
// may change when backtracking, but a later save cannot forget a discovery.
export const SAVE_VERSION = 2;
export const SHARD_ROOMS = [2,10,19];
const arrays = ['visited','collectedShards','brokenWalls','optionalRewards'];
const flags = ['echoStep','bellFound','bellRung','liftOpen','memory','bossDefeated'];
const natural = value => Number.isSafeInteger(value) && value >= 0;
const count = list => list.filter(Boolean).length;

export function validCheckpoint(save, rooms, designs) {
  if (!save || save.version !== SAVE_VERSION || typeof save.campaignId !== 'string' || !save.campaignId.trim() ||
      !natural(save.revision) || !natural(save.timestamp) || !natural(save.roomIndex) ||
      save.roomIndex >= rooms.length || typeof save.depthComplete !== 'boolean') return false;
  const {progress:p, roomSealBroken:seals, hero} = save;
  const bits = list => Array.isArray(list) && list.length === rooms.length && list.every(bit => typeof bit === 'boolean');
  if (!p || !bits(seals) || !arrays.every(key=>bits(p[key])) ||
      !flags.every(key=>typeof p[key] === 'boolean') || !p.visited[0] || !p.visited[save.roomIndex]) return false;
  // The Thorn Mantle was added after version 2 shipped.
  if ('thornMantle' in p && (typeof p.thornMantle !== 'boolean' || (p.thornMantle && !p.brokenWalls[4]))) return false;
  if (!validRoutes(p)) return false;
  if (p.shards !== count(p.collectedShards) ||
      p.echoStep !== p.bellFound || p.liftOpen !== p.bellRung || p.memory !== p.bellRung ||
      (p.echoStep && !seals[17]) || (p.bellRung && !(p.echoStep && p.visited[8])) ||
      (p.bossDefeated && !(p.bellRung && seals[20] && p.visited[21])) ||
      (save.depthComplete && !(p.bossDefeated && p.visited[23]))) return false;
  for (const {id,sealed} of rooms) {
    if (seals[id] && !(sealed && p.visited[id])) return false;
    if (p.collectedShards[id] && !(SHARD_ROOMS.includes(id) && p.visited[id])) return false;
    if (p.brokenWalls[id] && !(designs[id].breakable && p.visited[id])) return false;
    if (p.optionalRewards[id] && !p.brokenWalls[id]) return false;
    if (id >= 18 && p.visited[id] && !p.bellRung) return false;
    if (id >= 22 && p.visited[id] && !p.bossDefeated) return false;
  }
  return Boolean(hero && Number.isFinite(hero.x) && Math.abs(hero.x) <= 8.8 &&
    Number.isFinite(hero.y) && hero.y >= -1.8 && hero.y <= 7 &&
    hero.maxHp === 3 + p.shards + count(p.optionalRewards) &&
    Number.isInteger(hero.hp) && hero.hp > 0 && hero.hp <= hero.maxHp);
}

export function parseCheckpoint(raw, rooms, designs, legacy = false) {
  if (!raw) return null;
  try {
    const record = JSON.parse(raw);
    if (legacy) {
      if (record.version != null && record.version !== 1) return null;
      record.version = SAVE_VERSION;
      record.campaignId = 'legacy-' + record.timestamp;
      record.revision = 0;
    }
    return validCheckpoint(record, rooms, designs) ? record : null;
  } catch { return null; }
}

export function preservesProgress(next, previous) {
  if (!previous) return true;
  const retains = (a,b) => b.every((bit,i)=>!bit || a[i]);
  return next.campaignId === previous.campaignId && (!previous.depthComplete || next.depthComplete) &&
    (!previous.progress.thornMantle || next.progress.thornMantle) &&
    retains(next.roomSealBroken,previous.roomSealBroken) &&
    permanent.every(key=>!previous.progress[key] || next.progress[key]) &&
    flags.every(key=>!previous.progress[key] || next.progress[key]) &&
    arrays.every(key=>retains(next.progress[key],previous.progress[key]));
}

export function chooseCheckpoint(primary, backup) {
  if (!primary) return backup;
  if (!backup || primary.campaignId !== backup.campaignId) return primary;
  if (primary.revision >= backup.revision && preservesProgress(primary,backup)) return primary;
  if (preservesProgress(backup,primary)) return backup;
  // Conflicting, incomparable progress cannot safely be rotated.
  return null;
}
