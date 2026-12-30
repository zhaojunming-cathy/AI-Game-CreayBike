import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Race,STEP} from '../src/sim/race.js'
import {displayPose} from '../src/sim/display-pose.js'
import {followCamera} from '../src/sim/camera.js'
import {riderInput,landmarks} from './driver.mjs'

test('whole ticks use the identical camera input and dt (24, 30, 60 and 120 Hz)',()=>{
  for(const rate of [24,30,60,120]){
    const race=new Race(),display=displayPose()
    race.start()
    while(race.active){
       const elapsed=race.advance(1/rate)
       const p=display.sample(race,elapsed)
       assert.equal(p,race)
       assert.equal(display.dt,elapsed)
    }
    assert.equal(race.gate,10)
  }
})

test('fractional camera frames advance even when a full tick has not been committed',()=>{
  for(const hz of [50,59.94,75,90,100,119.88,144,165,240]){
    const race=new Race(),display=displayPose(),view=followCamera()
    race.start()
    view.frame(race,0,1)
    let prev=0
    for(let n=0;n<Math.round(hz*6);n++){
       const p=display.sample(race,race.advance(1/hz))
       const f=view.frame(p,display.dt,1)
       assert.ok(Math.abs(display.dt-1/hz)<1e-8)
       assert.ok(f.s>prev&&f.s>=race.s&&f.s-race.s<.26)
       assert.ok([f.camY,f.camX,f.camPitch,f.camRoll,f.preload,f.lean,f.hit,f.lead.y].every(Number.isFinite))
       prev=f.s
    }
  }
})

test('visual prediction cannot write scores, emit events, or change the result',()=>{
  for(const strategy of ['pass','coast','crash']){
    const a=[],b=[]
    const real=new Race(t=>a.push(t)),control=new Race(t=>b.push(t)),d=displayPose()
    real.start();control.start()
    let cycles=0,projected=0
    while(real.active&&cycles<32000){
      const tick=[1/90,1/240,.0171,.0115,1/145][(cycles++)%5]
      const input=strategy==='coast'?{}:strategy==='crash'&&real.crashes<1?{steer:1}:riderInput(real,landmarks)
      const elapsed=real.advance(tick,input)
      control.advance(tick,input)
      const pose=d.sample(real,elapsed,input)
      if(pose!==real)projected++
      assert.equal(real.splits.length,control.splits.length)
      assert.ok(d.dt>=0&&d.dt<=tick+STEP+1e-7)
    }
    assert.ok(projected>5000)
    assert.equal(real.mode,'finish')
    assert.deepEqual(a,b)
    if(strategy==='pass')assert.equal(real.penalty,0)
    if(strategy==='crash')assert.ok(real.crashes>0)
    if(strategy==='coast')assert.ok(real.hits>0)
    const {emit,...r}=real,{emit:_,...c}=control
    assert.deepEqual(r,c)
  }
})

test('pause and redraw keep fractional motion, reset discards it',()=>{
   const r=new Race(),d=displayPose()
   r.start()
   const p=d.sample(r,r.advance(STEP*.65))
   assert.ok(p.s>0&&r.s===0)
   const s=p.s
   r.pause()
   assert.equal(d.current(r).s,s)
   assert.equal(d.current(r).mode,'paused')
   r.resume()
   assert.equal(d.current(r).mode,'ride')
   const next=d.sample(r,r.advance(STEP*.35))
   assert.equal(next,r)
   assert.ok(Math.abs(d.dt-STEP*.35)<1e-12)
   d.sample(r,r.advance(STEP*.2))
   r.reset();d.reset()
   assert.equal(d.current(r),r)
   assert.equal(d.dt,0)
   assert.equal(d.current(r).s,0)
})
