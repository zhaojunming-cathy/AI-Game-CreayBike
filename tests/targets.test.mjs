import test from 'node:test'
import assert from 'node:assert/strict'
import {Race,STEP} from '../src/sim/race.js'
import {buildBike} from '../src/game/garage.js'
import {PRECISION_RADIUS} from '../src/world/trail-model.js'
import {career,challenges,trailFor,grade,goal,goalMet,practiceEvent,singleEvent} from '../src/game/events.js'
import {runLine} from '../scripts/line-check.mjs'
import {weakest} from '../src/ui/results.js'

test('each full-length challenge has a distinct weather, objective, or cutoff on its trail',()=>{
  const seen=new Set()
  for(const e of [...career.filter(e=>e.slot===2),...challenges]){
    const c=trailFor(e),target=goal(e,c)
    const signature=[e.route.id,e.weather,target.description,e.gold,e.limit].join('/')
    assert.ok(!seen.has(signature),e.key)
    seen.add(signature)
    if(e.mode!=='challenge')continue
    if(e.rule==='night'){
      assert.equal(target.field,'bestStreak')
      const r={bestStreak:target.count-1,cleared:c.GATES.length-1}
      assert.ok(!goalMet(target,r))
      r.bestStreak++
      assert.ok(goalMet(target,r))
      r.cleared=target.secondary.count-1
      assert.ok(!goalMet(target,r))
    }
    if(e.rule==='jump'){
      assert.ok(target.count>c.JUMPS.length/2&&target.count<=c.JUMPS.length)
      assert.ok(target.secondary.count>=c.GATES.length/2)
    }
  }
})

test('coasting teaches the first jump but cannot complete the technical heats',()=>{
  for(const event of [...career,...challenges]){
    const course=trailFor(event),bike=buildBike()
    const r=new Race(()=>{},{course,bike,weather:event.weather})
    r.start()
    while(r.active&&r.elapsed<240)r.advance(1/20)
    assert.ok(r.finished,event.key)
    if(event.order===0)assert.ok(grade(event,r)>0)
    else assert.equal(grade(event,r),0,event.key)
  }
})

test('only a rider-initiated clean takeoff and landing satisfies the active landing objective',()=>{
  for(const e of career.filter(e=>e.rule==='land')){
    const c=trailFor(e)
    const guided=runLine(c,{weather:e.weather})
    assert.ok(guided.jumps>0)
    assert.equal(guided.launches,0)
    assert.equal(guided.cleanLaunches,0)
    assert.equal(grade(e,guided),0)
    const jumped=runLine(c,{weather:e.weather,rule:'land'})
    assert.ok(jumped.cleanLaunches>0&&jumped.cleanLaunches<=jumped.cleanLandings)
    assert.equal(grade(e,jumped),3)
    jumped.start()
    assert.equal(jumped.cleanLaunches,0)
  }
})

test('a precision corridor is centred inside its normal gate and follows the selected training gate',()=>{
  for(const e of career.filter(e=>e.rule==='precision')){
    const c=trailFor(e),target=goal(e,c)
    assert.ok(c.precision)
    assert.ok(!trailFor(singleEvent(e.index)).precision)
    assert.ok(target.count>=1&&target.count<=c.GATES.length)
    for(const [i,g] of c.gateData.entries()) {
      assert.ok(g.radius>PRECISION_RADIUS)
      assert.ok(!c.bridgeAt(g.s))
      const practice=trailFor(practiceEvent(e,c,i))
      assert.ok(practice.precision)
      assert.equal(practice.GATES.length,1)
      const r=new Race(()=>{},{course:practice,bike:buildBike(),weather:e.weather})
      for(const deviation of [-.8,-.6,.6,.8,g.radius+.02]){
        r.start()
        r.s=g.s-.023
        r.u=g.u+deviation
        r.height=c.ground(r.s,r.u)
        r.advance(STEP)
        const central=Math.abs(deviation)<=PRECISION_RADIUS
        assert.equal(r.splits.length,1)
        assert.equal(r.precise,Number(central))
        assert.equal(r.splits[0].precise,central)
        assert.equal(r.cleared,Number(Math.abs(deviation)<g.radius))
        if(r.cleared)assert.equal(r.penalty,0)
      }
    }
  }
})

test('coaching points to an off-centre pass in a precision heat, with missed gates first',()=>{
  const r={course:{precision:true},splits:[{time:9,pass:true,precise:true},{time:17,pass:true,precise:false}]}
  assert.equal(weakest(r).index,1)
  r.splits.push({time:25,pass:false,precise:false})
  assert.equal(weakest(r).index,2)
})
