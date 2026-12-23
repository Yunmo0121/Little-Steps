/* Season One saves: reading, migrating, repairing and protecting stored progress. No DOM and no game globals. */
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.LittleStepsSaves=api;
})(typeof globalThis!=='undefined'?globalThis:null,function(){
'use strict';
const KEY='little-steps-kristie-v03';
const LEGACY_KEY='little-steps-kristie-v02';
const COPY_KEYS=[1,2,3].map(n=>`${KEY}-backup-${n}`);
// Saves carry no version number yet. The first format change must write saveVersion:4.
const VERSION=3;
const defaultProgress=()=>({hasStarted:false,xp:0,completedChapters:[],chapterBest:{},stars:{},routeRecords:{},storySeen:{},chapter2StorySeen:false,activeChapter:1,lastPlayed:null});

const CHAPTERS=[1,2,3,4,5];
const STARS=[1,2,3];
const TERRAIN=['grass','hedge','mud'];
const isRecord=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const isCount=value=>Number.isInteger(value)&&value>=0;
const uniqueSorted=values=>[...new Set(values)].sort((a,b)=>a-b);

/**
 * Turns a parsed save into one the game can trust. Only broken parts are replaced.
 * `issues` names every field that was present but wrong. A missing field is normal in an older save.
 */
function normalize(raw,{cells=80}={}){
  const issues=[];
  const report=field=>{if(!issues.includes(field))issues.push(field);};
  const has=field=>raw[field]!==undefined&&raw[field]!==null;
  const expect=(field,valid)=>{if(has(field)&&!valid(raw[field]))report(field);};
  /** Keeps the items that pass; anything else is dropped and reported. */
  const list=(field,value,valid)=>{
    if(!Array.isArray(value)){report(field);return [];}
    const kept=value.filter(valid);
    if(kept.length!==value.length)report(field);
    return kept;
  };
  /** Rebuilds a { key: value } record. `convert` returns undefined for an entry that cannot be used. */
  const record=(field,value,validKey,convert)=>{
    if(!isRecord(value)){report(field);return {};}
    const result={};
    for(const [key,entry] of Object.entries(value)){
      if(entry===null)continue;
      const converted=validKey(key)?convert(entry):undefined;
      if(converted===undefined)report(field);else result[key]=converted;
    }
    return result;
  };
  const isChapter=key=>CHAPTERS.includes(Number(key));
  const byChapter=(field,convert)=>has(field)?record(field,raw[field],isChapter,convert):{};

  const completedChapters=has('completedChapters')?uniqueSorted(list('completedChapters',raw.completedChapters,n=>CHAPTERS.includes(n))):[];
  let xp=50*completedChapters.length;
  if(has('xp')){
    const readable=typeof raw.xp==='number'||(typeof raw.xp==='string'&&raw.xp.trim()!=='');
    const number=readable?Number(raw.xp):NaN;
    if(Number.isFinite(number)&&number>=0)xp=number;else report('xp');
  }
  // v02 may lack a best result, so a missing number is fine here; a wrong one is not.
  const bestResult=entry=>isRecord(entry)&&[entry.steps,entry.cost].every(n=>n===undefined||n===null||isCount(n))?entry:undefined;
  const routeRecord=entry=>isRecord(entry)&&isCount(entry.steps)&&isCount(entry.cost)?entry:undefined;
  const point=entry=>isRecord(entry)&&Number.isFinite(entry.episode)&&Number.isFinite(entry.success);

  const save={...raw,xp,completedChapters,
    chapterBest:byChapter('chapterBest',bestResult),
    stars:byChapter('stars',entry=>Array.isArray(entry)?uniqueSorted(list('stars',entry,n=>STARS.includes(n))):undefined),
    routeRecords:byChapter('routeRecords',entry=>isRecord(entry)?record('routeRecords',entry,()=>true,routeRecord):undefined),
    storySeen:{...byChapter('storySeen',Boolean),...(raw.chapter2StorySeen?{2:true}:{})},
    trainingHistory:has('trainingHistory')?list('trainingHistory',raw.trainingHistory,point):[]};

  // The game itself falls back safely for these, so they are only reported.
  const isCell=value=>isCount(value)&&value<cells;
  expect('activeChapter',value=>CHAPTERS.includes(value));
  expect('terrain',value=>Array.isArray(value)&&value.length===cells&&value.every(name=>TERRAIN.includes(name)));
  expect('start',isCell);
  expect('goal',value=>isCell(value)&&value!==raw.start);
  expect('diaryEvents',value=>Array.isArray(value)&&value.every(text=>typeof text==='string'));
  expect('speed',Number.isFinite);
  expect('qValues',value=>Array.isArray(value)&&value.every(row=>Array.isArray(row)&&row.length===4&&row.every(Number.isFinite)));
  return {save,issues};
}
/** v0.2 only had Chapter 1. */
function importLegacy(legacy){
  return {...legacy,activeChapter:1,completedChapters:legacy.completed?[1]:[],
    chapterBest:legacy.completed?{1:{steps:legacy.bestSteps,cost:legacy.bestCost}}:{},
    xp:legacy.completed?Math.max(50,Number(legacy.xp)||0):0};
}
const parse=text=>{try{return JSON.parse(text);}catch(e){return undefined;}};

/**
 * Loads and writes the save. One rule: text that could not be fully used is never replaced
 * until an identical copy has been written and read back.
 *
 * status after load(): empty | ok | migrated | repaired | unreadable | newer | unavailable
 */
function createStore(storage,options){
  let status='empty';
  let original=null;   // text that still needs a copy before the main save may be written
  let copied=false;
  let unsaved=false;   // the last write was refused or failed, so memory is ahead of storage

  function loadLegacy(){
    const legacy=parse(storage.getItem(LEGACY_KEY)||'null');
    return isRecord(legacy)&&legacy.hasStarted?normalize(importLegacy(legacy),options).save:null;
  }
  function load(){
    if(unsaved)return null;
    try{
      original=null;
      const text=storage.getItem(KEY);
      if(!text){
        const save=loadLegacy();
        status=save?'migrated':'empty';
        return save;
      }
      const raw=parse(text);
      if(isRecord(raw)&&Number(raw.saveVersion)>VERSION){status='newer';return null;}
      if(!isRecord(raw)||raw.hasStarted!==true){status='unreadable';original=text;return loadLegacy();}
      const {save,issues}=normalize(raw,options);
      status=issues.length?'repaired':'ok';
      if(issues.length)original=text;
      return save;
    }catch(e){status='unavailable';return null;}
  }
  /** True only when some copy slot is proven to hold exactly this text. Existing copies are never replaced. */
  function keepCopy(text){
    for(const key of COPY_KEYS){
      const existing=storage.getItem(key);
      if(existing===text)return true;
      if(existing!==null)continue;
      storage.setItem(key,text);
      return storage.getItem(key)===text;
    }
    return false;
  }
  function write(state){
    unsaved=true;
    // Something is stored that we could not read or must not touch.
    if(status==='newer'||status==='unavailable')return false;
    try{
      if(original!==null){
        if(!keepCopy(original))return false;
        original=null;copied=true;
      }
      storage.setItem(KEY,JSON.stringify(state));
      unsaved=false;
    }catch(e){/* storage full or blocked: the previous save is still whole */}
    return !unsaved;
  }
  /** The player asked for everything to go, so the copies go too. */
  function erase(){
    unsaved=true; // stays true if the browser refuses to remove something
    for(const key of [KEY,LEGACY_KEY,...COPY_KEYS])storage.removeItem(key);
    status='empty';original=null;copied=false;unsaved=false;
  }
  return {load,write,erase,state:()=>({status,copyPending:original!==null,copied,unsaved})};
}
/** The part of a normalized save that belongs in the game's `progress`; the rest describes the map in play. */
function toProgress(save){
  return {...defaultProgress(),hasStarted:true,xp:save.xp,completedChapters:save.completedChapters,chapterBest:save.chapterBest,
    stars:save.stars,routeRecords:save.routeRecords,storySeen:save.storySeen,chapter2StorySeen:!!save.chapter2StorySeen,
    activeChapter:Number.isInteger(save.activeChapter)?save.activeChapter:1,lastPlayed:save.lastPlayed||null};
}
return {defaultProgress,normalize,toProgress,createStore};
});
