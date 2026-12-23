'use strict';
// Season One rules as the player meets them today.
const test=require('node:test');
const assert=require('node:assert/strict');
const {bootApp}=require('../helpers/app-harness.cjs');

function appAt(chapter,options){
  const app=bootApp(options);
  app.run(`progress.hasStarted=true;progress.completedChapters=[1,2,3,4].filter(n=>n<${chapter});openChapter(${chapter});closeFirstStory();stopTutorial()`);
  return app;
}
const cell=(r,c)=>r*10+c;
/** Follows a route one step at a time, re-planning after each step so wind cannot break it. */
const walkTo=(app,...targets)=>app.run(`for(const target of ${JSON.stringify(targets)})while(robot!==target&&manualMode){
  const path=searchBFS(robot,target).path,[r,c]=rcOf(path[0]),[nr,nc]=rcOf(path[1]);
  walkManually(DIRECTIONS.findIndex(([dr,dc])=>r+dr===nr&&c+dc===nc));}`);

test('Start opens chapter 1 with its story',()=>{
  const app=bootApp();
  app.element('#continue-game').emit('click');
  assert.equal(app.run('activeChapter'),1);
  assert.equal(app.element('#game-screen').hidden,false);
  assert.equal(app.element('#story-overlay').hidden,false);
});
test('a chapter opens only after the previous one is complete',()=>{
  for(let chapter=2;chapter<=5;chapter++){
    const app=bootApp();app.run('newAdventure();closeFirstStory()');
    app.run(`progress.completedChapters=[1,2,3,4,5].filter(n=>n<${chapter-1})`);
    app.run(`openChapter(${chapter})`);assert.equal(app.run('activeChapter'),1,`chapter ${chapter} locked`);
    app.run(`progress.completedChapters.push(${chapter-1});openChapter(${chapter})`);assert.equal(app.run('activeChapter'),chapter,`chapter ${chapter} open`);
  }
});
test('hedges and all four map edges block movement in every chapter, everything else is walkable',()=>{
  for(let chapter=1;chapter<=5;chapter++){
    const app=appAt(chapter),terrain=app.value('terrain');
    for(let i=0;i<80;i++)[[-1,0],[0,1],[1,0],[0,-1]].forEach(([dr,dc],action)=>{
      const r=Math.floor(i/10)+dr,c=i%10+dc,outside=r<0||r>7||c<0||c>9;
      const expected=outside||terrain[cell(r,c)]==='hedge'?-1:cell(r,c);
      assert.equal(app.run(`nextPosition(${i},${action})`),expected,`chapter ${chapter}, cell ${i}, action ${action}`);
    });
  }
});
test('bumping into the edge or a hedge costs nothing and does not move Kristie',()=>{
  const app=appAt(1);
  app.run('startManualMode();robot=idOf(0,0);walkManually(0);walkManually(3)');
  assert.deepEqual(app.value('[robot,manualSteps,manualCost]'),[cell(0,0),0,0]);
  app.run('robot=idOf(3,1);terrain[idOf(2,1)]="hedge";walkManually(0)');
  assert.deepEqual(app.value('[robot,manualSteps,manualCost]'),[cell(3,1),0,0]);
});
test('grass costs 1 and mud costs 3 when walking',()=>{
  const app=appAt(1);
  app.run('startManualMode();terrain[idOf(6,2)]="mud";terrain[idOf(5,2)]="grass";walkManually(1)');
  assert.deepEqual(app.value('[manualSteps,manualCost]'),[1,3]);
  app.run('walkManually(0)');
  assert.deepEqual(app.value('[manualSteps,manualCost]'),[2,4]);
});
test('chapter 3: the cottage does not count until the rabbit is found',()=>{
  const app=appAt(3);
  app.run('startManualMode();terrain=terrain.map(t=>"grass")');
  walkTo(app,app.run('goal-1'),app.run('goal'));
  assert.equal(app.run('progress.completedChapters.includes(3)'),false);
  walkTo(app,app.run('waypoint'),app.run('goal'));
  assert.equal(app.run('progress.completedChapters.includes(3)'),true);
  assert.deepEqual(app.value('progress.stars[3]'),[1,2,3]);
});
test('chapter 4: the wind shifts on the fourth manual step, not before',()=>{
  const app=appAt(4);
  app.run('startManualMode()');
  app.run('for(const a of [0,2,0])walkManually(a)');
  assert.deepEqual(app.value('[manualSteps,windTriggered]'),[3,false]);
  app.run('walkManually(2)');
  assert.deepEqual(app.value('[manualSteps,windTriggered]'),[4,true]);
  for(const [r,c] of [[0,4],[3,4]])assert.equal(app.run(`terrain[${cell(r,c)}]`),'hedge');
  walkTo(app,app.run('goal'));
  assert.deepEqual(app.value('progress.stars[4]'),[1,2,3]);
});
test('chapter 5: the last star needs both fragments, in either order',()=>{
  for(const reverse of [false,true]){
    const app=appAt(5),fragments=app.value('fragmentPositions()');if(reverse)fragments.reverse();
    app.run('startManualMode();terrain=terrain.map(t=>"grass")');
    walkTo(app,fragments[0]);
    app.run('robot=goal-1;walkManually(1)');
    assert.equal(app.run('progress.completedChapters.includes(5)'),false);
    walkTo(app,fragments[1],app.run('goal'));
    assert.equal(app.run('progress.completedChapters.includes(5)'),true);
    assert.deepEqual(app.value('progress.stars[5]'),[1,2,3]);
  }
});
test('chapter 2 stars: arriving, a cost within 2 of the optimum, and the clover are separate',()=>{
  for(const [cost,extra,stars] of [[19,{},[1]],[18,{},[1,2]],[19,{collectedClover:true},[1,3]]]){
    const app=appAt(2);
    app.run(`completeChapter(16,${cost},"Manual",${JSON.stringify(extra)})`);
    assert.deepEqual(app.value('progress.stars[2]'),stars);
  }
});
test('stars add up over replays while XP is paid once per chapter',()=>{
  const app=appAt(2);
  app.run('completeChapter(16,30,"Manual",{collectedClover:true});completeChapter(16,16,"Dijkstra")');
  assert.deepEqual(app.value('progress.stars[2]'),[1,2,3]);
  assert.equal(app.run('progress.xp'),50);
});
test('best steps and best cost improve independently and never get worse',()=>{
  const app=appAt(1);
  app.run('completeChapter(14,14,"A*");completeChapter(12,20,"bfs");completeChapter(30,40,"Manual")');
  assert.deepEqual(app.value('progress.chapterBest[1]'),{steps:12,cost:14});
});
test('a route record belongs to its map: editing the map replaces it even if the cost is higher',()=>{
  const app=appAt(2);
  app.run('completeChapter(16,16,"Dijkstra");completeChapter(18,25,"Dijkstra")');
  assert.equal(app.run('progress.routeRecords[2].dijkstra.cost'),16);
  app.run('selectedTool="mud";editTile(idOf(7,5));completeChapter(18,25,"Dijkstra")');
  assert.equal(app.run('progress.routeRecords[2].dijkstra.cost'),25);
});
