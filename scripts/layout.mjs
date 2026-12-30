// Geometry checks use the rendered browser layout in both orientations.
import {launch,prep} from './browser.mjs'
import {mkdir,writeFile} from 'node:fs/promises'
const [tag='layouts']=process.argv.slice(2)
const b=await launch()
const host=process.env.SITE||'http://127.0.0.1:4174/'
await mkdir('qa/shots',{recursive:true});await mkdir('qa/perf',{recursive:true})
const report={cases:[],failures:[]}
try{
 for(const mobile of [true,false]){
   const p=await prep(b,390,844,{isMobile:mobile,hasTouch:mobile})
   await p.goto(host+'?qa&manual&q=medium')
   await p.waitForFunction(()=>window.ridge)
   await p.click('#sound')
   for(const [width,height] of mobile?[[320,480],[428,320],[360,640],[390,844],[412,915],[480,320],[568,320],[653,280],[844,390],[1024,768],[280,653]]:[[672,500],[800,600],[1280,720],[1728,900]]){
     const id=width+'x'+height
     await p.setViewportSize({width,height})
     await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))
     const check=async (mode,...selectors)=>{
       const {failures,view}=await p.evaluate(selectors=>{
         const view=[],failures=[]
         for(const element of document.querySelectorAll(selectors.join(','))){
           const {left,right,bottom,top,width,height}=element.getBoundingClientRect()
           if(!width||!height)continue
           const label=element.id||element.dataset.action||element.tagName
           if(left<-.25||right>innerWidth+.25||top<-.25||bottom>innerHeight+.25)failures.push(label+' beyond viewport')
           for(const item of view)if(Math.min(item.right,right)>Math.max(item.left,left)+.5&&Math.min(item.bottom,bottom)>Math.max(item.top,top)+.5)failures.push(label+' overlaps '+item.label)
           if(element.tagName==='BUTTON'||label==='stick'){
             const hit=document.elementFromPoint((left+right)*.5,(bottom+top)*.5)
             if(!element.contains(hit))failures.push(label+' centre unreachable')
           }
           view.push({label,left,right,top,bottom})
         }
         return {view,failures}
       },selectors)
       report.cases.push({id,mode,view})
       if(failures.length)report.failures.push({id,mode,failures})
       if(failures.length||[320,390,568,844,1280].includes(width)){
         await p.screenshot({path:'qa/shots/'+tag+'-'+id+'-'+mode+'.jpg',quality:91,scale:'css'})
       }
     }
     await check('ready','#identity','#actions','#start')
     await p.click('#go')
     await p.evaluate(()=>{for(let k=0;k<19;k++)ridge.step(1/30,{},true)})
     await check('ride','#course','#actions','#velocity','#stick','[data-action]')
     await check('buttons','#sound','#expand','#pause','[data-action]','#stick')
     await check('digits','#checked','#timer','#meters')
     await p.keyboard.press('Escape')
     await check('pause','#pausePanel')
     await p.click('#help')
     await check('help','#helpPanel')
     await p.keyboard.press('Escape')
     await p.click('#home')
   }
   if(p.errors.length)report.failures.push({browser:p.errors})
   await p.close()
 }
}finally{
 console.log(report.cases.length,'checks',JSON.stringify(report.failures))
 await writeFile('qa/perf/'+tag+'.json',JSON.stringify(report,null,2))
 if(report.failures.length)process.exitCode=1
 await b.close()
}
