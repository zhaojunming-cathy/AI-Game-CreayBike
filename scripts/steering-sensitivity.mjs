import {Race} from '../src/sim/race.js'
import {turns} from '../tests/turns.mjs'
import {writeFile,mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
const choose=(a,frac)=>a.slice().sort((x,y)=>x-y)[Math.floor((a.length-1)*frac)]
const run=(distanceNoise,holdNoise,seed,hz)=>{
 function uniform(){
   seed=(Math.imul(seed,1664525)+1013904223)>>>0
   return seed/2147483648-1
 }
 const controls=turns.map(([m,dt])=>[m+distanceNoise*uniform(),Math.sign(dt),Math.max(.05,Math.abs(dt)+holdNoise*uniform())])
 const collisions=[],missed=[]
 const r=new Race((ev)=>{if(ev==='hit')collisions.push(Math.round(r.distance/10)*10);if(ev==='miss')missed.push(r.gate)})
 r.start()
 let index=0,turn=0,release=0
 const keep=[]
 while(r.active&&r.elapsed<160){
   if(r.elapsed>=release-1e-7)turn=0
   if(index<controls.length&&r.distance>=controls[index][0]){
      const [m,steer,hold]=controls[index++]
      turn=steer;release=r.elapsed+hold
      keep.push({metres:Math.round(r.distance),s:r.elapsed,speed:r.speed*3.6,steer,hold,u:r.u})
   }
   r.advance(1/hz,{pedal:1,steer:turn})
 }
 assert.equal(r.mode,'finish')
 return {time:r.total,ride:r.elapsed,penalty:r.penalty,crashes:r.crashes,hits:r.hits,cleared:r.cleared,collisions,missed,keep}
}
const exact=[24,30,60,90,120,144].map(hz=>({hz,...run(0,0,1,hz)}))
const varied=[]
for(const [m,ms] of [[1,25],[2,50],[3,75],[4,100]]){
 const size=Number(process.argv[2]||250),sample=[]
 for(let i=0;i<size;i++)sample.push(run(m,ms/1000,1+13*i,60))
 const times=sample.map(r=>r.time)
 const count=items=>items.reduce((r,v)=>{r[v]=(r[v]||0)+1;return r},{})
 const row={m,ms,size,gold:sample.filter(r=>r.cleared===10&&!r.penalty&&r.time<=90).length,
  under105:sample.filter(r=>r.time<=105).length,p50:choose(times,.5),p95:choose(times,.95),
  crashes:sample.reduce((a,r)=>a+r.crashes,0),misses:count(sample.flatMap(r=>r.missed)),hits:count(sample.flatMap(r=>r.collisions))}
 varied.push(row);console.log(row)
}
console.table(exact.map(({hz,time,penalty,crashes,hits,cleared})=>({hz,time,penalty,crashes,hits,cleared})))
const clean=exact.every(r=>!r.penalty&&r.cleared===10&&r.time<=90)
const data={turns,exact,varied,clean}
await mkdir('qa/perf',{recursive:true})
await writeFile('qa/perf/sparse.json',JSON.stringify(data,null,2))
assert.ok(clean)
