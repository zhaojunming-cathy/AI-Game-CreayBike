import {document,window,fire,desktop} from './browser.js'
import {clamp} from '../math.js'

const contains=(a,x,y)=>x>=a.x&&x<=a.x+a.w&&y>=a.y&&y<=a.y+a.h

// One capture per finger. Route all ride gestures to the same recognisers
// as the web game, including sliding between buttons and trick direction.
export function connectInput(surface,game,areas,request){
  const fingers=new Map(),held=new Set(),canvas=document.getElementById('game')
  let lastTap,mouseMask=0
  function pick(x,y){
    const all=areas()
    for(let i=all.length-1;i>=0;i--)if(contains(all[i],x,y))return all[i]
    if(game.actions.inRun())return {node:canvas,kind:'pointer'}
  }
  document.elementFromPoint=(x,y)=>pick(x,y)?.node||canvas
  function range(area,x){
    const {node}=area,step=Number(node.step)||1
    const value=Number(node.min)+clamp((x-area.x)/area.w)*(Number(node.max)-Number(node.min))
    node.value=String(Math.round(value/step)*step)
    fire(node,'input')
  }
  function click(node){
    if(node.disabled||!node.isConnected)return
    if(node.type==='checkbox'){
      node.checked=!node.checked
      fire(node,'change')
    }else if(node.localName==='summary'){
      const details=node.parentElement
      details.open=!details.open
      fire(details,'toggle')
    }else fire(node,'click',{detail:1})
  }
  function input(type,t,mouse=false){
    const id=mouse?1000000:(t.identifier??0)
    const x=(t.clientX??t.pageX??t.x)/surface.layout.scale
    const y=(t.clientY??t.pageY??t.y)/surface.layout.scale
    if(type==='pointerdown'){
      if(fingers.has(id))return
      const hit=pick(x,y)
      if(!hit)return
      fingers.set(id,{hit,x,y,lastX:x,lastY:y,start:hit.pane?.node.scrollTop||0,moved:false})
    }
    const finger=fingers.get(id)
    if(!finger)return
    const {hit}=finger,{node,kind,pane}=hit
    if(Math.hypot(finger.x-x,finger.y-y)>6)finger.moved=true
    const up=type==='pointerup'
    if(up||type==='pointercancel')fingers.delete(id)
    if(kind==='pointer'||kind==='model'){
      const point={pointerId:id,clientX:x,clientY:y,pointerType:mouse?'mouse':'touch',buttons:mouseMask}
      // The simulator and some hosts coalesce fast swipes into start/end.
      if(up&&(finger.lastX!==x||finger.lastY!==y))fire(node,'pointermove',point)
      fire(node,type,point)
      if(kind==='model'&&up&&!finger.moved){
        const now=Date.now()
        if(lastTap?.node===node&&now-lastTap.time<330&&Math.hypot(lastTap.x-x,lastTap.y-y)<25){
          fire(node,'dblclick')
          lastTap=null
        }else lastTap={x,y,node,time:now}
      }
    }else if(kind==='range'){
      // On compact screens the sensitivity slider is in the middle of
      // settings. A vertical swipe starting there should scroll the pane
      // without first committing an unintended sensitivity change.
      if(type!=='pointercancel'){
        if(!pane||mouse)range(hit,x)
        else{
          if(!finger.axis&&finger.moved){
            finger.axis=Math.abs(y-finger.y)>Math.abs(x-finger.x)?'y':'x'
          }
          if(finger.axis==='y')pane.node.scrollTop=clamp(finger.start+finger.y-y,0,pane.max)
          else if(up||finger.axis==='x')range(hit,x)
        }
      }
    }else if(pane&&finger.moved&&type!=='pointercancel'){
      pane.node.scrollTop=clamp(finger.start+finger.y-y,0,pane.max)
    }else if(up&&kind!=='scroll'&&!finger.moved&&contains(hit,x,y)){
      click(node)
    }
    finger.lastX=x
    finger.lastY=y
    if(!game.race.active&&!game.replay.playing||kind!=='pointer')request()
  }
  function reset(){
    for(const [id,{hit}] of fingers){
      if(hit.kind==='pointer'||hit.kind==='model')fire(hit.node,'pointercancel',{pointerId:id})
    }
    fingers.clear()
    held.clear()
    lastTap=null
    mouseMask=0
    game.keys.stop()
  }
  for(const [event,type] of Object.entries({Start:'pointerdown',Move:'pointermove',End:'pointerup',Cancel:'pointercancel'})){
    tt['onTouch'+event](packet=>{
      if(document.hidden)return
      const changed=packet?.changedTouches,remaining=packet?.touches||[]
      if(!changed?.length&&event==='Cancel'){reset();return}
      if(!changed?.length&&event==='End'){
        // touches only contains the fingers still held on the surface.
        const held=new Set(Array.from(remaining,t=>t.identifier??0))
        for(const [identifier,f] of fingers){
          if(identifier===1000000||held.has(identifier))continue
          input(type,{identifier,clientX:f.lastX*surface.layout.scale,clientY:f.lastY*surface.layout.scale})
        }
        return
      }
      for(const t of changed?.length?changed:remaining)input(type,t)
    })
  }
  if(desktop){
    function key(event,down){
      if(game.deck?.opened){
        if(down&&event.key==='Escape'&&!game.collection.busy){game.deck.close();request()}
        return
      }
      const {key}=event
      const code=event.code||(/^[a-z]$/i.test(key)?'Key'+key.toUpperCase():/^\d$/.test(key)?'Digit'+key:
        ({' ':'Space',Shift:'ShiftLeft'})[key]||key)
      fire(window,down?'keydown':'keyup',{key,code,repeat:held.has(code)})
      if(down)held.add(code)
      else held.delete(code)
      request()
    }
    tt.onKeyDown?.(e=>key(e,true))
    tt.onKeyUp?.(e=>key(e,false))
    tt.onMouseDown?.(e=>{
      const prior=mouseMask
      mouseMask|=[1,4,2][e.button]||1
      input(prior?'pointermove':'pointerdown',e,true)
    })
    tt.onMouseMove?.(e=>input('pointermove',e,true))
    tt.onMouseUp?.(e=>{
      mouseMask&=~([1,4,2][e.button]||1)
      input(mouseMask?'pointermove':'pointerup',e,true)
    })
    tt.onWheel?.(e=>{
      const target=pick(e.x/surface.layout.scale,e.y/surface.layout.scale)
      if(target?.kind==='model')fire(target.node,'wheel',{deltaY:e.deltaY})
      const pane=target?.pane
      if(pane)pane.node.scrollTop=clamp(pane.node.scrollTop+e.deltaY,0,pane.max)
      request()
    })
  }
  return reset
}
