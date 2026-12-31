import * as T from 'three'
import {clamp} from '../math.js'
import {worlds} from './routes.js'

function banner(accent) {
  const canvas=document.createElement('canvas')
  canvas.width=1536
  canvas.height=192
  const c=canvas.getContext('2d')
  c.fillStyle='#10212a'
  c.fillRect(0,0,canvas.width,canvas.height)
  c.fillStyle=accent
  c.fillRect(0,0,1536,8)
  c.fillRect(0,182,1536,10)
  for(const origin of [20,1292]){
    for(let y=0;y<5;y++)for(let x=0;x<7;x++)if((x+y)%2===0){
      c.fillStyle='#f8f7e9'
      c.fillRect(origin+x*32,y*32+16,32,32)
    }
  }
  c.translate(765,96)
  for(const side of [-1,1]) {
    c.save()
    c.scale(side,1)
    c.fillStyle=accent
    for(let i=0;i<3;i++) {
      const x=370+i*34
      c.beginPath()
      c.moveTo(x+28,-50)
      c.lineTo(x,0)
      c.lineTo(x+28,50)
      c.lineTo(x+49,50)
      c.lineTo(x+21,0)
      c.lineTo(x+49,-50)
      c.fill()
    }
    c.restore()
  }
  c.fillStyle='#fafff5'
  c.textAlign='center'
  c.font='italic 800 156px "Barlow Condensed","Arial Black",sans-serif'
  c.scale(1.31,1)
  c.fillText('F I N I S H',0,54,484)
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  return map
}

// Locate the timing gantry on the s plane used by the photo finish. A
// tilted plane across a steep bend would be crossed before the clock stops.
export function finishGantry(group,trail) {
  const {FINISH:s,ground,trackX,widthAt,route}=trail
  if(trail.LENGTH<210 || trail.bridgeAt(s))return
  const accent=worlds[route.world].accent
  const center=trackX(s),y=ground(s)
  const half=clamp(widthAt(s)*1.21,4.9,7.2)
  const h=trail.JUMPS.some(j=>j<s && j>s-46)?8.3:5.9
  const up=new T.Vector3(0,1,0),bar=new T.Object3D(),beams=[]
  const steel=0x607078, pad=0x15282d
  function beam(a,b,size,color=steel,width=size) {
    bar.position.copy(a).lerp(b,.5)
    bar.scale.set(width,a.distanceTo(b),size)
    bar.quaternion.setFromUnitVectors(up,b.clone().sub(a).normalize())
    bar.updateMatrix()
    beams.push([bar.matrix.clone(),new T.Color(color)])
  }
  for(const side of [-1,1]){
    const x=half*side
    const p=(rise,d=0,u=0)=>new T.Vector3(center+x+u,y+rise,-s+d)
    const base=ground(s,x)-y-.55
    for(const d of [-.29,.29])beam(p(base,d),p(h+1.47,d),.085)
    const n=Math.ceil((h+1.3-base)/.63)
    for(let k=0;k<n;k++){
      const pitch=(h+1.3-base)/n
      const offset=k%2?.29:-.29
      beam(p(base+pitch*k,offset),p(base+pitch*(k+1),-offset),.059)
      if(k%2)beam(p(base+pitch*k,offset),p(base+pitch*k,-offset),.067)
    }
    beam(p(base-.35),p(1.5),.81,pad,.57)
    for(const at of [.54,.86,1.18])beam(p(at),p(at+.145),.838,accent,.59)
    for(const at of [h-.06,h+1.49])beam(p(at,0,.33*side),p(at,0,-half*side),.23,pad)
  }
  const truss=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshStandardMaterial({roughness:.66,metalness:.36}),beams.length)
  beams.forEach(([m,c],i)=>{truss.setMatrixAt(i,m);truss.setColorAt(i,c)})
  truss.name='Finish truss'
  truss.castShadow=true
  group.add(truss)
  const map=banner(accent)
  const board=new T.Mesh(new T.PlaneGeometry(half*2+.48,1.46),
    new T.MeshBasicMaterial({map,side:T.DoubleSide}))
  board.name='Finish banner'
  board.position.set(center,y+h+.72,-s+.368)
  board.castShadow=true
  group.add(board)
  group.userData.banner=map
}
