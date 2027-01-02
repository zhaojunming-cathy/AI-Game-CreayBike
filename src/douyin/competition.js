import {$,label,children,acid,white,gold,ink,mist,deep} from './paint.js'

export function pelotonHud(p,race,left,right,top,bottom,courseX,courseWidth){
  const b=race.pack
  const at=top+11+(p.narrow?19:22)
  for(const dot of $('raceDots').children){
    if(dot.hidden)continue
    const player=dot===$('raceDots').lastElementChild
    const x=courseX+courseWidth*(parseFloat(dot.style.left)/100-.5)
    p.box(x-3,at-2,player?9:6,8,player?acid:dot.style.background,3,ink)
  }
  const x=left+(p.narrow?83:99)
  const space=courseX-courseWidth/2-x-6
  p.box(x,top,Math.min(66,space),36,deep,5)
  p.text(label('currentRank')+label('totalRiders'),x+Math.min(66,space)/2,top+18,18,b.place<=3?gold:white,'center',space-5)
  const gap=['frontGap','backGap','clockPenalty'].filter(k=>!$(k).hidden).map(label).filter(Boolean).join('   ')
  p.text(gap,courseX,at+18,11,white,'center',courseWidth+18)
  p.pair('coin',label('coinCount')+' '+label('pickup'),left,top+98,12,gold,'left',140,16)
  for(const [i,id] of ['stamina','energy'].entries()){
    const value=Math.floor(b[id]),color=i?gold:value<20?'#ff9169':acid
    const y=bottom-173+i*20
    p.box(left,y,128,19,deep,4)
    p.icon(i?'bolt':'pulse',left+11,y+10,14,color)
    p.box(left+23,y+7,69,5,'#45606a',2)
    p.box(left+23,y+7,.69*value,5,color,2)
    p.text(value,left+121,y+10,11,white,'right')
  }
  const size=p.short?1:1.12,cx=right-101*size,cy=bottom-25*size,d=50*size
  const button=$('sprint'),available=button.classList.contains('available'),running=button.classList.contains('running')
  const color=available?ink:white,r=d/2*(button.classList.contains('down')?.93:1)
  p.box(cx-r,cy-r,r*2,r*2,running?white:available?gold:deep,r,available?'#fff5be':mist)
  if(running||!available){
    const progress=parseFloat(button.style.getPropertyValue('--ring'))/100
    if(progress>0){
      const c=p.c
      c.save()
      c.beginPath()
      c.arc(cx,cy,r-2,-Math.PI/2,Math.PI*(2*progress-.5))
      c.strokeStyle=gold
      c.lineWidth=3
      c.stroke()
      c.restore()
    }
  }
  p.icon('bolt',cx,cy-7*size,21*size,color)
  p.text(label('sprintText'),cx,cy+11*size,10*size,color,'center',r*2-14)
  p.hit(button,cx-d/2,cy-d/2,d,d,'pointer')
  p.text(label('slipstream'),p.mid,bottom-96,13,acid,'center',p.span-300)
  const grid=$('gridStart')
  if(!grid.hidden){
    const y=p.h*.44
    p.box(p.mid-109,y-55,218,25,deep,4)
    p.text(grid.querySelector('small').textContent,p.mid,y-42,13,white,'center',208)
    p.text(grid.querySelector('b').textContent,p.mid,y+6,48,grid.dataset.step==='0'?acid:white,'center')
    for(let i=0;i<3;i++)p.band(p.mid-44+i*31,y+38,28,6,grid.dataset.step==='0'?acid:i<=3-Number(grid.dataset.step)?'#ff6653':mist,3)
  }
}

export function report(p,x,y,w){
  const rows=children($('classRows'),'li')
  const image=$('podiumArt')
  const lines=$('achievementLine').innerHTML.split(/<br\s*\/?>/i)
  if(p){
    p.line(x,y,w)
    p.text(label('boardTitle'),x,y+22,15,acid)
    const half=w*.48
    let offset=y+45
    if(image.photo&&!image.hidden){
      const h=half*3/7
      p.c.drawImage(image.photo,x,offset,half,h)
      offset+=h
    }
    if(!image.hidden)p.text(children($('podiumNames'),'span').map(el=>el.textContent).join('   '),x+half/2,offset+9,12,gold,'center',half)
    lines.forEach((s,i)=>p.text(s,x,offset+35+i*18,11,mist,'left',half))
    rows.forEach((row,i)=>{
      const cy=y+52+i*25,active=row.classList.contains('player')
      const color=active?acid:white
      p.text(row.firstElementChild.textContent+'   '+row.querySelector('strong').textContent,x+w*.52,cy,13,color,'left',w*.26)
      p.text(row.lastElementChild.textContent,x+w,cy,13,color,'right',w*.21)
    })
  }
  return Math.max(58+rows.length*25,105+w*.48*3/7+lines.length*18)
}
