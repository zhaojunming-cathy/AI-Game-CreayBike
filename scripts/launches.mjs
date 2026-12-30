// Follow the first two short stalls in the 1080p race runs. Separate
// browser contexts avoid persisted records. OS and browser disk caches
// and the underlying GPU may already be warm. No screenshots during timing.
import {launch,prep} from './browser.mjs'
import {writeFile,mkdir} from 'node:fs/promises'
import {metres} from '../src/world/course.js'
import assert from 'node:assert/strict'
const cold=process.argv.includes('--cold')
const file=cold?'qa/perf/launches-cold.json':'qa/perf/launches.json'
const host=process.env.SITE||'http://127.0.0.1:4174/'
await mkdir('qa/perf',{recursive:true})
await mkdir('qa/shots',{recursive:true})
let browser=await launch()
const result={version:browser.version(),cold,runs:[]}
const sequence=cold?Array(8).fill('race'):['race','square','race','race','square','race','race','square','race']
try{
 for (const [index,mode] of sequence.entries()){
   if(cold&&index){await browser.close();browser=await launch()}
   const isRace=mode==='race'
   const p=await prep(browser,1920,1080)
   const start=isRace?'KeyW':'Enter'
   await p.addInitScript(({start,duration})=>{
      // Capturing keyboard listener runs before the game handler, so each
      // sample taken in a RAF callback is an observation of the prior draw.
      window.addEventListener('keydown',function begin(e){
        if(e.code!==start)return
        const activated=performance.now()
        window.removeEventListener('keydown',begin,true)
        const times=[],slow=[]
        const obs=new PerformanceObserver((list)=>{
          for(const rec of list.getEntries())slow.push([+(rec.startTime-activated).toFixed(2),+rec.duration.toFixed(2)])
        })
        obs.observe({type:'longtask'})
        let before,first
        function watch(t){
           const r=window.ridge.read()
           if(!before){
             before=t;first=t
           }else if(+(t-before).toFixed(2)>0){
              times.push([+(t-first).toFixed(2),+(t-before).toFixed(2),+r.s.toFixed(4),r.calls,r.triangles])
              before=t
           }
           if(t-first<duration)return requestAnimationFrame(watch)
           obs.disconnect()
           const gl=window.ridge.stage.renderer.getContext()
           window.capture={activated:+activated.toFixed(2),times,slow,final:r,glCode:gl.getError(),quality:window.ridge.quality}
        }
        requestAnimationFrame(watch)
      },true)
   },{start,duration:isRace?5800:15100})
   await p.goto(host+(isRace?'?qa&q=high':'?qa&square'),{waitUntil:'domcontentloaded'})
   await p.waitForFunction(()=>!!window.ridge)
   const ready=await p.evaluate(()=>performance.now())
   if(isRace)await p.keyboard.down('w')
   else {await p.keyboard.press('Enter');await p.keyboard.press('h')}
   await p.waitForFunction(()=>!!window.capture,null,{timeout:32000,polling:80})
   const rec=await p.evaluate(()=>window.capture)
   if(isRace)await p.keyboard.up('w')
   const {times,final}=rec
   assert.deepEqual(final.size,isRace?[1920,1080]:[1080,1080])
   assert.equal(final.penalty,0)
   assert.equal(rec.glCode,0)
   assert.equal(rec.quality,'high')
   assert.deepEqual(p.errors,[])
   const durations=times.map(t=>t[1]).sort((a,b)=>a-b)
   const selected=times.filter(t=>t[1]>25).map(t=>({ms:t[0],dt:t[1],m:+metres(t[2]).toFixed(2)}))
   const frameCount=times.length
   const fps=+(frameCount*1000/times.at(-1)[0]).toFixed(2)
   const p95=durations[Math.ceil(frameCount*.95)-1]
   const peak=durations.at(-1)
   const span=(min,max)=>Math.max(...times.filter(t=>{const m=metres(t[2]);return m>=min&&m<max}).map(t=>t[1]))
   const opening=span(0,25),flowers=span(50,75)
   assert.ok(opening>0&&flowers>0)
   const openingStats=[.5,2].map(s=>{
     const part=times.filter(row=>row[0]<=s*1000)
     return {s,count:part.length,peak:Math.max(...part.map(row=>row[1])),over25:part.filter(row=>row[1]>25).length}
   })
   const obs={index,mode,openingStats,ready:+ready.toFixed(2),fps,p95,peak,opening,flowers,selected,frameCount,...rec}
   console.log(index,mode,obs.ready,frameCount,fps,p95,peak,opening,flowers)
   result.runs.push(obs)
   if(index===0||index===1&&!cold)await p.screenshot({path:'qa/shots/launch-'+(cold?'cold':mode)+'.jpg',quality:95})
   await p.close()
   await writeFile(file,JSON.stringify(result)+'\n')
 }
}finally{await browser.close()}
