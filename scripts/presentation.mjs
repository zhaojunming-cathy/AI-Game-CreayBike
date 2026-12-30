// Check a shader-free sequence on a disposable Android Emulator or local Chrome.
// In device mode, the script only navigates a page already showing this game's
// diagnostic service. No change is made to game code or browser feature flags.
import {chromium} from 'playwright'
import {launch} from './browser.mjs'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'

const id=process.argv[2]||'desktop'
const port=Number(process.argv[3]||0)
assert.match(id,/^[a-z0-9-]{1,24}$/)
assert.ok(Number.isInteger(port)&&port>=0&&port<65536)
const address='http://127.0.0.1:5173/qa/art/presentation.html'
const b=port?await chromium.connectOverCDP('http://127.0.0.1:'+port,{timeout:18000}):await launch()
const data=[]
await mkdir('qa/perf',{recursive:true})
try{
 const pages=b.contexts().flatMap(c=>c.pages())
 const p=port?(pages.find(p=>p.url().startsWith(address))||pages.find(p=>p.url()==='http://127.0.0.1:4189/?qa')):await b.newPage({viewport:{width:864,height:303}})
 assert.ok(p,'First open the local diagnostics page on the test device')
 for(const query of ['','noaa','opaque','retain','noaa&opaque']){
   await p.goto(address+'?'+query,{waitUntil:'domcontentloaded',timeout:35000})
   await p.waitForFunction(()=>window.record?.done,null,{timeout:75000})
   const trial=await p.evaluate(()=>window.record)
   console.log(query||'default',trial.firstError,trial.before,trial.after,trial.lastError)
   data.push(trial)
   await writeFile('qa/perf/presentation-'+id+'.json',JSON.stringify(data,null,2)+'\n')
   assert.equal(trial.frames,120)
 }
}finally{await b.close()}
