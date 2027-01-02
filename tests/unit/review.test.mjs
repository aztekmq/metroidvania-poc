import assert from 'node:assert/strict';
import {mkdtemp, rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {chooseCheckpoint, parseCheckpoint, validCheckpoint} from '../../checkpoint.js';
import {regressionCases, updateIssueIndex} from '../support/issues.mjs';
import {compareRuns, missingRequired} from '../support/report.mjs';
import {createTrace} from '../support/trace.mjs';

test('every distinct reproduction must pass before verification', async t => {
  const dir = await mkdtemp(path.join(os.tmpdir(),'vanta-distinct-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const update = (runId,cases) => updateIssueIndex(cases,{kind:'full',runId},{indexPath:path.join(dir,'issues.json')});
  const failure = (tick,seed,confirmation) => ({
    group:'discovery', dynamic:true, name:'missed movement', rule:'movement', scenario:'room 0 right', status:'fail',
    details:{confirmation, trace:createTrace({seed,kind:'movement',ticks:50,fixture:{roomIndex:0,face:1,x:0},
      events:[{tick,kind:'down',key:'d'}]})}
  });
  const discovered = await update('first',[failure(1,'a','reproduced'),failure(2,'b','intermittent'),failure(1,'c','reproduced')]);
  const [id] = discovered.changes.new;
  assert.equal(discovered.index.issues.length,1);
  const queue = regressionCases(discovered.index);
  assert.equal(queue.length,2);
  const [one,two] = queue.map(({trace,...test})=>({...test,status:'pass',details:{trace}}));
  assert.notEqual(one.caseId,two.caseId);
  assert.deepEqual((await update('flaky',[one,two])).changes.intermittent,[id]);
  await update('confirmed',[one,{...two,status:'fail',details:{...two.details,rule:'movement'}}]);
  assert.deepEqual((await update('partial',[one])).missing,[two.caseId]);
  const mismatch = await update('wrong-inputs',[one,{...two,details:one.details}]);
  assert.deepEqual(mismatch.missing,[two.caseId]);
  assert.deepEqual(mismatch.open,[id]);
  assert.deepEqual((await update('both',[one,two])).changes.verified,[id]);
  assert.deepEqual((await update('again',[one,{...two,status:'fail'}])).changes.reopened,[id]);
});

test('successful conditional retries do not become required cases', () => {
  const retry = {group:'replay',caseId:'replay.focused.browser.movement',status:'pass'};
  const original = {caseId:'browser.movement',status:'fail'};
  const fixed = [{...original,status:'pass'}];
  for (const extra of [retry,{...retry,dynamic:true},{...retry,group:'coverage',status:'blocked'}]) {
    const previous = {cases:[original,extra]};
    assert.equal(missingRequired(previous,fixed).size,0);
    assert.equal(compareRuns(previous,fixed).coverageDrop,false);
    assert.deepEqual([...missingRequired(previous,[])],[original.caseId]);
    assert.deepEqual([...missingRequired(previous,fixed,[retry.caseId])],[retry.caseId]);
  }
  const failed = {cases:[original,{...retry,status:'fail'}]};
  assert.deepEqual([...missingRequired(failed,fixed)],[retry.caseId]);
});

test('checkpoint progression agrees with visits, rewards, gates and victory', () => {
  const rooms = Array.from({length:24},(_,id)=>({id,sealed:[5,11,17,20].includes(id)}));
  const designs = rooms.map(({id})=>({breakable:id===2}));
  const bits = (...ids) => rooms.map(({id})=>ids.includes(id));
  const won = {
    version:3, campaignId:'test', timestamp:100, revision:8, roomIndex:23, depthComplete:true,
    roomSealBroken:bits(5,11,17,20), hero:{x:8.2,y:0,hp:4,maxHp:6},
    progress:{shards:2,collectedShards:bits(2,10),visited:rooms.map(()=>true),brokenWalls:bits(2),optionalRewards:bits(2),
      echoStep:true,bellFound:true,bellRung:true,liftOpen:true,memory:true,bossDefeated:true}
  };
  const valid = save => validCheckpoint(save,rooms,designs);
  assert.ok(valid(won));
  for (const change of [
    s=>delete s.progress.shards, s=>s.progress.shards++, s=>s.progress.visited.pop(),
    s=>s.progress.visited[17]=false, s=>s.progress.collectedShards=bits(1,2), s=>s.progress.brokenWalls=bits(),
    s=>s.progress.visited[8]=1, s=>s.progress.liftOpen=false, s=>s.progress.echoStep=false,
    s=>s.progress.memory=false, s=>s.progress.bossDefeated=false, s=>s.roomSealBroken[20]=false,
    s=>s.progress.bellFound=false, s=>s.progress.bellRung=false, s=>s.hero.maxHp++, s=>s.hero.hp=-1,
    s=>s.progress.thornMantle=true, s=>s.progress.thornMantle='yes', s=>s.progress.optionalRewards=bits(3), s=>s.progress.visited[23]=false, s=>s.roomSealBroken[0]=true
  ]) {
    const damaged=structuredClone(won);
    change(damaged);
    assert.equal(valid(damaged),false,String(change));
    assert.equal(chooseCheckpoint(parseCheckpoint(JSON.stringify(damaged),rooms,designs),won),won);
  }
  const {version,campaignId,revision,...legacy} = won;
  assert.ok(valid(parseCheckpoint(JSON.stringify(legacy),rooms,designs,true)));
  const rollback = structuredClone(won);
  rollback.revision++;
  rollback.progress.collectedShards = bits(2);
  rollback.progress.shards--;
  rollback.hero.maxHp--;
  assert.ok(valid(rollback));
  assert.equal(chooseCheckpoint(rollback,won),won);
  rollback.progress.collectedShards = bits(19);
  assert.equal(chooseCheckpoint(rollback,won),null);
});

test('v2 and v1 checkpoints migrate to v3 without losing route progress', () => {
  const rooms = Array.from({length:24},(_,id)=>({id,sealed:[5,11,17,20].includes(id)}));
  const designs = rooms.map(({id})=>({breakable:id===2}));
  const bits = (...ids) => rooms.map(({id})=>ids.includes(id));
  const v2 = {
    version:2, campaignId:'old-campaign', timestamp:100, revision:4, roomIndex:10, depthComplete:false,
    roomSealBroken:bits(5), hero:{x:1,y:0,hp:4,maxHp:4},
    progress:{shards:1,collectedShards:bits(2),visited:rooms.map(({id})=>id<=10),brokenWalls:bits(),optionalRewards:bits(),
      echoStep:false,bellFound:false,bellRung:false,liftOpen:false,memory:false,bossDefeated:false}
  };
  const migrated = parseCheckpoint(JSON.stringify(v2),rooms,designs);
  assert.equal(migrated.version,3);
  assert.equal(migrated.campaignId,'old-campaign');
  assert.equal(migrated.progress.shards,1);
  assert.equal(migrated.progress.hooks,false);
  assert.equal(migrated.progress.thornMantle,false);
  const legacy = {...v2};
  delete legacy.version;
  delete legacy.campaignId;
  delete legacy.revision;
  const legacyMigrated = parseCheckpoint(JSON.stringify(legacy),rooms,designs,true);
  assert.equal(legacyMigrated.version,3);
  assert.match(legacyMigrated.campaignId,/^legacy-/);
});
