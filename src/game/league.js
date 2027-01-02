import {routes} from '../world/routes.js'
import {kits,paints} from './garage.js'
import {classification,cupPoints,riders,tactics} from '../sim/field.js'

const natural=v=>Number.isSafeInteger(v)&&v>=0&&v<1e10?v:0
const products=[...paints,...kits].filter(o=>o.price)
export const owned=(p,item)=>!item.price||p.league.owned.includes(item.sku)
const spent=l=>products.reduce((sum,item)=>sum+(l.owned.includes(item.sku)?item.price:0),0)
export const wallet=p=>Math.max(0,p.league.earned-spent(p.league))
export const level=p=>Math.min(99,1+Math.floor(Math.sqrt(p.league.xp/100)))
export const tiers=['初骑','青铜','白银','黄金','铂金','钻石','大师','山地传奇']
export const tier=p=>tiers[[0,30,90,180,300,480,720,1000].filter(n=>p.league.points>=n).length-1]
export const tasks=[
  {key:'rides',title:'完赛 3 场',target:3,coins:90},
  {key:'pass',title:'超越 10 名对手',target:10,coins:70},
  {key:'sprint',title:'拿到一次途中冲刺前三',target:1,coins:50},
  {key:'wins',title:'本周登台 8 次',target:8,coins:260,weekly:true}
]

function day(d){return d.getFullYear()*10000+(d.getMonth()+1)*100+d.getDate()}
function period(data,date,week){
  const d=new Date(date)
  if(week)d.setDate(d.getDate()-(d.getDay()+6)%7)
  const stamp=day(d)
  const row={stamp}
  for(const task of tasks)if(!!task.weekly===week){
    row[task.key]=data?.stamp===stamp?Math.min(task.target,natural(data[task.key])):0
  }
  return row
}
export function refreshTasks(l,date=new Date()){
  l.day=period(l.day,date,false)
  l.week=period(l.week,date,true)
}
export function cupTable(cup) {
  return cup.points.map((points,id)=>({id,name:id===7?'你':riders[id].name,points,time:cup.times[id]}))
    .sort((a,b)=>b.points-a.points||a.time-b.time)
}

export function readLeague(data={}){
  const l={
    earned:natural(data?.earned),owned:[],xp:natural(data?.xp),points:natural(data?.points),
    wins:natural(data?.wins),podiums:natural(data?.podiums),passes:natural(data?.passes),
    crests:{},titles:natural(data?.titles)&15,bosses:natural(data?.bosses)&15,cup:null,
    day:data?.day,week:data?.week,tactic:natural(data?.tactic)<tactics.length?natural(data?.tactic):0
  }
  for(const route of routes)if(natural(data?.crests?.[route.id])&7)l.crests[route.id]=data.crests[route.id]&7
  for(const item of products)if(Array.isArray(data?.owned)&&data.owned.includes(item.sku)&&spent(l)+item.price<=l.earned)l.owned.push(item.sku)
  refreshTasks(l)
  const cup=data?.cup
  if(cup&&Number.isInteger(cup.world)&&cup.world>=0&&cup.world<4&&Number.isInteger(cup.leg)&&cup.leg>=0&&cup.leg<=4&&
    Array.isArray(cup.points)&&cup.points.length===8&&cup.points.every(v=>Number.isInteger(v)&&v>=0&&v<=100)&&
    Array.isArray(cup.times)&&cup.times.length===8&&cup.times.every(v=>Number.isFinite(v)&&v>=0&&v<400000)){
    l.cup={world:cup.world,leg:cup.leg,points:cup.points,times:cup.times,id:natural(cup.id)}
  }
  return l
}
export function newCup(world){
  if(!Number.isInteger(world)||world<0||world>3)return null
  return {world,leg:0,points:Array(8).fill(0),times:Array(8).fill(0),id:Math.floor(Math.random()*4294967295)}
}
export function mergeLeague(local,other){
  for(const key of ['xp','points','wins','podiums','passes'])other[key]=Math.max(local[key],other[key])
  other.titles|=local.titles
  other.bosses|=local.bosses
  other.owned=[...new Set([...other.owned,...local.owned])]
  // A purchase is a permanent unlock. Reimporting an older backup must
  // never mint coins that have already been spent on either device.
  other.earned=Math.max(other.earned,local.earned,spent(other))
  for(const [id,bits] of Object.entries(local.crests))other.crests[id]=(other.crests[id]||0)|bits
  for(const key of ['day','week'])if(other[key].stamp===local[key].stamp){
    for(const k of Object.keys(other[key]))other[key][k]=Math.max(other[key][k],local[key][k])
  }
  if(local.cup&&(!other.cup||local.cup.id===other.cup.id&&local.cup.leg>=other.cup.leg||
    local.cup.id!==other.cup.id&&local.cup.leg<4))other.cup=local.cup
  return other
}
export function settleRace(p,event,r,result){
  const b=r.pack,l=p.league
  const race=result.classification=classification(r)
  const place=race.place
  const completed=!r.eliminated
  const world=event.route.world
  const oldLevel=level(p)
  const oldTier=tier(p)
  let bonus=0
  const isDuel=event.mode==='duel'
  const cup=l.cup
  if(event.mode==='cup'){
    if(!cup||cup.world!==world||cup.leg!==event.index%4||cup.id!==event.cupId)return
    for(const [rank,row] of race.rows.entries()){
      cup.points[row.id]+=cupPoints[rank]
      cup.times[row.id]+=row.finish
    }
    cup.leg++
    const rank=cupTable(cup).findIndex(row=>row.id===7)+1
    result.cup={rank,points:cup.points[7],leg:cup.leg}
    if(cup.leg===4&&rank===1){
      if(!(l.titles&(1<<world)))bonus+=300
      l.titles|=1<<world
      result.rewards.push('地区杯冠军')
    }
  }
  const win=completed&&place===1
  if(win&&isDuel&&!(l.bosses&(1<<world))){
    l.bosses|=1<<world
    bonus+=150
    result.rewards.push('击败地区车王')
  }
  const podium=completed&&place<=3&&(!isDuel||win)
  if(win)l.wins++
  if(podium)l.podiums++
  l.passes+=b.passed.size
  const id=event.route.id
  if(b.badges&&event.index>=0){
    const prior=l.crests[id]||0
    l.crests[id]=prior|b.badges
    if(prior!==7&&l.crests[id]===7){
      result.rewards.push('集齐本线徽章')
      bonus+=120
    }
  }
  const points=completed?(isDuel?win?25:4:cupPoints[place-1]):0
  const award=completed?Math.round((isDuel?win?175:30:[140,104,82,65,50,40,32,22][place-1])*Math.min(1,r.course.LENGTH/1250)):0
  const technical=completed?Math.min(65,Math.floor(b.skillPoints/3)):0
  const xp=completed?30+points*2+technical:8
  let tasksWon=0
  refreshTasks(l)
  for(const task of tasks){
    const period=task.weekly?l.week:l.day
    const previous=period[task.key]
    const progress={rides:Number(completed),pass:b.passed.size,sprint:Number(b.intermediate>0),wins:Number(podium)}
    period[task.key]=Math.min(task.target,previous+progress[task.key])
    if(previous<task.target&&period[task.key]===task.target){
      result.rewards.push(task.title)
      tasksWon+=task.coins
    }
  }
  const total=award+technical+b.coins+b.intermediate+tasksWon+bonus
  l.earned+=total
  l.points+=points
  l.xp+=xp
  if(level(p)>oldLevel)result.rewards.push('骑手 Lv.'+level(p))
  if(tier(p)!==oldTier)result.rewards.push(tier(p)+'骑手')
  result.purse={total,award,technical,points,xp,tasksWon,bonus}
}
