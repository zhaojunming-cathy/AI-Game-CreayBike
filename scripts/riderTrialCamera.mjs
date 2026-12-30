import {trackX,ground,baseY,dx,bend,slopeAt,JUMPS} from '../src/world/course.js'
import {clamp,ease,smooth,lerp,bell} from '../src/math.js'
import {guidePose,leadAt} from './riderTrialGuide.mjs'

const {sin,atan2,atan}=Math
export function followCamera(){
 let lastS=-999,time=-100,y=0,yaw=0,tilt=0,roll=0,lens=67,leadS=0,prevVy=0
 function frame(r,dt,aspect,reducedMotion=false){
    const {s,speed,lean,u,steer,air,brake}=r
    const snap=time>r.time||Math.abs(s-lastS)>9||r.time-time>.4
    const damp=(before,to,k)=>snap?to:ease(before,to,k,dt)
    time=r.time;lastS=s
    let target=leadAt(s)
    // Separate rolling motion keeps the lead bike from freezing mid-rotation
    // when the player holds the brakes or crashes.
    const old=leadS
    if(snap||r.mode==='ready')leadS=target
    else {
       const airborne=JUMPS.some(at=>leadS>=at&&leadS<at+(at===151?26:22))
       const drift=airborne?12.4:4.6*smooth(21,5,leadS-s)
       const keepRolling=leadS+drift*dt
       leadS=Math.max(target,keepRolling)
    }
    const guideSpeed=snap||dt<=0?speed:clamp((leadS-old)/dt,0,38)
    const lead=guidePose(s,time,guideSpeed,dt,leadS)
    const standing=r.mode==='ready',fallen=r.mode==='fall'||r.mode==='paused'&&r.previous==='fall'
    const gain=reducedMotion?.24:1, motion=smooth(.3,17,speed)*gain
    const headBob=motion*(.011*sin(s*1.17)+.008*sin(s*4.83)+.004*sin(s*11.3))*(1-clamp(air*3))
    // Keep the viewpoint above the physical contact line at low frame rates.
    const exact=r.height+1.63
    const groundBias=ground(s,u)
    const filtered=exact+.23*((ground(s+1,u)+ground(s-1,u))*.5-groundBias)*(1-clamp(air*4))
    const groundSpeed=clamp((baseY(s+2)-baseY(s-2))*.25,-1,.5)*speed
    const targetVy=r.grounded?groundSpeed:r.vy
    prevVy=damp(prevVy,targetVy,19)
    y=damp(y+prevVy*dt,filtered,18)
    const camY=clamp(y,exact-.105,exact+.14)-.158*r.compress+.013*motion*sin(s*.67)+headBob
    const camX=trackX(s)+u+.205*lean+.015*motion*sin(s*.44)
    const lookAhead=16+.22*speed
    const pathAim=atan2(trackX(s+lookAhead)-trackX(s),lookAhead)
    const guideAim=atan2(lead.x-camX,leadS-s)
    const steerBias=steer*.047+clamp(r.du,-6,6)*.0105
    const attention=clamp((aspect<.8?.61:.43)+.14*(1-smooth(11,26,leadS-s)),.39,.84)
    const aim=lerp(pathAim,guideAim,attention)+steerBias
    const camGrade=atan2(baseY(s+23)-baseY(s),23)
    const gradeNow=atan2(baseY(s+6)-baseY(s-2),8)
    const guideTilt=atan2(lead.y+.81-camY,Math.hypot(leadS-s,lead.x-camX))
    // Preserve the expansive view downhill without losing sight of wheels at the lip.
    let pitch=-.256+.32*camGrade+.044*gradeNow
    pitch=lerp(pitch,clamp(guideTilt+.145,-.68,.12),.19+.29*smooth(.05,.9,air))
    pitch=clamp(pitch,guideTilt-.205,guideTilt+.324)
    pitch+=.027*smooth(6,0,leadS-s)-.011*brake+.011*motion*sin(.236*s)
    if(fallen)pitch-=.25*smooth(0,.85,r.fallTime)*gain
    pitch-=.13*Math.sin(Math.PI*lead.spin)**2
    const ditch=fallen?-r.side*smooth(0,1,r.fallTime)*.7:0
    const sideway=-.068*Math.exp(-.016*s)*Math.cos(.11*s)-lean*.34-.018*sin(s*.102)*motion
    const angle=clamp(sideway,-.169,.169)+ditch+.043*sin(r.time*31)*r.hit
    const vfov=65.3+smooth(7,26,speed)*5.65*gain+clamp((.99-aspect)*17,0,8)+air*.41+r.boost*1.55
    tilt=damp(tilt,pitch,8.1);roll=damp(roll,angle*gain,7.2);yaw=damp(yaw,aim,10.7)
    lens=damp(lens,vfov,5.6)
    const rough=standing?0:r.rough
    const currentPitch=slopeAt(s,u,2.2)
    return {s,speed,camX,camY,camPitch:tilt+headBob*.205-.014*r.compress,camYaw:yaw,camRoll:roll,fov:lens,
      time,dt,lead,lean,steer,air,vy:r.vy,pitch:currentPitch,compress:r.compress,brake,rough,hit:r.hit,
      reducedMotion,blur:reducedMotion||snap?0:smooth(2,11,speed)*.98}
 }
 return {frame,reset(){time=-100;lastS=-999}}
}
