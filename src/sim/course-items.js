import {clamp,lerp,smooth} from '../math.js'

// A marker's s plane is shared by steering, rendering and the wheel sweep.
// Stations use a single group so a rewind or wide pickup cannot pay twice.
export const supply={
  coin:{name:'山脊币',color:0xffbb24,coins:3},
  prize:{name:'金色车徽',color:0xff9326,coins:25},
  water:{name:'运动水壶',color:0x24c9ff,stamina:38},
  gel:{name:'能量胶',color:0xff7f3d,regen:7},
  bolt:{name:'闪电',color:0xffdc3e,energy:45},
  crest:{name:'山峰徽章',color:0xcd8aff,coins:12}
}

export function itemsFor(c) {
  const {START,FINISH,widthAt,gateData,rockData,JUMPS}=c
  const span=FINISH-START,items=[],stations=[],hurdles=[],sprints=[]
  const busy=[]
  const near=(list,s,d)=>list.some(x=>Math.abs(x.s-s)<d)
  const clear=(s,pad)=>s>START+18&&s<FINISH-15&&!c.bridgeAt(s)&&!c.forkAt(s)&&
    !near(rockData,s,pad*.66)&&!near(gateData,s,pad)&&
    !JUMPS.some(j=>s>j-pad&&s<j+31+pad)&&!busy.some(x=>Math.abs(s-x.s)<x.radius+pad)
  function find(target,pad,slack,width=2.7){
    for(let i=0;i<=slack;i++)for(const s of i?[target+i,target-i]:[target]){
      if(clear(s,pad)&&widthAt(s)>width){
        busy.push({s,radius:pad})
        return s
      }
    }
  }
  const plane=(t,pad,slack,w)=>find(Math.round(START+t*span),pad,slack,w)
  function add(s,u,type,extra={}){
    items.push({s,u,type,...extra})
  }
  // One wide selection of lanes at a time. Keep all three within the bank.
  for(const t of span>1000?[.34,.77]:[.57]){
    const s=plane(t,12,Math.round(span*.13),3.25)
    if(s==null)continue
    const id=stations.length
    stations.push({s,id})
    for(const [i,type] of ['water','bolt','prize'].entries())add(s,(i-1)*2.05,type,{station:id})
  }
  // Short timber barriers leave a full-width route around the inner tip.
  // Players can cross the log with a manual hop, or follow the coins around.
  for(const [i,t] of (span>1050?[.18,.49,.84]:span>600?[.22,.74]:[.44]).entries()){
    const s=plane(t,14,Math.min(100,span*.15),3.1)??plane(t,12,span*.32,3.1)
    if(s==null)continue
    const side=(i+c.route.world)%2?-1:1
    const length=Math.min(2.5,widthAt(s)*.57)
    hurdles.push({s,side,length,tip:.64})
    for(let k=0;k<3;k++)add(s-11+k*5,-side*(.62+.22*k),'coin')
  }
  // A gate or an open plane can serve as an intermediate sprint line.
  for(const f of span>1050?[.42,.68]:[.50]){
    const desired=Math.round(START+span*f)
    const gate=gateData.filter(g=>Math.abs(g.s-desired)<span*.085).sort((a,b)=>Math.abs(a.s-desired)-Math.abs(b.s-desired))[0]
    const s=gate?.s??find(desired,5,span*.1)??find(desired,5,span*.28)
    if(s!=null)sprints.push({s,gate:!!gate})
  }
  for(const [i,t] of (span>1050?[.08,.255,.53,.64,.9]:[.16,.34,.83]).entries()){
    const s=plane(t,7,Math.min(62,span*.09))
    if(s!=null)add(s,c.trailOffset(s),(['bolt','water','gel','water','bolt'])[i])
  }
  // Three off-line badges per complete route, attached to their section.
  if(START===0&&FINISH===c.route.length){
    for(let i=0;i<3;i++){
      const s=plane(.15+.33*i,5,Math.floor(span*.14))
      if(s!=null)add(s,(i===1?-1:1)*Math.min(2.4,widthAt(s)*.59),'crest',{badge:i})
    }
  }
  // Short runs follow the approaching racing line. Don't place a pickup
  // behind a rock, over a drop or through the centre of a split trail.
  function run(at,n,line,extra={}){
    for(let i=0;i<n;i++){
      const s=at+i*5
      const u=clamp(line(s),-widthAt(s)+.65,widthAt(s)-.65)
      if(s<START+13||s>FINISH-8||near(items,s,4.5)||near(hurdles,s,8)||
         rockData.some(o=>Math.abs(o.s-s)<5&&Math.abs(o.u-u)<o.r+1)||
         !extra.aerial&&JUMPS.some(j=>s>=j&&s<j+31))continue
      add(s,u,'coin',extra)
    }
  }
  run(START+23,5,s=>c.trailOffset(s))
  for(const g of gateData)run(g.s-22,4,s=>lerp(c.safeLine(s),g.u,smooth(31,7,g.s-s)))
  for(const f of c.forks)if(f.s>START&&f.s<FINISH)run(f.s-16,6,s=>f.side*c.splitAt(s))
  for(const j of JUMPS)if(j>START+12&&j<FINISH-28)run(j+5,4,s=>c.safeLine(s),{aerial:true,lip:j})
  items.sort((a,b)=>a.s-b.s)
  for(const [i,o] of items.entries()){
    o.id=i
    o.key=o.station!=null?'station'+o.station:i
    o.lift=o.aerial?1.06+1.35*Math.sin(Math.PI*(o.s-o.lip)/27):o.type==='coin'?.84:1.05
  }
  return {items,stations,hurdles,sprints}
}

export function collect(r,b,prevS,prevU) {
  const {items,hurdles}=b.layout
  while(b.nextItem<items.length&&items[b.nextItem].s<=r.s){
    const o=items[b.nextItem++]
    if(o.s<prevS||b.taken.has(o.key))continue
    const u=lerp(prevU,r.u,clamp((o.s-prevS)/Math.max(.0001,r.s-prevS)))
    const distance=Math.abs(o.u-u)
    if(distance>(o.station!=null?1.025:o.type==='coin'?1.08:1.14))continue
    if(o.aerial?r.air<.28||Math.abs(r.air+.86-o.lift)>2.15:r.air>1.8)continue
    const item=supply[o.type]
    b.taken.set(o.key,r.elapsed)
    if(o.station!=null)b.stationChoice[o.station]=o.id
    b.coins+=item.coins||0
    if(o.type!=='coin')b.supplies++
    if(o.type==='crest')b.badges|=1<<o.badge
    if(item.energy)b.energy=Math.min(100,b.energy+item.energy)
    if(item.stamina)b.stamina=Math.min(100,b.stamina+item.stamina)
    if(item.regen)b.gel=item.regen
    b.lastItem=o
    b.pickupTime=r.elapsed
    r.emit('pickup',o.type)
  }
  for(const o of hurdles) {
    if(o.s<=prevS||o.s>r.s)continue
    const offset=r.u*o.side
    if(offset<o.tip-.16||offset>o.tip+o.length+.16)continue
    if(r.air>.38){
      if(!b.clearedLogs.has(o.s)){
        b.clearedLogs.add(o.s)
        b.skill(9,r,'越过倒木')
      }
    }else{
      r.speed*=.65
      r.stun=.16
      r.hit=.76
      r.spring=8
      b.logHits++
      b.damage(8)
      r.emit('log')
    }
  }
}
