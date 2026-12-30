// Input delivery during active play, measured inside the tab. Do not call
// the input reader (it consumes jumps). Observe changes in the real 120 Hz
// simulation after each trusted DOM event. There is no display timing here.
import {launch,prep} from './browser.mjs'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {writeFile,mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'

const url=pathToFileURL(resolve('deliverables/Cloudbreak.html')).href+'?qa'
const b=await launch()
const readings={browser:b.version(),tests:[]}
const controls=['pedal','steer','brake','jump']
const repeats=Number(process.argv[2]||3)
await Promise.all(['qa/perf','qa/shots'].map(dir=>mkdir(dir,{recursive:true})))
function observe(){
 const listen=window.addEventListener.bind(window)
 const round=x=>Number(x.toFixed(4))
 function trigger(event){
   const probe=window.inputProbe
   if(!probe||probe.at||probe.type!==event.type)return
   if(probe.code&&probe.code!==event.code)return
   if(probe.type==='pointermove'&&(!event.buttons||Math.sign(event.clientX-probe.x)!==probe.dir))return
   const race=window.ridge.race
   const now=performance.now()
   const read=()=>probe.action==='jump'?race.jumps:race[probe.action]*probe.dir
   probe.at=now;probe.trusted=event.isTrusted;probe.view=event.pointerType||'key'
   probe.before=round(read())
   probe.grounded=race.grounded
   probe.tick=round(race.elapsed)
   probe.speed=round(race.speed)
   probe.callbacks=0
   const watch=()=>{
     const elapsed=performance.now()-now
     probe.callbacks++
     const delta=read()-probe.before
     // Sign change is measured against the prior value. Tiny leftovers
     // of earlier inputs (steer decay etc.) must not count as a response.
     if(delta>.02&&probe.ms==null){
       probe.ms=round(elapsed);probe.after=round(read());probe.first=probe.callbacks
       probe.step=round((race.elapsed-probe.tick)*1000)
     }
     const reached=probe.action==='jump'?delta>=1:read()>=.50
     if(reached)probe.reached=round(elapsed)
     if(reached||elapsed>500){probe.done=true;return}
     requestAnimationFrame(watch)
   }
   requestAnimationFrame(watch)
 }
 for(const type of ['keydown','pointerdown','pointerup','pointermove'])listen(type,trigger,true)
}
function summary(rows,key){
 const a=rows.map(r=>r[key]).sort((x,y)=>x-y),n=a.length
 const f=x=>+x.toFixed(1)
 return {min:f(a[0]),median:f((a[Math.floor((n-1)/2)]+a[Math.floor(n/2)])/2),p95:f(a[Math.ceil(n*.95)-1]),max:f(a[n-1])}
}
try{
 for(const mode of ['keyboard','mouse','touch']){
   const touch=mode==='touch',keyboard=mode==='keyboard'
   const [w,h]=touch?[844,390]:[1920,1080]
   const p=await prep(b,w,h,touch?{isMobile:true,hasTouch:true,deviceScaleFactor:3}:{})
   const test={mode,w,h,rows:[],requests:[]}
   readings.tests.push(test)
   p.on('request',r=>{if(/^https?:/.test(r.url()))test.requests.push(r.url())})
   await p.context().setOffline(true)
   await p.addInitScript(observe)
   await p.goto(url)
   await p.waitForFunction(()=>window.ridge?.race.mode==='ready')
   test.quality=await p.evaluate(()=>ridge.quality)
   const connection=touch&&await p.context().newCDPSession(p)
   const send=(type,...touchPoints)=>connection.send('Input.dispatchTouchEvent',{type,touchPoints})
   async function centre(selector){
     const {x,y,width,height}=await p.locator(selector).boundingBox()
     return {x:x+width/2,y:y+height/2,id:1,radiusX:5,radiusY:5}
   }
   for(let run=0;run<repeats;run++){
     if(run)await p.keyboard.press('r')
     else if(touch)await p.tap('#go')
     else await p.click('#go')
     await p.waitForFunction(()=>ridge.race.mode==='ride'&&ridge.race.elapsed>.35)
     for(let cycle=0;cycle<4;cycle++){
       for(const [j,action] of controls.entries()){
         if(action==='jump')await p.waitForFunction(()=>ridge.race.grounded&&ridge.race.speed>3,null,{timeout:3000})
         const turn=action==='steer'
         const dir=turn&&(cycle+run)%2===1?-1:1
         const code={pedal:'KeyW',steer:dir<0?'KeyA':'KeyD',brake:'KeyS',jump:'Space'}[action]
         const button={pedal:'middle',brake:'right',jump:'left',steer:'left'}[action]
         const type=keyboard?'keydown':turn?'pointermove':!touch&&action==='jump'?'pointerup':'pointerdown'
         const source=touch?await centre(turn?'#stick':'[data-action='+action+']'):{x:w/2,y:h/2}
         if(!touch&&!keyboard){
           await p.mouse.move(source.x,source.y)
           if(turn||action==='jump')await p.mouse.down({button})
         }
         if(touch&&turn)await send('touchStart',source)
         const arm={run,cycle,action,type,dir,x:source.x,code:keyboard?code:''}
         await p.evaluate(value=>{window.inputProbe=value},arm)
         if(keyboard)await p.keyboard.down(code)
         else if(touch){
           if(turn)await send('touchMove',{...source,x:source.x+53*dir})
           else await send('touchStart',source)
         }else if(turn)await p.mouse.move(source.x+160*dir,source.y)
         else if(action==='jump')await p.mouse.up({button})
         else await p.mouse.down({button})
         await p.waitForFunction(()=>inputProbe.done,null,{timeout:1800})
         const row=await p.evaluate(()=>inputProbe)
         test.rows.push(row)
         assert.ok(row.trusted&&row.ms>0&&row.reached>=row.ms&&row.step>0,JSON.stringify(row))
         if(action==='jump')assert.ok(row.grounded)
         if(keyboard)await p.keyboard.up(code)
         else if(touch)await send('touchEnd')
         else if(action!=='jump')await p.mouse.up({button})
         if(!run&&cycle===1&&action==='jump'){
           await p.waitForTimeout(140)
           await p.screenshot({path:'qa/shots/response-'+mode+'.jpg',quality:95})
         }
         await p.waitForTimeout(168+((j*17+cycle*13+run*19)%43))
       }
     }
     assert.ok(await p.evaluate(()=>ridge.race.mode==='ride'&&ridge.race.jumps===4&&!ridge.race.penalty&&ridge.race.elapsed<8))
   }
   test.onset=summary(test.rows,'ms')
   test.byAction=controls.map(action=>{
     const rows=test.rows.filter(r=>r.action===action)
     return {action,n:rows.length,onset:summary(rows,'ms'),threshold:summary(rows,'reached')}
   })
   test.gl=await p.evaluate(()=>ridge.stage.renderer.getContext().getError())
   test.errors=p.errors
   assert.ok(!test.gl&&!test.errors.length&&!test.requests.length)
   console.log(mode,test.rows.length,test.onset,JSON.stringify(test.byAction))
   await p.close()
 }
} finally {
 await b.close()
 await writeFile('qa/perf/response.json',JSON.stringify(readings,null,2)+'\n')
}
