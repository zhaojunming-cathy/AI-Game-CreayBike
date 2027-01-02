import {limitedBikes} from './src/rewards/enabled.js'
import {countdown} from './src/ui/racing.js'
import {resultCard} from './src/ui/race-card.js'
import './style.css'
import './src/ui/tour.css'
import './src/ui/adaptive.css'
import './src/ui/race-ui.css'
import './src/ui/options.css'
import './src/ui/tour-art.css'
import './src/ui/feedback.css'
import './src/ui/competition.css'
import {DefaultLoadingManager} from 'three'
import {Race} from './src/sim/race.js'
import {createStage} from './src/render/stage.js'
import {resolutionController} from './src/render/resolution.js'
import {createAudio} from './src/sim/audio.js'
import {followCamera} from './src/sim/camera.js'
import {chaseView} from './src/sim/chase.js'
import {displayPose} from './src/sim/display-pose.js'
import {planRace} from './src/sim/field.js'
import {controls} from './src/sim/controls.js'
import {readKeys} from './src/sim/bindings.js'
import {createHud,assistance} from './src/hud.js'
import {createHub} from './src/ui/hub.js'
import {playback} from './src/ui/playback.js'
import {prefs} from './src/sim/preferences.js'
import {record,saveRecord} from './src/sim/score.js'
import {cupEvent,singleEvent,practiceEvent,trailFor,recordKey,publicSelection} from './src/game/events.js'
import {createProfile,nextEvent,starCount} from './src/game/profile.js'
import {buildBike} from './src/game/garage.js'
import {recorder} from './src/game/replay.js'
import {clamp} from './src/math.js'

// The portable edition supplies the same URLs from its embedded asset bank.
if(window.__LOCAL_TEXTURES__){
  DefaultLoadingManager.setURLModifier(url=>{
    const key=new URL(url,location.href).pathname.split('/assets/').at(-1)
    return window.__LOCAL_TEXTURES__[key]??url
  })
}
// The minigame supplies a private window and a native display. Race logic,
// controls, route selection and all UI state stay in this entry point.
const platform=window.cloudbreakPlatform||{}
const params=platform.params??new URLSearchParams(location.search),qa=params.has('qa'),manual=params.has('manual')&&qa
const classic=params.has('classic')||qa&&!params.has('tour')
const desired=params.get('q')||prefs.read('quality','auto')
const setting=['low','medium','high'].includes(desired)?desired:'auto'
const coarse=matchMedia('(pointer:coarse)').matches
const autoQuality=import.meta.env.MODE==='douyin'?platform.autoQuality:coarse?(navigator.hardwareConcurrency<6?'low':'medium'):navigator.hardwareConcurrency<5?'medium':'high'
const quality=setting==='auto'?autoQuality:setting
const getFlag=(key,fallback=false)=>prefs.read(key,fallback?'1':'0')==='1'
const assist=prefs.read('assist','standard')
let viewingArchive=false
const options={setting,square:params.has('square')||getFlag('square'),mute:getFlag('mute'),
  steady:getFlag('steady',matchMedia('(prefers-reduced-motion: reduce)').matches),
  chase:getFlag('chase'),
  showGuide:getFlag('showGuide',true),showGhost:getFlag('showGhost',true),autoPedal:getFlag('autoPedal'),
  rumble:getFlag('rumble',true),sensitivity:clamp(Number(prefs.read('sensitivity','100'))||100,60,130),
  assist:Object.hasOwn(assistance,assist)?assist:'standard',bindings:readKeys()}
const canvas=document.getElementById('game')
const installPanel=document.getElementById('installPanel')
const audio=platform.audio??createAudio(),view=followCamera(),race=new Race(onEvent)
const resolution=import.meta.env.MODE==='douyin'?platform.resolution:resolutionController(),display=displayPose()
function temporaryStorage(){
  const values=new Map()
  return {setItem:(k,v)=>values.set(k,v),getItem:k=>values.get(k)??null,removeItem:k=>values.delete(k)}
}
const profile=createProfile(qa&&!params.has('persist')?temporaryStorage():undefined)
const featured=()=>classic?singleEvent(0,'classic'):nextEvent(profile.data)
let event=featured(),practiceOf=null,attempt,ghost,tape,previous,lastRun
let grid=0
let hud,keys,stage,hub,replay,ready=false,lost=false,busy=false,raf=0,prev=0,finishAudio=0,lastFrame
const paint=()=>new Promise(resolve=>{
  platform.present?.()
  requestAnimationFrame(resolve)
})

function screen(){
  if(!ready||lost||busy)return 'load'
  if(limitedBikes&&platform.collectionOpen?.())return 'collection'
  if(installPanel?.open)return 'install'
  if(hud.isHelp)return 'help'
  if(hud.isSplits)return 'splits'
  if(hub.page)return 'menu'
  if(replay.active)return 'replay'
  return race.mode
}
function prepare(e){
  event=e
  // The pre-race selector, pause menu and live camera all edit options.chase.
  hud.cameraMode()
  const p=profile.data,course=trailFor(e)
  const bike=e.mode==='classic'?null:e.recordedBuild?buildBike(e.recordedBuild.bike,e.recordedBuild.setup):
    buildBike(p.bike,p.setups[p.bike],e.boon)
  const plan=planRace(e,course,e.variant??e.cupId??p.stats.rides,p.league.tactic)
  race.configure({course,bike,plan,weather:e.weather,assist:e.rideAssist||options.assist,free:e.mode==='free',lives:e.lives})
  view.reset()
  display.reset()
  tape=ghost=attempt=lastRun=null
  stage.setCourse(course,e.weather,bike,['style','jump','lip','airtime','launch','land'].includes(e.rule))
  hud.configure(e)
}
function stop(){
  grid=0
  countdown(-1)
  clearTimeout(finishAudio)
  keys.stop()
  document.activeElement?.blur()
  audio.event('reset')
  audio.pause(true)
  if(raf){cancelAnimationFrame(raf);raf=0}
}
function restart(){
  if(limitedBikes&&platform.collectionOpen?.())return
  if(['load','help','menu','replay','splits'].includes(screen()))return
  if(event.mode==='cup'&&race.finished)return advance()
  if(event.mode==='expedition'&&race.mode!=='ready'){
    if(race.finished)advance()
    else hub.toast('远征途中不能重试，可暂停后返回营地。')
    return
  }
  stop()
  view.reset()
  display.reset()
  if(race.plan&&race.mode!=='ready'&&!['cup','daily'].includes(event.mode)){
    race.plan=planRace(event,race.course,race.plan.seed+1,profile.data.league.tactic)
  }
  if(limitedBikes)platform.collection?.startRide(profile.data,event,race,stage)
  attempt=recorder()
  tape=lastRun=null
  const key=recordKey(event,race.assist)
  previous=profile.data.boards[key]?.[0]
  const legacy=event.mode==='classic'&&record()
  if(legacy&&(!previous||legacy.time<previous.time))previous=legacy
  ghost=profile.ghost(key)
  audio.pause(false)
  if(!options.mute)audio.unlock()
  race.start()
  if(race.pack&&!manual){
    grid=2.4
    countdown(3,event.title+'　·　'+race.pack.size+' 人竞速')
    audio.event('count')
  }
  attempt.add(race)
  redraw()
  prev=performance.now()
  if(document.hidden)race.pause()
  requestFrame()
}

// Always present feedback before a new landscape is generated. One owner
// controls the renderer and timing, even if a player double-taps a launch.
async function transition(e,ride=true,after=null){
  if(!ready||lost||busy)return
  busy=true
  stop()
  if(ride&&!options.mute)audio.unlock()
  const change=e.route.id!==race.course.route.id
  try{
    if(change){
      hud.loading('正在准备 '+e.route.name,e)
      await paint()
      await paint()
    }
    prepare(e)
    if(change)hud.progress(.82,'正在准备 '+e.title)
    resize()
    if(change)await paint()
    busy=false
    if(lost)return
    if(ride)restart()
    else hud.react('home')
    after?.()
  }catch(error){
    console.error('Could not load route',error)
    busy=false
    ready=false
    hud.error('无法生成这条路线，请重新加载或换用省电画质。',quality!=='low')
  }finally{platform.present?.()}
}
function launch(e){
  if(e.mode!=='practice')practiceOf=null
  return transition(e)
}
function home(){
  if(screen()==='load')return
  practiceOf=null
  if(event.fitting)return showPage('garage',event)
  return transition(featured(),false)
}
function showPage(page,eventToShow){
  return transition(featured(),false,()=>hub.open(page,eventToShow))
}
function practice(index=hud.result?.weak){
  if(screen()!=='finish'||!race.splits[index]||['expedition','cup','practice'].includes(event.mode))return
  practiceOf=event
  return launch(practiceEvent(event,race.course,index))
}
function advance(){
  if(screen()!=='finish')return
  if(event.mode==='practice'&&practiceOf)return launch(practiceOf)
  if(event.fitting)return showPage('garage',event)
  if(hud.result.next)return launch(hud.result.next)
  if(event.mode==='cup'){
    const next=cupEvent(profile.data.league.cup)
    return next&&next.cupId===event.cupId?launch(next):showPage('trial',event)
  }
  if(event.mode==='expedition')return showPage('expedition')
  if(event.mode==='career'&&starCount(profile.data)===144)return showPage('profile')
  if(event.mode==='career')return showPage('career',event)
  if(event.mode==='daily'||event.mode==='challenge')return showPage('challenge',event)
  return showPage('trial',event)
}
function pause(){
  switch(screen()){
    case 'load':return
    case 'install':return installPanel.close()
    case 'menu':return hub.back()
    case 'help':return hud.help(false)
    case 'splits':return hud.splits(false)
    case 'replay':return replay.close()
    case 'finish':return home()
    case 'ride':case 'fall':keys.stop();race.pause();return
    case 'paused':
      keys.stop()
      if(!options.mute)audio.unlock()
      race.resume()
      prev=performance.now()
      requestFrame()
  }
}
function confirmRun(){
  switch(screen()){
    case 'install':case 'help':case 'paused':return pause()
    case 'replay':return replay.play()
    case 'finish':return hud.result.primary?advance():restart()
    case 'ready':return restart()
  }
}
function watch(){
  if(screen()!=='finish'||!tape)return
  stop()
  replay.open(tape,race.course,event.title)
}
function souvenir(){
  if(screen()!=='finish'||!tape||!race.pack||race.eliminated)return
  const at=tape.hasAir?tape.highlight+2.5:Math.min(tape.duration*.4,1.4)
  const state=tape.sample(at)
  const aspect=stage.camera.aspect
  const photo=chaseView(followCamera().frame(state,0,aspect,true),state,race.course,aspect)
  competition(photo,state.elapsed,tape)
  try{
    if(stage.snapshot)resultCard(stage.snapshot(photo,race),event,race,hud.result.classification,platform.saveCard)
    else{
      stage.draw(photo)
      resultCard(canvas,event,race,hud.result.classification)
    }
  }catch{
    hub.toast(platform.saveCard?'无法保存图片，可以截屏保留成绩。':'此浏览器无法保存图片，可以截屏保留成绩。')
  }finally{
    redraw()
  }
}
function archive(e,recording){
  const {tape,bike,setup}=recording
  return transition({...e,variant:tape.variant,soloTape:!tape.field,recordedBuild:{bike,setup}},false,()=>{
    viewingArchive=true
    replay.open(tape,race.course,e.title+'　·　个人最佳')
  })
}
async function full(){
  if(!document.getElementById('expand'))return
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
  options.mute=!options.mute
  prefs.write('mute',options.mute?'1':'0')
  audio.setMuted(options.mute)
  if(!options.mute&&race.active)audio.unlock()
  hud.sound()
}
function square(){
  if(!ready||lost)return
  options.square=!options.square
  prefs.write('square',options.square?'1':'0')
  document.getElementById('square').checked=options.square
  resize()
}
function changeAssist(){
  if(race.mode!=='ready')return
  race.assist=options.assist
  hud.configure(event)
}
function switchView(){
  if(!['ride','paused','ready','help'].includes(screen()))return
  options.chase=!options.chase
  prefs.write('chase',options.chase?'1':'0')
  hud.cameraMode()
  redraw()
}
function onEvent(name,amount=1){
  let data
  if(name==='start')data=previous
  if(name==='pause')audio.pause(true)
  if(name==='resume')audio.pause(false)
  if(name==='recover'){view.reset();display.reset();keys.stop()}
  if(name==='fall'&&event.mode==='expedition')lastRun=profile.rescue(event,race.crashes)
  if(name==='finish'){
    keys.stop()
    finishAudio=setTimeout(()=>audio.pause(true),1350)
    attempt.add(race,true)
    tape=attempt.finish()
    if(race.plan)tape.variant=race.plan.seed
    data=profile.finish(event,race,tape)
    if(limitedBikes)platform.collection?.finish(event,race)
    if(event.mode==='classic'){
      data.previous=previous
      data.best=!previous||race.total<previous.time
      if(!qa)saveRecord(race)
    }
    if(race.eliminated)data.run=lastRun
    if(!profile.saved)hub.toast('存储空间不可用，请到档案页导出存档。')
  }
  if(['jump','land','hit','fall','gate','finish','pump','shortcut','outer'].includes(name)&&!race.eliminated)audio.event(name,amount)
  if(name==='land')keys.rumble(.36*amount)
  if(name==='bank')audio.event('shortcut',.85)
  if(name==='bailed')keys.rumble(.62,140)
  if(name==='fall'||name==='hit')keys.rumble(.93,163)
  if(name==='gate'||name==='shortcut')keys.rumble(.17,60)
  if(['pass','pickup','burst','splitRace','log','cut'].includes(name)){
    audio.event(name==='log'?'hit':name==='pickup'?amount==='coin'?'coin':'supply':name)
    if(name==='burst')keys.rumble(.58,180)
  }
  hud.react(name,['bank','pass','cut','splitRace','depleted'].includes(name)?amount:data)
  if(name==='finish'&&data.classification&&!race.eliminated){
    stage.podium(data.classification.rows.filter(row=>!row.out),document.getElementById('podiumArt'))
  }
}
const actions={platform,screen,square,restart,confirm:confirmRun,begin:restart,pause,full,mute,home,redraw,changeAssist,switchView,
  launch,watch,souvenir,archive,advance,practice,hide:()=>hud.hide(),ready:()=>screen()==='ready',
  inRun:()=>screen()==='ride',pad:()=>keys?.connected,binding:e=>hud.binding(e),
  menu(value){
    keys.stop()
    if(value){if(options.square)resize()}
    else home()
  },backdrop:redraw}
hud=createHud(race,actions,options,profile)
keys=controls(canvas,actions,options)
audio.setMuted(options.mute)
replay=playback({
  aspect:()=>stage.camera.aspect,
  start(){prev=performance.now();requestFrame()},
  render(p,state,source){
    if(!stage||lost)return
    competition(p,state.elapsed,source)
    stage.draw(p)
    lastFrame=p
  },
  exit(){
    if(viewingArchive){
      viewingArchive=false
      return showPage('profile')
    }
    redraw()
    hud.updateMode()
  }
},options)

function requestFrame(){
  if(!manual&&!raf&&(race.active||replay.playing)&&!document.hidden&&!lost&&!busy)raf=requestAnimationFrame(animate)
}
function resize(){
  if(!stage||lost)return
  const edge=Math.min(innerWidth,innerHeight)
  const square=options.square&&!hub?.page
  const w=square?edge:innerWidth,h=square?edge:innerHeight
  canvas.classList.toggle('square',square)
  const maxPixels={high:2700000,medium:1550000,low:860000}[quality]
  const ratio=Math.min(devicePixelRatio||1,quality==='high'?1.85:1.45,Math.sqrt(maxPixels/(w*h)))
  stage.resize(w,h,Math.max(.35,ratio*resolution.scale))
  resolution.resized()
  if(replay.active)replay.draw()
  else if(hub?.page&&['career','challenge','trial','garage'].includes(hub.page))hub.resize()
  else redraw()
}
function competition(p,elapsed,source){
  const b=race.pack
  if(!b)return
  p.showGuide=false
  p.field={plan:b.plan,elapsed,out:source?.out??b.out,taken:source?.taken??b.taken,
    stationChoice:b.stationChoice,replay:!!source}
  p.sprint=source?source.effort(elapsed):b.effort
  if(!options.steady)p.fov+=p.sprint*6
}
function compose(pose,delta){
  const p=view.frame(pose,delta,stage.camera.aspect,options.steady)
  p.showGuide=options.showGuide
  if(ghost&&options.showGhost&&race.elapsed<ghost.duration)p.ghost=ghost.sample(race.elapsed)
  lastFrame=options.chase&&race.mode!=='ready'?chaseView(p,pose,race.course,stage.camera.aspect,true):p
  competition(lastFrame,race.elapsed)
  return lastFrame
}
function redraw(){
  if(!stage||lost)return
  stage.draw(compose(display.current(race),0))
  if(race.active)hud.refresh(true)
}
function audible(p){
  let water=0
  for(const f of stage.falls){
    const x=f.x-p.camX,d=Math.hypot(x,f.z+p.s,.69*Math.max(0,p.camY-f.y))
    const gain=Math.sign(x)*clamp((198-d)/160)**2
    if(Math.abs(gain)>Math.abs(water))water=gain
  }
  audio.update({...p,neighbour:race.pack?.back,pedal:Math.max(race.pedal,p.sprint||0),brake:Math.max(race.brake,race.rear*.8),water,wind:clamp(p.speed/28),
    surface:race.surface,weather:event.weather,region:event.route.world})
}
function step(dt,input,render=true){
  if(!race.active||lost||busy)return
  const pose=display.sample(race,race.advance(dt,input),input)
  if(race.active)attempt.add(race)
  const p=compose(pose,display.dt)
  if(render){
    stage.draw(p)
    hud.refresh()
    if(race.active)audible(p)
  }
}
function gridTick(dt){
  const n=Math.ceil(grid/.8)
  grid=Math.max(0,grid-dt)
  const next=Math.ceil(grid/.8)
  if(next!==n){
    countdown(next,event.title+'　·　'+race.pack.size+' 人竞速')
    audio.event(next?'count':'go')
  }
}
function animate(now){
  raf=0
  if(document.hidden||lost||busy)return
  if(platform.now)now=platform.now()
  const dt=clamp((now-prev)*.001,0,.24)
  prev=now
  if(replay.playing)replay.draw(dt)
  else if(grid&&race.active)gridTick(dt)
  else if(race.active){
    if(race.elapsed<.58&&race.elapsed+dt>=.58)countdown(-1)
    step(dt,keys.read())
    if(setting==='auto'&&race.mode==='ride'&&resolution.sample(dt))resize()
  }
  platform.present?.()
  requestFrame()
}
function pauseOnLoss(){
  keys.stop()
  if(race.active)race.pause()
  if(replay.playing)replay.play(false)
  if(raf){cancelAnimationFrame(raf);raf=0}
}
window.addEventListener('blur',pauseOnLoss)
document.addEventListener('visibilitychange',()=>{if(document.hidden)pauseOnLoss()})
window.addEventListener('resize',resize)
window.addEventListener('pagehide',pauseOnLoss)
window.addEventListener('storage',e=>{
  if(e.key!=='cloudbreak.tour.v1'||qa)return
  profile.refresh()
  if(screen()==='menu')hub.draw()
  else if(screen()==='ready')home()
})
canvas.addEventListener('webglcontextlost',e=>{
  e.preventDefault()
  lost=true
  pauseOnLoss()
  hud.error('图形设备正在恢复，进度已暂停。')
})
canvas.addEventListener('webglcontextrestored',()=>requestAnimationFrame(()=>{
  lost=false
  if(!stage)return
  hud.loading('正在恢复画面',event)
  resize()
  hud.updateMode()
  if(replay.active)document.getElementById('panelWrap').hidden=true
}))
async function boot(){
  let resourcesLoaded=false
  try{
    hud.loading('正在检查骑行装备',event,.05)
    await paint()
    // TextureLoader and HDRLoader share this manager. Use actual resource
    // completions only during initialisation, never a countdown timer.
    const savedProgress=DefaultLoadingManager.onProgress
    let fraction=.12
    DefaultLoadingManager.onProgress=(url,loaded,total)=>{
      savedProgress?.(url,loaded,total)
      fraction=Math.max(fraction,.12+.31*loaded/Math.max(1,total))
      hud.progress(fraction,'正在加载山地环境')
    }
    try{
      stage=await (platform.createStage??createStage)(canvas,quality,(progress,title)=>{
        if(progress>=.45)resourcesLoaded=true
        hud.progress(progress,title)
      },paint)
    }finally{
      DefaultLoadingManager.onProgress=savedProgress
    }
    hud.progress(.78,'正在准备 '+event.route.name)
    await paint()
    hub=createHub(profile,options,actions,stage)
    prepare(featured())
    hud.progress(.91,'正在准备出发')
    await paint()
    resize()
    audio.prepare()
    await document.fonts.ready
    hud.progress(1)
    await paint()
    ready=true
    hud.updateMode()
    window.dispatchEvent(new Event('cloudbreak-ready'))
    if(!qa&&!classic){
      const selected=publicSelection(params)
      if(selected)hub.open('trial',selected)
    }
    if(!profile.saved)hub.toast(platform.storageWarning||'浏览器存储不可用，骑行后可在档案页导出存档。')
    if(qa)window.ridge={
      race,stage,step,actions,keys,options,redraw,profile,hub,replay,
      get frame(){return lastFrame},get scale(){return resolution.scale},get quality(){return quality},
      get event(){return event},get tape(){return tape},get ghost(){return ghost},
      read(){return {mode:race.mode,s:race.s,u:race.u,speed:race.speed,air:race.air,elapsed:race.elapsed,gate:race.gate,cleared:race.cleared,hits:race.hits,crashes:race.crashes,steer:race.steer,
          size:[canvas.width,canvas.height],penalty:race.penalty,calls:stage.renderer.info.render.calls,triangles:stage.renderer.info.render.triangles}}
    }
  }catch(error){
    console.error('Cloudbreak could not initialise',error)
    const gpu=/WebGL context|WebGL 2/i.test(error?.message)
    const problem=gpu?'无法启动 3D 画面，请开启硬件加速或使用支持 WebGL 2 的浏览器。':
      resourcesLoaded?'赛道画面生成失败，请重新加载。':'赛道资源未能载入，请检查网络后重试。'
    hud.error(platform.bootError||problem,!gpu&&quality!=='low')
  }finally{platform.present?.()}
}
platform.connect?.({screen,race,options,profile,replay,keys,quality,actions,
  get hub(){return hub},get event(){return event},get stage(){return stage}})
boot()
