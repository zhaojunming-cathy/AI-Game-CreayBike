// Non-integral display clocks, real game renderer. This is a deterministic
// frame-placement test, not a monitor throughput or hardware FPS benchmark.
import {launch,prep} from './browser.mjs'
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {Race,HZ} from '../src/sim/race.js'
import {displayPose} from '../src/sim/display-pose.js'
import {followCamera} from '../src/sim/camera.js'
const url=process.env.SITE||'http://127.0.0.1:4174/'
await Promise.all(['qa/perf','qa/shots'].map(n=>mkdir(n,{recursive:true})))
const fixed=x=>Math.round(x*10000)/10000
function inspect(points){
 let last=0
 const speeds=[],variation=[]
 for(const [d,s] of points){
   speeds.push((s-last)/d)
   last=s
 }
 for(let j=1;j<speeds.length;j++)variation.push(Math.abs(speeds[j]-speeds[j-1]))
 variation.sort((a,b)=>a-b)
 return {samples:points.length,duplicates:speeds.filter(v=>v===0).length,
    median:fixed(variation[Math.ceil(variation.length*.5)-1]),p95:fixed(variation[Math.ceil(variation.length*.95)-1]),max:fixed(variation.at(-1))}
}
// At 119.88 Hz the display and the 120 Hz clock first diverge by a
// whole tick at 8.33 s. Keep the six-second result even when it is flat.
// Seventeen seconds include two such crossings and the first jump.
const duration=17,reference=new Race(),track=[0]
reference.start()
for(let i=0;i<=duration*HZ+5;i++){
 reference.advance(1/HZ)
 track.push(reference.s)
}
function error(points,hz){
 let high=0
 for(const [i,[,s]] of points.entries()){
   const t=(i+1)*HZ/hz,n=Math.floor(t)
   const expected=track[n]+(t-n)*(track[n+1]-track[n])
   high=Math.max(high,Math.abs(expected-s))
 }
 return high
}
const comparisons=[]
for(const hz of [24,30,50,59.94,60,75,90,100,119.88,120,144,165,240]){
 const r=new Race(),pose=displayPose(),camera=followCamera(),old=[],actual=[]
 r.start()
 camera.frame(r,0,1)
 const dt=1/hz
 for(let n=1;n<=Math.round(duration*hz);n++){
   const displayed=pose.sample(r,r.advance(dt))
   const frame=camera.frame(displayed,pose.dt,1)
   old.push([dt,r.s])
   actual.push([dt,frame.s])
 }
 const six=Math.round(6*hz),before=inspect(old.slice(0,six)),after=inspect(actual.slice(0,six))
 const full={before:inspect(old),after:inspect(actual),maxError:error(actual,hz),rawError:error(old,hz)}
 assert.equal(after.duplicates,0)
 assert.equal(full.after.duplicates,0)
 assert.ok(full.maxError<1e-7,'Position sampling at '+hz+' Hz, error '+full.maxError)
 if([24,30,60,120].includes(hz)){
   assert.deepEqual(after,before);assert.deepEqual(full.after,full.before)
 }else{
   assert.ok(full.after.p95<full.before.p95&&full.after.max<full.before.max)
 }
 comparisons.push({hz,before,after,full})
}
console.table(comparisons.map(({hz,before,after})=>[hz,before.duplicates,after.duplicates,before.p95,after.p95]))
const runs=[],b=await launch()
try{
 const p=await prep(b,1024,670)
 await p.goto(url+'?qa&manual&q=high')
 await p.waitForFunction(()=>window.ridge)
 await p.click('#sound')
 await p.click('#go')
 for(const hz of [59.94,90,119.88,144]){
   if(runs.length)await p.keyboard.press('r')
   await p.evaluate(()=>{window.lastS=0;window.lastPhys=0})
   const raw=[],snaps=[2.625,8.95,9.3333,10.292,10.708].map(t=>Math.round(t*hz))
   const total=Math.round(duration*hz)
   for(let start=1;start<=total;start+=20){
     const res=await p.evaluate(({start,hz,total,snaps})=>{
       const seq=[],images=[]
       for(let i=start;i<Math.min(start+20,total+1);i++){
         const dt=1/hz
         ridge.step(dt,{})
         const r=ridge.race,f=ridge.frame
         const z=-ridge.stage.camera.position.z
         seq.push([dt,z,r.s,f.dt,r.elapsed,r.time,f.time,f.air,f.lead.spin])
         if(snaps.includes(i)){
           const base64=document.getElementById('game').toDataURL('image/jpeg',.97).split(',')[1]
           images.push([i,base64])
         }
       }
       return {seq,images}
     },{start,hz,total,snaps})
     raw.push(...res.seq)
     for(const [key,jpg] of res.images)await writeFile('qa/shots/cadence-'+hz+'-'+key+'.jpg',Buffer.from(jpg,'base64'))
   }
   const state=await p.evaluate(()=>({read:ridge.read(),gl:ridge.stage.renderer.getContext().getError()}))
   assert.equal(state.gl,0)
   const cam=raw.slice(0,Math.round(6*hz))
   const render=inspect(cam),physics=inspect(cam.map(([dt,z,s])=>[dt,s]))
   const expected=comparisons.find(t=>t.hz===hz)
   assert.deepEqual(render,expected.after)
   assert.deepEqual(physics,expected.before)
   const full=inspect(raw),maxError=error(raw,hz)
   assert.deepEqual(full,expected.full.after)
   assert.ok(maxError<1e-7)
   assert.deepEqual(inspect(raw.map(([dt,z,s])=>[dt,s])),expected.full.before)
   assert.ok(raw.every(row=>row.every(Number.isFinite)))
   assert.ok(raw.every((r,i)=>r[1]>(i?raw[i-1][1]:0)))
   assert.ok(raw.every(r=>r[1]>=r[2]&&r[1]-r[2]<.26))
   assert.ok(!p.errors.length)
   const peak=Math.max(...raw.map(row=>row[7]))
   assert.ok(peak>2.3&&peak<2.5)
   const result={hz,render,physics,full,maxError,peak:fixed(peak),snaps,state}
   console.log(result)
   runs.push(result)
   await writeFile('qa/perf/cadence-'+hz+'.json',JSON.stringify(raw.map(row=>row.map(n=>+n.toFixed(7)))))
 }
 await p.close()
 await writeFile('qa/perf/cadence.json',JSON.stringify({duration,comparisons,runs},null,2)+'\n')
}finally{await b.close()}
