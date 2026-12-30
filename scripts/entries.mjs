// The same game can start in Vite, on a static site, from a bare repository,
// or by double-clicking the standalone file. Pass RAW_SITE for a plain server.
import {launch,prep} from './browser.mjs'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const urls=[
  ['app',process.env.SITE||'http://127.0.0.1:4174/'],
  ['offline',pathToFileURL(resolve('deliverables/Cloudbreak.html')).href],
  ['folder',pathToFileURL(resolve('index.html')).href],
  ...process.env.RAW_SITE?[['plain',process.env.RAW_SITE]]:[],
  ...process.env.DEV_SITE?[['dev',process.env.DEV_SITE]]:[]
]
const b=await launch(),results=[]
await mkdir('qa/perf',{recursive:true})
try{
 for(const [label,location] of urls){
   const p=await prep(b,1060,660)
   const network=[]
   p.on('response',r=>{if(!r.ok()&&r.status()!==304)network.push([r.url(),r.status()])})
   if(location.startsWith('file:'))await p.context().setOffline(true)
   try{
     await p.goto(location+'?qa&q=medium#trial',{waitUntil:'commit'})
     await p.waitForSelector('#go',{state:'visible',timeout:20000})
     await p.waitForFunction(()=>window.ridge,null,{timeout:20000})
     await p.click('#go')
     await p.waitForFunction(()=>ridge.race.s>2)
     await p.keyboard.press('p')
     const r=await p.evaluate(()=>({quality:ridge.quality,mode:ridge.read().mode,url:location.protocol+'//'+location.host+'/'+location.pathname.split('/').at(-1)+location.search+location.hash}))
     const result={label,...r,network,errors:p.errors}
     results.push(result);console.log(result)
     assert.equal(r.quality,'medium');assert.equal(r.mode,'paused');assert.equal(p.errors.length,0)
     assert.equal(network.length,0)
     assert.ok(r.url.endsWith('?qa&q=medium#trial'))
     if(['folder','plain'].includes(label))assert.ok(r.url.includes('Cloudbreak.html'))
   }finally{await p.close()}
 }
}finally{
 await writeFile('qa/perf/entries.json',JSON.stringify(results,null,2));await b.close()
}
