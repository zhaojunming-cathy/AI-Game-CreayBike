import {routes,wildRoute,weatherNames} from '../world/routes.js'
import {makeTrail,segment} from '../world/trail-model.js'
export {rivalPosition} from '../sim/rival.js'

export const modeNames = {
  race:'八人竞速', cup:'地区杯', knockout:'淘汰赛', duel:'车王对决',
  career:'生涯', challenge:'专项挑战', trial:'个人计时', style:'花式赛', free:'自由骑行',
  daily:'每日赛道', expedition:'山野远征', classic:'经典风岬', practice:'分段练习'
}

// Each chapter introduces one decision, then asks for a complete descent.
// The approach and end of each lesson are adjusted to avoid blind spawns.
const lessons = [
  ['初见云海','穿过潮门','finish','gate','clean','jump'],
  ['林谷转向','水边捷径','gate','line','outer','rain'],
  ['飞越花坡','飞瀑回弹','launch','land','jump','chase'],
  ['日落之前','潮间带','pace','outer','clean','night'],
  ['林场入口','林隙选线','gate','line','outer','chase'],
  ['溪涧急弯','湿木桥','brake','safe','rain','gate'],
  ['松针与风','反向入弯','brake','precision','clean','line'],
  ['亮起车灯','夜行者','precision','pace','night','chase'],
  ['岩上试跳','越过砂海','launch','line','jump','gate'],
  ['桥头减速','矿工小道','brake','safe','outer','night'],
  ['踏风起跳','砂岩落点','land','launch','jump','chase'],
  ['悬壁疾驰','赤壁抄近','pace','line','clean','rain'],
  ['初上雪线','冰面转向','safe','gate','snow','outer'],
  ['蓝冰之间','冰川捷径','brake','line','jump','gate'],
  ['星光引路','夜过山口','precision','outer','night','snow'],
  ['雪峰俯冲','风暴之眼','land','pace','clean','chase']
]

const titles = {
  clean:'无瑕速降', jump:'腾空大师', outer:'稳扎稳打', rain:'湿地控车', chase:'超越红骑手',
  night:'暗夜连门',gate:'旗门全收',line:'全取快线',snow:'暴雪求生'
}
// The full routes combine skills introduced in the two preceding heats.
// Additional gate quotas rise with each chapter, never at the expense of
// access to the unranked mountain in free ride.
const finals = [
  'pace','line','lip','chase',
  'streak','brake','corners','chase',
  'lip','outer','airtime','chase',
  'streak','twin','night','chase'
]
const reference = [85,81,73,99,65,75,84,94,75,82,74,100,67,84,91,101]

function clearEdge(trail, desired, entrance) {
  const length=trail.route.length
  for(let offset=0;offset<length*.2;offset++) {
    const s=Math.round(desired)+offset
    if(trail.forkAt(s) || trail.bridgeAt(s)) continue
    if(trail.JUMPS.some(j=>s>j-12 && s<j+39)) continue
    if(trail.rockData.some(r=>r.s>s-4 && r.s<s+(entrance?24:6))) continue
    if(trail.GATES.some(g=>g>s-9 && g<s+(entrance?31:9))) continue
    return s
  }
  return Math.round(desired)
}

function createEvent(route,index,mode,slot,rule,title,start,end,weather) {
  const fraction=(end-start)/route.length
  const target=reference[index] ?? route.length*.061
  const gold= Math.ceil(target*fraction*1.092+(fraction<1?5:1))
  const margin=rule==='chase'?(mode==='challenge'?1.055:1.13-route.world*.021):1.27
  const limit=Math.ceil(gold*margin)
  const key=mode+'-'+route.id+'-'+slot
  return {key,route,index,mode,slot,rule,title,start,end,weather,gold,limit}
}

export const career = [], challenges = []
for(const [index,route] of routes.entries()) {
  const [opening,lesson,first,second,a,b]=lessons[index]
  const trail=makeTrail(route)
  const firstEnd=index===0?474:clearEdge(trail,route.length*.33,false)
  const secondStart=index===0?492:clearEdge(trail,route.length*.34,true)
  const secondEnd=index===0?1094:clearEdge(trail,route.length*.83,false)
  const introWeather = route.weather==='night'?'dusk':'clear'
  const fullRule=finals[index]
  career.push(createEvent(route,index,'career',0,first,opening,0,firstEnd,introWeather))
  career.push(createEvent(route,index,'career',1,second,lesson,secondStart,secondEnd,route.weather))
  career.push(createEvent(route,index,'career',2,fullRule,route.name,0,route.length,route.weather))
  for (const [slot,rule] of [a,b].entries()) {
    const weather=weatherNames[rule]?rule:route.weather
    challenges.push(createEvent(route,index,'challenge',slot,rule,titles[rule],0,route.length,weather))
  }
}
for (const [i,e] of career.entries()) e.order=i

export function singleEvent(index, mode='trial', weather=routes[index].weather) {
  const route=routes[index]
  const event=createEvent(route,index,mode,0,'finish',route.name,0,route.length,weather)
  if(['race','cup','knockout','duel'].includes(mode))event.title=route.name+' · '+modeNames[mode]
  if(mode==='classic') Object.assign(event,{gold:90,limit:120,weather:'clear'})
  if(mode==='style') {
    const n=makeTrail(route).JUMPS.length
    Object.assign(event,{rule:'style',title:route.name+' · 花式赛',weather:route.weather,
      bronze:100+route.world*50,silver:n*100,gold:Math.floor(n*(17+.5*route.world))*10})
  }
  return event
}

export function cupEvent(cup){
  if(!cup||cup.leg>=4)return null
  const event=singleEvent(cup.world*4+cup.leg,'cup')
  return {...event,cupId:cup.id,title:event.route.name+' · 第 '+(cup.leg+1)+' 站'}
}

export const styleEvents=routes.map((_,i)=>singleEvent(i,'style'))

// The offline field guide may preselect an open course. Leave the start
// button, bike, weather and all progression decisions with the player.
export function publicSelection(params){
  const index=routes.findIndex(route=>route.id===params.get('trail'))
  if(index<0)return null
  const mode=params.get('mode')
  return singleEvent(index,['free','style','race','duel','knockout'].includes(mode)?mode:'trial')
}

export function practiceEvent(event,trail,gateIndex) {
  const at=trail.gateData[gateIndex].s
  const prior=trail.gateData[gateIndex-1]
  const begin=Math.max(event.start,prior?prior.s+4:0,at-105)
  // A practice run starts on the approach to a single gate. Prefer a
  // straight, unobstructed lead-in even when the previous gate is close.
  let start=begin,best=-Infinity
  for(let s=begin;s<=Math.max(begin,at-34);s++){
    const fork=trail.forkAt(s)
    const unsafe=fork&&Math.abs(fork.s-s)<34
    const blocked=trail.rockData.some(o=>o.s>s-3&&o.s<s+21&&Math.abs(o.u)<o.r+1.12)
    const jump=trail.JUMPS.some(j=>s>j-14&&s<j+24)
    const value=at-s-(unsafe?200:0)-(blocked?100:0)-(jump?32:0)-Math.abs(trail.bend(s,11))*190
    if(value>best){start=s;best=value}
  }
  const end=Math.min(event.end,at+48,(trail.gateData[gateIndex+1]?.s??Infinity)-3)
  return {...event,mode:'practice',key:'practice',start,end,rule:'finish',precision:event.rule==='precision',title:'第 '+(gateIndex+1)+' 门练习'}
}

export function dateSeed(date=new Date()) {
  return date.getFullYear()*10000+(date.getMonth()+1)*100+date.getDate()
}

export function dailyEvent(date=new Date()) {
  const seed=dateSeed(date)
  const route=wildRoute(seed,seed%4)
  return createEvent(route,-1,'daily',0,'pace','每日赛道',0,route.length,route.weather)
}

// Rebuild a previous daily course only from a validated local calendar day.
// No external file can supply geometry, code or arbitrary text to the menu.
export function recordedDaily(id) {
  const m=/^daily-wild-[0-3]-(\d{4})(\d{2})(\d{2})-0-0\.[a-z]+\.(standard|easy|pro)$/.exec(id)
  if(!m)return null
  const e=dailyEvent(new Date(Number(m[1]),Number(m[2])-1,Number(m[3]),12))
  return recordKey(e,m[4])===id?e:null
}

export function expeditionEvent(run,risk) {
  const seed=(run.seed+Math.imul(run.leg+1,2267)+risk*317)>>>0
  const route=wildRoute(seed,(run.seed+run.leg)%4,risk)
  return {...createEvent(route,-1,'expedition',run.leg,'survive','第 '+(run.leg+1)+' 程',0,route.length,route.weather),
    risk,seed:run.seed,lives:run.lives,boon:run.boon}
}

export function trailFor(event) {
  const course=segment(makeTrail(event.route),event.start,event.end)
  return event.rule==='precision'||event.precision?{...course,precision:true}:course
}

function objective(event,course) {
  if(event.mode==='race')return {label:'争夺前三名'}
  if(event.mode==='knockout')return {label:'通过 6 道淘汰线'}
  if(event.mode==='cup')return {label:'四站累计积分'}
  if(event.mode==='duel')return {label:'击败地区车王'}
  const gates=course.GATES.length
  const forks=course.forks.filter(f=>f.s>course.START && f.s<course.FINISH).length
  const special=event.mode==='challenge'
  const needed=special||event.route.world===3?gates:Math.max(1,Math.ceil(gates*.5))
  const lines=special?forks:event.rule==='outer'?Math.min(2,forks):1
  const jumps=special?Math.ceil(course.JUMPS.length*.55):1
  switch(event.rule) {
    case 'style':return {label:'落地得分达到 '+event.bronze+' 分',count:event.bronze,field:'points'}
    case 'gate':return {label:'通过 '+needed+' 道旗门',count:needed,field:'cleared'}
    case 'precision':{
      const count=event.index===7?1:2
      return {label:'精准过门 '+count+' 次',count,field:'precise'}
    }
    case 'line':return {label:'通过 '+lines+' 条橙色快线',count:lines,field:'fastLines'}
    case 'outer':return {label:'通过 '+lines+' 条蓝色稳线',count:lines,field:'outerLines'}
    case 'land':return {label:'主动起跳并平稳落地 1 次',count:1,field:'cleanLaunches'}
    case 'launch':return {label:'主动起跳 1 次',count:1,field:'launches'}
    case 'lip':case 'jump':return {label:'在坡顶起跳 '+jumps+' 次',count:jumps,field:'lipJumps'}
    case 'airtime':return {label:'在坡顶起跳 3 次',count:3,field:'lipJumps'}
    case 'twin':return {label:'通过 2 条橙色快线',count:2,field:'fastLines'}
    case 'corners':return {label:'在弯道刹车 3 次',count:3,field:'brakeTurns'}
    case 'streak':{
      const count=event.index>8?5:3
      return {label:'连续通过 '+count+' 道旗门',count,field:'bestStreak'}
    }
    case 'brake':return {label:'在弯道刹车 1 次',count:1,field:'brakeTurns'}
    case 'pace':return {label:event.limit+' 秒内完赛',limit:event.limit}
    case 'chase':return {label:'跑赢红衣骑手（含罚时 '+event.limit+' 秒）',limit:event.limit}
    case 'night':{
      if(special){
        const count=Math.ceil(.52*gates)
        return {label:'夜间连过 '+count+' 道旗门',count,field:'bestStreak'}
      }
      const count=Math.ceil(.8*gates)
      return {label:'夜间通过 '+count+' 道旗门',count,field:'cleared'}
    }
    case 'rain':return {label:'雨中至多撞石 1 次',field:'hits',max:1}
    case 'snow':case 'safe':return {label:'全程不摔车',field:'crashes',max:0}
    case 'clean':return {label:'全程零罚时',field:'penalty',max:0}
    case 'survive':return {label:'保住救援机会抵达营地',field:'crashes',max:event.lives-1}
    default:return {label:event.mode==='free'?'自由探索，抵达终点':'骑到终点'}
  }
}

export function goal(event,course) {
  const main=objective(event,course)
  // Pair time, terrain and branching objectives with enough gates to
  // reward deliberate steering. The first descent is always accessible.
  let share=0
  if(event.mode==='career'){
    if(event.slot===2&&main.field!=='cleared'){
      share=event.index===0?.4:[.5,.58,.65,.69][event.route.world]
    }else if(['line','safe','pace','precision'].includes(event.rule)){
      share=event.route.world===0?.5:.6
    }
  }
  if(event.mode==='challenge'&&['rain','snow','line','outer','chase'].includes(event.rule))share=.72
  if(event.mode==='challenge'&&event.rule==='night')share=.8
  if(event.mode==='challenge'&&event.rule==='jump')share=.6
  const count=Math.ceil(course.GATES.length*share)
  if(count)main.secondary={label:'通过 '+count+' 道旗门',count,field:'cleared'}
  main.description=main.label+(main.secondary?' · '+main.secondary.label:'')
  return main
}

export function goalMet(goal,r) {
  if(goal.secondary&&!goalMet(goal.secondary,r))return false
  if(goal.limit) return r.total<=goal.limit
  if(goal.max!=null) return r[goal.field]<=goal.max
  return !goal.field || r[goal.field]>=goal.count
}

export function grade(event,r) {
  const target=goal(event,r.course)
  if (!r.finished || r.eliminated || !goalMet(target,r)) return 0
  if(['duel','race','cup','knockout'].includes(event.mode)&&r.pack){
    const place=1+r.pack.plan.entries.filter(e=>!r.pack.out.has(e.id)&&e.finish<r.total).length
    return place===1?3:event.mode==='duel'?0:place<=3?2:1
  }
  if (['free','practice'].includes(event.mode)) return 1
  if (event.mode==='style') return r.points>=event.gold?3:r.points>=event.silver?2:1
  if (r.total<=event.gold && !r.penalty && r.cleared===r.course.gateData.length) return 3
  if (event.mode==='classic'?r.total<=105:r.total<=event.limit && !r.crashes) return 2
  return 1
}

export function recordKey(event,assist) {
  return [event.key,event.weather,event.mode==='classic'?'classic':assist].join('.')
}
