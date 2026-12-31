import {clamp} from '../math.js'

// +/- mirrors around the rider's centre line. The sign of a turn is
// sampled at initiation, so steering out of it doesn't flip the animation.
const trickNames={1:'甩尾',2:'360° 转体',3:'桌面动作',4:'车把旋转'}
export const trickName=id=>trickNames[Math.abs(id)]||'空中特技'
export function trickPose(r) {
  const trick=({1:'whip','-1':'cutback',2:'spin','-2':'reverse',3:'table','-3':'table',4:'barspin','-4':'barspin'})[r.stunt]
  return {trick:trick||null,spin:trick?r.spin:0}
}

export function takeoff(r,ramp) {
  r.stunt=r.spin=0
  r.trickLip=ramp
  r.interrupted=false
}

export function flight(r,dt) {
  if(!r.stunt&&r.trickRequest&&r.trickUntil>r.time&&r.speed>=5&&!r.interrupted){
    const sign=r.steer<-.14||Math.abs(r.steer)<=.14&&r.course.bend(r.s,9)<0?-1:1
    r.stunt=r.trickRequest*sign
    r.emit('trick',r.stunt)
  }
  if(!r.stunt)return
  r.trickRequest=0
  // A spin commits the rider for roughly twice as long as a whip. The
  // tabletop and barspin sit between those two windows.
  const duration=({1:.49,2:1.035,3:.72,4:.82})[Math.abs(r.stunt)]||.55
  r.spin=clamp(r.spin+dt*(.67+.33*r.bike.lift)/duration)
}

export function interrupt(r){
  r.interrupted=true
  r.trickRequest=0
  r.lastCombo=0
}

// One award per marked lip. Repeated hops on flat ground, or a rewind
// to a ramp already ridden, cannot accumulate points.
export function bankTrick(r){
  const id=Math.abs(r.stunt),lip=r.trickLip
  if(!id)return
  if(r.interrupted||r.spin<1||r.landing<.2){
    r.lastCombo=0
    r.emit('bailed',id)
  }else if(lip>r.scoredLip&&lip>=0){
    const variety=r.lastCombo && r.scoredLip===lip-1 && r.lastCombo!==id
    const base=({1:100,2:240,3:180,4:210})[id]||100
    const score=base+(r.landing>.6?40:0)+(variety?50:0)
    r.scoredLip=lip
    r.lastCombo=id
    r.tricks++
    r.points+=score
    r.emit('bank',score)
  }else r.emit('unscored',id)
  r.stunt=r.spin=0
}
