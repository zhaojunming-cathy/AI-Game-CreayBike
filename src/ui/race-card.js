import {modeNames} from '../game/events.js'
import {worlds} from '../world/routes.js'
import {clockText} from '../sim/race.js'

// Compose directly from the player's replay frame. The result stays on
// the device, including when the portable edition has no network access.
export function resultCard(canvas,event,r,classification,save){
  const out=document.createElement('canvas')
  const w=out.width=1080,h=out.height=1350,photo=865
  const ctx=out.getContext('2d')
  const world=worlds[event.route.world]
  const {place,average,rows}=classification
  const cream='#dcfc63',white='#f8fcff',mist='#bdd2da',base='#071d28'
  const display='"Barlow Condensed","PingFang SC",sans-serif'
  const text=(str,x,y,size,color=white,style='bold',align='left',width=945)=>{
    ctx.textAlign=align
    ctx.fillStyle=color
    ctx.font=style+' '+size+'px '+display
    ctx.fillText(str,x,y,width)
  }
  ctx.fillStyle=base
  ctx.fillRect(0,0,w,h)
  const scale=Math.max(w/canvas.width,photo/canvas.height)
  const sw=w/scale,sh=photo/scale
  ctx.drawImage(canvas,(canvas.width-sw)/2,(canvas.height-sh)/2,sw,sh,0,0,w,photo)
  const shadow=ctx.createLinearGradient(0,0,0,photo)
  shadow.addColorStop(0,'#031320cb')
  shadow.addColorStop(.29,'#06192900')
  shadow.addColorStop(.62,'#06192900')
  shadow.addColorStop(1,base)
  ctx.fillStyle=shadow
  ctx.fillRect(0,0,w,photo)
  ctx.save()
  ctx.translate(66,60)
  ctx.scale(1.6,1.6)
  ctx.fillStyle=cream
  for(const points of [[[0,33],[20,3],[29,3],[9,33]],[[14,33],[34,3],[54,33],[33,33],[37,27],[42,27],[34,15],[22,33]]]){
    ctx.beginPath()
    ctx.moveTo(...points[0])
    for(const point of points.slice(1))ctx.lineTo(...point)
    ctx.closePath()
    ctx.fill()
  }
  ctx.restore()
  text('CLOUDBREAK',178,108,58,white,'italic 800')
  text('云 脊 速 降',1014,102,33,white,'bold','right')
  text(world.name+'   /   '+modeNames[event.mode],66,731,33,world.accent)
  text(event.route.name,60,824,82,white,'900','left',626)
  text(event.title===event.route.name?r.bike.model:event.title,66,893,32,mist,'bold','left',610)
  text('NO. '+place,1010,829,130,cream,'italic 800','right',310)
  text('共 '+rows.length+' 名骑手',1012,892,30,mist,'bold','right')
  const rule=y=>{
    ctx.fillStyle='#32505d'
    ctx.fillRect(66,y,948,2)
  }
  rule(938)
  const unit=(x,value,label)=>{
    text(value,x,1055,82,white,'italic 800','left',312)
    text(label,x,1113,29,mist)
  }
  unit(66,clockText(r.total),'成绩  ·  含罚时')
  unit(444,average.toFixed(1),'均速  km/h')
  unit(773,Math.round(r.peak*3.6),'极速  km/h')
  rule(1165)
  text('超越 '+r.pack.passed.size+' 人     /     爆发 '+r.pack.bursts+' 次     /     最高连击 ×'+r.pack.bestCombo,66,1253,33,cream)
  text(Math.round(r.distance)+' m',1014,1257,44,white,'italic 800','right')
  ctx.fillStyle=cream
  ctx.fillRect(0,h-12,w,12)
  if(save)return save(out)
  const link=document.createElement('a')
  link.download='Cloudbreak-'+event.route.id+'-'+event.mode+'-'+place+'.png'
  link.href=out.toDataURL('image/png')
  link.click()
}
