'use strict';
// The rule: until a copy of the original has been read back and matches, the main save is not written.
const test=require('node:test');
const assert=require('node:assert/strict');
const {KEYS,createStorage,bootApp,fixture}=require('../helpers/app-harness.cjs');

const GOOD=fixture('v03-current');
const DAMAGED=GOOD.slice(0,900);
const COPIES=[1,2,3].map(n=>`${KEYS.progress}-backup-${n}`);
const LEGACY=JSON.stringify({hasStarted:true,completed:true,xp:50,bestSteps:14,bestCost:16});
const start=app=>app.element('#continue-game').emit('click');
const hint=app=>app.element('#continue-hint').textContent;
const note=app=>app.element('#storage-note').textContent;

test('the copy is written before the main save, and is identical to the original',()=>{
  const storage=createStorage({[KEYS.progress]:DAMAGED});
  start(bootApp({storage}));
  assert.deepEqual(storage.writes.slice(0,2),[COPIES[0],KEYS.progress]);
  assert.equal(storage.data.get(COPIES[0]),DAMAGED);
});
test('one damaged save makes one copy, however often the game saves or reloads',()=>{
  const storage=createStorage({[KEYS.progress]:DAMAGED});
  start(bootApp({storage}));
  const again=bootApp({storage});again.run('continueAdventure();saveProgress();saveProgress()');
  storage.data.set(KEYS.progress,DAMAGED);
  start(bootApp({storage}));
  assert.deepEqual(COPIES.map(key=>storage.data.has(key)),[true,false,false]);
});
test('three different copies already kept: a fourth damaged save is left alone',()=>{
  const storage=createStorage({[KEYS.progress]:DAMAGED,[COPIES[0]]:'a',[COPIES[1]]:'b',[COPIES[2]]:'c'});
  start(bootApp({storage}));
  assert.deepEqual([KEYS.progress,...COPIES].map(key=>storage.data.get(key)),[DAMAGED,'a','b','c']);
});
test('when space becomes available later, the copy is made and saving resumes',()=>{
  const storage=createStorage({[KEYS.progress]:DAMAGED});storage.failSet=()=>true;
  const app=bootApp({storage});
  start(app);
  assert.equal(storage.data.get(KEYS.progress),DAMAGED);
  storage.failSet=()=>false;app.run('saveProgress()');
  assert.equal(storage.data.get(COPIES[0]),DAMAGED);
  assert.equal(app.saved().activeChapter,1);
  assert.match(note(app),/^Your progress is saved/);
});
test('playing unsaved: going to the menu and back does not fall back to the old save',()=>{
  for(const entries of [{[KEYS.progress]:DAMAGED,[KEYS.legacy]:LEGACY},{[KEYS.progress]:GOOD}]){
    const storage=createStorage(entries),app=bootApp({storage});
    storage.failSet=()=>true;
    app.run('continueAdventure();openChapter(2);showScreen("menu");continueAdventure()');
    assert.equal(app.run('activeChapter'),2);
  }
});
test('Reset save also removes the copies and saving works again afterwards',()=>{
  const storage=createStorage({[KEYS.progress]:JSON.stringify({...JSON.parse(GOOD),saveVersion:99}),[COPIES[0]]:'a',[COPIES[2]]:'c','another-site-key':'keep'});
  const app=bootApp({storage});
  app.element('#erase-save').emit('click');
  assert.deepEqual([...storage.data.keys()],['another-site-key']);
  start(app);
  assert.equal(app.saved().activeChapter,1);
});
test('Reset save in a browser that refuses to remove data does not claim success',()=>{
  const storage=createStorage({[KEYS.progress]:GOOD});storage.removeItem=()=>{throw new Error('blocked');};
  const app=bootApp({storage});
  app.element('#erase-save').emit('click');
  assert.match(note(app),/blocking local storage/);
});

// What the player reads. Wording lives in the menu hint and the existing Settings note.
test('healthy save and new player: both texts are unchanged',()=>{
  const returning=bootApp({storage:createStorage({[KEYS.progress]:GOOD})});
  assert.equal(hint(returning),'Return to Chapter 4 · Whispering Woods');
  assert.equal(note(returning),'Your progress is saved in this browser only (not GitHub or other devices).');
  assert.equal(hint(bootApp()),'Begin with the first little step');
});
test('damaged save: the menu says so before the player presses Start, and Settings mentions the copy after',()=>{
  const app=bootApp({storage:createStorage({[KEYS.progress]:DAMAGED})});
  assert.match(hint(app),/damaged/);
  start(app);
  assert.match(hint(app),/Return to Chapter 1/);
  assert.match(note(app),/copy of a damaged save is kept/);
});
test('damaged v03 with v02, and a repaired field, are both mentioned in the menu',()=>{
  assert.match(hint(bootApp({storage:createStorage({[KEYS.progress]:DAMAGED,[KEYS.legacy]:LEGACY})})),/older save/);
  assert.match(hint(bootApp({storage:createStorage({[KEYS.progress]:JSON.stringify({...JSON.parse(GOOD),xp:'lots'})})})),/Chapter 4.*damaged/);
});
test('whenever progress is not being saved, menu and Settings both say so',()=>{
  const cases={
    'copy failed':()=>{const s=createStorage({[KEYS.progress]:DAMAGED});s.failSet=()=>true;return s;},
    'newer version':()=>createStorage({[KEYS.progress]:JSON.stringify({...JSON.parse(GOOD),saveVersion:4})}),
    'blocked':()=>{const s=createStorage();s.failGet=s.failSet=()=>true;return s;},
    'full':()=>{const s=createStorage();s.failSet=()=>true;return s;}
  };
  for(const [name,make] of Object.entries(cases)){
    const app=bootApp({storage:make()});start(app);
    assert.match(hint(app),/not being saved/,name);
    assert.doesNotMatch(note(app),/^Your progress is saved/,name);
  }
});
