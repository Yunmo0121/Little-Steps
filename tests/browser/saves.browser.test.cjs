'use strict';
// Real Chrome, real localStorage, real clicks. Run with: npm install && npm run test:browser
// Uses the installed Google Chrome; set CHROME_PATH to use another Chromium.
const test=require('node:test');
const assert=require('node:assert/strict');
const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require('playwright-core');
const {ROOT,KEYS,fixture}=require('../helpers/app-harness.cjs');

const TYPES={'.html':'text/html','.js':'text/javascript','.css':'text/css','.webp':'image/webp','.svg':'image/svg+xml','.png':'image/png'};
let server,browser,url;
test.before(async()=>{
  server=http.createServer((request,response)=>{
    const name=decodeURIComponent(request.url.split('?')[0]);
    const file=path.join(ROOT,name==='/'?'index.html':name);
    if(!file.startsWith(ROOT)||!fs.existsSync(file)){response.writeHead(404).end();return;}
    response.writeHead(200,{'content-type':TYPES[path.extname(file)]||'application/octet-stream'}).end(fs.readFileSync(file));
  });
  await new Promise(done=>server.listen(0,'127.0.0.1',done));
  url=`http://127.0.0.1:${server.address().port}/`;
  browser=await chromium.launch(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{channel:'chrome'});
});
test.after(async()=>{await browser?.close();server?.close();});

/** Opens the game with the given storage already in place, as if the player came back. */
async function visit(entries={}){
  const context=await browser.newContext(),page=await context.newPage();
  page.setDefaultTimeout(8000);
  page.errors=[];page.on('pageerror',error=>page.errors.push(error.message));
  page.on('dialog',dialog=>dialog.accept());
  await page.route('**/__seed',route=>route.fulfill({contentType:'text/html',body:'seed'}));
  await page.goto(url+'__seed');
  await page.evaluate(saved=>{for(const [key,value] of Object.entries(saved))localStorage.setItem(key,value);},entries);
  await page.goto(url);
  return page;
}
const stored=(page,key=KEYS.progress)=>page.evaluate(name=>localStorage.getItem(name),key);
const allStored=page=>page.evaluate(()=>Object.values({...localStorage}));
const openSeasonTwo=async page=>{await page.click('#menu-screen [data-open-screen="worldbook"]');await page.click('[data-open-screen="season2"]');};

test('new player: start, finish chapter 1 with BFS, refresh, continue',async()=>{
  const page=await visit();
  assert.equal(await page.textContent('#menu-resume-label'),'Start Journey');
  await page.click('#continue-game');
  await page.click('#story-skip');
  await page.click('#tutorial-skip');
  await page.locator('#speed').fill('100');
  await page.click('.algorithm[data-algorithm="bfs"]');
  await page.waitForSelector('#finish-overlay:not([hidden])',{timeout:30000});
  await page.reload();
  assert.equal(await page.textContent('#menu-resume-label'),'Continue Journey');
  await page.click('[data-open-screen="collection"]');
  assert.equal(await page.textContent('#collection-xp'),'50');
  assert.equal(await page.textContent('#collection-pages'),'1 / 5');
  assert.deepEqual(page.errors,[]);
});
for(const name of ['v03-first-release','v03-season-one-1.2.3','v03-current'])
  test(`returning player with ${name}: menu, continue, change something, refresh`,async()=>{
    const original=JSON.parse(fixture(name)),page=await visit({[KEYS.progress]:fixture(name)});
    assert.equal(await stored(page),fixture(name),'opening the page rewrites nothing');
    assert.match(await page.textContent('#continue-hint'),new RegExp(`Chapter ${original.activeChapter} `));
    await page.click('#continue-game');
    assert.equal(await page.isVisible('#game-screen'),true);
    assert.equal(await page.locator('.garden-cell').count(),80);
    await page.locator('#speed').fill('90');
    await page.reload();
    const now=JSON.parse(await stored(page));
    assert.equal(now.speed,90);
    for(const field of ['xp','completedChapters','chapterBest','terrain','activeChapter'])assert.deepEqual(now[field],original[field],field);
    assert.deepEqual(now.stars,original.stars??{});
    assert.deepEqual(page.errors,[]);
  });
test('v02 player: chapter 1 progress is imported, the old entry stays',async()=>{
  const raw=JSON.stringify({hasStarted:true,completed:true,xp:50,bestSteps:14,bestCost:16}),page=await visit({[KEYS.legacy]:raw});
  await page.click('#continue-game');
  await page.click('#back-to-menu');
  await page.click('[data-open-screen="collection"]');
  assert.equal(await page.textContent('#collection-pages'),'1 / 5');
  assert.equal(await stored(page,KEYS.legacy),raw);
});
test('Season Two training survives a refresh and leaves Season One alone',async()=>{
  const page=await visit({[KEYS.progress]:fixture('v03-current')});
  await openSeasonTwo(page);
  await page.click('#s2-start');await page.click('#s2-story-skip');await page.click('#s2-train-small');
  await page.click('[data-tide-go="story"]');await page.click('#tide-story-skip');await page.click('#tide-train-200');
  await page.click('[data-s2a-chapter="misty"]');await page.click('#s2a-story-skip');await page.click('#s2a-train-200');
  await page.reload();
  for(const id of ['s2-episodes','tide-episodes','s2a-episodes'])assert.equal(await page.textContent('#'+id),'200',id);
  assert.equal(await stored(page),fixture('v03-current'));
  assert.deepEqual(page.errors,[]);
});

// ---- damaged Season One saves --------------------------------------------------------------
test('one bad field: Continue still opens the game',async()=>{
  const save=JSON.parse(fixture('v03-current'));save.stars[4]=5;
  const page=await visit({[KEYS.progress]:JSON.stringify(save)});
  await page.click('#continue-game');
  assert.equal(await page.isVisible('#game-screen'),true);
  assert.deepEqual(page.errors,[]);
});
test('damaged JSON: Start, then refresh - the original text is still in the browser',async()=>{
  const raw=fixture('v03-current').slice(0,900),page=await visit({[KEYS.progress]:raw});
  await page.click('#continue-game');
  await page.reload();
  assert.ok((await allStored(page)).includes(raw));
});
test('real quota: no room for a copy, so the damaged original is not replaced',async()=>{
  const raw='{damaged '+'x'.repeat(3*1024*1024),page=await visit({[KEYS.progress]:raw});
  await page.click('#continue-game');
  assert.equal(await page.isVisible('#game-screen'),true,'still playable');
  assert.equal((await stored(page)).length,raw.length);
});
// ---- Season Two training data: expected to FAIL until its own step ---------------------------
const blank=(states,actions)=>({q:Array.from({length:states},()=>Array(actions).fill(0)),history:[null],episodes:1,seed:42,rngState:42});
const both=model=>({version:1,method:'qlearning',models:{qlearning:model,sarsa:model}});
for(const [chapter,key,value,open,story] of [
  ['Tidal Island','little-steps-tidal-island-alpha14',both(blank(252,5)),'[data-tide-go="story"]','#tide-story'],
  ['Misty Reef','little-steps-season2-advanced-v01',{current:'misty',chapters:{misty:{method:'qlearning',experiment:{type:'misty'},models:{}}}},'[data-s2a-chapter="misty"]','#s2a-story']
])test(`${chapter}: bad training data does not lock the chapter`,{todo:'P1-3'},async()=>{
  const page=await visit({[key]:JSON.stringify(value)});
  await openSeasonTwo(page);
  await page.click(open);
  assert.equal(await page.isVisible(story),true);
  assert.deepEqual(page.errors,[]);
});
test('Misty Reef: just opening the chapter does not replace unreadable training data',{todo:'P1-10'},async()=>{
  const page=await visit({'little-steps-season2-advanced-v01':'{bad'});
  await openSeasonTwo(page);
  await page.click('[data-s2a-chapter="misty"]');
  assert.ok((await allStored(page)).includes('{bad'));
});
