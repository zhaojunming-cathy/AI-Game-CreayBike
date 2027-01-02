import {$,children,pressed,symbol,acid,white,edge,mist,gold,ink,deep} from './paint.js'
import {garage} from './garage.js'
import {profileView,expedition} from './records.js'
import {clamp} from '../math.js'

function header(p){
  const {short,narrow,w,l,r,cap}=p
  const top=p.screen.layout.top
  const h=short?45:62,size=short?31:44
  const margin=narrow?Math.max(11,p.left):l
  const right=cap&&cap.top<h+top?Math.min(r,cap.left-10):r
  p.box(0,0,w,h+top,p.grad(0,0,w,h,'#0b202b',[.76,'#091c27'],'#1a3442'))
  p.line(0,h+top-1,w)
  p.round('leaveHub',margin,top+(h-size)/2,size)
  let x=margin+size+(short?10:18)
  const font=narrow?12:short?13:14,cy=top+h/2
  const buttons=Array.from($('hubNav').children)
  const withIcon=!short&&right-x>775
  const space=narrow?7:short?10:14
  const widths=buttons.map(node=>p.measure(node.textContent,font)+(withIcon?28:0)+10)
  const factor=Math.min(1,(right-x-86)/(widths.reduce((n,z)=>n+z,0)+space*5))
  buttons.forEach((node,i)=>{
    const selected=pressed(node),width=widths[i]*factor
    if(selected){
      p.box(x,top,width,h,p.grad(x,top,x,top+h,'rgba(219,250,118,0)','rgba(219,250,118,.07)'))
      p.band(x+4,top+h-5,width-6,4,acid,2)
    }
    p.pair(withIcon?symbol(node):null,node.textContent,x+width/2,cy,font,selected?acid:'#acbec7','center',width-6,22)
    p.hit(node,x,top,width,h)
    x+=width+space*factor
  })
  const score=$('totalStars').textContent
  const tw=p.measure(score,16)
  p.icon('star',right-tw-15,cy,16,gold)
  p.text(score,right,cy,16,white,'right')
  return top+h
}

function regions(p,content,top,accent){
  const nodes=children(content,'.regions button')
  const h=p.short?33:48,y=top+(p.short?12:19),gap=p.short?10:13
  const end=p.availableRight(p.r,y,h)
  const width=(end-p.l-3*gap)/4
  nodes.forEach((node,i)=>{
    const x=p.l+i*(width+gap),active=pressed(node)
    const c=p.c
    c.save()
    c.beginPath()
    c.moveTo(x+7,y);c.lineTo(x+width,y);c.lineTo(x+width,y+h-7)
    c.lineTo(x+width-7,y+h);c.lineTo(x,y+h);c.lineTo(x,y+7);c.closePath()
    c.clip()
    p.region(i,x,y,width,h)
    p.box(x,y,width,h,p.grad(x,y,x+width,y,'rgba(4,23,32,.94)',active?'rgba(6,25,31,.25)':'rgba(6,25,31,.56)'))
    p.box(x+.5,y+.5,width-1,h-1,null,0,active?accent:edge)
    if(active)p.box(x,y+h-4,width,4,accent)
    c.restore()
    const name=node.textContent.trim().split('').join(' ')
    p.text(name,x+(p.narrow?10:19),y+h/2,p.short?12:14,active?accent:white,'left',width-16)
    p.hit(node,x,y,width,h)
  })
  return y+h+(p.short?7:12)
}

export function selectedRow(p,x,y,w,h,accent){
  p.box(x,y,w,h,p.grad(x,y,x+w,y,'rgba(210,247,108,.12)','rgba(189,220,83,.025)'))
  p.box(x,y,4,h,accent)
}

function stars(p,node,x,y){
  children(node,'.stars i').reverse().forEach((star,i)=>{
    p.c.save()
    const lit=star.classList.contains('lit')
    if(!lit)p.c.globalAlpha=.28
    p.icon('star',x-7-17*i,y,p.narrow?11:13,lit?gold:mist)
    p.c.restore()
  })
}

function lines(p,content,rect,accent,garage){
  const {x,y,w,h}=rect
  const col=content.querySelector('.lines'),rows=children(col,'.select-list button')
  const extra=children(col,'.more-modes button')
  const notes=p.narrow?[]:p.wrap(col.querySelector('p').textContent,w,12)
  const head=(p.short?26:56)+notes.length*18+(notes.length?9:0)
  const spacing=p.short?38:44
  const height=head+rows.length*spacing+extra.length*40
  const start=y+Math.max(0,(h-height)/2)
  p.scroll(col,x,start,w,Math.min(h,height),height,at=>{
    if(!p.short)p.text(col.querySelector('.chapter-code').textContent.toUpperCase(),x,at+8,14,accent,'left',w,true,.12)
    p.text(col.querySelector('h2').textContent,x,at+(p.short?10:34),p.short?16:22,white,'left',w,true,.1)
    p.paragraph(notes,x,at+(p.short?26:56),w)
    at+=head
    for(const node of rows){
      const selected=pressed(node)
      const b=node.querySelector('b'),progress=node.querySelector('span')
      const mid=at+spacing/2-2,color=selected?accent:'#d6e6eb'
      if(selected)selectedRow(p,x,at,w,spacing-5,accent)
      else p.line(x,at+spacing-5,w)
      let dx=selected?14:5
      if(garage&&!p.short){
        p.band(x+dx,mid-7,11,14,b.style.getPropertyValue('--frame'),4)
        dx+=20
      }
      const showProgress=!(p.narrow&&garage)
      p.text(b.textContent,x+dx,mid,p.narrow?12:14,color,'left',w-dx-(showProgress?60:4))
      if(showProgress){
        const name=symbol(progress)
        if(progress.querySelector('.stars'))stars(p,progress,x+w-7,mid)
        else{
          if(name)p.icon(name,x+w-17,mid,15,name==='lock'?mist:acid)
          p.text(progress.textContent,x+w-(name?30:8),mid,12,color,'right',w*.45)
        }
      }
      p.hit(node,x,at,w,spacing-3)
      at+=spacing
    }
    extra.forEach((b,i)=>p.flat(b,x,at+2+i*40,w-2,35,12,pressed(b)?accent:mist,true))
  })
}

export function viewer(p,content,x,y,w,h,garage=false){
  const model=content.querySelector('.model-zone')
  if(!p.short){
    const note=content.querySelector('.drag-hint')
    p.pair('rotate',note.textContent,x+w/2,y+h-12,12,mist)
    h-=25
  }
  p.hit(model,x,y,w,h,'model')
  if(garage)p.round(content.querySelector('.inspect-bike'),x+w-35,y+4,32)
}

function map(p,content,{x,y,w,h}){
  const legend=children(content,'.keymarks span')
  const names=legend.map(node=>node.textContent)
  const textW=names.map(value=>p.measure(value,10)+15)
  const mid=x+w/2
  let left=mid-(textW.reduce((a,b)=>a+b,0)+(names.length-1)*12)/2
  if(!p.narrow){
    legend.forEach((node,i)=>{
      if(node.className==='lips')p.poly(gold,left,y+8,left+4,y-1,left+8,y+8)
      else p.box(left,y+2,10,2,node.className==='fast'?'#ff9b4c':ice)
      p.text(names[i],left+15,y+4,10,mist)
      left+=textW[i]+12
    })
  }
  const top=y+(p.narrow?1:15),lower=p.short?48:70
  viewer(p,content,x,top,w,h-lower-(top-y))
  const stats=children(content,'.map-stats div')
  stats.forEach((node,i)=>{
    const val=node.querySelector('b').textContent,title=node.querySelector('span').textContent
    if(p.narrow){
      const row=y+h-35+Math.floor(i/2)*18
      const cx=mid+(i%2?40:-40)
      p.text(title,cx-6,row,10,mist,'right')
      p.text(val,cx-2,row,11,white,'left',48)
    }else{
      const dx=mid+(i-1.5)*Math.min(w/4,80*p.w/852)
      p.text(val,dx,y+h-(p.short?31:48),p.short?13:16,white,'center',w/4-2)
      p.text(title,dx,y+h-(p.short?14:27),11,mist,'center')
    }
  })
}
const ice='#59d9ed'

function details(p,node,rect,accent){
  const {x,y,w,h}=rect
  const modes=children(node,'.race-modes button')
  if(modes.length){
    const tactics=children(node,'.tactics button')
    const resume=node.querySelector('[data-do=resumeCup]')
    const lines=children(node,'p,.route-badges,.tactics small,.series-table>b,.series-table>div,.mission strong,.mission small')
      .flatMap(el=>p.wrap(el.textContent,w-12,12))
    const height=159+lines.length*19+(resume?42:0)
    p.scroll(node,x,y,w,h,height,at=>{
      const half=(w-6)/2
      modes.forEach((button,i)=>{
        const selected=pressed(button)
        p.flat(button,x+i%2*(half+4),at+Math.floor(i/2)*38,half,34,13,selected?acid:white,true)
        if(selected)p.box(x+i%2*(half+4)+6,at+Math.floor(i/2)*38+31,half-12,2,acid)
      })
      p.text('竞赛骑法',x+3,at+87,12,mist)
      p.segments(tactics,x,at+101,w-2,36,0,false,accent)
      at+=145
      if(resume){p.flat(resume,x,at,w-3,38,13,acid,true);at+=42}
      p.paragraph(lines,x+4,at,w-12,12,19)
    })
    return height
  }
  const events=children(node,'.event-list button')
  const segmented=children(node,'.segmented button')
  const weather=children(node,'.condition .choices button')
  const title=node.querySelector('h2')
  const notes=children(node,'p').flatMap(el=>p.wrap(el.textContent,w-3,12))
  const mission=node.querySelector('.mission')
  const goals=children(mission,'small').flatMap(el=>el.innerHTML.split(/<br\s*\/?>/i).flatMap(t=>p.wrap(t,w-17,11)))
  const tasks=p.wrap(mission.querySelector('strong').textContent,w-16,16)
  const heading=title&&(!p.short||!segmented.length)?30:0
  const intro=(segmented.length?45:0)+(weather.length?72:0)+heading+notes.length*18
  const missionH=intro+18+goals.length*17+tasks.length*23+(goals.length?6:0)
  // Fit the objective above the fixed camera and launch controls. The
  // remaining objectives still scroll independently on very short screens.
  const row=p.short?clamp(Math.floor((h-missionH)/Math.max(1,events.length)),33,38):44
  const height=events.length*row+missionH
  const windowH=Math.min(height,h)
  p.scroll(node,x,y,w,windowH,height,at=>{
    if(heading){
      p.text(title.textContent,x+4,at+11,17)
      at+=heading
    }
    for(const button of events){
      const active=pressed(button)
      if(active)selectedRow(p,x,at,w,row-4,accent)
      else p.line(x,at+row-4,w)
      p.text(button.querySelector('span').textContent,x+(active?14:5),at+row/2-2,p.narrow?12:13,active?accent:'#d6e6eb','left',w-66)
      if(symbol(button)==='lock')p.icon('lock',x+w-15,at+row/2-2,15,mist)
      else stars(p,button,x+w-9,at+row/2-2)
      p.hit(button,x,at,w,row-2)
      at+=row
    }
    if(segmented.length){
      p.segments(segmented,x+.5,at+1,w-2,38,0,false,accent)
      at+=45
    }
    const tile=(w-8)/3
    weather.forEach((button,i)=>{
      const dx=x+(i%3)*(tile+4),dy=at+Math.floor(i/3)*35,active=pressed(button)
      p.box(dx+1,dy+1,tile-2,30,'rgba(113,153,175,.12)',4,active?accent:null,1.5)
      p.pair(symbol(button),button.textContent,dx+tile/2,dy+16,12,active?accent:mist,'center',tile-4,14,3)
      p.hit(button,dx,dy,tile,32)
    })
    if(weather.length)at+=72
    at=p.paragraph(notes,x,at,w-3)+8
    p.box(x,at,2,tasks.length*23+goals.length*17+9,'rgba(210,235,241,.25)')
    at=p.paragraph(tasks,x+11,at+4,w-15,16,23,white)
    p.paragraph(goals,x+11,at+5,w-16,11,17)
  })
  return height
}

function raceCard(p,content,rect,accent){
  const {x,y,w,h}=rect
  const card=content.querySelector('.race-card')
  const detail=card.querySelector('.race-details')
  const footHeight=p.short?81:156
  const offset=p.short?0:Math.max(0,(h-425)/2)
  details(p,detail,{x,y:y+offset,w,h:h-2*offset-footHeight-5},accent)
  const top=y+h-offset-footHeight
  p.segments(children(card,'.camera-choice button'),x+.5,top,w-2,39,33,false,accent)
  const garage=card.querySelector('.to-garage')
  const start=card.querySelector('.primary,.locked')
  const width=p.short?Math.min(95,w*.435):w
  const fh=p.short?35:46
  const sy=y+h-offset-fh
  p.pair('bike',garage.textContent,x+1,top+63,11,white,'left',p.short?w-width-6:w-20,16,5)
  p.hit(garage,x,top+43,p.short?w-width-5:w,39)
  if(!p.short){p.icon('chevron',x+w-14,top+63,15,mist);p.line(x,top+89,w)}
  p.primary(start,x+w-width,sy,width,fh,start.classList.contains('locked')?11:13)
}

export function hubView(p,page){
  const content=$('hubContent')
  const mapPage=['career','trial','challenge'].includes(page)
  const accent=mapPage?content.style.getPropertyValue('--region')||acid:acid
  if(page==='profile')p.box(0,0,p.w,p.h,'rgba(7,26,31,.91)')
  if(page==='expedition'){
    p.box(0,0,p.w,p.h,p.grad(0,0,p.w,p.h,'rgba(7,26,31,.98)','rgba(7,26,31,.45)'))
  }
  const head=header(p)
  if(page==='profile')return profileView(p,content,head)
  if(page==='expedition')return expedition(p,content,head)
  const y=mapPage?regions(p,content,head,accent):head+5
  const end=p.h-Math.max(mapPage?18:5,p.screen.layout.bottom)
  const h=end-y
  const left=p.l+4,right=p.r-4
  const lw=clamp(p.w*.20,122,p.span*.23),rw=clamp(p.w*.26,p.narrow?192:212,p.span*.34)
  const gap=p.narrow?6:12
  const center={x:left+lw+gap,y,w:right-left-lw-rw-2*gap,h}
  const east={x:right-rw,y,w:rw,h}
  if(mapPage&&p.cap&&p.cap.bottom>y-4&&p.cap.left<right+4){
    const dy=Math.min(28,p.cap.bottom+5-y)
    east.y+=dy
    east.h-=dy
  }
  lines(p,content,{x:left,y,w:lw,h},accent,!mapPage)
  if(mapPage){
    map(p,content,center)
    raceCard(p,content,east,accent)
  }else garage(p,content,center,east)
}
