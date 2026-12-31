import {clamp,lerp,smooth} from '../math.js'

// Place the chase lens on the same trail as the rider. Compensate for the
// horizontal length of sharp turns so the bicycle holds a similar size in
// frame. The slightly longer play view reveals the next gate above the rider.
export function chaseView(p,state,c,aspect,live=false) {
  const {s,u}=state
  const radius=(live?4.56:4.08)+.54*smooth(.85,.47,aspect)
  const back=radius/Math.hypot(1,c.dx(s-2,5))
  const d=s-back
  const lateral=clamp(u*.85,-c.widthAt(d)*.88,c.widthAt(d)*.88)
  const x=c.trackX(d)+lateral
  const drop=c.baseY(d)-c.baseY(s)
  const y=Math.max(p.playerY+(live?2.27:1.93)+.82*drop,c.ground(d,lateral)+1.64)
  const beyond=live?2.76:1.51
  const forward=(c.trackX(s+5)-c.trackX(s))/5
  const along=beyond/Math.hypot(1,forward)
  const lookX=p.playerX+forward*along
  const lookY=p.playerY+(live?1.34:1.04)+.76*along*c.grade(s+2.75,6)
  const aim=Math.atan2(lookX-x,back+along)
  const tilt=Math.atan2(lookY-y,Math.hypot(lookX-x,back+along))
  return {...p,camX:x,camY:y,camZ:-d,camRoll:p.camRoll*.14,
    camYaw:lerp(aim,p.camYaw,live?.12:.04),camPitch:tilt,
    fov:(live?59:54)+clamp(p.speed/26)*6+smooth(.95,.4,aspect)*9,
    showGuide:live&&p.showGuide,cockpit:false,external:true}
}
