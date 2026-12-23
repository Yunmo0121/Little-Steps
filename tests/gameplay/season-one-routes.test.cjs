'use strict';
// Layer 1 - correctness: any optimal route is accepted (legal, right ending, optimal steps or cost).
// Layer 2 - presentation: only sequences the player actually watches are fixed.
const test=require('node:test');
const assert=require('node:assert/strict');
const {bootApp}=require('../helpers/app-harness.cjs');
const {optimum}=require('../helpers/route-oracle.cjs');

function checkRoutes(app,label){
  const map=app.value('({terrain,start,goal,waypoint,fragments:fragmentPositions()})');
  const mustVisit=[...(map.waypoint===null?[]:[map.waypoint]),...map.fragments];
  const reference={...map,width:10,height:8,mustVisit};
  for(const kind of ['bfs','dijkstra','astar']){
    const path=app.value(`planRoute('${kind}').path`),best=optimum({...reference,unit:kind==='bfs'}),name=`${label}, ${kind}`;
    if(best===Infinity){assert.equal(path,null,`${name}: unreachable`);continue;}
    assert.ok(path,`${name}: a route exists`);
    assert.equal(path[0],map.start,name);assert.equal(path.at(-1),map.goal,name);
    for(const target of mustVisit)assert.ok(path.includes(target),`${name}: visits ${target}`);
    let cost=0;
    for(let i=1;i<path.length;i++){
      const [a,b]=[path[i-1],path[i]];
      assert.equal(Math.abs(Math.floor(a/10)-Math.floor(b/10))+Math.abs(a%10-b%10),1,`${name}: single steps only`);
      assert.notEqual(map.terrain[b],'hedge',`${name}: no hedges`);
      cost+=map.terrain[b]==='mud'?3:1;
    }
    assert.equal(app.run(`pathCost(${JSON.stringify(path)})`),cost,`${name}: reported cost`);
    assert.equal(kind==='bfs'?path.length-1:cost,best,`${name}: optimal`);
  }
}
test('layer 1: the five chapter maps, and the woods after the wind',()=>{
  const app=bootApp();
  for(let chapter=1;chapter<=5;chapter++){app.run(`activeChapter=${chapter};initMap()`);checkRoutes(app,`chapter ${chapter}`);}
  app.run('activeChapter=4;initMap();applyWind(true,false)');checkRoutes(app,'chapter 4 windy');
});
test('layer 1: 300 seeded random maps, some unreachable',()=>{
  const app=bootApp();let seed=20261223;
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2**32;};
  let unreachable=0;
  for(let i=0;i<300;i++){
    const chapter=[1,3,5][i%3],density=.1+.35*random();
    const terrain=Array.from({length:80},()=>{const x=random();return x<density?'hedge':x<density+.3?'mud':'grass';});
    app.run(`activeChapter=${chapter};initMap();{const next=${JSON.stringify(terrain)};for(const i of [start,goal,waypoint,...fragmentPositions()])if(i!==null)next[i]='grass';terrain=next;}`);
    checkRoutes(app,`random map ${i}`);
    if(app.run("planRoute('bfs').path===null"))unreachable++;
  }
  assert.ok(unreachable>20&&unreachable<280,`the sample must contain both kinds, got ${unreachable} unreachable`);
});
test('layer 1: a start next to, or equal to, the target',()=>{
  const app=bootApp();
  assert.deepEqual(app.value('searchBFS(5,5).path'),[5]);
  assert.deepEqual(app.value("searchWeighted('astar',5,5).path"),[5]);
  assert.equal(app.run('pathCost([5])'),0);
});
test('layer 2: BFS visibly spreads outwards - the explored tiles never step back to a nearer ring',()=>{
  const app=bootApp();app.run('activeChapter=1;initMap()');
  const {order,terrain,start}=app.value("({order:planRoute('bfs').order,terrain,start})");
  const rings=order.map(goal=>optimum({terrain,width:10,height:8,start,goal,unit:true}));
  assert.equal(rings[0],0);
  for(let i=1;i<rings.length;i++)assert.ok(rings[i]>=rings[i-1]);
});
test('layer 2: neighbours are explored up, right, down, left',()=>{
  const app=bootApp();app.run('terrain=Array(80).fill("grass")');
  assert.deepEqual(app.value('neighbors(idOf(3,4))'),[24,35,44,33]);
});
test('layer 2: the tutorial walk ends on the flower, celebrates and shows what was planned',async()=>{
  const app=bootApp();
  app.run('newAdventure();closeFirstStory();setTutorialStep("searching");speedInput.value=200');
  const planned=app.value("planRoute('bfs')");
  await app.run("animatePath(planRoute('bfs'),'bfs')");
  assert.equal(app.run('robot'),app.run('goal'));
  assert.deepEqual(app.value('[...pathVisual]'),planned.path);
  assert.deepEqual(app.value('[...visitedVisual]'),planned.order);
  assert.equal(app.run('tutorialStep'),'celebrate');
  assert.equal(app.element('#finish-overlay').hidden,false);
});
