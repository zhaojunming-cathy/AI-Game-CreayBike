import * as windward from './windward.js'
import {bell, clamp, curve, lerp, noise, random, smooth} from '../math.js'
import {routes} from './routes.js'

export const surfaces = {
  dirt:   {name:'硬土', grip:1,    drag:.28, rough:.2},
  grass:  {name:'草地', grip:.82,  drag:.93, rough:.42},
  gravel: {name:'碎石', grip:.74,  drag:.61, rough:.78},
  mud:    {name:'泥地', grip:.62,  drag:1.2, rough:.49},
  wood:   {name:'木桥', grip:.87,  drag:.2,  rough:.32},
  stone:  {name:'岩板', grip:.92,  drag:.19, rough:.54},
  sand:   {name:'细沙', grip:.65,  drag:1.1, rough:.5},
  snow:   {name:'雪地', grip:.69,  drag:.78, rough:.34},
  ice:    {name:'蓝冰', grip:.4,   drag:.1,  rough:.14}
}
export const surfaceTypes = Object.keys(surfaces)
// Half-width in the same lateral coordinate used to sweep through a gate.
export const PRECISION_RADIUS=.65

const surfacesByWorld = [
  ['dirt','gravel','dirt','stone','grass','dirt'],
  ['dirt','mud','dirt','gravel','mud','dirt'],
  ['stone','gravel','sand','stone','sand','gravel'],
  ['snow','snow','ice','snow','stone','ice']
]

const gateOffsets = [-.68,1.48,-1.02,1.64,-1.32,.94,-1.51,1.48,-1.55,.44]
const gateRadii = [1.54,1.28,1.27,1.2,1.25,1.27,1.19,1.21,1.22,1.4]
export const classic = {
  ...windward, route:routes[0], START:0, baseLength:windward.LENGTH,
  gateData:windward.GATES.map((s,index)=>({s,index,u:gateOffsets[index],radius:gateRadii[index]})),
  forks:[], bridges:[], forkAt:()=>null, splitAt:()=>0, bridgeAt:()=>null,
  surfaceAt(s,u=0) {
    if (Math.abs(u-windward.trailOffset(s))>1.58) return 'grass'
    if ((s>795 && s<939) || (s>1184 && s<1268)) return 'gravel'
    if (s>1370 && s<1445) return 'stone'
    return 'dirt'
  }
}

function routeGeometry(route) {
  const {length, turns, pitches, jumps, seed, world} = route
  const step = length/(turns.length-1)
  const x = curve(turns.map((v,i)=>[i*step,v]))
  const total = pitches.reduce((a,b)=>a+b,0)
  let y = 515
  const points = [[0,y,-.37]]
  for (let i=0;i<pitches.length;i++) {
    y -= route.drop*pitches[i]/total
    points.push([step*(i+1), y])
  }
  const elevation = curve(points)
  const forks = route.forks.map(([s,side])=>({s,side,start:s-48,end:s+48}))
  const bridges = route.bridges.map(([start,end])=>({start,end}))
  const bridgeAt = s=>bridges.find(b=>s>=b.start && s<=b.end)
  const forkAt = s=>forks.find(f=>s>=f.start && s<=f.end)
  const splitAt = s=>{
    const f = forkAt(s)
    return f ? 3.25*smooth(48,8,Math.abs(s-f.s)) : 0
  }
  const tight = route.risk ? .45 : 0
  const width = [5.5,4.58,4.84,5.15][world]-tight
  // The last spline tangent continues through the finish, then levels
  // out. Otherwise a sharp final turn also bends the entire far valley.
  function endRun(s) {
    const extra=s-length-32
    return extra<=0?s:length+32+extra/(1+extra/57)
  }
  function trackX(s) {
    return x(endRun(s)) + 1.76*noise(s*.019,seed)+.32*noise(s*.052,seed+4)
  }
  function baseY(s) {
    const t = s/length
    let altitude = elevation(endRun(s))+(.94*noise(s*.027,seed+8)+.16*noise(s*.067,seed))*smooth(0,.035,t)*smooth(1,.965,t)
    for (const lip of jumps) {
      if (s>lip-12 && s<lip+7) altitude+=1.22*smooth(lip-12,lip,s)*smooth(lip+7,lip,s)
    }
    for (const b of bridges) {
      if (s>=b.start && s<=b.end) altitude=lerp(elevation(b.start),elevation(b.end),(s-b.start)/(b.end-b.start))
      else if (s>b.start-8 && s<b.end+8) altitude=lerp(altitude,elevation(s),smooth(8,0,Math.min(Math.abs(s-b.start),Math.abs(s-b.end))))
    }
    return altitude
  }
  function widthAt(s) {
    const open = 2.6*smooth(109,0,s)+1.1*smooth(length-40,length,s)
    let w = width + .98*noise(s*.012,seed+10)+.38*noise(s*.051,seed+4)+open
    w+=splitAt(s)*.83
    for(const b of bridges) w=lerp(w,2.6,smooth(b.start-18,b.start,s)*smooth(b.end+18,b.end,s))
    return w
  }
  const trailOffset = s=>.34*noise(s*.12,seed)+.21*Math.sin(s*.075+seed)
  const trailWidth = s=>.91+.16*noise(s*.069,seed)
  const dx = (s,b=1.5)=>(trackX(s+b)-trackX(s-b))/(2*b)
  const bend = (s,b=8)=>(trackX(s+b)+trackX(s-b)-2*trackX(s))/(b*b)
  function section(s) {
    const bridge = bridgeAt(s)
    return {s,x:trackX(s),y:baseY(s),w:widthAt(s),trail:trailOffset(s),split:splitAt(s),bridge,
      bank:clamp(-bend(s,12)*2.8,-.13,.13)}
  }
  function crossHeight(p,u) {
    const {w,split,trail,bank,y,s} = p
    const distance = Math.abs(u)
    const q = distance/w
    const edge = Math.max(0,q-1.04)
    const cut = edge*w*(.33+edge*.77+.21*edge**2)
    if (p.bridge) return y - cut
    const shelf = smooth(1.06,2.74,q)
    const bankRoll = world===1 ? lerp(cut,1.7+2.4*noise(s*.037,u*.11)-2.1*noise(s*.008,seed),shelf)
      : world===3 ? cut*.48 : cut
    const trace = Math.abs(distance-split)
    const rut = .051*bell(trace,0,.56)
    const rough = .064*noise(s*.92,u*1.71)+.104*noise(s*.16,u*.68)
    const crown = 1.14*smooth(1.28,3.2,split)*bell(u,trail,1.33)
    const banked = u*bank*smooth(0,1.6,distance)
    const grade = -.138*w*q*q*(1-.78*smooth(0,3.2,split))
    let approach = 1
    for (const b of bridges) {
      const remaining = Math.min(Math.abs(s-b.start),Math.abs(s-b.end))
      if (remaining<6) approach=smooth(0,6,remaining)
    }
    return y-lerp(cut,bankRoll,approach)+approach*(rough+crown+banked+grade-rut)
  }
  const ground = (s,u=0)=>crossHeight(section(s),u)
  const slopeAt = (s,u=0,r=1.1)=>Math.atan2(ground(s+r,u)-ground(s-r,u),Math.hypot(2*r,trackX(s+r)-trackX(s-r)))
  function safeLine(s) {
    const fork = forkAt(s)
    return fork ? -fork.side*splitAt(s) : trailOffset(s)*.57
  }
  function surfaceAt(s,u=0) {
    if (bridgeAt(s)) return 'wood'
    const fork=forkAt(s)
    if (fork && Math.abs(s-fork.s)<27) return (u*fork.side>0?'stone':world===3?'snow':'dirt')
    const off = Math.abs(u-trailOffset(s))>2.1
    if (off) return ['grass','mud','sand','snow'][world]
    const part = Math.floor((s+seed%57)/98)
    return surfacesByWorld[world][Math.abs(part)%6]
  }
  const flowerZone = s=>world===0?.56+.4*noise(s*.02,1):world===1?.21:0
  const grade = (s,r=1.1)=>(baseY(s+r)-baseY(s-r))/(2*r)
  return {trackX,baseY,widthAt,trailOffset,trailWidth,section,crossHeight,ground,dx,bend,slopeAt,
    grade,safeLine,surfaceAt,flowerZone,forks,bridges,forkAt,splitAt,bridgeAt}
}

// Keep the approach to a gate and the landing of a jump clear. The stone
// divider at each fork is visible and uses the exact same collision sweep.
function obstacles(route, geometry) {
  const {length,world,jumps,seed} = route
  const {ground,trackX,widthAt,forks,bridgeAt} = geometry
  const rand = random(seed*871+21)
  const gateData = []
  const rockData = []
  function addRock(s,u,r,h=r*.94) {
    rockData.push({s,u,r,h,x:trackX(s)+u,y:ground(s,u),z:-s})
  }
  for(const f of forks) addRock(f.s,0,1.27,1.69)
  const spacing = [118,94,116,102][world]
  const busy = (s,limit)=>forks.some(f=>Math.abs(s-f.s)<limit)
  function findGate(ideal) {
    const last=gateData.at(-1)?.s??0
    const minimum=last+(last===0?54:70)
    const maximum=length-88
    // Wild stages may draw consecutive features. Slide a planned gate
    // within its beat instead of placing it on a fork or skipping the beat.
    for(let distance=0;distance<=55;distance++){
      for(const target of [ideal+distance,ideal-distance]) {
        if(target<minimum||target>maximum||busy(target,47))continue
        if(jumps.some(j=>target>=j-12&&target<=j+29))continue
        return target
      }
    }
    return null
  }
  for(let s=78;s<length-48;s+=spacing) {
    const ideal=s+Math.round(rand()*21)
    const target=route.sequence?findGate(ideal):ideal
    if (target===null||busy(target,46)||jumps.some(j=>target>=j-4 && target<=j+26)) continue
    const index = gateData.length
    const radius = 1.36-.06*world+.14*rand()-(route.risk?.13:0)
    const side = (index%2===0?1:-1)*(seed%2?1:-1)
    const amplitude = bridgeAt(target)?.65:Math.min(widthAt(target)-radius-.34,.95+rand()*.94)
    gateData.push({s:target,index,u:amplitude*side,radius})
  }
  gateData.push({s:length-23,index:gateData.length,u:.4,radius:1.67})
  for(let s=61;s<length-55;s+=36+Math.floor(rand()*19)) {
    if (busy(s,46) || bridgeAt(s) || jumps.some(j=>s>j-7 && s<j+36)) continue
    if (gateData.some(g=>Math.abs(g.s-s)<23)) continue
    const r = .56+rand()*.61
    let side = rand()<.5?-1:1
    const turn=geometry.bend(s,16)
    // Leave a runoff lane outside sustained bends on the generated
    // stages. A random boulder here can sit directly in the drift path.
    if(route.sequence && side*turn<-.013)side*=-1
    const offset=Math.min(widthAt(s)-.28,r+.36+rand()*1.92)
    addRock(s,side*offset,r)
  }
  rockData.sort((a,b)=>a.s-b.s).forEach((r,index)=>r.id=index)
  for(const fork of forks) fork.rockId=rockData.find(o=>o.s===fork.s).id
  return {rockData,gateData}
}

export function makeTrail(route) {
  if (route.id===classic.route.id) return classic
  const geometry = routeGeometry(route)
  const {trackX,baseY} = geometry
  const {gateData,rockData} = obstacles(route,geometry)
  const {length} = route
  const arc = new Float64Array(length+1)
  for(let i=1;i<=length;i++) {
    arc[i]=arc[i-1]+Math.hypot(1,trackX(i)-trackX(i-1),baseY(i)-baseY(i-1))
  }
  function metres(s) {
    const at=clamp(s,0,length), i=Math.floor(at)
    return i===length ? arc[length] : lerp(arc[i],arc[i+1],at-i)
  }
  return {...geometry,route,START:0,FINISH:length,JUMPS:route.jumps,GATES:gateData.map(g=>g.s),
    LENGTH:arc[length],baseLength:arc[length],metres,gateData,rockData,
    SECTIONS:[[0,route.name],[length*.5,'山腰'],[length*.9,'终点直道']]}
}

export function segment(trail, start=0, end=trail.route.length) {
  if(start===0 && end===trail.route.length) return trail
  if(start<0 || end>trail.route.length || start>=end) throw new RangeError('Invalid trail segment')
  const gateData = trail.gateData.filter(g=>g.s>start && g.s<end).map((g,index)=>({...g,index}))
  // A section has fewer scoring gates but shares its landscape with full runs.
  return {...trail,START:start,FINISH:end,LENGTH:trail.metres(end)-trail.metres(start),gateData,
    allGates:trail.allGates??trail.gateData,
    GATES:gateData.map(g=>g.s)}
}
