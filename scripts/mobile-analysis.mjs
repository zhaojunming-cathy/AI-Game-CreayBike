// Summarise the Safari simulator and Android emulator runs. The sources are
// per-window frame metrics from mobile-lab, not per-frame timings.
import {readFile,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {LENGTH} from '../src/world/course.js'
import {clockText} from '../src/sim/race.js'
const fixed=(x,d=2)=>Number(x.toFixed(d))
async function analyse(label){
 const source=JSON.parse(await readFile('qa/perf/mobile-'+label+'.json','utf8'))
 const data=source.slice().sort((a,b)=>a.t-b.t)
 const events=data.filter(v=>v.kind==='press'),states=data.filter(v=>v.kind==='state')
 const bounds=[]
 const modes=new Set()
 const issues=[]
 const laps=[]
 let current=[]
 for(const item of states){
   if(item.mode==='ride'){
     const [w,h]=item.view
     const kind=w>h?'wide':'portrait'
     if(!modes.has(w+'x'+h)){
       modes.add(w+'x'+h)
       bounds.push({kind,view:item.view,buttons:item.controls})
     }
     for(const k of ['stick','pedal','brake','jump','pause']){
       const box=item.controls[k]
       if(!box||box[0]<-1||box[1]<-1||box[0]+box[2]>w+1||box[1]+box[3]>h+1)issues.push({t:item.t,button:k,view:item.view,box})
     }
   }
   if(current.length||item.mode==='ride')current.push(item)
   if(['ready','finish'].includes(item.mode)&&current.length){
     laps.push(current)
     current=[]
   }
 }
 if(current.length)laps.push(current)
 function stats(batch){
   let intervals=0,seconds=0,max=0
   for(const {timings} of batch)if(timings){
      intervals+=timings.frames;seconds+=timings.frames/timings.fps
      max=Math.max(max,timings.max)
   }
   return {intervals,seconds:fixed(seconds,3),fps:seconds?fixed(intervals/seconds):null,max}
 }
 const rides=laps.map(run=>{
   const last=run.at(-1)
   const wall=(last.t-run[0].t)/1000
   const pauseSpans=[]
   let anchor=null
   for(const s of run){
     if(s.mode==='paused')anchor??=s
     else if(anchor){
       pauseSpans.push({start:anchor.t,end:s.t,elapsed:fixed(anchor.elapsed,3),distance:anchor.distance,resumed:s.distance,resumedElapsed:fixed(s.elapsed,3),ms:s.t-anchor.t})
       anchor=null
     }
   }
   const paused=pauseSpans.reduce((total,span)=>total+span.ms,0)/1000
   return {mode:last.mode,result:clockText(last.elapsed+last.penalty),elapsed:fixed(last.elapsed,3),wall:fixed(wall,3),withoutPauses:fixed(wall-paused,3),
     audio:{samples:run.length,states:[...new Set(run.map(s=>s.audio?.state||null))],outputs:Math.max(...run.map(s=>s.audio?.outputs||0)),hz:last.audio?.hz,playing:run.filter(s=>s.audio?.state==='running').length},
     ...stats(run),quality:run[0].quality,dimensions:[...new Set(run.map(t=>t.size.join('×')))],
     pauses:pauseSpans.length,pauseSpans,
     cleared:last.cleared,penalty:last.penalty,hits:last.hits,crashes:last.crashes,jumps:last.jumps,distance:last.distance,
     glErrors:run.filter(t=>t.gl).length,glCodes:[...new Set(run.filter(t=>t.gl).map(t=>t.gl))],periods:run.filter(t=>t.timings?.max>=200).map(t=>[fixed(t.elapsed),t.timings.max])}
 })
 return {label,browser:data.filter(t=>t.kind==='browser'),loaded:data.filter(t=>t.kind==='loaded'),errors:data.filter(t=>t.kind==='error'),events:events.map(v=>v.role),bounds,issues,rides}
}
const ids=process.argv.slice(2)
const results=await Promise.all((ids.length?ids:['ios','android']).map(analyse))
for(const record of results){
 console.log(record.label,'issues',record.issues.length,'error messages',record.errors.length)
 console.table(record.rides.map(({mode,wall,elapsed,intervals,fps,max,distance,jumps,glErrors})=>({mode,wall,elapsed,intervals,fps,max,distance,jumps,glErrors})))
}
await writeFile('qa/perf/mobile.json',JSON.stringify(results,null,2)+'\n')
const apple=results.find(r=>r.label==='ios')
if(apple){
 assert.equal(apple.errors.length,0)
 assert.ok(apple.rides.filter(t=>t.mode==='finish'&&t.distance===Math.round(LENGTH)&&!t.glErrors).length>=2)
 assert.ok(apple.bounds.some(v=>v.kind==='portrait')&&apple.bounds.some(v=>v.kind==='wide'))
 assert.ok(apple.events.includes('go')&&apple.events.includes('jump')&&apple.events.includes('restart'))
 assert.equal(apple.issues.length,0)
}
const android=results.find(r=>r.label==='android')
if(android){
 assert.deepEqual(android.errors,[])
 assert.deepEqual(android.issues,[])
 assert.ok(android.bounds.some(v=>v.kind==='portrait')&&android.bounds.some(v=>v.kind==='wide'))
 for(const key of ['go','jump','pause','continue','stick','pedal','brake','restart'])assert.ok(android.events.includes(key))
 assert.ok(android.rides.length>=2&&android.rides.every(t=>t.mode==='finish'&&t.distance===Math.round(LENGTH)&&!t.glErrors))
 const [test,coast]=android.rides
 assert.equal(test.pauses,1)
 assert.equal(test.pauseSpans[0].distance,test.pauseSpans[0].resumed)
 assert.equal(coast.pauses,0)
 const standard=JSON.parse(await readFile('qa/perf/coast.json','utf8'))[0].final
 for(const k of ['penalty','hits','cleared','crashes'])assert.equal(coast[k],standard[k])
 assert.ok(Math.abs(coast.elapsed-standard.elapsed)<.001)
}
