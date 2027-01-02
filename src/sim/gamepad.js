import {clamp} from '../math.js'

const axis=n=>Math.sign(n)*clamp((Math.abs(n)-.14)/.84)
const button=(pad,i)=>pad.buttons[i]?.value||Number(!!pad.buttons[i]?.pressed)
export function analog(pad) {
  return {sprint:button(pad,10)>.5,steer:axis(pad.axes[0]||0),pedal:button(pad,7),brake:button(pad,6),
    rear:button(pad,5),pump:button(pad,1)>.3,trim:axis(pad.axes[3]||0)}
}

// Native controls retain keyboard focus and screen-reader semantics. D-pad
// moves spatially and the shoulders provide a deterministic tab-order fallback.
function navigate(screen,dx,dy,tab=0) {
  const scope={menu:'#hub',help:'#helpPanel',install:'#installPanel',splits:'#splitPanel',paused:'#pausePanel',finish:'#finishPanel',replay:'#replayControls',ready:'#app'}[screen]
  if(!scope)return
  const visible=[...document.querySelector(scope).querySelectorAll('button,select,input,summary')]
    .filter(b=>!b.disabled&&b.getClientRects().length&&!b.closest('[inert],[aria-hidden=true]'))
  if(!visible.length)return
  const origin=document.activeElement,index=visible.indexOf(origin)
  let chosen
  if(index<0)chosen=visible.find(b=>b.matches('#go,#continue,#advance,#playReplay,[data-do=ride]'))||visible[0]
  else if(tab)chosen=visible[(index+tab+visible.length)%visible.length]
  else if(dx && (origin.matches('select')||origin.type==='range')) {
    if(origin.matches('select'))origin.selectedIndex=clamp(origin.selectedIndex+dx,0,origin.length-1)
    else origin.valueAsNumber+=dx*(origin.id==='scrub'?2:5)
    for(const name of ['input','change'])origin.dispatchEvent(new Event(name,{bubbles:true}))
    return
  } else {
    const center=node=>{const r=node.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]}
    const [x,y]=center(origin)
    let score=Infinity
    for (const b of visible) {
      const [cx,cy]=center(b)
      const dist=(cx-x)*dx+(cy-y)*dy
      if(dist<3)continue
      const off=Math.abs((cx-x)*dy-(cy-y)*dx)
      const rank=dist+off*1.9+off*off/(dist+10)
      if(rank<score){chosen=b;score=rank}
    }
  }
  if(!chosen)return
  document.body.classList.add('pad-focus')
  chosen.focus({preventScroll:true})
  chosen.scrollIntoView({block:'nearest',inline:'nearest'})
}
function activate(actions,screen) {
  const current=document.activeElement
  if(current?.matches('select,input[type=range]'))return navigate(screen,1,0)
  if(current?.matches('button,input,summary')&&current.getClientRects().length)current.click()
  else if(screen==='menu')navigate(screen,0,1)
  else actions.confirm()
}

export function gamepad(actions,options,hop,trick) {
  let device=null,last=[],blocked=false,next=0,frame=0,direction=''
  function find(){
    try{return Array.from(navigator.getGamepads?.()||[]).find(pad=>pad?.connected && pad.mapping==='standard')}
    catch {return null}
  }
  function poll(now){
    frame=0
    device=find()
    if(!device){last=[];return}
    frame=requestAnimationFrame(poll)
    const screen=actions.screen()
    const held=device.buttons.map(b=>b.pressed||b.value>.58)
    const pressed=i=>held[i]&&!last[i]
    const previous=last
    if(blocked||document.hidden||screen==='load'){last=held;return}
    if(screen==='ride'||screen==='fall') {
      if(pressed(9))actions.pause()
      else if(pressed(3))actions.restart()
      else if(pressed(2))actions.switchView()
      else if(pressed(0))hop()
      if(pressed(4) && screen==='ride') {
        const trim=Math.abs(device.axes[3]||0)
        trick(held[5]?4:trim>.55?3:held[1]?2:1)
      }
    } else if(pressed(1)||pressed(9)&&screen!=='ready') {
      actions.pause()
    } else if(pressed(3)&&screen==='finish')actions.restart()
    else if(pressed(0)||pressed(9))activate(actions,screen)
    else {
      const dx=held[14]?-1:held[15]?1:Math.abs(device.axes[0])>.68?Math.sign(device.axes[0]):0
      const dy=held[12]?-1:held[13]?1:Math.abs(device.axes[1])>.68?Math.sign(device.axes[1]):0
      const tab=held[4]?-1:held[5]?1:0
      const id=dx+','+dy+','+tab
      if ((dx||dy||tab)&&(id!==direction||now>next)) {
        navigate(screen,dx,dx?0:dy,tab)
        next=now+(direction===id?155:335)
      }
      direction=id
    }
    if(previous===last)last=held
  }
  function start(){
    if(!frame)frame=requestAnimationFrame(poll)
  }
  function rumble(intensity,duration=90) {
    const motor=device?.vibrationActuator
    if(options.rumble&&!blocked&&!motor?.playEffect)actions.platform?.vibrate?.(intensity,duration)
    if(!options.rumble||!motor?.playEffect||blocked)return
    try {
      motor.playEffect('dual-rumble',{duration,strongMagnitude:clamp(intensity*.84),weakMagnitude:clamp(intensity)})?.catch(()=>{})
    } catch { /* Some controllers only expose a subset of effects. */ }
  }
  window.addEventListener('gamepadconnected',start)
  window.addEventListener('gamepaddisconnected',e=>{
    if(device?.index===e.gamepad.index) {
      device=null
      if(['ride','fall'].includes(actions.screen()))actions.pause()
    }
    start()
  })
  window.addEventListener('blur',()=>blocked=true)
  window.addEventListener('focus',()=>{blocked=false;start()})
  window.addEventListener('pointerdown',()=>document.body.classList.remove('pad-focus'))
  start()
  return {read:()=>device&&!blocked?analog(device):{},rumble,get connected(){return !!device}}
}
