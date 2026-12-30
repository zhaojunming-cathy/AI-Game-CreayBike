import {clamp,lerp,smooth,ease,sq,noise} from '../math.js'
import {GATES,JUMPS,FINISH,metres,LENGTH,ground,widthAt,bend,dx,rockData,trailOffset} from '../world/course.js'
export const HZ=120
export const STEP=1/HZ
export const gateData=GATES.map((s,i)=>({
  s, index:i, u:[-.68,1.48,-1.02,1.64,-1.32,.94,-1.51,1.48,-1.55,.44][i],
  radius:[1.54,1.28,1.27,1.2,1.25,1.27,1.19,1.21,1.22,1.4][i]
}))
export const emptyControls=Object.freeze({steer:0,pedal:0,brake:0,jump:false})
export function clockText(t,digits=2){
 const units=10**digits,v=Math.max(0,Math.floor(t*units+.000001))
 return String(Math.floor(v/units/60)).padStart(2,'0')+':'+String(Math.floor(v/units)%60).padStart(2,'0')+
  (digits?'.'+String(v%units).padStart(digits,'0'):'')
}
export class Race{
 constructor(emit=()=>{}){
   this.emit=emit;this.reset()
 }
 reset(){
   Object.assign(this,{mode:'ready',s:0,u:0,time:0,elapsed:0,du:0,penalty:0,crashes:0,hits:0,cleared:0,gate:0,
    splits:[],hit:0,peak:0,airSeconds:0,jumps:0,bestJump:0,airSince:0,air:0,vy:0,grounded:true,
    steer:0,lean:0,compress:0,spring:0,brake:0,pedal:0,rough:.21,
    speed:0,height:ground(0),boost:0,impact:0,takeoff:-1,fallTime:0,side:0,checkpoint:0,
    nearEdge:0,justLanded:0,scale:1,acc:0,jumpWindow:0,lastObstacle:-1,stun:0,
    previous:'ready',finished:false,rockCooldown:0,hopTime:-9})
 }
 get total(){return this.elapsed+this.penalty}
 get distance(){return metres(this.s)}
 get fraction(){return this.distance/LENGTH}
 get active(){return this.mode==='ride'||this.mode==='fall'}
 start(){
   this.reset();this.mode='ride';this.speed=10.8;this.emit('start')
 }
 pause(){
   if(!this.active)return
   this.previous=this.mode;this.mode='paused';this.emit('pause')
 }
 resume(){
   if(this.mode!=='paused')return
   this.mode=this.previous;this.emit('resume')
 }
 crash(){
   if(this.mode!=='ride')return
   this.mode='fall';this.fallTime=0;this.side=Math.sign(this.u)||1
   this.crashes++;this.penalty+=3;this.hit=.83
   this.emit('fall',1)
 }
 recover(){
   this.s=clamp(Math.max(this.checkpoint, this.s-16),0,FINISH-1)
   for(const o of rockData)if(o.s>=this.s-1&&o.s<=this.s+4)this.s=Math.max(this.checkpoint,this.s-5)
   this.height=ground(this.s);this.u=0;this.du=0;this.speed=10.4;this.steer=0;this.lean=0
   this.air=0;this.vy=0;this.grounded=true;this.jumpWindow=0;this.takeoff=-1
   this.impact=this.nearEdge=this.compress=this.spring=this.brake=this.boost=this.rough=this.hit=0
   this.rockCooldown=this.fallTime=this.stun=this.pedal=this.justLanded=0;this.mode='ride';this.lastObstacle=-1
   this.emit('recover')
 }
 advance(delta,keys=emptyControls){
   if(!this.active)return 0
   if(keys.jump&&this.mode==='ride')this.jumpWindow=.145
   this.acc+=Math.min(.25,Math.max(delta,0))
   const before=this.time
   while(this.acc+1e-10>=STEP&&this.active){
     this.acc-=STEP
     this.tick(keys)
   }
   return this.time-before
 }
 tick(keys){
   const k=STEP
   this.elapsed+=k
   if(this.mode==='fall'){
     this.time+=k*.58;this.fallTime+=k
     this.speed=Math.max(0,this.speed-17*k)
     this.s=Math.min(FINISH-.01,this.s+this.speed*.35*k)
     this.u+=this.side*(2.9+this.fallTime*2.3)*k
     this.height-=k*(3.8+this.fallTime*10)
     this.hit*=.984
     if(this.fallTime>=1.18)this.recover()
     return
   }
   const s=this.s, w=widthAt(s),trace=trailOffset(s),speed=this.speed
   // The first jump has a short, distance-based time stretch. Real race time keeps ticking.
   const pace=smooth(115,147,s)*smooth(187,166,s)*smooth(6,15,speed)
   this.scale=1-.364*pace
   const dt=k*this.scale
   this.time+=dt
   this.hit*=Math.exp(-dt*4.8);this.boost*=Math.exp(-dt*3.2)
   this.stun=Math.max(0,this.stun-dt);this.rockCooldown=Math.max(0,this.rockCooldown-dt)
   this.justLanded=Math.max(0,this.justLanded-dt)
   const steer=clamp(keys.steer||0,-1,1)
   const command=clamp(keys.brake||0),pedal=clamp(keys.pedal||0)*(1-command)
   this.steer=ease(this.steer,steer,this.stun?2.5:12.1,dt)
   this.brake=ease(this.brake,command,15,dt)
   this.pedal=ease(this.pedal,pedal,11,dt)
   const rise=(ground(s+1.5,this.u)-ground(s-1.5,this.u))/3
   const yaw=dx(s,1.7),along=Math.hypot(1,yaw,rise)
   const curve=bend(s+1.5,9.5)/Math.pow(1+yaw*yaw,1.5)
   const stray=Math.abs(this.u-trace), meadow=smooth(.24,w*.84,stray)
   const pitchG=-9.81*rise/along
   const rolling=.29+.92*meadow+.011*Math.abs(this.du)*speed
   const aero=.00745*speed*speed
   const pedalForce=(.43+this.pedal*3.68)*(1-.76*smooth(16,30,speed))
   const coast=Math.max(0,10.1-speed)*1.32*(1-this.brake)
   let thrust=this.grounded?pitchG+pedalForce+coast-rolling-aero-14.8*this.brake:-aero*.25
   if(this.stun>0)thrust=Math.min(0,thrust)
   this.speed=clamp(speed+thrust*dt,0,30.6)
   this.peak=Math.max(this.peak,this.speed)
   // A light steering assist points along the local trail. The remaining
   // centrifugal slip grows with speed, especially on the loose shoulders.
   const traction=1-.28*meadow-.33*this.brake
   const turnInput=this.steer*Math.min(7.96,.45*this.speed)
   const recentre=clamp(this.u*.84,-2.37,2.37)*(1-Math.abs(this.steer)*.73)
   const slip=clamp(curve*speed*speed*.32,-2.7,2.7)*smooth(8,21,speed)
   const weight=smooth(0,4.6,this.speed)
   const shoulder=Math.sign(this.u)*smooth(.88,1.31,Math.abs(this.u)/w)*3.65
   const want=(turnInput-recentre-slip+shoulder)*weight
   if(this.grounded)this.du=ease(this.du,want,traction*(this.stun?1.6:5.65),dt)
   else this.du=ease(this.du,turnInput*.39,1.28,dt)
   const prevU=this.u,shift=clamp(this.du*dt,-.14,.14)
   this.u+=shift
   const planar=this.grounded?along:Math.hypot(1,yaw)
   const ds=Math.max(0,Math.sqrt(Math.max(0,sq(this.speed)-sq(this.du*.85)))*dt/planar)
   this.s=Math.min(FINISH,s+ds)
   const floor=ground(this.s,this.u)
   this.lean=ease(this.lean,clamp(.27*this.steer+this.du*.021+.05*curve*speed*speed,-.53,.53)*weight,7.1,dt)
   this.rough=clamp(.22+meadow*.45+.27*Math.abs(noise(s*.38,this.u*3))+.09*Math.sin(s*.8))
   let lip=-1
   for(let j=0;j<JUMPS.length;j++)if(s<JUMPS[j]&&this.s>=JUMPS[j])lip=j
   const pop=this.jumpWindow>0&&this.time-this.hopTime>.4
   if(this.grounded&&this.speed>2.4&&(pop||(lip>=0&&this.speed>7.8))){
      const launch=lip>=0||JUMPS.some(at=>at-s>=0&&at-s<4.25)
      const v=launch?(pop?2.77:1.8):4.44+this.speed*.009
      this.vy=launch?v:clamp(this.speed*rise/along,-13,3.4)+v
      this.grounded=false;this.jumpWindow=0;this.airSince=this.time
      this.hopTime=this.time;this.takeoff=this.s;this.jumps++;this.spring=-1.2
      this.emit('jump',launch?1:.66)
   }
   this.jumpWindow=Math.max(0,this.jumpWindow-dt)
   if(this.grounded){
     this.height=floor;this.vy=0;this.air=0
   }else{
     this.height+=this.vy*dt-6.74*dt*dt
     this.vy-=13.48*dt
     this.air=Math.max(0,this.height-floor)
     this.airSeconds+=dt
     if(this.height<=floor&&this.time-this.airSince>.024){
       const relative=Math.max(0,-this.vy+rise*this.speed/along)
       this.impact=clamp(relative/7.38,.27,1.46)
       this.spring+=this.impact*12.4;this.height=floor;this.grounded=true
       this.bestJump=Math.max(this.bestJump,metres(this.s)-metres(this.takeoff))
       this.air=0;this.vy=0;this.justLanded=.25
       this.speed*=1-.04*Math.max(0,this.impact-.82)
       this.emit('land',this.impact)
     }
   }
   this.spring+=(-193*this.compress-15*this.spring)*dt
   this.compress=clamp(this.compress+dt*this.spring,-.23,1)
   this.nearEdge=smooth(.63,1.27,Math.abs(this.u)/w)
   // The cliff falls away faster than a projectile. Give a hop a short chance
   // to rejoin the bank but never use ground distance alone as a flight bound.
   const outside=Math.abs(this.u)-widthAt(this.s)*1.36
   if(outside>0&&(this.air<.6||outside>1.65||this.time-this.airSince>1.7||this.s===FINISH)){
     this.crash();return
   }
   // Sweep a wheel-width capsule through each potentially intersecting boulder.
   if(!this.rockCooldown)for(const o of rockData){
      if(this.lastObstacle===o.id)continue
      if(o.s<s-1.6||o.s>this.s+1.61)continue
      const dz=clamp(o.s-s,-.5,ds+.5)-(o.s-s)
      let lateral=lerp(prevU,this.u,clamp((o.s-s)/Math.max(ds,.001)))-o.u
      if(sq(lateral)+sq(dz)>sq(.169+o.r*.857)||this.height>o.y+o.h+.045)continue
      const side=Math.sign(lateral)||-Math.sign(o.u)
      this.u=o.u+side*(o.r*.88+.18)
      this.du=side*Math.min(4.1,1+.168*speed);this.speed*=.49;this.hit=1
      this.height=Math.max(this.height,ground(this.s,this.u))
      this.rockCooldown=.57;this.lastObstacle=o.id;this.stun=.19
      this.hits++;this.penalty+=1;this.spring=11;this.emit('hit',clamp(speed/17,.4,1.2));break
   }
   if(this.gate<gateData.length&&this.s>=gateData[this.gate].s){
     const g=gateData[this.gate]
     const crossedAt=lerp(prevU,this.u,clamp((g.s-s)/Math.max(.000001,ds)))
     const pass=Math.abs(crossedAt-g.u)<=g.radius
     this.gate++;this.checkpoint=g.s
     if(pass){this.cleared++;this.boost=1;this.speed=Math.min(30.6,this.speed+1.26)}
     else this.penalty+=2
     this.splits.push({pass,time:this.total})
     this.emit(pass?'gate':'miss',1)
   }
   if(this.s>=FINISH){
     this.mode='finish';this.finished=true;this.emit('finish')
   }
 }
}
