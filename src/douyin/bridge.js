import {rewardedAds} from '../rewards/ads.js'
import {createCollection} from '../rewards/collection.js'
import {installTrail} from '../rewards/effects.js'
import {collectionView} from './collection.js'
import {document,window,performance,localStorage,fire} from './browser.js'
import {sounds} from './audio.js'
import {createScreen,loadArt} from './screen.js'
import {connectInput} from './touch.js'
import {interfaceFor} from './ui.js'
import {starCount} from '../game/profile.js'

const screen=createScreen(),art={}
const {resolution}=screen
const simulation={}
const ads=rewardedAds({platform:__MINIGAME_PLATFORM__,host:tt,unitId:__REWARD_UNIT__,
  simulate:__REWARD_PREVIEW__?kind=>new Promise(resolve=>Object.assign(simulation,{resolve,kind})):null})
const collection=createCollection({storage:localStorage,ads})
const info=tt.getSystemInfoSync()
const debug=info.platform==='devtools'
const $=id=>document.getElementById(id)
const query=tt.getLaunchOptionsSync?.().query||{}
let game,ui,areas=[],pending=0,signature=''
let ready,hidden=false,serial=0
let start=0,count=0,sceneTime=0,overlayTime=0,stats

function sample(before,afterScene,after){
  if(!game.race.active||hidden){start=0;return}
  if(!start){start=after;count=sceneTime=overlayTime=0;return}
  count++
  sceneTime+=afterScene-before
  overlayTime+=after-afterScene
  if(after-start<2500)return
  stats={fps:+(count*1000/(after-start)).toFixed(1),sceneMs:Math.round(sceneTime/count),
    uiMs:Math.round(overlayTime/count),calls:game.stage?.renderer?.info.render.calls}
  start=0
}

function trace(){
  if(!debug)return
  const {race,profile,event,options,replay}=game
  const page=game.deck?.opened?collection.busy?'reward':'collection':game.hub?.page||game.screen()
  const mark=[page,race.mode,options.chase,race.jumps,Math.floor(race.elapsed/5),event.key,
    replay.playing,Math.floor(replay.at/5),hidden,serial,resolution.scale].join('/')
  if(!__CLOUDBREAK_TEST__&&signature===mark)return
  const active=Array.from($('hubContent').querySelectorAll('[aria-pressed=true],[aria-checked=true]'),
    n=>n.dataset.do==='part'?n.dataset.part+'-'+n.dataset.index:n.dataset.do||n.value).join('/')
  const state={page,mode:race.mode,event:event.title,route:event.route.name,distance:Math.round(race.distance),
    elapsed:+race.elapsed.toFixed(2),jumps:race.jumps,gates:race.cleared,steer:+race.steer.toFixed(2),
    rank:race.pack?.place,riders:race.pack?.size,bursts:race.pack?.bursts,grid:$('gridStart').hidden?null:$('gridStart').dataset.step,
    frames:screen.frames,chase:options.chase,renderer:screen.software?'canvas':'webgl2',
    edition:race.bike?.edition?.id,selected:collection.selected()?.id,trial:collection.data.trial,
    effects:collection.data.effects,shards:collection.data.shards,preview:ads.preview,adEnabled:ads.available(),
    saved:profile.saved,stars:starCount(profile.data),bike:profile.data.bike,active,
    quality:game.quality,setting:options.setting,scale:resolution.scale,shadow:game.stage?.light?.sun.shadow.mapSize.x,
    samples:game.stage?.film?.screen.samples,pixels:game.stage?.film?.screen.width,audio:window.cloudbreakPlatform.audio.mode,muted:options.mute,auto:options.autoPedal,assist:options.assist,
    sensitivity:options.sensitivity,square:options.square,weather:event.weather,run:profile.data.expedition?.leg,
    playing:replay.playing,replay:+replay.at.toFixed(2),rate:$('rateReplay').textContent,
    camera:$('cameraReplay').textContent,hidden,reason:screen.reason,serial,stats,capTop:screen.layout.cap?.top,
    zoom:$('hubContent').querySelector('.inspect-bike')?.getAttribute('aria-label'),
    scroll:Math.round(areas.find(area=>area.pane?.node.scrollTop>0)?.pane.node.scrollTop||0)}
  if(signature!==mark){
    signature=mark
    console.info('[Cloudbreak] '+JSON.stringify(state))
  }
  if(__CLOUDBREAK_TEST__)tt.inspect({state,areas,game,document,layout:screen.layout,ridge:window.ridge})
}

function present(){
  if(!ui||hidden)return
  if(pending){cancelAnimationFrame(pending);pending=0}
  const before=debug&&Date.now()
  if(game.options.setting==='auto'&&(!game.race.active||screen.software||!$('gridStart').hidden))resolution.resized()
  screen.begin(game)
  const afterScene=debug&&Date.now()
  areas=ui.draw()
  screen.present(game)
  if(debug)sample(before,afterScene,Date.now())
  trace()
}
function request(){
  if(pending||hidden||!ui)return
  pending=requestAnimationFrame(()=>{
    pending=0
    present()
  })
}
function changed(){
  serial++
  request()
}
function notify(message){
  game.hub?.toast(message)
  request()
}

function connect(state){
  game=state
  game.collection=collection
  game.deck=collectionView(game,collection,changed,simulation)
  ui=interfaceFor(screen,game,art)
  ready=loadArt(art,request).catch(error=>console.warn('[Cloudbreak] UI',error.message))
  const reset=connectInput(screen,game,()=>areas,changed)
  function pause(){
    resolution.resized()
    reset()
    fire(window,'blur')
    if(pending)cancelAnimationFrame(pending)
    pending=0
  }
  tt.onHide(()=>{
    document.hidden=hidden=true
    pause()
    fire(document,'visibilitychange')
    trace()
  })
  tt.onShow(()=>{
    document.hidden=hidden=false
    screen.measure()
    fire(window,'focus')
    fire(document,'visibilitychange')
    changed()
  })
  tt.onAudioInterruptionBegin?.(()=>{pause();changed()})
  tt.onAudioInterruptionEnd?.(()=>fire(window,'focus'))
  tt.onMemoryWarning?.(()=>{
    if(game.options.setting!=='auto'||screen.software)return
    resolution.pressure()
    fire(window,'resize')
    changed()
  })
  tt.onWindowResize?.(()=>{
    reset()
    screen.resize()
    fire(window,'resize')
    changed()
  })
  for(const name of ['webglcontextlost','webglcontextrestored']){
    screen.canvas.addEventListener?.(name,e=>{
      if(name==='webglcontextlost')e.preventDefault?.()
      else screen.resize()
      fire($('game'),name)
      changed()
    })
  }
  // Only an actual change to the toast needs an idle frame. No menu loop.
  const observer=new document.defaultView.MutationObserver(request)
  observer.observe($('toast'),{attributes:true,childList:true})
  if(debug)console.info('[Cloudbreak display] '+JSON.stringify(screen.layout))
}

const params=new Map(['trail','mode'].filter(k=>query[k]).map(k=>[k,query[k]]))
if(__CLOUDBREAK_TEST__&&tt.manual){
  for(const option of ['qa','tour','manual','persist'])params.set(option,'')
}

window.cloudbreakPlatform={
  params,collection,resolution,autoQuality:resolution.quality,
  now:performance.now,connect,present,
  audio:sounds(tt),
  async createStage(...args){
    await ready
    const stage=await screen.prepare(...args,game.options.setting==='auto')
    // The IDE restores individual keys separately. On a cold launch the
    // preferences can be available before the profile, even after onShow.
    // Re-read it before the web game calls prepare(featured()) for the camp.
    installTrail(stage,game,collection)
    collection.refresh()
    game.profile.refresh()
    return stage
  },
  bootError:'小游戏加载失败，请重试或关闭后重新打开。',
  storageNote:'进度保存在本机。',storageWarning:'本机存储不可用，请导出存档以保留本次进度。',
  vibrate(){tt.vibrateShort?.({})},
  reload(quality){
    if(quality){
      try{localStorage.setItem('cloudbreak.quality',quality)}
      catch{return notify('无法保存画质，请检查本机可用空间。')}
    }
    try{tt.restartMiniProgramSync()}
    catch{tt.showModal?.({title:'重新加载',content:'请关闭后重新打开小游戏，已保存的画质设置会在启动时生效。',showCancel:false})}
  },
  saveCard(canvas){
    const fail=()=>notify('无法保存成绩卡，请检查相册权限或截屏保留。')
    if(!canvas.toTempFilePath||!tt.saveImageToPhotosAlbum)return fail()
    canvas.toTempFilePath({fileType:'png',fail,success:({tempFilePath})=>{
      tt.saveImageToPhotosAlbum({filePath:tempFilePath,success:()=>notify('成绩卡已保存到相册'),fail})
    }})
  },
  exportProfile(data,toast){
    if(!tt.setClipboardData)return toast('当前版本无法写入剪贴板')
    tt.setClipboardData({data,success:()=>toast('存档已复制，请粘贴到文本文件中保存。'),fail:()=>toast('无法写入剪贴板')})
  },
  importProfile(merge,toast){
    if(!tt.getClipboardData)return toast('当前版本无法读取剪贴板')
    tt.showModal({
      title:'合并存档',content:'将读取剪贴板中的 Cloudbreak 存档，保留更高星数和更快成绩，采用导入的车辆配置。',
      confirmText:'合并',success:r=>{
        if(r.confirm)tt.getClipboardData({success:r=>{merge(r.data);changed()},fail:()=>toast('无法读取剪贴板')})
      }
    })
  }
}
