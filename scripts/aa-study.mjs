import {launch,prep} from './browser.mjs'
import {writeFile} from 'node:fs/promises'
const [label='aa',seconds='7',cases='full,single,reduced,full',res='1536']=process.argv.slice(2)
const b=await launch(),stats=[],w=+res,h=Math.round(w*900/1536)
try{
 const p=await prep(b,w,h)
 await p.goto((process.env.SITE||'http://127.0.0.1:4174/')+'?qa&q=high&manual')
 await p.waitForFunction(()=>window.ridge);await p.click('#sound')
 for(const key of cases.split(',')){
   const result=await p.evaluate(async ({key,w,h,seconds})=>{
     const {stage,step,actions}=ridge,s=stage.film.screen
     actions.begin();actions.hide()
     stage.resize(w,h,key==='reduced'?.85:1)
     const msaa=key==='single'?0:2
     if(s.samples!==msaa){s.dispose();s.samples=msaa}
     ridge.redraw()
     let previous=performance.now(),samples=[]
     const pic=document.getElementById('game').toDataURL('image/jpeg',.973)
     const start=previous
     while(previous-start<seconds*1000){
       const stamp=await new Promise(requestAnimationFrame)
       step(1/60,{})
       if(stamp-start>800)samples.push(stamp-previous)
       previous=stamp
     }
     samples.sort((a,b)=>a-b)
     const fps=1000*samples.length/samples.reduce((a,b)=>a+b,0)
     return {pic,key,size:ridge.read().size,samples:samples.length,fps:+fps.toFixed(2),p95:samples[Math.floor(.95*samples.length)],over25:samples.filter(v=>v>25).length,gl:stage.renderer.getContext().getError()}
   },{key,w,h,seconds:+seconds})
   const {pic,...summary}=result
   await writeFile('qa/shots/'+label+'-'+key+'.jpg',Buffer.from(pic.split(',')[1],'base64'))
   console.log(summary)
   stats.push(summary)
   await writeFile('qa/perf/'+label+'.json',JSON.stringify(stats,null,2))
 }
 if(p.errors.length)process.exitCode=1
}finally{await b.close()}
