'use strict';
// Valid JSON with bad fields: the game starts, keeps what is sound and never loses the original text.
const test=require('node:test');
const assert=require('node:assert/strict');
const {KEYS,createStorage,bootApp,fixture}=require('../helpers/app-harness.cjs');

const SAVE=()=>JSON.parse(fixture('v03-current'));
const withField=(path,value)=>{const save=SAVE();const parts=path.split('.');const last=parts.pop();parts.reduce((o,k)=>o[k],save)[last]=value;return JSON.stringify(save);};
const boot=raw=>bootApp({storage:createStorage({[KEYS.progress]:raw})});
const preserved=(app,raw)=>[...app.storage.data.values()].includes(raw);
const expectBoot=raw=>{let app;assert.doesNotThrow(()=>{app=boot(raw);},'the game must start');return app;};

// ---- tolerated today, keep it that way -------------------------------------------------
for(const [path,value,expression,expected] of [
  ['xp','150','progress.xp',150],
  ['completedChapters',[3,1,2,2],'progress.completedChapters',[1,2,3]],
  ['completedChapters',[1,99,0,2.5,2],'progress.completedChapters',[1,2]],
  ['completedChapters',[5],'progress.completedChapters',[5]],
  ['activeChapter',99,'activeChapter',1],
  ['activeChapter','4','activeChapter',1],
  ['terrain',['grass'],'terrain.length',80],
  ['start',-1,'start',70],
  ['speed',9999,'speedInput.value',100],
  ['speed','fast','speedInput.value',52],
  ['diaryEvents',[1,'kept',null],'diaryEvents',['kept']],
  ['qValues',[[1,2,3,4]],'trained',false],
  ['trainingHistory','x','trainingHistory',[]],
  ['stars.4',null,'starTextForChapter(4)','☆ ☆ ☆']
])test(`tolerated: ${path} = ${JSON.stringify(value)}`,()=>{assert.deepEqual(boot(withField(path,value)).value(expression),expected);});
test('tolerated: an unknown terrain name becomes grass, the other cells are kept',()=>{
  const save=SAVE();save.terrain[25]='lava';
  const app=boot(JSON.stringify(save));
  assert.deepEqual(app.value('terrain'),SAVE().terrain.map((t,i)=>i===25?'grass':t));
});

// ---- P0-2: one bad field must not stop the game or take the other fields with it -----------
for(const [path,value] of [['stars.4',5],['stars.4',{}],['trainingHistory',[null]]])
  test(`${path} = ${JSON.stringify(value)}: the game starts and all other progress is kept`,()=>{
    const app=expectBoot(withField(path,value));
    assert.deepEqual(app.value('[progress.completedChapters,progress.xp,activeChapter]'),[[1,2,3],150,4]);
    assert.deepEqual(app.value('progress.stars[3]'),[1,2]);
  });
for(const value of [5,'x'])
  test(`routeRecords.2 = ${JSON.stringify(value)}: chapter 2 can still be completed and saved`,()=>{
    const app=expectBoot(withField('routeRecords.2',value));
    app.run('openChapter(2)');
    assert.doesNotThrow(()=>app.run('completeChapter(16,16,"Dijkstra")'));
    assert.deepEqual(app.saved().routeRecords[2].dijkstra.cost,16);
  });

// ---- P0-4: a repaired field must leave the original text recoverable -----------------------
for(const [path,value] of [['completedChapters','1,2,3'],['xp','lots'],['stars',[1,2]],['chapterBest','x'],['routeRecords',7],
  ['terrain',['grass']],['diaryEvents','x'],['activeChapter',99]])
  test(`${path} = ${JSON.stringify(value)}: the original save is still in storage after the next write`,()=>{
    const raw=withField(path,value);
    const app=expectBoot(raw);
    app.run('continueAdventure();saveProgress()');
    assert.ok(preserved(app,raw),'the original text was replaced and no copy exists');
  });

// ---- P2-4: impossible numbers -------------------------------------------------------------
for(const [label,raw] of [['-50',withField('xp',-50)],['1e999 (Infinity)',withField('xp',150).replace('"xp":150','"xp":1e999')]])
  test(`xp = ${label}: XP shown to the player is a finite number of at least 0`,()=>{
    const xp=expectBoot(raw).run('progress.xp');
    assert.ok(Number.isFinite(xp)&&xp>=0,`got ${xp}`);
  });
test('a negative best cost is not kept as an unbeatable record',()=>{
  const app=expectBoot(withField('chapterBest.3',{steps:16,cost:-3}));
  app.run('continueAdventure();openChapter(3);completeChapter(16,20,"A*")');
  assert.equal(app.saved().chapterBest[3].cost,20);
});
test('duplicate and unknown stars are not counted',()=>{
  const app=expectBoot(withField('stars.2',[1,1,1,9]));
  assert.deepEqual(app.value('progress.stars[2]'),[1]);
});
