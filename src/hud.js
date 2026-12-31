import {clockText} from './sim/race.js'
import {prefs} from './sim/preferences.js'
import {deltaText} from './sim/score.js'
import {keyNames,bindingEditor} from './sim/bindings.js'
import {worlds,weatherNames} from './world/routes.js'
import {PRECISION_RADIUS,surfaces} from './world/trail-model.js'
import {goal,modeNames} from './game/events.js'
import {rivalPosition,rivalTime} from './sim/rival.js'
import {careerDone} from './game/profile.js'
import {lengthText} from './ui/hub.js'
import {showResults} from './ui/results.js'
import {trickName} from './sim/freestyle.js'

const $=id=>document.getElementById(id)
const set=(id,value)=>{
  const el=$(id)
  if(el.textContent!==value)el.textContent=value
}
const icon=(id,name,label)=>{
  const el=$(id)
  el.querySelector('use').setAttribute('href','#i-'+name)
  el.setAttribute('aria-label',label)
}
const mobile=matchMedia('(pointer:coarse),(max-width:660px)')
export const assistance={easy:'轻松',standard:'标准',pro:'进阶'}

function instructions(event,r,keys,pad){
  const s=r.s,c=r.course
  const first=event.mode==='career'&&event.order===0
  const fork=c.forks[r.forkIndex]
  const gate=c.gateData[r.gate]
  const touch=mobile.matches&&!pad
  const control=touch?'滑动转向':pad?'左摇杆转向':keys.left+' / '+keys.right+' 转向'
  const brake=touch?'刹车':pad?'LT':keys.brake
  const jump=touch?'起跳':pad?'A':keys.jump
  const pump=touch?'压车':pad?'B':keys.pump
  if(r.mode!=='ride')return ''
  if(event.mode==='style'){
    const key=pad?'LB':keys.trick
    const tip=touch
      ?'起跳后左滑甩尾，右滑转体；特技键上滑桌面，下滑车把旋转'
      :key+' 甩尾　·　'+pump+' + '+key+' 转体　·　'+keys.forward+' + '+key+' 桌面　·　'+keys.rear+' + '+key+' 车把旋转'
    if(!r.grounded)return r.stunt?'':tip
    const lip=c.JUMPS.find(at=>at>s&&at<c.FINISH)
    const distance=lip-s
    if(distance<7.2)return '现在按「'+jump+'」起跳'
    if(distance<23)return '按住「'+pump+'」蓄力'
    if(distance<57)return '腾空坡 '+Math.ceil(c.metres(lip)-c.metres(s))+' m　·　'+(touch?'左甩尾，右转体':tip)
    if(r.elapsed<4)return tip
  }
  if(c.precision&&gate&&(r.elapsed<3.5||gate.s-s<54)){
    if(gate.s-s>=37)return '从旗门中央的绿色标记通过'
    if(Math.abs(gate.u-r.u)<PRECISION_RADIUS*.75)return '保持路线，穿过绿色菱形'
    return gate.u<r.u?'靠左，对准绿色菱形':'靠右，对准绿色菱形'
  }
  if(event.mode==='practice'&&!c.precision&&r.elapsed<2.5)return '对准两面橙旗间的空隙'
  if(first) {
    if(s<61)return '跟随山脊下滑　·　'+control
    if(s>82&&s<145)return '保持速度，坡顶会自然腾空'
    if(s>239&&s<299)return '稍向左靠，穿过两面橙旗'
    if(s>319&&s<369)return '提前向右，过门后回正'
    if(s>389&&s<425)return '试试按「'+jump+'」主动起跳'
    return ''
  }
  if(event.mode==='career'&&event.order===1&&s<517)return '第一道门在左侧，提前靠左'
  if(fork && fork.s<c.FINISH && fork.s-s<65 && fork.s-s>9){
    return fork.side<0?'左侧快线　·　右侧稳线':'左侧稳线　·　右侧快线'
  }
  const timed=['jump','lip','airtime'].includes(event.rule)
  if(timed&&r.grounded){
    const lip=c.JUMPS.find(at=>at>s&&at<c.FINISH)
    const distance=lip-s
    if(distance<7.2)return '现在按「'+jump+'」起跳'
    if(distance<40)return '准备起跳　'+Math.ceil(c.metres(lip)-c.metres(s))+' m'
  }
  if(r.elapsed<5 && ['brake','corners'].includes(event.rule) && !r.brakeTurns)return '入弯前轻按「'+brake+'」减速'
  if((timed||event.rule==='launch')&&!r.launches&&r.elapsed<5)return touch?'按住压车，右滑至起跳':'按住「'+pump+'」蓄力，再按「'+jump+'」'
  if(event.rule==='land'&&!r.cleanLaunches){
    if(!r.grounded)return '顺坡落地　·　'+(touch?'起跳键上下滑动':pad?'右摇杆上下调姿':keys.forward+' 压低车头　'+keys.back+' 抬高')
    if(r.elapsed<5||c.JUMPS.some(j=>j>s&&j-s<35))return '按「'+jump+'」主动起跳，顺坡落地'
  }
  if(r.bike&&r.assist!=='pro'&&r.speed>14&&r.grounded&&r.brake<.2){
    const turn=c.bend(s+16,10)
    if(Math.abs(turn)*r.speed*r.speed>14*r.grip && (!gate||gate.s-s>15))return '急'+(turn>0?'右':'左')+'弯　·　提前减速'
  }
  return ''
}

export function createHud(r,actions,options,profile) {
  let helpOpen=false,splitOpen=false,hideUI=false,lastStamp=-1,until=-1
  let ticks=[],event,target,previous,names,result
  const editor=bindingEditor($('controlsHelp'),options,shortcuts)
  const handlers={go:actions.begin,pause:actions.pause,continue:actions.pause,restart:actions.restart,
    again:actions.restart,home:actions.home,toStart:actions.home,advance:actions.advance,watch:actions.watch,
    practice:()=>actions.practice(),openSplits:()=>splits(true),closeSplits:()=>splits(false),
    settings:()=>help(true),help:()=>help(true),ok:()=>help(false),
    closeHelp:()=>help(false),expand:actions.full,sound:actions.mute,switchView:actions.switchView,retry:()=>location.reload()}
  for(const [id,callback] of Object.entries(handlers))$(id).onclick=e=>{e.currentTarget.blur();callback()}
  $('splitRows').onclick=e=>{
    const button=e.target.closest('button[data-gate]')
    if(!button||!splitOpen)return
    splits(false)
    actions.practice(Number(button.dataset.gate))
  }
  function splits(open) {
    splitOpen=open
    updateMode()
    $(open?'closeSplits':'openSplits').focus({preventScroll:true})
  }
  if(!document.fullscreenEnabled&&!document.webkitFullscreenEnabled)$('expand').hidden=true
  function syncFull(){
    const full=document.fullscreenElement||document.webkitFullscreenElement
    icon('expand',full?'exit':'full',full?'退出全屏':'全屏')
  }
  document.addEventListener('fullscreenchange',syncFull)
  document.addEventListener('webkitfullscreenchange',syncFull)
  function sound(){icon('sound',options.mute?'silent':'volume',options.mute?'开启声音':'关闭声音')}
  sound()
  function cameraMode(){
    const label=options.chase?'切换到第一人称':'切换到跟车视角'
    $('switchView').title=label+' V'
    $('switchView').setAttribute('aria-label',label)
    $('switchView').setAttribute('aria-pressed',options.chase)
    $('viewMode').value=options.chase?'chase':'first'
  }
  cameraMode()
  $('viewMode').onchange=actions.switchView
  function shortcuts(){
    names=keyNames(options)
    const key=kind=>'<kbd>'+names[kind]+'</kbd>'
    $('shortcuts').innerHTML=`<span>${key('left')}${key('right')}转向</span><span>${key('pedal')}踩踏</span><span>${key('brake')}刹车</span><span>${key('jump')}起跳</span><span><kbd>V</kbd>视角</span>`
  }
  shortcuts()
  function configure(e){
    event=e
    const c=r.course
    target=goal(event,c)
    const region=worlds[event.route.world].name
    set('startChapter',event.mode==='career'?region+'　/　生涯 '+String(e.order+1).padStart(2,'0')+' · 48':region+'　/　'+modeNames[e.mode])
    set('startName',e.title)
    set('routeName',e.title===e.route.name?weatherNames[e.weather]:e.route.name)
    set('length',lengthText(c.LENGTH))
    set('startFlags',c.gateData.length+' 道旗门')
    set('goText',e.mode==='career'?(careerDone(profile.data)===48?'重温终章':e.order?'继续生涯':'开始生涯'):'开始骑行')
    set('rideName',(e.mode==='style'?e.route.name:e.title)+'　·　'+weatherNames[e.weather])
    set('pauseTitle',e.title+'　·　'+(r.bike?assistance[r.assist]+' / '+r.bike.name:'经典'))
    set('home',event.fitting?'返回车库':event.mode==='expedition'?'保留进度离开':'返回营地')
    ticks=c.gateData.map(g=>{
      const mark=document.createElement('i')
      mark.style.left=(c.metres(g.s)-c.metres(c.START))*100/c.LENGTH+'%'
      return mark
    })
    $('ticks').replaceChildren(...ticks)
    $('opponent').hidden=e.rule!=='chase'
    result=null
  }
  const checks=['steady','showGuide','showGhost','autoPedal','rumble']
  function help(show) {
    editor.cancel()
    if(show)$('helpPanel').scrollTop=0
    if(!show)$('helpPanel').querySelector(':focus')?.blur()
    helpOpen=show
    $('qualityLabel').hidden=r.mode!=='ready'
    $('quality').value=options.setting
    $('square').checked=options.square
    $('assist').value=r.mode==='ready'?options.assist:r.assist
    $('assist').disabled=r.mode!=='ready'
    $('sensitivity').value=options.sensitivity
    $('gain').value=options.sensitivity+'%'
    for(const name of checks)$(name).checked=options[name]
    updateMode()
  }
  $('quality').onchange=e=>{
    if(r.mode!=='ready')return
    prefs.write('quality',e.target.value)
    const url=new URL(location.href)
    url.searchParams.delete('q')
    location.replace(url.toString())
  }
  $('assist').onchange=e=>{
    if(r.mode!=='ready')return
    prefs.write('assist',options.assist=e.target.value)
    actions.changeAssist()
  }
  $('sensitivity').oninput=e=>{
    prefs.write('sensitivity',options.sensitivity=Number(e.target.value))
    $('gain').value=options.sensitivity+'%'
  }
  $('square').onchange=actions.square
  for(const name of checks)$(name).onchange=e=>{
    options[name]=e.target.checked
    prefs.write(name,options[name]?'1':'0')
    actions.redraw()
  }
  function progress(value,title){
    $('loadingProgress').value=value
    set('loadingTitle',title||(value<.45?'正在加载山脊':value<.9?'正在准备赛道':'即将出发'))
  }
  function loading(title){
    document.body.dataset.screen='load'
    $('panelWrap').hidden=true
    $('loadingProgress').hidden=false
    $('retry').hidden=true
    progress(.23,title)
  }
  function error(message){
    loading(message)
    $('loadingProgress').hidden=true
    $('retry').hidden=false
  }
  function info(msg,warn=false,duration=1.65) {
    set('alert',msg)
    $('alert').classList.toggle('warn',warn)
    until=r.elapsed+duration
    $('alert').classList.add('show')
  }
  function rideGoal(){
    if(event.mode==='style'){
      const next=[event.bronze,event.silver,event.gold].find(n=>n>r.points)
      return next?'花式　'+r.points+' / '+next+' 分':'三星　'+r.points+' 分'
    }
    if(event.mode==='expedition')return '剩余救援 '+Math.max(0,event.lives-r.crashes)+'　·　'+(event.risk?'险峰':'山径')
    if(event.mode==='practice'&&r.course.precision)return r.precise?'精准过门　✓':'对准绿色菱形'
    if(target.field==='bestStreak'&&r.bestStreak<target.count)return '连续过门　'+r.gateStreak+' / '+target.count
    if(target.count)return target.label+(r[target.field]>=target.count?'　✓':'　'+r[target.field]+' / '+target.count)
    if(target.max!=null)return target.label+(r[target.field]<=target.max?'':'　·　未达成')
    if(target.limit)return (event.rule==='chase'?'对手 ':'限时 ')+clockText(target.limit,0)
    return target.label
  }
  function paceNote() {
    if(event.rule==='chase'){
      const diff=r.total-rivalTime(event,r.course,r.s)
      return (diff<0?'领先红骑手 ':'落后红骑手 ')+Math.abs(diff).toFixed(1)+' 秒'+(r.penalty?'（含罚时）':'')
    }
    if(r.bike&&r.skid>.49 && r.speed>7)return '侧滑　·　放松刹车'
    if(r.bike&&r.scrub>.65)return '入弯过快'
    return ''
  }
  function refresh(force=false) {
    if(!event || !force&&r.mode==='ride'&&r.elapsed>=lastStamp&&r.elapsed-lastStamp<.039)return
    lastStamp=r.elapsed
    set('speed',String(Math.round(r.speed*3.6)))
    set('timer',clockText(r.total))
    set('meters',Math.round(r.distance)+' m')
    set('checked',r.cleared+' / '+ticks.length)
    set('rideGoal',rideGoal())
    set('rideSecondary',target.secondary?'旗门　'+(r.cleared>=target.secondary.count?'✓':r.cleared+' / '+target.secondary.count):'')
    set('surface',!r.grounded?'腾空 '+r.air.toFixed(1)+' m':surfaces[r.bike?r.surface:r.course.surfaceAt(r.s,r.u)].name)
    const state=r.charge>.9?'蓄力完成':r.press>.3?'压车':r.rear>.3?'后刹':r.brake>.3?'制动':r.pedal>.3?'踩踏':'滑行'
    set('handling',r.grounded?state:(r.balance>.12?'抬高车头':r.balance<-.12?'压低车头':'保持平衡'))
    set('instruction',instructions(event,r,names,actions.pad()))
    set('paceNote',until>r.elapsed?'':paceNote())
    if(r.stunt)set('handling',trickName(r.stunt)+(r.spin===1?'　✓':''))
    $('preload').firstElementChild.style.transform='scaleX('+(r.stunt?r.spin:r.charge)+')'
    $('trail').style.transform='scaleX('+r.fraction+')'
    if(event.rule==='chase'){
      const c=r.course,at=rivalPosition(event,c,r.elapsed)
      $('opponent').style.left=((c.metres(at)-c.metres(c.START))/c.LENGTH*100)+'%'
    }
    $('alert').classList.toggle('show',until>r.elapsed)
    $('edgeWarning').classList.toggle('show',r.nearEdge>.42&&r.mode==='ride')
    if(r.mode==='fall')$('wash').style.setProperty('--dark',Math.min(1,r.fallTime*2.5))
  }
  function updateMode(){
    document.body.dataset.screen=r.mode
    const paused=r.mode==='paused',finished=r.mode==='finish'
    const panel=helpOpen||paused||finished
    document.body.classList.toggle('clean',r.active&&hideUI)
    $('panelWrap').hidden=!panel
    $('start').inert=panel
    $('actions').inert=panel
    $('helpPanel').hidden=!helpOpen
    $('finishPanel').hidden=!finished||helpOpen||splitOpen
    $('splitPanel').hidden=!finished||!splitOpen
    $('pausePanel').hidden=!paused||helpOpen
    if(paused) {
      set('atDistance',Math.round(r.distance)+' m')
      set('atGate',r.cleared+' / '+ticks.length)
      set('atTime',clockText(r.total,1))
      $('again').hidden=event.mode==='expedition'
    }
    ticks.forEach((tick,i)=>{tick.className=r.splits[i]?(r.splits[i].pass?'pass':'miss'):''})
    refresh(true)
  }
  function react(name,data){
    const penalty=n=>r.free?'':'　+'+n+' 秒'
    switch(name) {
      case 'gate':case 'miss':{
        const pass=name==='gate'
        const split=previous?.splits[r.gate-1]
        const msg=!pass?'漏过旗门'+penalty(2):r.course.precision?
          r.splits.at(-1).precise?'精准过门　'+r.precise+' 次':'通过旗门　·　再靠近中心':
          r.gateStreak>=3?'连续通过 '+r.gateStreak+' 门':'通过旗门　'+r.cleared+' / '+ticks.length
        info(msg+(split?'　'+deltaText(r.total-split):''),!pass)
        ticks[r.gate-1].className=pass?'pass':'miss'
        break
      }
      case 'hit':info('撞到岩石'+penalty(1),true);break
      case 'fall':info('滑出山脊'+penalty(3),true);break
      case 'recover':info(r.free?'已复位':event.mode==='expedition'?'已复位　剩余救援 '+(event.lives-r.crashes):'已复位　摔车罚时 3 秒',true);break
      case 'land':
        if(event.rule==='land'&&r.activeJump&&r.time-r.airSince>.26){
          info(r.landing>.6&&!r.interrupted?'主动起跳　·　平稳落地':'试试收回车头再落地',false,1.18)
          break
        }
        if(r.bike&&until<r.elapsed&&r.time-r.airSince>.26){
          if(r.landing>.6)info('平稳落地',false,.85)
          else if(r.landing<.32)info('重落地　·　顺坡调姿',true,1.1)
        }
        break
      case 'pump':if(until<r.elapsed)info('贴坡加速',false,.8);break
      case 'trick':info(trickName(r.stunt),false,.63);break
      case 'bailed':info(r.spin<1?'未收招　·　试试提前起跳':'落地不稳　·　动作失败',true,1.28);break
      case 'bank':info(trickName(r.stunt)+(event.mode==='style'?'　+'+data+' 分':'　·　落地成功'),false,1.39);break
      case 'unscored':info(event.mode==='style'?'在腾空坡上起跳才能得分':trickName(r.stunt)+'　·　落地成功',false,1.2);break
      case 'timedJump':info('坡顶起跳　'+r.lipJumps+' 次',false,.93);break
      case 'shortcut':info('快线加速');break
      case 'outer':info('通过稳线');break
      case 'finish':result=showResults(event,r,profile,data);break
      case 'home':case 'start':until=-1;hideUI=splitOpen=false;previous=data;result=null;break
    }
    if(['home','start','pause','resume','finish','fall','recover'].includes(name))updateMode()
  }
  function hide(){
    if(!r.active)return
    hideUI=!hideUI
    updateMode()
  }
  return {configure,progress,loading,error,updateMode,refresh,react,sound,hide,help,splits,cameraMode,binding:editor.keydown,
    get isHelp(){return helpOpen},get isSplits(){return splitOpen},get result(){return result}}
}
