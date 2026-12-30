// Exercise recovery, timing and scoring through the same control surface
// used by the game. No writes to the bike state, gates, checkpoints or clock.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Race,STEP,gateData} from '../src/sim/race.js'
import {FINISH,LENGTH} from '../src/world/course.js'
import {displayPose} from '../src/sim/display-pose.js'
import {followCamera} from '../src/sim/camera.js'
import {riderInput,landmarks} from './driver.mjs'

function track(){
  const events=[]
  const race=new Race(name=>events.push([name,race.s,race.elapsed,race.penalty,race.gate]))
  race.start()
  return {r:race,events}
}
function score({r,events}){
  assert.equal(r.mode,'finish')
  assert.equal(r.s,FINISH)
  assert.equal(r.distance,LENGTH)
  assert.equal(r.gate,gateData.length)
  assert.deepEqual(events.filter(([name])=>name==='gate'||name==='miss').map(t=>t[4]),
    gateData.map(g=>g.index+1))
  const count=id=>events.filter(e=>e[0]===id).length
  for(const [name,n] of Object.entries({start:1,fall:r.crashes,recover:r.crashes,hit:r.hits,
    gate:r.cleared,miss:r.gate-r.cleared,jump:r.jumps,finish:1}))assert.equal(count(name),n,name)
  assert.equal(r.penalty,3*r.crashes+r.hits+2*(gateData.length-r.cleared))
  assert.equal(r.splits.length,gateData.length)
  for(const [i,s] of r.splits.entries()){
    assert.ok(s.time>(r.splits[i-1]?.time??0)&&s.time<r.total)
  }
}

test('A fall after each of the ten gates never pays a boost twice or discards an earlier penalty',()=>{
  const lap=track(),{r}=lap
  const fallen=new Set()
  const display=displayPose(),camera=followCamera()
  let side=1,planned=0
  const cadence=[1/30,1/120,1/60,1/90,1/144,1/24,1/48,.069]
  for(let i=0;r.active&&i<18000;i++){
    if(r.mode==='ride'&&r.gate>0&&!fallen.has(r.gate))planned=r.gate
    if(r.mode==='fall'&&planned){
      fallen.add(planned)
      side*=-1
      const before=[r.s,r.u,r.elapsed,r.gate,r.penalty,r.fallTime]
      r.pause();r.advance(8,{pedal:1,jump:true});r.resume()
      assert.deepEqual([r.s,r.u,r.elapsed,r.gate,r.penalty,r.fallTime],before)
      planned=0
    }
    // The finish straight widens quickly. Reduce speed before the final
    // gate so there is time to drive off its right edge before the line.
    const input=planned?{steer:planned===10?1:side,pedal:.3}:riderInput(r,landmarks)
    if(r.s>1545&&r.gate===9&&r.speed>14)input.brake=1
    const t=r.advance(cadence[i%cadence.length],input)
    const p=camera.frame(display.sample(r,t,input),display.dt,i%400>200?16/9:9/16)
    for(const k of ['camX','camY','camPitch','camYaw','camRoll','fov'])assert.ok(Number.isFinite(p[k]),k)
    assert.ok(r.s>=r.checkpoint)
  }
  assert.equal(fallen.size,gateData.length)
  assert.equal(r.crashes,gateData.length)
  assert.equal(r.cleared,gateData.length)
  assert.equal(r.penalty,30)
  score(lap)
})

test('Identical input held over uneven batches and 120 Hz ticks gives the same course events',()=>{
  const live=track(),reference=track()
  const lens=displayPose()
  const blocks=[1,2,3,1,5,4,5,16,3,11,2,27,6,5,3,10,8,17,1]
  let state=47
  const rand=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296)
  for(let i=0;live.r.active&&i<15000;i++){
    const steps=blocks[i%blocks.length]
    const controls={steer:rand()*2-1,pedal:rand(),brake:rand()>.94?1:0}
    const dt=live.r.advance(steps*STEP,controls)
    lens.sample(live.r,dt,controls)
    for(let t=0;t<steps;t++)reference.r.advance(STEP,controls)
    for(const key of ['mode','s','u','speed','air','height','elapsed','penalty','cleared','hits','crashes']){
      assert.equal(live.r[key],reference.r[key],key+' at input '+i)
    }
  }
  assert.deepEqual(live.events,reference.events)
  assert.deepEqual(live.r.splits,reference.r.splits)
  score(live)
})

test('A delayed update has bounded catch-up and does not queue deferred steps across a pause',()=>{
  const {r}=track()
  r.advance(6,{pedal:1})
  assert.ok(Math.abs(r.elapsed-.25)<1e-8)
  r.pause()
  r.advance(60,{steer:-1,brake:1})
  r.resume()
  r.advance(STEP,{})
  assert.ok(Math.abs(r.elapsed-.25-STEP)<1e-8)
  assert.equal(r.steer,0)
  assert.equal(r.brake,0)
})
