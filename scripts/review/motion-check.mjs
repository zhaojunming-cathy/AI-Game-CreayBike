// Verify playback and the actual frame timestamps submitted by both decoders.
// No request for remote content and no duplicate of the user's source video.
import {launch,prep} from '../browser.mjs'
import {pathToFileURL} from 'node:url'
import {resolve,join} from 'node:path'
import {tmpdir} from 'node:os'
import {mkdtemp,copyFile,mkdir,rm,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const b=await launch()
const records={browser:b.version(),views:[]}
const href=pathToFileURL(resolve('deliverables/Review.html')).href
const tmp=await mkdtemp(join(tmpdir(),'cloudbreak-review-'))
await Promise.all(['qa/perf','qa/shots'].map(d=>mkdir(d,{recursive:true})))
try{
 for(const [id,width,height,touch] of [['desktop',1440,940,false],['phone',390,844,true],['tiny',320,568,true]]){
   const p=await prep(b,width,height,{hasTouch:touch,isMobile:touch})
   const remote=[]
   p.on('request',r=>{if(r.url().startsWith('http'))remote.push(r.url())})
   p.setDefaultTimeout(8500)
   await p.context().setOffline(true)
   await p.goto(href)
   await p.evaluate(()=>{
     window.framesSent={movieRef:[],movieGame:[]}
     window.corrections={movieRef:[],movieGame:[]}
     for(const m of document.querySelectorAll('#viewer video')){
       m.addEventListener('seeking',()=>corrections[m.id].push([Math.round(performance.now()),m.currentTime]))
       function next(t,{mediaTime,presentedFrames}){
          framesSent[m.id].push([Math.round(t),Math.round(mediaTime*24),mediaTime,presentedFrames])
          m.requestVideoFrameCallback(next)
       }
       m.requestVideoFrameCallback(next)
     }
   })
   const snap=label=>p.screenshot({path:'qa/shots/review-'+id+'-'+label+'.jpg',quality:94})
   const click=sel=>touch?p.tap(sel):p.click(sel)
   const parsed=await p.evaluate(()=>Array.from(document.querySelectorAll('#viewer video'),m=>[m.src,m.muted]))
   assert.deepEqual(parsed,[['',true],['',true]])
   await click('#motion')
   await p.waitForFunction(()=>framesSent.movieRef.length>10&&framesSent.movieGame.length>10)
   const play=await p.evaluate(()=>Array.from(document.querySelectorAll('#viewer video'),m=>[m.paused,m.muted,m.videoWidth,m.videoHeight]))
   assert.deepEqual(play,[[false,true,480,480],[false,true,1080,1080]])
   if(!touch){
     await p.waitForFunction(()=>document.getElementById('step').value==='360'&&document.getElementById('transport').textContent==='播放',null,{timeout:28000})
     const playback=await p.evaluate(()=>framesSent)
     const frames=Object.values(playback).map(row=>new Set(row.map(v=>v[1])).size)
     // Nearest callback timestamp on the game video for each reference frame.
     const diffs=[]
     for(const [time,n] of playback.movieRef){
       const closest=playback.movieGame.reduce((a,b)=>Math.abs(b[0]-time)<Math.abs(a[0]-time)?b:a)
       diffs.push(Math.abs(closest[1]-n))
     }
     diffs.sort((a,b)=>a-b)
     const p95=diffs[Math.ceil(diffs.length*.95)-1]
     records.playback={frames,p95,max:diffs.at(-1),samples:playback}
     records.playback.presented=Object.values(playback).map(v=>v.at(-1)[3])
     records.playback.seeks=await p.evaluate(()=>corrections)
     console.log('Seeks, including starting and stopping',Object.values(records.playback.seeks).map(v=>v.length))
     records.playback.metrics=await p.evaluate(()=>Array.from(document.querySelectorAll('#viewer video'),m=>{
        const {totalVideoFrames,droppedVideoFrames,corruptedVideoFrames}=m.getVideoPlaybackQuality()
        return {totalVideoFrames,droppedVideoFrames,corruptedVideoFrames}
     }))
     console.log('Frames seen and relative offset in frames',frames,p95,diffs.at(-1),records.playback.metrics)
     await writeFile('qa/perf/review-motion-probe.json',JSON.stringify(records.playback))
     assert.ok(records.playback.presented.every(n=>n>310)&&p95<=2)
     assert.ok(records.playback.seeks.movieRef.length<=18,'Repeated decoder seeks')
     assert.ok(records.playback.metrics.every(m=>m.totalVideoFrames-m.droppedVideoFrames>310&&m.corruptedVideoFrames===0))
     await click('#transport')
     await p.waitForFunction(()=>+document.getElementById('step').value>2&&+document.getElementById('step').value<25)
   }
   await click('#rate')
   await p.waitForFunction(()=>Array.from(document.querySelectorAll('#viewer video')).every(m=>m.playbackRate===.5))
   await click('#transport')
   await click('#target')
   const checked=[]
   async function verify(n){
     await p.waitForFunction(n=>{
       const movies=Array.from(document.querySelectorAll('#viewer video'))
       return movies.every(m=>m.paused&&!m.seeking&&m.readyState>=2&&framesSent[m.id].at(-1)?.[1]===n)
     },n).catch(async err=>{
       console.error('Seek failed',id,n,await p.evaluate(()=>Array.from(document.querySelectorAll('#viewer video'),m=>[m.currentTime,m.paused,m.seeking,m.readyState,framesSent[m.id].slice(-3)])))
       throw err
     })
     const result=await p.evaluate(()=>({time:document.getElementById('stamp').innerText,
       frame:+document.getElementById('step').value,buttons:document.querySelectorAll('.dot:not([hidden])').length,
       timestamps:Object.values(framesSent).map(arr=>arr.at(-1)[2]),
       overflow:document.documentElement.scrollWidth-innerWidth
     }))
     assert.equal(result.time,(n/24).toFixed(3)+' s')
     assert.equal(result.frame,n)
     assert.ok(result.buttons===2&&result.overflow<=1)
     assert.ok(result.timestamps.every(t=>Math.abs(t-n/24)<.001))
     checked.push(result)
   }
   await p.locator('#moments button').nth(7).click()
   await verify(224)
   await p.evaluate(()=>scrollTo(0,0))
   await snap('motion')
   await p.keyboard.press('ArrowLeft');await verify(223)
   await click('#next');await verify(224)
   await click(touch?'#pair':'#wipe')
   await p.evaluate(()=>scrollTo(0,0))
   await snap('motion-other')
   const step=p.locator('#step')
   await step.focus()
   await p.keyboard.press('End');await verify(360)
   await p.keyboard.press('Home');await verify(0)
   await step.evaluate(el=>{el.value=173;el.dispatchEvent(new Event('input'))})
   await verify(173)
   await click('#motion')
   assert.ok(!await p.isVisible('#movieTools')&&await p.isVisible('#ref'))
   assert.equal(await p.locator('#counter').innerText(),'06 / 16')
   assert.ok(!p.errors.length&&!remote.length)
   records.views.push({id,play,checked,remote,errors:p.errors})
   console.log(id,'paired timestamps',checked.map(x=>x.frame))
   await p.close()
 }
 const fp=join(tmp,'Review.html')
 await copyFile('deliverables/Review.html',fp)
 const p=await b.newPage()
 await p.context().setOffline(true)
 await p.goto(pathToFileURL(fp).href)
 await p.click('#motion')
 await p.waitForFunction(()=>document.getElementById('mediaHelp').textContent.includes('已回到静帧'))
 assert.ok(await p.isVisible('#ref')&&!await p.isVisible('#movieTools'))
 await p.locator('#moments button').nth(5).click()
 assert.ok((await p.locator('#counter').innerText()).startsWith('06'))
 records.missingVideo='stills'
 console.log('No sidecars, fallback passed')
 await p.close()
 await writeFile('qa/perf/review-motion.json',JSON.stringify(records,null,2)+'\n')
}finally{
 await b.close()
 await rm(tmp,{recursive:true,force:true})
}
