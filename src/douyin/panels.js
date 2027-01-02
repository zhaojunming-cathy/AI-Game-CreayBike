import {report} from './competition.js'
import {$,children,label,symbol,textOnly,white,mist,edge,acid,ink,gold,deep} from './paint.js'
import {settings} from './settings.js'

function sheet(p,w,h,photo=true,tint=acid){
  const x=(p.w-w)/2,y=(p.h-h)/2
  const c=p.c
  c.save()
  c.beginPath()
  c.moveTo(x,y);c.lineTo(x+w,y);c.lineTo(x+w,y+h-16)
  c.lineTo(x+w-16,y+h);c.lineTo(x,y+h);c.closePath();c.clip()
  p.box(x,y,w,h,p.grad(x,y,x+w,y+h,'#132e3a','#081a26'),3,edge)
  if(photo){
    const index=Math.round(parseFloat($('panelWrap').style.getPropertyValue('--frame'))*.03)||0
    const band=Math.min(210,h*.43)
    p.c.save()
    p.c.globalAlpha=.5
    p.region(index,x,y,w,band)
    p.c.restore()
    p.box(x,y,w,band+1,p.grad(0,y,0,y+band,'rgba(7,23,32,.13)','rgba(12,32,43,.97)'))
  }
  p.box(x+1,y,w-2,3,tint,1)
  c.restore()
  return {x,y}
}

function stats(p,node,x,y,w,h){
  p.line(x,y,w)
  p.line(x,y+h,w)
  const items=children(node,'.stats>div,.stats>button').filter(item=>item.querySelector('#average')?node.classList.contains('ranked'):true)
  const step=w/items.length
  items.forEach((item,i)=>{
    const left=x+step*i,cx=left+step/2
    const action=item.id==='openSplits'
    if(i)p.box(left,y+6,1,h-12,edge)
    if(action){
      p.box(left,y+5,step-3,h-10,'rgba(58,95,112,.23)',4)
      p.hit(item,left,y,step,h)
    }
    const text=item.querySelector('span').textContent.trim()
    p.display(item.querySelector('b').textContent,cx,y+h/2-8,h>70?27:20,'center',step-6)
    const dx=action?7:0
    p.text(text,cx-dx,y+h/2+13,12,action?acid:mist,'center',step-2*dx-3)
    if(action)p.icon('chevron',cx+p.measure(text,12)/2+3,y+h/2+13,11,acid)
  })
}

function extras(p,panel,x,y,w){
  const buttons=children(panel,'.extras button').filter(node=>!node.hidden)
  const cell=w/buttons.length
  buttons.forEach((node,i)=>p.flat(node,x+cell*i,y,cell,36,12,'#dae5e3'))
}

function pause(p){
  const large=p.h>540
  const panel=$('pausePanel'),w=Math.min(p.span,435),h=large?342:229
  const {x,y}=sheet(p,w,h),margin=large?30:16,inner=w-margin*2
  p.text(label('pauseTitle'),p.w/2,y+(large?44:24),14,white,'center',w-40)
  p.text(panel.querySelector('h1').textContent,p.w/2,y+(large?84:52),large?34:24,white,'center',w-40,true,.12)
  stats(p,panel,x+margin,y+(large?121:74),inner,large?72:50)
  p.primary('continue',x+margin,y+(large?213:132),inner,48,large?17:15)
  extras(p,panel,x+margin,y+(large?278:184),inner)
}

function podium(p,ceremony,mid,at,inner,height){
  const badges=children(ceremony,'svg'),compact=p.h<=410,stack=p.h>590
  const size=stack?66:compact?24:32,cell=size+(compact?0:6)
  const title=ceremony.querySelector('strong').textContent
  const note=compact?'':ceremony.querySelector('span').textContent
  const start=mid-(cell*badges.length+(stack?0:p.measure(title,15)+16+p.measure(note,12)))/2
  const cy=at+(stack?69:height/2+1)
  badges.forEach((badge,i)=>{
    const idx=badges.length>1?i:Math.round(parseFloat($('panelWrap').style.getPropertyValue('--frame'))*.03)
    p.icon('badge'+idx+'-lit',start+cell*(i+.5),cy,size)
  })
  const x=start+cell*badges.length+8
  p.text(title,stack?mid:x,stack?at+126:cy,stack?23:15,'#fcf9d3',stack?'center':'left')
  p.text(note,stack?mid:x+p.measure(title,15)+8,stack?at+155:cy,stack?13:12,mist,stack?'center':'left')
  p.line(mid-inner/2,at+height-(stack?15:0),inner)
}

function finish(p,game){
  const panel=$('finishPanel'),medal=$('medal')
  const large=p.h>540
  const w=Math.min(large?492:554,p.span),inner=w-(large?60:32)
  const ceremony=$('ceremony').querySelector('.podium')
  const award=ceremony?(p.h>590?164:p.h<=410?35:50):0
  const stars=children(medal,'.stars i')
  const starSpace=large&&stars.length?39:0
  const coach=Array.from($('lesson').children)
  const width=coach.reduce((n,item)=>n+p.measure(item.textContent.trim(),12)+(symbol(item)?23:0)+14,0)
  const multi=large||width>inner,lineHeight=large?26:19
  const lines=coach.map(node=>p.wrap(node.textContent.trim(),inner-28,12))
  const extra=multi?Math.max(0,lines.flat().length-1)*lineHeight:0
  const available=p.h-Math.max(16,p.screen.layout.bottom*2)
  const small=available<317+award+extra
  const size=(large?477:small?293:317)+starSpace+extra+award
  const ranked=!$('placement').hidden
  const prize=game.collection.last
  const pageSize=size+(!ranked&&prize?45:0)+(ranked?76+report(null,0,0,inner):0)
  const h=Math.min(available,pageSize)
  const tint=panel.classList.contains('unplaced')?'#ffb58a':acid
  const {x,y}=sheet(p,w,h,true,tint)
  const mid=p.w/2,left=mid-inner/2
  p.scroll(panel,x+1,y+3,w-2,h-4,pageSize-4,at=>{
    at-=3
    if(prize){
      const text=prize.item.name+(prize.unlocked?' · 已解锁':' +1  ›')
      const width=inner*.295,ox=mid-width/2-15,oy=at+(ranked?5:size)
      p.box(ox,oy,width,26,'#153841',5,prize.item.accent)
      p.text(text,ox+width/2,oy+13,12,prize.item.accent,'center',width-8)
      p.hit(game.deck.entry,ox,oy,width,26)
    }
    if(ranked){
      p.text($('placement').querySelector('b').textContent,left,at+19,16,gold,'left',inner*(prize?.31:.45))
      p.text($('placement').querySelector('span').textContent,left+inner,at+19,13,white,'right',inner*(prize?.37:.53))
      at+=29
    }
    if(ceremony){
      podium(p,ceremony,mid,at,inner,award)
      at+=award
    }
    const title=ceremony&&p.h<=410?'':textOnly(medal)
    const tw=p.measure(title,14),sw=stars.length&&!large?73:0
    p.text(title,mid-sw/2,at+(large?46:24),14,white,'center',inner-sw)
    stars.forEach((node,i)=>{
      p.c.save()
      const lit=node.classList.contains('lit')
      if(!lit)p.c.globalAlpha=.25
      const sx=mid+(large?0:tw/2+(tw?6:0))+(i-1)*(large?36:21)
      p.icon('star',sx,at+(large?81:24),large?28:19,lit?gold:mist)
      p.c.restore()
    })
    at+=starSpace
    const result=label('result'),cy=at+(large?99:small?51:57)
    if(result.includes('分'))p.text(result,mid,cy,large?46:32,white,'center',inner,true,.1)
    else p.display(result,mid,cy,large?67:small?32:40,'center')
    p.text(label('record'),mid,at+(large?146:small?77:87),large?13:12,tint,'center',inner)
    const statsTop=at+(large?173:small?93:104),statsHeight=large?82:small?51:60
    stats(p,panel,left,statsTop,inner,statsHeight)
    const foot=statsTop+statsHeight
    p.text(label('penalties'),mid,foot+(large?30:19),large?13:12,'#d9e4e6','center',inner)
    let cx=mid-width/2+7,baseline=foot+(large?66:48)
    coach.forEach((item,i)=>{
      const color=item.localName==='b'?acid:item.classList.contains('improve')?'#ffdfaa':white
      if(multi){
        for(const line of lines[i]){
          p.pair(symbol(item),line,mid,baseline,large?13:12,color,'center',inner-2,15)
          baseline+=lineHeight
        }
      }else cx+=p.pair(symbol(item),item.textContent,cx,baseline,12,color,'left',0,15)+14
    })
    const half=$('restart').hidden?inner:(inner-10)/2
    const buttonY=foot+(large?94:65)+extra,height=large?48:small?36:39
    p.primary('restart',left,buttonY,half,height,15)
    p.primary('advance',left+inner-half,buttonY,half,height,15)
    extras(p,panel,left,buttonY+height+(large?15:5),inner)
    if(ranked){
      const y=buttonY+height+(large?65:52)
      p.text(Array.from($('purse').firstElementChild?.children||[],n=>n.textContent).join('　'),mid,y,13,gold,'center',inner)
      p.text($('purse').querySelector('small')?.textContent||'',mid,y+19,11,mist,'center',inner)
      report(p,left,y+37,inner)
    }
  })
}

function splits(p){
  const rows=Array.from($('splitRows').children)
  const w=Math.min(508,p.span),h=Math.min(p.h-Math.max(20,p.screen.layout.bottom*2),146+rows.length*37)
  const {x,y}=sheet(p,w,h,false)
  const left=x+18,width=w-36
  p.round('closeSplits',left,y+14,39)
  p.text($('splitPanel').querySelector('h1').textContent,left+53,y+34,19)
  p.text(label('splitTotal'),left+width,y+34,24,acid,'right',w*.38,true,.1)
  p.text(label('splitHint'),left,y+71,12,mist,'left',width)
  const offsets=[.09,.29,.51,.77,.96]
  children($('splitPanel'),'.split-heading span').forEach((node,i)=>{
    p.text(node.textContent,left+offsets[i]*width,y+95,12,mist,'center')
  })
  p.line(left,y+109,width)
  p.scroll($('splitRows'),left,y+110,width,h-146,rows.length*37,top=>{
    rows.forEach((node,i)=>{
      const cy=top+i*37+18
      Array.from(node.children).forEach((col,j)=>{
        const color=col.classList.contains('loss')?'#ff9878':col.classList.contains('gain')?acid:
          col.classList.contains('precise')?'#82e7be':j===1?white:mist
        const cx=left+offsets[j]*width
        if(symbol(col))p.icon('chevron',cx,cy,13,acid)
        else p.text(col.textContent.trim(),cx,cy,15,color,'center',width*(j===3?.26:.19))
      })
      p.line(left,cy+18,width)
      if(node.localName==='button')p.hit(node,left,cy-18,width,37)
    })
  })
  p.text(label('rideDetails'),p.w/2,y+h-19,12,mist,'center',width)
}

export function panels(p,page,game){
  p.box(0,0,p.w,p.h,'rgba(1,15,24,.48)')
  if(page==='help')return settings(p)
  if(page==='paused')return pause(p)
  if(page==='finish')return finish(p,game)
  if(page==='splits')return splits(p)
}
