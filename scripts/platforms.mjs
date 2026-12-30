import {webkit,firefox} from 'playwright'
import {launch,prep} from './browser.mjs'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {mkdir,writeFile} from 'node:fs/promises'
const [name='platforms',set='webkit,touch,firefox,chrome,offline']=process.argv.slice(2)
const results=[]
const site=process.env.SITE||'http://127.0.0.1:4174/'
await mkdir('qa/perf',{recursive:true});await mkdir('qa/shots',{recursive:true})
for(const id of set.split(',')){
 const mobile=id==='touch',file=id==='offline',engine=id==='firefox'?firefox:id==='chrome'?null:webkit
 const b=engine?await engine.launch({headless:true}):await launch()
 let p
 const result={id,engine:engine?.name()||'chromium',version:b.version()}
 results.push(result)
 try{
   p=await prep(b,mobile?390:1280,mobile?844:768,mobile?{hasTouch:true,isMobile:true,deviceScaleFactor:2}:{})
   p.setDefaultTimeout(19000)
   if(file)await p.context().setOffline(true)
   await p.goto((file?pathToFileURL(resolve('deliverables/Cloudbreak.html')).href:site)+'?qa',{waitUntil:'domcontentloaded'})
   result.ua=await p.evaluate(()=>navigator.userAgent)
   await p.waitForFunction(()=>window.ridge||!document.getElementById('retry').hidden)
   result.initial=await p.evaluate(()=>{
     if(!window.ridge)return {failure:document.getElementById('loadingTitle').textContent}
     const gl=ridge.stage.renderer.getContext()
     return {name:gl.getParameter(gl.RENDERER),boot:performance.now(),quality:ridge.quality,read:ridge.read(),gl:gl.getError()}
   })
   const snap=view=>p.screenshot({path:'qa/shots/'+name+'-'+id+'-'+view+'.jpg',scale:'css',quality:92})
   await snap('start')
   if(!result.initial.read)throw Error('Failed to initialize WebGL game')
   if(mobile)await p.tap('#go')
   else await p.keyboard.press('Enter')
   await p.waitForFunction(()=>ridge.race.s>6)
   if(mobile)await p.tap('[data-action=jump]')
   else await p.keyboard.press('Space')
   await p.waitForFunction(()=>ridge.race.air>.2)
   await snap('hop')
   await p.waitForFunction(()=>ridge.race.grounded)
   if(mobile)await p.tap('#pause')
   else await p.keyboard.press('Escape')
   result.after=await p.evaluate(()=>({mode:ridge.race.mode,jumps:ridge.race.jumps,air:ridge.race.air,landed:ridge.race.bestJump,gl:ridge.stage.renderer.getContext().getError()}))
   if(result.after.mode!=='paused'||result.after.jumps!==1||result.after.landed<=0||result.after.gl!==0)throw Error('Ride check failed')
   await p.click('#home')
   if(!await p.locator('#go').isVisible())throw Error('Failed to return')
 }catch(e){result.failure=String(e).slice(0,500)}
 finally{
   result.errors=p?.errors||[]
   if(result.failure||result.errors.length)process.exitCode=1
   console.log(id,result.initial?.name,result.initial?.quality,result.after,result.failure||'ok',result.errors.length)
   await b.close()
   await writeFile('qa/perf/'+name+'.json',JSON.stringify(results,null,2))
 }
}
