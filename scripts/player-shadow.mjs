// Turn only the player's dynamic shadow off and on at identical simulation ticks.
import {launch,prep} from './browser.mjs'
import {mkdir,writeFile} from 'node:fs/promises'
import sharp from 'sharp'
import assert from 'node:assert/strict'
const b=await launch(),p=await prep(b,1260,700)
const base=process.env.SITE||'http://127.0.0.1:4174/'
await mkdir('qa/art',{recursive:true})
try{
 await p.goto(base+'?qa&manual&q=high')
 await p.waitForFunction(()=>window.ridge)
 await p.click('#sound');await p.click('#go')
 const log=[]
 for(const n of [3,511,532,552,572,601,839,1350]){
   const pair=await p.evaluate(s=>{
     const {stage,step}=ridge
     while(ridge.race.s<s)step(1/60,{pedal:1},ridge.race.s>s-6)
     const m=stage.chase.root.children[0]
     return [false,true].map(cast=>{
       m.castShadow=cast
       stage.draw({...ridge.frame,dt:0})
       return stage.renderer.domElement.toDataURL().split(',')[1]
     })
   },n)
   const [a,c]=await Promise.all(pair.map(v=>sharp(Buffer.from(v,'base64')).removeAlpha().raw().toBuffer()))
   let changed=0,max=0,sum=0
   for(let j=0;j<a.length;j+=3){
     const diff=(a[j]-c[j])*.24+(a[j+1]-c[j+1])*.67+(a[j+2]-c[j+2])*.09
     if(diff>6){changed++;max=Math.max(max,diff);sum+=diff}
   }
   if(changed>550)await sharp(Buffer.concat([a,c]),{raw:{width:1260,height:1400,channels:3}}).jpeg({quality:96}).toFile('qa/art/player-shadow-'+n+'.jpg')
   log.push({n,changed,max:+max.toFixed(1),mean:+(sum/Math.max(1,changed)).toFixed(1)})
 }
 console.table(log)
 await writeFile('qa/art/player-shadow.json',JSON.stringify(log,null,2))
 assert.equal(p.errors.length,0);assert.ok(log.some(x=>x.changed>550))
}finally{await b.close()}
