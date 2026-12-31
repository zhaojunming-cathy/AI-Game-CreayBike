import './install.css'
import {installGuide} from './guide.js'

const $=id=>document.getElementById(id)
const panel=$('installPanel'),camp=$('installGame'),settings=$('installSettings')
const status=$('offlineState'),action=$('installAction'),retry=$('retryInstall')
const standalone=matchMedia('(display-mode: standalone), (display-mode: window-controls-overlay)')
const guide=installGuide(navigator)
const workerURL=new URL('./sw.js',location.href).href
let promptEvent,installed=false,registration,worker,changed=false,applying=false
let state='pending',checking=0,lastUpdate=Date.now()
const stateText={
  pending:['正在准备离线资源','首次下载约 10 MB，请先保持联网。'],
  ready:['离线可玩','所有赛道、车辆和画质资源已保存在此设备上。'],
  failed:['离线资源不完整','请检查网络与可用空间，再重试。联网时仍可骑行。'],
  unsupported:['仅支持在线骑行','当前浏览器无法保存离线资源，请使用普通浏览窗口。']
}

function render(){
  const saved=installed||standalone.matches||navigator.standalone
  const update=changed||!!registration?.waiting
  const atCamp=document.body.dataset.screen==='ready'
  const native=!saved&&!!promptEvent
  const label=update?'更新游戏':saved?'离线资源':'安装游戏'
  camp.hidden=!!saved&&!update&&state==='ready'
  camp.querySelector('span').textContent=label
  camp.querySelector('use').setAttribute('href',update?'#i-reset':saved?'#i-mountain':'#i-install')
  camp.title=label+' · '+stateText[state][0]
  camp.dataset.update=String(update)
  settings.querySelector('span').textContent=update?'有新版本':stateText[state][0]
  settings.hidden=false
  status.dataset.state=state
  status.querySelector('strong').textContent=stateText[state][0]
  status.querySelector('p').textContent=stateText[state][1]
  status.querySelector('use').setAttribute('href',state==='ready'?'#i-check':'#i-mountain')
  retry.hidden=state!=='failed'
  const title=update?'新版本已就绪':saved?'离线骑行':native?'安装云脊速降':guide.title
  $('installTitle').textContent=title
  const steps=update||saved||native?[]:guide.steps
  panel.classList.toggle('with-steps',steps.length>0)
  $('installSteps').replaceChildren(...steps.map(text=>{
    const li=document.createElement('li')
    li.textContent=text
    return li
  }))
  let note=saved?'骑行进度保存在本机。清理网站数据前，请先到「档案」导出存档。':
    '首次从图标打开请联网，设置显示「离线可玩」后可断网。'
  if(!saved&&guide.separate)note+=' 如进度不同，可在「档案」导入原存档。'
  if(state==='unsupported')note='当前浏览器可以联网游戏。请使用支持离线存储的浏览器安装。'
  if(update)note=atCamp?'更新后会重新打开游戏。本机存档和车辆配置会保留。':'请在本次骑行结束后返回营地更新。'
  $('installNote').textContent=note
  action.textContent=applying?'正在更新…':update&&atCamp?'更新并重新打开':!update&&native?'安装游戏':'知道了'
  action.hidden=false
  action.disabled=applying
}

function show(){
  render()
  if(panel.open)return
  panel.showModal()
  panel.scrollTop=0
}

async function install(){
  const offer=promptEvent
  if(!offer||registration?.waiting||changed)return show()
  promptEvent=null
  try{
    // Keep the call synchronous with the user's click. Each offer is single-use.
    await offer.prompt()
    const choice=await offer.userChoice
    if(choice.outcome==='accepted')installed=true
  }catch{show()}
  render()
}

function setState(next){
  state=next
  render()
}

// The worker verifies the complete cache, including textures not currently
// in use. Registration or navigator.onLine alone cannot prove offline readiness.
function check(active,repair=false){
  if(!active||active.scriptURL!==workerURL)return
  const id=++checking
  const port=new MessageChannel()
  function done(ok){
    clearTimeout(timer)
    port.port1.close()
    if(id===checking)setState(ok?'ready':'failed')
  }
  const timer=setTimeout(()=>done(false),repair?90000:12000)
  port.port1.onmessage=event=>done(event.data?.ready===true)
  try{active.postMessage(repair?'repair':'status',[port.port2])}
  catch{done(false)}
}

const watched=new WeakSet()
function observe(){
  const installing=registration.installing
  if(!installing||watched.has(installing))return
  watched.add(installing)
  installing.addEventListener('statechange',()=>{
    if(installing.state==='activated')check(installing)
    if(installing.state==='redundant'&&!registration.active)setState('failed')
    render()
  })
}

async function register(){
  try{
    const next=await navigator.serviceWorker.register(workerURL,{scope:'./',updateViaCache:'none'})
    if(registration!==next){
      registration=next
      registration.addEventListener('updatefound',observe)
    }
    observe()
    if(registration.active)check(registration.active)
    else if(!registration.installing&&!registration.waiting)setState('failed')
    render()
  }catch{
    if(worker)check(worker)
    else setState('failed')
  }
}

function retryDownload(){
  setState('pending')
  if(registration?.active)check(registration.active,true)
  else register()
}

// A home-screen app can be resumed for days without a new navigation.
function lookForUpdate(){
  if(!registration||registration.waiting||registration.installing||!navigator.onLine)return
  lastUpdate=Date.now()
  registration.update().catch(()=>{})
}

function applyUpdate(){
  if(document.body.dataset.screen!=='ready')return
  if(changed)return location.reload()
  if(!registration?.waiting)return
  applying=true
  render()
  registration.waiting.postMessage('activate')
  setTimeout(()=>{applying=false;render()},10000)
}

if(isSecureContext&&typeof panel.showModal==='function'&&window===window.top){
  panel.querySelector('img').src='./install/summit-192.png'
  panel.style.setProperty('--coast','url("'+new URL('./install/coast.jpg',location.href).href+'")')
  camp.onclick=install
  settings.onclick=show
  $('closeInstall').onclick=()=>panel.close()
  panel.addEventListener('click',event=>{
    if(event.target!==panel)return
    const r=panel.getBoundingClientRect()
    if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)panel.close()
  })
  panel.addEventListener('close',()=>{applying=false})
  retry.onclick=retryDownload
  action.onclick=()=>{
    if(changed||registration?.waiting){
      if(document.body.dataset.screen==='ready')applyUpdate()
      else panel.close()
    }else if(promptEvent)install()
    else panel.close()
  }
  window.addEventListener('beforeinstallprompt',event=>{
    event.preventDefault()
    promptEvent=event
    installed=false
    render()
  })
  window.addEventListener('appinstalled',()=>{
    promptEvent=null
    installed=true
    render()
  })
  standalone.addEventListener?.('change',render)
  render()
  if('serviceWorker' in navigator){
    const sw=navigator.serviceWorker
    if(sw.controller?.scriptURL===workerURL)worker=sw.controller
    sw.addEventListener('controllerchange',()=>{
      if(sw.controller?.scriptURL!==workerURL)return
      if(worker&&worker!==sw.controller)changed=true
      worker=sw.controller
      // An update in another window must never reset a live race.
      if(applying&&panel.open&&document.body.dataset.screen==='ready')return location.reload()
      check(worker)
      render()
    })
    window.addEventListener('online',()=>{
      if(state==='failed')retryDownload()
      else lookForUpdate()
    })
    document.addEventListener('visibilitychange',()=>{
      if(document.hidden||!registration?.active)return
      check(registration.active)
      if(Date.now()-lastUpdate>3600000)lookForUpdate()
    })
    // Let the foreground scene finish before the first full offline download.
    // A returning player already has a controller and can check it immediately.
    if(worker||document.body.dataset.screen!=='load')register()
    else window.addEventListener('cloudbreak-ready',register,{once:true})
  }else setState('unsupported')
}
