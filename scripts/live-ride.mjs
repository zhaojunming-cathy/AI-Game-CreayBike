// Capture only this test tab in an isolated offline browser. Record the
// unmodified wall clock, full CSS HUD and final Web Audio output. No camera,
// screen sharing, OS audio capture, microphone or access to a user profile.
import {resolve,join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {launch,prep} from './browser.mjs'
import {turns} from '../tests/turns.mjs'
import {mkdir,mkdtemp,writeFile,readFile,copyFile,rm} from 'node:fs/promises'
import {spawn,execFileSync} from 'node:child_process'
import {once} from 'node:events'
import {createHash} from 'node:crypto'
import sharp from 'sharp'
import assert from 'node:assert/strict'

const args=process.argv.slice(2).map(Number)
const [width=1440,height=900,probe=0,quality=93]=args
const name=probe?'pilot-live':'live',rate=60
const dest=probe?'work/pilot-live.mp4':'deliverables/Cloudbreak-live.mp4'
for(const path of ['qa/perf','qa/shots','work'])await mkdir(path,{recursive:true})
const temp=await mkdtemp('work/live-')
const frames=[],writes=new Set()
const result={width,height,rate,quality,probe,steps:[],requests:[],stills:[]}
const pageFile=resolve('deliverables/Cloudbreak.html')
result.sha256=createHash('sha256').update(await readFile(pageFile)).digest('hex')
const getFrame=i=>join(temp,i+'.jpg')
const round=x=>+x.toFixed(3)

// Pass the original connection through intact. Only the final stereo mix is
// branched to the media recorder. No clock, event or input is synthesized here.
function monitor(){
 const original=AudioNode.prototype.connect,now=()=>performance.timeOrigin+performance.now()
 const metrics={keys:[],frames:[],audio:null}
 let save,recorder,sampleClock=()=>{}
 AudioNode.prototype.connect=function(destination,...rest){
   const res=original.call(this,destination,...rest)
   if(destination===this.context.destination&&!recorder){
     AudioNode.prototype.connect=original
     const tap=this.context.createMediaStreamDestination()
     original.call(this,tap)
     const mimeType=MediaRecorder.isTypeSupported('audio/webm;codecs=pcm')?'audio/webm;codecs=pcm':'audio/webm;codecs=opus'
     recorder=new MediaRecorder(tap.stream,{mimeType,audioBitsPerSecond:192000})
     const parts=[]
     recorder.ondataavailable=e=>{if(e.data.size)parts.push(e.data)}
     const finish=new Promise((resolve,reject)=>{
       recorder.onerror=e=>reject(e.error)
       recorder.onstop=()=>{
          const r=new FileReader()
          r.onload=()=>resolve(r.result.split(',')[1])
          r.onerror=reject
          r.readAsDataURL(new Blob(parts,{type:recorder.mimeType}))
       }
     })
     const ctx=this.context,observations=[]
     metrics.audio={mimeType,begin:now(),sampleRate:ctx.sampleRate,observations}
     let last=-Infinity
     sampleClock=(event)=>{
       const wall=now()
       if(event==='frame'&&wall-last<70)return
       last=wall
       const out=ctx.getOutputTimestamp?.()
       observations.push([wall,ctx.currentTime*1000,ctx.state,event,
            out?.contextTime*1000||0,out?.performanceTime?out.performanceTime+performance.timeOrigin:0])
     }
     ctx.addEventListener('statechange',()=>sampleClock('transition'))
     recorder.start()
     sampleClock('connected')
     save=()=>{sampleClock('stop');metrics.audio.end=now();recorder.stop();return finish}
   }
   return res
 }
 let until=false
 function tick(t){
    if(until)return
    sampleClock('frame')
    const mode=document.body.dataset.screen
    if(mode==='finish'&&!metrics.finished)metrics.finished=now()
    if(mode==='ride'||mode==='fall')metrics.frames.push(+(t+performance.timeOrigin).toFixed(3))
    requestAnimationFrame(tick)
 }
 addEventListener('keydown',e=>{
   metrics.keys.push([now(),e.code,1])
   if(e.code==='KeyW')requestAnimationFrame(tick)
 },true)
 addEventListener('keyup',e=>metrics.keys.push([now(),e.code,0]),true)
 window.endTabCapture=async()=>{
   until=true
   if(!save)throw new Error('The browser did not open the game audio output')
   const bytes=await save()
   return {metrics,bytes}
 }
}

async function capture(){
 const browser=await launch()
 result.browser=browser.version()
 let error
 try{
   const page=await prep(browser,width,height)
   page.on('request',r=>{if(/^https?:/.test(r.url()))result.requests.push(r.url())})
   await page.context().setOffline(true)
   await page.addInitScript(monitor)
   await page.goto(pathToFileURL(pageFile).href)
   await page.waitForSelector('#go')
   assert.ok(!await page.evaluate(()=>window.ridge))
   await page.waitForFunction(()=>getComputedStyle(document.querySelector('#wash')).opacity==='1')
   const cdp=await page.context().newCDPSession(page)
   const all=[]
   let firstAck
   const first=new Promise(resolve=>firstAck=resolve)
   cdp.on('Page.screencastFrame',({metadata,data,sessionId})=>{
      cdp.send('Page.screencastFrameAck',{sessionId}).catch(()=>{})
      const id=all.length,at=metadata.timestamp*1000
      const path=getFrame(id)
      all.push({id,at})
      const job=writeFile(path,Buffer.from(data,'base64')).catch(e=>{error=e}).finally(()=>writes.delete(job))
      writes.add(job)
      if(!id)firstAck()
   })
   await cdp.send('Page.startScreencast',{format:'jpeg',quality,maxWidth:width,maxHeight:height,everyNthFrame:1})
   await Promise.race([first,page.waitForTimeout(3500)])
   assert.ok(all.length)
   await page.waitForTimeout(900)
   await page.keyboard.down('w')
   if(probe)await page.waitForTimeout(probe*1000)
   else {
     for(const [at,signed] of turns){
        const handle=await page.waitForFunction(value=>{
          const d=document.getElementById('meters').innerText
          if(parseInt(d,10)>=value)return [parseInt(d,10),document.getElementById('timer').innerText]
        },at,{timeout:35000})
        const key=signed<0?'a':'d'
        await page.keyboard.down(key)
        await page.waitForTimeout(Math.round(Math.abs(signed)*1000))
        await page.keyboard.up(key)
        const [m,time]=await handle.jsonValue()
        result.steps.push({key,at,m,time})
        await handle.dispose()
        console.log(time,m,key,all.length,'captures')
     }
     await page.waitForFunction(()=>document.body.dataset.screen==='finish',null,{timeout:20000})
     await page.keyboard.up('w')
     result.finish=await page.locator('#finishPanel').innerText()
     result.time=await page.locator('#result').textContent()
     assert.match(result.finish,/金牌/)
     assert.match(result.finish,/10 \/ 10/)
     assert.match(result.finish,/罚时 \+0/)
   }
   if(probe)await page.keyboard.up('w')
   if(!probe)await page.waitForTimeout(1530)
   const {metrics,bytes}=await page.evaluate(()=>window.endTabCapture())
   await cdp.send('Page.stopScreencast')
   await Promise.all(writes)
   if(error)throw error
   const sound=Buffer.from(bytes,'base64')
   assert.ok(sound.length>1000)
   await writeFile(join(temp,'audio.webm'),sound)
   assert.deepEqual(page.errors,[]);assert.deepEqual(result.requests,[])
   all.sort((a,b)=>a.at-b.at)
   const started=metrics.keys[0][0],ended=metrics.keys.at(-1)[0]
   const begin=started-800,stop=ended+(probe?0:1600)
   assert.ok(all[0].at<started&&all.at(-1).at>ended-600)
   const intervals=arr=>arr.slice(1).map((v,i)=>round(v-arr[i]))
   const data=arr=>{
     const xs=intervals(arr),dur=arr.at(-1)-arr[0]
     const sorted=[...xs].sort((a,b)=>a-b)
     return {frames:arr.length,fps:round(xs.length*1000/dur),p95:sorted[Math.ceil(.95*xs.length)-1],longest:sorted.at(-1),over25:xs.filter(t=>t>25).length}
   }
   const moving=all.map(t=>t.at).filter(t=>t>=started&&t<ended)
   const captured=data(moving)
   const source=data(metrics.frames)
   const track=metrics.audio
   const base=track.observations[0][1]
   const clocks=track.observations.map(([wall,ctx,state,event,device,ts])=>
      [round(wall-begin),round(ctx-base),state,event,round(device-base),ts?round(ts-begin):null])
   const running=clocks.filter(c=>c[2]==='running'&&c[1]>0)
   assert.ok(running.length>3,'Web Audio clock did not advance')
   const connectedAt=round(track.begin-begin)
   const phase=running.map(c=>round(c[0]-c[1]-connectedAt))
   const firstTick=running[0],lastTick=running.at(-1)
   const activeEnd=clocks.find(c=>c[0]>firstTick[0]&&c[2]==='suspended')
   const finish=metrics.finished?round(metrics.finished-begin):null
   // Check the audio through the end of the real fade. The recorder may be
   // held open briefly after a suspended mixer has ceased producing audio.
   // Do not stretch the audio or shift local portions to compensate for drift.
   result.audioClock={fields:['wallMs','contextMs','state','event','outputContextMs','outputWallMs'],clocks,
     finish,connectedAt,first:firstTick[0],last:lastTick[0],suspended:activeEnd?.[0]||null,
     mixedMs:clocks.at(-1)[1],runningSpan:round(lastTick[0]-firstTick[0]),
     delayRange:[Math.min(...phase),Math.max(...phase)],startupLag:phase[0],endLag:phase.at(-1)}
   console.log('Mixer clock',JSON.stringify({...result.audioClock,clocks:undefined}))
   Object.assign(result,{source,captured,captures:all.length,realSeconds:round((ended-started)/1000),sourceStart:round(started-begin),
      audio:{format:track.mimeType,sampleRate:track.sampleRate,offset:Math.round(track.begin-begin),end:round(track.end-begin),bytes:sound.length},
      keyEvents:metrics.keys.map(([t,...ev])=>[round(t-begin),...ev]),
      browserTimestamps:metrics.frames.map(t=>round(t-begin)),captureTimestamps:all.map(t=>round(t.at-begin))})
   // Use the last image submitted at each output time. Hold missing frames.
   // Never interpolate, alter simulation time, remove stalls or speed the ride up.
   let j=0
   for(let n=0;n<Math.round((stop-begin)*rate/1000);n++){
     while(j+1<all.length&&all[j+1].at<=begin+n*1000/rate)j++
     frames.push(all[j].id)
   }
   result.frames=frames.length
   result.distinctCaptures=new Set(frames).size
   result.timeline=frames
   result.errors=page.errors
   const shot=await sharp(getFrame(frames[0])).metadata()
   assert.equal(shot.width,width);assert.equal(shot.height,height)
   console.log('Wall seconds',result.realSeconds,'rAF',source,'video input',captured,'output',frames.length,'unique',result.distinctCaptures)
 }finally{await browser.close()}
}

async function encode(){
 const path=join(temp,'ride.mp4')
 const audioStream=JSON.parse(execFileSync('ffprobe',['-v','error','-select_streams','a:0','-show_entries','stream=sample_rate,channels:packet=pts_time,duration_time','-of','json',join(temp,'audio.webm')],{encoding:'utf8'}))
 const a=audioStream.packets.at(-1)
 const decodedLength=Number(a.pts_time)+Number(a.duration_time||0)
 Object.assign(result.audio,{duration:round(decodedLength),trackChannels:audioStream.streams[0].channels,driftMs:round((decodedLength*1000)-(result.audio.end-result.audio.offset))})
 const {suspended,mixedMs,delayRange}=result.audioClock
 const activeGapMs=round(decodedLength*1000-((suspended??result.audio.end)-result.audio.offset))
 const mixGapMs=round(decodedLength*1000-mixedMs)
 Object.assign(result.audio,{activeGapMs,mixGapMs})
 console.log('Audio alignment',result.audio)
 assert.equal(result.audio.trackChannels,2)
 assert.ok(decodedLength>0&&Math.abs(activeGapMs)<90,'Verify PCM duration while the game output was active')
 assert.ok(Math.abs(mixGapMs)<55,'Verify PCM duration against the actual Web Audio samples')
 assert.ok(Math.max(...delayRange.map(Math.abs))<100,'Web Audio clock slipped during real-time play')
 assert.ok(Number.isFinite(result.audio.driftMs)&&Math.abs(result.audio.driftMs)<200,'Verify duration against the total recorder window')
 const audio='adelay='+result.audio.offset+':all=1,apad,atrim=duration='+frames.length/rate
 const ff=spawn('ffmpeg',['-nostdin','-hide_banner','-loglevel','error','-y','-f','image2pipe','-vcodec','mjpeg','-framerate',String(rate),'-i','pipe:0','-i',join(temp,'audio.webm'),
    '-map','0:v:0','-map','1:a:0','-c:v','libx264','-threads','6','-preset','fast','-crf','18','-maxrate','24M','-bufsize','52M','-pix_fmt','yuv420p',
    '-c:a','aac','-ar','48000','-ac','2','-b:a','192k','-af',audio,'-movflags','+faststart',path],{stdio:['pipe','ignore','inherit']})
 const done=once(ff,'exit')
 let error
 ff.stdin.on('error',e=>{error=e})
 try{
   const samples=new Set([0,1.8,4.9,8.9,16,28,42,59,72,frames.length/rate-.25].map(t=>Math.round(t*rate)).filter(i=>i<frames.length))
   for(const [n,i] of frames.entries()){
      if(error)throw error
      const bytes=await readFile(getFrame(i))
      if(!ff.stdin.write(bytes))await once(ff.stdin,'drain')
      if(samples.has(n)){
         await writeFile('qa/shots/'+name+'-'+n+'.jpg',bytes)
         result.stills.push({n,id:i})
      }
   }
   ff.stdin.end()
   assert.equal((await done)[0],0)
 }finally{if(ff.exitCode===null)ff.kill()}
 const probe=JSON.parse(execFileSync('ffprobe',['-v','error','-show_entries','stream=codec_name,channels,width,height,nb_frames,duration','-of','json',path],{encoding:'utf8'}))
 const [video,sound]=probe.streams
 assert.equal(+video.nb_frames,frames.length)
 assert.equal(sound.channels,2)
 assert.ok(Math.abs(+video.duration-Number(sound.duration))<.04)
 result.streams=probe.streams
 await copyFile(path,dest)
 await writeFile('qa/perf/'+name+'.json',JSON.stringify(result)+'\n')
 console.log('Saved',dest,probe.streams)
}
try{await capture();await encode()}finally{await rm(temp,{recursive:true,force:true})}
