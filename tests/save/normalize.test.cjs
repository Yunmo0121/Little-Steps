'use strict';
// The validator on its own: plain data in, plain data out. No browser, no DOM.
const test=require('node:test');
const assert=require('node:assert/strict');
const {normalize}=require('../../save-store.js');
const {fixture}=require('../helpers/app-harness.cjs');

const SAVE=()=>JSON.parse(fixture('v03-current'));
const check=changes=>normalize({...SAVE(),...changes});

for(const name of ['v03-first-release','v03-first-release-chapter5-trained','v03-season-one-1.2.3','v03-current'])
  test(`${name}: a real save has nothing to repair`,()=>{assert.deepEqual(normalize(JSON.parse(fixture(name))).issues,[]);});

test('missing and null fields are normal, not damage',()=>{
  const {save,issues}=normalize({hasStarted:true,completedChapters:[1,2],stars:null});
  assert.deepEqual(issues,[]);
  assert.deepEqual([save.xp,save.chapterBest,save.stars,save.routeRecords,save.storySeen],[100,{},{},{},{}]);
});
test('the input is never modified',()=>{
  const input=SAVE();input.stars[2]=[1,1,9];input.trainingHistory=[null];
  const before=JSON.stringify(input);normalize(input);
  assert.equal(JSON.stringify(input),before);
});
for(const [field,value,expected] of [
  ['xp','lots',150],['xp',-50,150],['xp',Infinity,150],['xp',true,150],['xp',[5],150],['xp','',150],
  ['completedChapters','1,2',[]],['completedChapters',[1,'2',99,3],[1,3]],
  ['chapterBest','x',{}],['chapterBest',{1:{steps:12,cost:20},2:{steps:14,cost:-1},9:{steps:1,cost:1}},{1:{steps:12,cost:20}}],
  ['stars',[1],{}],['stars',{2:[3,1,'x'],3:5,8:[1]},{2:[1,3]}],
  ['routeRecords',7,{}],['routeRecords',{2:{bfs:{steps:14,cost:26,signature:'s'},manual:5,astar:{steps:16}}},{2:{bfs:{steps:14,cost:26,signature:'s'}}}],
  ['trainingHistory',[null,{episode:20,success:.5},{episode:'x',success:1}],[{episode:20,success:.5}]]
])test(`${field} = ${JSON.stringify(value)??value}: repaired and reported`,()=>{
  const {save,issues}=check({[field]:value});
  assert.deepEqual(save[field],expected);
  assert.deepEqual(issues,[field]);
});
test('storySeen that is not a record is reported, and the old chapter 2 flag still counts',()=>{
  const {save,issues}=check({storySeen:5,chapter2StorySeen:true});
  assert.deepEqual(save.storySeen,{2:true});assert.deepEqual(issues,['storySeen']);
});
// The game already falls back safely for these. They are reported so the original can be kept.
for(const [field,value] of [['terrain',['grass']],['terrain','x'],['start',-1],['goal',99],['activeChapter',99],['activeChapter','4'],['diaryEvents','x'],['diaryEvents',['ok',5]],['speed','fast'],['qValues',[[1]]]])
  test(`${field} = ${JSON.stringify(value)}: reported`,()=>{assert.deepEqual(check({[field]:value}).issues,[field]);});
test('an unknown terrain name is reported',()=>{
  const terrain=SAVE().terrain;terrain[25]='lava';
  assert.deepEqual(check({terrain}).issues,['terrain']);
});
test('skipped chapters are accepted as they are',()=>{
  const {save,issues}=check({completedChapters:[5],xp:50});
  assert.deepEqual(save.completedChapters,[5]);assert.deepEqual(issues,[]);
});
