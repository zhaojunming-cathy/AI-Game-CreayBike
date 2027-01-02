import {pelotonHud} from './competition.js'
import {$,label,children,symbol,acid,white,ink,gold,mist,edge,deep} from './paint.js'
import {clamp} from '../math.js'
import {desktop} from './browser.js'

const ice='#89edff',warning='#ffb278'
const pad='rgba(6,24,34,.72)'
function controls(p,left,right,bottom){
  const {c,short}=p
  const size=short?1:1.12
  const w=132*size,h=66*size
  const x=left+3,y=bottom-h,cy=y+h/2
  p.box(x,y,w,h,pad,h/2,'rgba(225,247,255,.46)')
  p.hit('stick',x,y,w,h,'pointer')
  const dx=parseFloat($('stick').querySelector('b').style.transform?.slice(11))||0
  c.save();c.translate(x+23,cy);c.scale(-1,1);p.icon('chevron',0,0,18);c.restore()
  p.icon('chevron',x+w-23,cy,18)
  const knob=x+w/2+dx
  p.box(knob-24,cy-24,48,48,'rgba(225,242,245,.87)',24,edge)
  for(let i=-1;i<=1;i++)p.box(knob+i*6-1,cy-8,2,16,'rgba(9,34,46,.46)')
  const center=right-34*size,row=bottom-25*size
  const locations={pump:[-67,-131,48],brake:[-67,-65,54],jump:[0,-131,54],pedal:[0,-65,60],trick:[0,0,48]}
  for(const node of $('mobileControls').querySelectorAll('button')){
    const action=node.dataset.action
    // The competition HUD owns the charge ring and its single hit target.
    if(action==='sprint')continue
    const [offset,r,d]=locations[action]
    const cx=center+offset*size,cy=row+r*size,side=d*size
    const pressed=node.classList.contains('down'),primary=action==='pedal',trick=action==='trick'
    const color=primary||pressed?ink:trick?'#ffde8a':white
    const line=primary?'#f3ffae':trick?gold:'rgba(215,244,255,.60)'
    if(primary)p.box(cx-side/2-2,cy-side/2-2,side+4,side+4,'rgba(240,255,163,.29)',side)
    p.box(cx-side/2,cy-side/2,side,side,pressed?'#f8ffe5':primary?acid:pad,side,line,primary?2:1)
    p.icon(symbol(node),cx,cy-7*size,22*size,color)
    p.text(node.textContent.trim(),cx,cy+12*size,10*size,color,'center')
    p.hit(node,cx-side/2-2,cy-side/2-2,side+4,side+4,'pointer')
  }
  return {w,h,y}
}

function message(p,value,x,y,color=white,icon='',max=p.span*.66,size=12){
  if(!value)return
  const w=Math.min(max,p.measure(value,size)+21+(icon?24:0))
  const height=size+15,left=x-w/2
  p.box(left,y-height/2,w,height,color===warning?'rgba(65,29,19,.94)':deep,4)
  p.box(left,y-height/2,3,height,color===white?acid:color)
  p.pair(icon,value,x,y,size,color,'center',w-15,16)
}

function course(p,race,mid,y,w){
  const x=mid-w/2,h=p.narrow?15:p.short?17:20
  p.icon('flag',x+8,y,15,acid)
  p.text(label('checked'),x+21,y,13,white,'left',w*.28)
  p.text(label('timer'),mid,y,h,white,'center',w*.4)
  p.text(label('meters'),x+w,y,13,white,'right',w*.28)
  const top=y+(p.narrow?19:22)
  p.box(x,top,w,4,'rgba(221,243,246,.39)')
  p.box(x,top,Math.max(0,w*race.fraction),4,acid)
  for(const tick of $('ticks').children){
    const at=x+parseFloat(tick.style.left)*.01*w
    p.band(at-2,top-2,5,8,tick.className==='pass'?acid:tick.className==='miss'?warning:white,2)
  }
  if(!$('opponent').hidden){
    const at=x+parseFloat($('opponent').style.left)*.01*w
    p.box(at-4,top-2,8,8,'#ff5838',4,white)
  }
}

export function rideView(p,game){
  const {w,h,c,short,narrow,top,mid}=p
  const race=game.race
  const left=Math.max(p.left,short?15:24),right=w-Math.max(p.right,short?15:24)
  const bottom=h-Math.max(p.bottom,short?17:24)
  const color='#f0ffc7'
  p.box(0,0,w,Math.max(h*.26,102),p.grad(0,0,0,Math.max(h*.26,102),'rgba(2,15,24,.56)','rgba(2,15,24,0)'))
  c.save()
  c.shadowBlur=4;c.shadowColor='#061722';c.shadowOffsetY=1
  const fs=short?37:47
  const speedWidth=p.display(label('speed'),left,top+fs*.49,fs)
  p.text('KM/H',left+speedWidth+7,top+fs*.77,short?10:12)
  for(let i=0;i<10;i++)p.band(left+8*i,top+fs+1,8,4,i<race.speed*.36?acid:'rgba(228,249,255,.3)',2)
  const courseWidth=narrow?clamp((right-left)*.42,195,260):clamp(w*.263,224,400)
  let courseX=narrow?mid-27:mid
  if(p.cap&&p.cap.top<top+38)courseX=Math.min(courseX,p.cap.left-150-courseWidth/2)
  course(p,race,courseX,top+11,courseWidth)
  p.text(label('rideName'),left,top+fs+20,short?12:14,white,'left',p.span*.38)
  p.text([label('rideGoal'),label('rideSecondary')].filter(Boolean).join('　'),left,top+fs+40,short?11:13,color,'left',p.span*.43)
  c.restore()
  const y=desktop?bottom:controls(p,left,right,bottom).y
  if(race.pack)pelotonHud(p,race,left,right,top,bottom,courseX,courseWidth)
  const contact=$('contact'),air=contact.classList.contains('in-air'),charged=contact.classList.contains('charged')
  const indicator=charged?gold:air?ice:acid
  const cy=y-62
  p.box(left,cy,96,53,'rgba(6,24,34,.8)',4)
  p.box(left,cy,3,53,indicator)
  p.text(label('surface'),left+13,cy+14,12,air?indicator:white,'left',76)
  p.text(label('handling'),left+13,cy+32,10,charged?indicator:color,'left',76)
  p.box(left+13,cy+43,73,4,'rgba(209,228,235,.25)')
  p.box(left+13,cy+43,73*(race.stunt?race.spin:race.charge),4,indicator)
  const alert=$('alert'),warningOn=$('edgeWarning').classList.contains('show')
  if($('gridStart').hidden&&alert.classList.contains('show')){
    const color=alert.classList.contains('warn')?warning:alert.classList.contains('trick')?gold:acid
    message(p,label('alertText'),mid,top+78,color,symbol(alert),p.span*.57,14)
  }
  message(p,label('paceNote'),mid,bottom-66,acid,'',p.span*.44)
  message(p,warningOn?label('edgeWarning'):label('instruction'),mid,bottom-28,warningOn?warning:white,'',
    Math.min(p.span-287,w*.40),short?12:14)
  if(race.mode==='fall'){
    p.box(0,0,w,h,'rgba(8,12,16,'+clamp(race.fallTime*2.5)*.85+')')
  }
}

export function replayView(p){
  const {l,r,w,h,short,top}=p
  p.box(0,0,w,h,p.grad(0,0,0,h,'rgba(4,17,25,.52)',[.21,'rgba(4,17,25,0)'],[.7,'rgba(4,17,25,0)'],'rgba(4,17,25,.52)'))
  p.round('exitReplay',l,top,short?39:44)
  p.text(label('replayName'),l+55,top+20,14,white,'left',p.span-142)
  const x=Math.max(l,w*.045),width=Math.min(r,w-x)-x
  const y=h-p.bottom-45
  p.box(x,y,width,45,deep,6,edge)
  const play=$('playReplay'),cy=y+22
  p.box(x+5,y+5,56,34,acid,4)
  p.flat(play,x+5,y+5,56,34,12,ink)
  p.text(label('replayClock'),x+66,cy,12,white,'left',107)
  let cursor=x+width-4
  for(const id of ['highlight','cameraReplay','rateReplay']){
    if($(id).hidden)continue
    const cell=id==='rateReplay'?44:id==='highlight'?82:label(id).length>2?78:56
    cursor-=cell
    p.flat(id,cursor,y+5,cell,34,12,id==='highlight'?acid:white,true)
    cursor-=5
  }
  p.range($('scrub'),x+183,cy,cursor-x-192)
}
