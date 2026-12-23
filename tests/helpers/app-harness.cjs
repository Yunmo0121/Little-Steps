'use strict';
// Runs the real app.js inside a minimal fake DOM so tests can boot the game from any save.
// Nothing in here re-implements game logic.
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');

const ROOT=path.join(__dirname,'..','..');
const KEYS={progress:'little-steps-kristie-v03',legacy:'little-steps-kristie-v02',tutorial:'little-steps-tutorial-v05'};

class FakeClassList{
  constructor(){this.names=new Set();}
  add(name){this.names.add(name);}
  remove(name){this.names.delete(name);}
  toggle(name,on=!this.names.has(name)){on?this.names.add(name):this.names.delete(name);}
}
class FakeElement{
  constructor(dataset={}){
    Object.assign(this,{children:[],textContent:'',innerHTML:'',dataset,classList:new FakeClassList(),value:52,width:420,height:145,style:{},disabled:false,hidden:false,listeners:{}});
  }
  addEventListener(type,fn){(this.listeners[type]??=[]).push(fn);}
  emit(type,event={}){for(const fn of this.listeners[type]||[])fn({target:this,preventDefault(){},...event});}
  setAttribute(){}
  append(...nodes){this.children.push(...nodes);}
  appendChild(node){this.children.push(node);return node;}
  replaceChildren(...nodes){this.children=nodes;}
  focus(){}
  scrollIntoView(){}
  getContext(){return new Proxy({},{get:()=>()=>{},set:()=>true});}
}

/** Map-backed localStorage. Set failGet / failSet to a predicate on the key to simulate a broken browser store. */
function createStorage(initial={}){
  const data=new Map(Object.entries(initial));
  const storage={
    data,writes:[],failGet:()=>false,failSet:()=>false,
    getItem(key){if(storage.failGet(key))throw new Error('SecurityError: storage unavailable');return data.has(key)?data.get(key):null;},
    setItem(key,value){if(storage.failSet(key,value))throw new Error('QuotaExceededError');storage.writes.push(key);data.set(key,String(value));},
    removeItem(key){data.delete(key);},
    key(i){return [...data.keys()][i]??null;},
    get length(){return data.size;}
  };
  return storage;
}

/** Boots app.js. Throws whatever app.js throws while starting. */
function bootApp({storage=createStorage(),source,random}={}){
  const elements=new Map();
  const get=selector=>{if(!elements.has(selector))elements.set(selector,new FakeElement());return elements.get(selector);};
  const tools=['hedge','mud','erase','start','goal'].map(tool=>new FakeElement({tool}));
  const algorithms=['bfs','dijkstra','astar'].map(algorithm=>new FakeElement({algorithm}));
  const document={
    querySelector:get,
    getElementById:id=>get('#'+id),
    querySelectorAll:selector=>selector==='[data-tool]'?tools:selector==='[data-algorithm]'?algorithms:[],
    createElement:()=>new FakeElement(),
    createDocumentFragment:()=>new FakeElement()
  };
  const context=vm.createContext({document,localStorage:storage,console,setTimeout,Date,
    window:{scrollTo(){},confirm:()=>true,addEventListener(){}}});
  if(random)vm.runInContext('Math',context).random=random;
  if(!source)vm.runInContext(fs.readFileSync(path.join(ROOT,'save-store.js'),'utf8'),context,{filename:'save-store.js'});
  vm.runInContext(source??fs.readFileSync(path.join(ROOT,'app.js'),'utf8'),context,{filename:'app.js'});
  const run=code=>vm.runInContext(code,context);
  return {
    run,storage,element:get,
    /** Evaluates an expression and returns a plain copy that deepEqual can compare. */
    value:expression=>{const json=run(`JSON.stringify(${expression})`);return json===undefined?undefined:JSON.parse(json);},
    saved:()=>JSON.parse(storage.data.get(KEYS.progress)),
    /** Walks a list of cells with the real manual-control function. */
    walk:cells=>run(`(()=>{const cells=${JSON.stringify(cells)};for(let i=1;i<cells.length;i++){
      const [r,c]=rcOf(cells[i-1]),[nr,nc]=rcOf(cells[i]);
      walkManually(DIRECTIONS.findIndex(([dr,dc])=>r+dr===nr&&c+dc===nc));}})()`)
  };
}
const fixture=name=>fs.readFileSync(path.join(ROOT,'tests','fixtures','saves',name+'.json'),'utf8').trim();
module.exports={ROOT,KEYS,createStorage,bootApp,fixture};
