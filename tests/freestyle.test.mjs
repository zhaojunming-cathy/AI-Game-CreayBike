import test from 'node:test'
import assert from 'node:assert/strict'
import {Race} from '../src/sim/race.js'
import {bankTrick,interrupt,trickPose} from '../src/sim/freestyle.js'
import {styleEvents,grade,trailFor,recordKey,singleEvent} from '../src/game/events.js'
import {buildBike} from '../src/game/garage.js'
import {createProfile,starCount,styleDone} from '../src/game/profile.js'
import {recorder,Replay} from '../src/game/replay.js'
import {rideLine} from '../scripts/line-check.mjs'

function ride(event,style=2,frame='trail') {
  const r=new Race(()=>{},{course:trailFor(event),bike:buildBike(frame),weather:event.weather})
  const rec=recorder()
  r.start()
  rec.add(r)
  while(r.active&&r.elapsed<200){
    const input=rideLine(r,true,'style')
    if(input.trick)input.trick=style
    r.advance(1/30,input)
    rec.add(r,!r.active)
  }
  assert.ok(r.finished)
  return [r,rec.finish()]
}

test('freestyle has 16 separate score goals, all achievable with stock trail bike controls',()=>{
  assert.equal(styleEvents.length,16)
  for(const event of styleEvents) {
    const [r]=ride(event)
    assert.ok(event.bronze<event.silver&&event.silver<event.gold)
    assert.equal(grade(event,r),3,event.title+' '+r.points+'/'+event.gold)
    assert.ok(r.tricks<=r.course.JUMPS.length)
    assert.ok(!r.hits&&!r.crashes)
    assert.notEqual(recordKey(event,r.assist),recordKey(singleEvent(event.index),r.assist))
    for(const [score,award] of [[0,0],[event.bronze,1],[event.silver,2],[event.gold,3]]){
      assert.equal(grade(event,{...r,points:score}),award)
    }
  }
})

test('freestyle requires an action and banks only one completed trick per marked ramp',()=>{
  const [quiet]=ride(styleEvents[0],0)
  assert.equal(grade(styleEvents[0],quiet),0)
  const r=new Race()
  function land(lip,stunt=1,spin=1,landing=1) {
    Object.assign(r,{trickLip:lip,stunt,spin,landing})
    bankTrick(r)
  }
  land(-1)
  land(0,2,.82)
  land(0,2,1,.11)
  assert.equal(r.points,0)
  land(0)
  land(0)
  assert.equal(r.points,140)
  land(1,-2)
  assert.equal(r.points,140+280+50)
  interrupt(r)
  land(2,1)
  assert.equal(r.tricks,2)
  r.interrupted=false
  land(3,-1)
  assert.equal(r.points,140+280+50+140)
})

test('late rotation creates a rough landing and costs momentum, untouched riding remains unchanged',()=>{
  function run(request,bike=buildBike()){
    let problem=0
    const r=new Race(name=>{if(name==='bailed')problem++},{bike})
    r.start()
    r.advance(.1,{jump:true})
    for(let i=0;i<600&&!r.grounded;i++) r.advance(1/120,{trick:i===22?request:0})
    assert.ok(r.grounded)
    return [r,problem]
  }
  const [spin,fail]=run(2),[none]=run(0)
  assert.equal(fail,1)
  assert.ok(spin.speed<none.speed&&spin.stun>0&&spin.cleanLandings===0)
  assert.equal(run(2,null)[1],0)
})

test('rotation direction and phase round trip through stored replays with the same frame stride',()=>{
  const r=new Race(),record=recorder()
  r.start()
  record.add(r)
  const ids=[1,-1,2,-2]
  r.grounded=false
  for(const stunt of ids)for(const spin of [.1,.5,.9,1]){
    r.elapsed+=.1
    Object.assign(r,{stunt,spin})
    record.add(r)
  }
  const tape=record.finish()
  assert.equal(tape.data.byteLength,17*48)
  const replay=Replay.decode(tape.encode())
  for(const [i,id] of ids.entries()){
    const pose=replay.sample(i*.4+.25)
    assert.equal(pose.stunt,id)
    assert.ok(Math.abs(pose.spin-.7)<.001)
    assert.equal(trickPose(pose).trick,['whip','cutback','spin','reverse'][i])
  }
})

test('higher freestyle points beat faster times, ties use total time, and imports preserve rankings',()=>{
  const cache=new Map()
  const storage={setItem:(k,v)=>cache.set(k,v),getItem:k=>cache.get(k),removeItem:k=>cache.delete(k)}
  const p=createProfile(storage)
  const event=styleEvents[0],id=recordKey(event,'standard')
  const [low,a]=ride(event,1)
  const [high,b]=ride(event,2)
  high.penalty=60
  assert.ok(low.total<high.total&&low.points<high.points)
  p.finish(event,low,a)
  p.finish(event,high,b)
  assert.equal(p.data.boards[id][0].points,high.points)
  const [tie,c]=ride(event,2)
  p.finish(event,tie,c)
  assert.equal(p.data.boards[id][0].time,tie.total)
  const reloaded=createProfile(storage)
  reloaded.importData(JSON.stringify(p.data))
  assert.deepEqual(reloaded.data.boards,p.data.boards)
  assert.equal(styleDone(reloaded.data),1)
  assert.equal(starCount(reloaded.data),0)
  assert.equal(reloaded.ghost(id).duration,c.duration)
})
