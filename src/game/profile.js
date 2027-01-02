import {readLeague,mergeLeague,newCup,settleRace,owned,wallet} from './league.js'
import {career,challenges,styleEvents,recordKey,grade} from './events.js'
import {bikes,normalizeSetup,paints,kits} from './garage.js'
import {Replay} from './replay.js'
import {tactics} from '../sim/field.js'

const key='cloudbreak.tour.v1'
const tapePrefix='cloudbreak.ghost.v1.'
const events=[...career,...challenges,...styleEvents]
const validBike=id=>bikes.some(b=>b.id===id)
const count=n=>Number.isSafeInteger(n)&&n>=0?n:0
const validTime=n=>Number.isFinite(n)&&n>0&&n<86400
const validKey=id=>/^(career|challenge|daily|trial|classic|style|race|cup|knockout|duel)-[a-z0-9.-]{3,80}$/.test(id)
const rank=(a,b)=>(b.points||0)-(a.points||0)||a.time-b.time
const raceStats=r=>count(r.place)>0&&r.place<=8&&
  Number.isFinite(r.average)&&r.average>=0&&r.average<=200?{place:r.place,average:r.average}:{}

export const starCount=p=>career.reduce((sum,e)=>sum+(p.stars[e.key]||0),0)
export const careerDone=p=>career.filter(e=>p.stars[e.key]).length
export const challengeDone=p=>challenges.filter(e=>p.stars[e.key]).length
export const styleDone=p=>styleEvents.filter(e=>p.stars[e.key]).length
export const nextEvent=p=>career.find(e=>!p.stars[e.key]) ?? career.at(-1)
export const unlocked=(p,e)=>e.mode!=='career'||!e.order||!!p.stars[career[e.order-1].key]

export function achievements(p) {
  return [
    ['风的初见','完成一次生涯赛',careerDone(p)>=1],
    ['完美主义','拿到 5 场生涯三星',career.filter(e=>p.stars[e.key]===3).length>=5],
    ['隐藏车辙','累计走过 20 条快线',p.stats.lines>=20],
    ['飞行日志','累计腾空 3 分钟',p.stats.air>=180],
    ['百公里','累计骑行 100 公里',p.stats.metres>=100000],
    ['远行者','远征连续完成四程',p.longest>=4],
    ['四季骑手','五辆车都完成过比赛',p.ridden.length===5],
    ['四山冠军','完成全部生涯赛事',careerDone(p)===career.length],
    ['满贯','完成全部专项挑战',challengeDone(p)===challenges.length],
    ['凌空骑手','完成全部 16 场花式赛',styleDone(p)===styleEvents.length]
  ]
}

function validResult(row) {
  return row && validTime(row.time) && validBike(row.bike) && Array.isArray(row.splits) &&
    row.splits.length<=36 && row.splits.every((v,i)=>validTime(v) && v>(row.splits[i-1]||0) && v<=row.time)
}

function profile(data={}) {
  const p={
    version:1,league:readLeague(data.league),stars:{},boards:{},bike:validBike(data.bike)?data.bike:bikes[0].id,setups:{},
    stats:{metres:count(data.stats?.metres),air:count(data.stats?.air),lines:count(data.stats?.lines),
      rides:count(data.stats?.rides),speed:Math.min(160,count(data.stats?.speed))},
    ridden:bikes.filter(b=>Array.isArray(data.ridden)&&data.ridden.includes(b.id)).map(b=>b.id),
    expedition:null,longest:count(data.longest),high:count(data.high)
  }
  for (const e of events) {
    const value=count(data.stars?.[e.key])
    if (value && unlocked(p,e)) p.stars[e.key]=Math.min(3,value)
  }
  const stars=starCount(p)
  for (const bike of bikes) p.setups[bike.id]=normalizeSetup(data.setups?.[bike.id],stars,p.league.owned)
  for (const [id,results] of Object.entries(data.boards||{})) {
    if (!validKey(id) || !Array.isArray(results)) continue
    const style=id.startsWith('style-')
    const rows=results.filter(r=>validResult(r)&&(!style||count(r.points)>0)).map(r=>({time:r.time,bike:r.bike,splits:r.splits,
      date:count(r.date),penalty:count(r.penalty),...raceStats(r),...(style?{points:r.points}:{})})).sort(rank).slice(0,5)
    if (rows.length) p.boards[id]=rows
  }
  const run=data.expedition
  if (run && count(run.seed) && run.seed<=4294967295 && count(run.lives)>0 && run.lives<=3) {
    p.expedition={seed:run.seed>>>0,leg:count(run.leg),score:count(run.score),lives:run.lives,
      boon:['grip','drive','travel'].includes(run.boon)?run.boon:'',reward:run.reward===true}
  }
  return p
}

export function createProfile(storage) {
  let saved=true
  try {storage??=window.localStorage} catch {saved=false}
  function read(fallback=profile()) {
    try {
      const data=JSON.parse(storage.getItem(key))
      if (data?.version===1) return profile(data)
    } catch {saved=false;return fallback}
    return profile()
  }
  let state=read()
  function ghostOrder() {
    const order=JSON.parse(storage.getItem(tapePrefix+'index')||'[]')
    return Array.isArray(order)?order.filter(k=>typeof k==='string'&&validKey(k)):[]
  }
  function write() {
    const json=JSON.stringify(state)
    try {
      storage.setItem(key,json)
      saved=true
    } catch(error) {
      saved=false
      if(error?.name!=='QuotaExceededError')return
      try {
        const order=ghostOrder()
        while(order.length){
          storage.removeItem(tapePrefix+order.shift())
          try {
            storage.setItem(key,json)
            saved=true
            break
          }catch{ /* Try the next playback entry. */ }
        }
        storage.setItem(tapePrefix+'index',JSON.stringify(order))
      } catch { /* Retain the in-memory state for manual export. */ }
    }
  }
  // Keep progress independent of the larger replay cache. On a quota
  // failure only old playback data can be evicted, never times or unlocks.
  function storeGhost(id,result,tape,setup) {
    if(!saved || !tape) return
    try {
      const order=ghostOrder().filter(k=>k!==id)
      const removeOldest=()=>storage.removeItem(tapePrefix+order.shift())
      while(order.length>=14) removeOldest()
      const value=JSON.stringify({time:result.time,points:result.points,date:result.date,bike:result.bike,setup,variant:tape.variant,field:tape.field,frames:tape.encode()})
      for(;;) {
        try {
          storage.setItem(tapePrefix+'index',JSON.stringify([...order,id]))
          storage.setItem(tapePrefix+id,value)
          break
        } catch(error) {
          if(error?.name!=='QuotaExceededError'||!order.length)return
          removeOldest()
        }
      }
    } catch { /* An individual ghost is optional when storage is full. */ }
  }
  function recording(id) {
    try {
      const entry=JSON.parse(storage.getItem(tapePrefix+id))
      const winner=state.boards[id]?.[0]
      if(!entry||!winner||winner.time!==entry.time||winner.points!==entry.points||
         (entry.date!=null&&(entry.date!==winner.date||entry.bike!==winner.bike)))return null
      const tape=Replay.decode(entry.frames)
      if(tape){
        tape.variant=count(entry.variant)
        tape.attach(entry.field)
      }
      return tape?{tape,bike:winner.bike,setup:normalizeSetup(entry.setup,Infinity)}:null
    } catch {return null}
  }
  const ghost=id=>recording(id)?.tape??null
  function equip(id,changes={}) {
    if (!validBike(id)) return
    state.bike=id
    state.setups[id]=normalizeSetup({...state.setups[id],...changes},starCount(state),state.league.owned)
    write()
  }
  function purchase(kind,index) {
    const item=(kind==='paint'?paints:kind==='kit'?kits:[])[index]
    if(!item?.price||owned(state,item)||wallet(state)<item.price)return false
    state.league.owned.push(item.sku)
    equip(state.bike,{[kind]:index})
    return true
  }
  function tactic(index){
    if(!Number.isInteger(index)||!tactics[index])return
    state.league.tactic=index
    write()
  }
  function beginCup(world){
    const cup=newCup(world)
    if(!cup)return
    state.league.cup=cup
    write()
    return cup
  }
  function embark(seed) {
    if(!state.expedition) {
      state.expedition={seed:seed>>>0 || 1,leg:0,score:0,lives:3,boon:'',reward:false}
      write()
    }
    return state.expedition
  }
  function supply(boon) {
    const run=state.expedition
    if(!run?.reward || !['heal','drive','travel','grip'].includes(boon)) return
    run.reward=false
    run.boon=boon==='heal'?'':boon
    if (boon==='heal') run.lives=Math.min(3,run.lives+1)
    write()
  }
  function retire() {
    state.expedition=null
    write()
  }
  function rescue(event,crashes) {
    const run=state.expedition
    if(!run || run.reward || run.seed!==event.seed || run.leg!==event.slot)return null
    run.lives=Math.min(run.lives,Math.max(0,event.lives-crashes))
    if(run.lives===0)state.expedition=null
    write()
    return {...run}
  }
  function settleRun(e,r) {
    const run=state.expedition
    if(!run || run.seed!==e.seed || run.leg!==e.slot || run.reward) return null
    run.lives=Math.min(run.lives,Math.max(0,e.lives-r.crashes))
    if(run.lives>0) {
      run.score+=Math.round(r.distance)*(e.risk?2:1)+r.cleared*50
      run.leg++
      run.reward=true
      state.longest=Math.max(state.longest,run.leg)
      state.high=Math.max(state.high,run.score)
    } else state.expedition=null
    return {...run}
  }
  const settled=new WeakSet()
  function finish(event,r,tape) {
    const target=grade(event,r)
    const id=recordKey(event,r.assist)
    const previous=state.boards[id]?.[0]
    const result={stars:target,previous,best:false,rewards:[],run:null}
    if (!r.finished || !tape || typeof tape!=='object' || settled.has(tape) || settled.has(r.pack) || !unlocked(state,event)) return result
    settled.add(tape)
    if(r.pack)settled.add(r.pack)
    if(event.mode==='practice') return result
    if(r.pack)settleRace(state,event,r,result)
    if(event.mode==='cup'&&!result.cup)return result
    const medals=starCount(state)
    const earned=achievements(state)
    const stats=state.stats
    stats.metres+=Math.round(r.distance)
    stats.air+=Math.round(r.airSeconds)
    stats.lines+=r.fastLines
    stats.speed=Math.max(stats.speed,Math.round(r.peak*3.6))
    stats.rides++
    const bike=r.bike?.id || 'trail'
    if (target && event.mode!=='free' && !state.ridden.includes(bike)) state.ridden.push(bike)
    if (event.mode==='expedition') result.run=settleRun(event,r)
    if (target && (event.mode==='career'||event.mode==='challenge'||event.mode==='style')) {
      state.stars[event.key]=Math.max(state.stars[event.key]||0,target)
    }
    const stars=starCount(state)
    for (const item of [...paints,...kits]) {
      if (medals<item.stars && item.stars<=stars) result.rewards.push(item.name)
    }
    achievements(state).forEach(([title,,done],i)=>{
      if(done && !earned[i][2]) result.rewards.push(title)
    })
    const row={time:r.total,splits:r.splits.map(s=>s.time),penalty:r.penalty,bike,date:Date.now()}
    if(event.mode==='style')row.points=r.points
    if(result.classification)Object.assign(row,raceStats(result.classification))
    if (target && validKey(id) && validResult(row)) {
      result.best=!previous || rank(row,previous)<0
      state.boards[id]=[...(state.boards[id]||[]),row].sort(rank).slice(0,5)
    }
    write()
    if(result.best)storeGhost(id,row,tape,r.bike?.fitted)
    return result
  }
  function importData(json) {
    const data=JSON.parse(json)
    if (data?.version!==1 || !data.stars || !data.stats || !data.setups || !data.boards) throw Error('无效的骑手档案')
    // Merge unlocked progress and retain the best records from both files.
    const copy=profile(data)
    for (const [id,n] of Object.entries(state.stars)) copy.stars[id]=Math.max(n,copy.stars[id]||0)
    for (const [id,rows] of Object.entries(state.boards)) {
      const unique=new Map([...rows,...(copy.boards[id]||[])].map(r=>[r.date+'/'+r.time+'/'+r.points,r]))
      copy.boards[id]=[...unique.values()].sort(rank).slice(0,5)
    }
    for(const field of Object.keys(copy.stats)) copy.stats[field]=Math.max(copy.stats[field],state.stats[field])
    copy.ridden=[...new Set([...copy.ridden,...state.ridden])]
    copy.expedition=state.expedition||copy.expedition
    copy.longest=Math.max(copy.longest,state.longest)
    copy.high=Math.max(copy.high,state.high)
    copy.league=mergeLeague(state.league,copy.league)
    state=copy
    write()
  }
  function refresh() {
    if(saved)state=read(state)
  }
  return {get data(){return state},get saved(){return saved},ghost,recording,equip,tactic,purchase,beginCup,finish,embark,supply,retire,rescue,importData,refresh}
}
