import test from 'node:test'
import assert from 'node:assert/strict'
import {Race,STEP} from '../src/sim/race.js'
import {planRace,classification,champion,onRoad,racing,timeAt,lineAt,tactics} from '../src/sim/field.js'
import {collect,itemsFor} from '../src/sim/course-items.js'
import {displayPose} from '../src/sim/display-pose.js'
import {passingLines} from '../src/render/peloton.js'
import {buildBike,paints} from '../src/game/garage.js'
import {createProfile} from '../src/game/profile.js'
import {career,challenges,cupEvent,dailyEvent,grade,recordKey,singleEvent,trailFor} from '../src/game/events.js'
import {readLeague,mergeLeague,wallet,cupTable,refreshTasks,newCup} from '../src/game/league.js'
import {recorder,Replay} from '../src/game/replay.js'
import {routes} from '../src/world/routes.js'
import {rideLine} from '../scripts/line-check.mjs'

const memory=()=>{
  const data=new Map()
  return {getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)}
}
function ride(event,style='sprint',seed=0,tactic=0){
  const course=trailFor(event)
  const events=[],plan=planRace(event,course,seed,tactic),record=recorder()
  const r=new Race(name=>events.push(name),{course,bike:buildBike(),weather:event.weather,plan})
  r.start()
  record.add(r)
  while(r.active&&r.elapsed<200){
    const input=style==='idle'?{}:style==='straight'?{pedal:1}:rideLine(r,true,event.rule)
    if(style==='sprint'&&r.pack.energy>=50&&r.pack.stamina>22&&!r.pack.sprint&&r.grounded)input.sprint=true
    r.advance(1/30,input)
    record.add(r,!r.active)
  }
  assert.equal(r.finished,true)
  assert.equal(events.filter(n=>n==='finish').length,1)
  return [r,record.finish(),events]
}

test('16 mountains support a complete grid with independent clocks, six safe eliminations and reachable lanes',()=>{
  for(const [index,route] of routes.entries()){
    const e=singleEvent(index,'knockout'),c=trailFor(e)
    const plan=planRace(e,c)
    const {cuts,entries,layout}=plan
    assert.equal(cuts.length,6)
    assert.equal(layout.sprints.length,0)
    assert.equal(entries.length,7)
    assert.equal(new Set(entries.map(x=>x.color)).size,7)
    assert.equal(onRoad(c,plan,0).length,7)
    assert.equal(layout.hurdles.length,3,route.id)
    assert.equal(layout.stations.length,2,route.id)
    assert.equal(layout.items.filter(o=>o.type==='crest').length,3,route.id)
    for(const [i,s] of cuts.entries()){
      assert.ok(s>(cuts[i-1]||c.START)+50&&s<c.FINISH)
      assert.ok(!c.bridgeAt(s)&&!c.forkAt(s))
      assert.ok(c.JUMPS.every(j=>s<=j-7||s>=j+39))
      assert.ok([...layout.stations,...layout.hurdles].every(o=>Math.abs(o.s-s)>=18))
    }
    for(const item of layout.items){
      assert.ok(Math.abs(item.u)<c.widthAt(item.s))
      assert.ok(c.START<item.s&&item.s<c.FINISH)
    }
    for(const entry of entries){
      assert.ok(entry.table.every((v,k)=>Number.isFinite(v)&&(!k||v>entry.table[k-1])),route.id)
      assert.ok(entry.line.every(Number.isFinite))
      assert.equal(timeAt(c,entry,c.FINISH),entry.finish)
      assert.equal(lineAt(c,entry,c.START),entry.line[0])
    }
    const boss=planRace(singleEvent(index,'duel'),c).entries
    assert.equal(boss.length,1)
    assert.equal(boss[0].id,champion(route.world))
  }
})

test('career, specials and daily grids leave practice, solo, expedition and garage rides alone',()=>{
  for(const e of [...career,...challenges]){
    assert.ok(racing(e))
    const c=trailFor(e),layout=itemsFor(c)
    assert.ok(layout.items.length>0&&layout.stations.length>=1&&layout.hurdles.length>=1,e.key)
    assert.ok(layout.sprints.length>=1)
    if(e.rule==='chase')assert.equal(planRace(e,c).entries[0].finish,e.limit)
  }
  for(const mode of ['free','trial','style','classic','practice','expedition']){
    assert.equal(planRace({mode}),null)
  }
  assert.equal(planRace({...career[0],fitting:true}),null)
  for(const date of [1,2,3,4,15,19,28]){
    const e=dailyEvent(new Date(2027,0,date)),c=trailFor(e)
    const a=planRace(e,c,42),b=planRace(e,c,99)
    assert.deepEqual(a.entries,b.entries)
    assert.ok(a.entries.every(x=>x.finish>0&&Number.isFinite(x.finish)))
  }
  const event=singleEvent(3,'race'),c=trailFor(event)
  const a=planRace(event,c,22)
  assert.deepEqual(a.entries,planRace(event,c,22).entries)
  assert.notDeepEqual(a.entries[0].table,planRace(event,c,23).entries[0].table)
})

test('racing line, sprint timing, and penalties produce distinct road, podium and losing results',()=>{
  const event=career[0]
  const [straight]=ride(event,'straight'),[smooth]=ride(event,'line'),[r,tape,events]=ride(event)
  const player=classification(r),ordinary=classification(smooth),slow=classification(straight)
  assert.equal(player.place,1)
  assert.ok(ordinary.place<=3&&ordinary.place>1)
  assert.ok(slow.place>3&&slow.place>slow.roadPlace)
  for(const race of [straight,smooth,r]){
    assert.equal(classification(race).roadPlace,race.pack.place)
    assert.equal(classification(race).average,race.distance*3.6/race.elapsed)
    assert.equal(classification(race).rows.length,8)
  }
  assert.ok(r.total<smooth.total&&r.pack.bursts>=1&&r.pack.draftTime>0)
  assert.ok(events.includes('pickup')&&events.includes('pass')&&events.includes('burst'))
  assert.equal(r.pack.passed.size,7)
  assert.ok(r.pack.intermediate>0)
  assert.equal(tape.field.seed,0)
  assert.ok(tape.moments.length>1)
  assert.equal(tape.moments.at(-1).end,tape.duration)
  assert.ok(tape.moments.every((m,i)=>m.start>=0&&m.end>m.start&&(!i||m.start>tape.moments[i-1].end)))
  const loaded=Replay.decode(tape.encode()).attach(JSON.parse(JSON.stringify(tape.field)))
  assert.deepEqual(loaded.taken,r.pack.taken)
  assert.deepEqual(loaded.moments,tape.moments)
  assert.ok(loaded.effort(tape.field.bursts[0]+.2)>.5)
  assert.equal(loaded.effort(0),0)
})

test('a bunch can pass three abreast without snapping across the player or leaving the bridge',()=>{
  const c={widthAt:()=>4,bridgeAt:s=>s>=30,splitAt:()=>0}
  const player={s:0,at:0}
  const rows=[-1.35,1.26,.99].map((u,id)=>({entry:{id},s:0,u}))
  const team=rows.map(()=>({}))
  for(let f=0;f<100;f++){
    player.s=f*.31
    for(const r of rows)r.s=player.s
    const lanes=passingLines(c,rows,team,player,1/30)
    for(const [i,lane] of lanes.entries()){
      if(f>0)assert.ok(Math.abs(lane.at-team[i].at)<.22)
      if(f<60)assert.ok([player,...lanes].every(b=>b===lane||Math.abs(b.at-lane.at)>.97))
      if(lane.s>=30)assert.ok(Math.abs(lane.at)<=2.03)
      team[i]=lane
    }
  }
  assert.equal(player.at,0)
  const alone=passingLines(c,rows.slice(0,1),team,{s:45,at:0},-.1)
  assert.equal(alone[0].at,rows[0].u)
})

test('a station grants one reward on a swept pass, even after a rewind or a second lane',()=>{
  const e=career[0],course=trailFor(e),plan=planRace(e,course)
  for(const [u,kind] of [[-2.05,'water'],[-1.024,'bolt'],[0,'bolt'],[1.026,'prize'],[2.05,'prize']]){
    const r=new Race(()=>{},{course,plan}),b=r.pack
    const s=plan.layout.stations[0].s
    r.start()
    const pack=r.pack
    pack.stamina=40
    pack.nextItem=pack.layout.items.findIndex(o=>o.s>=s)
    r.s=s+.2
    r.u=u
    collect(r,pack,s-.2,u)
    assert.equal(pack.lastItem.type,kind)
    assert.equal(pack.stationChoice[0],pack.lastItem.id)
    assert.equal(pack.coins,kind==='prize'?25:0)
    assert.equal(pack.energy,kind==='bolt'?80:35)
    assert.equal(pack.stamina,kind==='water'?78:40)
    r.u=-u
    collect(r,pack,s-.3,-u)
    assert.equal(pack.taken.size,1)
    assert.equal(pack.supplies,1)
    assert.notEqual(b,pack)
  }
})

test('jumping a log grants a single clean bonus, clipping it slows the bike and cancels a sprint',()=>{
  const e=career[0],course=trailFor(e),plan=planRace(e,course)
  const r=new Race(()=>{},{course,plan})
  r.start()
  const b=r.pack,o=plan.layout.hurdles[0]
  r.s=o.s+.1
  r.u=o.side*1.7
  r.air=.8
  collect(r,b,o.s-.1,r.u)
  const score=b.skillPoints
  assert.ok(score>0)
  collect(r,b,o.s-.1,r.u)
  assert.equal(b.skillPoints,score)
  r.air=0
  b.sprint=1.7
  const speed=r.speed
  collect(r,b,o.s-.1,r.u)
  assert.ok(r.speed<speed&&b.stamina<100&&r.stun>0)
  assert.equal(b.logHits,1)
  assert.equal(b.sprint,0)
  assert.equal(b.combo,0)
})

test('energy requires 50 points, one press spends it once, and three riders trade sprint time for stamina',()=>{
  const e=career[0],course=trailFor(e)
  const results=tactics.map((tactic,index)=>{
    const plan=planRace(e,course,0,index)
    const r=new Race(()=>{},{course,plan,bike:buildBike()})
    r.start()
    const b=r.pack
    b.fire(r)
    assert.equal(b.bursts,0)
    b.skill(16,r,'过门')
    assert.equal(b.energy,51)
    r.advance(STEP,{sprint:true,pedal:1})
    assert.equal(b.bursts,1)
    assert.ok(Math.abs(b.sprint-tactic.duration+STEP)<1e-8)
    for(let i=0;i<120;i++)r.advance(STEP,{sprint:true,pedal:1})
    assert.equal(b.bursts,1)
    const stamina=b.stamina
    b.stamina=9
    b.energy=100
    b.sprint=0
    b.fire(r)
    assert.equal(b.bursts,1)
    for(let i=0;i<30;i++)r.advance(STEP,{})
    assert.ok(b.stamina>9)
    return stamina
  })
  assert.ok(results[1]>results[0]&&results[0]>results[2])
})

test('uneven display timing, prediction and pauses do not duplicate pickups, skills, bursts or push AI clocks',()=>{
  const e=career[0],course=trailFor(e),plan=planRace(e,course,12)
  function simulate(steps){
    const r=new Race(()=>{},{course,plan,bike:buildBike()}),display=displayPose()
    r.start()
    let i=0
    while(r.active&&i<10000){
      const dt=steps[i++%steps.length]
      const input={pedal:1}
      const elapsed=r.advance(dt,input)
      display.sample(r,elapsed,input)
      if(i===50){
        r.pause()
        const t=r.elapsed
        r.advance(.18,{sprint:true})
        assert.equal(t,r.elapsed)
        r.resume()
      }
    }
    const b=r.pack
    return [r.total,r.s,r.u,b.coins,b.passed,b.taken,b.place,b.energy,b.stamina,b.draftTime,b.lines,classification(r)]
  }
  assert.deepEqual(simulate([STEP]),simulate([1/47,1/30,1/81,1/240,.062]))
})

test('knockout retires the slowest at each cut, awards no hidden splits, and handles a finish before the rest of the field',()=>{
  const e=singleEvent(0,'knockout')
  const [slow,tape]=ride(e,'idle')
  assert.ok(slow.eliminated)
  assert.equal(classification(slow).place,9-slow.pack.out.size)
  assert.equal(grade(e,slow),0)
  assert.equal(slow.pack.intermediate,0)
  assert.equal(slow.pack.lines.length,0)
  assert.equal(slow.pack.out.get(7),slow.elapsed)
  const p=createProfile(memory())
  const result=p.finish(e,slow,tape)
  assert.ok(!result.best&&!p.data.boards[recordKey(e,'standard')])
  assert.equal(result.purse.award,0)
  const [fast,replay]=ride(e)
  assert.ok(!fast.eliminated)
  assert.equal(fast.pack.out.size,6)
  assert.deepEqual(replay.out,fast.pack.out)
  assert.ok(classification(fast).place<=2)
  const c=trailFor(e),plan=planRace(e,c)
  // Synthetic field clocks cover a player who finished far ahead of all
  // opponents, including the ones not yet at the last cutoff.
  for(const ai of plan.entries){
    ai.table=ai.table.map(t=>t*2)
    ai.finish=ai.table.at(-1)
  }
  const r=new Race(()=>{},{course:c,plan,bike:buildBike()})
  r.start()
  while(r.active&&r.elapsed<180)r.advance(.025,rideLine(r))
  assert.equal(r.pack.out.size,6)
  assert.ok(Math.max(...r.pack.out.values())>r.elapsed)
  assert.equal(classification(r).place,1)
})

test('coins, purchases, records and tactics persist; replay and importing an old save cannot pay twice',()=>{
  const store=memory(),p=createProfile(store),e=career[0]
  assert.equal(p.purchase('paint',7),false)
  const [r,t]=ride(e)
  const result=p.finish(e,r,t),id=recordKey(e,'standard')
  const old=JSON.stringify(p.data)
  assert.equal(wallet(p.data),result.purse.total)
  assert.equal(p.data.boards[id][0].place,result.classification.place)
  assert.equal(p.data.boards[id][0].average,result.classification.average)
  p.finish(e,r,t)
  p.finish(e,r,Replay.decode(t.encode()))
  assert.equal(JSON.stringify(p.data),old)
  assert.ok(p.purchase('paint',7))
  assert.equal(p.purchase('paint',7),false)
  const balance=result.purse.total-paints[7].price
  assert.equal(wallet(p.data),balance)
  p.tactic(2)
  const restored=createProfile(store)
  assert.equal(restored.data.league.tactic,2)
  assert.equal(restored.data.setups.trail.paint,7)
  assert.deepEqual(restored.recording(id).tape.field,t.field)
  restored.importData(old)
  restored.importData(old)
  assert.equal(wallet(restored.data),balance)
  assert.deepEqual(restored.data.league.owned,['bay'])
  assert.equal(restored.data.league.wins,1)
  restored.equip('enduro',{paint:7,kit:7})
  assert.equal(restored.data.setups.enduro.paint,7)
  assert.equal(restored.data.setups.enduro.kit,0)
  const v1=JSON.parse(old)
  delete v1.league
  store.setItem('cloudbreak.tour.v1',JSON.stringify(v1))
  const migrated=createProfile(store)
  assert.equal(wallet(migrated.data),0)
  assert.equal(migrated.data.stats.rides,1)
  assert.equal(migrated.data.league.tactic,0)
})

test('cup continues after reload, scores 98 points per round, and stale races cannot settle again',()=>{
  const store=memory()
  let p=createProfile(store)
  const cup=p.beginCup(0)
  assert.equal(cup.leg,0)
  for(let i=0;i<4;i++){
    const event=cupEvent(p.data.league.cup)
    const [r,t]=ride(event,'sprint',37)
    const result=p.finish(event,r,t)
    assert.equal(result.cup.leg,i+1)
    assert.equal(p.data.league.cup.points.reduce((a,b)=>a+b),98*(i+1))
    const saved=structuredClone(p.data)
    p=createProfile(store)
    assert.deepEqual(p.data,saved)
    p.finish(event,r,t)
    assert.deepEqual(p.data,saved)
  }
  assert.equal(cupEvent(p.data.league.cup),null)
  const table=cupTable({points:[30,36,11,36,8,9,18,36],times:[80,94,92,91,91,77,92,90]})
  assert.deepEqual(table.slice(0,3).map(x=>x.id),[7,3,1])
  const early=newCup(0),late={...early,leg:2}
  assert.equal(mergeLeague(readLeague({cup:early}),readLeague({cup:late})).cup.leg,2)
})

test('daily progress resets on a new calendar day; weekly progress resets on Monday, never per launch',()=>{
  const league=readLeague()
  refreshTasks(league,new Date(2027,0,2,18))
  league.day.pass=9
  league.week.wins=4
  refreshTasks(league,new Date(2027,0,2,23))
  assert.equal(league.day.pass,9)
  refreshTasks(league,new Date(2027,0,3))
  assert.equal(league.day.pass,0)
  assert.equal(league.week.wins,4)
  refreshTasks(league,new Date(2027,0,4))
  assert.equal(league.week.wins,0)
})
