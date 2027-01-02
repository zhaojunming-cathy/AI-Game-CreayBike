import {clamp,ease,smooth} from '../math.js'
import {surfaces} from '../world/trail-model.js'

const wetGrip = {wood:.64, dirt:.85, stone:.72, gravel:.88, mud:.89, grass:.76, ice:.81, sand:1.06, snow:.9}

export function updateHandling(r,keys,dt) {
  const {course,bike,s,u,speed} = r
  const terrain = course.surfaceAt(s,u)
  const contact = surfaces[terrain]
  const weather = r.weather==='rain' ? wetGrip[terrain] : r.weather==='snow' ? .94 : 1
  const grip = contact.grip * (bike.tires.grip[terrain] || 1) * weather * bike.grip
  r.surface = terrain
  r.grip = grip
  r.resistance = contact.drag * bike.tires.drag
  r.chatter = contact.rough/bike.travel
  r.rear = ease(r.rear,clamp(keys.rear||0),14,dt)
  const slide = (r.brake*.61+r.rear*.88)*smooth(4,19,speed)*bike.brakes.slip
  r.skid = ease(r.skid,r.grounded ? clamp((slide+Math.abs(r.du)*.057-grip*.66)*1.37) : 0,10,dt)
  const trim = clamp(keys.trim||0,-1,1)
  r.balance = ease(r.balance,trim,r.grounded?6:4.4*bike.lift,dt)
  r.press = ease(r.press,keys.pump?1:0,keys.pump?8.7:13.5,dt)
  if (r.grounded && keys.pump) {
    r.charge=clamp(r.charge+dt*2.27)
  } else if (!keys.pump) {
    r.charge=clamp(r.charge-dt*6.1)
  }
  // Compression on a downslope recovers speed once per stroke. Holding
  // through a lip suppresses the automatic pop. A jump uses stored preload.
  if (!keys.pump && r.press<.16) r.canPump=true
  if (r.canPump && r.press>.28 && r.grounded && speed>6) {
    const ahead = course.grade(s+2,4)
    const behind = course.grade(s-6,4)
    const force = smooth(.047,.26,behind-ahead)*smooth(-.03,-.21,ahead)
    if (force>.13 && r.time-r.lastPump>.8) {
      r.speed = Math.min(bike.top,r.speed+force*1.83*bike.rebound)
      r.pumps++
      r.lastPump=r.time
      r.canPump=false
      r.boost=Math.max(r.boost,force*.6)
      r.emit('pump',force)
    }
    if (r.press>.94) r.canPump=false
  }
}

export function turnAssist(r,steer) {
  const {s,u,course,assist,speed} = r
  const split=course.splitAt(s+speed*.32)
  const fork=course.forkAt(s+speed*.32)
  const gate=course.gateData[r.gate]
  let target=0
  if (fork) {
    const side=Math.abs(u)>.36 ? Math.sign(u) : -fork.side
    target=split*side
  } else if (assist==='easy' && gate) {
    target=gate.u*smooth(34,9,gate.s-s)
  }
  const strength=assist==='easy'?1.24:assist==='pro'?.21:.84
  return clamp((u-target)*strength,-3.35,3.35)*(1-Math.abs(steer)*.76)
}

export function checkForks(r,prevS) {
  const fork=r.course.forks[r.forkIndex]
  if (!fork || prevS>=fork.s || r.s<fork.s) return
  r.forkIndex++
  const across=r.u*fork.side
  if (across>1.74 && across<4.66 && r.lastObstacle!==fork.rockId) {
    r.fastLines++
    r.pack?.skill(12,r,'快线')
    r.speed=Math.min(r.bike.top,r.speed+2.7)
    r.boost=1
    r.emit('shortcut')
  } else if (across< -1.56) {
    r.outerLines++
    r.emit('outer')
  }
}

export function landBike(r,relative,rise,along) {
  const pitch=Math.atan2(rise,Math.max(.1,Math.sqrt(Math.max(0,along*along-rise*rise))))
  // Compare the frame angle against the slope, not world vertical speed.
  const correction = (r.assist==='easy'?.83:r.assist==='pro'?.26:.55)
  const attitude = Math.atan2(r.vy,Math.max(4,r.speed))
  const mismatch = Math.abs((attitude-pitch)*(1-correction)+r.balance*.39)
  const missed=r.stunt && r.spin<1
  const score=missed?0:clamp(1-(mismatch*1.75+Math.max(0,relative-6.3)*.042)/r.bike.travel)
  r.landing=score
  r.impact=clamp((relative/7.38+.38*mismatch)/r.bike.travel,.22,1.68)
  if(r.time-r.airSince>.26 && score>.6) {
    r.cleanLandings++
    if(r.activeJump&&!r.interrupted)r.cleanLaunches++
  }
  r.speed*=1-.074*Math.max(0,r.impact-.8)-.16*Math.max(0,.66-score)
  if (score<.22) r.stun=Math.max(r.stun,.14)
  if (missed) {
    r.speed*=.86
    r.stun=Math.max(r.stun,.25)
    r.impact=Math.max(r.impact,1.41)
  }
}
