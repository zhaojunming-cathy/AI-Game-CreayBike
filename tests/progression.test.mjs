import test from 'node:test'
import assert from 'node:assert/strict'
import {createProfile,starCount,careerDone,challengeDone,achievements,unlocked,nextEvent} from '../src/game/profile.js'
import {buildBike} from '../src/game/garage.js'
import {Replay,recorder} from '../src/game/replay.js'
import {career,challenges,singleEvent,practiceEvent,trailFor,recordKey,expeditionEvent} from '../src/game/events.js'
import {Race} from '../src/sim/race.js'
import {rideLine} from '../scripts/line-check.mjs'

const main='cloudbreak.tour.v1',ghost='cloudbreak.ghost.v1.'
function memory(){
  const data=new Map()
  return {getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k),data}
}
function ride(event,options={},haltAt=300){
  const course=trailFor(event),rec=recorder()
  const r=new Race(()=>{},{course,bike:buildBike(),weather:event.weather,lives:event.lives,...options})
  r.start()
  rec.add(r)
  while(r.active&&r.elapsed<haltAt) {
    r.advance(1/30,rideLine(r,event.rule!=='outer',event.rule))
    rec.add(r,!r.active)
  }
  return [r,rec.finish()]
}

test('progress unlocks in order, optional challenges do not inflate career stars',()=>{
  const store=memory(),p=createProfile(store)
  const first=career[0],second=career[1],locked=career[4]
  assert.equal(starCount(p.data),0)
  assert.ok(unlocked(p.data,first)&&!unlocked(p.data,second))
  p.finish(locked,...ride(locked))
  p.finish(first,...ride(first,{},3))
  assert.equal(p.data.stats.rides,0)
  const run=ride(first),result=p.finish(first,...run)
  assert.ok(result.best)
  assert.equal(result.stars,3)
  assert.ok(result.rewards.includes('石榴'))
  assert.equal(starCount(p.data),3)
  assert.equal(careerDone(p.data),1)
  assert.ok(unlocked(p.data,second))
  assert.equal(nextEvent(p.data),second)
  for(const e of challenges.slice(0,2))p.finish(e,...ride(e))
  p.finish(first,...run)
  assert.equal(p.data.stats.rides,3)
  assert.equal(challengeDone(p.data),2)
  assert.equal(starCount(p.data),3)
  assert.ok(achievements(p.data)[0][2])
  assert.deepEqual(createProfile(store).data,p.data)
})

test('a failed goal leaves the next heat locked and awards no personal best',()=>{
  const store=memory(),p=createProfile(store)
  p.finish(career[0],...ride(career[0]))
  const second=career[1],[r,t]=ride(second)
  r.cleared=0
  const result=p.finish(second,r,t)
  assert.equal(result.stars,0)
  assert.ok(!result.best&&!unlocked(p.data,career[2]))
  assert.equal(p.data.boards[recordKey(second,'standard')],undefined)
})

test('personal best and ghost follow one event, weather and assist level',()=>{
  const store=memory(),p=createProfile(store)
  const event=singleEvent(0,'trial'),key=recordKey(event,'standard')
  const [r,t]=ride(event)
  p.finish(event,r,t)
  assert.ok(p.ghost(key))
  assert.deepEqual(p.ghost(key).data,t.data)
  assert.equal(p.ghost(recordKey(event,'easy')),null)
  assert.equal(p.ghost(recordKey({...event,weather:'night'},'standard')),null)
  assert.equal(p.ghost(recordKey({...event,mode:'classic',key:'classic-windward-0'},'standard')),null)
  for(const lag of [20,6,19,4,15,8,61]){
    const copy=new Replay(t.data.slice())
    r.penalty=lag
    assert.equal(p.finish(event,r,copy).best,false)
  }
  const rows=p.data.boards[key]
  assert.equal(rows.length,5)
  assert.deepEqual(rows.map(r=>r.penalty),[0,4,6,8,15])
  assert.deepEqual(p.ghost(key).data,t.data)
  store.setItem(ghost+key,JSON.stringify({time:rows[0].time-1,frames:t.encode()}))
  assert.equal(p.ghost(key),null)
})

test('practice has no side effects, unranked rides do not replace times',()=>{
  const p=createProfile(memory())
  const practice=practiceEvent(career[0],trailFor(career[0]),1)
  const initial=structuredClone(p.data)
  p.finish(practice,...ride(practice))
  assert.deepEqual(initial,p.data)
  const free=singleEvent(1,'free','rain')
  p.finish(free,...ride(free,{free:true}))
  assert.equal(p.data.stats.rides,1)
  assert.equal(starCount(p.data),0)
  assert.deepEqual(p.data.boards,{})
})

test('replays round trip, interpolate, seek across resets and reject malformed frames',()=>{
  const [r,t]=ride(career[0])
  const decoded=Replay.decode(t.encode())
  assert.ok(decoded.duration>5&&decoded.hasAir&&decoded.highlight>0)
  assert.deepEqual(decoded.data,t.data)
  assert.equal(decoded.sample(-3).s,0)
  assert.equal(decoded.sample(9000).s,r.s)
  assert.ok(Math.abs(decoded.sample(decoded.duration).speed-r.speed)<.003)
  assert.ok(Math.abs(decoded.duration-r.elapsed)<.001)
  assert.ok(decoded.sample(decoded.highlight+2.5).air>1)
  assert.equal(Replay.decode('abc?'),null)
  assert.equal(Replay.decode(''),null)
  assert.equal(Replay.decode(btoa('\0'.repeat(480))),null)
  const rec=recorder(),fall=new Race()
  fall.start()
  fall.s=100
  fall.crash()
  for(let i=0;i<12;i++){rec.add(fall);fall.advance(.1)}
  rec.add(fall,true)
  const recording=rec.finish()
  assert.equal(recording.sample(1.14).mode,'fall')
  assert.ok(recording.sample(1.14).s-recording.sample(1.2).s>8)
  assert.equal(recording.sample(1.2).mode,'ride')
})

test('a very slow rider keeps a bounded, monotonic recording',()=>{
  const r=new Race(),rec=recorder()
  for(let i=0;i<24000;i++){
    r.elapsed=r.time=i*.1
    r.s=i/20
    rec.add(r,i===23999)
  }
  const copy=Replay.decode(rec.finish().encode())
  assert.ok(copy.data.byteLength<=8192*48)
  assert.ok(Math.abs(copy.sample(1000).s-500)<.2)
  assert.equal(copy.duration,r.elapsed)
})

test('rescue charges persist immediately, risk scoring and supplies settle only once',()=>{
  const storage=memory(),p=createProfile(storage)
  const run=p.embark(7891)
  assert.equal(p.embark(933),run)
  const event=expeditionEvent(run,1)
  const [r,t]=ride(event)
  p.rescue(event,1)
  assert.equal(createProfile(storage).data.expedition.lives,2)
  r.crashes=1
  const result=p.finish(event,r,t)
  assert.equal(result.run.leg,1)
  assert.equal(result.run.lives,2)
  assert.equal(result.run.score,Math.round(r.distance)*2+r.cleared*50)
  assert.equal(result.run.reward,true)
  p.finish(event,r,t)
  p.rescue(event,2)
  assert.equal(p.data.expedition.leg,1)
  p.supply('heal')
  assert.equal(p.data.expedition.lives,3)
  p.supply('drive')
  assert.equal(p.data.expedition.boon,'')
  const fresh=expeditionEvent(p.data.expedition,0)
  p.rescue(fresh,3)
  assert.equal(p.data.expedition,null)
  const resumed=createProfile(storage)
  assert.equal(resumed.data.expedition,null)
  assert.equal(resumed.data.high,result.run.score)
  assert.equal(resumed.data.longest,1)
})

test('quota exhaustion first removes old playback, leaving both best times',()=>{
  const storage=memory(),p=createProfile(storage)
  p.finish(career[0],...ride(career[0]))
  const old=ghost+recordKey(career[0],'standard')
  assert.ok(storage.data.has(old))
  const set=storage.setItem
  storage.setItem=(k,v)=>{
    if(k===main&&storage.data.has(old))throw new DOMException('Full','QuotaExceededError')
    set(k,v)
  }
  p.finish(career[1],...ride(career[1]))
  assert.equal(storage.getItem(old),null)
  assert.ok(p.saved)
  const restored=createProfile(storage)
  assert.equal(Object.keys(restored.data.boards).length,2)
  assert.equal(careerDone(restored.data),2)
})

test('blocked storage, corrupt data and hostile import fields cannot break riding',()=>{
  const denied=()=>{throw new Error('unavailable')}
  const p=createProfile({getItem:denied,setItem:denied})
  p.equip('jump',{tires:2,paint:6})
  p.finish(career[0],...ride(career[0]))
  assert.equal(p.saved,false)
  assert.equal(p.data.bike,'jump')
  assert.equal(p.data.setups.jump.paint,0)
  assert.equal(starCount(p.data),3)
  const storage=memory()
  storage.setItem(main,'{corrupt')
  const restored=createProfile(storage)
  assert.equal(starCount(restored.data),0)
  assert.throws(()=>restored.importData('{"version":-1}'))
  restored.importData(JSON.stringify({...p.data,bike:'unknown',ridden:{includes:2},stars:{[career[2].key]:45},
    stats:{rides:-4},boards:{'trial-old-0.clear.standard':[{time:-2}]},expedition:{seed:2,lives:7}}))
  assert.equal(restored.data.bike,'trail')
  assert.equal(starCount(restored.data),0)
  assert.equal(restored.data.stats.rides,0)
  assert.deepEqual(restored.data.boards,{})
  assert.equal(restored.data.expedition,null)
})

test('import keeps the better local results and adopts the exported setup',()=>{
  const local=createProfile(memory()),other=createProfile(memory())
  local.finish(career[0],...ride(career[0]))
  other.equip('enduro',{tires:2})
  other.finish(challenges[0],...ride(challenges[0]))
  const json=JSON.stringify(other.data)
  local.importData(json)
  local.importData(json)
  assert.equal(local.data.bike,'enduro')
  assert.equal(local.data.setups.enduro.tires,2)
  assert.equal(careerDone(local.data),1)
  assert.equal(challengeDone(local.data),1)
  assert.equal(Object.values(local.data.boards).flat().length,2)
})

test('playback keeps the record vehicle and parts after a garage change, and a different best invalidates the tape',()=>{
  const storage=memory(),p=createProfile(storage)
  const event=career[0],id=recordKey(event,'standard')
  const bike=buildBike('dh',{tires:2,brakes:2,suspension:1,kit:1})
  p.finish(event,...ride(event,{bike}))
  p.equip('trail')
  const after=createProfile(storage)
  const replay=after.recording(id)
  assert.ok(replay.tape.duration>10)
  assert.equal(replay.bike,'dh')
  assert.equal(replay.setup.brakes,2)
  assert.equal(replay.setup.suspension,1)
  assert.equal(replay.setup.tires,2)
  assert.equal(replay.setup.kit,1)
  const external=JSON.parse(JSON.stringify(after.data))
  external.boards[id][0].time-=.01
  external.boards[id][0].date+=1
  after.importData(JSON.stringify(external))
  assert.equal(after.ghost(id),null)
})
