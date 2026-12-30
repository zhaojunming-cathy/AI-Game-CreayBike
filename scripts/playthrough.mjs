// Test the public keyboard bindings in real time, with a read-only race probe.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {launch,prep} from './browser.mjs'
import {riderInput,landmarks} from '../tests/driver.mjs'
const b=await launch()
const base=process.env.SITE||'http://127.0.0.1:4174/'
const [phase='play',w='1440',h='900']=process.argv.slice(2)
const snaps=[1,40,101,149,160,183,239,270,290,301,305,317,354,376,412,441,466,486,510,531,586,616,636,687,725,754,792,808,840,917,944,982,1034,1086,1108,1150,1216,1230,1263,1271,1352,1427,1516,1562,1585,1598]
const data={browser:b.version(),snapshots:[],keys:0}
await mkdir('qa/shots',{recursive:true});await mkdir('qa/perf',{recursive:true})
try{
 const p=await prep(b,+w,+h)
 await p.goto(base+'?qa',{waitUntil:'domcontentloaded'})
 await p.waitForFunction(()=>window.ridge)
 await p.keyboard.down('w')
 const read=()=>p.evaluate(()=>({...ridge.read(),du:ridge.race.du,tilt:ridge.frame.camPitch,yaw:ridge.frame.camYaw}))
 let prev=0,state=await read(),ticks=0
 const ts=performance.now()
 let request=0
 while(state.mode!=='finish'&&performance.now()-ts<155000){
   const d=riderInput(state,landmarks,true).steer
   if(prev!==d){
     if(prev)await p.keyboard.up(prev===-1?'a':'d')
     if(d)await p.keyboard.down(d===-1?'a':'d')
     prev=d;data.keys++
   }
   if(snaps.length&&state.s>=snaps[0]&&!request){
     const id=snaps.shift()
     data.snapshots.push({id,...state})
     console.log('route',id,state.elapsed.toFixed(2),'gates',state.cleared,'penalty',state.penalty)
     request=p.screenshot({path:'qa/shots/'+phase+'-'+id+'.jpg',quality:94}).then(()=>{request=0})
   }
   await p.waitForTimeout(62);ticks++
   state=await read()
 }
 if(request)await request
 data.wallSeconds=(performance.now()-ts)/1000;data.ticks=ticks;data.final=state
 data.splits=await p.evaluate(()=>ridge.race.splits)
 data.errors=p.errors
 await p.keyboard.up('w')
 await p.screenshot({path:'qa/shots/'+phase+'-finish.jpg',quality:94})
 data.medal=await p.locator('#medal').innerText()
 await p.click('#restart')
 await p.waitForFunction(()=>ridge.race.mode==='ride'&&ridge.race.s>1)
 data.restarted=await read()
 await p.keyboard.press('Escape');await p.click('#home')
 data.returned=(await read()).mode
 console.log('finished',state,'errors',p.errors.length)
 assert.equal(state.mode,'finish');assert.equal(state.cleared,10)
 assert.equal(state.penalty,0);assert.equal(p.errors.length,0)
 assert.ok(data.restarted.s<12&&data.restarted.cleared===0)
 assert.equal(data.returned,'ready')
}finally{
 await writeFile('qa/perf/'+phase+'.json',JSON.stringify(data,null,2))
 await b.close()
}
