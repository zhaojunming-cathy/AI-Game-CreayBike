// Time the user input that starts the ride, independent of the animation loop.
// The race starts its own clock after setup, so a slow event handler can be
// invisible in a conventional requestAnimationFrame benchmark.
import {launch,prep} from './browser.mjs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const name=process.argv[2]||'activation'
const href=process.env.SITE||pathToFileURL(resolve('deliverables/Cloudbreak.html')).href
const browser=await launch()
await Promise.all(['qa/shots','qa/perf'].map(dir=>mkdir(dir,{recursive:true})))
const runs=[]
try{
 for(const [i,kind] of ['key','tap','key','key-muted','tap','tap-muted','key','tap'].entries()){
   const touch=kind.includes('tap'),muted=kind.includes('muted')
   const p=touch?await prep(browser,844,390,{isMobile:true,hasTouch:true,deviceScaleFactor:3}):await prep(browser,1920,1080)
   if(href.startsWith('file:'))await p.context().setOffline(true)
   await p.addInitScript(()=>{
     const report=window.activation={made:0}
     const original=AudioNode.prototype.connect
     AudioNode.prototype.connect=function(out,...others){
       const value=original.call(this,out,...others)
       if(out===this.context.destination)report.connected=performance.now()
       return value
     }
     const factory=BaseAudioContext.prototype.createBuffer
     BaseAudioContext.prototype.createBuffer=function(...args){
       report.made++;report.firstBuffer??=performance.now()
       return factory.call(this,...args)
     }
     function collect(e){
       if(e.code!=='KeyW'&&!e.target.closest('#go'))return
       const t=report.down=performance.now()
       requestAnimationFrame(()=>{
          report.next=performance.now()-t
          requestAnimationFrame(()=>report.second=performance.now()-t)
       })
     }
     for(const kind of ['keydown','click'])window.addEventListener(kind,collect,true)
   })
   await p.goto(href,{waitUntil:'commit'})
   await p.waitForSelector('#go')
   const ready=await p.evaluate(()=>performance.now())
   if(muted)await p.locator('#sound').click()
   await p.waitForTimeout(300)
   if(touch)await p.tap('#go')
   else await p.keyboard.down('w')
   await p.waitForFunction(()=>document.body.dataset.screen==='ride'&&window.activation.second&&parseInt(document.getElementById('meters').textContent)>5)
   if(!touch)await p.keyboard.up('w')
   // Time from capture of the start event to the first animation callback.
   const row=await p.evaluate(()=>({...window.activation,mode:document.body.dataset.screen,debug:!!window.ridge}))
   const fixed=v=>Number.isFinite(v)?+v.toFixed(3):null
   const {made,connected,down,firstBuffer,mode,debug,next,second}=row
   const r={i,kind,version:browser.version(),ready:fixed(ready),firstBuffer:fixed(firstBuffer-down),filled:made,
         connected:fixed(connected-down),next:fixed(next),second:fixed(second),mode,debug,errors:p.errors}
   console.log(i,kind,r.ready,r.connected,r.next,r.second)
   assert.ok(next>0&&second>=next&&!debug)
   assert.equal(!!connected,!muted)
   assert.deepEqual(p.errors,[])
   if(i<2)await p.screenshot({path:'qa/shots/'+name+'-'+i+'.jpg',quality:94})
   runs.push(r)
   await p.close()
 }
}finally{
 await browser.close()
 await writeFile('qa/perf/'+name+'.json',JSON.stringify(runs,null,2)+'\n')
}
