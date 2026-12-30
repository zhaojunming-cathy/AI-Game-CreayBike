import {createStage} from '../src/render/stage.js'
import {ground,trackX,baseY,dx,grade,slopeAt} from '../src/world/course.js'
import {guidePose} from '../src/sim/guide.js'
import {clamp,lerp} from '../src/math.js'
const query=new URLSearchParams(location.search)
const canvas=document.createElement('canvas');document.body.append(canvas)
canvas.style.cssText="width:100vw;height:100vh"
const sys=window.stage=await createStage(canvas,query.get('q')||'high')
sys.resize(innerWidth,innerHeight)
window.gotoRidge=(s,u=0,tilt=0)=>{
 let x=trackX(s)+u,y=ground(s,u)
 const a=guidePose(s,s*.05,18)
 const aim=Math.atan2(trackX(s+22)-trackX(s),22),pitch=(baseY(s+24)-baseY(s))/24
 const p={s,time:s*.05,dt:0,camX:x,camY:y+1.63,camPitch:-.262+.34*Math.atan(pitch)+tilt,camYaw:lerp(aim,Math.atan2(a.x-x,-a.z-s),.66),camRoll:-.064*Math.cos(s*.018),pitch:slopeAt(s),speed:18,fov:67,cockpit:!query.has('bare')}
 if(s>151&&s<176)p.camY+=1.8*Math.sin((s-151)/25*Math.PI)
 sys.draw(p);return {...sys.renderer.info.render,grove:sys.grove.count}
}
window.gotoRidge(+query.get('s')||0)
window.ready=true
