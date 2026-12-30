import test from 'node:test'
import assert from 'node:assert/strict'
import {award,deltaText,record,saveRecord} from '../src/sim/score.js'

test('Gold requires a penalty-free ride and all gates. Other awards use final time',()=>{
 assert.match(award({total:90,penalty:0,cleared:10}),/金牌/)
 assert.match(award({total:90,penalty:1,cleared:10}),/银牌/)
 assert.match(award({total:105}),/银牌/)
 assert.match(award({total:105.01}),/铜牌/)
 assert.match(award({total:120.01}),/完赛/)
 assert.equal(deltaText(-.009),'领先 0.01 秒')
 assert.equal(deltaText(.04),'落后 0.04 秒')
 assert.equal(deltaText(.001),'与纪录持平')
})
test('Invalid, disabled, partial and slower results cannot replace a valid local record',()=>{
 let stored
 const prior=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
 try{
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    getItem(){return stored},setItem(k,v){stored=v}
  }})
  const finish={mode:'finish',total:89,splits:Array.from({length:10},(_,i)=>({time:8*(i+1)}))}
  for(const invalid of ['wrong','{"time":-200}',JSON.stringify({time:1,splits:Array(10).fill(2)})]){
   stored=invalid;assert.equal(record(),null)
  }
  saveRecord({...finish,mode:'ride'});assert.equal(record(),null)
  saveRecord(finish);assert.equal(record().time,89);assert.equal(record().splits[4],40)
  saveRecord({...finish,total:90});assert.equal(record().time,89)
  saveRecord({...finish,total:85});assert.equal(record().time,85)
  Object.defineProperty(globalThis,'localStorage',{configurable:true,get(){throw Error('unavailable')}})
  assert.equal(record(),null);assert.doesNotThrow(()=>saveRecord(finish))
 }finally{
  if(prior)Object.defineProperty(globalThis,'localStorage',prior)
  else delete globalThis.localStorage
 }
})

test('A result on the previous ridge cannot obscure a new finish or its split times',()=>{
 const original=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
 const old=JSON.stringify({time:68,splits:Array.from({length:10},(_,i)=>6*(i+1))})
 const store=new Map([['cloudbreak.windward-v1',old]])
 try{
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    getItem:key=>store.get(key)??null,setItem:(key,value)=>store.set(key,value)
  }})
  assert.equal(record(),null)
  const next=Array.from({length:10},(_,i)=>8*(i+1))
  saveRecord({mode:'finish',total:83.2,splits:next.map(time=>({time}))})
  assert.deepEqual(record(),{time:83.2,splits:next})
  assert.equal(store.get('cloudbreak.windward-v1'),old)
  assert.deepEqual(JSON.parse(store.get('cloudbreak.windward-v2')),record())
  assert.equal(store.size,2)
 }finally{
   if(original)Object.defineProperty(globalThis,'localStorage',original)
   else delete globalThis.localStorage
 }
})
