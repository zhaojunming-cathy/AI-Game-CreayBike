import * as T from 'three'
import {noise,random,TAU} from '../math.js'
import {currentCourse as trail} from './course.js'

// Drought-tolerant rosettes, waxy blades and a separate panicle silhouette.
// Each cluster has real volume, shaded toward the base of the plant.
function tussock(kind,seed) {
  const rng=random(seed)
  const positions=[],colors=[],indices=[]
  const colorset=kind===0?[0x283222,0x6f8248,0xcaaa63]:kind===1?[0x4d2e17,0xb4854a,0xffdb85]:[0x1b302b,0x397261,0xbdca72]
  const [dark,mid,pale]=colorset.map(c=>new T.Color(c))
  const grass=kind===1
  const point=(x,y,z,color)=>{
    positions.push(x,y,z)
    colors.push(color.r,color.g,color.b)
  }
  const n=grass?41:32
  for(let j=0;j<n;j++){
    const f=j/n
    const a=j*2.399+.42*rng()
    const x=Math.cos(a),z=Math.sin(a)
    const w=(grass?.016:.048)*(.67+.57*rng())
    const length=(.68+.35*rng())*(grass?.69:1)
    const b=colorset[j%3]
    const shade=mid.clone().lerp(new T.Color(b),.17+rng()*.25)
    const start=positions.length/3
    const segments=grass?2:4
    for(let k=0;k<=segments;k++) {
      const t=k/segments
      const r=length*(.066+.76*t**1.4*f**.7)
      const y=length*(t*(1-.29*f)-f*t*t*.54)
      const width=w*(.38+.74*Math.sin(t*Math.PI))*(1-t**6)
      const paint=dark.clone().lerp(shade,Math.min(t*1.82,1)).lerp(pale,t*t*.64)
      for(const side of [-1,1]){
        const curl=side*t*t*w
        point(x*r+z*width*side,y+curl,z*r-x*width*side,paint)
        paint.multiplyScalar(.74)
      }
      if(k>0) {
        const base=start+k*2
        indices.push(base-2,base-1,base,base,base-1,base+1)
      }
    }
  }
  if(kind===2){
    const a=new T.Color(0xa86c28),b=new T.Color(0xf67624),c=new T.Color(0xffce58)
    const start=positions.length/3
    for(let j=0;j<5;j++) {
      const x=Math.cos(j*TAU/4),z=Math.sin(j*TAU/4)
      point(x*.018,0,z*.018,dark)
      point(x*.011,1.48,z*.011,a)
      if(j>0) {
        const i=start+j*2
        indices.push(i-2,i-1,i,i,i-1,i+1)
      }
    }
    for(let j=0;j<40;j++){
      const x=Math.cos(j*2.399),z=Math.sin(j*2.399)
      const h=1.06+j*.011,r=.13-j*.002
      const i=positions.length/3
      point(0,h,0,b)
      point(x*r-z*.021,h+.056,z*r+x*.021,b)
      point(x*r+z*.021,h+.056,z*r-x*.021,b)
      point(x*r*1.24,h+.095,z*r*1.24,c)
      indices.push(i,i+1,i+2,i+1,i+2,i+3)
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

export function scrubland(group,quality) {
  const {length,seed}=trail.route
  const tiles=[]
  const plants=[0,1,2].map(i=>tussock(i,seed+i*51))
  const material=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
  const rng=random(seed+396),transform=new T.Object3D(),tone=new T.Color()
  for(let s0=0;s0<length;s0+=90){
    const lists=[[],[],[]]
    for(let cluster=0;cluster<(quality==='low'?47:92);cluster++){
      const at=s0+rng()*90
      const side=rng()<.5?1:-1
      if(noise(at*.067,side*seed)<-.46)continue
      const base=side*(2.01+rng()**.7*(trail.widthAt(at)-1.5))
      for(let i=0;i<3+Math.floor(rng()*7);i++){
        const s=at+(rng()-.5)*4,u=base+(rng()-.5)*1.93
        if(trail.bridgeAt(s)||trail.forkAt(s)||Math.abs(u)<1.48||Math.abs(u)>trail.widthAt(s)*1.09)continue
        if(trail.gateData.some(g=>Math.abs(g.s-s)<3&&Math.abs(g.u-u)<g.radius+1))continue
        const height=i===0?.26+rng()**2*.87:.13+rng()*.36
        const kind=i===0?(rng()<.24?2:0):1
        const scale=height*(.79+rng()*.42)
        const x=trail.trackX(s)+u,y=trail.ground(s,u)
        lists[kind].push({x,y:y-.048,s,h:height,r:scale,angle:rng()*TAU,tone:.56+rng()*.83})
      }
    }
    for(let i=0;i<3;i++){
      if(!lists[i].length)continue
      const mesh=new T.InstancedMesh(plants[i],material,lists[i].length)
      mesh.name=['Desert spine','Dry bunchgrass','Flowering agave'][i]
      mesh.receiveShadow=true
      lists[i].forEach((plant,j)=>{
        transform.position.set(plant.x,plant.y,-plant.s)
        transform.scale.set(plant.r,plant.h,plant.r)
        transform.rotation.y=plant.angle
        transform.updateMatrix()
        mesh.setMatrixAt(j,transform.matrix)
        mesh.setColorAt(j,tone.setScalar(plant.tone))
      })
      mesh.computeBoundingSphere()
      group.add(mesh)
      tiles.push({s0,mesh})
    }
  }
  return {update({s}){
    for(const {s0,mesh} of tiles){
      const distance=s0-s
      mesh.visible=distance<122&&distance> -104
      mesh.castShadow=mesh.visible&&distance<35
    }
  }}
}
