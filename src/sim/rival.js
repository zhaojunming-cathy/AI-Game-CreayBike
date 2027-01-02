import {clamp,lerp,smooth} from '../math.js'
import {Race} from './race.js'
import {buildBike} from '../game/garage.js'

// Race an independent pacer once. This accounts for grade, jumps, wet
// timber and corner scrub; the player's pose never changes a rival's time.
// A quick launch and a conservative second half match the published cutoff.
const cache=new WeakMap()
function calculate(event,c) {
  const driver=new Race(()=>{},{course:c,bike:buildBike(),weather:event.weather})
  const start=c.START,span=c.FINISH-start
  const table=new Float64Array(span+1)
  let index=1
  driver.start()
  while(driver.active&&driver.elapsed<240) {
    const {s,u,du,speed,elapsed}=driver
    const front=s+.31*speed
    const fork=c.forkAt(front)
    let line=c.safeLine(front)
    if(!fork) {
      const gate=c.gateData[driver.gate]
      if(gate)line=lerp(line,gate.u,smooth(32,4,gate.s-front))
      for(const rock of c.rockData) {
        if(Math.abs(rock.u)>rock.r+1.1||Math.abs(rock.s-front)>18)continue
        line=lerp(line,-Math.sign(rock.u)*.9,smooth(18,4,Math.abs(rock.s-front)))
      }
    }
    const steer=clamp((line-u)*.83-du*.148,-1,1)
    driver.advance(.05,{steer,pedal:1})
    while(index<=span && driver.s>=start+index) {
      const ratio=(start+index-s)/Math.max(.0001,driver.s-s)
      table[index++]=lerp(elapsed,driver.elapsed,ratio)
    }
  }
  const raw=table.slice()
  const lead=.57
  const reference=table[span]
  const delta=event.limit+lead-reference
  for(let i=0;i<=span;i++) {
    const fraction=reference?table[i]/reference:i/span
    const t=reference&&delta>-.3*reference?
      table[i]+delta*fraction**2.26:fraction*(event.limit+lead)
    table[i]=t-lead
  }
  table[span]=event.limit
  const value={raw,table,limit:event.limit,weather:event.weather,crashes:driver.crashes,reference}
  cache.set(c,value)
  return value
}

export function rivalPace(event,c) {
  const last=cache.get(c)
  return last?.limit===event.limit&&last.weather===event.weather?last:calculate(event,c)
}

export function rivalTime(event,c,at) {
  const {table}=rivalPace(event,c)
  const position=clamp(at-c.START,0,table.length-1)
  const index=Math.floor(position)
  return lerp(table[index],table[index+1]??table[index],position-index)
}

export function rivalPosition(event,c,elapsed) {
  return positionAt(c,rivalPace(event,c).table,elapsed)
}

export function positionAt(c,table,elapsed){
  let lo=0,hi=table.length-1
  while(hi-lo>1) {
    const mid=(lo+hi)>>>1
    if(table[mid]<elapsed)lo=mid
    else hi=mid
  }
  return c.START+lo+clamp((elapsed-table[lo])/(table[hi]-table[lo]))
}
