import {clockText,gateData} from './sim/race.js'
import {metres,LENGTH} from './world/course.js'
import {prefs} from './sim/preferences.js'
import {award,record,saveRecord,deltaText} from './sim/score.js'
const $=id=>document.getElementById(id)
function text(id,value){
 const el=$(id)
 if(el.textContent!==value)el.textContent=value
}
function icon(id,name,desc){
 const element=$(id)
 element.querySelector('use').setAttribute('href','#i-'+name)
 element.setAttribute('aria-label',desc)
}
export function createHud(race,actions,options){
 let lastStamp=-10,helpOpen=false,alertEnds=0,hideUI=false,previous=record()
 $('length').textContent=(LENGTH/1000).toFixed(2)+' KM'
 const ticks=gateData.map(g=>{
   const i=document.createElement('i')
   i.style.left=100*metres(g.s)/LENGTH+'%'
   $('ticks').append(i);return i
 })
 const toggles=['go','pause','continue','restart','again','home','toStart','settings','help','closeHelp','ok','expand','sound','retry']
 const handlers=[actions.begin,actions.pause,actions.pause,actions.restart,actions.restart,actions.home,actions.home,
   ()=>help(true),()=>help(true),()=>help(false),()=>help(false),actions.full,actions.mute,()=>location.reload()]
 toggles.forEach((id,i)=>$(id).addEventListener('click',e=>{e.currentTarget.blur();handlers[i]()}))
 if(!document.fullscreenEnabled&&!document.webkitFullscreenEnabled)$('expand').hidden=true
 function syncFull(){icon('expand',document.fullscreenElement||document.webkitFullscreenElement?'exit':'full',document.fullscreenElement?'退出全屏':'全屏')}
 document.addEventListener('fullscreenchange',syncFull);document.addEventListener('webkitfullscreenchange',syncFull)
 function sound(){icon('sound',options.mute?'silent':'volume',options.mute?'开启声音':'关闭声音')}
 sound()
 function help(show){
    if(!show&&$('helpPanel').contains(document.activeElement))document.activeElement.blur()
    helpOpen=show
    $('qualityLabel').hidden=race.mode!=='ready'
    $('quality').value=options.setting
    $('square').checked=options.square
    $('steady').checked=options.steady
    updateMode()
 }
 $('quality').addEventListener('change',e=>{
    if(race.mode!=='ready')return
    prefs.write('quality',e.target.value)
    const url=new URL(location.href);url.searchParams.delete('q')
    if(options.square)url.searchParams.set('square','1');else url.searchParams.delete('square')
    location.replace(url.toString())
 })
 $('square').addEventListener('change',actions.square)
 $('steady').addEventListener('change',e=>{
    options.steady=e.target.checked;prefs.write('steady',options.steady?'1':'0')
    actions.redraw()
 })
 function info(msg,warn=false,duration=1.65){
    text('alert',msg)
    $('alert').classList.toggle('warn',warn);alertEnds=race.elapsed+duration
    $('alert').classList.add('show')
 }
 function progress(value){
    $('loadingProgress').value=value
    text('loadingTitle',value<.45?'正在加载风岬线':value<.9?'正在准备赛道':'即将出发')
 }
 function error(message){
    document.body.dataset.screen='load';text('loadingTitle',message)
    $('loadingProgress').hidden=true;$('retry').hidden=false
    $('panelWrap').hidden=true
 }
 function refresh(force=false){
    const r=race
    // HUD values needn't trigger layout every time the physics integrator ticks.
    if(!force&&r.mode==='ride'&&r.elapsed>=lastStamp&&r.elapsed-lastStamp<.039)return
    lastStamp=r.elapsed
    text('speed',String(Math.round(r.speed*3.6)))
    text('timer',clockText(r.total))
    text('meters',Math.round(r.distance)+' m')
    text('checked',r.cleared+' / '+ticks.length)
    $('trail').style.transform='scaleX('+r.fraction+')'
    $('alert').classList.toggle('show',alertEnds>r.elapsed)
    $('edgeWarning').classList.toggle('show',r.nearEdge>.42&&r.mode==='ride')
    if(r.mode==='fall')$('wash').style.setProperty('--dark',Math.min(1,r.fallTime*2.5))
 }
 function updateMode(){
    document.body.dataset.screen=race.mode
    const pause=race.mode==='paused',finish=race.mode==='finish'
    document.body.classList.toggle('clean',race.active&&hideUI)
    $('panelWrap').hidden=!(helpOpen||finish||pause)
    $('helpPanel').hidden=!helpOpen;$('finishPanel').hidden=!finish||helpOpen;$('pausePanel').hidden=!pause||helpOpen
    if(pause){
       text('atDistance',Math.round(race.distance)+' m')
       text('atGate',race.cleared+' / '+ticks.length)
       text('atTime',clockText(race.total,1))
    }
    ticks.forEach((tick,i)=>{tick.className=race.splits[i]?(race.splits[i].pass?'pass':'miss'):''})
    refresh(true)
 }
 function finish(verified){
    const t=race.total,old=previous?.time
    const best=!old||t<old
    if(best&&verified)saveRecord(race)
    text('medal',award(race))
    text('result',clockText(t))
    text('record',best?(old?'个人纪录提升 '+(old-t).toFixed(2)+' 秒':'首次完成风岬线'):'个人最佳  '+clockText(old))
    text('top',Math.round(race.peak*3.6));text('longest',race.bestJump.toFixed(1))
    text('finalGate',race.cleared+' / '+ticks.length)
    text('penalties','骑行 '+clockText(race.elapsed)+'　罚时 +'+race.penalty+' 秒　摔车 '+race.crashes+' 次')
 }
 function react(name,verified=true){
    if(name==='gate'||name==='miss'){
       const pass=name==='gate'
       const split=previous?.splits[race.gate-1]
       const outcome=pass?'通过旗门　'+race.cleared+' / '+ticks.length:'漏过旗门　+2 秒'
       info(outcome+(split?'　'+deltaText(race.total-split):''),!pass,1.65)
       ticks[race.gate-1].className=pass?'pass':'miss'
    }
    if(name==='hit')info('撞到岩石　+1 秒',true)
    if(name==='fall')info('滑出山脊　+3 秒',true)
    if(name==='recover')info('已复位　摔车罚时 3 秒',true)
    if(name==='finish')finish(verified)
    if(name==='start'||name==='home'){alertEnds=0;hideUI=false;previous=record()}
    if(['home','start','pause','resume','finish','fall','recover'].includes(name))updateMode()
 }
 function hide(){
   if(!race.active)return
   hideUI=!hideUI;updateMode()
 }
 return {progress,error,updateMode,refresh,react,sound,hide,help,get isHelp(){return helpOpen}}
}
