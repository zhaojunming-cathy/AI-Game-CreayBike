import {launch,prep} from './browser.mjs'
import {mkdir,writeFile} from 'node:fs/promises'
const [phase='overlay',ids='normal,clean,silent,none,flat,plain,normal',seconds='9',width='1536']=process.argv.slice(2)
const b=await launch(),out=[]
try{
 const p=await prep(b,+width,Math.round(+width*900/1536))
 await p.goto((process.env.SITE||'http://127.0.0.1:4174/')+'?qa&q=high')
 await p.waitForFunction(()=>window.ridge)
 await mkdir('qa/perf',{recursive:true})
 for(const id of ids.split(',')){
   const mute=id==='silent'||id==='none'
   if(await p.evaluate(()=>ridge.options.mute)!==mute)await p.keyboard.press('m')
   const tag=await p.addStyleTag({content:id==='flat'?'*{backdrop-filter:none!important}':id==='plain'?'*{backdrop-filter:none!important;text-shadow:none!important;filter:none!important;box-shadow:none!important}':id==='bars'?'#actions{display:none!important}':'/* default */'})
   await p.click('#go')
   if(id==='clean'||id==='none')await p.keyboard.press('h')
   const result=await p.evaluate(async seconds=>{
     const samples=[]
     let start,prev
     await new Promise(resolve=>{
       const tick=now=>{
         if(!start)start=prev=now
         if(now-start>1000)samples.push(now-prev)
         prev=now
         if(now-start>=seconds*1000)return resolve()
         requestAnimationFrame(tick)
       }
       requestAnimationFrame(tick)
     })
     const state=ridge.read(),mute=ridge.options.mute,clean=document.body.classList.contains('clean')
     const n=samples.length,avg=samples.reduce((a,b)=>a+b,0)/n
     const fps=1000/avg
     samples.sort((a,b)=>a-b)
     ridge.actions.pause()
     return {fps:+fps.toFixed(2),p95:+samples[Math.ceil(n*.95)-1].toFixed(2),over25:samples.filter(n=>n>25).length,n,elapsed:state.elapsed,mute,clean}
   },+seconds)
   console.log(id,result)
   await tag.evaluate(t=>t.remove())
   await p.click('#home')
   out.push({id,...result})
   await writeFile('qa/perf/'+phase+'.json',JSON.stringify(out,null,2))
 }
 if(p.errors.length)process.exitCode=1
}finally{await b.close()}
