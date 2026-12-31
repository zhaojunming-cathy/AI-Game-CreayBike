// High-volume property and ride screening of generated trails, with
// reproducible failures and summaries by location. Optional JSON output.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {wildRoute,worlds} from '../src/world/routes.js'
import {makeTrail} from '../src/world/trail-model.js'
import {runLine} from './line-check.mjs'

const size=Math.max(8,Number(process.argv[2])||128)
const report={size,worlds:worlds.map(w=>({name:w.name,count:0,length:[1e9,0],gates:[100,0],steepest:0,crashes:0,hits:0,misses:0,minimumMargin:1000})),failures:[]}
const signatures=new Set(),beats=new Set(),climates=new Set()
for(let index=0;index<size;index++){
  const seed=(Math.imul(index,2654435761)+145612433)>>>0
  const world=index%4,risk=(index>>>2)%2
  const r=wildRoute(seed,world,risk),c=makeTrail(r)
  const stats=report.worlds[world]
  stats.count++
  assert.deepEqual(r,wildRoute(seed,world,risk))
  assert.equal(r.pitches.length,r.turns.length-1)
  assert.ok(c.forks.length>=1+risk&&c.JUMPS.length>=1&&c.GATES.length>=3,r.id)
  for(const lip of c.JUMPS) {
    assert.ok(c.forks.every(f=>Math.abs(f.s-lip)>60),r.id+' fork too close')
    assert.ok(c.bridges.every(b=>lip<b.start-42||lip>b.end+36),r.id+' bridge too close')
  }
  for(const gate of c.gateData) {
    assert.ok(Math.abs(gate.u)+gate.radius<c.widthAt(gate.s),r.id+' gate outside')
    assert.ok(c.rockData.every(o=>Math.abs(gate.s-o.s)>21),r.id+' obstructed gate')
  }
  for(let s=0;s<=c.FINISH;s+=5) {
    const y=c.ground(s,c.safeLine(s))
    assert.ok(Number.isFinite(y+c.bend(s)+c.metres(s))&&y>0&&c.widthAt(s)>1.9,r.id+' disconnected trail')
    stats.steepest=Math.max(stats.steepest,Math.round(Math.abs(c.grade(s,6))*100)/100)
  }
  signatures.add(r.sequence.join('-'))
  climates.add(r.weather)
  r.sequence.forEach(id=>beats.add(id))
  for (const [range,value] of [[stats.length,Math.round(c.LENGTH)],[stats.gates,c.GATES.length]]) {
    range[0]=Math.min(range[0],value)
    range[1]=Math.max(range[1],value)
  }
  const ride=runLine(c,{},index%3!==0,20)
  const margin=Math.ceil(Math.ceil(r.length*.061*1.092+1)*1.27)-ride.total
  stats.crashes+=ride.crashes
  stats.hits+=ride.hits
  stats.misses+=ride.gate-ride.cleared
  if(!risk)stats.minimumMargin=Math.min(stats.minimumMargin,Math.round(margin*100)/100)
  if(!ride.finished||ride.crashes||ride.hits||(!risk&&margin<0)) {
    report.failures.push({seed,world,risk,index,finished:ride.finished,hits:ride.hits,crashes:ride.crashes,margin})
  }
}
Object.assign(report,{layouts:signatures.size,templates:[...beats],climates:[...climates]})
if(process.env.TRACE_DIR){
  await mkdir(process.env.TRACE_DIR,{recursive:true})
  await writeFile(process.env.TRACE_DIR+'/seeds.json',JSON.stringify(report,null,2)+'\n')
}
console.log('courses',size,'layouts',report.layouts,'templates',beats.size,'climates',climates.size)
console.table(report.worlds)
console.log('recheck',report.failures.length,report.failures.slice(0,6))
assert.equal(report.failures.length,0)
