'use strict';
// Characterization: what a healthy save does today. These must pass before AND after the refactor.
const test=require('node:test');
const assert=require('node:assert/strict');
const {KEYS,createStorage,bootApp,fixture}=require('../helpers/app-harness.cjs');

const RAW=fixture('v03-current');
const SAVE=JSON.parse(RAW);
const boot=raw=>bootApp({storage:createStorage({[KEYS.progress]:raw})});
const without=(object,...keys)=>Object.fromEntries(Object.entries(object).filter(([key])=>!keys.includes(key)));

test('first visit: no save means a fresh, unstarted game and nothing is written',()=>{
  const app=bootApp();
  assert.equal(app.run('progress.hasStarted'),false);
  assert.equal(app.run('progress.xp'),0);
  assert.deepEqual(app.storage.writes,[]);
});

test('booting only reads: a stored save is not rewritten until the player does something',()=>{
  const app=boot(RAW);
  assert.deepEqual(app.storage.writes,[]);
  assert.equal(app.storage.data.get(KEYS.progress),RAW);
});

test('boot restores chapters, XP, stars, best results, route records and seen stories',()=>{
  const app=boot(RAW);
  assert.deepEqual(app.value('progress.completedChapters'),[1,2,3]);
  assert.equal(app.run('progress.xp'),150);
  assert.deepEqual(app.value('progress.stars'),{2:[1,2,3],3:[1,2]});
  assert.deepEqual(app.value('progress.chapterBest'),{1:{steps:12,cost:20},2:{steps:16,cost:16},3:{steps:16,cost:20}});
  assert.deepEqual(app.value('progress.routeRecords'),SAVE.routeRecords);
  assert.deepEqual(app.value('progress.storySeen'),{2:true,3:true,4:true});
});

test('boot restores the map in play: chapter, terrain, wind, diary, speed and the trained Q-table',()=>{
  const app=boot(RAW);
  assert.equal(app.run('activeChapter'),4);
  assert.equal(app.run('windTriggered'),true);
  assert.deepEqual(app.value('terrain'),SAVE.terrain);
  assert.deepEqual(app.value('diaryEvents'),SAVE.diaryEvents);
  assert.equal(app.run('speedInput.value'),35);
  assert.equal(app.run('trained'),true);
  assert.deepEqual(app.value('qValues'),SAVE.qValues);
  assert.equal(app.run('episodeCount'),300);
});

test('load -> continue -> save round trip changes nothing except lastPlayed',()=>{
  const app=boot(RAW);
  app.run('continueAdventure();saveProgress()');
  assert.deepEqual(without(app.saved(),'lastPlayed'),without(SAVE,'lastPlayed'));
});

test('a second load after saving gives the same progress (idempotent)',()=>{
  const first=boot(RAW);
  first.run('continueAdventure();saveProgress()');
  const second=boot(first.storage.data.get(KEYS.progress));
  assert.deepEqual(without(second.value('progress'),'lastPlayed'),without(first.value('progress'),'lastPlayed'));
});

test('player-edited maps survive a reload',()=>{
  const app=boot(RAW);
  app.run('continueAdventure();selectedTool="mud";editTile(idOf(7,5))');
  const again=boot(app.storage.data.get(KEYS.progress));
  assert.equal(again.run('terrain[idOf(7,5)]'),'mud');
});

test('completing a chapter is persisted before the celebration closes',()=>{
  const app=boot(RAW);
  app.run('continueAdventure();completeChapter(16,16,"A*")');
  const saved=app.saved();
  assert.deepEqual(saved.completedChapters,[1,2,3,4]);
  assert.equal(saved.xp,200);
  assert.deepEqual(saved.chapterBest[4],{steps:16,cost:16});
});

test('Reset save removes Season One progress, the v02 save and the tutorial flag',()=>{
  const storage=createStorage({[KEYS.progress]:RAW,[KEYS.legacy]:'{"hasStarted":true}',[KEYS.tutorial]:'seen'});
  const app=bootApp({storage});
  app.element('#erase-save').emit('click');
  for(const key of Object.values(KEYS))assert.equal(storage.data.has(key),false,key);
  assert.equal(app.run('progress.hasStarted'),false);
});

test('KNOWN LIMIT: the learning curve keeps only its last 100 points after a reload',()=>{
  const points=Array.from({length:210},(_,i)=>({episode:20*(i+1),success:1}));
  const app=boot(JSON.stringify({...SAVE,trainingHistory:points}));
  assert.deepEqual(app.value('trainingHistory'),points.slice(-100));
});

test('KNOWN LIMIT: unknown top-level fields are dropped by the next save',()=>{
  const app=boot(JSON.stringify({...SAVE,season3:{hall:'Hawthorn'}}));
  app.run('continueAdventure();saveProgress()');
  assert.equal('season3' in app.saved(),false);
});
