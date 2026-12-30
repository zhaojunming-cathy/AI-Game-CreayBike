import {clamp,smooth,lerp,bell} from '../src/math.js'
import {trackX,dx,ground,metres,FINISH,JUMPS,bend,safeLine,rockData} from '../src/world/course.js'

function drift(s){
 let u=safeLine(s)+.21*Math.sin(s*.176+1.5)
 for(const o of rockData){
   if(Math.abs(s-o.s)>12||Math.abs(o.u)>2.2)continue
   u=lerp(u,-Math.sign(o.u)*.61,bell(s,o.s,5.7))
 }
 return u
}
export function leadAt(s){
 const open=4.25+6.91*smooth(0,42,s)-6.58*smooth(68,145,s)
 let ahead=open+3.9*smooth(172,193,s)+1.1*Math.sin(s*.041)*smooth(235,273,s)
 for(const at of JUMPS.slice(1))ahead-=4*bell(s,at+5,26)
 return s+ahead
}
export function guidePose(s,time,speed,dt=1/60,d=leadAt(s)){
 const u=drift(d),x=trackX(d)+u
 const h=.614/Math.hypot(1,dx(d),(ground(d+1)-ground(d-1))*.5)
 const left=ground(d-h,drift(d-h)),right=ground(d+h,drift(d+h))
 const startY=(left+right)*.5
 const heading=Math.atan2(trackX(d+1.6)+drift(d+1.6)-trackX(d-1.6)-drift(d-1.6),3.2)
 let y=startY,spin=0,compress=.16+.08*Math.sin(d*1.3),vy=0
 let pitch=Math.atan2(right-left,h*2/Math.cos(heading))
 const steer=clamp(bend(d,5)*29+Math.sin(d*.24)*.29,-1,1)
 const lean=clamp(bend(d+3,8)*15+.105*Math.sin(d*.219),-.42,.42)
 for(const at of JUMPS){
   const run=at<200?26:22
   if(d<at-5||d>at+run+7)continue
   const q=clamp((d-at)/run)
   if(q>0&&q<1){
     const ya=ground(at,drift(at)),yb=ground(at+run,drift(at+run))
     spin=q
     y=Math.max(startY,lerp(ya,yb,q)+(at===151?9.6:6.68)*q*(1-q))
     vy=(yb-ya+9.6*(1-2*q))*speed/run
     pitch=lerp(pitch,.095-.34*q,smooth(0,.08,q)*smooth(1,.92,q))
   }
   compress+=.47*bell(d,at-2,1.28)+.78*bell(d,at+run+1,1.44)
   const lift=.085*bell(d,at-.4,1.28)
   pitch+=lift;y+=.614*lift
 }
 const distance=metres(d)+Math.max(0,d-FINISH)
 let pedal=distance*.436
 for(const at of JUMPS){
   const end=at+(at<200?26:22)
   if(d>=end+5){pedal-=.436*(metres(end)-metres(at));continue}
   if(d>at-5){
     const base=pedal-.436*(distance-metres(at))
     const travel=.436*(metres(Math.min(d,end))-metres(at))
     pedal-=Math.max(0,travel)
     const lock=Math.round(base/Math.PI)*Math.PI
     pedal=lerp(pedal,lock,smooth(at-4,at,d)*smooth(end+5,end,d))
   }
 }
 return {x,y,z:-d,heading,pitch,air:y-startY,spin,lean,steer,compress,speed,time,dt,vy,wheel:distance/.366,pedal}
}
