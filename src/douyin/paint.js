import {document,bounds} from './browser.js'
import {clamp} from '../math.js'

export const white='#ffffff',acid='#dcfc63',mist='#c2d3d5',gold='#ffcd65',ink='#112027'
export const edge='rgba(211,238,252,.17)',deep='rgba(5,22,31,.91)'
export const $=id=>document.getElementById(id)
export const label=id=>$(id).textContent
export const symbol=node=>node?.querySelector('use')?.getAttribute('href')?.replace('#i-','')
export const pressed=node=>node.getAttribute('aria-pressed')==='true'||node.getAttribute('aria-checked')==='true'
export const children=(root,selector)=>Array.from(root.querySelectorAll(selector))
export const textOnly=node=>node.firstChild?.textContent.trim()??''
const {icons,glyphs}=__CLOUDBREAK_ATLAS__

// Positions are logical viewport pixels. Every interactive rectangle and
// its clip are recorded at the same point as the corresponding drawing.
export class Painter {
  constructor(screen,art){
    this.screen=screen
    this.art=art
    this.c=screen.ctx
  }
  start(){
    const {width:w,height:h,left,right,bottom,top,cap}=this.screen.layout
    const short=h<500||w<920,narrow=w<710
    const gutter=clamp(w*.03,short?18:24,88)
    const l=Math.max(gutter,left),r=w-Math.max(gutter,right)
    const edge=short?15:clamp(w*.024,18,42)
    Object.assign(this,{w,h,short,narrow,top:Math.max(top,edge),bottom:Math.max(bottom,edge),
      left,right,cap,l,r,span:r-l,mid:(l+r)/2,areas:[],pane:null})
    this.c.textBaseline='middle'
    this.c.lineJoin='round'
    this.c.lineCap='round'
  }
  availableRight(right,y,h){
    const b=this.cap
    return b&&b.top<y+h+4&&b.bottom>y-4?Math.min(right,b.left-7):right
  }
  hit(node,x,y,w,h,kind='button'){
    if(typeof node==='string')node=$(node)
    if(!node||node.hidden||node.disabled||w<=0||h<=0)return
    bounds(node,x,y,w,h)
    const pane=this.pane
    const a=Math.max(0,x,pane?.x??0),b=Math.max(0,y,pane?.y??0)
    const u=Math.min(this.w,x+w,pane?pane.x+pane.w:this.w),v=Math.min(this.h,y+h,pane?pane.y+pane.h:this.h)
    if(u>a&&v>b)this.areas.push({node,x:a,y:b,w:u-a,h:v-b,pane,kind})
  }
  // Fixed headers and footers are outside this clipping rectangle. Draw
  // each item at its scrolled position so hit testing follows the content.
  scroll(node,x,y,w,h,total,draw){
    const previous=this.pane
    const max=Math.max(0,total-h)
    node.scrollTop=clamp(node.scrollTop||0,0,max)
    this.pane={x,y,w,h,node,max}
    this.hit(node,x,y,w,h,'scroll')
    this.clip(x,y,w,h,()=>draw(y-node.scrollTop))
    this.pane=previous
    if(max>9){
      const thumb=Math.max(15,h*h/total)
      this.box(x+w-3,y+(h-thumb)*node.scrollTop/max,2,thumb,'rgba(203,227,236,.29)',1)
    }
  }
  clip(x,y,w,h,fn){
    const c=this.c
    c.save();c.beginPath();c.rect(x,y,w,h);c.clip();fn();c.restore()
  }
  box(x,y,w,h,fill,r=0,stroke,lineWidth=1){
    if(w<=0||h<=0)return
    const c=this.c
    if(!r&&!stroke){c.fillStyle=fill;c.fillRect(x,y,w,h);return}
    r=Math.max(0,Math.min(r,w/2,h/2))
    c.beginPath()
    c.moveTo(x+r,y)
    c.lineTo(x+w-r,y);c.arcTo(x+w,y,x+w,y+r,r)
    c.lineTo(x+w,y+h-r);c.arcTo(x+w,y+h,x+w-r,y+h,r)
    c.lineTo(x+r,y+h);c.arcTo(x,y+h,x,y+h-r,r)
    c.lineTo(x,y+r);c.arcTo(x,y,x+r,y,r)
    c.closePath()
    if(fill){c.fillStyle=fill;c.fill()}
    if(stroke){c.lineWidth=lineWidth;c.strokeStyle=stroke;c.stroke()}
  }
  poly(color,...points){
    const c=this.c
    c.beginPath();c.moveTo(points[0],points[1])
    for(let i=2;i<points.length;i+=2)c.lineTo(points[i],points[i+1])
    c.closePath();c.fillStyle=color;c.fill()
  }
  band(x,y,w,h,color,slant=6){
    this.poly(color,x+slant,y,x+w,y,x+w-slant,y+h,x,y+h)
  }
  grad(x,y,u,v,...stops){
    const gradient=this.c.createLinearGradient(x,y,u,v)
    stops.forEach((item,i)=>Array.isArray(item)?gradient.addColorStop(...item):gradient.addColorStop(i/(stops.length-1),item))
    return gradient
  }
  line(x,y,w,color=edge){this.box(x,Math.round(y),w,1,color)}
  font(size,bold=true){
    this.c.font=(bold?'bold ':'')+size+'px sans-serif'
  }
  measure(value,size,bold){
    this.font(size,bold)
    return this.c.measureText(String(value)).width
  }
  text(value,x,y,size=13,color=white,align='left',max=0,bold=true,skew=0){
    if(!value&&value!==0)return
    const c=this.c
    this.font(size,bold)
    c.fillStyle=color
    c.textAlign=align
    const s=String(value)
    const scale=max?Math.min(1,max/(c.measureText(s).width||1)):1
    if(skew||scale<1){
      c.save();c.translate(x,y);c.transform(scale,0,-skew,1,0,0)
      c.fillText(s,0,0);c.restore()
    }else c.fillText(s,x,y)
  }
  display(value,x,y,size,align='left',max=0){
    const s=String(value)
    if(!this.art.type||[...s].some(ch=>!glyphs[ch])){
      this.text(s,x,y,size*.88,white,align,max,true,.14)
      return s.length*size*.5
    }
    const width=[...s].reduce((sum,ch)=>sum+glyphs[ch][2],0)
    if(max&&width*size>max)size=max/width
    const total=width*size
    if(align==='center')x-=total/2
    if(align==='right')x-=total
    for(const ch of s){
      const [u,v,advance]=glyphs[ch]
      if(ch!==' ')this.c.drawImage(this.art.type,u,v,96,96,x-8*size/72,y-size*.65,96*size/72,96*size/72)
      x+=size*advance
    }
    return total
  }
  wrap(value,w,size=12,bold=true){
    this.font(size,bold)
    const lines=[]
    for(const para of String(value).split('\n')){
      let line=''
      for(const char of para){
        if(line&&this.c.measureText(line+char).width>w){lines.push(line);line=''}
        line+=char
      }
      lines.push(line)
    }
    return lines
  }
  paragraph(lines,x,y,w,size=12,height=18,color=mist){
    lines.forEach((line,i)=>this.text(line,x,y+(i+.5)*height,size,color,'left',w))
    return y+lines.length*height
  }
  icon(name,x,y,size=20,color=white){
    if(!this.art.icons||!name)return
    const key=color===acid?'acid':color===ink?'ink':color===gold?'gold':color===mist?'mist':'white'
    const src=icons[name+'-'+key]||icons[name]
    if(src)this.c.drawImage(this.art.icons,src[0],src[1],64,64,x-size/2,y-size/2,size,size)
  }
  region(index,x,y,w,h){
    const image=this.art.regions
    if(!image)return
    const tw=image.width,th=image.height/4
    const k=Math.max(w/tw,h/th)
    this.c.drawImage(image,(tw-w/k)/2,index*th+(th-h/k)/2,w/k,h/k,x,y,w,h)
  }
  pair(icon,value,x,y,size,color=white,align='center',max=0,side=size*1.4,gap=6){
    const extra=icon?side+gap:0
    const width=Math.min(this.measure(value,size)+extra,max||Infinity)
    const start=x-(align==='center'?width/2:align==='right'?width:0)
    if(icon)this.icon(icon,start+side/2,y,side,color)
    this.text(value,start+extra,y,size,color,'left',Math.max(0,width-extra))
    return width
  }
  round(node,x,y,w,h=w){
    if(typeof node==='string')node=$(node)
    if(!node||node.hidden)return
    const active=pressed(node)
    this.box(x,y,w,h,'rgba(7,28,39,.72)',Math.min(8,h*.2),active?'rgba(219,250,118,.7)':'rgba(205,232,242,.37)')
    this.icon(symbol(node),x+w/2,y+h/2,Math.min(w*.6,21),active?acid:white)
    this.hit(node,x,y,w,h)
  }
  primary(node,x,y,w,h,size=14,value){
    if(typeof node==='string')node=$(node)
    if(!node||node.hidden)return
    const secondary=node.classList.contains('secondary')||node.classList.contains('locked')
    const fill=secondary?'#233e4b':this.grad(x,y,x+w,y+h,'#edff8c','#d0fa46')
    const cut=Math.min(9,h*.23)
    this.poly(fill,x+cut,y,x+w,y,x+w,y+h-cut,x+w-cut,y+h,x,y+h,x,y+cut)
    this.poly('rgba(40,70,12,.23)',x,y+h-3,x+w-cut+3,y+h-3,x+w-cut,y+h,x,y+h)
    const part=node.querySelector('span')
    const name=value??(part||node).textContent.trim()
    const icon=symbol(node),color=secondary?white:ink
    if(node.id==='advance'){
      const dx=Math.min(this.measure(name,size),w-42)
      this.text(name,x+(w-23)/2,y+h/2,size,color,'center',dx)
      this.icon('chevron',x+(w+dx)/2+4,y+h/2,16,color)
    }else if(node.id==='go'){
      this.pair(icon,name,x+w*.1,y+h/2,size,color,'left',w-54,16,9)
      for(const [dx,bar] of [[41,6],[31,3],[24,10]]){
        this.band(x+w-dx,y,bar+15,h,'rgba(41,68,10,.20)',15)
      }
    }else this.pair(icon,name,x+w/2,y+h/2,size,color,'center',w-10,Math.min(19,size*1.3),6)
    this.hit(node,x,y,w,h)
  }
  flat(node,x,y,w,h,size=12,color=white,boxed=false){
    if(typeof node==='string')node=$(node)
    if(!node||node.hidden)return
    if(boxed)this.box(x,y,w,h,'rgba(22,49,58,.65)',5,edge)
    this.pair(symbol(node),node.textContent.trim(),x+w/2,y+h/2,size,color,'center',w-8,Math.min(18,size*1.4))
    this.hit(node,x,y,w,h)
  }
  segments(buttons,x,y,w,h,offset=0,withIcon=false,accent=acid){
    this.box(x,y,w,h,'#071720',6,edge)
    if(offset)this.icon('camera',x+offset/2,y+h/2,17,mist)
    const gap=3,cell=(w-offset-gap)/buttons.length
    buttons.forEach((node,i)=>{
      const left=x+gap+offset+i*cell
      const selected=pressed(node)
      this.c.save()
      if(node.disabled)this.c.globalAlpha=.52
      if(selected){
        this.box(left,y+gap,cell-gap,h-2*gap,accent,4)
        this.box(left+1,y+h-gap-2,cell-gap-2,2,'rgba(41,63,9,.25)')
      }
      this.pair(withIcon?symbol(node):null,node.textContent.trim(),left+(cell-gap)/2,y+h/2,
        12,selected?ink:mist,'center',cell-8,16,4)
      this.c.restore()
      this.hit(node,left-gap/2,y,cell,h)
    })
  }
  range(node,x,y,w){
    const p=clamp((Number(node.value)-Number(node.min))/(Number(node.max)-Number(node.min)||1))
    this.box(x,y-2,w,4,'#778e96')
    this.box(x,y-2,w*p,4,acid)
    this.box(x+w*p-7,y-9,14,18,acid,3,'rgba(3,10,12,.5)')
    this.hit(node,x,y-18,w,36,'range')
  }
}
