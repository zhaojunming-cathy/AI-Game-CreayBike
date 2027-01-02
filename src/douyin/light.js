import {onRoad} from '../sim/field.js'
import {supply} from '../sim/course-items.js'
// A CPU projection of the same trail for devices without WebGL 2. All
// markers use the race's actual longitudinal and lateral coordinates.
import {clamp} from '../math.js'

const palettes=[
  ['#499875','#7dac4c','#d8ad71','#426952'],
  ['#235348','#447453','#b4875c','#19433c'],
  ['#ae4d36','#d77046','#efae70','#713d32'],
  ['#799ab5','#bedae7','#ecf6fc','#537a95']
]
const sections=new WeakMap()
function terrain(course,s){
  if(!sections.has(course))sections.set(course,new Map())
  const cache=sections.get(course)
  if(!cache.has(s)){
    const a=course.section(s)
    cache.set(s,{...a,center:course.crossHeight(a,0),left:course.crossHeight(a,-a.w),
      right:course.crossHeight(a,a.w)})
  }
  return cache.get(s)
}

export function drawLight(screen,game,p){
  const {width:w,height:h}=screen.layout,c=screen.ctx
  const {course,bike,weather}=game.race
  const [cliff,turf,dirt,tree]=palettes[course.route.world]
  const night=weather==='night',dusk=weather==='dusk'
  const sky=c.createLinearGradient(0,0,0,h*.7)
  sky.addColorStop(0,night?'#122145':dusk?'#835e81':'#438fcc')
  sky.addColorStop(1,night?'#48677b':dusk?'#ffae68':'#d6edf2')
  c.fillStyle=sky
  c.fillRect(0,0,w,h)
  function poly(color,...points){
    c.fillStyle=color
    c.beginPath()
    c.moveTo(points[0],points[1])
    for(let i=2;i<points.length;i+=2)c.lineTo(points[i],points[i+1])
    c.fill()
  }
  function line(color,width,x,y,u,v){
    c.beginPath();c.moveTo(x,y);c.lineTo(u,v)
    c.strokeStyle=color;c.lineWidth=width;c.stroke()
  }
  function dot(color,x,y,r){
    c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill()
  }
  dot(night?'#b9e4ed':'#fff1cb',w*.74-p.camYaw*54,h*.19,24)
  for(let layer=0;layer<3;layer++){
    for(let k=-3;k<14;k++){
      const x=(k+.5)*w/9-p.camYaw*(28+24*layer)
      const y=h*(.36+layer*.092+Math.sin(k*3.4+layer*13)*.116)
      poly(['#91b9c5','#6094a2',tree][layer],x-w*.25,h,x,y,x+w*.3,h)
    }
  }
  const eye=-(p.camZ??-p.s),f=h*.84,sy=Math.sin(p.camYaw),cy=Math.cos(p.camYaw)
  const project=(s,u=0,y=course.ground(s,u),axis=course.trackX(s))=>{
    const x=axis+u-p.camX,z=s-eye
    const k=f/Math.max(.45,z*cy+x*sy)
    return {x:w/2+(x*cy-z*sy)*k,y:h*.5+f*Math.tan(p.camPitch)+(p.camY-y)*k,k}
  }
  function rider(a,color,lean,phase){
    const {x,y,k}=a
    const bar=x-lean*k*.54
    line('#13242a',k*.19,x,y,x,y-k*.72)
    line('#e6ddd0',k*.03,x,y-k*.06,x,y-k*.67)
    line('#10232b',k*.13,x-k*.4,y-k*.83,x+k*.4,y-k*.83)
    for(const side of [-1,1]){
      line('#243646',k*.16,x,y-k*.85,x+side*k*.18,y-k*(.44+.16*side*Math.sin(phase)))
      line(color,k*.14,bar,y-k*1.26,x+side*k*.37,y-k*.85)
    }
    line(color,k*.4,x,y-k*.82,bar,y-k*1.32)
    dot('#192b39',bar,y-k*1.49,k*.21)
    dot(color,bar,y-k*1.54,k*.16)
  }
  const objects=[
    ...course.gateData.map(g=>({...g,type:'gate'})),
    ...course.rockData.map(g=>({...g,type:'rock'})),
    ...course.JUMPS.map(s=>({s,u:0,type:'jump'})),
    {type:'finish',s:course.FINISH,u:0}
  ]
  if(p.field){
    const {plan,elapsed,out,taken}=p.field
    for(const {s,u,entry} of onRoad(course,plan,elapsed,out)){
      objects.push({s,u,type:'competitor',color:'#'+entry.color.toString(16).padStart(6,'0')})
    }
    for(const item of plan.layout.items){
      if(item.s<eye||item.s>eye+112||(taken.get(item.key)??Infinity)<=elapsed)continue
      objects.push({...item,alt:course.ground(item.s,item.u)+item.lift,type:'pickup',color:'#'+supply[item.type].color.toString(16).padStart(6,'0')})
    }
    for(const log of plan.layout.hurdles)objects.push({...log,type:'log',u:log.side*log.tip})
    for(const mark of plan.layout.sprints)objects.push({...mark,type:'sprint',u:0})
  }
  if(p.showGuide)objects.push({type:'guide',s:-p.lead.z,u:p.lead.x-course.trackX(-p.lead.z),alt:p.lead.y})
  if(p.external)objects.push({type:'player',s:p.s,u:p.playerX-course.trackX(p.s),alt:p.playerY})
  if(p.ghost&&p.ghost.s>p.s+1.1)objects.push({...p.ghost,alt:p.ghost.height,type:'ghost'})
  const visible=objects.filter(o=>o.s>eye+.9&&o.s<eye+112).sort((a,b)=>b.s-a.s)
  let i=0
  const last=Math.floor(eye+113)
  function section(s){
    const a=terrain(course,s)
    return {...project(s,0,a.center,a.x),left:project(s,-a.w,a.left,a.x),
      right:project(s,a.w,a.right,a.x),trail:a.trail,split:a.split||0}
  }
  let b=section(last)
  for(let s=last-1;s>eye+.32;s--){
    const a=section(s)
    if(a.y<b.y&&s>eye+6){b=a;continue}
    const bridge=course.bridgeAt(s)
    poly(cliff,b.left.x,b.left.y,a.left.x,a.left.y,a.left.x-4*a.k,a.left.y+16*a.k,b.left.x-4*b.k,b.left.y+16*b.k)
    poly(cliff,b.right.x,b.right.y,a.right.x,a.right.y,a.right.x+4*a.k,a.right.y+16*a.k,b.right.x+4*b.k,b.right.y+16*b.k)
    poly(bridge?s%2?'#604531':'#82634a':s%4?turf:cliff,b.left.x,b.left.y,b.right.x,b.right.y+1,a.right.x,a.right.y+1,a.left.x,a.left.y+1)
    const fork=course.forkAt(s)
    for(const side of fork?[-1,1]:[0]){
      const x=a.x+(a.trail+a.split*side)*a.k,u=b.x+(b.trail+b.split*side)*b.k
      const color=fork?(side===fork.side?'#f49343':'#6ec2e7'):bridge?'#b99469':dirt
      poly(color,u-b.k,b.y-1,u+b.k,b.y-1,x+a.k,a.y+1,x-a.k,a.y+1)
      if(s%3)line('rgba(90,55,29,.28)',Math.max(.5,a.k*.055),x,a.y,u,b.y)
    }
    if(!bridge&&s%11===0){
      const t=s%2?a.left:a.right
      poly(tree,t.x-t.k*.76,t.y,t.x,t.y-t.k*3,t.x+t.k*.76,t.y)
    }
    while(i<visible.length&&visible[i].s>=s){
      const o=visible[i++],d=project(o.s,o.u,o.alt)
      const {x,y,k}=d
      if(o.type==='competitor')rider(d,o.color,0,p.time*8)
      else if(o.type==='pickup')dot(o.color,x,y,k*.29)
      else if(o.type==='log')line('#7f4221',k*.45,x,y-k*.2,x+o.side*k*o.length,y-k*.2)
      else if(o.type==='sprint')line('#dcfc63',k*.22,x-k*3,y,x+k*3,y)
      else if(o.type==='rock'){
        poly('#554f4d',x-o.r*k,y,x-k*.3,y-o.h*k,x+o.r*k,y)
      }else if(o.type==='gate'||o.type==='finish'){
        const finish=o.type==='finish',half=(finish?4:o.radius)*k
        for(const sign of [-1,1]){
          const xx=x+sign*half
          line('#fff7d8',Math.max(1,k*.07),xx,y,xx,y-k*2.8)
          poly('#ff692e',xx,y-k*2.8,xx+sign*k*.74,y-k*2.8,xx,y-k*1.24)
        }
        if(finish)line('#182d37',k*.72,x-half,y-k*2.6,x+half,y-k*2.6)
      }else if(o.type==='jump'){
        poly('#fff579',x-k,y,x,y-k*.55,x+k,y)
      }else rider(d,o.type==='guide'?'#ff5139':o.type==='ghost'?'#9cdffd':bike?.color||'#52d8c9',o.type==='guide'?p.lead.lean:p.lean,p.time*8)
    }
    b=a
  }
  if(!p.external){
    const x=w*.5+p.steer*24,y=h*.8+p.compress*12
    line('#1b282f',14,x,y,w*.5,h)
    for(const side of [-1,1]){
      const xx=x+side*w*.205,yy=y-16+side*p.lean*15
      line('#14252e',11,x,y,xx,yy)
      line(bike?.color||'#30c5ae',16,xx,yy,xx+side*27,yy)
      line('#212f3a',22,xx+side*5,yy,xx+side*92,h+10)
    }
  }
  if(night||weather==='rain'||weather==='mist'){
    c.fillStyle=night?'rgba(13,24,59,.45)':'rgba(184,201,212,.28)'
    c.fillRect(0,0,w,h)
  }
  if(weather==='snow'||weather==='rain'){
    for(let j=0;j<68;j++){
      const x=(j*313+p.time*66)%w,y=(j*73+p.time*288)%h
      if(weather==='snow')dot(whiteSnow,x,y,1.7)
      else line('rgba(210,238,255,.6)',1,x,y,x-2,y+13)
    }
  }
}
const whiteSnow='#f6fcff'
