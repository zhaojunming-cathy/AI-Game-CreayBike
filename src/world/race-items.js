import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {supply} from '../sim/course-items.js'
import {smooth} from '../math.js'

const white=0xfff7cf,brass=0xffb51b,dark=0x6e3307
const cylinder=(a,b,h,n=16)=>new T.CylinderGeometry(a,b,h,n)
const cube=(x,y,z)=>new T.BoxGeometry(x,y,z)
const pi=Math.PI

// Baked colour per part keeps each animated family to one instanced draw.
function model(type){
  const parts=[]
  const color=supply[type].color
  function part(shape,tint,x=0,y=0,z=0){
    const g=shape.index?shape.toNonIndexed():shape
    const pos=g.attributes.position
    const a=new Float32Array(pos.count*3)
    const col=new T.Color(tint)
    for(let k=0;k<pos.count;k++)col.toArray(a,3*k)
    g.setAttribute('color',new T.BufferAttribute(a,3))
    g.translate(x,y,z)
    parts.push(g)
  }
  const stamp=(points,tint,z)=>{
    const shape=new T.Shape(points.map(([x,y])=>new T.Vector2(x,y)))
    part(new T.ExtrudeGeometry(shape,{depth:.02,bevelThickness:.006,bevelSize:.005,bevelSegments:1}),tint,0,0,z)
  }
  if(type==='coin'||type==='crest'||type==='prize'){
    const n=type==='crest'?6:28
    const edge=type==='crest'?0x7443de:0xe38407
    part(cylinder(.292,.292,.089,n).rotateX(pi/2),edge)
    for(const side of [-1,1]){
      part(new T.TorusGeometry(.261,.031,6,n),type==='crest'?0xf5dfff:0xffdf66,0,0,side*.044)
      part(cylinder(.245,.245,.012,n).rotateX(pi/2),color,0,0,side*.05)
    }
    const mark=[[-.2,-.101],[-.028,.159],[.033,.159],[.198,-.101],[.045,-.101],[.008,-.044],[.084,-.044],[0,.074],[-.115,-.101]]
    stamp(mark,type==='crest'?0x321f52:dark,.055)
    stamp(mark,white,.068)
    if(type==='prize'){
      part(new T.TorusGeometry(.337,.016,6,34),white)
      for(const sign of [-1,1])part(cube(.204,.053,.03).rotateZ(-sign*.5),brass,.16*sign,-.334,0)
    }
  }else if(type==='bolt'){
    const bolt=[[-.24,-.038],[-.02,.39],[.175,.39],[.057,.097],[.24,.097],[-.088,-.39],[-.012,-.038]]
    stamp(bolt.map(([x,y])=>[x*1.12,y*1.12]),0xe97900,-.04)
    stamp(bolt,color,.01)
    stamp(bolt.map(([x,y])=>[x*.67,y*.67]),white,.037)
    part(new T.TorusGeometry(.48,.022,6,36),brass,0,0,-.05)
  }else if(type==='water'){
    part(cylinder(.185,.179,.48),color,0,-.087)
    part(cylinder(.153,.185,.097),0x1685df,0,.201)
    part(cylinder(.17,.155,.063),color,0,.28)
    part(cylinder(.18,.18,.076),0xf8faf7,0,.34)
    part(cylinder(.058,.074,.095),0x162638,0,.416)
    part(cylinder(.188,.188,.033),white,0,-.246)
    part(cylinder(.19,.19,.024),0x113d75,0,-.289)
    for(const angle of [0,pi/2])part(cube(.218,.064,.022).rotateZ(angle),0xffffff,0,-.032,.188)
  }else{
    part(cube(.43,.57,.155),color)
    for(const i of [-1,1])part(cube(.45,.066,.16),0xffcb66,0,i*.28)
    for(const angle of [0,pi/2])part(cube(.25,.069,.018).rotateZ(angle),white,0,.01,.089)
  }
  const merged=mergeGeometries(parts)
  parts.forEach(g=>g.dispose())
  return merged
}

export function racePickups(scene){
  const group=new T.Group()
  group.name='Course pickups'
  scene.add(group)
  const families={}
  const dummy=new T.Object3D()
  for(const [type,item] of Object.entries(supply)){
    const coin=type==='coin'
    const mat=new T.MeshStandardMaterial({vertexColors:true,metalness:coin?.46:.19,roughness:.34,
      emissive:item.color,emissiveIntensity:coin?.39:.28,side:T.DoubleSide})
    const mesh=new T.InstancedMesh(model(type),mat,coin?60:12)
    mesh.name=type
    mesh.count=0
    mesh.frustumCulled=false
    mesh.castShadow=true
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    families[type]=mesh
    group.add(mesh)
  }
  const ring=new T.InstancedMesh(new T.RingGeometry(.366,.412,25).rotateX(-pi/2),
    new T.MeshBasicMaterial({transparent:true,opacity:.83,side:T.DoubleSide,depthWrite:false}),24)
  ring.frustumCulled=false
  group.add(ring)
  const motes=new T.InstancedMesh(new T.OctahedronGeometry(1),new T.MeshBasicMaterial(),96)
  motes.frustumCulled=false
  group.add(motes)
  const color=new T.Color()
  let last,positions=[]
  function update(p,c){
    group.visible=!!p.field
    if(!p.field)return
    const {plan,elapsed,taken}=p.field
    if(last!==plan.layout){
      last=plan.layout
      positions=last.items.map(o=>({...o,x:c.trackX(o.s)+o.u,y:c.ground(o.s,o.u),
        pitch:c.slopeAt(o.s,o.u,2),angle:-Math.atan(c.dx(o.s,4))}))
    }
    for(const mesh of group.children)mesh.count=0
    for(const o of positions){
      const dist=o.s-p.s
      if(dist>102||dist< -15)continue
      const got=taken.get(o.key)
      const age=elapsed-got
      const coin=o.type==='coin',boost=o.type==='bolt'
      const mesh=families[o.type]
      if(got!=null&&age>=0){
        if(age<.46&&!p.reducedMotion&&!p.field.replay&&(o.station==null||p.field.stationChoice[o.station]===o.id)){
          const t=age/.46
          for(let i=0;i<9;i++){
            const a=2*pi*i/9
            dummy.position.set(o.x+Math.cos(a)*t*1.05,o.y+o.lift+(Math.sin(a)*1.21+.75)*t,-o.s+.1*i*t)
            dummy.scale.setScalar(.066*(1-t))
            dummy.updateMatrix()
            motes.setColorAt(motes.count,color.setHex(i%2?white:supply[o.type].color))
            motes.setMatrixAt(motes.count++,dummy.matrix)
          }
        }
        continue
      }
      if(dist<(p.external?-4:-.32))continue
      const t=p.reducedMotion?0:elapsed*3.4+o.s*.017
      const scale=smooth(102,77,dist)*(coin?1:1.27)*(p.external?1:smooth(-.1,coin?2.6:3.35,dist))
      dummy.position.set(o.x,o.y+o.lift+.074*Math.sin(t),-o.s)
      dummy.rotation.set(o.pitch*.84,o.angle+.56*Math.sin(t*.78),boost?-.12:.06*Math.sin(t*.8),'YXZ')
      dummy.scale.setScalar(scale)
      dummy.updateMatrix()
      mesh.setMatrixAt(mesh.count++,dummy.matrix)
      if(!coin){
        dummy.position.y=o.y+.105
        dummy.rotation.set(o.pitch,o.angle,0,'YXZ')
        dummy.scale.setScalar(scale*(1.13+.07*Math.sin(t)))
        dummy.updateMatrix()
        ring.setColorAt(ring.count,color.setHex(supply[o.type].color))
        ring.setMatrixAt(ring.count++,dummy.matrix)
      }
    }
    for(const mesh of group.children){
      mesh.visible=mesh.count>0
      if(mesh.visible){
        mesh.instanceMatrix.needsUpdate=true
        if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true
      }
    }
  }
  return {group,update}
}
