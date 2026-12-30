import './style.css'
import {DefaultLoadingManager} from 'three'
import {Race} from './src/sim/race.js'
import {createStage} from './src/render/stage.js'
import {resolutionController} from './src/render/resolution.js'
import {createAudio} from './src/sim/audio.js'
import {followCamera} from './src/sim/camera.js'
import {displayPose} from './src/sim/display-pose.js'
import {controls} from './src/sim/controls.js'
import {createHud} from './src/hud.js'
import {prefs} from './src/sim/preferences.js'
import {clamp} from './src/math.js'

// The standalone build embeds every local terrain map, HDR and tree atlas.
if(window.__LOCAL_TEXTURES__){
  DefaultLoadingManager.setURLModifier(url=>{
    const key=new URL(url,location.href).pathname.split('/assets/').at(-1)
    return window.__LOCAL_TEXTURES__[key]??url
  })
}
const params=new URLSearchParams(location.search),qa=params.has('qa'),manual=params.has('manual')&&qa
const setting=params.get('q')||prefs.read('quality','auto')
const coarse=matchMedia('(pointer:coarse)').matches
const autoQuality=coarse?(navigator.hardwareConcurrency<6?'low':'medium'):navigator.hardwareConcurrency<5?'medium':'high'
const quality=['low','medium','high'].includes(setting)?setting:autoQuality
const options={setting,square:params.has('square'),mute:prefs.read('mute','0')==='1',steady:prefs.read('steady',matchMedia('(prefers-reduced-motion: reduce)').matches?'1':'0')==='1'}
const canvas=document.getElementById('game')
const audio=createAudio(),view=followCamera(),race=new Race(onEvent)
let hud,keys,stage,ready=false,lost=false,raf=0,prev=0,finishAudio=0,lastFrame
const resolution=resolutionController(),display=displayPose()
function restart(){
 if(!ready||hud.isHelp||lost)return
 clearTimeout(finishAudio)
 keys.stop();view.reset();display.reset()
 audio.pause(false)
 if(!options.mute)audio.unlock()
 audio.event('reset')
 race.start();redraw()
 prev=performance.now()
 requestFrame()
}
function pause(){
 if(!ready)return
 if(hud.isHelp){hud.help(false);return}
 keys.stop()
 if(race.active)race.pause()
 else if(race.mode==='paused'&&!lost){
    if(!options.mute)audio.unlock()
    race.resume();prev=performance.now();requestFrame()
 }
}
function confirmRun(){
 if(hud.isHelp){hud.help(false);return}
 if(race.mode==='paused')pause()
 else if(!race.active)restart()
}
function home(){
 clearTimeout(finishAudio);keys.stop();race.reset();view.reset();display.reset();audio.event('reset');audio.pause(true)
 hud.react('home');redraw()
}
async function full(){
 try{
   if(document.fullscreenElement||document.webkitFullscreenElement){
     await (document.exitFullscreen||document.webkitExitFullscreen)?.call(document)
   }else{
     const el=document.documentElement
     await (el.requestFullscreen||el.webkitRequestFullscreen)?.call(el)
   }
 }catch{document.getElementById('expand').hidden=true}
}
function mute(){
 options.mute=!options.mute;prefs.write('mute',options.mute?'1':'0');audio.setMuted(options.mute)
 if(!options.mute&&race.active)audio.unlock()
 hud.sound()
}
function onEvent(name,amount=1){
 if(name==='pause')audio.pause(true)
 if(name==='resume')audio.pause(false)
 if(name==='recover'){view.reset();display.reset();keys.stop()}
 if(name==='finish'){
   keys.stop();finishAudio=setTimeout(()=>audio.pause(true),1350)
 }
 if(['jump','land','hit','fall','gate','finish'].includes(name))audio.event(name,amount)
 hud.react(name,!qa)
}
// Reproject the scene at a true 1:1 aspect. A full-size canvas element
// keeps the letterbox area usable for dragging and leaves the HUD reachable.
function square(){
 if(!ready||lost)return
 options.square=!options.square
 document.getElementById('square').checked=options.square
 resize()
}
const actions={square,restart,confirm:confirmRun,begin:restart,pause,full,mute,home,redraw,hide:()=>hud.hide(),ready:()=>ready&&!hud.isHelp&&race.mode==='ready',inRun:()=>ready&&!hud.isHelp&&race.mode==='ride'}
hud=createHud(race,actions,options);keys=controls(canvas,actions);audio.setMuted(options.mute)
function requestFrame(){
 if(!manual&&!raf&&race.active&&!document.hidden&&!lost)raf=requestAnimationFrame(animate)
}
function resize(){
 if(!stage)return
 const edge=Math.min(innerWidth,innerHeight)
 const w=options.square?edge:innerWidth,h=options.square?edge:innerHeight
 canvas.classList.toggle('square',options.square)
 const maxPixels={high:2700000,medium:1550000,low:860000}[quality]
 const ratio=Math.min(devicePixelRatio||1,quality==='high'?1.85:1.45,Math.sqrt(maxPixels/(w*h)))
 stage.resize(w,h,Math.max(.35,ratio*resolution.scale))
 resolution.resized()
 redraw()
}
function adapt(dt){
 if(setting==='auto'&&race.mode==='ride'&&resolution.sample(dt))resize()
}
function redraw(){
 if(!stage||lost)return
 const p=view.frame(display.current(race),0,stage.camera.aspect,options.steady)
 lastFrame=p;stage.draw(p)
}
function audible(dt,p){
 let water=0
 for(const f of stage.islands.falls){
    const x=f.x-p.camX,d=Math.hypot(x,f.z+p.s,.69*Math.max(0,p.camY-f.y))
    const gain=Math.sign(x)*clamp((198-d)/160)**2
    if(Math.abs(gain)>Math.abs(water))water=gain
 }
 audio.update({...p,pedal:race.pedal,water,wind:clamp(p.speed/28)})
}
function step(dt,input,render=true){
 if(!race.active||lost)return
 const pose=display.sample(race,race.advance(dt,input),input)
 const delta=display.dt
 const p=view.frame(pose,delta,stage.camera.aspect,options.steady)
 if(render){
   stage.draw(p);hud.refresh()
   if(race.active)audible(delta,p)
 }
 lastFrame=p
}
function animate(now){
 raf=0
 if(!race.active||document.hidden||lost)return
 const dt=clamp((now-prev)*.001,0,.24)
 prev=now
 step(dt,keys.read())
 adapt(dt)
 requestFrame()
}
function pauseOnLoss(){
 keys.stop()
 if(race.active)race.pause()
 if(raf){cancelAnimationFrame(raf);raf=0}
}
window.addEventListener('blur',pauseOnLoss)
document.addEventListener('visibilitychange',()=>{if(document.hidden)pauseOnLoss()})
window.addEventListener('resize',resize)
window.addEventListener('pagehide',pauseOnLoss)
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();lost=true;pauseOnLoss();hud.error('图形设备正在恢复，进度已暂停。')})
canvas.addEventListener('webglcontextrestored',()=>requestAnimationFrame(()=>{
 lost=false;if(!stage)return
 document.getElementById('loadingProgress').hidden=false;document.getElementById('retry').hidden=true
 resize();hud.updateMode()
}))
async function boot(){
 try{
   hud.progress(.05)
   await new Promise(resolve=>requestAnimationFrame(resolve))
   stage=await createStage(canvas,quality,hud.progress)
   hud.progress(.92)
   await new Promise(resolve=>requestAnimationFrame(resolve))
   resize()
   audio.prepare()
   await document.fonts.ready
   hud.progress(1)
   await new Promise(resolve=>requestAnimationFrame(resolve))
   ready=true;hud.updateMode()
   if(qa)window.ridge={
    race,stage,step,actions,keys,options,redraw,
    get frame(){return lastFrame},get scale(){return resolution.scale},get quality(){return quality},
    read(){return {mode:race.mode,s:race.s,u:race.u,speed:race.speed,air:race.air, elapsed:race.elapsed,gate:race.gate,cleared:race.cleared,hits:race.hits,crashes:race.crashes,steer:race.steer,
        size:[canvas.width,canvas.height],penalty:race.penalty,calls:stage.renderer.info.render.calls,triangles:stage.renderer.info.render.triangles}}
   }
 }catch(error){
   console.error('Cloudbreak could not initialise',error)
   hud.error('场景加载失败。请检查 WebGL 2 硬件加速和本地服务后重试。')
 }
}
boot()
