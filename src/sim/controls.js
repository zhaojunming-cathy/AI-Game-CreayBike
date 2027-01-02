import {clamp} from '../math.js'
import {arrows,shortcuts} from './bindings.js'
import {gamepad} from './gamepad.js'
export function controls(canvas,actions,options){
 const held=new Set(),actionsDown=new Map()
 const pad=document.getElementById('stick'),knob=pad.querySelector('b')
 const actionButtons=Object.fromEntries([...document.querySelectorAll('[data-action]')].map(b=>[b.dataset.action,b]))
 let drive=null,sprint=false,pending=false,pointerAxis=0,mouseId=-1,buttons=0
 let trim=0,posePointer=-1,poseBase=0,poseX=0,trick=0,swiped=false,gestureKind=''
 const controller=gamepad(actions,options,()=>pending=true,value=>trick=value)
 function start(){if(actions.ready())actions.begin()}
 function updateKnob(v){knob.style.transform='translateX('+v*32+'px)'}
 function stop(){
   sprint=false;trim=0;posePointer=-1;trick=0;swiped=false;gestureKind='';held.clear();actionsDown.clear();mouseId=-1;buttons=0;pending=false;pointerAxis=0;drive=null;updateKnob(0)
  for(const b of document.querySelectorAll('[data-action]'))b.classList.remove('down')
 }
 function keydown(e){
   const screen=actions.screen()
   if(e.ctrlKey||e.metaKey||e.altKey||screen==='load'||screen==='install')return
   if(screen==='help'&&actions.binding(e)){e.preventDefault();return}
   const native=e.target.closest?.('input,select,button,summary')
   if(e.code==='Escape'){e.preventDefault();if(!e.repeat)actions.pause();return}
   if(native && (native.matches('input,select')||(['Space','Enter'].includes(e.code)&&native.matches(':focus-visible'))))return
   if(screen==='menu'||screen==='help'||screen==='splits')return
   if(screen==='replay'){
     if(e.code==='Space'||e.code==='Enter'||e.code==='KeyP'){e.preventDefault();if(!e.repeat)actions.confirm()}
     return
   }
   const command=shortcuts[e.code]
   if(command){
     e.preventDefault()
     if(!e.repeat)actions[command]()
     return
   }
   const key=arrows[e.code]||Object.keys(options.bindings).find(k=>options.bindings[k]===e.code)
   if(!key)return
   e.preventDefault()
   if(e.repeat)return
   if(key==='sprint'){if(actions.inRun())sprint=true;return}
   if(key==='trick'){
     if(actions.inRun()) {
       // The modifier is sampled when the trick is requested. This keeps the
       // familiar one-key whip while adding two deliberate advanced variants.
       trick=held.has(options.bindings.rear)?4:held.has(options.bindings.forward)?3:held.has(options.bindings.pump)?2:1
     }
     return
   }
   if(key==='jump'){
     if(actions.ready())start()
     else if(actions.inRun())pending=true
     else if(screen==='finish'||screen==='paused')actions.confirm()
     return
   }
   if(actions.ready())start()
   if(actions.inRun())held.add(e.code)
 }
 window.addEventListener('keydown',keydown)
 window.addEventListener('keyup',e=>held.delete(e.code))
 window.addEventListener('blur',stop)
 function setAction(e,kind){
   if(kind==='sprint')sprint=true
   const sliding=actionsDown.has(e.pointerId)
   actionsDown.set(e.pointerId,kind)
   for(const [key,button] of Object.entries(actionButtons))
     button.classList.toggle('down',!!heldButton(key)||key==='brake'&&!!heldButton('rear'))
   if(kind==='jump'||kind==='trick'){
     const rect=actionButtons.jump.getBoundingClientRect()
     if(kind==='jump')pending=true
     posePointer=e.pointerId
     poseBase=e.clientY
     poseX=kind==='jump'?(sliding?rect.left+rect.width/2:e.clientX):e.clientX
     trim=0
     swiped=false
     gestureKind=kind
   }
 }
 function press(e){
   if(!actions.inRun())return
   e.preventDefault()
   const btn=e.currentTarget,kind=btn.dataset.action
   const mouse=e.pointerType==='mouse'
   btn.setPointerCapture(e.pointerId)
   if(kind)setAction(e,kind)
   else{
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
   // The right thumb can slide between controls without letting go of
   // steering with the other hand. Once airborne the same drag sets pitch.
   const action=actionsDown.get(e.pointerId)
   if(action && action!=='jump' && e.pointerType!=='mouse'){
     const hit=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-action]')?.dataset.action
     if(action==='pedal'&&hit==='sprint')setAction(e,'sprint')
     else if(action==='sprint'&&hit==='pedal')setAction(e,'pedal')
     else if((action==='pump'||action==='pedal')&&hit==='jump')setAction(e,'jump')
     else if(action==='pedal'&&hit==='pump')setAction(e,'pump')
     else if(action==='pedal'&&hit==='brake')setAction(e,'brake')
     else if(action==='brake'||action==='rear'){
       const next=hit==='pedal'?'pedal':e.clientY<actionButtons.brake.getBoundingClientRect().top-4?'rear':'brake'
       if(action!==next)setAction(e,next)
     }
   }
   if(e.pointerId===posePointer){
     const dx=e.clientX-poseX,dy=e.clientY-poseBase
     if(gestureKind==='trick'){
       // Trigger as soon as we know the direction. Wait until pointerup for
       // a tap: a whip sent on pointerdown would consume this jump first.
       if(!swiped && Math.max(Math.abs(dx),Math.abs(dy))>20){
         swiped=true
         trick=Math.abs(dx)>Math.abs(dy)?(dx<0?1:2):(dy<0?3:4)
       }
     }else{
       trim=clamp(dy/48,-1,1)
       // The jump pad is close to the right bezel. A short flick in either
       // direction selects a trick without consuming vertical trim.
       if(!swiped && Math.abs(dx)>28 && Math.abs(dx)>Math.abs(dy)){
         swiped=true
         trick=dx<0?1:2
       }
     }
   }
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
   if(e.pointerId===posePointer){
     if(e.type==='pointerup'&&gestureKind==='trick'&&!swiped&&actions.inRun())trick=1
     trim=0;posePointer=-1;gestureKind=''
   }
   if(e.pointerId===mouseId){mouseId=-1;buttons=0}
   endDrag(e,e.type==='pointerup')
   if(actionsDown.delete(e.pointerId)){
     for(const [key,button] of Object.entries(actionButtons))
       if(!heldButton(key)&&!(key==='brake'&&heldButton('rear')))button.classList.remove('down')
   }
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
   const buttons=controller.read()
   const down=(name,alias)=>held.has(options.bindings[name])||held.has(alias)||heldButton(name)
   const turn=Number(down('right','ArrowRight'))-Number(down('left','ArrowLeft'))
   const jump=pending,brake=down('brake','ArrowDown')?1:buttons.brake||0
   const stunt=trick,burst=sprint
   sprint=false
   trick=0
   pending=false
   const rear=down('rear')?1:buttons.rear||0
   const auto=options.autoPedal&&!brake&&!rear
   return {
     steer:clamp((turn||pointerAxis||buttons.steer||0)*options.sensitivity*.01,-1,1),
     pedal:down('pedal','ArrowUp')||auto?1:buttons.pedal||0,
     brake,jump,rear,sprint:burst||!!buttons.sprint,trick:stunt,pump:!!down('pump')||!!buttons.pump,
     trim:Number(down('back'))-Number(down('forward'))||trim||buttons.trim||0
   }
 }
 return {stop,read,rumble:controller.rumble,get connected(){return controller.connected}}
}
