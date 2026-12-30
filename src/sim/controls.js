import {clamp} from '../math.js'
export function controls(canvas,actions){
 const held=new Set(),actionsDown=new Map()
 const tracked=new Set(['KeyA','KeyD','KeyW','KeyS','ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Space','Enter','KeyR','KeyP','KeyM','KeyH','KeyC','KeyF','Escape'])
 const pad=document.getElementById('stick'),knob=pad.querySelector('b')
 let drive=null,pending=false,pointerAxis=0,mouseId=-1,buttons=0
 function start(){if(actions.ready())actions.begin()}
 function updateKnob(v){knob.style.transform='translateX('+v*32+'px)'}
 function stop(){
  held.clear();actionsDown.clear();mouseId=-1;buttons=0;pending=false;pointerAxis=0;drive=null;updateKnob(0)
  for(const b of document.querySelectorAll('[data-action]'))b.classList.remove('down')
 }
 function keydown(e){
   if(e.ctrlKey||e.metaKey||e.altKey||!tracked.has(e.code))return
   if((e.target instanceof HTMLInputElement||e.target instanceof HTMLSelectElement)&&!e.target.closest('[hidden]')&&e.code!=='Escape')return
   if((e.code==='Enter'||e.code==='Space')&&e.target instanceof HTMLButtonElement&&e.target.matches(':focus-visible'))return
   e.preventDefault()
   if(e.repeat)return
   switch(e.code){
    case 'Enter':actions.confirm();return
    case 'KeyR':actions.restart();return
    case 'Escape':case 'KeyP':actions.pause();return
    case 'KeyH':actions.hide();return
    case 'KeyC':actions.square();return
    case 'KeyM':actions.mute();return
    case 'KeyF':actions.full();return
    case 'Space':
     if(actions.ready())start()
     else if(actions.inRun())pending=true
     else actions.confirm()
     return
   }
   if(actions.ready())start()
   held.add(e.code)
 }
 window.addEventListener('keydown',keydown)
 window.addEventListener('keyup',e=>held.delete(e.code))
 window.addEventListener('blur',stop)
 function press(e){
   if(!actions.inRun())return
   e.preventDefault()
   const btn=e.currentTarget,kind=btn.dataset.action
   const mouse=e.pointerType==='mouse'
   btn.setPointerCapture(e.pointerId)
   if(kind){
     actionsDown.set(e.pointerId,kind)
     btn.classList.add('down')
     if(kind==='jump')pending=true
   }else{
     if(mouse&&btn===canvas)mouseId=e.pointerId
     else if(!drive)beginDrag(e)
     move(e)
   }
 }
 function beginDrag(e){
   const isPad=e.currentTarget===pad,rect=isPad?pad.getBoundingClientRect():null
   drive={id:e.pointerId,base:isPad?rect.x+rect.width/2:e.clientX,
      downX:e.clientX,downY:e.clientY,time:e.timeStamp,moved:false,mouse:e.pointerType==='mouse',isPad}
 }
 function endDrag(e,tap){
   if(!drive||drive.id!==e.pointerId)return
   if(tap&&!drive.moved&&!drive.isPad&&e.timeStamp-drive.time<260)pending=true
   pointerAxis=0;drive=null;updateKnob(0)
 }
 function move(e){
   // A mouse only sends pointerdown for the first held button. Chorded
   // presses and releases arrive as moves with an updated buttons mask.
   if(e.pointerId===mouseId){
     const changed=buttons^e.buttons
     buttons=e.buttons
     if(changed&1){
       if(!(buttons&1))endDrag(e,true)
       else if(!drive)beginDrag(e)
     }
   }
   if(!drive||e.pointerId!==drive.id)return
   const dx=e.clientX-drive.base
   if(Math.abs(e.clientX-drive.downX)>5||Math.abs(e.clientY-drive.downY)>5)drive.moved=true
   const radius=drive.isPad?47:drive.mouse?Math.min(innerWidth*.14,156):61
   pointerAxis=clamp((dx-Math.sign(dx)*Math.min(3,Math.abs(dx)))/radius,-1,1)
   updateKnob(pointerAxis)
 }
 function release(e){
   if(e.pointerId===mouseId){mouseId=-1;buttons=0}
   endDrag(e,e.type==='pointerup')
   actionsDown.delete(e.pointerId)
   if(!heldButton(e.currentTarget.dataset.action))e.currentTarget.classList.remove('down')
 }
 for(const btn of [canvas,pad,...document.querySelectorAll('[data-action]')]){
   btn.addEventListener('pointerdown',press)
   btn.addEventListener('pointermove',move)
   for(const evt of ['pointerup','pointercancel','lostpointercapture'])btn.addEventListener(evt,release)
   btn.addEventListener('contextmenu',e=>e.preventDefault())
 }
 function heldButton(kind){
   if((kind==='brake'&&(buttons&2))||(kind==='pedal'&&(buttons&4)))return 1
   for(const v of actionsDown.values())if(v===kind)return 1
   return 0
 }
 function read(){
   const left=held.has('ArrowLeft')||held.has('KeyA'),right=held.has('ArrowRight')||held.has('KeyD')
   const turn=Number(right)-Number(left),jump=pending
   pending=false
   return {steer:turn||pointerAxis,pedal:held.has('KeyW')||held.has('ArrowUp')?1:heldButton('pedal'),
     brake:held.has('KeyS')||held.has('ArrowDown')?1:heldButton('brake'),jump}
 }
 return {stop,read}
}
