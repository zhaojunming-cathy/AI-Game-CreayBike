import {clamp} from '../math.js'
import {followCamera} from '../sim/camera.js'
import {clockText} from '../sim/race.js'

import {chaseView} from '../sim/chase.js'

const $=id=>document.getElementById(id)

export function playback(actions,options) {
  const camera=followCamera()
  const bar=$('replayControls'),scrub=$('scrub')
  const playText=$('playReplay').querySelector('span'),playIcon=$('playReplay').querySelector('use')
  const cameraText=$('cameraReplay').querySelector('span')
  let tape=null,course,playing=false,at=0,speed=1,external=true,clip=-1,headline=''
  const highlights=$('highlight').querySelector('span')
  const rates=[1,.5,.25,2]
  function update() {
    const moment=tape.moments[clip]
    const title=moment?moment.label+'　·　'+(clip+1)+' / '+tape.moments.length:headline
    if($('replayName').textContent!==title)$('replayName').textContent=title
    const choice=moment?'完整回放':tape.moments.length?'本场集锦':'精彩腾空'
    if(highlights.textContent!==choice)highlights.textContent=choice
    $('replayClock').textContent=clockText(at,1)+' / '+clockText(tape.duration,1)
    const text=playing?'暂停':at>=tape.duration?'重播':'播放'
    if(playText.textContent!==text){
      playText.textContent=text
      playIcon.setAttribute('href','#i-'+(playing?'pause':at>=tape.duration?'replay':'play'))
    }
    const mode=external?'跟拍':'第一视角'
    if(cameraText.textContent!==mode)cameraText.textContent=mode
    if($('rateReplay').textContent!==speed+'×')$('rateReplay').textContent=speed+'×'
    scrub.value=at
    scrub.style.setProperty('--filled',(100*at/Math.max(.001,tape.duration))+'%')
  }
  function draw(dt=0) {
    if(!tape)return
    let previous=at
    at=clamp(at+dt*speed,0,tape.duration)
    if(clip>=0&&clip<tape.moments.length-1&&at>=tape.moments[clip].end){
      at=previous=tape.moments[++clip].start
      camera.reset()
    }
    if(at===tape.duration)playing=false
    const state=tape.sample(at)
    let pose=camera.frame(state,at-previous,actions.aspect(),options.steady)
    if(external)pose=chaseView(pose,state,course,actions.aspect())
    else pose.showGuide=options.showGuide
    actions.render(pose,state,tape)
    update()
  }
  function open(source,trail,title) {
    if(!source || tape)return
    tape=source
    course=trail
    speed=1
    external=true
    at=0
    clip=-1
    camera.reset()
    document.body.classList.add('in-replay')
    $('panelWrap').hidden=true
    bar.hidden=false
    headline=title+'　·　回放'
    $('highlight').hidden=!source.hasAir&&!source.moments.length
    scrub.max=tape.duration
    draw()
    play(true)
  }
  function close() {
    if(!tape)return
    tape=null;playing=false
    document.body.classList.remove('in-replay')
    bar.hidden=true
    actions.exit()
  }
  function play(value=!playing) {
    if(!tape)return
    playing=value
    if(playing){
      if(at>=tape.duration){
        if(clip>=0)clip=0
        at=tape.moments[clip]?.start??0
        camera.reset()
      }
      actions.start()
    }
    update()
  }
  function seek(time){
    camera.reset()
    at=time
    draw()
  }
  $('exitReplay').onclick=close
  $('playReplay').onclick=()=>play()
  $('cameraReplay').onclick=()=>{external=!external;camera.reset();draw()}
  $('rateReplay').onclick=()=>{speed=rates[(rates.indexOf(speed)+1)%rates.length];update()}
  $('highlight').onclick=()=>{
    if(clip>=0){clip=-1;speed=1;seek(0)}
    else{
      speed=.5
      if(tape.moments.length)clip=0
      seek(tape.moments[clip]?.start??tape.highlight)
    }
    play(true)
  }
  scrub.oninput=()=>{clip=-1;seek(Number(scrub.value))}
  return {get active(){return !!tape},get playing(){return playing},get at(){return at},open,draw,play,close}
}
