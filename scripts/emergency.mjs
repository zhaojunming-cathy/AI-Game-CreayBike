import {launch,prep} from './browser.mjs'
import {mkdir,writeFile} from 'node:fs/promises'
const base=process.env.SITE||'http://127.0.0.1:4174/'
const [tag='brake',size=680]=process.argv.slice(2)
await mkdir('qa/shots',{recursive:true})
const b=await launch(),p=await prep(b,+size,+size)
try{
 await p.goto(base+'?qa&manual&q=high');await p.waitForFunction(()=>window.ridge)
 await p.click('#sound');await p.click('#go')
 for(const n of [432,484,526,560,564,572,604,640,694]){
   const {photo,s,lead,mode}=await p.evaluate(n=>{
     for(let i=window.at||0;i<n;i++){
       const elapsed=ridge.race.elapsed
       ridge.step(1/60,{brake:elapsed>7&&elapsed<10?1:0,pedal:.74},true)
     }
     window.at=n
     return {photo:ridge.stage.renderer.domElement.toDataURL('image/jpeg',.976).split(',')[1],s:ridge.race.s,lead:ridge.frame.lead,mode:ridge.race.mode}
   },n)
   console.log(n,s,-lead.z-s,mode)
   await writeFile('qa/shots/'+tag+'-'+n+'.jpg',Buffer.from(photo,'base64'))
 }
 if(p.errors.length)process.exitCode=1
}finally{await b.close()}
