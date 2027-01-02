import {children,symbol,pressed,edge,mist,white,acid,ink} from './paint.js'
import {selectedRow,viewer} from './hub.js'

function workshop(p,content,center){
  const {x,y,w,h}=center,mid=x+w/2,show=content.querySelector('.bike-show')
  const fs=p.short?26:43
  const title=y+(p.short?13:34)
  p.display(show.querySelector('h1').textContent,mid,title,fs,'center',w)
  if(!p.short)p.text(show.querySelector('p').textContent,mid,title+42,12,mist,'center',w)
  const top=y+(p.short?28:99),bottom=y+h-(p.short?30:46)
  const bars=children(show,'.handling-bars>div')
  const bh=bars.length?(p.short?56:74):4
  viewer(p,content,x,top,w,bottom-bh-top,true)
  bars.forEach((row,i)=>{
    const left=x+10+i%2*(w-20)/2,cy=bottom-bh+(Math.floor(i/2)+.5)*bh/3
    const value=Number(row.querySelector('meter').getAttribute('value'))
    const change=row.querySelector('small')
    const width=(w-20)/2-58
    p.text(row.querySelector('span').textContent,left,cy,10,mist)
    p.box(left+25,cy-4,width,7,'#41585d')
    p.box(left+25,cy-4,width*value,7,acid)
    p.text(change.textContent,left+width+49,cy,10,change.textContent==='—'?mist:
      change.classList.contains('up')?acid:'#ff9c77','right',23)
  })
  const [stock,test]=children(show,'.garage-tools button')
  const a=Math.min(72,w*.39),b=Math.min(114,Math.max(92,p.measure(test.textContent,11)+24),w-a-9)
  const x0=mid-(a+b+8)/2
  p.flat(stock,x0,bottom+.5,a,p.short?29:37,11,mist,true)
  p.flat(test,x0+a+8,bottom+.5,b,p.short?29:37,11,acid,true)
}

function paintChoices(p,part,x,y,w){
  const columns=Math.max(1,Math.floor(w/33)),step=w/columns
  children(part,'button').forEach((button,i)=>{
    const cx=x+i%columns*step+step/2,cy=y+Math.floor(i/columns)*33+16
    const paint=button.style.getPropertyValue('--paint')
    if(pressed(button))p.box(cx-16,cy-16,32,32,'#0c1d26',16,white,1.75)
    p.box(cx-13,cy-13,26,26,p.grad(cx,cy-13,cx,cy+13,'#f2ffff',paint,paint),13,edge)
    p.box(cx-13,cy-13,26,26,p.grad(cx,cy-13,cx,cy+13,'rgba(10,21,28,0)','rgba(10,21,28,.18)'),13)
    p.icon(symbol(button),cx,cy,14,ink)
    p.hit(button,cx-16,cy-16,32,32)
  })
}

function outfits(p,part,x,y,w){
  children(part,'button').forEach((button,i)=>{
    const top=y+i*61,active=pressed(button)
    const swatch=button.querySelector('.suit')
    const shirt=swatch.style.getPropertyValue('--jersey')
    const cap=swatch.style.getPropertyValue('--cap')
    if(active)selectedRow(p,x,top,w,53,acid)
    else p.box(x,top,w,53,'rgba(112,154,168,.06)')
    p.line(x,top+52,w)
    const sx=x+13,sy=top+11
    p.poly(cap,sx,sy+4,sx+9,sy,sx+14,sy+5,sx+22,sy,sx+32,sy+4,sx+31,sy+15,sx+26,sy+14,sx+26,sy+30,sx+5,sy+30,sx+5,sy+14,sx,sy+15)
    p.poly(shirt,sx+5,sy+13,sx+24,sy+1,sx+32,sy+4,sx+31,sy+14,sx+26,sy+13,sx+5,sy+29)
    p.poly(white,sx+5,sy+11,sx+22,sy,sx+25,sy+1,sx+5,sy+14)
    p.text(button.children[1].textContent,x+59,top+26,14,active?acid:white)
    const unlock=button.querySelector('.unlock')
    if(unlock)p.pair(symbol(unlock),unlock.textContent,x+w-11,top+26,12,mist,'right',65,15)
    else if(active)p.icon('check',x+w-23,top+26,18,acid)
    p.hit(button,x,top,w,54)
  })
}

function strip(p,part,x,y,w){
  const width=(w-6)/2
  children(part,'button').forEach((button,i)=>{
    const left=x+i%2*(width+6),top=y+Math.floor(i/2)*43
    const active=pressed(button),cy=top+18.5
    p.c.save()
    if(button.disabled)p.c.globalAlpha=.48
    p.box(left,top,width,37,active?'#293d40':'#1b333d',5,active?acid:edge)
    if(active)p.box(left+1,top+1,3,35,acid,1)
    const decal=button.querySelector('.decal'),grip=button.querySelector('.grip')
    const dx=decal?27:grip?20:0
    if(decal){
      for(let k=0;k<3;k++)p.band(left+8+k*6,cy-6,10,12,decal.style.getPropertyValue(k===0?'--stripe':'--trim'),6)
    }
    if(grip)p.box(left+9,cy-4,14,8,grip.style.getPropertyValue('--colour'),2,edge)
    p.pair(symbol(button),button.textContent.trim(),left+width/2+dx/2,cy,12,active?acid:'#deebee',
      'center',width-dx-8,14,4)
    p.c.restore()
    p.hit(button,left,top,width,37)
  })
}

function parts(p,content,east){
  const {x,y,w,h}=east
  const area=content.querySelector('.gear-list')
  const fit=p.short?38:47
  const cell=x+8,width=w-16,bottom=y+h-fit-12
  const top=p.cap&&p.cap.left<x+w?Math.max(y+49,p.cap.bottom+4):y+49
  const tabWidth=p.availableRight(x+w-2,y+1,39)-x-2
  p.segments(children(content,'.garage-tabs button'),x+2,y+1,tabWidth,39,0,!p.short&&tabWidth>=214)
  const items=Array.from(area.children,part=>{
    if(part.matches('.balance'))return {part,kind:'balance',height:25}
    if(part.matches('.shop-offer'))return {part,kind:'offer',height:72}
    const kind=part.classList.contains('outfits')?'rider':part.classList.contains('part-paint')?'paint':'part'
    const count=part.querySelectorAll('button').length
    const controls=kind==='rider'?count*61:kind==='paint'?Math.ceil(count/Math.floor(width/33))*33:Math.ceil(count/2)*43
    const note=part.querySelector('small')
    const notes=note?p.wrap(note.textContent,width,11):[]
    const height=controls+notes.length*17+48
    return {part,kind,controls,notes,height}
  })
  const total=items.reduce((sum,e)=>sum+e.height,0)
  p.scroll(area,x,top,w,bottom-top,total,at=>{
    for(const {part,kind,controls,notes,height} of items){
      if(kind==='balance'||kind==='offer'){
        p.pair('coin',kind==='balance'?part.textContent:part.querySelector('b').textContent,cell,at+12,12,acid,'left',width,15)
        if(kind==='offer')children(part,'button').forEach((b,i)=>p.flat(b,cell+i*width*.61,at+28,width*(i?.38:.59),36,12,white,true))
        at+=height
        continue
      }
      const title=part.querySelector('.part-heading')
      p.text(title.querySelector('b').textContent,cell,at+16,14,white)
      p.text(title.querySelector('span').textContent,cell+width,at+16,12,acid,'right',width*.58)
      const offset=at+36
      if(kind==='rider')outfits(p,part,cell,offset,width)
      else if(kind==='paint')paintChoices(p,part,cell,offset,width)
      else strip(p,part,cell,offset,width)
      p.paragraph(notes,cell,offset+controls+1,width,11,17)
      at+=height
      p.line(cell,at-1,width)
    }
  })
  p.primary(content.querySelector('[data-do=fitted]'),x+2,y+h-fit-7,w-4,fit,14)
}

export function garage(p,content,center,east){
  workshop(p,content,center)
  parts(p,content,east)
}
