import {trackX,ground,baseY,dx,bend,slopeAt,JUMPS,currentCourse} from '../world/course.js'
import {clamp,ease,smooth,lerp,bell} from '../math.js'
import {guidePose,leadAt,guideFlight} from './guide.js'
import {trickPose} from './freestyle.js'

const {sin,atan2,atan}=Math
export function followCamera(){
 let lastS=-999,time=-100,y=0,yaw=0,tilt=0,roll=0,lens=67,leadS=0,prevVy=0
 function frame(r,dt,aspect,reducedMotion=false){
    const {s,speed,lean,u,steer,air,brake}=r
    const windward=currentCourse.route.id==='windward'
    const snap=time>r.time||Math.abs(s-lastS)>9||r.time-time>.4
    const damp=(before,to,k)=>snap?to:ease(before,to,k,dt)
    time=r.time;lastS=s
    let target=leadAt(s)
    // Separate rolling motion keeps the lead bike from freezing mid-rotation
    // when the player holds the brakes or crashes.
    const old=leadS
    if(snap||r.mode==='ready')leadS=target
    else {
       const airborne=JUMPS.some(at=>leadS>=at&&leadS<at+guideFlight(at))
       // Carry horizontal momentum across a jump even if the player is
       // braking. The first long gap needs more speed than later whips.
       const drift=airborne?(leadS<JUMPS[1]?18.6:15.1):4.6*smooth(21,5,leadS-s)
       const keepRolling=leadS+drift*dt
       leadS=Math.max(target,keepRolling)
    }
    const guideSpeed=snap||dt<=0?speed:clamp((leadS-old)/dt,0,38)
    const lead=guidePose(s,time,guideSpeed,dt,leadS)
    const standing=r.mode==='ready',fallen=r.mode==='fall'||r.mode==='paused'&&r.previous==='fall'
    const gain=reducedMotion?.24:1, motion=smooth(.3,17,speed)*gain
    const headBob=motion*(.011*sin(s*1.17)+.008*sin(s*4.83)+.004*sin(s*11.3))*(1-clamp(air*3))
    // Keep the viewpoint above the physical contact line at low frame rates.
    const exact=r.height+1.63-.19*(r.press||0)*gain+(windward?.18*bell(s,74,42)+.086*bell(s,201,52):.075)
    const groundBias=ground(s,u)
    const filtered=exact+.23*((ground(s+1,u)+ground(s-1,u))*.5-groundBias)*(1-clamp(air*4))
    const groundSpeed=clamp((baseY(s+2)-baseY(s-2))*.25,-1,.5)*speed
    const targetVy=r.grounded?groundSpeed:r.vy
    prevVy=damp(prevVy,targetVy,19)
    y=damp(y+prevVy*dt,filtered,18)
    const camY=clamp(y,exact-.105,exact+.14)-.158*r.compress+.013*motion*sin(s*.67)+headBob
    const camX=trackX(s)+u+.205*lean+.015*motion*sin(s*.44)
    const lookAhead=16+.22*speed
    // Dampen high-frequency drift when coasting on the exposed upper ridge.
    // Turning or sliding restores the quick response used beyond the saddle.
    const calm=(windward?1-smooth(235,305,s):.51*smooth(.024,.004,Math.abs(bend(s+5,17))))*
      (1-smooth(.03,.5,Math.abs(steer)+Math.abs(r.du)*.21))*(fallen?0:1)
    const pathAim=atan2(trackX(s+lookAhead)-trackX(s),lookAhead)
    const guideAim=atan2(lead.x-camX,leadS-s)
    const steerBias=steer*.047+clamp(r.du,-6,6)*.0105
    const attention=clamp((aspect<.8?.61:.43)+.14*(1-smooth(11,26,leadS-s)),.39,.84)
    // Look past the rider toward the open shoulder. Keep the visible racing line on portrait screens.
    const glance=windward?.024*smooth(58,8,s)+.052*bell(s,72,25)+.052*bell(s,141,11)+.087*bell(s,167,7)+.057*bell(s,193,12)-.051*bell(s,233,26):
      clamp(bend(s+8,14)*1.5,-.041,.041)*smooth(6,20,speed)
    const aim=lerp(pathAim,guideAim,attention)+steerBias+glance*gain*Math.min(1,aspect)
    const camGrade=atan2(baseY(s+23)-baseY(s),23)
    const gradeNow=atan2(baseY(s+6)-baseY(s-2),8)
    const guideTilt=atan2(lead.y+.81-camY,Math.hypot(leadS-s,lead.x-camX))
    // Preserve the expansive view downhill without losing sight of wheels at the lip.
    let pitch=-.256+.32*camGrade+.044*gradeNow
    pitch=lerp(pitch,clamp(guideTilt+.145,-.68,.12),.19+.29*smooth(.05,.9,air))
    pitch=clamp(pitch,guideTilt-.205,guideTilt+.324)
    pitch-=(windward&&s<190?.331-.182*smooth(.295,.58,lead.spin):.089)*Math.sin(Math.PI*lead.spin)**2*gain
    if(windward){
      // The opening shot on Windward tracks the trick above the waterfall.
      pitch-=(.019*bell(s,72,40)+.087*bell(s,198,24)+.054*bell(s,235,26))*(1-.48*smooth(.22,1.3,air))
      pitch-=.079*bell(s,13,11.5)*gain
      pitch+=gain*(.105*bell(s,141,7.6)+.086*bell(s,149,3.4)+.082*bell(s,179,6.8))
    }else{
      // Elsewhere spot the landing from the next section of the actual
      // trail. Avoid following a rider's trick into the sky on a blind drop.
      const look=15+speed*.41
      const landing=atan2(baseY(s+look)-camY,Math.hypot(look,trackX(s+look)-camX))
      pitch=lerp(pitch,landing-.087,.23+.32*smooth(.31,2.2,air))
    }
    pitch+=.027*smooth(6,0,leadS-s)-.011*brake+.011*motion*sin(.236*s)*(1-calm*.72)
    // Use a tighter coverage over the flower slopes. Blend out the offset on
    // portrait screens where the extra vertical field keeps the tyres in view.
    const vista=windward?smooth(.42,.94,aspect)*(1-smooth(240,299,s)):0
    pitch-=vista*(.019*bell(s,111,19)+.075*bell(s,155.7,4.1)+.012*bell(s,168,9)-.022*bell(s,179,7)+.042*bell(s,225,16)-.036*bell(s,252,18))
    if(!fallen)pitch=Math.max(pitch,guideTilt-(windward?.325:.46))
    if(fallen)pitch-=.25*smooth(0,.85,r.fallTime)*gain
    const ditch=fallen?-r.side*smooth(0,1,r.fallTime)*.7:0
    const openingRoll=windward?-.078*Math.exp(-.016*s)*Math.cos(.11*s)-(.082+.05*bell(s,222,62))*smooth(21,86,s)*smooth(360,253,s):0
    const sideway=openingRoll-lean*.34-.018*sin(s*.102)*motion*(1-calm*.53)
    const angle=clamp(sideway-.052*(r.skid||0)*steer,-.169,.169)+ditch+.043*sin(r.time*31)*r.hit
    const vfov=65.3+smooth(7,26,speed)*5.65*gain+clamp((.99-aspect)*17,0,8)+air*.41+r.boost*1.55-vista*(.8+5.8*bell(s,76,53)+3.3*bell(s,216,45))
    tilt=damp(tilt,pitch,8.1-3.7*calm*(1-smooth(124,144,s)*smooth(191,174,s)))
    roll=damp(roll,angle*gain,7.2-3.5*calm);yaw=damp(yaw,aim,10.7-5.1*calm)
    lens=damp(lens,vfov,5.6)
    const rough=standing?0:r.rough
    const currentPitch=lerp(slopeAt(s,u,2.2),Math.atan2(r.vy,Math.max(1,speed)),.7*smooth(.13,1.12,air))
    let preload=0
    if(r.grounded&&speed>6)for(const lip of JUMPS){
       const reach=lip-s
       if(reach<15&&reach>0)preload=Math.max(preload,smooth(15,6.2,reach)*smooth(0,4,reach))
    }
    return {s,speed,camX,camY,camPitch:tilt+headBob*(.205-.14*calm)-.014*r.compress,camYaw:yaw,camRoll:roll,fov:lens,...trickPose(r),
      time,dt,lead,lean,steer,air,preload,press:r.press||0,skid:r.skid||0,balance:r.balance||0,vy:r.vy,playerX:trackX(s)+u,playerY:r.height,heading:Math.atan(dx(s)+r.du/Math.max(7,speed)),pedal:r.pedal,fallen,pitch:currentPitch+(r.balance||0)*.39,compress:r.compress,brake,rough,hit:r.hit,
      reducedMotion,blur:reducedMotion||snap?0:smooth(2,11,speed)*.98}
 }
 return {frame,reset(){time=-100;lastS=-999}}
}
