// End-to-end, no writes to simulation or manual frame advancement.
// The same controller follows a read-only race probe for both pointer devices.
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {launch,prep} from './browser.mjs'
import {riderInput,landmarks} from '../tests/driver.mjs'

const modes=(process.argv[2]||'touch,mouse').split(',')
const site=process.env.SITE||'http://127.0.0.1:4174/'
for(const dir of ['qa/perf','qa/shots'])await mkdir(dir,{recursive:true})
const browser=await launch()
try{
 for(const mode of modes){
   assert.ok(['touch','mouse'].includes(mode))
   const touch=mode==='touch',width=touch?844:1536,height=touch?390:900
   const p=await prep(browser,width,height,{isMobile:touch,hasTouch:touch,deviceScaleFactor:touch?3:1})
   await p.goto(site+'?qa',{waitUntil:'domcontentloaded'})
   await p.waitForFunction(()=>window.ridge)
   const centre=async(selector,id)=>{
     const {x,y,width,height}=await p.locator(selector).boundingBox()
     return {x:x+width/2,y:y+height/2,id,radiusX:4,radiusY:4}
   }
   const read=()=>p.evaluate(()=>({...ridge.read(),du:ridge.race.du,pedal:ridge.race.pedal}))
   const log={mode,browser:browser.version(),width,height,quality:await p.evaluate(()=>ridge.quality),markers:[],moves:0,steering:[1,-1],samples:0,pedalling:0}
   const snap=id=>p.screenshot({path:'qa/shots/'+mode+'-lap-'+id+'.jpg',quality:94})
   const start=performance.now()
   let move,end
   if(touch){
     const connection=await p.context().newCDPSession(p)
     const send=(type,...touchPoints)=>connection.send('Input.dispatchTouchEvent',{type,touchPoints})
     await p.tap('#go')
     const steer=await centre('#stick',11),pedal=await centre('[data-action=pedal]',12)
     await send('touchStart',pedal)
     await send('touchStart',pedal,steer)
     move=dx=>send('touchMove',pedal,{...steer,x:steer.x+dx})
     end=()=>send('touchEnd')
   }else{
     await p.click('#go')
     move=dx=>p.mouse.move(width/2+dx,height/2)
     await move(0)
     await p.mouse.down({button:'middle'})
     await p.mouse.down({button:'left'})
     end=async()=>{await p.mouse.up({button:'left'});await p.mouse.up({button:'middle'})}
   }
   let state=await read(),last=0,shot=null
   const marks=[43,155,293,372,535,634,756,808,946,1112,1210,1349,1432,1556,1590]
   while(state.mode!=='finish'&&performance.now()-start<135000){
     if(state.mode==='paused')throw Error('Race lost focus')
     log.samples++
     if(state.pedal>.8)log.pedalling++
     log.steering=[Math.min(log.steering[0],state.steer),Math.max(log.steering[1],state.steer)]
     const {steer}=riderInput(state,landmarks)
     const dx=Math.round(steer*(touch?47:156))+Math.sign(steer)*3
     if(dx!==last){await move(dx);log.moves++;last=dx}
     if(marks.length&&state.s>=marks[0]&&!shot){
       const id=marks.shift()
       log.markers.push({id,...state})
       console.log(mode,id,state.elapsed.toFixed(2),state.cleared,'penalty',state.penalty)
       shot=snap(id).then(()=>{shot=null})
     }
     await p.waitForTimeout(55)
     state=await read()
   }
   if(shot)await shot
   log.wallSeconds=(performance.now()-start)/1000
   await end()
   await snap('finish')
   log.final=state;log.errors=p.errors
   log.result=await p.locator('#finishPanel').innerText()
   log.gl=await p.evaluate(()=>ridge.stage.renderer.getContext().getError())
   await writeFile('qa/perf/'+mode+'-lap.json',JSON.stringify(log,null,2))
   console.log(mode,state.elapsed,state.penalty,log.steering,log.moves)
   assert.equal(state.mode,'finish')
   assert.ok(log.pedalling>.95*log.samples&&log.steering[0]<-.25&&log.steering[1]>.25)
   assert.equal(state.cleared,10)
   assert.equal(state.penalty,0)
   assert.equal(log.gl,0)
   assert.deepEqual(log.errors,[])
   await p.close()
 }
}finally{await browser.close()}
