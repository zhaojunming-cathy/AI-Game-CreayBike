import {Painter,$,label,symbol,white,mist,acid,ink,edge,deep} from './paint.js'
import {document,desktop} from './browser.js'
import {hubView} from './hub.js'
import {rideView,replayView} from './ride.js'
import {panels} from './panels.js'
import {speedFx} from '../rewards/effects.js'
import {clamp} from '../math.js'

function loading(p){
  const {w,h,c,art,short}=p
  const error=$('loading').classList.contains('is-error')
  p.box(0,0,w,h,'#081d27')
  if(art.ridge){
    const a=art.ridge,k=Math.max(w/a.width,h/a.height)
    c.drawImage(a,(w-k*a.width)*.65,(h-k*a.height)*(w/h>2.5?.09:.23),k*a.width,k*a.height)
  }
  p.box(0,0,w,h,p.grad(0,0,w*.61,0,'rgba(3,23,35,.73)','rgba(3,23,35,0)'))
  p.box(0,0,w,h,p.grad(0,h,0,h*.71,'rgba(4,18,28,.93)','rgba(4,18,28,0)'))
  const x=Math.max(p.l,w*.055),y=h-Math.max(h*.082,p.bottom+9)
  const width=Math.min(short?w*.42:w*.38,545)
  const title=Math.min(w*(error?.26:short?.35:.36),h*.69)
  const center=h*(error?.28:short?.40:.44)
  c.save()
  c.translate(x,center)
  c.transform(1,0,-.1763,1,0,0)
  if(art.title)c.drawImage(art.title,0,-title*.192,title,title*103/415)
  if(art.lockup)c.drawImage(art.lockup,title*.011,title*.106,title*.82,title*.82*35/333)
  c.restore()
  if(error){
    const lines=p.wrap(label('loadingTitle'),p.span,14)
    p.paragraph(lines,x,y-55-lines.length*21,p.span,14,21,white)
    p.primary('retry',x,y-44,122,44)
    p.flat('reduced',x+135,y-44,145,44,14,white,true)
    return
  }
  p.text(label('loadingTitle'),x,y-24,14,white,'left',width-56)
  p.text(label('loadPercent'),x+width,y-24,17,acid,'right',52,true,.15)
  p.band(x,y-6,width,6,'rgba(200,233,239,.23)',3)
  p.band(x,y-6,width*Number($('loadingProgress').value||0),6,acid,3)
  if(!short){
    const n=p.measure(label('loadTip'),13)
    p.band(p.r-n-20,y-15,10,13,acid,5)
    p.text(label('loadTip'),p.r,y-9,13,white,'right')
  }
}

function actions(p,home){
  const {narrow,short,cap,w}=p
  const side=short?39:44,height=narrow?35:side,width=narrow&&!home?30:side
  const gap=narrow?4:6,y=p.top
  let right=home?p.r:w-Math.max(p.right,short?15:24)
  if(cap&&y+height>cap.top-3&&y<cap.bottom)right=Math.min(right,cap.left-8)
  const buttons=home?['settings','sound']:['pause','sound','switchView']
  for(const id of buttons){
    if($(id).hidden)continue
    right-=width
    p.round(id,right,y,width,height)
    right-=gap
  }
}

function shortcuts(p,x,y){
  for(const item of $('shortcuts').children){
    for(const key of item.children){
      const width=Math.max(22,p.measure(key.textContent,12)+10)
      p.box(x,y-11,width,22,'rgba(8,29,38,.75)',3,edge)
      p.text(key.textContent,x+width/2,y,12,white,'center')
      x+=width+4
    }
    const title=item.lastChild.textContent
    p.text(title,x,y,13)
    x+=p.measure(title,13)+17
  }
}

function camp(p,game){
  const {w,h,short,narrow,l,r,top,c,span}=p
  p.box(0,0,w,h,p.grad(0,0,w*.48,0,'rgba(3,18,25,.62)','rgba(3,18,25,0)'))
  p.box(0,0,w,h,p.grad(0,h,0,0,'rgba(6,16,20,.90)',[.22,'rgba(11,22,26,.25)'],[.48,'rgba(2,17,23,0)'],'rgba(2,17,23,.27)'))
  c.save()
  c.shadowBlur=6;c.shadowColor='#001620';c.shadowOffsetY=2
  const logo=short?36:43
  p.icon('logo',l+logo/2,top+logo/2,logo,acid)
  p.display('CLOUDBREAK',l+logo+8,top+(short?11:15),short?23:28)
  p.text('云 脊 速 降',l+logo+8,top+(short?31:36),short?10:12)
  const footer=h-Math.max(p.bottom,short?15:24)-(short?39:58)
  const navY=footer+(short?25:33)
  const nav=Array.from($('campNav').children)
  const fs=narrow?12:short?13:14,space=narrow?11:short?22:34
  const icon=short?20:25,gap=narrow?3:short?5:8
  const widths=nav.map(button=>p.measure(button.textContent,fs)+icon+gap)
  let x=l
  nav.forEach((button,i)=>{
    if(i===4)x=r-widths[4]-widths[5]-space
    const size=widths[i]
    p.icon(symbol(button),x+icon/2,navY,icon)
    p.text(button.textContent,x+icon+gap,navY,fs)
    p.hit(button,x-4,navY-19,size+8,38)
    x+=size+space
  })
  const showHint=!narrow&&h>364
  const buttonH=short?41:52,buttonW=narrow?150:short?182:235
  const buttonY=footer-(short?showHint?35:12:79)-buttonH
  const titleSize=short?clamp(w*.047,36,39):clamp(w*.052,50,80)
  const titleY=buttonY-(short?60:87),chipY=titleY-titleSize*.55-(short?29:41)
  const chipW=short?89:103,chipH=short?21:24
  p.band(l,chipY,chipW,chipH,acid,7)
  c.shadowBlur=0;c.shadowOffsetY=0
  p.text(label('startChapter'),l+chipW/2,chipY+chipH/2,short?11:13,ink,'center',chipW-14)
  c.shadowBlur=6;c.shadowOffsetY=2
  p.text(label('startRegion'),l+chipW+13,chipY+chipH/2,short?11:13)
  p.text(label('startName'),l,titleY,titleSize,white,'left',span*.60,true,.14)
  const infoY=buttonY-(short?22:34),font=short?12:14
  const name=label('routeName')
  p.text(name,l,infoY,font)
  let at=l+p.measure(name,font)+12
  for(const [name,id] of [['route','length'],['gates','startFlags']]){
    p.icon(name,at+7,infoY,14,acid)
    p.text(label(id),at+20,infoY,font)
    at+=p.measure(label(id),font)+32
  }
  if(showHint&&desktop)shortcuts(p,l,buttonY+buttonH+(short?14:30))
  else if(showHint)p.text($('start').querySelector('.guide.mobile').textContent,l,buttonY+buttonH+(short?14:30),short?11:14)
  c.restore()
  p.line(l,footer,span,'rgba(207,235,248,.3)')
  p.primary('go',l,buttonY,buttonW,buttonH,short?14:18)
  p.flat($('raceNow'),l+buttonW+10,buttonY,short?112:144,buttonH,short?14:17,white,true)
  const sx=l+buttonW+(short?132:164),sw=Math.min(short?114:144,r-sx)
  const chosen=game.collection.selected()
  const text=chosen?(game.collection.data.trial?'试骑 · ':'')+chosen.name:'限定收藏'
  p.box(sx,buttonY,sw,buttonH,'rgba(5,24,34,.84)',6,chosen?.accent||'#ffc862')
  p.pair('bike',text,sx+sw/2,buttonY+buttonH/2,short?13:16,chosen?.accent||'#ffdb89','center',sw-10,18)
  p.hit(game.deck.entry,sx,buttonY,sw,buttonH)
  if(desktop&&!short){
    p.box(l+141,buttonY+15,42,22,'#eaff98',3,'#536829')
    p.text(label('enter'),l+162,buttonY+26,12,ink,'center')
  }
}

export function interfaceFor(screen,game,art){
  const p=new Painter(screen,art)
  function draw(){
    p.start()
    const page=game.screen()
    if(page==='load'||document.body.dataset.screen==='load')loading(p)
    else if(game.deck.opened)game.deck.draw(p)
    else if(game.hub?.page)hubView(p,game.hub.page)
    else if(game.replay.active)replayView(p)
    else{
      const modal=['help','paused','finish','splits'].includes(page)
      if(!modal){
        if(page==='ready')camp(p,game)
        else if(!document.body.classList.contains('clean')){
          if(game.collection.data.effects&&!game.options.steady&&page==='ride'&&!game.options.square&&
              (!game.options.chase||screen.software))speedFx(p.c,p.w,p.h,game.race,game.race.bike?.edition)
          rideView(p,game)
        }
        if(!document.body.classList.contains('clean'))actions(p,page==='ready')
      }else panels(p,page,game)
    }
    if(!$('toast').hidden){
      const w=Math.min(p.span,p.measure(label('toast'),13)+42)
      p.box((p.w-w)/2,p.h-p.bottom-48,w,40,deep,8,edge)
      p.text(label('toast'),p.w/2,p.h-p.bottom-28,13,white,'center',w-16)
    }
    return p.areas
  }
  return {draw}
}
