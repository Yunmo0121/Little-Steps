'use strict';
// Text that cannot be read as a save, and browsers whose storage fails.
const test=require('node:test');
const assert=require('node:assert/strict');
const {KEYS,createStorage,bootApp,fixture}=require('../helpers/app-harness.cjs');

const GOOD=fixture('v03-current');
const TRUNCATED=GOOD.slice(0,GOOD.length>>1);
const preserved=(storage,raw)=>[...storage.data.values()].includes(raw);
const start=app=>app.element('#continue-game').emit('click');

// ---- current behaviour worth protecting ---------------------------------------------------
test('damaged JSON does not stop the game from starting',()=>{
  const app=bootApp({storage:createStorage({[KEYS.progress]:TRUNCATED})});
  assert.equal(app.run('progress.hasStarted'),false);
});
test('merely opening the page never touches a damaged save',()=>{
  const storage=createStorage({[KEYS.progress]:TRUNCATED});
  bootApp({storage});
  assert.deepEqual(storage.writes,[]);
  assert.equal(storage.data.get(KEYS.progress),TRUNCATED);
});
test('storage full: the game goes on, the old save stays whole and Settings says so',()=>{
  const storage=createStorage({[KEYS.progress]:GOOD});
  const app=bootApp({storage});
  storage.failSet=()=>true;
  app.run('continueAdventure();completeChapter(16,16,"A*")');
  assert.equal(storage.data.get(KEYS.progress),GOOD);
  assert.deepEqual(app.value('progress.completedChapters'),[1,2,3,4]);
  assert.match(app.element('#storage-note').textContent,/blocking local storage/);
});
test('storage completely blocked: a new game is still playable',()=>{
  const storage=createStorage();storage.failGet=storage.failSet=()=>true;
  const app=bootApp({storage});
  start(app);
  assert.equal(app.run('progress.hasStarted'),true);
  assert.match(app.element('#storage-note').textContent,/blocking local storage/);
});

// ---- P0-3: unreadable text must never be replaced silently --------------------------------
for(const [label,raw] of [['truncated JSON',TRUNCATED],['not JSON','{bad'],['an array','[1,2]'],['a string','"hello"'],['a number','5']])
  test(`${label}: pressing Start keeps the original text in storage`,()=>{
    const storage=createStorage({[KEYS.progress]:raw});
    const app=bootApp({storage});
    start(app);
    assert.equal(app.run('progress.hasStarted'),true,'the player can start a new game');
    assert.ok(preserved(storage,raw),'the original text is gone');
  });
test('opening the guide from the menu also keeps the original text',()=>{
  const storage=createStorage({[KEYS.progress]:TRUNCATED});
  const app=bootApp({storage});
  app.element('#tutorial-menu').emit('click');
  assert.ok(preserved(storage,TRUNCATED));
});
test('a second damaged save does not replace the copy of the first',()=>{
  const storage=createStorage({[KEYS.progress]:TRUNCATED});
  start(bootApp({storage}));
  storage.data.set(KEYS.progress,'{second');
  start(bootApp({storage}));
  assert.ok(preserved(storage,TRUNCATED)&&preserved(storage,'{second'));
});
test('damaged v03 with a healthy v02: the v02 progress is offered and the v03 text is kept',()=>{
  const storage=createStorage({[KEYS.progress]:'{bad',[KEYS.legacy]:JSON.stringify({hasStarted:true,completed:true,xp:50,bestSteps:14,bestCost:16})});
  const app=bootApp({storage});
  assert.deepEqual(app.value('progress.completedChapters'),[1]);
  app.run('continueAdventure();saveProgress()');
  assert.ok(preserved(storage,'{bad'));
});

// ---- P0-5: no confirmed copy, no write to the original ------------------------------------
test('copy fails (quota): the original stays and the player is told progress is not saved',()=>{
  const storage=createStorage({[KEYS.progress]:TRUNCATED});storage.failSet=key=>key!==KEYS.progress;
  const app=bootApp({storage});
  start(app);
  assert.equal(app.run('progress.hasStarted'),true,'still playable');
  assert.equal(storage.data.get(KEYS.progress),TRUNCATED);
  assert.match(app.element('#storage-note').textContent,/not being saved/);
});
test('copy reports success but stores nothing: the original stays',()=>{
  const storage=createStorage({[KEYS.progress]:TRUNCATED});
  const write=storage.setItem;
  storage.setItem=(key,value)=>{if(key===KEYS.progress)write(key,value);};
  start(bootApp({storage}));
  assert.equal(storage.data.get(KEYS.progress),TRUNCATED);
});
test('storage cannot be read at start but works later: the unseen save is not replaced',()=>{
  const storage=createStorage({[KEYS.progress]:GOOD});storage.failGet=()=>true;
  const app=bootApp({storage});
  storage.failGet=()=>false;
  start(app);
  assert.equal(storage.data.get(KEYS.progress),GOOD);
});
test('a save from a newer game version is not replaced',()=>{
  const raw=JSON.stringify({...JSON.parse(GOOD),saveVersion:99});
  const storage=createStorage({[KEYS.progress]:raw});
  const app=bootApp({storage});
  start(app);app.run('saveProgress()');
  assert.equal(storage.data.get(KEYS.progress),raw);
});
