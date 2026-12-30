// Geometry generation only. No display clock, browser, GPU or race physics.
// Samples travel the entire ridge. Check the exact geometry in a separate pass.
import * as T from 'three'
import {createHash} from 'node:crypto'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {makeRidge} from '../src/world/land.js'
import {createBoulders} from '../src/world/boulders.js'
import {FINISH,metres} from '../src/world/course.js'
const [name='terrain',cycles='3']=process.argv.slice(2)
const round=x=>+x.toFixed(4)
const now=()=>performance.now()
function summary(values){
 const times=values.slice().sort((a,b)=>a-b)
 return {n:times.length,ms:round(times.reduce((a,b)=>a+b,0)),p99:round(times[Math.ceil(.99*times.length)-1]),
   p999:round(times[Math.ceil(.999*times.length)-1]),max:round(times.at(-1)),over2:times.filter(t=>t>2).length,
   over4:times.filter(t=>t>4).length,over8:times.filter(t=>t>8).length}
}
function visit(quality,positions,verify=false){
 const start=now()
 const scene=new T.Scene()
 const land=makeRidge(scene,{},quality),stones=createBoulders(scene,{},quality,{shade(){}})
 const init=round(now()-start)
 const terrain=[],boulders=[],spikes=[]
 const found=new Set(),cache=new Map(),seen=new WeakSet()
 const signature=createHash('sha256')
 const entries={}
 let instances=0,verts=0
 function inspect(s){
   for(const mesh of scene.children){
     if(!mesh.visible)continue
     const g=mesh.geometry,a=g.attributes,n=a.position.count
     const key=mesh.name+' '+n
     const ids=mesh.name+' '+n+' '+Number(mesh.castShadow)+' '+Number(mesh.receiveShadow)+'\n'
     signature.update(ids)
     if(seen.has(g))continue
     seen.add(g)
     const hash=createHash('sha256')
     for(const [k,p] of Object.entries({...a,...(g.index?{index:g.index}:{})})){
       hash.update(k).update(Buffer.from(p.array.buffer,p.array.byteOffset,p.array.byteLength))
     }
     hash.update(JSON.stringify(g.boundingSphere))
     const sum=hash.digest('hex')
     if(cache.has(key))assert.equal(cache.get(key),sum,key+' was regenerated differently')
     else{
       cache.set(key,sum);entries[key]=sum
       found.add(key);verts+=n
     }
     instances++
   }
 }
 for(const s of positions){
   const state={s},a=now()
   land.update(state)
   const b=now()
   stones.update(state)
   const c=now()
   if(verify){inspect(s);continue}
   terrain.push(b-a);boulders.push(c-b)
   if(c-a>.75)spikes.push([s,round(metres(s)),round(b-a),round(c-b)])
 }
 if(verify)return {quality,entries,count:found.size,verts,instances,frames:positions.length,display:signature.digest('hex')}
 return {quality,init,land:summary(terrain),rocks:summary(boulders),combined:summary(terrain.map((t,i)=>t+boulders[i])),spikes}
}
const steady=Array.from({length:FINISH*3+1},(_,i)=>i/3)
const results={node:process.version,steps:steady.length,cycles:[],geometry:[]}
for(let i=0;i<+cycles;i++){
 const r=visit('high',steady)
 results.cycles.push(r)
 console.log('Pass',i+1,'land max',r.land.max,'rock max',r.rocks.max,'over 4 ms',r.combined.over4,'over 8 ms',r.combined.over8)
}
for(const q of ['high','medium','low']){
 const check=visit(q,[...steady,0,110,482,1600,1090,1580,1120,0,81,240,167,112,75,4,320,306,1440,1600,0],true)
 console.log(q,check.count,check.verts,check.display)
 results.geometry.push(check)
}
await mkdir('qa/perf',{recursive:true})
await writeFile('qa/perf/'+name+'.json',JSON.stringify(results,null,2)+'\n')
