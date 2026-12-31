import test from 'node:test'
import assert from 'node:assert/strict'
import {Race} from '../src/sim/race.js'
import {displayPose} from '../src/sim/display-pose.js'
import {analog} from '../src/sim/gamepad.js'
import {routes,wildRoute} from '../src/world/routes.js'
import {classic,makeTrail,segment,surfaces} from '../src/world/trail-model.js'
import {bikes,parts,buildBike,normalizeSetup,stock} from '../src/game/garage.js'
import {career,challenges,dailyEvent,expeditionEvent,goal,grade,goalMet,recordKey,singleEvent,practiceEvent,trailFor,rivalPosition} from '../src/game/events.js'
import {runLine} from '../scripts/line-check.mjs'
import {splitTable,weakest} from '../src/ui/results.js'
import {rivalPace,rivalTime} from '../src/sim/rival.js'

const all=[...career,...challenges]
test('all 16 authored routes have distinct rideable geography, markers and terrain',()=>{
  assert.equal(routes.length,16)
  assert.equal(new Set(routes.map(r=>r.id)).size,16)
  const topography=new Set(),surfaceTypes=new Set()
  for(const route of routes){
    const trail=makeTrail(route)
    assert.equal(trail.START,0)
    assert.equal(trail.FINISH,route.length)
    assert.ok(trail.LENGTH>route.length)
    assert.ok(trail.gateData.length>=7,route.id)
    assert.ok(trail.JUMPS.length>=4,route.id)
    assert.ok(Math.abs(trail.baseY(0)-trail.baseY(route.length)-route.drop)<2,route.id)
    const slopes=[]
    for(let s=0;s<trail.FINISH;s+=3) {
      const y=trail.ground(s)
      assert.ok(Number.isFinite(y)&&trail.metres(s+1)>trail.metres(s),route.id)
      assert.ok(Number.isFinite(trail.bend(s,9.5))&&trail.widthAt(s)>1.8)
      surfaceTypes.add(trail.surfaceAt(s))
      surfaceTypes.add(trail.surfaceAt(s,-2.7))
      slopes.push(Math.round(trail.trackX(s)))
    }
    topography.add(slopes.join('/'))
    for(const [i,g] of trail.gateData.entries()) {
      assert.equal(g.index,i)
      assert.equal(g.s,trail.GATES[i])
      assert.ok(g.s>(trail.GATES[i-1]||0)&&g.s<trail.FINISH)
      assert.ok(g.radius>.9&&Math.abs(g.u)<trail.widthAt(g.s))
    }
    for(const f of trail.forks){
      assert.equal(trail.rockData[f.rockId].s,f.s)
      assert.ok(trail.safeLine(f.s)*f.side< -2)
      assert.ok(trail.widthAt(f.s)>trail.splitAt(f.s)+1.5)
      assert.equal(trail.splitAt(f.start),0)
      assert.equal(trail.splitAt(f.end),0)
    }
    for(const b of trail.bridges) {
      const s=(b.start+b.end)*.5
      assert.equal(trail.surfaceAt(s),'wood')
      assert.equal(trail.ground(s,1.42),trail.ground(s,-1.42))
    }
  }
  assert.equal(topography.size,routes.length)
  assert.deepEqual([...surfaceTypes].sort(),Object.keys(surfaces).sort())
})

test('events and practice segments use local gates and 3D metres',()=>{
  assert.equal(career.length,48)
  assert.equal(challenges.length,32)
  assert.equal(new Set(all.map(e=>e.key)).size,80)
  assert.equal(makeTrail(routes[0]),classic)
  assert.throws(()=>segment(classic,-1,25),RangeError)
  for(const e of all) {
    const c=trailFor(e)
    const r=new Race(()=>{},{course:c})
    assert.equal(r.distance,0)
    assert.equal(r.fraction,0)
    assert.ok(c.GATES.length>0,e.title)
    for(const [i,g] of c.gateData.entries()){
      assert.equal(g.index,i)
      assert.ok(g.s>e.start&&g.s<e.end)
      const p=practiceEvent(e,c,i),section=trailFor(p)
      assert.ok(p.start>=e.start&&p.end<=e.end)
      assert.deepEqual(section.GATES,[g.s])
      assert.ok(g.s-p.start>=30)
      const f=section.forkAt(p.start)
      assert.ok(!f||Math.abs(p.start-f.s)>=25)
      assert.ok(!section.rockData.some(o=>o.s>p.start-3&&o.s<p.start+16&&Math.abs(o.u)<o.r+.55))
      assert.ok(section.LENGTH<=c.LENGTH)
    }
    r.s=e.end
    assert.equal(r.fraction,1)
  }
})

test('all 80 objectives and top marks are achievable with normal inputs',()=>{
  for(const e of all) {
    const c=trailFor(e),target=goal(e,c)
    assert.ok(!target.field || target.max!=null || target.count>0,e.title)
    const r=runLine(c,{rule:e.rule,weather:e.weather},e.rule!=='outer')
    assert.ok(r.finished,e.title)
    assert.ok(goalMet(target,r),e.title)
    assert.equal(grade(e,r),3,e.title+' · '+target.description+' '+r.total)
    assert.equal(r.penalty,0)
    assert.equal(r.splits.length,c.GATES.length)
    assert.equal(r.cleared,c.GATES.length)
    assert.ok(!r.splits.some((s,i)=>s.time<=(r.splits[i-1]?.time??0)))
    if(target.secondary){
      r.cleared=target.secondary.count-1
      assert.equal(grade(e,r),0,e.title)
      r.cleared=c.GATES.length
    }
    if(target.limit)r.penalty=target.limit+1
    else if(target.field)r[target.field]=target.max!=null?target.max+1:target.count-1
    if(target.field||target.limit)assert.equal(grade(e,r),0,e.title)
    r.finished=false
    assert.equal(grade(e,r),0)
  }
})

test('all bikes ride all four regions and require different inputs and times',()=>{
  const times=new Set()
  for(const bike of bikes){
    const equipment=buildBike(bike.id)
    for(const i of [0,5,10,15]){
      const c=makeTrail(routes[i])
      const r=runLine(c,{bike:equipment})
      assert.ok(r.finished&&r.total<180)
      if(!i)times.add(r.total)
      assert.ok(r.peak<=equipment.top+.00001)
    }
  }
  assert.equal(times.size,bikes.length)
})

test('wheelsets, brakes, suspension, tyres and expedition bonuses affect handling',()=>{
  const initial=buildBike('trail')
  for(const [k,part] of Object.entries(parts)){
    for(let i=1;i<part.options.length;i++)assert.notDeepEqual(buildBike('trail',{[k]:i}),initial)
  }
  assert.ok(buildBike('trail',stock,'drive').drive>initial.drive)
  assert.ok(buildBike('trail',stock,'travel').travel>initial.travel)
  assert.ok(buildBike('trail',stock,'grip').grip>initial.grip)
  const rigs=[{},{brakes:1},{suspension:2},{wheels:1},{tires:3}]
  const results=rigs.map(setup=>{
    const r=new Race(()=>{},{course:classic,bike:buildBike('trail',setup)})
    r.start()
    r.advance(.225,{pedal:1,steer:.42})
    r.advance(.15,{brake:.5})
    r.advance(.08,{jump:true})
    return [r.speed,r.lean,r.vy]
  })
  assert.ok(results[1][0]<results[0][0])
  assert.ok(results[2][2]>results[0][2])
  assert.notEqual(results[3][1],results[0][1])
  assert.ok(results[4][0]<results[0][0])
  assert.deepEqual(normalizeSetup({paint:6,kit:4,tires:-1,brakes:.9,bogus:true},0),stock)
  assert.equal(normalizeSetup({paint:6},72).paint,6)
})

test('only correctly timed takeoffs count and preloading increases lift',()=>{
  const c=makeTrail(routes[1])
  function trial(offset,pump){
    const r=new Race(()=>{},{course:c,bike:buildBike()})
    r.start()
    r.s=c.JUMPS[0]-offset
    r.charge=pump?1:0
    r.height=c.ground(r.s)
    r.advance(1/120,{pump,jump:true})
    return r
  }
  const pop=trial(2,false),charged=trial(2,true),early=trial(14,true)
  assert.equal(pop.lipJumps,1)
  assert.equal(early.launches,1)
  assert.equal(early.lipJumps,0)
  assert.ok(charged.vy>pop.vy+2)
  assert.equal(charged.charge,0)
  charged.advance(.21,{jump:true,trim:1})
  assert.equal(charged.launches,1)
  assert.ok(charged.balance>.5)
})

test('both fork lines work, the divider is solid and a retry cannot duplicate a bonus',()=>{
  const c=makeTrail(routes[1])
  const inside=runLine(c),outside=runLine(c,{},false)
  assert.equal(inside.fastLines,c.forks.length)
  assert.equal(outside.outerLines,c.forks.length)
  assert.ok(inside.total<outside.total)
  const f=c.forks[0]
  const r=new Race(()=>{},{course:c,bike:buildBike()})
  r.start()
  r.s=f.s-.2
  r.height=c.ground(r.s)
  r.advance(.05,{})
  assert.equal(r.hits,1)
  assert.equal(r.fastLines,0)
  assert.equal(r.forkIndex,1)
  r.crash()
  for(let i=0;i<5;i++)r.advance(.24,{})
  assert.equal(r.mode,'ride')
  assert.equal(r.forkIndex,1)
})

test('free mode does not generate penalties when leaving the edge',()=>{
  const r=new Race(()=>{},{free:true,bike:buildBike()})
  r.start()
  r.crash()
  assert.equal(r.penalty,0)
  assert.equal(r.crashes,1)
  assert.equal(grade(singleEvent(0,'free'),r),0)
  r.pause()
  const before=r.elapsed
  r.advance(.15)
  assert.equal(r.elapsed,before)
})

test('display prediction cannot debit a rescue or pass a gate on behalf of a rider',()=>{
  const emits=[]
  const c=trailFor(career[13])
  const r=new Race(name=>emits.push(name),{course:c,bike:buildBike(),lives:1})
  const display=displayPose()
  r.start()
  r.s=c.GATES[0]-.01
  r.height=c.ground(r.s)
  display.sample(r,r.advance(1/240),{})
  assert.deepEqual(emits,['start'])
  assert.equal(r.splits.length,0)
  assert.equal(r.gate,0)
  r.advance(1/120,{})
  assert.equal(r.splits.length,1)
  r.crash()
  for(let i=0;i<6;i++)r.advance(.23)
  assert.equal(r.mode,'finish')
  assert.ok(r.eliminated)
  assert.equal(emits.filter(v=>v==='finish').length,1)
})

test('daily and expedition trails are stable for a seed, with distinct risk and dates',()=>{
  const a=dailyEvent(new Date(2026,11,30,1)),b=dailyEvent(new Date(2026,11,30,23,59))
  assert.deepEqual(a,b)
  assert.notEqual(a.key,dailyEvent(new Date(2026,11,31)).key)
  const run={seed:9667,leg:2,lives:3}
  assert.notEqual(expeditionEvent(run,1).key,expeditionEvent(run,0).key)
  assert.notEqual(recordKey(a,'easy'),recordKey(a,'pro'))
  for(let i=0;i<16;i++){
    const route=wildRoute(11213+i,i%4,Number(i>=8))
    const c=makeTrail(route)
    const r=runLine(c)
    assert.ok(r.finished&&r.crashes<2,route.id)
    assert.ok(c.forks.length>0&&c.JUMPS.length>0)
  }
})

test('chase pace covers the whole route and the cutoff includes penalties',()=>{
  const event=career.at(-1),c=trailFor(event)
  let at=c.START
  for(let i=0;i<=event.limit;i++){
    const s=rivalPosition(event,c,i)
    assert.ok(s>=at&&s<=c.FINISH)
    at=s
  }
  assert.ok(c.FINISH-at<.04)
  const r=runLine(c)
  r.penalty=event.limit-r.elapsed+1
  assert.equal(grade(event,r),0)
})

test('rivals clear each chase under their own controls and invert position to time',()=>{
  for (const e of all.filter(o=>o.rule==='chase')) {
    const c=trailFor(e),pace=rivalPace(e,c)
    assert.equal(pace.crashes,0)
    assert.ok(pace.reference>0&&pace.reference<e.limit)
    assert.equal(rivalPace(e,c),pace)
    assert.equal(rivalTime(e,c,c.FINISH),e.limit)
    assert.equal(rivalPosition(e,c,e.limit+1),c.FINISH)
    for(let t=0;t<e.limit;t+=.24) {
      const position=rivalPosition(e,c,t)
      assert.ok(position>=c.START&&position<c.FINISH)
      assert.ok(Math.abs(rivalTime(e,c,position)-t)<.00001)
    }
  }
})

test('split reports compare each sector including the finish, never cumulative losses',()=>{
  const r={splits:[{time:12,pass:true},{time:19,pass:false},{time:30,pass:true}],total:31}
  const table=splitTable(r,{splits:[14,19,26],time:30})
  assert.deepEqual(table.map(s=>s.duration),[12,7,11,1])
  assert.deepEqual(table.map(s=>s.delta),[-2,2,4,-3])
  assert.equal(table[1].pass,false)
  assert.equal(table[3].gate,null)
  assert.ok(splitTable(r).every(s=>s.delta===null))
  assert.ok(splitTable(r,{splits:[12,17],time:25}).every(s=>s.delta===null))
  assert.equal(splitTable({...r,eliminated:true}).length,3)
})

test('training selects a missed gate before the largest time loss',()=>{
  const r={splits:[{time:12,pass:true},{time:19,pass:true},{time:30,pass:false}]}
  assert.equal(weakest(r,{splits:[9,18,27]}).index,2)
  r.splits.at(-1).pass=true
  assert.equal(weakest(r,{splits:[11,18,25]}).index,2)
  assert.equal(weakest(r,{splits:[8,18,29]}).index,0)
})

test('a standard gamepad has a dead zone, analog triggers, rear brake and air trim',()=>{
  const pad={axes:[.11,0,0,-.93],buttons:Array.from({length:16},()=>({value:0}))}
  pad.buttons[6].value=.55
  pad.buttons[7].value=.73
  pad.buttons[5].value=1
  pad.buttons[1].value=1
  const result=analog(pad)
  assert.equal(result.steer,0)
  assert.equal(result.pedal,.73)
  assert.equal(result.brake,.55)
  assert.equal(result.rear,1)
  assert.ok(result.pump&&result.trim<-.9)
  pad.axes[0]=1
  assert.equal(analog(pad).steer,1)
})
