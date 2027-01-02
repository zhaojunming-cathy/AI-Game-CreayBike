import {clamp,lerp,smooth,random,bell} from '../math.js'
import {rivalPace,positionAt} from './rival.js'
import {itemsFor,collect} from './course-items.js'

// The grid is staggered by fractions of a second. A rider owns a race clock
// and line independent of the player's inputs. Sampling it also powers replay.
export const riders=[
  {name:'赤焰',color:0xf04843,start:.44,lane:-.16,pace:1.013,style:'全能',attack:.59},
  {name:'蓝鲸',color:0x237bff,start:.77,lane:1.42,pace:1.038,style:'压弯',attack:.42},
  {name:'金隼',color:0xffbf16,start:.34,lane:-1.42,pace:1.088,style:'冲刺',attack:.85},
  {name:'紫电',color:0xb475ff,start:.03,lane:2.25,pace:1.112,style:'起步',attack:.13},
  {name:'青松',color:0x0de6a2,start:1.11,lane:-1.89,pace:1.185,style:'耐力',attack:.72},
  {name:'白峰',color:0xf6fafb,start:.09,lane:-2.48,pace:1.235,style:'稳健',attack:.34},
  {name:'橙风',color:0xff731f,start:.46,lane:1.76,pace:1.314,style:'冒险',attack:.24}
]
export const racing=e=>!e.fitting&&!e.soloTape&&['career','daily','challenge','race','cup','knockout','duel'].includes(e.mode)
export const champion=world=>[2,1,6,0][world]
export const cupPoints=[25,18,15,12,10,8,6,4]
export const tactics=[
  {name:'均衡',duration:3.2,load:1,hint:'常规体耗，爆发持续 3.2 秒。'},
  {name:'耐力',duration:2.7,load:.78,hint:'体耗降低 22%，爆发缩短到 2.7 秒。'},
  {name:'冲刺',duration:3.8,load:1.20,hint:'爆发延长到 3.8 秒，体耗增加 20%。'}
]

const sample=(a,i)=>{const k=Math.floor(i);return lerp(a[k],a[k+1]??a[k],i-k)}
export function lineAt(c,entry,at){
  return sample(entry.line,clamp(at-c.START,0,entry.line.length-1))
}
export function timeAt(c,entry,at){
  return sample(entry.table,clamp(at-c.START,0,entry.table.length-1))
}

// Plan each racing line at one-metre intervals. Natural choices include
// taking the outer fork and committing to just one lane at a feed zone.
function makeLine(c,layout,r,i,rand){
  const n=c.FINISH-c.START+1
  const line=new Float32Array(n)
  const daring=i===6||i===0
  const fast=c.forks.map(()=>daring||rand()>.55)
  const stops=layout.stations.map(()=>i===2||i===3?0:i===4||i===5?-2.05:rand()>.5?0:-2.05)
  const phase=rand()*6.28
  for(let k=0;k<n;k++){
    const s=c.START+k,f=c.forkAt(s)
    const opening=smooth(0,48,k)
    let u=lerp(r.lane,c.trailOffset(s)+r.lane*.46+.58*Math.sin(k*.058+phase),opening)
    for(const a of layout.stations)if(Math.abs(s-a.s)<23)
      u=lerp(u,stops[a.id]+.18*r.lane,smooth(23,2,Math.abs(s-a.s)))
    if(f){
      const side=f.side*(fast[c.forks.indexOf(f)]?1:-1)
      u=side*c.splitAt(s)+u*.66
    }else{
      for(const g of c.gateData)if(Math.abs(s-g.s)<24)
        u=lerp(u,g.u+.32*r.lane,smooth(24,2,Math.abs(s-g.s)))
      for(const rock of c.rockData)if(Math.abs(s-rock.s)<15&&Math.abs(rock.u)<rock.r+2.2){
        const side=Math.sign(rock.u)
        const limit=Math.abs(rock.u)-rock.r-.54
        u=lerp(u,side*Math.min(limit,u*side),smooth(15,3,Math.abs(s-rock.s)))
      }
      for(const log of layout.hurdles)if(Math.abs(s-log.s)<17)
        u=lerp(u,-log.side*(.85+.23*r.lane),smooth(17,2,Math.abs(s-log.s)))
    }
    const width=c.bridgeAt(s)?1.92:Math.min(3.46,c.widthAt(s)-.58)
    line[k]=clamp(u,-width,width)
  }
  return line
}

function plan(event,c,layout,pace,i,rand){
  const r=riders[i],line=makeLine(c,layout,r,i,rand)
  const chase=!i&&event.rule==='chase'
  const table=new Float64Array(line.length)
  const effort=new Float32Array(line.length)
  const phase=rand()*Math.PI*2
  const slip=i===6||rand()<(i<2?.14:.36)
  const error=.22+rand()*.50
  const difficulty=event.mode==='duel'?.981:event.mode==='career'&&event.slot<2?1.008:1-event.route.world*.008
  const paceFactor=event.mode==='duel'?1.016:r.pace
  const cruise=(paceFactor+(rand()-.5)*.04)*difficulty
  const first=1+(i%3)
  // Some riders spend most of their reserve in the first 20 seconds.
  // Pay that effort back over the descent, with a short recovery on
  // shorter stages. Neither the attack nor the fade uses player distance.
  const leader=event.mode==='duel'||i===0||event.rule==='chase'&&i===1
  const breakaway=(leader?2.45:i===1?1.88:i===3?1.68:i===2?.75:0)*(.9+rand()*.2)
  let stamina=100,boost=0,last=0,pass=0,stops=0
  table[0]=-r.start
  for(let k=1;k<line.length;k++){
    const s=k+c.START,f=k/(line.length-1)
    const step=pace.reference?pace.raw[k]-pace.raw[k-1]:event.gold/(line.length-1)
    while(pass<layout.items.length&&layout.items[pass].s<=s){
      const item=layout.items[pass++]
      if(Math.abs(item.u-line[k])>1)continue
      if(item.type==='water'||item.type==='gel'){stamina=Math.min(100,stamina+38);stops++}
      if(item.type==='bolt'){boost+=45;stops++}
    }
    const attack=bell(f,r.attack,.066)
    const sprint=f>.87?stamina>10:attack>.65&&stamina>32
    const progress=smooth(0,135,k)
    const wave=Math.sin(k*.024+phase)*.068+Math.sin(k*.051+first)*.028
    const push=sprint?(boost>0?.14:.084):0
    // A slip is local to that athlete. The sudden loss of pace and subsequent
    // recovery happen even if the player is at the other end of the mountain.
    const mistake=slip?.57*bell(f,error,13/line.length):0
    const startRate=i===3?.84:i===6?.933:i<2?.937:1.025
    const load=lerp(startRate,cruise,progress)
    const rate=clamp(load+(i<2?.65:1)*wave+mistake-push+.08*smooth(20,0,stamina),.78,1.95)
    const delta=step*rate
    stamina=clamp(stamina-delta*(sprint?5.7:stamina<16?-3.1:1.06),0,100)
    boost=Math.max(0,boost-delta*(sprint?26:0))
    last=lerp(last,sprint?1:0,.17)
    effort[k]=last
    table[k]=table[k-1]+delta
  }
  if(breakaway&&!chase){
    const finish=table.at(-1)
    const effortTime=Math.min(21,finish*.62)
    const gain=breakaway*Math.min(1,effortTime/19)
    const recovery=leader?(event.mode==='duel'?.57:.78):1.02
    for(let k=1;k<table.length;k++){
      const t=table[k]
      const rise=smooth(1,effortTime,t)
      const fade=smooth(finish*.54,finish*.99,t)
      const advantage=gain*rise*(1-recovery*fade)
      // A minimum split time keeps downhill attacks below racing speed.
      table[k]=Math.max(table[k-1]+(c.metres(k+c.START)-c.metres(k-1+c.START))/36, t-advantage)
      if(t>2&&t<effortTime)effort[k]=Math.max(effort[k],Math.sin(Math.PI*rise)*gain/2.65)
    }
  }
  const times=chase?pace.table:table
  return {...r,id:i,line,table:times,effort,finish:times.at(-1),stops,slip:slip?error:null}
}

// Keep elimination arches away from airborne approaches, forks and feed
// stations. Search inside each section so that short courses keep six cuts.
function eliminationLines(c,layout) {
  const span=c.FINISH-c.START
  const zones=[...layout.stations,...layout.hurdles]
  const lines=[]
  for(const f of [.19,.33,.47,.61,.75,.89]){
    const centre=c.START+span*f
    let score=Infinity,best
    for(let s=Math.ceil(centre-.065*span);s<centre+.065*span;s++){
      if(s<(lines.at(-1)??c.START)+60)continue
      const hazard=c.forkAt(s)||c.bridgeAt(s)||c.JUMPS.some(j=>s>j-7&&s<j+39)
      const congestion=zones.some(o=>Math.abs(o.s-s)<24)
      const crowded=c.gateData.some(o=>Math.abs(o.s-s)<13)||c.rockData.some(o=>Math.abs(o.s-s)<7)
      const cost=Math.abs(s-centre)+(hazard?10000:0)+(congestion?2000:0)+(crowded?500:0)
      if(cost<score){score=cost;best=s}
    }
    lines.push(best)
  }
  return lines
}

export function planRace(event,c,seed=0,tactic=0) {
  if(!racing(event))return null
  if(event.mode==='daily')seed=event.route.seed
  const pace=rivalPace(event,c),layout=itemsFor(c)
  const rand=random(Math.imul(c.route.seed+event.start+1,8731)+seed)
  const lineup=event.mode==='duel'?[champion(c.route.world)]:riders.map((_,i)=>i)
  const entries=lineup.map(i=>plan(event,c,layout,pace,i,rand))
  const cuts=event.mode==='knockout'?eliminationLines(c,layout):[]
  if(cuts.length)layout.sprints=[]
  return {event,layout,entries,cuts,seed,tactic:tactics[tactic]||tactics[0]}
}

export function classification(r){
  const b=r.pack
  const rows=b.plan.entries.map(({id,name,color,finish,table})=>({id,name,color,finish,out:b.out.get(id),
    progress:r.eliminated?positionAt(r.course,table,r.elapsed):0}))
  rows.unshift({id:7,name:'你',player:true,finish:r.total,out:b.out.get(7)})
  rows.sort((a,b)=>(b.out??Infinity)-(a.out??Infinity)||
    (r.eliminated&&!a.out&&!b.out?b.progress-a.progress:a.finish-b.finish))
  const index=rows.findIndex(row=>row.player)
  const nearest=rows[index?index-1:1]
  const first=rows.filter(x=>x.id!==7&&!x.out&&x.finish<r.elapsed).length+1
  return {rows,place:index+1,roadPlace:first,average:r.distance*3.6/Math.max(.001,r.elapsed),
    margin:nearest.out||r.eliminated?null:Math.abs(r.total-nearest.finish)}
}

export function onRoad(c,plan,time,out){
  const positions=[]
  for(const entry of plan.entries){
    if((out?.get(entry.id)??Infinity)<=time||time>entry.finish+1.1)continue
    const s=positionAt(c,entry.table,time)
    const next=positionAt(c,entry.table,Math.min(entry.finish,time+.06))
    const speed=time<entry.finish?(c.metres(next)-c.metres(s))/Math.max(.001,Math.min(.06,entry.finish-time)):13
    const at=s+Math.max(0,time-entry.finish)*speed
    positions.push({entry,s:at,u:lineAt(c,entry,s),speed,sprint:sample(entry.effort,s-c.START)})
  }
  return positions
}

function checkCut(r,b,prevS){
  const {cuts,entries}=b.plan
  const finished=r.s>=r.course.FINISH
  for(const at of cuts)if(at>prevS&&at<=r.s&&!b.crossings.has(at))b.crossings.set(at,r.elapsed)
  while(b.out.size<cuts.length){
    const at=cuts[b.out.size]
    // The loser is known as soon as every other rider crosses. If the
    // player finishes early, resolve the remaining independent AI clocks.
    if(!b.cutoff){
      const group=entries.filter(e=>!b.out.has(e.id)).map(e=>({id:e.id,name:e.name,time:timeAt(r.course,e,at)}))
        .sort((a,b)=>b.time-a.time)
      b.cutoff={last:group[0],safe:group[1].time}
    }
    const {last,safe}=b.cutoff
    const playerTime=b.crossings.get(at)??Infinity
    if(playerTime>last.time){
      if(r.elapsed<last.time)return
      b.out.set(7,r.elapsed)
      b.place=b.size-b.out.size+1
      r.mode='finish'
      r.finished=r.eliminated=true
      r.emit('finish')
      return
    }
    const time=Math.max(safe,playerTime)
    if(!finished&&time>r.elapsed)return
    b.out.set(last.id,time)
    b.cutoff=null
    if(finished)continue
    r.emit('cut',last.name)
  }
}

export class Peloton {
  constructor(plan,c){
    this.plan=plan
    this.layout=plan.layout
    this.out=new Map()
    this.crossings=new Map()
    this.taken=new Map()
    this.stationChoice=[]
    this.clearedLogs=new Set()
    this.passed=new Set()
    this.wasAhead=new Set()
    this.lines=[]
    this.burstTimes=[]
    this.stamina=100
    this.energy=35
    this.nextItem=this.coins=this.supplies=this.badges=this.logHits=0
    this.gel=this.sprint=this.effort=this.bursts=this.draftTime=0
    this.combo=this.bestCombo=this.skillPoints=this.intermediate=0
    this.nextUpdate=0
    this.lastSkill=this.pickupTime=this.lastPass=this.highlight=-10
    this.size=plan.entries.length+1
    this.positions=new Float32Array(riders.length)
    this.road(c,0,c.START,0)
  }
  skill(n,r,title){
    if(r.elapsed-this.lastSkill>6)this.combo=0
    this.lastSkill=r.elapsed
    this.skillName=title
    this.combo++
    this.bestCombo=Math.max(this.bestCombo,this.combo)
    this.skillPoints+=n+Math.min(6,this.combo-1)
    this.energy=Math.min(100,this.energy+n+Math.min(4,this.combo-1))
  }
  damage(n){
    this.combo=this.sprint=0
    this.stamina=Math.max(0,this.stamina-n)
  }
  road(c,time,at,u,r){
    let place=1,front=null,back=null,draft=false
    for(const entry of this.plan.entries){
      if(this.out.has(entry.id))continue
      const s=positionAt(c,entry.table,time)
      const metres=c.metres(s)
      this.positions[entry.id]=(metres-c.metres(c.START))/c.LENGTH
      const gap=metres-c.metres(at)
      const lateral=lineAt(c,entry,s)-u
      if(gap>0||entry.finish<time){
        place++
        if(entry.finish<=time)continue
        if(!front||gap<front.gap)front={entry,gap,lateral}
        // The last row can start less than one bike length ahead. Count
        // that first pass, then require a clear lead before a re-pass.
        if(time===0||gap>1.2)this.wasAhead.add(entry.id)
        if(gap>1.3&&gap<10&&Math.abs(lateral)<1.05&&time<entry.finish)draft=true
      }else{
        if(!back||gap>back.gap)back={entry,gap,lateral}
        if(r&&gap<-.65&&this.wasAhead.delete(entry.id)){
          if(!this.passed.has(entry.id)){
            this.passed.add(entry.id)
            this.skill(8,r,'超越')
          }
          if(time-this.lastPass>2.35)this.chain=0
          this.chain++
          this.lastPass=time
          this.highlight=time
          r.emit('pass',entry.name)
        }
      }
    }
    this.front=front
    this.back=back
    this.draft=draft
    this.place=place
  }
  update(r,dt,prevS,prevU){
    const before=this.out.size
    if(this.plan.cuts.length)checkCut(r,this,prevS)
    if(r.finished)return
    if(r.elapsed>=this.nextUpdate||r.s>=r.course.FINISH||this.out.size!==before){
      this.nextUpdate=r.elapsed+1/30-1e-9
      this.road(r.course,r.elapsed,r.s,r.u,r.mode==='ride'?r:null)
    }
    if(r.mode!=='ride')return
    const distance=r.distance
    this.final=r.course.LENGTH-distance<Math.min(300,r.course.LENGTH*.29)
    collect(r,this,prevS,prevU)
    for(const mark of this.layout.sprints)if(mark.s>prevS&&mark.s<=r.s&&!this.lines.some(x=>x.s===mark.s)){
      const place=1+this.plan.entries.filter(e=>!this.out.has(e.id)&&timeAt(r.course,e,mark.s)<r.elapsed).length
      const bonus=this.size===2&&place===2?0:[0,25,15,8][place]||0
      this.intermediate+=bonus
      this.lines.push({s:mark.s,place,bonus,time:r.elapsed})
      r.emit('splitRace',place)
    }
    if(this.combo&&r.elapsed-this.lastSkill>6)this.combo=0
    const draft=this.draft&&r.speed>6
    if(draft){
      this.draftTime+=dt
      this.energy=Math.min(100,this.energy+dt*3.6)
    }
    if(this.gel>0)this.gel=Math.max(0,this.gel-dt)
    this.sprint=Math.max(0,this.sprint-dt)
    const effort=this.sprint>0&&this.stamina>0&&r.grounded&&!r.stun&&r.brake<.15
    this.effort=lerp(this.effort,effort?1:0,dt*8)
    const cost=effort?9.5:!r.grounded?-2.6:r.pedal*6-4.25
    const recovery=this.gel>0?6:0
    const drain=cost>0?cost*this.plan.tactic.load*(draft?.5:1):cost
    this.stamina=clamp(this.stamina+dt*(recovery-drain),0,100)
    if(!this.stamina)this.sprint=0
  }
  fire(r){
    if(this.sprint>0)return
    if(this.stamina<10||this.energy<50){
      r.emit('depleted',this.stamina<10?'体力不足，松开踩踏恢复':'爆发需要 50 点，跟车或精准过门')
      return
    }
    this.sprint=this.plan.tactic.duration
    this.energy-=50
    this.bursts++
    this.burstTimes.push(r.elapsed)
    r.emit('burst')
  }
}
