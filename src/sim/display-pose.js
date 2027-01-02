import {Race,STEP,emptyControls} from './race.js'
import {lerp} from '../math.js'

// Fractional time belongs to the display, never to the score. Between two
// simulation ticks, reuse the integrator on an isolated copy. Interpolation
// towards this projection doesn't add a full tick of control latency. The
// prediction is discarded on each new input, including on a 240 Hz display.
const continuous=['s','u','height','speed','du','lean','steer','air','vy','compress','pedal','brake','rough','fallTime','hit','boost','press','balance','skid','rear','charge']
export function displayPose(){
 const scratch=new Race()
 const state=Object.keys(scratch).filter(k=>!['emit','splits','pack'].includes(k))
 const visible={}
 let offset=0,dt=0
 function reset(){offset=dt=0}
 function current(r){
   if(!offset)return r
   visible.mode=r.mode
   visible.previous=r.previous
   return visible
 }
 function sample(r,elapsed,controls=emptyControls){
   const old=offset
   offset=0
   if(r.active&&r.acc>1e-9){
      // This private Race has no callbacks, no shared arrays and no reference
      // to the renderer or player's result. Gate and hit events stay authoritative.
      for(const key of state)scratch[key]=r[key]
      scratch.splits.length=0
      scratch.tick(controls)
      if(r.mode===scratch.mode&&r.hits===scratch.hits){
         const t=Math.min(1,r.acc/STEP)
         offset=(scratch.time-r.time)*t
         visible.time=r.time+offset
         visible.grounded=r.grounded
         visible.side=r.side
         visible.stunt=r.stunt
         visible.spin=r.stunt===scratch.stunt?lerp(r.spin,scratch.spin,t):r.spin
         for(const k of continuous)visible[k]=lerp(r[k],scratch[k],t)
         // Don't show boosts or vertical impulses before the event fires.
         if(scratch.gate!==r.gate){visible.boost=r.boost;visible.speed=r.speed}
         if(scratch.grounded!==r.grounded)visible.vy=r.vy
      }
   }
   dt=Math.max(0,elapsed+(offset-old))
   return current(r)
 }
 return {sample,reset,current,get dt(){return dt}}
}
