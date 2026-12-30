import test from 'node:test'
import assert from 'node:assert/strict'
import {Race,STEP,clockText,gateData} from '../src/sim/race.js'
import {LENGTH,FINISH,ground,widthAt,rockData,JUMPS,metres,trackX} from '../src/world/course.js'
import {followCamera} from '../src/sim/camera.js'
import {guidePose,guideFlight} from '../src/sim/guide.js'
import {riderInput,landmarks} from './driver.mjs'
function fresh(s=0,u=0,speed=10.8){
 const events=[],r=new Race(name=>events.push(name));r.start()
 r.s=s;r.u=u;r.speed=speed;r.height=ground(s,u)
 r.gate=gateData.filter(g=>g.s<s).length
 return {r,events}
}
function run(fps,controls=()=>({})){
 const {r,events}=fresh()
 for(let i=0;r.active&&i<200*fps;i++)r.advance(1/fps,controls(r))
 return {r,events}
}
test('Course is continuous, metre progress rises monotonically, gates fit both wheels',()=>{
 assert.ok(LENGTH>1770&&LENGTH<1900)
 assert.equal(metres(-5),0);assert.equal(metres(FINISH+15),LENGTH)
 for(let s=0;s<FINISH;s+=.25){
  assert.ok(metres(s+.25)>metres(s))
  assert.ok(Math.abs(ground(s+.25)-ground(s))<.45)
  assert.ok(Math.abs(trackX(s+.25)-trackX(s))<.53)
 }
 for(const g of gateData)assert.ok(Math.abs(g.u)+g.radius<widthAt(g.s)*1.2)
})
test('120 Hz integration reaches the same finish at 24, 30, 60, 90, 120 and 144 Hz',()=>{
 let base
 for(const hz of [24,30,60,90,120,144]){
   const {r,events}=run(hz)
   assert.equal(r.mode,'finish');assert.equal(r.fraction,1)
   assert.equal(events.filter(e=>e==='finish').length,1)
   assert.equal(r.jumps,JUMPS.length);assert.equal(r.grounded,true)
   assert.equal(r.gate,gateData.length)
   const state=[r.elapsed,r.penalty,r.u,r.speed,r.splits,events]
   if(!base)base=state
   else assert.deepEqual(state,base)
   assert.equal(r.penalty,(gateData.length-r.cleared)*2+r.hits+3*r.crashes)
   assert.ok(r.penalty>0)
   assert.equal(r.advance(.25),0);assert.equal(r.mode,'finish')
 }
})
test('Both analog steering and low-rate digital steering can clear all gates with no penalties',()=>{
 for(const digital of [true,false]){
  const {r}=run(digital?10:60,r=>riderInput(r,landmarks,digital))
  assert.equal(r.mode,'finish');assert.equal(r.cleared,10)
  assert.equal(r.penalty,0);assert.ok(r.total<90)
  assert.ok(r.splits.every((v,i,a)=>v.pass&&(!i||v.time>a[i-1].time)))
 }
})
test('A stopped bike remains on the slope under braking, then can pedal away',()=>{
 const {r}=fresh()
 for(let j=0;j<240;j++)r.advance(STEP,{brake:1,pedal:1})
 const stop=r.s;assert.equal(r.speed,0)
 r.advance(.24,{brake:1,jump:true});assert.equal(r.s,stop);assert.equal(r.jumps,0)
 for(let j=0;j<120;j++)r.advance(STEP,{pedal:1})
 assert.ok(r.s>stop+2&&r.speed>5)
})
test('An input pulse shorter than one tick is buffered. Landing happens once and the fork damps',()=>{
 const {r,events}=fresh(81,0,18)
 r.advance(.0001,{jump:true});assert.equal(r.grounded,true)
 let high=0,compression=0
 for(let j=0;j<240;j++){
   r.advance(STEP,{jump:j===18});high=Math.max(high,r.air);compression=Math.max(compression,r.compress)
 }
 assert.ok(high>.42);assert.deepEqual(events,['start','jump','land'])
 assert.ok(compression>.2);assert.ok(Math.abs(r.compress)<.01)
 assert.equal(r.height,ground(r.s,r.u))
})
test('Approaching the same boulder head-on, outside its width and above it gives distinct results',()=>{
 const o=rockData.find(v=>v.s===845)
 function pass(u,height){
   const {r,events}=fresh(o.s-1.3,u,22)
   if(height){r.grounded=false;r.height+=height;r.air=height;r.vy=0;r.airSince=r.time}
   r.advance(.075)
   return {r,events}
 }
 const hit=pass(o.u,0)
 assert.equal(hit.r.hits,1);assert.equal(hit.r.penalty,1);assert.ok(hit.r.speed<13)
 for(let i=0;i<180;i++)hit.r.advance(STEP,{steer:-1,brake:1})
 assert.equal(hit.events.filter(e=>e==='hit').length,1)
 assert.equal(pass(o.u-1.1,0).r.hits,0)
 assert.equal(pass(o.u,1.65).r.hits,0)
})
test('Airborne cliff escapes cannot run away below the island',()=>{
 let checks=0
 for(let s=5;s<1570;s+=10)for(const side of [-1,1]){
   const {r}=fresh(s,side*widthAt(s)*.9,25)
   r.du=side*7.8
   for(let j=0;j<420&&r.mode==='ride';j++){
     r.advance(STEP,{steer:side,jump:!j})
     assert.ok(Math.abs(r.u)<widthAt(r.s)*1.36+2)
   }
   assert.ok(r.mode==='fall'||(r.air<4&&Math.abs(r.u)<widthAt(r.s)*1.36+1.66))
   checks++
 }
 assert.equal(checks,314)
})
test('A cleared gate is never scored twice after a fall. Pausing freezes both the run and the fall',()=>{
 const g=gateData[0],{r,events}=fresh(g.s-.03,g.u,17)
 r.advance(STEP);assert.equal(r.cleared,1)
 const crossed=r.s;r.pause();r.advance(.23,{pedal:1});assert.equal(r.s,crossed)
 r.resume();r.crash();r.crash();r.advance(.22)
 r.pause();const elapsed=r.elapsed,fall=r.fallTime;r.advance(.2)
 assert.equal(r.elapsed,elapsed);assert.equal(r.fallTime,fall)
 r.resume();assert.equal(r.mode,'fall')
 for(let k=0;k<200&&r.mode==='fall';k++)r.advance(STEP,{jump:true})
 assert.equal(r.mode,'ride');assert.equal(r.s,g.s);assert.ok(r.s<=crossed)
 assert.equal(r.u,0);assert.equal(r.grounded,true);assert.equal(r.penalty,3)
 assert.equal(events.filter(e=>e==='recover').length,1)
 r.advance(.24);assert.equal(r.gate,1);assert.equal(r.splits.length,1)
 r.start();assert.equal(r.penalty,0);assert.equal(r.elapsed,0);assert.equal(r.s,0)
 assert.equal(r.gate,0);assert.deepEqual(r.splits,[]);assert.equal(r.crashes,0)
})
test('The lead rider demonstrates every gate, avoids each rock and completes distinct aerial moves over all lips',()=>{
 for(const g of gateData){
   const p=guidePose(0,1,19,1/60,g.s)
   assert.ok(Math.abs(p.x-trackX(g.s)-g.u)<.18)
 }
 for(const o of rockData){
   const p=guidePose(0,1,19,1/60,o.s)
   assert.ok(Math.abs(p.x-o.x)>o.r+.17,'rock '+o.id)
 }
 const styles=[]
 for(const a of JUMPS){
  const length=guideFlight(a)
  let last=0
  for(let i=1;i<60;i++){
    const p=guidePose(a,1,18,1/60,a+i*length/60)
    if(i===30)styles.push(p.trick)
    assert.ok(p.spin>last);assert.ok(p.air>=0);last=p.spin
  }
  assert.ok(last>.96)
  assert.equal(guidePose(a,1,18,1/60,a+length).spin,0)
 }
 assert.deepEqual(styles,['spin','whip','table','reverse','cutback','spin'])
})
test('The follow camera stays above the rider and the pacer completes a jump after braking',()=>{
 const {r}=fresh(143,0,14),eye=followCamera()
 let peak=0,advanced=false
 for(let j=0;j<330;j++){
   const dt=r.advance(1/60,{brake:j>16})
   const p=eye.frame(r,dt,390/844,false)
   assert.ok(p.camY-r.height>1.2&&p.camY-r.height<2.04)
   assert.ok(Number.isFinite(p.camPitch+p.camYaw+p.camRoll+p.fov))
   peak=Math.max(peak,p.lead.spin)
   if(r.speed<.1&&p.lead.spin>0)advanced=true
 }
 assert.ok(peak>.94);assert.ok(advanced)
 assert.equal(eye.frame(r,0,1,true).blur,0)
})
test('Timer preserves minutes and hundredths across rounding boundaries',()=>{
 assert.equal(clockText(59.999),'00:59.99');assert.equal(clockText(60),'01:00.00')
 assert.equal(clockText(90.7,1),'01:30.7');assert.equal(clockText(-1),'00:00.00')
})
