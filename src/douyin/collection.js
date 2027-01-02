import {document} from './browser.js'
import {acid,edge,gold,ink,mist,white} from './paint.js'
import {createShowroom} from '../ui/showroom.js'
import {editionBike,editions} from '../rewards/collection.js'

export function collectionView(game,collection,changed,simulation){
  const root=document.createElement('div')
  document.body.appendChild(root)
  let opened=false,item,showroom,shown,message=''
  const nodes={}
  function node(id,fn,tag='button'){
    const b=document.createElement(tag)
    b.id='collection-'+id
    root.appendChild(b)
    nodes[id]=b
    if(fn)b.addEventListener('click',()=>{
      if(!collection.busy||id==='complete'||id==='cancel')fn()
      changed()
    })
    return b
  }
  function open(){
    if(!['ready','finish'].includes(game.screen()))return
    item=game.screen()==='finish'&&collection.last?.item||collection.selected()||collection.target()||editions[0]
    message=''
    opened=true
    game.keys.stop()
  }
  function close(){
    opened=false
    showroom?.clear()
    shown=null
  }
  node('open',open)
  node('back',close)
  node('normal',()=>{if(collection.equip(null))message='已恢复普通车库配置'})
  node('effects',()=>collection.toggle())
  node('action',()=>{
    if(collection.owned(item)){
      if(collection.equip(item))message='已装备 · 下场比赛生效'
    }else if(collection.track(item))message='已选定 · 完赛获得这款车的碎片'
  })
  for(const x of editions)node(x.id,()=>{item=x;message=''})
  const model=node('model',null,'div')
  node('trial',()=>watch('trial'))
  node('shards',()=>watch('shards'))
  if(__REWARD_PREVIEW__){
    node('complete',()=>simulation.resolve?.(true))
    node('cancel',()=>simulation.resolve?.(false))
  }
  async function watch(kind){
    if(!opened||collection.busy)return
    const audio=game.actions.platform.audio
    audio.setMuted(true)
    message=''
    try{
      const result=await collection.watch(kind,item)
      message=typeof result==='object'?result.unlocked?'已永久解锁 · 可立即装备':'已获得 '+result.n+' 枚碎片':
        ({trial:'已预约试骑 · 下场比赛生效',cancelled:'已取消 · 未消耗次数',storage:'存储空间不足，奖励未保存'})[result]||'广告暂不可用，请稍后再试'
    }finally{
      simulation.resolve=null
      audio.setMuted(game.options.mute)
      changed()
    }
  }

  function button(p,id,text,x,y,w,h,active=false,disabled=false){
    const b=nodes[id]
    b.disabled=disabled
    b.textContent=text
    p.box(x,y,w,h,active?acid:disabled?'#152b36':'#23404f',5,active?acid:edge)
    p.text(text,x+w/2,y+h/2,p.short?12:14,active?ink:disabled?mist:white,'center',w-14)
    p.hit(b,x,y,w,h)
  }
  function modal(p){
    const w=Math.min(358,p.span-40),x=p.mid-w/2,y=p.h/2-82
    p.areas=[]
    p.box(0,0,p.w,p.h,'rgba(3,13,23,.85)')
    p.box(x,y,w,164,'#102934',9,edge)
    p.band(x+16,y,w-32,3,gold,3)
    if(__REWARD_PREVIEW__&&simulation.resolve){
      p.text('激励广告模拟测试',p.mid,y+29,18,white,'center')
      const reward=simulation.kind==='trial'?'试骑一场':'碎片 +'+Math.min(2,item.need-collection.data.shards[item.id])
      p.text(item.name+'　·　'+reward,p.mid,y+61,14,gold,'center')
      p.text('仅供预览，不播放真实广告，不产生收益',p.mid,y+85,11,mist,'center',w-16)
      button(p,'cancel','取消',x+16,y+108,w/2-21,40)
      button(p,'complete','模拟看完',p.mid+5,y+108,w/2-21,40,true)
    }else p.text('正在打开激励视频…',p.mid,y+82,15,white,'center')
  }
  function draw(p){
    const {l,r,span,h,short,top,cap}=p
    const y=top+45,bottom=h-p.bottom
    const east=Math.min(318,span*.36),x=r-east
    const west=Math.min(190,span*.224),mx=l+west+8,mw=x-mx-10
    const right=p.availableRight(r,top,36)
    const saved=collection.data,owned=collection.owned(item)
    const target=collection.target(),selected=collection.selected()
    p.box(0,0,p.w,h,'#102129')
    p.box(0,0,p.w,y,p.grad(0,0,p.w,0,'#081a24','#183844'))
    button(p,'back','‹  返回',l,top,68,34)
    p.text('限定收藏',l+82,top+17,short?18:22)
    p.text(editions.filter(collection.owned).length+' / '+editions.length,l+172,top+17,13,acid)
    button(p,'effects','骑行特效  '+(saved.effects?'开':'关'),right-103,top,103,34)
    if(selected)button(p,'normal','恢复普通车',right-212,top,100,34)
    p.line(l,y,span)
    const start=y+13,row=Math.min(99,(bottom-start-21)/3)
    editions.forEach((e,i)=>{
      const cy=start+i*row,on=item===e
      const b=nodes[e.id],value=saved.shards[e.id]
      p.box(l,cy,west,row-7,on?'#244351':'#152d39',6,on?e.accent:edge)
      p.box(l,cy+6,3,row-19,e.accent,2)
      p.text('0'+(i+1)+'  /  '+e.code,l+12,cy+row*.19,10,e.accent)
      p.text(e.name,l+12,cy+row*.46,short?15:18,white)
      p.text(e===selected?saved.trial?'待试骑':'已装备':collection.owned(e)?'已收藏':value+' / '+e.need+' 碎片',l+12,cy+row*.71,11,on?acid:mist)
      if(on)p.icon('chevron',l+west-13,cy+row*.45,14,e.accent)
      p.hit(b,l,cy,west,row-7)
    })
    const modelH=bottom-y-62
    p.text(item.name,mx+mw/2,y+21,short?20:25,item.accent,'center',mw-10)
    p.c.clearRect(mx,y+39,mw,modelH)
    p.hit(model,mx,y+39,mw,modelH,'model')
    showroom??=createShowroom(game.stage)
    if(shown!==item){
      showroom.show(model,'bike',editionBike(item,game.profile.data))
      model.onwheel=null
      shown=item
    }else showroom.draw()
    p.pair('rotate','拖动旋转',mx+mw/2,bottom-10,11,mist,'center',mw-8,15)
    const at=Math.max(y+8,cap&&cap.left<r?cap.bottom+6:0)
    const gap=Math.min(8,(bottom-at)*.024),bh=Math.min(short?38:46,(bottom-at)*.16)
    const total=saved.shards[item.id]
    p.text(item.chassis+'  /  '+item.effect+'特效',x,at+11,short?14:18,white)
    p.text(total+' / '+item.need,x+east,at+11,13,item.accent,'right')
    p.box(x,at+28,east,6,'#294654',3)
    p.box(x,at+28,east*total/item.need,6,item.accent,3)
    p.text(owned?'永久拥有 · 保留原车操控':'选为目标后，每次正式完赛 +1 碎片',x,at+49,11,mist,'left',east)
    const ty=at+63
    const action=owned?saved.equipped===item.id&&!saved.trial?'已装备':'装备限定车':target===item?'正在收集':'设为收集目标'
    button(p,'action',action,x,ty,east,bh,true,action==='正在收集'||action==='已装备')
    let noteY=ty+bh+gap
    if(!owned&&collection.ads.available()){
      for(const kind of ['trial','shards']){
        const n=collection.remaining(kind),trial=kind==='trial'
        const text=trial?'试骑一场':'碎片 +'+Math.min(2,item.need-total)
        const label=trial&&saved.trial?'已有待试骑车辆':!n?'今日次数已用完':
          (__REWARD_PREVIEW__?'模拟广告':'看广告')+' · '+text+'  ('+n+'/3)'
        button(p,kind,label,x,noteY,east,bh,false,!n||trial&&!!saved.trial)
        noteY+=bh+gap
      }
    }
    p.text(message||(saved.trial?selected.name+' · 下场试骑一次':owned?'可在营地开始比赛':'不看广告也能永久解锁'),x,noteY+12,11,message?gold:mist,'left',east)
    if(collection.busy)modal(p)
  }
  return {draw,open,close,get opened(){return opened},get item(){return item},entry:nodes.open}
}
