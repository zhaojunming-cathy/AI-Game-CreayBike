import {$,children,label,symbol,textOnly,white,mist,edge,acid,ink} from './paint.js'

function choices(p,id,x,y,w){
  const select=$(id),block=select.closest('.choice-row')
  const width=w*(id==='quality'?.78:.55)
  p.text(block.querySelector('.choice-label').textContent,x,y+21,p.h>480?14:12,white,'left',w-width-8)
  p.segments(children(block,'.choices button'),x+w-width,y,width,42)
}

function toggle(p,id,x,y,w){
  const input=$(id)
  const text=input.parentElement.textContent.trim().replace(/C$/,'').trim()
  p.text(text,x,y+20,p.h>480?14:12,white,'left',w-52)
  p.box(x+w-42,y+8.5,42,24,input.checked?acid:'#2c454f',12,input.checked?acid:'#677b86')
  p.box(x+w-(input.checked?20:38),y+12.5,16,16,input.checked?ink:'#deedf1',8)
  p.hit(input,x,y,w,41)
  p.line(x,y+(p.h>480?44:40),w)
}

function section(p,node,x,y,w,controls){
  const title=node.querySelector('h2')
  p.pair(symbol(title),title.textContent,x,y+13,15,acid,'left',w,22,7)
  choices(p,controls?'assist':'viewMode',x,y+36,w)
  p.text(label(controls?'assistHint':'cameraHint'),x,y+94,12,mist,'left',w)
  p.line(x,y+113,w)
  const row=p.h>480?45:41
  y+=114
  if(controls){
    p.text($('sensitivity').parentElement.querySelector('span').textContent,x,y+20,12)
    p.range($('sensitivity'),x+86,y+20,w-141)
    p.text($('gain').value,x+w,y+20,12,acid,'right')
    p.line(x,y+(p.h>480?44:40),w)
    for(const id of ['autoPedal','showGuide','showGhost','rumble']){
      y+=row
      toggle(p,id,x,y,w)
    }
  }else{
    toggle(p,'steady',x,y,w)
    toggle(p,'square',x,y+row,w)
    if(!$('qualityLabel').hidden){
      choices(p,'quality',x,y+91,w)
      p.text($('qualityLabel').querySelector('small').textContent,x,y+151,12,mist,'left',w)
    }
  }
}

function handbook(p,root,w){
  const items=[]
  function row(h,paint){items.push({h,paint})}
  for(const details of children(root,'details')){
    const summary=details.querySelector('summary')
    row(48,(x,y)=>{
      p.line(x,y,w)
      p.pair(symbol(summary),summary.textContent,x+3,y+24,13,details.open?acid:mist,'left',w-54,19,10)
      p.c.save()
      p.c.translate(x+w-15,y+24)
      p.c.rotate(details.open?-Math.PI/2:Math.PI/2)
      p.icon('chevron',0,0,16,mist)
      p.c.restore()
      p.hit(summary,x,y,w,48)
    })
    if(!details.open)continue
    for(const term of children(details,'dt')){
      const lines=p.wrap(term.nextElementSibling.textContent,w-108)
      row(Math.max(33,lines.length*19+11),(x,y)=>{
        p.text(term.textContent,x+8,y+10,12,acid)
        p.paragraph(lines,x+99,y,w-107,12,19)
      })
    }
    const keys=children(details,'.key-table button')
    if(keys.length){
      const columns=w>520?3:2,step=w/columns
      row(Math.ceil(keys.length/columns)*43,(x,y)=>{
        keys.forEach((button,i)=>{
          const dx=x+i%columns*step,dy=y+Math.floor(i/columns)*43
          p.box(dx+2,dy,step-5,39,'#1c3741',4,edge)
          p.text(textOnly(button),dx+12,dy+19,12)
          p.text(button.querySelector('kbd').textContent,dx+step-14,dy+19,13,acid,'right')
          p.hit(button,dx+2,dy,step-5,39)
        })
      })
      row(49,(x,y)=>{
        p.flat(details.querySelector('.link'),x,y+3,115,37,12,mist,true)
        p.text(details.querySelector('small').textContent,x+126,y+21,12,acid,'left',w-129)
      })
      for(const el of children(details,'p')){
        const lines=p.wrap(el.textContent,w-20)
        row(lines.length*19+8,(x,y)=>p.paragraph(lines,x+9,y,w-20,12,19))
      }
    }
  }
  return items
}

export function settings(p){
  const root=$('helpPanel'),split=p.w>745
  const large=p.h>480,pad=large?Math.min(34,Math.max(16,p.w*.024)):13
  const w=Math.min(split?840:480,p.w*.96,p.span+24)
  const h=Math.min(p.h*.96,768),head=large?67:47
  const top=(p.h-h)/2,left=(p.w-w)/2,x=left+pad
  const start=top+head+2,right=left+w-pad
  // Controls can scroll underneath the capsule even if their initial
  // position is clear. Keep the same safe width through the entire drag.
  const inner=p.availableRight(right,start,h-head)-x
  const wide=split?(inner-26)/2:inner
  const close=p.availableRight(right,top,head)-37
  p.box(left,top,w,h,'rgba(10,31,41,.96)',14,edge)
  p.line(left,top+head,w)
  p.icon('tune',x+13,top+head/2,24,acid)
  p.text(root.querySelector('h1').textContent,x+38,top+head/2,large?24:19)
  p.round('closeHelp',close,top+(head-37)/2,37)
  const items=handbook(p,root,inner)
  const titleOffset=large?18:12
  const blockH=split?(large?362:342):338+($('qualityLabel').hidden?218:294)
  const total=titleOffset+blockH+items.reduce((n,item)=>n+item.h,0)+79
  p.scroll(root,left+1,start,w-2,h-head-4,total,at=>{
    const [drive,visual]=children(root,'.options')
    section(p,drive,x,at+titleOffset,wide,true)
    section(p,visual,x+(split?wide+26:0),at+titleOffset+(split?0:338),wide,false)
    at+=titleOffset+blockH
    for(const item of items){
      item.paint(x,at)
      at+=item.h
    }
    p.line(x,at,inner)
    p.primary('ok',split?x+inner-165:x,at+16,split?165:inner,44)
  })
}
