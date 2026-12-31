// Crown impostors with hemispherical depth and additional world-space branch
// terminals nearby. The texture stores *directions* rather than baked colors.
import * as T from 'three'
import {SUN} from '../render/light.js'
import {clamp,hash,noise,random,smooth} from '../math.js'
import {islandShadows} from './canopy-light.js'

const vertex=/* glsl */`
  attribute vec4 crown;
  attribute vec4 character;
  uniform float clock;
  varying vec3 foliageUV;
  varying vec4 illumination;
  varying vec3 skyNormal;
  varying vec3 localLight;
  varying float altitude;
  #include <fog_pars_vertex>
  void main(){
    #ifdef CROWN_DEPTH
      vec3 toEye=normalize(vec3(.82,.55,-.42));
    #else
      vec3 toEye=cameraPosition-crown.xyz;
    #endif
    float distanceToEye=max(.001,length(toEye));
    vec3 forward=toEye/distanceToEye;
    vec3 right=dot(forward.xz,forward.xz)<1.e-8?vec3(1.,0.,0.):normalize(vec3(forward.z,0.,-forward.x));
    vec3 up=cross(forward,right);
    float seed=character.x;
    float angle=fract(seed*.00182731)*1.06-.53;
    float rot=sin(angle),t=cos(angle);
    float signX=step(.5,fract(seed*.00843))*2.-1.;
    vec2 local=position.xy;
    vec3 xAxis=signX*(right*t+up*rot);
    vec3 yAxis=up*t-right*rot;
    vec3 light=normalize(vec3(.82,.55,-.42));
    localLight=vec3(dot(xAxis,light),dot(yAxis,light),dot(forward,light));
    skyNormal=vec3(xAxis.y,yAxis.y,forward.y);
    float bump=position.z;
    vec3 offset=xAxis*signX*local.x+yAxis*local.y+forward*bump;
    offset.y*=mix(.75,1.03,fract(seed*.01731));
    #ifdef SPRAYS
      offset.x+=.025*sin(clock*1.67+seed+2.*local.x)*(.65+.55*offset.y);
    #endif
    vec3 wp=crown.xyz+offset*crown.w*1.14;
    altitude=wp.y;
    vec4 mvPosition=viewMatrix*vec4(wp,1.);
    gl_Position=projectionMatrix*mvPosition;
    #include <fog_vertex>
    float index=floor(mod(seed,12.));
    #ifdef SPRAYS
      index=12.+floor(mod(seed,4.));
    #endif
    foliageUV=vec3((vec2(mod(index,4.),3.-floor(index*.25))+local*vec2(signX,1.)*.5+.5)*.25,offset.y);
    illumination=vec4(character.yz,character.w,0.83+.35*fract(seed*.0091383));
  }
`
const fragment=/* glsl */`
 uniform sampler2D leaves;
 varying vec3 foliageUV;
 varying vec4 illumination;
 varying vec3 localLight;
 varying vec3 skyNormal;
 varying float altitude;
 #include <fog_pars_fragment>
 void main(){
   vec4 tex=texture2D(leaves,foliageUV.xy);
   vec2 edge=fract(foliageUV.xy*4.)*2.-1.;
   if(tex.a<.38||dot(edge,edge)>1.)discard;
   vec3 leaf=tex.rgb/tex.a;
   vec2 xy=leaf.rg*2.-1.;
   vec3 n=vec3(xy,sqrt(max(.0,1.-dot(xy,xy))));
   float ao=clamp((leaf.b-.15)*1.95,.1,1.63);
   float sun=clamp(dot(n,localLight)*1.06+.12,0.,1.);
   float visibility=mix(illumination.x,illumination.y,smoothstep(-.52,.56,foliageUV.z));
   float diffuse=visibility*sun*(.11+.89*sun)*ao*ao;
   #ifdef CROWN_SHADOW
     diffuse*=mix(.16,1.,islandVisibility());
   #endif
   vec3 indirect=mix(vec3(.009,.025,.017),vec3(.033,.055,.026),clamp(dot(skyNormal,n),0.,1.));
   indirect*=ao*(.83+.27*foliageUV.z)*(.67+.33*visibility);
   vec3 pigment=mix(vec3(.048,.105,.020),vec3(.176,.205,.044),illumination.z);
   vec3 rgb=illumination.w*(indirect+pigment*diffuse);
   gl_FragColor=vec4(rgb,1.);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
   // Match the reduced haze used by the nearby sea cliffs. Without this
   // correction low islets look frosted where the plants meet the rock.
   #if defined(USE_FOG) && defined(FOG_EXP2)
     float f=1.-exp(-fogDensity*fogDensity*vFogDepth*vFogDepth);
     float seaFog=f*mix(.21,1.,smoothstep(.20,.98,f));
     float fogFactor=mix(seaFog,f,smoothstep(2.,150.,altitude));
     gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,fogFactor);
   #else
     #include <fog_fragment>
   #endif
 }
`

// One-time directed visibility bake. A two-sample light gradient across each
// crown preserves a sunlit upper rim above deep interlocking forest shadows.
function bakeLight(crowns){
 if(!crowns.length)return
 const axisX=new T.Vector3().crossVectors(new T.Vector3(0,1,0),SUN).normalize()
 const axisY=new T.Vector3().crossVectors(SUN,axisX)
 let loU=Infinity,hiU=-Infinity,loV=Infinity,hiV=-Infinity
 for(const c of crowns){
   c.u=axisX.dot(c);c.v=axisY.dot(c);c.zl=SUN.dot(c)
   loU=Math.min(loU,c.u-c.r);hiU=Math.max(hiU,c.u+c.r)
   loV=Math.min(loV,c.v-c.r);hiV=Math.max(hiV,c.v+c.r)
 }
 const scale=Math.min(2,2048/(hiU-loU),2048/(hiV-loV))
 const stride=Math.ceil((hiU-loU)*scale)+4
 const front=new Float32Array(stride*(Math.ceil((hiV-loV)*scale)+4)).fill(-Infinity)
 for(const c of crowns){
   c.u=(c.u-loU)*scale+1;c.v=(c.v-loV)*scale+1
   const r=c.r*scale,inv=1/scale
   for(let j=Math.ceil(c.v-r);j<=c.v+r;j++){
     const q=r*r-(j-c.v)**2,half=Math.sqrt(q)
     for(let i=Math.ceil(c.u-half);i<=c.u+half;i++){
       const k=i+stride*j
       const z=c.zl+Math.sqrt(Math.max(0,q-(i-c.u)**2))*inv
       if(z>front[k])front[k]=z
     }
   }
 }
 for(const c of crowns){
   const r=c.r*scale
   let low=0,high=0
   for(let j=-1;j<=1;j+=2)for(let i=-2;i<=2;i++){
     const dx=i*.36,dy=j*.45
     const k=Math.round(c.u+dx*r)+stride*Math.round(c.v+dy*r)
     const p=c.zl+c.r*Math.sqrt(1-dx*dx-dy*dy)
     const lit=smooth(.57*c.r+.48/scale,0,front[k]-p)
     if(j>0)high+=lit;else low+=lit
   }
   c.lit0=(.055+.189*low)*c.sun
   c.lit1=(.055+.189*high)*c.sun
 }
}

// Mid-distance trees share a gently convex screen-facing surface. At shorter
// ranges offset sprays have their own perspective, parallax and depth testing.
function batch(texture,capacity,detail,low){
 const geo=new T.InstancedBufferGeometry()
 const points=[-1,-1,-.18,1,-1,-.18,1,1,-.18,-1,1,-.18,0,0,.76]
 if(low)for(let i=0;i<4;i++)points[3*i+2]=.37
 geo.setAttribute('position',new T.Float32BufferAttribute(points,3))
 geo.setIndex(low?[0,1,2,0,2,3]:[0,1,4,1,2,4,2,3,4,3,0,4])
 const data=new T.InstancedInterleavedBuffer(new Float32Array(8*capacity),8)
 if(detail)data.setUsage(T.DynamicDrawUsage)
 geo.setAttribute('crown',new T.InterleavedBufferAttribute(data,4,0))
 geo.setAttribute('character',new T.InterleavedBufferAttribute(data,4,4))
 const mat=new T.ShaderMaterial({
   defines:detail?{SPRAYS:1}:{},
   uniforms:{...T.UniformsUtils.clone(T.UniformsLib.fog),leaves:{value:texture},clock:{value:0}},
   fog:true,vertexShader:vertex,fragmentShader:fragment
 })
 const mesh=new T.Mesh(geo,mat)
 mesh.name=detail?'Crown terminals':'Canopy'
 mesh.frustumCulled=false
 mesh.renderOrder=detail?4:3
 geo.instanceCount=0
 function push(x,y,z,r,id,a,b,tint){
   if(geo.instanceCount===capacity)return
   const k=geo.instanceCount++*8,p=data.array
   p[k]=x;p[k+1]=y;p[k+2]=z;p[k+3]=r
   p[k+4]=id;p[k+5]=a;p[k+6]=b;p[k+7]=tint
 }
 return {mesh,geo,mat,data,push}
}
// Each dormant terminal is attached to a branch lobe. Finer buds grow in
// gradually with projected size, before the root impostor reaches full mip.
const sprays=Array.from({length:24},(_,k)=>{
 const rng=random(331+k),tips=random(715+k),twigs=[],buds=[]
 for(let i=0;i<21;i++){
   const y=1-2*(i+.5)/21,a=i*2.39996+k,b=Math.sqrt(1-y*y)
   const x=Math.cos(a)*b,z=Math.sin(a)*b,r=.68+.11*rng()
   const key=clamp(.43+.67*(x*SUN.x+y*SUN.y+z*SUN.z))
   const d=.21+.145*rng()
   twigs.push([x*r,y*r*.92,z*r,d,key,Math.floor(rng()*499)])
   for(let n=0;n<3;n++){
     const t=r+d*.45,u=tips()*.26-.13,v=tips()*.26-.13,w=tips()*.26-.13
     buds.push([x*t+u,y*t*.91+v,z*t+w,d*(.32+tips()*.23),clamp(key+.1+u-.5*w),Math.floor(tips()*641)])
   }
 }
 return twigs.concat(buds)
})
export async function createCanopy(scene,quality='high'){
 const texture=await new T.TextureLoader().loadAsync(import.meta.env.BASE_URL+'assets/canopy/jade.webp')
 const crowns=[],cells=[],patches=[],group=new T.Group(),bounds=new T.Sphere(),frustum=new T.Frustum(),matrix=new T.Matrix4()
 group.name='Cloud forest';scene.add(group)
 const levels=quality==='high'?20:quality==='medium'?14:0
 let detail,main
 const shadow=islandShadows(scene,quality)
 let source=null,lightCasters,rebake=false
 function restored(){rebake=true}
 function bakeShadows(renderer,casters){
   if(renderer!==source){
     source?.domElement.removeEventListener('webglcontextrestored',restored)
     source=renderer
     source.domElement.addEventListener('webglcontextrestored',restored)
   }
   lightCasters=casters;rebake=false
   return shadow.bake(renderer,main?.mesh,detail?.mesh,casters)
 }
 function add(x,y,z,r,seed=crowns.length,sun=1){
   if(main)throw new Error('Call add() on the canopy before finish()')
   if(!(r>0))return
   const id=Math.floor((1+hash(Math.round(seed*731),Math.round(x*13+z*29)))*8191)
   const tint=clamp(.45+.29*noise(x*.047,z*.047)+.29*hash(id,431))
   crowns.push({x,y,z,r,id,tint,sun,u:0,v:0,zl:0,lit0:1,lit1:1})
 }
 function patch(parent,points) {
   const trees=points.map(([x,y,z,r],i)=>{
     const id=Math.floor((1+hash(638+i,Math.round(x*13+z*29)))*8191)
     return {x,y,z,r,id,tint:clamp(.45+.29*noise(x*.047,z*.047)+.29*hash(id,431)),
       sun:1,u:0,v:0,zl:0,lit0:1,lit1:1}
   })
   bakeLight(trees)
   const layer=batch(texture,trees.length,false,quality==='low')
   const tips=batch(texture,trees.length*7,true,false)
   for(const c of trees) {
     layer.push(c.x,c.y,c.z,c.r,c.id,c.lit0,c.lit1,c.tint)
     if(!levels)continue
     for(const [x,y,z,r,light,id] of sprays[c.id%24].slice(0,7)){
       tips.push(c.x+x*c.r,c.y+y*c.r,c.z+z*c.r,c.r*r,c.id+id,c.lit0*light,c.lit1*light,c.tint)
     }
   }
   parent.add(layer.mesh,tips.mesh)
   return {update({time}){tips.mat.uniforms.clock.value=time}}
 }
 function finish(){
   if(main)return
   bakeLight(crowns)
   // One immutable buffer covers the shadows of every island. Render its
   // contiguous spatial cells with independent bounds. A blind bend no
   // longer sends the entire forest behind the player through vertex setup.
   const shards=new Map()
   for(const c of crowns){
     const key=Math.floor(c.x/223)+Math.floor(c.y/176)*1024+Math.floor(c.z/221)*65536
     if(!shards.has(key))shards.set(key,[])
     shards.get(key).push(c)
   }
   main=batch(texture,crowns.length,false,quality==='low')
   for(const patch of shards.values()){
     const start=main.geo.instanceCount
     const box=new T.Box3(),at=new T.Vector3()
     let margin=0
     patch.sort((a,b)=>b.z-a.z)
     for(const c of patch){
       main.push(c.x,c.y,c.z,c.r,c.id,c.lit0,c.lit1,c.tint)
       box.expandByPoint(at.set(c.x,c.y,c.z))
       margin=Math.max(margin,c.r*1.9)
     }
     const local=new T.InstancedBufferGeometry()
     local.setAttribute('position',main.geo.getAttribute('position'))
     local.setIndex(main.geo.index)
     const data=new T.InstancedInterleavedBuffer(main.data.array.subarray(start*8,8*main.geo.instanceCount),8)
     local.setAttribute('crown',new T.InterleavedBufferAttribute(data,4,0))
     local.setAttribute('character',new T.InterleavedBufferAttribute(data,4,4))
     local.instanceCount=patch.length
     local.boundingSphere=box.getBoundingSphere(new T.Sphere())
     local.boundingSphere.radius+=margin
     local.boundingBox=box.expandByScalar(margin)
     const mesh=new T.Mesh(local,main.mat)
     mesh.name='Canopy '+start;mesh.renderOrder=3
     patches.push(mesh);group.add(mesh)
   }
   if(levels){
     detail=batch(texture,quality==='high'?30000:15000,true,false);group.add(detail.mesh)
     // Bound groups of static crowns once rather than testing each distant
     // island for extra leaf geometry on every frame.
     const chunks=new Map(),size=56
     for(const c of crowns){
       const x=Math.floor(c.x/size),y=Math.floor(c.y/size),z=Math.floor(c.z/size)
       const key=x+1024*y+1048576*z
       let item=chunks.get(key)
       if(!item){
         item={center:new T.Vector3((x+.5)*size,(y+.5)*size,(z+.5)*size),radius:0,reach:0,list:[]}
         cells.push(item);chunks.set(key,item)
       }
       const d=item.center.distanceTo(c)
       item.radius=Math.max(item.radius,d+c.r*1.3)
       item.reach=Math.max(item.reach,d+c.r*levels)
       item.list.push(c)
     }
   }
   crowns.length=0
 }
 function update({time=0,camera}){
   if(rebake)bakeShadows(source,lightCasters)
   camera.updateMatrixWorld()
   frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
   // Tall, thin patches along the coast have large bounding spheres.
   // Reject cells entirely outside any plane using their tighter AABBs.
   for(const patch of patches)patch.visible=frustum.intersectsBox(patch.geometry.boundingBox)
   if(!detail)return
   detail.mat.uniforms.clock.value=time;detail.geo.instanceCount=0
   const p=camera.position
   for(const cell of cells){
     if(cell.center.distanceToSquared(p)>cell.reach*cell.reach||!frustum.intersectsSphere(cell))continue
     for(const c of cell.list){
       const d2=(c.x-p.x)**2+(c.y-p.y)**2+(c.z-p.z)**2
       if(d2>(c.r*levels)**2)continue
       bounds.center.set(c.x,c.y,c.z);bounds.radius=c.r*1.3
       if(!frustum.intersectsSphere(bounds))continue
       const ratio=Math.sqrt(d2)/c.r
       const fade=smooth(levels,levels*.42,ratio)
       const buds=quality==='high'?smooth(9,4.5,ratio):0
       const parts=sprays[c.id%24]
       const total=buds>.01?parts.length:21
       for(let j=0;j<total;j++){
         const spray=parts[j]
         const x=spray[0],y=spray[1],z=spray[2]
         const fac=spray[4],r=c.r*spray[3]*(j<21?fade:buds)
         if(r<.003*c.r)continue
         const l=c.lit0+(c.lit1-c.lit0)*(.5+y*.6)
         detail.push(c.x+x*c.r,c.y+y*c.r,c.z+z*c.r,r,c.id+spray[5],l*fac,l*(.3+.7*fac),c.tint)
       }
     }
   }
   detail.mesh.visible=detail.geo.instanceCount>0
   if(detail.mesh.visible){
     detail.data.clearUpdateRanges();detail.data.addUpdateRange(0,detail.geo.instanceCount*8)
     detail.data.needsUpdate=true
   }
 }
 function dispose(){
   source?.domElement.removeEventListener('webglcontextrestored',restored)
   source=null;lightCasters=undefined
   group.removeFromParent()
   for(const mesh of patches)mesh.geometry.dispose()
   for(const layer of [main,detail])if(layer){layer.geo.dispose();layer.mat.dispose()}
   shadow.dispose();texture.dispose()
 }
 return {add,patch,finish,update,shade:shadow.shade,shadeCockpit:shadow.shadeCockpit,bakeShadows,coastal:shadow.coastal,dispose,group,get count(){return main?.geo.instanceCount??crowns.length}}
}
