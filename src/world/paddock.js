import * as T from 'three'
import {random,clamp} from '../math.js'

const dark=0x122938,mint=0xdafe50,foam=0xfff8dd,orange=0xff671f,steel=0x91a8ac
const up=new T.Vector3(0,1,0)
const v=(x,y,z)=>new T.Vector3(x,y,z)

function signTexture(){
  const canvas=document.createElement('canvas')
  canvas.width=1024;canvas.height=1024
  const ctx=canvas.getContext('2d')
  const names=['补 给 站','途中冲刺','淘 汰 线','倒 木','100 m','300 m','最后冲刺','云脊速降']
  for(const [i,name] of names.entries()){
    const accent=[0x42cffa,mint,orange,orange,foam,foam,mint,mint][i]
    const y=i*128
    ctx.fillStyle='#0c2331'
    ctx.fillRect(0,y,1024,128)
    ctx.fillStyle='#'+accent.toString(16)
    ctx.fillRect(0,y,1024,6)
    ctx.fillRect(0,y+120,1024,8)
    for(let k=0;k<3;k++)for(const side of [-1,1]){
      ctx.save()
      ctx.translate(512+(372+k*41)*side,y+64)
      ctx.scale(side,1)
      ctx.beginPath()
      ctx.moveTo(18,-42);ctx.lineTo(-9,0);ctx.lineTo(18,42);ctx.lineTo(-5,42);ctx.lineTo(-32,0);ctx.lineTo(-5,-42)
      ctx.closePath();ctx.fill()
      ctx.restore()
    }
    ctx.save()
    ctx.translate(512,y+63)
    ctx.font='italic 900 86px "Barlow Condensed","PingFang SC",sans-serif'
    ctx.textBaseline='middle';ctx.textAlign='center'
    ctx.scale(1.25,1)
    ctx.fillText(name,0,4,498)
    ctx.restore()
  }
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  return map
}

export function paddock(scene){
  const root=new T.Group()
  root.name='Race infrastructure'
  scene.add(root)
  const map=signTexture()
  const basic=new T.MeshBasicMaterial({map,side:T.DoubleSide})
  const matte=new T.MeshStandardMaterial({roughness:.8})
  const unit=new T.Object3D()
  let prior=null
  function update(p,c){
    root.visible=!!p.field
    if(!p.field||prior===p.field.plan.layout)return
    prior=p.field.plan.layout
    for(const child of [...root.children]){
      child.geometry.dispose()
      child.dispose?.()
      child.removeFromParent()
    }
    const {layout,cuts}=p.field.plan
    const rand=random(c.route.seed*31+c.START)
    const boxes=[],rods=[],rounds=[],faces=[],uvs=[]
    const point=(s,u,rise=0)=>v(c.trackX(s)+u,c.ground(s,u)+rise,-s)
    const lift=(a,y)=>v(a.x,a.y+y,a.z)
    function place(batch,center,w,h,d,tint,rot){
      unit.position.copy(center)
      unit.scale.set(w,h,d)
      if(rot)unit.quaternion.copy(rot)
      else unit.rotation.set(0,0,0)
      unit.updateMatrix()
      batch.push([unit.matrix.clone(),new T.Color(tint)])
    }
    function beam(a,b,width,tint,depth=width,batch=boxes){
      const rot=new T.Quaternion().setFromUnitVectors(up,b.clone().sub(a).normalize())
      place(batch,a.clone().lerp(b,.5),width,a.distanceTo(b),depth,tint,rot)
    }
    function rod(a,b,r,color){beam(a,b,r,color,r,rods)}
    function sign(a,b,h,row){
      const A=lift(a,h),B=lift(b,h)
      for(const p of [a,b,B,a,B,A])faces.push(p.x,p.y,p.z)
      const high=1-(row+.01)/8,low=1-(row+.99)/8
      uvs.push(0,low,1,low,1,high,0,low,1,high,0,high)
    }
    function post(s,u,h,tint){
      const pt=point(s,u)
      beam(lift(pt,-.31),lift(pt,h),.072,steel)
      beam(lift(pt,.36),lift(pt,h-.22),.157,dark)
      for(const y of [.48,.73,h-.44])beam(lift(pt,y),lift(pt,y+.15),.174,tint)
      return pt
    }
    function arch(s,row,color){
      const h=row===0?3.72:4.1
      const half=clamp(c.widthAt(s)*.86,3.49,5.1)
      const y=c.ground(s)
      const end=x=>v(c.trackX(s)+x,y+h,-s)
      for(const side of [-1,1]){
        const u=side*half
        post(s,u,h+y-c.ground(s,u)+1.05,color)
        const top=end(u)
        beam(lift(top,-.88),lift(end(u-side*.87),.02),.065,steel)
        const base=point(s,u)
        beam(lift(base,-.22),lift(base,1.16),.35,dark,.42)
        beam(lift(base,.88),lift(base,1.04),.37,color,.44)
      }
      const a=end(-half),b=end(half)
      beam(a,b,.086,dark)
      beam(lift(a,.99),lift(b,.99),.104,dark)
      sign(a,b,1,row)
    }
    for(const zone of layout.stations)arch(zone.s,0,0x42cffa)
    for(const o of layout.sprints)if(!cuts.length)arch(o.s,1,mint)
    for(const s of cuts)arch(s,2,orange)
    for(const o of layout.hurdles){
      const {s,side,length,tip}=o
      const a=point(s,tip*side,.155),b=point(s,(tip+length)*side,.172)
      const along=t=>a.clone().lerp(b,t)
      rod(a,b,.19,0x7f4826)
      for(let i=0;i<8;i++){
        const angle=i*Math.PI*.25
        const d=v(0,Math.cos(angle)*.18,Math.sin(angle)*.18)
        rod(along(.02+rand()*.2).add(d),along(.8+rand()*.18).add(d),.014,i%2?0x492619:0xa56136)
      }
      rod(along(-.006),along(.002),.166,0xf3bd77)
      for(const k of [.095,.255,.77,.92])rod(along(k-.042),along(k+.042),.206,k<.11||k>.90?foam:orange)
      const stake=post(s,(tip+length-.33)*side,1.24,orange)
      sign(stake.clone().add(v(-.72,.95,.16)),stake.clone().add(v(.72,.95,.16)),.38,3)
    }
    // A painted chequered strip conforms to the actual timing plane.
    for(let i=-9;i<9;i++)for(let j=0;j<2;j++){
      const s=c.FINISH-j*.32
      const a=point(s,i*.35,.06),b=point(s,(i+1)*.35,.06)
      beam(a,b,.025,(i+j)%2?foam:dark,.37)
    }
    const fans=[0xce442d,0xe89b28,0x107478,0x2557b2,0x1a3d55,0xf9eacc,0x981a43]
    function crowd(s,side){
      if(c.bridgeAt(s)||c.forkAt(s))return
      const u=side*Math.min(4.1,c.widthAt(s)*.87)
      const a=point(s,u),color=fans[Math.floor(rand()*fans.length)]
      const sleeve=rand()<.6?dark:color
      const h=.89+.17*rand(),face=[0xde9265,0x9c5739,0xefbe8b][Math.floor(rand()*3)]
      const pt=(x,y,z=0)=>a.clone().add(v(x*side,y*h,z))
      const waist=pt(0,.84)
      for(const sign of [-1,1]){
        const foot=pt(.03,.05,.155*sign),knee=pt(-.068,.44,.115*sign)
        rod(foot,knee,.078,dark);rod(knee,waist,.109,0x273b48)
        place(boxes,foot,.269,.105,.113,0x182431)
        const elbow=pt(-.155,1.37+rand()*.31,sign*.39)
        const palm=pt(-.32,1.62+rand()*.42,.21*sign)
        rod(pt(-.05,1.32,.18*sign),elbow,.083,sleeve)
        rod(elbow,palm,.058,sleeve)
        place(rounds,palm,.067,.088,.065,face)
      }
      rod(waist,pt(-.055,1.38),.21,color)
      rod(pt(-.05,1.35),pt(-.07,1.56),.084,face)
      place(rounds,pt(-.083,1.59),.125,.17,.135,face)
      place(rounds,pt(-.077,1.71),.143,.087,.144,sleeve)
      place(boxes,pt(-.193,1.7),.187,.024,.235,sleeve)
    }
    for(const side of [-1,1]){
      for(let k=0;k<7;k++)crowd(c.FINISH-4-k*1.33,side)
      for(const s of [c.START+11,c.FINISH-4,c.FINISH-15,c.FINISH-28]){
        const u=Math.min(5,c.widthAt(s)*.83)*side
        const a=post(s,u,3.15,mint)
        for(let j=0;j<5;j++){
          const bottom=lift(a,1.23+j*.37)
          const other=bottom.clone().add(v(side*(.75-j*.068),.1,-.08))
          beam(bottom,other,.378,j===1||j===4?dark:mint,.04)
        }
      }
    }
    function batch(list,geometry,name){
      const inst=new T.InstancedMesh(geometry,matte,list.length)
      inst.name=name
      inst.castShadow=true
      for(const [i,[m,color]] of list.entries()){inst.setMatrixAt(i,m);inst.setColorAt(i,color)}
      root.add(inst)
    }
    batch(boxes,new T.BoxGeometry(),'Trackside signs')
    batch(rods,new T.CylinderGeometry(1,1,1,8),'Timber and supporters')
    batch(rounds,new T.SphereGeometry(1,9,7),'Spectators')
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(faces,3))
    geo.setAttribute('uv',new T.Float32BufferAttribute(uvs,2))
    root.add(new T.Mesh(geo,basic))
  }
  return {root,update}
}
