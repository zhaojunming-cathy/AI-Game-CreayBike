// Project the actual cockpit geometry through the near lens in a real race.
// This is a CPU motion audit, independent of GPU frame cost.
import {build} from 'esbuild'
import {mkdir,writeFile,rm} from 'node:fs/promises'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import * as T from 'three'
import assert from 'node:assert/strict'
import {Race} from '../src/sim/race.js'
import {followCamera} from '../src/sim/camera.js'
import {riderInput,landmarks} from '../tests/driver.mjs'
import {projected} from '../qa/art/cockpit-check.js'

const [name='motion',subset='all']=process.argv.slice(2)
const temp='work/cockpit-'+process.pid+'.mjs'
await mkdir('work',{recursive:true})
await mkdir('qa/perf',{recursive:true})
await build({entryPoints:['src/bike/cockpit.js'],outfile:temp,platform:'node',bundle:true,format:'esm',external:['three','three/*'],loader:{'.bin':'dataurl'}})
const {createCockpit}=await import(pathToFileURL(resolve(temp))).finally(()=>rm(temp,{force:true}))
const camera=new T.PerspectiveCamera(64,1,.014,8),cockpit=createCockpit()
const samples=[0,24,63,103,144,197,215,224,231,240,247,257,267,302,332,360]
const rows=[]
function run(aspect,mode,rate,steady){
 const model=new Race(),view=followCamera()
 const dt=1/rate
 model.start()
 camera.aspect=aspect
 camera.updateProjectionMatrix()
 const rec={aspect,mode,rate,steady,clipped:0,frames:0,min:1,max:0,step:0,angles:[Infinity,-Infinity],poses:[]}
 const capture=mode==='coast'&&aspect===1&&!steady&&rate===24
 let previous,mesh
 cockpit.root.traverse(o=>{if(o.name.startsWith('Handlebar'))mesh=o})
 const point=new T.Vector3(),left=new T.Vector3()
 for(let i=0;model.active&&i<=rate*(subset==='all'?142:15);i++){
   const controls=mode==='coast'?{}:mode==='weave'?{pedal:.65,steer:.26*Math.sin(.16*model.s),jump:model.s%62<.35}:riderInput(model,landmarks,true)
   const delta=i?model.advance(dt,controls):0
   const p=view.frame(model,delta,aspect,steady)
   cockpit.update({...p,aspect})
   cockpit.root.updateMatrixWorld()
   if(capture&&samples.includes(i))rec.poses.push({n:i,...projected(cockpit,camera)})
   for(const sign of [-1,1]){
     point.set(304*sign,26,34).applyMatrix4(mesh.matrixWorld).project(camera)
     if(sign<0)left.copy(point)
     if(Math.abs(point.x)>1||Math.abs(point.y)>1||!Number.isFinite(point.y+point.x))rec.clipped++
     rec.min=Math.min(rec.min,.5*(1-point.y));rec.max=Math.max(rec.max,.5*(1-point.y))
   }
   const degrees=T.MathUtils.radToDeg(Math.atan2((left.y-point.y)/aspect,point.x-left.x))
   rec.angles[0]=Math.min(rec.angles[0],degrees)
   rec.angles[1]=Math.max(rec.angles[1],degrees)
   if(previous&&model.mode==='ride'&&previous.mode==='ride')rec.step=Math.max(rec.step,Math.abs(point.y-previous.y)/2)
   previous={mode:model.mode,y:point.y};rec.frames++
 }
 rows.push(rec)
 if(capture)console.table(rec.poses.map(item=>Object.fromEntries(Object.entries(item).map(([k,v])=>[k,+v.toFixed(3)]))))
}
run(1,'coast',24,false)
if(subset==='all')for(const r of [.38,.46,1,16/9,2.17,2.8])for(const [m,h,s] of [['coast',60,false],['keys',30,false],['weave',60,false],['weave',60,true]])run(r,m,h,s)
console.log('cases',rows.length,'frames',rows.reduce((n,r)=>n+r.frames,0),'grips outside',rows.reduce((n,r)=>n+r.clipped,0),'lowest grip',Math.max(...rows.map(r=>r.max)))
await writeFile('qa/perf/'+name+'.json',JSON.stringify(rows,null,2))
assert.ok(rows.every(r=>r.clipped===0))
cockpit.dispose()
