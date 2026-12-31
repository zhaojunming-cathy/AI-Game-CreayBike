import {Race} from '../src/sim/race.js'
import {routes} from '../src/world/routes.js'
import {makeTrail} from '../src/world/trail-model.js'
import {buildBike} from '../src/game/garage.js'
import {clamp,smooth} from '../src/math.js'
import {pathToFileURL} from 'node:url'

// Test rider. Follows the physical road with input alone, including the
// blue outside line or the orange inside line. No pose/score mutations.
export function rideLine(r, fast=true, rule='finish') {
  const {s,speed,course} = r
  const look = s+speed*.31
  const fork = course.forkAt(look)
  let target = 0
  if (fork) target = (fast?1:-1)*fork.side*course.splitAt(look)
  else {
    for(const g of course.gateData) {
      const d = Math.abs(look-g.s)
      target += g.u*smooth(26,7,d)
    }
    for(const o of course.rockData) {
      if(Math.abs(o.u)>o.r+1.2) continue
      target -= Math.sign(o.u)*.91*smooth(18,4,Math.abs(look-o.s))
    }
  }
  const turn = clamp((target-r.u)*.79-r.du*.141-r.steer*.056,-1,1)
  const brake=(rule==='brake'||rule==='corners') && r.brakeTurns<(rule==='brake'?1:3) &&
    r.time-r.turnEnd>1.64 && Math.abs(course.bend(s+1.5,9.5))>.013 && speed>10
  const timed=['jump','lip','airtime','style'].includes(rule)
  const jump=r.grounded && r.time-r.hopTime>1.2 && speed>8 &&
    (timed ? course.JUMPS.some(j=>j>=s&&j-s<3.8) :
      ['launch','land'].includes(rule) && !fork && course.JUMPS.every(j=>Math.abs(j-s)>34) &&
      course.gateData.every(g=>Math.abs(g.s-s)>18))
  if(rule==='style') {
    const approach=course.JUMPS.some(j=>j>=s && j-s<15.5)
    return {steer:turn,pedal:1,jump,pump:approach && r.grounded,
      trick:!r.grounded&&!r.stunt&&r.trickLip>=0?2:0,trim:r.grounded?0:.36}
  }
  return {steer:turn,pedal:1,brake:brake?.32:0,jump}
}

export function runLine(course, settings={}, fast=true, hz=30) {
  const r = new Race(()=>{},{course,bike:buildBike(),weather:course.route.weather,...settings})
  r.start()
  for(let i=0;i<240*hz && r.active;i++) r.advance(1/hz,rideLine(r,fast,settings.rule))
  return r
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  for(const route of routes) {
    const course = makeTrail(route)
    const r = runLine(course)
    const outer = runLine(course,{},false)
    console.log(route.id, Math.round(course.LENGTH),r.total.toFixed(2),r.cleared+'/'+course.GATES.length,
      'rocks',r.hits,'falls',r.crashes,'jumps',r.jumps,'clean',r.cleanLandings,
      'lines',r.fastLines,outer.outerLines,course.forks.length,'outer',outer.total.toFixed(1))
  }
}
