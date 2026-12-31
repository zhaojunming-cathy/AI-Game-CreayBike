import * as T from 'three'
import {clamp,lerp} from '../math.js'
import {currentCourse as trail} from './course.js'
import {flank} from './ranges.js'

// A summit lift crosses the exposed ridge. Each span is hung separately
// between its two saddles. The cabins stay vertical as their heads ride
// over the rollers, then turn around inside the opposite terminal.
export function lift(group) {
  const at=({rime:189,glacial:388,aurora:438,summit:738})[trail.route.id]??Math.round(trail.route.length*.45)
  const centre=trail.trackX(at)
  const yaw=.226*(trail.route.seed%2?1:-1)
  const c=Math.cos(yaw),s=Math.sin(yaw)
  const worldPoint=(u,h,z=0)=>new T.Vector3(centre+c*u+s*z,h,-at-s*u+c*z)
  function ground(u) {
    const spot=worldPoint(u,0)
    const t=-spot.z
    const offset=spot.x-trail.trackX(t), side=Math.sign(offset)
    const width=trail.widthAt(t)*3.6
    if(Math.abs(offset)<=width)return trail.ground(t,offset)
    let d=Math.abs(offset)-width
    for(let k=0;k<4;k++)d=Math.max(0,d+side*(spot.x-flank(t,side,d)[0]))
    return flank(t,side,d)[1]
  }
  const road=trail.baseY(at)
  const supports=[-243,-94,-11,11,94,243].map((u,i)=>{
    const y=ground(u)
    const extra=Math.abs(u)>200?6:Math.abs(u)>90?22:11
    const level=Math.max(y+extra,road+12+u*.041-Math.abs(u)*.61)
    return {u,y,level,end:i===0||i===5}
  })
  // Guarantee clearance over intermediate terrain even when a distant
  // shoulder is higher than both sampled endpoints.
  for(let j=1;j<supports.length;j++){
    const a=supports[j-1],b=supports[j]
    for(let i=1;i<24;i++){
      const t=i/24
      const sag=Math.min(3.8,(b.u-a.u)*.034)*4*t*(1-t)
      const deficit=ground(lerp(a.u,b.u,t))+6.1+sag-lerp(a.level,b.level,t)
      if(deficit>0){
        if(t<=.5)a.level+=deficit/(1-t)
        else b.level+=deficit/t
      }
    }
  }
  function level(u) {
    let j=1
    while(j<supports.length-1&&u>supports[j].u)j++
    const a=supports[j-1],b=supports[j]
    const t=clamp((u-a.u)/(b.u-a.u))
    const sag=Math.min(3.8,(b.u-a.u)*.034)
    return lerp(a.level,b.level,t)-sag*4*t*(1-t)
  }
  const obj=new T.Object3D(),up=new T.Vector3(0,1,0)
  let pieces=[]
  function box(x,y,z,w,h,d,color) {
    obj.position.set(x,y,z)
    obj.rotation.set(0,0,0)
    obj.scale.set(w,h,d)
    obj.updateMatrix()
    pieces.push([obj.matrix.clone(),color])
  }
  function beam(x0,y0,z0,x1,y1,z1,diameter,color){
    const delta=new T.Vector3(x1-x0,y1-y0,z1-z0)
    obj.position.set((x0+x1)*.5,(y0+y1)*.5,(z0+z1)*.5)
    obj.scale.set(diameter,delta.length(),diameter)
    obj.quaternion.setFromUnitVectors(up,delta.normalize())
    obj.updateMatrix()
    pieces.push([obj.matrix.clone(),color])
  }
  const material=new T.MeshStandardMaterial({roughness:.53,metalness:.31})
  const cube=new T.BoxGeometry()
  function assemble(name){
    const mesh=new T.InstancedMesh(cube,material,pieces.length)
    const tint=new T.Color()
    pieces.forEach(([mat,color],i)=>{
      mesh.setMatrixAt(i,mat)
      mesh.setColorAt(i,tint.set(color))
    })
    mesh.name=name
    mesh.castShadow=true
    mesh.receiveShadow=true
    mesh.rotation.y=yaw
    mesh.computeBoundingSphere()
    group.add(mesh)
    pieces=[]
    return mesh
  }
  const grey=0x68747d,dark=0x273036,red=0xba3920,ice=0xd9edf1
  for(const {u,y,level:h,end} of supports){
    const height=h-y
    if(end) {
      const span=16
      box(u,h-1,0,17,6,15,red)
      box(u,h-.55,0,17.12,2.9,15.14,0x2d5867)
      for(let j=-4;j<=4;j++)box(u+j*2,h-.55,0,.17,3,15.17,ice)
      box(u,h-4.11,0,18,.29,16,grey)
      box(u,h+2.25,0,19,.46,17,red)
      box(u,h+2.56,0,19.14,.18,17.08,ice)
      for(const sign of [-1,1]){
        const z=sign*6
        for(const side of [-1,1]){
          const edge=u+side*span*.41
          beam(edge,h-4,z,edge,y-13,z,1.1,grey)
          if(height>10)beam(edge,h-4,z,u-side*span*.41,y-1,z,.5,dark)
        }
      }
      continue
    }
    box(u,y-5.25,0,2.32,13.24,2.32,0x65717b)
    box(u,y+height*.5,0,.66,height,.66,grey)
    for(let j=0;j<height;j+=2.5)box(u,y+j,0,.74,.13,.74,dark)
    box(u,h-.48,0,.9,.53,7.28,dark)
    box(u,h-.2,0,.9,.07,7.29,ice)
    for(const side of [-1,1]){
      if(height>25) {
        beam(u,y-8,side*4,u,h-4.4,side*.42,.41,grey)
        const k=Math.ceil(height/6.5)
        for(let j=0;j<k;j++){
          const a=j/k,b=(j+1)/k
          beam(u,y+a*height,0,u,lerp(y-8,h-4.4,b),side*lerp(4,.42,b),.19,grey)
        }
      }
      beam(u,h-3.07,.16*side,u,h-.49,3.2*side,.23,grey)
      box(u,h,.0+2.67*side,2.79,.46,.32,grey)
      box(u,h+.31,3.56*side,.41,.33,.27,0xf5a631)
      for(let j=-2;j<=2;j++)box(u+j*.51,h+.164,2.67*side,.42,.27,.42,dark)
    }
  }
  for(let i=1;i<supports.length;i++){
    const a=supports[i-1].u,b=supports[i].u
    for(let k=0;k<16;k++){
      const v=lerp(a,b,k/16),w=lerp(a,b,(k+1)/16)
      for(const side of [-1,1])beam(v,level(v)+.3,2.67*side,w,level(w)+.3,2.67*side,.064,dark)
    }
  }
  const mast=assemble('Crest tramway')
  mast.position.set(centre,0,-at)
  const cars=[]
  for(let n=0;n<10;n++){
    const pigment=n%3===0?0xea541b:0xcf3227
    box(0,-2.84,0,2.22,.82,1.68,pigment)
    box(0,-2.12,0,2.17,1.1,1.62,0x173545)
    box(0,-3.33,0,1.87,.18,1.56,dark)
    box(0,-1.49,0,2.25,.19,1.71,ice)
    for(const side of [-1,1]) {
      box(0,-2.51,.84*side,2.25,.105,.038,ice)
      for(const x of [-1.07,0,1.07])box(x,-2.04,.82*side,.065,1.04,.069,dark)
      box(0,-2.03,.875*side,2.15,.062,.02,0x51798a)
    }
    beam(0,-1.41,.58,0,-.88,1.13,.105,dark)
    beam(0,-.88,1.13,0,.32,.01,.105,dark)
    box(0,.32,0,.52,.27,.22,dark)
    cars.push(assemble('Gondola '+(n+1)))
  }
  return {update({time,s:position}){
    const visible=position<at+28&&position>at-640
    mast.visible=visible
    for(let i=0;i<cars.length;i++){
      const car=cars[i]
      car.visible=visible
      if(!visible)continue
      const phase=(time*6.1/972+i/cars.length+.023)%1
      const side=phase<.5?1:-1
      const u=243-486*Math.abs(phase*2-1)
      car.position.copy(worldPoint(u,level(u),2.67*side))
      car.rotation.set(.018*Math.sin(time*1.3+i),yaw,.02*Math.sin(time*2.1+i),'YXZ')
    }
  }}
}
