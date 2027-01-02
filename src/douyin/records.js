import {$,children,symbol,edge,mist,white,acid,gold,ink,deep} from './paint.js'

function stats(p,root,left,top,width,profile=false){
  const items=children(root,'.stats>div')
  const step=width/items.length
  items.forEach((item,i)=>{
    const at=left+step*(i+(profile?0:.5)),align=profile?'left':'center'
    p.text(item.querySelector('b').textContent,at,top+11,profile?(p.short?18:23):22,profile?acid:white,align,step-4)
    p.text(item.querySelector('span').textContent,at,top+32,12,mist,align,step-4)
  })
}

export function expedition(p,content,head){
  const section=content.querySelector('.camp-view section')
  const x=p.l,w=Math.min(p.span,470),pad=p.short?30:38
  const inner=w-pad*2
  const notes=p.wrap(section.querySelector('p').textContent,inner,p.short?12:14)
  const choices=children(section,'.paths button')
  const start=section.querySelector('[data-do=embark]')
  const next=section.querySelector('.link')
  const height=(p.short?221:275)+notes.length*(p.short?18:25)+(choices.length===2?84:choices.length?125:0)
  const available=p.h-head-Math.max(12,p.screen.layout.bottom)-8
  const top=head+4+Math.max(0,(available-height)/2),h=Math.min(available,height)
  p.box(x,top,w,h,'rgba(11,29,32,.96)',2)
  p.scroll(content,x,top,w,h,height,at=>{
    const left=x+pad
    p.text(section.querySelector('h1').textContent,left,at+48,27,white,'left',inner,true,.1)
    let y=p.paragraph(notes,left,at+(p.short?74:91),inner,p.short?12:14,p.short?18:25)
    stats(p,section,left,y+18,inner)
    y+=p.short?79:97
    if(start)return p.primary(start,left,y,inner,p.short?38:47)
    const half=(inner-8)/2,cellH=choices.length===2?78:56
    choices.forEach((button,i)=>{
      const dx=left+(i%2)*(half+8),dy=y+Math.floor(i/2)*(cellH+8)
      p.c.save()
      if(button.disabled)p.c.globalAlpha=.45
      p.box(dx,dy,half,cellH,'#1b343c',5,edge)
      p.text(button.querySelector('strong').textContent,dx+11,dy+16,13,acid,'left',half-19)
      children(button,'span').forEach((span,j)=>p.text(span.textContent,dx+11,dy+37+j*19,11,white,'left',half-19))
      p.c.restore()
      p.hit(button,dx,dy,half,cellH)
    })
    p.flat(next,left,y+Math.ceil(choices.length/2)*(cellH+8)+4,inner,40,13,mist)
  })
}

function medals(p,section,x,y,w,columns){
  p.text(section.querySelector('h2').textContent,x,y+14,17,white,'left',w,true,.09)
  const items=children(section,'li'),cell=w/columns
  items.forEach((item,i)=>{
    const dx=x+(i%columns)*cell,cy=y+70+Math.floor(i/columns)*55
    const active=item.classList.contains('earned')
    const color=active?acid:'#9cb0bc'
    p.box(dx+.5,cy-18,35,35,'rgba(35,64,78,.32)',4,edge)
    p.icon(symbol(item),dx+18,cy,21,color)
    p.text(item.querySelector('b').textContent,dx+48,cy-8,14,color,'left',cell-60)
    p.text(item.querySelector('small').textContent,dx+48,cy+11,11,mist,'left',cell-60)
  })
}

function boardView(p,section,x,y,w,buttons,rows,notes){
  p.text(section.querySelector('h2').textContent,x,y+14,17,white,'left',w,true,.09)
  y+=44
  const toggle=section.querySelector('.choices-open')
  if(toggle){
    p.text(section.querySelector('.choice-label').textContent,x,y+19,13)
    p.box(x+75,y,w-77,38,deep,5,edge)
    p.text(toggle.textContent,x+86,y+19,13,white,'left',w-120)
    p.icon('chevron',x+w-22,y+19,16,mist)
    p.hit(toggle,x+75,y,w-77,38)
    y+=48
    if(!$('recordList').hidden){
      buttons.forEach(node=>{
        const selected=node.getAttribute('aria-checked')==='true'
        p.box(x,y,w-2,34,selected?acid:'#1e3640',4)
        p.text(node.textContent,x+13,y+17,13,selected?ink:white,'left',w-28)
        p.hit(node,x,y,w-2,34)
        y+=37
      })
    }
    for(const row of rows){
      const cols=Array.from(row.children)
      const widths=[0,.09,.39,.99]
      cols.forEach((col,i)=>p.text(col.textContent,x+widths[i]*w,y+18,i===1?16:12,i===1?white:mist,
        i===3?'right':'left',w*[.08,.29,.4,.19][i]))
      p.line(x,y+35,w)
      y+=36
    }
    const actions=children(section,'.archive-buttons button').filter(b=>!b.hidden)
    const width=Math.min(180,w/Math.max(actions.length,1)-8)
    actions.forEach((button,i)=>p.flat(button,x+i*(width+8),y+10,width,38,13,i?white:acid,true))
    y+=63
  }
  for(const lines of notes)y=p.paragraph(lines,x,y,w-8)+9
}

export function profileView(p,content,head){
  const page=content.querySelector('.profile-page'),[medal,board]=children(page,'.trophy-layout section')
  const {l,r,span,short}=p
  const cols=short?1:2,gap=p.w*.07
  const cell=short?span:(span-gap)/2.3,medalW=short?span:cell*1.3
  const counts=children(medal,'li').length,medalH=67+Math.ceil(counts/2)*55
  const buttons=children(board,'.choices button'),rows=children(board,'#ranking li')
  const notes=children(board,'p').map(el=>p.wrap(el.textContent,cell-8,12))
  const boardH=54+notes.reduce((n,lines)=>n+lines.length*18+9,0)+(buttons.length?
    111+rows.length*36+($('recordList').hidden?0:buttons.length*37):0)
  const season=children(page,'.season-strip h2,.season-strip p,.season-strip section>div').map(el=>
    el.localName==='div'?Array.from(el.children,n=>n.textContent).join('　'):el.textContent)
  const headerH=(short?218:310)+season.length*22
  const total=headerH+(cols>1?Math.max(medalH,boardH):medalH+boardH)+Math.max(p.bottom,22)
  p.scroll(content,l,head,span,p.h-head,total,y=>{
    if(!short)y+=18
    const right=p.availableRight(r,y+20,38)
    p.text(page.querySelector('h1').textContent,l,y+39,short?26:34,white,'left',span*.48,true,.08)
    children(page,'header button').forEach((button,i)=>{
      const x=right-170+90*i
      p.box(x,y+20,79,38,'rgba(10,30,40,.28)',7,edge)
      p.flat(button,x,y+20,79,38,13)
    })
    stats(p,page,l,y+(short?79:107),span,true)
    const step=span/4
    children(page,'.badge-slot').forEach((node,i)=>{
      const x=l+step*i,cy=y+(short?167:216),size=54
      const badge=node.querySelector('svg')
      const active=badge.classList.contains('claimed')
      p.icon('badge'+i+'-'+(active?'lit':'off'),x+size/2,cy,size)
      p.text(node.querySelector('strong').textContent,x+size+14,cy-12,14,white,'left',step-size-17)
      p.text(node.querySelector('span').textContent,x+size+14,cy+12,13,active?gold:mist,'left',step-size-17)
    })
    season.forEach((line,i)=>p.text(line,l,y+(short?218:286)+i*22,13,i===0?acid:white,'left',span))
    y+=headerH-(short?0:18)
    p.line(l,y-(short?6:22),span)
    medals(p,medal,l,y+3,medalW,2)
    boardView(p,board,cols>1?l+medalW+gap:l,y+3+(cols>1?0:medalH),cell,buttons,rows,notes)
  })
}
