'use strict';
// Season Two rules of the sea (transitions only). Learning updates are the next phase.
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const lantern=require('../../season2-engine.js');
const tides=require('../../season2-tides-engine.js');
const sandbox={window:{}};
vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../../season2-advanced-engine.js'),'utf8'),sandbox);
const advanced=sandbox.window.SeasonTwoAdvancedEngine;
const env=id=>advanced.createEnvironment(advanced.chapterConfigs[id]);
const MOVES=[[-1,0],[0,1],[1,0],[0,-1]];
const target=(rows,r,c)=>rows[r]?.[c]??'#';

test('Lantern Bay: every reef and edge blocks, every other move lands where the map says',()=>{
  lantern.ROWS.forEach((row,r)=>[...row].forEach((tile,c)=>{
    if(tile==='#')return;
    MOVES.forEach(([dr,dc],action)=>{
      const step=lantern.transition(lantern.at(r,c),action),into=target(lantern.ROWS,r+dr,c+dc);
      if(into==='#'){assert.equal(step.hit,true);assert.equal(step.next,lantern.at(r,c));return;}
      const carried=into==='>'&&target(lantern.ROWS,r+dr,c+dc+1)!=='#'?1:0;
      assert.equal(step.next,lantern.at(r+dr,c+dc+carried));
      assert.equal(step.cost,{'~':4,'^':2}[into]??1);
    });
  }));
});
test('Tidal Island: time always passes; the sandbar is closed at high tide and sweeps the boat home',()=>{
  for(let phase=0;phase<4;phase++)tides.ROWS.forEach((row,r)=>[...row].forEach((tile,c)=>{
    if(tile==='#')return;
    const here=tides.position(r,c),high=p=>p%4>=2;
    [...MOVES,[0,0]].forEach(([dr,dc],action)=>{
      const step=tides.transition(tides.encode(here,phase),action),into=target(tides.ROWS,r+dr,c+dc);
      const blocked=action!==4&&(into==='#'||(into==='T'&&high(phase)));
      const landing=blocked||action===4?here:tides.position(r+dr,c+dc);
      const swept=tides.tile(landing)==='T'&&high(phase+1);
      assert.equal(step.phase,(phase+1)%4);
      assert.equal(step.hit,blocked);
      assert.equal(step.swept,swept);
      assert.equal(step.pos,swept?tides.START:landing);
    });
  }));
});
for(const id of ['misty','starharbor'])test(`${id}: every reef and edge blocks`,()=>{
  const sea=env(id),rows=sea.cfg.map;
  rows.forEach((row,r)=>[...row].forEach((tile,c)=>{
    if(tile==='#')return;
    MOVES.forEach(([dr,dc],action)=>{
      const step=sea.step(sea.encode(sea.idx(r,c)),action,advanced.createRng(1)),blocked=target(rows,r+dr,c+dc)==='#';
      assert.equal(step.hit,blocked);
      assert.equal(step.base,blocked?sea.idx(r,c):sea.idx(r+dr,c+dc));
    });
  }));
});
test('Windward: gusts turn the boat left or right with the designed odds, never backwards',()=>{
  const sea=env('windward');
  for(const [tile,odds] of [['.',[.72,.14,0,.14]],['~',[.62,.19,0,.19]],['>',[.45,.45,0,.10]]]){
    const r=sea.cfg.map.findIndex(row=>row.includes(tile)),base=sea.idx(r,sea.cfg.map[r].indexOf(tile));
    const rng=advanced.createRng(7),count=[0,0,0,0],n=40000;
    for(let i=0;i<n;i++)count[sea.step(base,0,rng).actualAction]++;
    count.forEach((hits,action)=>assert.ok(Math.abs(hits/n-odds[action])<.012,`${tile} action ${action}: ${hits/n}`));
  }
});
test('Starharbor: coming home counts only with all three beacons',()=>{
  const sea=env('starharbor'),west=3,beside=sea.startBase+1;
  for(let mask=0;mask<8;mask++){
    const step=sea.step(sea.encode(beside,mask),west,advanced.createRng(1));
    assert.equal(step.base,sea.startBase);
    assert.equal(step.done,mask===7,`mask ${mask}`);
  }
});
