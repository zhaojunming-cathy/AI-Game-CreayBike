import {Race,STEP} from '../src/sim/race.js'
import {mkdir,writeFile} from 'node:fs/promises'
const samples=[]
for(const pedal of [0,1]){
 const run=new Race((e)=>{if(!['start','finish'].includes(e))console.log(e,...[run.time,run.elapsed,run.s,run.u,run.speed,run.impact].map(x=>+x.toFixed(2)))})
 run.start()
 let h=0
 for(let i=0;i<120*180&&run.active;i++){
  run.advance(STEP,{pedal});h=Math.max(h,run.air)
 }
 samples.push({pedal,mode:run.mode,distance:run.distance,elapsed:run.elapsed,penalty:run.penalty,gates:run.cleared,crashes:run.crashes,hits:run.hits,bestJump:run.bestJump,top:run.peak,highest:h})
 console.log(samples.at(-1))
}
await mkdir('qa/perf',{recursive:true})
await writeFile('qa/perf/simulate.json',JSON.stringify(samples,null,2)+'\n')
