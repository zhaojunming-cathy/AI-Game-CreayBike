// Progress through the unmodified race on a fixed input tape. Unlike
// playthrough.mjs, this samples exact frame numbers with no desktop overhead.
import {launch,prep} from './browser.mjs'
import {mkdir,writeFile} from 'node:fs/promises'
import {Race} from '../src/sim/race.js'
import {riderInput,landmarks} from '../tests/driver.mjs'
import {strict as assert} from 'node:assert'
const base=process.env.SITE||'http://127.0.0.1:4174/'
const [label='course',args='1,110,156,238,298,354,436,441,446,511,631,745,754,759,766,808,914,949,1033,1037,1095,1160,1214,1259,1349,1353,1357,1425,1516,1557,1586,1598',width=960,height=600,q='high',hz=30]=process.argv.slice(2)
const r=new Race(),raw=[],targets=args.split(',').map(Number),dt=1/hz
r.start()
for(let n=0; r.active&&n<202*hz; n++){
  const keys=riderInput(r,landmarks)
  r.advance(dt,keys)
  const next=r.s>=targets[0]?targets.shift():null
  raw.push({keys,next,s:r.s})
}
assert.equal(r.penalty,0);assert.equal(r.cleared,10)
assert.equal(targets.length,0)
const b=await launch(),p=await prep(b,+width,+height)
await mkdir('qa/shots',{recursive:true})
try{
 await p.goto(base+'?qa&manual&q='+q)
 await p.waitForFunction(()=>window.ridge)
 await p.click('#sound')
 await p.click('#go')
 await p.keyboard.press('h')
 const result=[]
 for(let i=0;i<raw.length;i+=24){
   const images=await p.evaluate(({items,dt})=>{
     const pictures=[],canvas=document.getElementById('game')
     for(const {keys,s,next} of items){
       ridge.step(dt,keys,true)
       if(Math.abs(ridge.race.s-s)>.001)throw Error('Input simulation diverged at '+s)
       if(next!==null){
         const {lead,camYaw,camPitch,camRoll,camY,fov}=ridge.frame
         const photo=canvas.toDataURL('image/jpeg',.986).split(',')[1]
         pictures.push({photo,next,...ridge.read(),lead,camYaw,camPitch,camRoll,camY,fov})
       }
     }
     return pictures
   },{items:raw.slice(i,i+24),dt})
   for(const {photo,...obj} of images){
     result.push(obj)
     await writeFile('qa/shots/'+label+'-'+obj.next+'.jpg',Buffer.from(photo,'base64'))
     console.log(obj.next,obj.s.toFixed(2),obj.elapsed.toFixed(2),obj.lead.trick||'',obj.lead.spin.toFixed(2))
   }
 }
 await writeFile('qa/shots/'+label+'-run.json',JSON.stringify(result,null,2))
 const final=await p.evaluate(()=>ridge.read())
 assert.equal(final.mode,'finish');assert.equal(final.penalty,0);assert.equal(p.errors.length,0)
}finally{await b.close()}
