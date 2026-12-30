// Play a fresh, offline build through the displayed HUD only. The rider never
// reads vehicle or course state, and makes at most 13 directional corrections.
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {launch,prep} from './browser.mjs'
import {turns} from '../tests/turns.mjs'
const b=await launch()
const name=process.argv[2]||'distance'
const run={browser:b.version(),online:false,input:'Hold W, use the distance counter and short A/D presses',steps:[],requests:[]}
await mkdir('qa/perf',{recursive:true});await mkdir('qa/shots',{recursive:true})
try{
 const p=await prep(b,1280,800)
 p.on('request',req=>{if(req.url().startsWith('http'))run.requests.push(req.url())})
 await p.context().setOffline(true)
 await p.goto(pathToFileURL(resolve('deliverables/Cloudbreak.html')).href)
 await p.waitForSelector('#go')
 assert.ok(!await p.evaluate(()=>window.ridge))
 const start=performance.now()
 await p.keyboard.down('w')
 for(const [at,seconds] of turns){
   const press=await p.waitForFunction(m=>{
     const distance=document.getElementById('meters').innerText
     if(parseInt(distance,10)>=m)return {distance,time:document.getElementById('timer').innerText}
   },at,{timeout:36000})
   const key=seconds<0?'a':'d',hold=Math.round(1000*Math.abs(seconds))
   const t=performance.now()
   await p.keyboard.down(key)
   await p.waitForTimeout(hold)
   await p.keyboard.up(key)
   const used=+(performance.now()-t).toFixed(1)
   const step={at,key,hold,used,...await press.jsonValue()}
   run.steps.push(step);console.log(step.at,step.distance,key,used)
   await press.dispose()
 }
 await p.waitForSelector('#finishPanel',{timeout:15000})
 await p.keyboard.up('w')
 run.wall=(performance.now()-start)/1000
 run.finish=await p.locator('#finishPanel').innerText()
 run.time=await p.locator('#result').innerText()
 run.medal=await p.locator('#medal').innerText()
 run.gates=await p.locator('#finalGate').innerText()
 run.errors=p.errors
 await p.screenshot({path:'qa/shots/'+name+'-finish.jpg',quality:94})
 console.log(run.finish)
 assert.equal(run.gates,'10 / 10')
 assert.ok(run.medal.includes('金牌')&&run.finish.includes('罚时 +0'))
 assert.equal(run.requests.length,0)
 assert.equal(run.errors.length,0)
}finally{
 await writeFile('qa/perf/'+name+'.json',JSON.stringify(run,null,2))
 await b.close()
}
