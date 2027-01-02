import './crazygames.css'
import {rewardedAds} from './ads.js'
import {createCollection,editionBike,editions} from './collection.js'
import {installTrail,speedFx} from './effects.js'
import {createAudio} from '../sim/audio.js'
import {createShowroom} from '../ui/showroom.js'

// A separate entry point, imported only by build:crazygames. The SDK can
// fail or arrive after the start screen without delaying the game.
const params=new URLSearchParams(location.search)
const debug=!import.meta.env.PROD||location.protocol!=='https:'||
  /^(localhost|127\.|0\.0\.0\.0|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|\[::1\])|\.(local|localhost)$/.test(location.hostname)||
  ['qa','debug','manual','test','dev'].some(k=>params.has(k))
const audio=createAudio()
let sdk,game,showroom,item,dialog,entry,preview,fx,playing=false
const host={get environment(){return sdk?.environment},get ad(){return sdk?.ad}}
const ads=rewardedAds({platform:'crazygames',debug,host})
const storage={getItem:k=>localStorage.getItem(k),setItem:(k,v)=>localStorage.setItem(k,v)}
const collection=createCollection({ads,storage})
const byId=id=>document.getElementById('edition-'+id)

function activate(){
  const next=!!game?.race.active
  if(!sdk||next===playing)return
  playing=next
  try{if(next)sdk.game.gameplayStart()
    else sdk.game.gameplayStop()}catch{}
}
async function connectSDK(){
  if(debug)return
  try{
    if(!window.CrazyGames?.SDK)await new Promise((resolve,reject)=>{
      const script=document.createElement('script')
      script.src='https://sdk.crazygames.com/crazygames-sdk-v3.js'
      script.async=true
      script.onload=resolve
      script.onerror=reject
      document.head.append(script)
    })
    const api=window.CrazyGames.SDK
    await api.init()
    if(api.environment!=='crazygames')return
    sdk=api
    activate()
    if(dialog?.open)refresh()
  }catch{} // No provider means no ad buttons. Free progression still works.
}
function status(){
  const selected=collection.selected()
  entry.textContent=selected?(collection.data.trial?'试骑 · ':'')+selected.name:'限定收藏'
  entry.style.color=selected?.accent||'#ffd35f'
}
function refresh(note=''){
  status()
  const owned=collection.owned(item),target=collection.target(),data=collection.data
  const active=data.equipped===item.id&&!data.trial
  const progress=data.shards[item.id]
  for(const x of editions){
    const el=byId(x.id)
    el.setAttribute('aria-pressed',x===item)
    el.querySelector('small:last-child').textContent=collection.owned(x)?'已收藏':data.shards[x.id]+' / '+x.need+' 碎片'
  }
  dialog.style.setProperty('--tone',item.accent)
  byId('score').textContent=editions.filter(collection.owned).length+' / '+editions.length
  byId('title').textContent=item.name
  byId('stat').textContent=item.chassis+'  /  '+item.effect+'特效'
  byId('bar').max=item.need
  byId('bar').value=progress
  byId('hint').textContent=owned?'永久拥有 · 保留原车操控':'设为目标后，每次正式完赛 +1 碎片'
  byId('normal').hidden=!collection.selected()
  byId('effects').textContent='骑行特效  '+(data.effects?'开':'关')
  byId('action').textContent=owned?active?'已装备':'装备限定车':item===target?'正在收集':'设为收集目标'
  for(const b of dialog.querySelectorAll('button'))b.disabled=collection.busy
  byId('action').disabled=collection.busy||(owned?active:item===target)
  for(const kind of ['shards','trial']){
    const el=byId(kind),left=collection.remaining(kind)
    el.hidden=owned||!ads.available()
    el.disabled=collection.busy||!left||kind==='trial'&&!!data.trial
    const gift=kind==='trial'?'试骑一场':'碎片 +'+Math.min(2,item.need-progress)
    el.textContent=!left?'今日次数已用完':kind==='trial'&&data.trial?'已有待试骑车辆':'看广告 · '+gift+' ('+left+'/3)'
  }
  byId('note').textContent=note||(data.trial?collection.selected().name+' · 下场试骑一次':owned?'可在营地开始比赛':'不看广告也能永久解锁')
}
function select(x){
  item=x
  refresh()
  showroom.show(preview,'bike',editionBike(item,game.profile.data))
  preview.onwheel=null
}
async function watch(kind){
  if(collection.busy)return
  audio.setMuted(true)
  try{
    const pending=collection.watch(kind,item)
    refresh('正在打开激励视频…')
    const result=await pending
    refresh(typeof result==='object'?result.unlocked?'已永久解锁 · 可立即装备':'已获得 '+result.n+' 枚碎片':
      ({trial:'已预约试骑 · 下场比赛生效',cancelled:'已取消 · 未消耗次数',storage:'存储空间不足，奖励未保存'})[result]||'广告暂不可用，请稍后再试')
  }finally{audio.setMuted(game.options.mute)}
}
function ready(){
  installTrail(game.stage,game,collection)
  entry=document.createElement('button')
  entry.id='edition-open'
  document.querySelector('#start .launch-row').append(entry)
  dialog=document.createElement('dialog')
  dialog.id='edition-panel'
  dialog.setAttribute('aria-label','限定收藏')
  dialog.innerHTML='<header><button id="edition-back">‹　返回</button><b>限定收藏</b><span id="edition-score"></span>'+
    '<button id="edition-normal">恢复普通车</button><button id="edition-effects"></button></header>'+
    '<nav></nav><section><h2 id="edition-title"></h2><div id="edition-model"></div><small>拖动旋转</small></section>'+
    '<aside><b id="edition-stat"></b><progress id="edition-bar"></progress><small id="edition-hint"></small>'+
    '<button id="edition-action"></button><button id="edition-trial"></button><button id="edition-shards"></button>'+
    '<small id="edition-note" role="status"></small></aside>'
  document.body.append(dialog)
  preview=byId('model')
  for(const x of editions){
    const choice=document.createElement('button')
    choice.id='edition-'+x.id
    choice.style.setProperty('--accent',x.accent)
    choice.innerHTML='<small>'+x.code+'</small><b>'+x.name+'</b><small></small>'
    choice.onclick=()=>select(x)
    dialog.querySelector('nav').append(choice)
  }
  entry.onclick=()=>{
    if(game.screen()!=='ready')return
    game.keys.stop()
    showroom??=createShowroom(game.stage)
    document.body.classList.add('edition-view')
    dialog.showModal()
    select(collection.selected()||collection.target()||editions[0])
  }
  byId('normal').onclick=()=>refresh(collection.equip(null)?'已恢复普通车库配置':'存储失败')
  byId('effects').onclick=()=>refresh(collection.toggle()?'':'存储失败')
  byId('action').onclick=()=>{
    const owned=collection.owned(item)
    const ok=owned?collection.equip(item):collection.track(item)
    refresh(!ok?'存储失败':owned?'已装备 · 下场比赛生效':'已选定收集目标')
  }
  byId('trial').onclick=()=>watch('trial')
  byId('shards').onclick=()=>watch('shards')
  byId('back').onclick=()=>dialog.close()
  dialog.oncancel=e=>{if(collection.busy)e.preventDefault()}
  dialog.onclose=()=>{
    document.body.classList.remove('edition-view')
    showroom.clear()
    game.actions.redraw()
  }
  window.addEventListener('keydown',e=>{if(dialog.open)e.stopImmediatePropagation()},true)
  window.addEventListener('resize',()=>{if(dialog.open)requestAnimationFrame(()=>showroom.draw())})
  new MutationObserver(present).observe(document.body,{attributes:true,attributeFilter:['data-screen']})
  status()
}
function present(){
  if(!game)return
  activate()
  const {race,options}=game,edition=race.bike?.edition
  if(!edition||!race.active||options.steady||options.chase||options.square||!collection.data.effects){
    if(fx)fx.hidden=true
    return
  }
  if(!fx){
    fx=document.createElement('canvas')
    fx.id='edition-fx'
    document.getElementById('game').after(fx)
  }
  fx.hidden=false
  if(fx.width!==innerWidth||fx.height!==innerHeight){fx.width=innerWidth;fx.height=innerHeight}
  const c=fx.getContext('2d')
  c.clearRect(0,0,fx.width,fx.height)
  speedFx(c,fx.width,fx.height,race,edition)
}
window.cloudbreakPlatform={audio,collection,present,collectionOpen:()=>dialog?.open,connect:g=>{game=g}}
window.addEventListener('cloudbreak-ready',ready,{once:true})
connectSDK()
