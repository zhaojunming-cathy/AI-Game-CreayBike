import {gateData} from '../src/sim/race.js'
import {rockData} from '../src/world/course.js'
export const landmarks={gates:gateData,rocks:rockData}
// A QA input driver, with no write access to the simulation and no pose overrides.
// The keyboard form deliberately samples at 10 Hz and can only hold one turn key.
export function riderInput(r,marks,digital=false){
 const targetS=r.s+r.speed*.24
 let aim=0
 for(const g of marks.gates){
   const a=Math.abs(targetS-g.s)
   if(a<24)aim+=g.u*Math.min(1,(24-a)/19)
 }
 for(const o of marks.rocks){
   const a=Math.abs(targetS-o.s)
   if(Math.abs(o.u)>o.r+1.4||a>=18)continue
   aim-=Math.sign(o.u)*.84*Math.min(1,(18-a)/12)
 }
 const desired=(aim-r.u)*.69-.132*r.du-.068*r.steer
 return {steer:digital?Math.sign(desired)*Number(Math.abs(desired)>.21):Math.max(-1,Math.min(1,desired)),pedal:1}
}
