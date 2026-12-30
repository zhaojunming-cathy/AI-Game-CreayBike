// Diagnostic only. Isolated Chrome, offline game file, no qa hooks, automated W.
// Collect duration summaries on the marked renderer main thread. Trace arguments
// (including local paths), other targets, and raw events are never exported.
import {launch,prep} from './browser.mjs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {mkdir,writeFile,readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const [tag='opening-trace',reps='10']=process.argv.slice(2)
const source=pathToFileURL(resolve('deliverables/Cloudbreak.html')).href
const trials=process.argv.includes('--resume')?JSON.parse(await readFile('qa/perf/'+tag+'.json')):[]
assert.ok(trials.every((s,i)=>s.run===i+1))
const round=x=>+x.toFixed(3)
await mkdir('qa/perf',{recursive:true})
function startMarks(){
 addEventListener('keydown',function first(e){
    if(e.code!=='KeyW')return
    removeEventListener('keydown',first,true)
    performance.mark('cloudbreak.press')
    const begin=performance.now()
    const timings=[],entries=[]
    const obs=new PerformanceObserver(batch=>{
      for(const t of batch.getEntries()){
        entries.push({t:+(t.startTime-begin).toFixed(2),ms:t.duration,name:t.entryType,
           scripts:t.scripts?.map(s=>[+(s.startTime-begin).toFixed(2),s.duration,s.forcedStyleAndLayoutDuration])})
      }
    })
    for(const type of ['longtask','long-animation-frame'])if(PerformanceObserver.supportedEntryTypes.includes(type))obs.observe({type})
    requestAnimationFrame(function frame(ts){
       timings.push([+(ts-begin).toFixed(3),+(performance.now()-begin).toFixed(3)])
       if(ts-timings[0][0]-begin<4300)requestAnimationFrame(frame)
       else{
         obs.disconnect()
         performance.mark('cloudbreak.end')
         window.openingProbe={begin,timings,entries,metres:document.getElementById('meters').textContent}
       }
    })
 },true)
}
for(let run=trials.length+1;run<=+reps;run++){
 const browser=await launch({timeout:22000})
 try{
   const p=await prep(browser,1920,1080)
   await p.context().setOffline(true)
   const remote=await p.context().newCDPSession(p)
   const events=[]
   remote.on('Tracing.dataCollected',batch=>{for(const e of batch.value)if(e.dur>=300||e.name==='cloudbreak.press'||e.name==='cloudbreak.end')events.push({ts:e.ts,dur:e.dur,pid:e.pid,tid:e.tid,name:e.name,ph:e.ph})})
   const done=new Promise(res=>remote.once('Tracing.tracingComplete',res))
   const categories='blink.user_timing,toplevel,devtools.timeline,v8,v8.execute,disabled-by-default-v8.gc'
   await p.addInitScript(startMarks)
   await remote.send('Tracing.start',{categories,transferMode:'ReportEvents'})
   await p.goto(source,{waitUntil:'commit'})
   await p.waitForSelector('#go')
   assert.equal(await p.evaluate(()=>!!window.ridge),false)
   await p.keyboard.down('w')
   await p.waitForFunction(()=>window.openingProbe,null,{polling:155})
   await p.keyboard.up('w')
   await remote.send('Tracing.end')
   await done
   const {begin,timings,entries,metres}=await p.evaluate(()=>openingProbe)
   const from=events.find(e=>e.name==='cloudbreak.press')
   const end=events.find(e=>e.name==='cloudbreak.end')
   assert.ok(from&&end&&from.tid===end.tid&&end.ts>from.ts&&parseInt(metres)>60)
   const main=events.filter(e=>e.pid===from.pid&&e.tid===from.tid&&e.ph==='X'&&e.ts>=from.ts&&e.ts<=end.ts)
     .map(({ts,dur,name})=>({time:round((ts-from.ts)/1000),duration:round(dur/1000),name}))
     .sort((a,b)=>b.duration-a.duration)
   const longest=pattern=>main.find(row=>pattern.test(row.name))?.duration||0
   const gc=longest(/MajorGC|MinorGC|GC_|V8\.GC|GarbageCollect/i),compile=longest(/Compile|OptimizeCode|InstallCode/i)
   const script=longest(/FunctionCall/),anim=longest(/FireAnimationFrame/),task=longest(/RunTask/)
   const spans=timings.slice(1).map(([ts,t],i)=>({n:i+1,clock:ts,observed:t,spacing:round(ts-timings[i][0]),wall:round(t-timings[i][1])}))
   const slow=spans.filter(s=>s.spacing>25||s.wall>25).map(row=>({
      ...row,near:main.filter(e=>e.time+e.duration>=timings[row.n-1][1]-18&&e.time<=row.observed+2).slice(0,12)
   }))
   const peak=Math.max(...spans.map(e=>e.spacing))
   const shot={run,version:browser.version(),metres,begin,first:timings[0][1],peak,task,script,anim,gc,compile,entries,slow,main:main.slice(0,14),timings}
   trials.push(shot)
   console.log(run,'ms',JSON.stringify({peak,task,script,anim,gc,compile}),metres,'long records',entries.length)
   assert.ok(shot.task>0&&shot.anim>0&&!p.errors.length)
   if(run===1)await p.screenshot({path:'qa/shots/opening-trace.jpg',quality:94})
   await writeFile('qa/perf/'+tag+'.json',JSON.stringify(trials)+'\n')
 }finally{await browser.close()}
}
