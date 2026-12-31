import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {TAU} from '../math.js'
import {currentCourse as trail} from './course.js'

// Coordinates below are in metres in the local frame of the building.
// Assemble boards and braces in one batch. Keep the lamps independent of
// the sunlight so that a lookout remains recognisable on night runs.
function workshop(group,x,y,z,yaw,name) {
  const root=new T.Group()
  root.name=name
  root.position.set(x,y,z)
  root.rotation.y=yaw
  group.add(root)
  const steel=[],light=[],round=[],obj=new T.Object3D(),up=new T.Vector3(0,1,0)
  function add(color,lit) {
    obj.updateMatrix()
    ;(lit?light:steel).push([obj.matrix.clone(),new T.Color(color)])
  }
  function box(x,y,z,w,h,d,color,lit=false,angle=0){
    obj.position.set(x,y,z)
    obj.rotation.set(0,0,angle)
    obj.scale.set(w,h,d)
    add(color,lit)
  }
  function beam(ax,ay,az,bx,by,bz,width,color,lit=false) {
    const v=new T.Vector3(bx-ax,by-ay,bz-az)
    obj.position.set((ax+bx)*.5,(ay+by)*.5,(az+bz)*.5)
    obj.scale.set(width,v.length(),width)
    obj.quaternion.setFromUnitVectors(up,v.normalize())
    add(color,lit)
  }
  function cylinder(x,y,z,lower,upper,height,color,axis=0){
    const g=new T.CylinderGeometry(upper,lower,height,40)
    if(axis)g.rotateX(axis)
    g.translate(x,y,z)
    const c=new T.Color(color)
    const rgb=new T.Float32BufferAttribute(new Float32Array(g.getAttribute('position').count*3),3)
    for(let i=0;i<rgb.count;i++)rgb.setXYZ(i,c.r,c.g,c.b)
    g.setAttribute('color',rgb)
    round.push(g)
  }
  function finish(){
    for(const batch of [steel,light]){
      if(!batch.length)continue
      const material=batch===light?new T.MeshBasicMaterial():new T.MeshStandardMaterial({roughness:.81,metalness:.16})
      const mesh=new T.InstancedMesh(new T.BoxGeometry(),material,batch.length)
      batch.forEach(([matrix,color],i)=>{
        mesh.setMatrixAt(i,matrix)
        mesh.setColorAt(i,color)
      })
      mesh.receiveShadow=mesh.castShadow=batch!==light
      mesh.computeBoundingSphere()
      root.add(mesh)
    }
    if(round.length){
      const mesh=new T.Mesh(mergeGeometries(round),new T.MeshStandardMaterial({vertexColors:true,roughness:.78}))
      mesh.receiveShadow=mesh.castShadow=true
      root.add(mesh)
      for(const g of round)g.dispose()
    }
  }
  return {box,beam,cylinder,finish}
}

const ink=0x24363b,metal=0x536368,rust=0x934624,wood=0x77482b,lightWood=0xc57f43
const sites={
  cedar:[94,1],creek:[686,-1],switch:[1286,-1],owls:[738,-1],
  kiln:[134,1],furnace:[548,-1]
}

export function landmark(group){
  const site=sites[trail.route.id]
  if(!site)return null
  const [s,side]=site
  const mine=trail.route.world===2
  const yaw=-Math.atan(trail.dx(s,6))
  const x=trail.trackX(s)+side*(mine?9.3:12)/Math.cos(yaw)
  const y=trail.ground(s,0),z=-s
  const {box,beam,cylinder,finish}=workshop(group,x,y,z,yaw,mine?'Old winding tower':'Fire lookout')
  const timber=mine?0x4f3022:wood
  // Measure each of the four feet independently against the bank.
  function foot(u,v){
    const at=s+Math.sin(yaw)*u-Math.cos(yaw)*v
    const offset=x+Math.cos(yaw)*u+Math.sin(yaw)*v-trail.trackX(at)
    return Math.min(-2,trail.ground(at,offset)-y-.75)
  }
  const deck=mine?3.4:7.65
  const a=mine?2.16:2.76
  for(const i of [-1,1])for(const k of [-1,1]){
    const u=a*i,v=a*k,h=foot(u,v)
    beam(u,h,v,u,deck,v,.32,timber)
    for(let t=deck;t>h+1;t-=3.65){
      const bottom=Math.max(h,t-3.65)
      if(bottom>=foot(-u,v))beam(u,t,v,-u,bottom,v,.136,wood)
      if(bottom>=foot(u,-v))beam(u,t,v,u,bottom,-v,.136,wood)
      if(i===1)beam(-u,t,v,u,t,v,.18,metal)
      if(k===1)beam(u,t,-v,u,t,v,.18,metal)
    }
    beam(u,deck-1.92,v,u*1.4,deck,v,.2,wood)
  }
  box(0,deck,0,a*2+2.2,.31,a*2+2.2,timber)
  const edge=a+.92
  for(const sign of [-1,1]){
    for(let j=0;j<9;j++){
      const off=(j/4-1)*edge
      box(off,deck+.57,sign*edge,.063,1.31,.063,timber)
      box(sign*edge,deck+.57,off,.063,1.31,.063,timber)
    }
    for(const dy of [.63,1.23]){
      box(0,deck+dy,sign*edge,2*edge+.1,.083,.083,lightWood)
      box(sign*edge,deck+dy,0,.083,.083,2*edge+.1,lightWood)
    }
    box(sign*.44,deck*.5+.44,edge+.08,.068,deck+1.85,.068,metal)
  }
  for(let i=-2;i<3*deck;i++)box(0,.15+i/3,edge+.08,.91,.058,.058,metal)
  if(mine) {
    // The paired sheaves sit between the two braced trestles. The
    // haulage cable returns through the aperture into the rock below.
    for(const k of [-1,1]){
      for(const i of [-1,1]){
        beam(i*2.26,deck,k*1.7,i*1.23,12.24,k*1.7,.36,wood)
        beam(i*2.15,deck+.18,k*1.7,-i*1.51,8.48,k*1.7,.24,lightWood)
        beam(i*1.63,8.27,k*1.7,-i*1.24,12.2,k*1.7,.22,wood)
        beam(i*1.6,8.35,1.74,i*1.6,8.35,-1.74,.27,timber)
      }
      for(const dy of [8.28,12.04])box(0,dy,k*1.7,4.9,.37,.34,rust)
      for(const radius of [2.52,2.73]){
        for(let i=0;i<36;i++){
          const a=i*TAU/36,b=(i+1)*TAU/36
          beam(radius*Math.cos(a),12.47+radius*Math.sin(a),k*.73,
            radius*Math.cos(b),12.47+radius*Math.sin(b),k*.73,.166,metal)
          if(radius===2.52&&i%3===0)beam(0,12.47,k*.73,radius*Math.cos(a),12.47+radius*Math.sin(a),k*.73,.15,rust)
        }
      }
      beam(k*2.64,12.45,-.73,k*2.64,-12,-.73,.045,ink)
    }
    cylinder(0,12.47,0,.41,.41,4.1,ink,Math.PI/2)
    box(0,12.46,2.09,.33,.33,.13,0xffa73d,true)
  }else{
    const night=trail.route.id==='owls'
    const body=night?0x974130:0xc0542e
    box(0,deck+.81,0,4.98,1.42,4.98,body)
    box(0,deck+2.08,0,4.86,1.46,4.86,night?0xffc579:0x385964,night)
    for(let i=-2;i<=2;i++)for(const k of [-1,1]){
      box(i*1.23,deck+2.13,k*2.45,.13,1.52,.14,ink)
      box(k*2.45,deck+2.13,i*1.23,.13,1.52,.14,ink)
    }
    for(const h of [.33,1.39,2.76])box(0,deck+h,0,5.16,.13,5.16,0xe2b577)
    box(0,deck+2.88,0,5.94,.16,5.94,0x693326)
    for(const k of [-1,1]){
      box(k*1.63,deck+3.29,0,3.46,.195,6.55,0xbc4224,false,-k*.296)
      beam(k*1.85,deck+2.6,k*1.84,k*3.62,deck+1.17,k*3.62,.13,wood)
      box(k*.53,deck+1.24,2.54,.086,2.23,.071,timber)
    }
    box(0,deck+1.23,2.49,1.02,2.2,.098,wood)
    box(0,deck+1.86,2.56,.68,.58,.05,night?0xffb876:0x436370,night)
    box(0,deck+3.91,0,.21,.11,6.64,0xf46b37)
    box(.55,deck+5.48,-1.77,.081,4.77,.081,metal)
    for(let i=0;i<3;i++)box(.55,deck+6.4+i*.46,-1.77,1.77-.34*i,.051,.07,ink)
    box(.55,deck+7.9,-1.77,.167,.28,.167,0xff4819,true)
    if(night)for(const k of [-1,1])box(k*3.34,deck+.1,3.82,.29,.095,.08,0xffc866,true)
  }
  finish()
  return {x,s}
}

export function lighthouse(group,x,y,z) {
  const {box,beam,cylinder,finish}=workshop(group,x,y,z,-.19,'Crest light')
  const shell=0xffedcf,vermillion=0xcd4527
  const radius=h=>6.7-h*.066
  cylinder(0,.5,0,8,7.1,6,0x717574)
  for(let i=0;i<5;i++) {
    const h=i*7.5+3
    cylinder(0,h+3.75,0,radius(h),radius(h+7.5),7.5,i%2?vermillion:shell)
    for(const dir of [0,Math.PI/2,Math.PI,Math.PI*1.5]){
      const r=radius(h+3.75)
      box(r*Math.sin(dir),h+3.75,Math.cos(dir)*r,1.13,2.8,1.13,ink)
    }
  }
  cylinder(0,41.1,0,4.1,6.2,1.2,ink)
  cylinder(0,41.82,0,6.32,6.32,.44,vermillion)
  cylinder(0,42.95,0,3.77,3.77,1.88,ink)
  cylinder(0,49.3,0,4.24,.4,2.92,vermillion)
  cylinder(0,51.8,0,.15,.075,3.35,ink)
  box(0,45.91,0,4.55,4.04,4.55,0xffe590,true)
  for(let j=0;j<20;j++){
    const a=j*TAU/20,b=(j+1)*TAU/20
    const x=6.05*Math.cos(a),z=6.05*Math.sin(a)
    beam(x,42,z,x,43.45,z,.136,ink)
    beam(x,43.45,z,6.05*Math.cos(b),43.45,6.05*Math.sin(b),.133,ink)
    if(j%2===0)beam(.56*x,43.89,.56*z,.56*x,48,.56*z,.232,ink)
  }
  finish()
}
