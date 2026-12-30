// Isolate setup time in a fresh Chrome process each time. The optional probes
// only alter local, temporary pages. They never access input or output devices
// outside the normal Web Audio playback path, or create any microphone stream.
import {launch,prep} from './browser.mjs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const [name='sound-start',variants='control,fixed,defer,offline']=process.argv.slice(2)
const source=process.env.SITE||pathToFileURL(resolve('deliverables/Cloudbreak.html')).href
// Optional paired runs use the same input order and alternate the first build
// at each pair of inputs. Each observation has a new browser and profile.
const compare=process.env.COMPARE_FILE
const builds=[{href:source,tag:name,results:[]}]
if(compare)builds.unshift({href:pathToFileURL(resolve(compare)).href,tag:'v62-ac-'+name,results:[]})
let sequence=0
for (const [i,mode] of variants.split(',').entries())
for (const {href,tag,results} of (Math.floor(i/2)%2===0?builds:[...builds].reverse())) {
 sequence++
 const b=await launch(),touch=mode.includes('tap')
 const probe=mode.replace('-tap','')
 try{
  const p=touch?await prep(b,844,390,{isMobile:true,hasTouch:true,deviceScaleFactor:3}):await prep(b,1440,900)
  if(href.startsWith('file:'))await p.context().setOffline(true)
  await p.addInitScript(variant=>{
    const d=window.startup={}
    const time=()=>performance.now()
    function start(e){
      if(e.code!=='KeyW'&&!e.target.closest('#go'))return
      d.input=time()
      requestAnimationFrame(()=>{d.next=time();requestAnimationFrame(()=>d.second=time())})
    }
    window.addEventListener('keydown',start,true)
    window.addEventListener('click',start,true)
    const Audio=window.AudioContext
    let warm
    if(variant==='offline'){
      const preview=new OfflineAudioContext(2,480,48000)
      preview.startRendering()
    }
    if(variant==='defer'){
      d.pre=time()
      warm=new Audio({latencyHint:'interactive'})
      warm.suspend().then(()=>{d.suspended=time()})
      d.open=time()
    }
    window.AudioContext=function(args){
      d.created=time()
      const context=warm||new Audio(variant==='fixed'?{...args,sampleRate:48000}:args)
      d.returned=time()
      return context
    }
    const resume=Audio.prototype.resume
    Audio.prototype.resume=function(...args){
       const result=resume.apply(this,args)
       result.then(()=>{d.running??=time()},()=>{d.rejected=time()})
       return result
    }
    const connect=AudioNode.prototype.connect
    AudioNode.prototype.connect=function(dest,...rest){
      const output=connect.call(this,dest,...rest)
      if(dest===this.context.destination){
         d.connected=time()
         d.sampleRate=this.context.sampleRate
      }
      return output
    }
  },probe)
  await p.goto(href,{waitUntil:'commit'})
  await p.waitForSelector('#go')
  const ready=await p.evaluate(()=>performance.now())
  await p.waitForTimeout(280)
  if(touch)await p.tap('#go')
  else await p.keyboard.down('w')
  await p.waitForFunction(()=>startup.running&&startup.second&&parseInt(document.getElementById('meters').textContent)>6)
  if(!touch)await p.keyboard.up('w')
  const d=await p.evaluate(()=>window.startup)
  const since=(k,from='input')=>Number.isFinite(d[k]-d[from])?+(d[k]-d[from]).toFixed(3):null
  const metrics={i,sequence,mode,ready:+ready.toFixed(1),early:since('open','pre'),created:since('created'),constructorMs:since('returned','created'),connected:since('connected'),setupMs:since('connected',d.returned<d.input?'input':'returned'),next:since('next'),second:since('second'),running:since('running'),hz:d.sampleRate,errors:p.errors}
  console.log(tag,sequence,mode,metrics.ready,metrics.early,metrics.constructorMs,metrics.setupMs,metrics.next,metrics.running)
  assert.deepEqual(p.errors,[])
  results.push(metrics)
  await writeFile('qa/perf/'+tag+'.json',JSON.stringify(results,null,2)+'\n')
 }finally{await b.close()}
}
