'use strict';
// Every save format the game accepts today. Missing newer fields are NORMAL here, never corruption.
// v03-* fixtures were produced by running app.js from the historical commits.
// The writer of v02 was never committed, so v02 cases are built from the fields the importer reads.
const test=require('node:test');
const assert=require('node:assert/strict');
const {KEYS,createStorage,bootApp,fixture}=require('../helpers/app-harness.cjs');

const boot=entries=>bootApp({storage:createStorage(entries)});
const HISTORICAL=['v03-first-release','v03-first-release-chapter5-trained','v03-season-one-1.2.3','v03-current'];

for(const name of HISTORICAL){
  test(`${name}: progress is kept through load, save and a second load`,()=>{
    const original=JSON.parse(fixture(name));
    const app=boot({[KEYS.progress]:fixture(name)});
    app.run('continueAdventure();saveProgress()');
    const again=boot({[KEYS.progress]:app.storage.data.get(KEYS.progress)});
    for(const state of [app,again]){
      assert.equal(state.run('progress.xp'),original.xp);
      assert.deepEqual(state.value('progress.completedChapters'),original.completedChapters);
      assert.deepEqual(state.value('progress.chapterBest'),original.chapterBest);
      assert.deepEqual(state.value('progress.stars'),original.stars??{});
      assert.deepEqual(state.value('progress.routeRecords'),original.routeRecords??{});
      assert.equal(state.run('activeChapter'),original.activeChapter);
      assert.deepEqual(state.value('diaryEvents'),original.diaryEvents);
      assert.equal(state.run('speedInput.value'),original.speed);
    }
  });
  test(`${name}: a healthy older save never creates extra storage entries`,()=>{
    const app=boot({[KEYS.progress]:fixture(name)});
    app.run('continueAdventure();saveProgress()');
    assert.deepEqual([...app.storage.data.keys()],[KEYS.progress]);
  });
}

test('first release save: stars, routeRecords and storySeen are absent and default to empty',()=>{
  const original=JSON.parse(fixture('v03-first-release'));
  for(const field of ['stars','routeRecords','storySeen','chapter2StorySeen'])assert.equal(field in original,false);
  const app=boot({[KEYS.progress]:fixture('v03-first-release')});
  assert.deepEqual(app.value('[progress.stars,progress.routeRecords,progress.storySeen,progress.chapter2StorySeen]'),[{},{},{},false]);
});

test('first release save keeps the terrain of its own, older map',()=>{
  const original=JSON.parse(fixture('v03-first-release-chapter5-trained'));
  const app=boot({[KEYS.progress]:fixture('v03-first-release-chapter5-trained')});
  const fragments=app.value('fragmentPositions()');
  original.terrain.forEach((tile,i)=>assert.equal(app.run(`terrain[${i}]`),fragments.includes(i)||i===original.goal?'grass':tile,`cell ${i}`));
});

test('first release chapter 5: an 80-row Q-table no longer fits, so only training is dropped',()=>{
  const original=JSON.parse(fixture('v03-first-release-chapter5-trained'));
  assert.equal(original.qValues.length,80);
  const app=boot({[KEYS.progress]:fixture('v03-first-release-chapter5-trained')});
  assert.equal(app.run('trained'),false);
  assert.equal(app.run('learnedButton.disabled'),true);
  assert.deepEqual(app.value('progress.completedChapters'),[1,2,3,4]);
});

test('v0.6-style save: chapter2StorySeen is carried into storySeen[2]',()=>{
  const save=JSON.parse(fixture('v03-season-one-1.2.3'));
  delete save.storySeen;
  const app=boot({[KEYS.progress]:JSON.stringify(save)});
  assert.deepEqual(app.value('progress.storySeen'),{2:true});
});

const V02={hasStarted:true,completed:true,xp:50,bestSteps:14,bestCost:16};
test('v02 finished: becomes chapter 1 complete with its best result; the v02 entry stays untouched',()=>{
  const raw=JSON.stringify(V02);
  const app=boot({[KEYS.legacy]:raw});
  assert.deepEqual(app.value('[progress.completedChapters,progress.xp,progress.chapterBest,activeChapter]'),[[1],50,{1:{steps:14,cost:16}},1]);
  app.run('continueAdventure();saveProgress()');
  assert.equal(app.storage.data.get(KEYS.legacy),raw);
  assert.deepEqual(app.saved().completedChapters,[1]);
});
for(const [label,xp,expected] of [['missing',undefined,50],['too small',10,50],['not a number','abc',50],['larger',80,80]])
  test(`v02 finished with ${label} XP is imported as ${expected}`,()=>{
    assert.equal(boot({[KEYS.legacy]:JSON.stringify({...V02,xp})}).run('progress.xp'),expected);
  });
test('v02 started but unfinished: imported with no chapters and 0 XP',()=>{
  const app=boot({[KEYS.legacy]:JSON.stringify({hasStarted:true,completed:false,xp:30})});
  assert.deepEqual(app.value('[progress.hasStarted,progress.completedChapters,progress.xp,progress.chapterBest]'),[true,[],0,{}]);
});
test('v02 never started: treated as a new game',()=>{
  assert.equal(boot({[KEYS.legacy]:'{"hasStarted":false}'}).run('progress.hasStarted'),false);
});
test('v03 wins when both versions exist',()=>{
  const app=boot({[KEYS.progress]:fixture('v03-current'),[KEYS.legacy]:JSON.stringify(V02)});
  assert.deepEqual(app.value('progress.completedChapters'),[1,2,3]);
});
test('damaged v02 with no v03: new game, and the v02 text is never overwritten',()=>{
  const app=boot({[KEYS.legacy]:'{bad'});
  app.run('newAdventure()');
  assert.equal(app.storage.data.get(KEYS.legacy),'{bad');
});
