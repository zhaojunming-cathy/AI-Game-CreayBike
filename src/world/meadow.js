import * as T from 'three'
import {random,smooth,noise,TAU,clamp} from '../math.js'
import {currentCourse,flowerZone,section,crossHeight,trailWidth} from './course.js'
import {specimen} from './meadow-mesh.js'
import {cloudShadowGLSL} from './weather.js'
import {groundCover} from './ground-cover.js'

// The light sees the same gusts and flattened plants as the riding camera.
// Fade the casters independently inside the high quality sun frustum.
const attributes=`
    attribute vec4 site;
    attribute vec4 habit;
    uniform float clockSec,riderLoad;
    uniform vec4 riderAxis;
`
const bendPlant=`
    mat2 rot=mat2(habit.x,habit.y,-habit.y,habit.x);
    vec3 transformed=position;
    transformed.xz=rot*position.xz;
    float sway=sin(site.x*1.95+site.z*.83+clockSec*3.1)+.54*sin(site.x*5.11-site.z*3.74+clockSec*4.2);
    transformed.xz+=vec2(.13+.185*sway,-.066+.127*sway)*position.y*position.y;
    vec2 path=site.xz-riderAxis.xy;
    if(dot(path,path)<7.25){
      float beside=dot(path,vec2(-riderAxis.w,riderAxis.z));
      float along=dot(path,riderAxis.zw);
      float force=(1.-smoothstep(.04,.33,abs(beside)))*(1.-smoothstep(.75,1.73,abs(along+.66)))*riderLoad;
      transformed.xz+=position.y*force*(.65*riderAxis.zw+.55*sign(beside)*vec2(-riderAxis.w,riderAxis.z));
      transformed.y*=1.-.83*force;
    }
    transformed*=site.w*k;
    transformed+=site.xyz;
`
function uniforms(maps){
 return {clockSec:maps.clockSec,field:maps.field,riderLoad:maps.riderLoad,riderAxis:maps.riderAxis}
}
function plantDepth(maps,riderEye){
 const m=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side:T.DoubleSide})
 m.onBeforeCompile=sh=>{
   Object.assign(sh.uniforms,uniforms(maps),{riderEye:{value:riderEye}})
   sh.vertexShader=attributes+'uniform vec3 riderEye;\n'+sh.vertexShader.replace('#include <begin_vertex>',`
     float distanceFromEye=length(riderEye-site.xyz);
     float k=(1.-smoothstep(.67*habit.w,habit.w,distanceFromEye))*(1.-smoothstep(7.,13.,distanceFromEye));
     ${bendPlant}
   `)
 }
 m.customProgramCacheKey=()=> 'spring-shadow'
 return m
}
function plantPaint(maps){
 const m=new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true})
 m.onBeforeCompile=sh=>{
  Object.assign(sh.uniforms,uniforms(maps))
  sh.vertexShader=attributes+'uniform sampler2D field;\n'+cloudShadowGLSL+sh.vertexShader.replace('#include <beginnormal_vertex>',`
    vec3 objectNormal=normal;
    objectNormal.xz=mat2(habit.x,habit.y,-habit.y,habit.x)*objectNormal.xz;
  `).replace('#include <begin_vertex>',`
    float distanceFromEye=length(cameraPosition-site.xyz);
    float k=1.-smoothstep(.67*habit.w,habit.w,distanceFromEye);
    ${bendPlant}
    vColor.rgb*=mix(vec3(.48,.73,.79),vec3(1.21,1.055,.87),habit.z);
    float high=texture2D(field,vec2(site.x,-site.z)*.0063).r;
    float bright=cloudVisibility(field,vec2(site.x,-site.z),clockSec);
    vColor.rgb*=mix(vec3(.39,.54,.61),vec3(1.22,1.15,1.04),bright)*(.59+.78*high);
  `)
  sh.fragmentShader=sh.fragmentShader.replace('#include <normal_fragment_begin>',`
    #include <normal_fragment_begin>
    normal=normalize(vNormal);
  `)
 }
 m.customProgramCacheKey=()=> 'spring-meadow'
 return m
}
const step=8,span=9
// A fixed ring of small instance buffers keeps the draw footprint constant on
// long descents. Instances are regenerated only on crossing a tile boundary.
export function meadow(scene,maps,quality){
 const trail=currentCourse
 const marked=trail.route.id!=='windward'
 const allGates=trail.allGates??trail.gateData
 const riderEye=new T.Vector3(),shadow=quality==='high'?plantDepth(maps,riderEye):null
 const mat=plantPaint(maps),prototypes=Array.from({length:7},(_,i)=>specimen(i))
 const density=quality==='high'?1:quality==='medium'?.73:.42
 const ranges=quality==='high'?[20,48,37,35,37,32,40]:quality==='medium'?[16,37,29,26,28,24,29]:[13,25,24,21,20,18,20]
 const cap=[3480,1420,115,158,187,242,373]
 const tiles=[],roots=groundCover(maps,step,span)
 function makeTile(){
    const cells=prototypes.map((g,i)=>{
      const buf=new T.InstancedBufferGeometry()
      buf.index=g.index
      for(const [k,v] of Object.entries(g.attributes))buf.setAttribute(k,v)
      const data=new T.InstancedInterleavedBuffer(new Float32Array(8*Math.ceil(density*cap[i])),8)
      data.setUsage(T.StreamDrawUsage)
      buf.setAttribute('site',new T.InterleavedBufferAttribute(data,4,0))
      buf.setAttribute('habit',new T.InterleavedBufferAttribute(data,4,4))
      const mesh=new T.Mesh(buf,mat)
      if(shadow)mesh.customDepthMaterial=shadow
      mesh.name='Alpine meadow '+i
      mesh.frustumCulled=false;mesh.receiveShadow=true;scene.add(mesh)
      const cell={mesh,data,buf,sites:new Float32Array(data.array.length),total:0,shadowEnd:0,visibleCount:0}
      if(shadow){
        // A plant beyond the shadow fade has a zero-area shadow. Submit only
        // the prefix containing potential casters without moving any instance.
        mesh.onBeforeShadow=()=>{buf.instanceCount=cell.shadowEnd}
        mesh.onAfterShadow=()=>{buf.instanceCount=cell.visibleCount}
      }
      return cell
    })
    return {index:-100,cells,job:null}
 }
 for(let k=0;k<span;k++)tiles.push(makeTile())
 function* fill(tile,index){
    const start=index*step,r=random(73595+index*1619)
    // Cut the grass under both ruts, take-off chevrons and gate paint.
    // Look up features once per tile, independent of the current event.
    const gate=marked&&allGates.find(g=>g.s>=start-2&&g.s<=start+step+8)
    const lip=marked&&trail.JUMPS.find(s=>s>=start-2&&s<=start+step+9)
    const cells=tile.cells
    for(let b of cells)b.total=0
    const add=(type,p,u,h,tint)=>{
      const cell=cells[type],n=cell.total
      if(n>=cell.data.count)return
      const a=r()*TAU,off=8*n,v=cell.sites
      v[off]=p.x+u;v[off+1]=crossHeight(p,u)-.019;v[off+2]=-p.s;v[off+3]=h
      v[off+4]=Math.cos(a);v[off+5]=Math.sin(a);v[off+6]=clamp(tint);v[off+7]=ranges[type]*(.84+.16*r())
      if(type===0||type===1||type===6)roots.plant(p,u,h)
      cell.total++
    }
    // Stratify the roots along the fall line to avoid periodic gaps and anchor
    // the flower colonies in the same patches as the taller, older grass.
    const n=Math.ceil(4800*density)
    for(let j=0;j<n;j++){
      if((j&511)===511)yield
      const s=start+(j+r())/n*step,p=section(s)
      const kind=r()<.71?0:1
      const width=kind===0?Math.min(7.63,p.w*1.42):Math.min(13.88,p.w*1.87)
      const u=(2*r()-1)*width, a=p.split?Math.abs(Math.abs(u)-p.split):Math.abs(u-p.trail),inner=trailWidth(s)
      if(p.bridge || (p.split && a<inner+.23))continue
      if(gate&&s>gate.s-7.5&&s<gate.s+1.3&&Math.abs(u-gate.u)<1.08)continue
      if(lip&&s>lip-8.15&&s<lip+1.25&&a<1.68)continue
      if(a<inner*r()*.88)continue
      const group=noise(s*.57,u*.68),patch=noise(s*.17,u*.25)
      const grow=smooth(.01,1.4,a),zone=flowerZone(s)
      const h=(.49+.87*r())*(.92+.26*patch+.35*group)*(.24+.76*grow)*(.53+zone*.62)
      const sun=.45+.48*group+.24*patch+.4*(r()-.5)
      if(h>.072)add(kind,p,u,h*(kind===0?1:1.13),sun)
      if(kind||a<.65||Math.abs(u)>p.w*1.18||h<.37)continue
      if(patch+group>.42&&r()<.36)add(6,p,u,h*.98,sun)
      if(r()<.108*(group+.84))add(5,p,u,h*.99,sun+.24)
      if(r()>.198*zone||group<-.16)continue
      const field=noise(.33*s,.51*u+77)
      let c=field>.33?2:field<-.22?4:3
      add(c,p,u,h*(.80+.39*r()),sun+.35)
      for(let k=0;k<(c===4?3:2);k++){
        const v=u+(r()-.5)*.88
        if(Math.abs(v)>.61&&r()<.64)add(c,section(s+(r()-.5)*.83),v,h*(.58+.61*r()),sun+.2)
      }
    }
 }
 // Compact only plants visible to the current camera. The envelope contains
 // the complete plant, including the wind offsets in the vertex shader.
 const frustum=new T.Frustum(),matrix=new T.Matrix4()
 const previousEye=new T.Vector3(),previousAim=new T.Quaternion()
 let lastAspect=0,lastFov=0,stamp=0
 function cull(cell,camera,type){
    const planes=frustum.planes,src=cell.sites,dst=cell.data.array
    const {x:px,y:py,z:pz}=camera.position
    cell.stamp=stamp
    const end=cell.total*8,bound=type<2?.51:type===6?.54:.735
    // Shorten the existing fade only for a constrained minigame frame.
    const range=import.meta.env.MODE==='douyin'?camera.userData.grassRange??1:1
    let offset=0,shadowEnd=0
    outer:for(let i=0;i<end;i+=8){
      const x=src[i],y=src[i+1],z=src[i+2],size=src[i+3],dist=(range===1?src[i+7]:src[i+7]*range)+1.36
      const dx=x-px,dy=y-py,dz=z-pz
      const d2=dx*dx+dy*dy+dz*dz
      if(d2>=dist*dist)continue
      // Plane motion is bounded until the next cull. Include distance and
      // both rotation/FOV guards so outlying leaves never pop into existence.
      const radius=size*bound+1.39+.083*Math.sqrt(d2)
      for(let k=0;k<4;k++){
        const p=planes[k],n=p.normal
        if(x*n.x+y*n.y+z*n.z+p.constant < -radius)continue outer
      }
      dst[offset]=x;dst[offset+1]=y;dst[offset+2]=z;dst[offset+3]=size
      dst[offset+4]=src[i+4];dst[offset+5]=src[i+5]
      dst[offset+6]=src[i+6];dst[offset+7]=dist
      offset+=8
      if(d2<14.4*14.4)shadowEnd=offset
    }
    cell.shadowEnd=shadowEnd/8
    cell.visibleCount=cell.buf.instanceCount=offset/8
    if(!offset)return false
    cell.data.clearUpdateRanges();cell.data.addUpdateRange(0,offset)
    cell.data.needsUpdate=true
    return true
 }
 let head=-1e4
 function update({s,camera}){
    if(shadow&&camera)riderEye.copy(camera.position)
    const current=Math.floor(s/step)-1
    if(head!==current){
      const reset=current!==head+1
      roots.move(current,reset)
      for(let i=0;i<span;i++){
        const n=i+current,tile=tiles[(n%span+span)%span]
        if(!reset&&tile.index===n)continue
        tile.index=n
        for(const cell of tile.cells)cell.stamp=-1
        tile.job=fill(tile,n)
      }
      head=current
    }
    if(camera&&(previousEye.distanceToSquared(camera.position)>1.65||Math.abs(previousAim.dot(camera.quaternion))<.9997||
       lastAspect!==camera.aspect||Math.abs(lastFov-camera.fov)>.93)){
      previousEye.copy(camera.position);previousAim.copy(camera.quaternion)
      lastAspect=camera.aspect;lastFov=camera.fov;stamp++
      frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    }
    for(const tile of tiles){
      const z=tile.index*step-s
      // Spread new seed zones over several frames before they become visible.
      if(tile.job){
        do{
          if(tile.job.next().done){tile.job=null;roots.commit();break}
        }while(z<ranges[1]+1)
      }
      for(let j=0;j<tile.cells.length;j++){
        const b=tile.cells[j]
        b.mesh.visible=!!camera&&!tile.job&&b.total>0&&z<ranges[j]&&z>=-step-1.9&&(b.stamp===stamp?b.buf.instanceCount>0:cull(b,camera,j))
        b.mesh.castShadow=!!shadow&&b.mesh.visible&&z<13&&b.shadowEnd>0
        if(import.meta.env.MODE==='douyin'&&camera?.userData.grassRange<.8)b.mesh.castShadow=false
      }
    }
 }
 update({s:0})
 return {update,material:mat}
}
