// Timing diagnostic for a complete 1080p race. Kept separate from the
// standard benchmark. The 120 Hz physics, draw order and keyboard controls
// are unchanged. No WebGL readbacks or timer queries during the ride.
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {launch,prep} from './browser.mjs'
import {riderInput,landmarks} from '../tests/driver.mjs'
import {metres} from '../src/world/course.js'
const [name='pace',n='3']=process.argv.slice(2)
const url=process.env.SITE||'http://127.0.0.1:4174/'
const columns=['stamp','wall','s','m','step','start','scene','geo','land','ocean','sky','trees','grass','islands','rocks','gates','roost','film','end','calls','triangles']
const fixed=n=>+n.toFixed(2)
const timing=(rows,i)=>{
  const items=rows.map(r=>r[i]).sort((a,b)=>a-b)
  const t=q=>items[Math.ceil(q*items.length)-1]
  return {peak:fixed(t(1)),p99:fixed(t(.99)),p95:fixed(t(.95)),median:fixed(t(.5))}
}
await mkdir('qa/perf',{recursive:true})
for(let run=1; run<=+n;run++){
 const b=await launch()
 const p=await prep(b,1920,1080)
 try{
   await p.goto(url+'?qa&q=high',{waitUntil:'domcontentloaded'})
   await p.waitForFunction(()=>!!window.ridge)
   await p.evaluate(stride=>{
     const {stage,race}=ridge
     const data=new Float64Array(14000*stride)
     const clock=()=>performance.now()
     const tasks=[],longFrames=[]
     if(stage.updates.length!==9)throw new Error('Update sequence changed')
     let start=0,pos=0,stamp=0,wall=0,active=false
     const obs=new PerformanceObserver(list=>{
       for(const e of list.getEntries()){
         if(e.entryType==='longtask')tasks.push([e.startTime,e.duration])
         else longFrames.push({t:e.startTime,ms:e.duration,render:e.renderStart,block:e.blockingDuration,
             callbacks:e.scripts.map(t=>[t.startTime,t.duration,t.forcedStyleAndLayoutDuration])})
       }
     })
     for(const type of ['longtask','long-animation-frame']){
        if(PerformanceObserver.supportedEntryTypes.includes(type))obs.observe({type})
     }
     // A callback registered before the game loop observes the same rAF
     // timestamp. Wall times, operation boundaries and task entries use the
     // page's performance.now() time origin as well.
     window.addEventListener('keydown',e=>{
       if(e.code!=='KeyW'||start)return
       start=clock()
       requestAnimationFrame(function watch(t){
          stamp=t;wall=clock()
          if(race.active)requestAnimationFrame(watch)
       })
     },true)
     const stampOperation=(target,method,column)=>{
       const original=target[method]
       target[method]=function(arg){
         if(!active)return original.call(this,arg)
         const t=clock(),result=original.call(this,arg)
         data[pos+column]=clock()-t
         return result
       }
     }
     for(const [i,system] of stage.updates.entries())stampOperation(system,'update',8+i)
     const film=stage.film.draw
     stage.film.draw=function(a,b,c,d,e){
       if(!active)return film.call(this,a,b,c,d,e)
       const t=clock()
       data[pos+7]=t-data[pos+5]
       film.call(this,a,b,c,d,e)
       data[pos+17]=clock()-t
     }
     const original=stage.draw
     stage.draw=function(frame){
        if(!stamp||!start||!frame.dt)return original.call(this,frame)
        if(pos+stride>=data.length)throw new Error('Frame record buffer full')
        data[pos]=stamp
        data[pos+1]=wall
        data[pos+2]=frame.s
        data[pos+4]=pos?stamp-data[pos-stride]:0
        active=true
        data[pos+5]=clock()
        original.call(this,frame)
        data[pos+18]=clock()
        active=false
        data[pos+6]=data[pos+18]-data[pos+5]
        data[pos+19]=stage.renderer.info.render.calls
        data[pos+20]=stage.renderer.info.render.triangles
        pos+=stride
     }
     window.getPace=()=>{
       obs.disconnect()
       if(race.active)throw new Error('Incomplete capture')
       const rows=[]
       for(let i=0;i<pos;i+=stride)rows.push(Array.from(data.subarray(i,i+stride),v=>+v.toFixed(3)))
       return {start,tasks,longFrames,rows,final:ridge.read(),gl:stage.renderer.getContext().getError()}
     }
   },columns.length)
   await p.keyboard.down('w')
   let last=0
   const start=performance.now()
   while(performance.now()-start<120000){
     const state=await p.evaluate(()=>({...ridge.read(),du:ridge.race.du}))
     if(state.mode==='finish')break
     const {steer}=riderInput(state,landmarks,true)
     if(last!==steer){
       if(last)await p.keyboard.up(last<0?'a':'d')
       if(steer)await p.keyboard.down(steer<0?'a':'d')
       last=steer
     }
     await p.waitForTimeout(62)
   }
   if(last)await p.keyboard.up(last<0?'a':'d')
   await p.keyboard.up('w')
   await p.waitForTimeout(100)
   const {rows,...results}=await p.evaluate(()=>getPace())
   results.version=b.version()
   results.errors=p.errors
   rows.forEach(r=>r[3]=fixed(metres(r[2])))
   const moving=rows.slice(1)
   const slow=moving.reduce((a,r,i)=>{
     if(r[4]>25){
       const before=rows[i]
       a.push({idx:i+1,m:r[3],dt:r[4],priorStartDelay:fixed(before[1]-before[0]),priorDraw:before[6],
           priorUntilFilm:before[7],priorFilm:before[17],priorEndToStart:fixed(r[1]-before[18]),lag:fixed(r[1]-r[0])})
     }
     return a
   },[])
   const fps=fixed(moving.length*1000/(rows.at(-1)[0]-rows[0][0]))
   const metrics={}
   for(const k of ['step','scene','geo','grass','rocks','trees','film'])metrics[k]=timing(moving,columns.indexOf(k))
   results.fps=fps;results.metrics=metrics;results.slow=slow
   const groups=[[0,25],[50,75],[110,140],[600,650],[950,975]]
   results.intervals=groups.map(([a,b])=>{
     const sub=moving.filter(r=>r[3]>=a&&r[3]<b)
     return {a,b,n:sub.length,over25:sub.filter(r=>r[4]>25).length,step:timing(sub,4),scene:timing(sub,6),update:timing(sub,7),film:timing(sub,17)}
   })
   await writeFile('qa/perf/'+name+'-'+run+'.json',JSON.stringify({...results,columns,rows})+'\n')
   console.log('Run',run,'frames',rows.length,'FPS',fps,'slow',slow.length,'long tasks',results.tasks.length,'>50ms animation frames',results.longFrames.length,results.final.penalty)
   console.log('P95 / P99 / max',metrics.scene.p95,metrics.scene.p99,metrics.scene.peak)
   console.log(results.intervals.map(r=>[r.a,r.b,r.step.peak,r.scene.peak]))
   assert.ok(results.final.mode==='finish'&&results.final.cleared===10&&results.final.penalty===0)
   assert.ok(!results.gl&&!results.errors.length)
   assert.ok(moving.every(r=>r[4]>=0&&r[6]>=r[17]-.05&&r[6]>=r[7]-.05&&r[19]>0&&r[20]>0))
 }finally{await b.close()}
}
