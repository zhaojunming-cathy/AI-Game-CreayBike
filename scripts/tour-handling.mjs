// Sweep every selectable chassis and independent component combination
// across a coastal final, a rain-soaked boardwalk, a trick course and snow.
// This checks solvability with a fixed policy. It cannot assess human skill.
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {career,challenges,styleEvents,trailFor,grade} from '../src/game/events.js'
import {buildBike,bikes,parts} from '../src/game/garage.js'
import {Race} from '../src/sim/race.js'
import {rideLine,runLine} from './line-check.mjs'

const path=process.env.TRACE_DIR||'work/tour/handling'
await mkdir(path,{recursive:true})
const events=[career[11],career[17],styleEvents[10],career[47]]
const inputRate=30
const report={inputRate,sets:0,runs:0,rows:[],invalid:[],controls:{}}
const setups=[{}]
for(const [part,{options}] of Object.entries(parts)){
  const before=setups.splice(0)
  for(const row of before)for(let n=0;n<options.length;n++)setups.push({...row,[part]:n})
}

for(const event of events) {
  const c=trailFor(event)
  for(const frame of bikes) {
    const row={route:c.route.id,rule:event.rule,bike:frame.id,count:0,passes:0,stars:[0,0,0,0],falls:0,hits:0,misses:0,
      best:999,worst:0,...(event.rule==='style'?{maxPoints:0,minPoints:9999}:{})}
    for(const setup of setups){
      const bike=buildBike(frame.id,setup)
      const ride=runLine(c,{bike,weather:event.weather,rule:event.rule},true,inputRate)
      const stars=grade(event,ride)
      if(!ride.finished || !Number.isFinite(ride.total+ride.peak+ride.height+ride.grip+ride.skidTime)
        || ride.distance<c.LENGTH-.01 || ride.peak>bike.top+.000001) {
        report.invalid.push({route:c.route.id,bike:frame.id,setup})
      }
      row.passes+=Number(stars>0)
      row.stars[stars]++
      row.falls+=ride.crashes
      row.hits+=ride.hits
      row.misses+=ride.gate-ride.cleared
      row.best=Math.min(row.best,Math.round(ride.total*100)/100)
      row.worst=Math.max(row.worst,Math.round(ride.total*100)/100)
      if(event.rule==='style'){
        row.maxPoints=Math.max(row.maxPoints,ride.points)
        row.minPoints=Math.min(row.minPoints,ride.points)
      }
      report.runs++
      row.count++
    }
    report.rows.push(row)
    console.log(row.route,row.bike,'completed target',row.passes,'/',row.count,'falls',row.falls,'gold',row.stars[3])
  }
}
report.sets=bikes.length*setups.length
for(const variant of ['no-input','pedal-only','keys-10Hz','analog-30Hz']) {
  const record={career:[0,0,0,0],challenge:[0,0,0,0],style:[0,0,0,0],falls:0,hits:0,misses:0,count:0}
  const hz=variant==='keys-10Hz'?10:30
  for(const e of [...career,...challenges,...styleEvents]){
    const r=new Race(()=>{},{course:trailFor(e),weather:e.weather,bike:buildBike()})
    r.start()
    while(r.active&&r.elapsed<240){
      const input=variant==='no-input'?{}:variant==='pedal-only'?{pedal:1}:rideLine(r,e.rule!=='outer',e.rule)
      if(variant==='keys-10Hz'){
        input.steer=Math.abs(input.steer)<.3?0:Math.sign(input.steer)
        input.brake=input.brake?1:0
        input.trim=input.trim>.5?1:0
      }
      r.advance(1/hz,input)
    }
    assert.ok(r.finished,e.key)
    record[e.mode][grade(e,r)]++
    record.falls+=r.crashes
    record.hits+=r.hits
    record.misses+=r.gate-r.cleared
    record.count++
  }
  report.controls[variant]=record
  console.log(variant,JSON.stringify(record))
}
await writeFile(path+'/handling.json',JSON.stringify(report,null,2)+'\n')
assert.equal(report.invalid.length,0)
assert.equal(report.sets,540)
assert.equal(report.runs,2160)
assert.ok(report.controls['analog-30Hz'].style[3]===16)
assert.ok(report.controls['no-input'].career[0]>10)
assert.ok(report.controls['no-input'].style[0]===16)
assert.ok(report.controls['pedal-only'].challenge[0]>10)
