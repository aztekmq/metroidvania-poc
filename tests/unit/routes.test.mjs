import assert from 'node:assert/strict';
import test from 'node:test';
import {chambers,climbs,crossing,echoes,highRoute,permanent,routeProgress,validRoutes} from '../../routes.js';
import {preservesProgress} from '../../checkpoint.js';

test('old saves gain empty route flags and keep the restored chapel',()=>{
  const legacy={thornMantle:true,visited:{4:true},brokenWalls:{4:true}};
  assert.ok(validRoutes(legacy));
  const upgraded={...legacy,...routeProgress(legacy)};
  assert.ok(validRoutes(upgraded));
  assert.ok(upgraded.chapelVisited && !upgraded.kilnVisited && !upgraded.hooks);
  for(const key of permanent) {
    const partial={...upgraded};
    delete partial[key];
    assert.equal(validRoutes(partial),false,key);
    assert.equal(validRoutes({...upgraded,[key]:1}),false,key);
  }
});

test('route rewards require a visit and cannot be erased by a newer save',()=>{
  const base={...routeProgress(),visited:{},brokenWalls:{}};
  for (const {key,doors,reward} of Object.values(chambers)) {
    const visit=key+'Visited';
    const reached={...base,[visit]:true,visited:{[Object.keys(doors)[0]]:true}};
    if (reward) {
      if (key==='chapel') {
        assert.equal(validRoutes(reached),false);
        reached.brokenWalls={4:true};
      }
      assert.ok(validRoutes({...reached,[reward]:true}));
      assert.equal(validRoutes({...reached,[visit]:false,[reward]:true}),false);
    } else assert.equal(validRoutes(reached),false);
    assert.equal(validRoutes({...reached,visited:{}}),false);
  }
  assert.equal(validRoutes({...base,drained:true,visited:{12:true}}),false);
  assert.ok(validRoutes({...base,drained:true,echoStep:true,visited:{12:true}}));
  const record=progress=>({campaignId:'a',roomSealBroken:[],progress:{...progress,visited:[],brokenWalls:[],collectedShards:[],optionalRewards:[]}});
  for (const flag of permanent) {
    const first=record(base),next=record({...base,[flag]:true});
    assert.ok(preservesProgress(next,first));
    assert.equal(preservesProgress(first,next),false,flag);
  }
});

test('high passes require both the correct ability and a landing',()=>{
  for (const [links,skill] of [[climbs,'hooks'],[echoes,'echoStep']]) {
    for(const [a,b] of links) for (const [from,to] of [[a,b],[b,a]]) {
      const {left,right,y}=highRoute(from).ledge;
      const hero={x:(left+right)/2,y,grounded:true};
      const p={...routeProgress(),[skill]:true};
      assert.equal(crossing(from,{},hero),undefined);
      assert.equal(crossing(from,p,{...hero,grounded:false}),undefined);
      assert.equal(crossing(from,p,hero).to,to);
    }
  }
});
