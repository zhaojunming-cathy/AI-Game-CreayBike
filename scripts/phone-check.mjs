// Exercise the optional phone server on loopback only. The LAN address and
// transient link never appear in the exported report. No debug game flags.
import {launch,prep} from './browser.mjs'
import {webkit} from 'playwright'
import {servePhone} from './phone.mjs'
import assert from 'node:assert/strict'
import {mkdir,writeFile,readFile} from 'node:fs/promises'

const results=[]
const service=await servePhone()
try{
   await Promise.all(['qa/perf','qa/shots'].map(d=>mkdir(d,{recursive:true})))
   const original=await readFile('deliverables/Cloudbreak.html')
   const received=await fetch(service.url)
   assert.equal(received.status,200)
   assert.ok(original.equals(Buffer.from(await received.arrayBuffer())))
   for(const engine of ['chrome','webkit']){
     const b=engine==='chrome'?await launch():await webkit.launch()
     try{
       const p=await prep(b,844,390,{hasTouch:true,isMobile:true,deviceScaleFactor:2})
       const bad=[],visits=[]
       p.on('request',r=>{
         if(/^https?:/.test(r.url()))visits.push(r.url()===service.url?'standalone':'other')
       })
       p.on('response',r=>{if(!r.ok()&&r.status()!==304)bad.push(r.status())})
       await p.goto(service.url,{waitUntil:'commit'})
       await p.waitForSelector('#go',{timeout:50000})
       assert.ok(await p.evaluate(()=>typeof window.ridge==='undefined'))
       await p.tap('#go')
       await p.waitForFunction(()=>parseInt(document.getElementById('meters').textContent)>=7)
       await p.tap('[data-action=jump]')
       await p.waitForFunction(()=>parseInt(document.getElementById('meters').textContent)>=17)
       await p.screenshot({path:'qa/shots/phone-'+engine+'-playing.jpg',quality:94})
       await p.tap('#pause')
       await p.waitForSelector('#continue')
       const metres=()=>p.locator('#meters').textContent()
       const paused=await metres()
       await p.waitForTimeout(250)
       assert.equal(await metres(),paused)
       await p.tap('#continue')
       await p.waitForFunction(n=>parseInt(document.getElementById('meters').textContent)>n+4,parseInt(paused))
       await p.tap('#pause')
       const after=await metres()
       await p.tap('#home')
       await p.waitForSelector('#go')
       assert.deepEqual(visits,['standalone'])
       assert.deepEqual(p.errors,[])
       assert.deepEqual(bad,[])
       const summary={engine,version:b.version(),viewport:[844,390],touch:true,browserReports:visits,paused,after,errors:p.errors,badStatus:bad}
       results.push(summary)
       console.log(summary)
     }finally{await b.close()}
   }
   await writeFile('qa/perf/phone.json',JSON.stringify({host:'loopback',bytes:original.length,results},null,2)+'\n')
}finally{await service.close()}
