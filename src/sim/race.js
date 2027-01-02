import {Peloton} from './field.js'
import {clamp,lerp,smooth,ease,sq,noise} from '../math.js'
import {currentCourse} from '../world/course.js'
import {PRECISION_RADIUS} from '../world/trail-model.js'
import {updateHandling,turnAssist,checkForks,landBike} from './handling.js'
import {takeoff,flight,interrupt,bankTrick} from './freestyle.js'
export {gateData} from '../world/course.js'
export const HZ=120
export const STEP=1/HZ
export const emptyControls=Object.freeze({steer:0,pedal:0,brake:0,jump:false})
export function clockText(t,digits=2){
 const units=10**digits,v=Math.max(0,Math.floor(t*units+.000001))
 return String(Math.floor(v/units/60)).padStart(2,'0')+':'+String(Math.floor(v/units)%60).padStart(2,'0')+
  (digits?'.'+String(v%units).padStart(digits,'0'):'')
}
export class Race{
 constructor(emit=()=>{},options={}){
   this.emit=emit
   this.configure(options)
 }
 configure({course=currentCourse,bike=null,weather='clear',assist='standard',free=false,lives=Infinity,plan=null}={}){
   this.plan=plan
   this.course=course
   this.bike=bike
   this.weather=weather
   this.assist=assist
   this.free=free
   this.lives=lives
   this.reset()
 }
 reset(){
   this.pack=this.plan?new Peloton(this.plan,this.course):null
   this.sprintDown=false
   const {START,ground,forks}=this.course
   Object.assign(this,{mode:'ready',s:START,u:0,time:0,elapsed:0,du:0,penalty:0,crashes:0,hits:0,cleared:0,gate:0,
    splits:[],hit:0,peak:0,airSeconds:0,jumps:0,bestJump:0,airSince:0,air:0,vy:0,grounded:true,
    steer:0,lean:0,compress:0,spring:0,brake:0,pedal:0,rough:.21,
    speed:0,height:ground(START),boost:0,impact:0,takeoff:-1,fallTime:0,side:0,checkpoint:START,
    surface:this.course.surfaceAt(START),grip:1,resistance:.29,chatter:0,charge:0,press:0,balance:0,skid:0,rear:0,
    canPump:true,pumps:0,lastPump:-10,cleanLandings:0,cleanLaunches:0,activeJump:false,precise:0,landing:1,fastLines:0,outerLines:0,
    scrub:0,brakeTurns:0,turnEnd:-10,launches:0,lipJumps:0,lastLip:-1,gateStreak:0,bestStreak:0,skidTime:0,
    stunt:0,spin:0,points:0,tricks:0,scoredLip:-1,lastCombo:0,trickLip:-1,trickRequest:0,trickUntil:-1,interrupted:false,
    forkIndex:forks.filter(f=>f.s<=START).length,
    nearEdge:0,justLanded:0,scale:1,acc:0,jumpWindow:0,lastObstacle:-1,stun:0,
    previous:'ready',finished:false,eliminated:false,rockCooldown:0,hopTime:-9})
 }
 get total(){return this.elapsed+this.penalty}
 get distance(){return this.course.metres(this.s)-this.course.metres(this.course.START)}
 get fraction(){return this.distance/this.course.LENGTH}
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
   interrupt(this)
   this.stunt=this.spin=0
   this.mode='fall';this.fallTime=0;this.side=Math.sign(this.u)||1
   this.pack?.damage(15)
   this.crashes++;if(!this.free)this.penalty+=3;this.hit=.83
   this.emit('fall',1)
 }
 recover(){
   const {FINISH,ground,rockData,safeLine}=this.course
   this.s=clamp(Math.max(this.checkpoint, this.s-16),0,FINISH-1)
   for(const o of rockData)if(o.s>=this.s-1&&o.s<=this.s+4)this.s=Math.max(this.checkpoint,this.s-5)
   this.u=this.course.forkAt(this.s)?safeLine(this.s):0
   this.height=ground(this.s,this.u)
   this.press=this.charge=this.balance=this.rear=this.skid=this.scrub=0
   this.du=0;this.speed=10.4;this.steer=0;this.lean=0
   this.air=0;this.vy=0;this.grounded=true;this.jumpWindow=0;this.takeoff=-1;this.activeJump=false
   this.impact=this.nearEdge=this.compress=this.spring=this.brake=this.boost=this.rough=this.hit=0
   this.rockCooldown=this.fallTime=this.stun=this.pedal=this.justLanded=0;this.mode='ride';this.lastObstacle=-1
   this.emit('recover')
 }
 advance(delta,keys=emptyControls){
   if(!this.active)return 0
   if(keys.sprint&&!this.sprintDown&&this.pack&&this.mode==='ride')this.pack.fire(this)
   this.sprintDown=!!keys.sprint
   if(keys.jump&&this.mode==='ride')this.jumpWindow=.145
   if(keys.trick && this.bike && this.mode==='ride' && !this.stunt){
     this.trickRequest=clamp(Math.round(keys.trick),1,4)
     this.trickUntil=this.time+.22
   }
   this.acc+=Math.min(.25,Math.max(delta,0))
   const before=this.time
   while(this.acc+1e-10>=STEP&&this.active){
     this.acc-=STEP
     this.tick(keys)
   }
   return this.time-before
 }
 tick(keys){
   const {FINISH,JUMPS,gateData,ground,widthAt,trailOffset,dx,bend,metres,rockData}=this.course
   const bike=this.bike
   const k=STEP
   this.elapsed+=k
   if(this.mode==='fall'){
     this.pack?.update(this,k,this.s,this.u)
     if(this.finished)return
     this.time+=k*.58;this.fallTime+=k
     this.speed=Math.max(0,this.speed-17*k)
     this.s=Math.min(FINISH-.01,this.s+this.speed*.35*k)
     this.u+=this.side*(2.9+this.fallTime*2.3)*k
     this.height-=k*(3.8+this.fallTime*10)
     this.hit*=.984
     if(this.fallTime>=1.18){
       if(this.crashes>=this.lives){
         this.mode='finish';this.finished=true;this.eliminated=true;this.emit('finish')
       }else this.recover()
     }
     return
   }
   const s=this.s, w=widthAt(s),trace=trailOffset(s)
   // The first jump has a short, distance-based time stretch. Real race time keeps ticking.
   const pace=this.course.route.id==='windward'?smooth(115,147,s)*smooth(187,166,s)*smooth(6,15,this.speed):0
   this.scale=1-.364*pace
   const dt=k*this.scale
   this.time+=dt
   this.hit*=Math.exp(-dt*4.8);this.boost*=Math.exp(-dt*3.2)
   this.stun=Math.max(0,this.stun-dt);this.rockCooldown=Math.max(0,this.rockCooldown-dt)
   this.justLanded=Math.max(0,this.justLanded-dt)
   if(bike)updateHandling(this,keys,dt)
   const speed=this.speed
   const steer=clamp(keys.steer||0,-1,1)
   const command=clamp(keys.brake||0),pedal=clamp(keys.pedal||0)*(1-command)
   this.steer=ease(this.steer,steer,this.stun?2.5:12.1*(bike?.turn??1),dt)
   this.brake=ease(this.brake,command,15*(bike?.brakes.response??1),dt)
   this.pedal=ease(this.pedal,pedal,11,dt)
   const rise=(ground(s+1.5,this.u)-ground(s-1.5,this.u))/3
   const yaw=dx(s,1.7),along=Math.hypot(1,yaw,rise)
   const curve=bend(s+1.5,9.5)/Math.pow(1+yaw*yaw,1.5)
   if(bike && this.grounded){
     // Centripetal acceleration beyond tyre grip scrubs momentum in a
     // sustained corner. Slow ahead of the apex to avoid ploughing wide.
     const demand=Math.abs(curve)*speed*speed
     const budget=8.2*this.grip*bike.stable*(this.assist==='easy'?1.46:1)
     const excess=smooth(budget,budget+5.8,demand)
     this.scrub=ease(this.scrub,excess,excess>this.scrub?7.4:2.9,dt)
     this.skidTime+=dt*Math.max(this.scrub,this.skid)
     if(Math.abs(curve)>.013 && speed>7 && this.brake>.15 && this.time-this.turnEnd>1.65){
       this.brakeTurns++
       this.turnEnd=this.time
     }
   }
   const stray=Math.abs(this.u-trace), meadow=smooth(.24,w*.84,stray)
   const pitchG=-9.81*rise/along
   const rolling=bike?this.resistance+.53*meadow+.009*Math.abs(this.du)*speed+this.skid*1.38
     :.29+.92*meadow+.011*Math.abs(this.du)*speed
   const draft=this.pack?.draft&&speed>6
   const effort=this.pack?.effort||0
   const freshness=this.pack?.stamina!=null?.55+.45*smooth(0,26,this.pack.stamina):1
   const aero=(draft?.81:1)*.00745*speed*speed*(bike?(30.4/bike.top)**2:1)
   const pedalForce=(.43+this.pedal*freshness*3.68*(bike?.drive??1))*(1-.76*smooth(16,30,speed))
   const coast=Math.max(0,10.1-speed)*1.32*(1-this.brake)
   const braking=bike?clamp(this.brake*bike.brakes.power+this.rear*.48,0,1.24)*Math.max(.69,Math.sqrt(this.grip)):this.brake
   let thrust=this.grounded?pitchG+pedalForce+coast-rolling-aero-14.8*braking:-aero*.25
   if(this.grounded)thrust+=effort*3.46*(1-braking)-this.scrub*8.6
   if(this.stun>0)thrust=Math.min(0,thrust)
   this.speed=clamp(speed+thrust*dt,0,(bike?.top??30.6)+effort*2.7)
   this.peak=Math.max(this.peak,this.speed)
   // A light steering assist points along the local trail. The remaining
   // centrifugal slip grows with speed, especially on the loose shoulders.
   const traction=bike?clamp(this.grip*(1-.12*meadow-.16*this.brake-.49*this.skid)*bike.stable,.23,1.24)
     :1-.28*meadow-.33*this.brake
   const turnInput=this.steer*Math.min(7.96,.45*this.speed)*(bike?bike.turn*(1+this.rear*.28):1)
   const recentre=bike?turnAssist(this,this.steer):clamp(this.u*.84,-2.37,2.37)*(1-Math.abs(this.steer)*.73)
   const slip=bike?clamp(curve*speed*speed*.31/traction,-4.8,4.8)*smooth(6,22,speed)*(this.assist==='easy'?.55:1)
     :clamp(curve*speed*speed*.32,-2.7,2.7)*smooth(8,21,speed)
   const weight=smooth(0,4.6,this.speed)
   const shoulder=Math.sign(this.u)*smooth(.88,1.31,Math.abs(this.u)/w)*3.65
   const want=(turnInput*(1-.29*this.scrub)-recentre-slip*(1+.35*this.scrub)+shoulder)*weight
   if(this.grounded)this.du=ease(this.du,want,traction*(this.stun?1.6:5.65),dt)
   else this.du=ease(this.du,turnInput*.39*(bike?.lift??1),1.28,dt)
   const prevU=this.u,shift=clamp(this.du*dt,-.14,.14)
   this.u+=shift
   const planar=this.grounded?along:Math.hypot(1,yaw)
   const ds=Math.max(0,Math.sqrt(Math.max(0,sq(this.speed)-sq(this.du*.85)))*dt/planar)
   this.s=Math.min(FINISH,s+ds)
   const floor=ground(this.s,this.u)
   this.lean=ease(this.lean,clamp(.27*this.steer+this.du*.021+.05*curve*speed*speed,-.53,.53)*weight,7.1,dt)
   this.rough=clamp(.22+meadow*.45+.27*Math.abs(noise(s*.38,this.u*3))+.09*Math.sin(s*.8))
   if(bike)this.rough=clamp(this.rough*.45+this.chatter*.73)
   let lip=-1
   for(let j=0;j<JUMPS.length;j++)if(s<JUMPS[j]&&this.s>=JUMPS[j])lip=j
   const pop=this.jumpWindow>0&&this.time-this.hopTime>.4
   if(this.grounded&&this.speed>2.4&&(pop||(lip>=0&&this.speed>7.8&&this.press<.62))){
      const ramp=lip>=0?lip:JUMPS.findIndex(at=>at-s>=0&&at-s<(bike?7.2:4.25))
      const launch=ramp>=0
      const base=launch?(pop?2.77:1.8):4.44+this.speed*.009
      const v=bike?base*bike.lift+(pop?this.charge*2.69:0):base
      if(pop){
        this.launches++
        if(launch && ramp>this.lastLip){this.lipJumps++;this.lastLip=ramp}
      }
      this.charge=0
      this.activeJump=pop
      this.vy=launch?v:clamp(this.speed*rise/along,-13,3.4)+v
      this.grounded=false;this.jumpWindow=0;this.airSince=this.time
      this.hopTime=this.time;this.takeoff=this.s;this.jumps++;this.spring=-1.2
      takeoff(this,ramp)
      this.emit('jump',launch?1:.66)
      if(launch&&pop&&bike)this.emit('timedJump')
   }
   this.jumpWindow=Math.max(0,this.jumpWindow-dt)
   let landed=false
   if(this.grounded){
     this.height=floor;this.vy=0;this.air=0
   }else{
     if(bike)flight(this,dt)
     this.height+=this.vy*dt-6.74*dt*dt
     this.vy-=13.48*dt
     this.air=Math.max(0,this.height-floor)
     this.airSeconds+=dt
     if(this.height<=floor&&this.time-this.airSince>.024){
       landed=true
       const relative=Math.max(0,-this.vy+rise*this.speed/along)
       if(bike)landBike(this,relative,rise,along)
       else this.impact=clamp(relative/7.38,.27,1.46)
       this.spring+=this.impact*12.4;this.height=floor;this.grounded=true
       this.bestJump=Math.max(this.bestJump,metres(this.s)-metres(this.takeoff))
       this.air=0;this.vy=0;this.justLanded=.25
       if(!bike)this.speed*=1-.04*Math.max(0,this.impact-.82)
       this.emit('land',this.impact)
     }
   }
   this.spring+=(-193*this.compress*(bike?.rebound??1)-15*this.spring)*dt
   this.compress=clamp(this.compress+dt*this.spring,-.23,1)
   this.nearEdge=smooth(.63,1.27,Math.abs(this.u)/w)
   // The cliff falls away faster than a projectile. Give a hop a short chance
   // to rejoin the bank but never use ground distance alone as a flight bound.
   const onBridge=this.course.bridgeAt(this.s)
   const outside=Math.abs(this.u)-(onBridge?2.82:widthAt(this.s)*1.36)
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
      this.pack?.damage(8)
      this.hits++
      if(!this.free)this.penalty+=1
      interrupt(this)
      this.spring=11;this.emit('hit',clamp(speed/17,.4,1.2));break
   }
   if(bike&&landed){
     const prior=this.tricks
     bankTrick(this)
     if(this.pack&&this.takeoff>=(this.pack.lastJump??-100)+12&&this.time-this.airSince>.26){
       this.pack.lastJump=this.takeoff
       if(this.tricks>prior)this.pack.skill(15,this,'空中特技')
       else if(this.landing>.6&&!this.interrupted)this.pack.skill(10,this,'平稳落地')
     }
   }
   if(bike)checkForks(this,s)
   if(this.gate<gateData.length&&this.s>=gateData[this.gate].s){
     const g=gateData[this.gate]
     const crossedAt=lerp(prevU,this.u,clamp((g.s-s)/Math.max(.000001,ds)))
     const error=Math.abs(crossedAt-g.u)
     const pass=error<=g.radius
     const precise=pass && error<=PRECISION_RADIUS
     if(precise){this.precise++;this.pack?.skill(6,this,'精准过门')}
     if(this.pack&&!pass)this.pack.combo=0
     this.gate++;this.checkpoint=g.s
     this.gateStreak=pass?this.gateStreak+1:0
     this.bestStreak=Math.max(this.bestStreak,this.gateStreak)
     if(pass){this.cleared++;this.boost=1;this.speed=Math.min(bike?.top??30.6,this.speed+1.26)}
     else if(!this.free)this.penalty+=2
     this.splits.push({pass,precise,time:this.total})
     this.emit(pass?'gate':'miss',1)
   }
   this.pack?.update(this,k,s,prevU)
   if(this.finished)return
   if(this.s>=FINISH){
     this.mode='finish';this.finished=true;this.emit('finish')
   }
 }
}
