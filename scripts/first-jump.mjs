import {Race,STEP,HZ} from '../src/sim/race.js'
import {followCamera} from '../src/sim/camera.js'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const events=[]
const r=new Race(name=>events.push({name,elapsed:r.elapsed,s:r.s,mode:r.mode,speed:r.speed,penalty:r.penalty}))
const camera=followCamera()
r.start()
let airFrames=0,leadFrom=null,leadTo=null,peakPlayer=0
for(let n=0;n<=18*HZ;n++){
 const dt=n?r.advance(STEP):0,frame=camera.frame(r,dt,1)
 peakPlayer=Math.max(peakPlayer,r.air)
 if(frame.lead.spin>0){if(leadFrom===null)leadFrom=r.elapsed;airFrames++}
 else if(leadFrom!==null&&leadTo===null)leadTo=r.elapsed
}
assert.deepEqual(events.map(e=>e.name),['start','jump','land','gate'])
assert.ok(leadFrom>8&&leadFrom<9&&leadTo>10&&leadTo<11)
assert.ok(peakPlayer>1&&peakPlayer<4)
const output={events,airFrames,hz:HZ,leadFrom,leadTo,peakPlayer}
await mkdir('qa/perf',{recursive:true})
await writeFile('qa/perf/first-jump.json',JSON.stringify(output,null,2))
console.log(output)
