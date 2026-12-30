import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {gateData} from '../sim/race.js'
import {FINISH,dx,trackX,ground} from './course.js'
import {clamp,smooth,ease} from '../math.js'

function flagFabric(){
 const m=new T.ShaderMaterial({
  side:T.DoubleSide,fog:true,
  uniforms:{...T.UniformsUtils.clone(T.UniformsLib.fog),clock:{value:0},progress:{value:0}},
  vertexShader:`
    uniform float clock;
    varying vec2 flagUv;
    attribute vec3 detail;
    varying vec3 meta;
    varying float windlight;
    #include <fog_pars_vertex>
    void main(){
      flagUv=uv;meta=detail;
      vec3 p=position;
      float wave=p.y*6.+uv.x*4.-clock*5.6+p.x*.35;
      float breeze=sin(wave)*.041+.017*sin(wave*1.715+clock*.7);
      p.z+=uv.x*breeze;
      p.y+=.026*uv.x*sin(wave-.9);
      windlight=.84+.11*cos(wave)+.04*sin(wave*2.4);
      vec4 mvPosition=modelViewMatrix*vec4(p,1.);
      gl_Position=projectionMatrix*mvPosition;
      #include <fog_vertex>
    }`,
  fragmentShader:`
    uniform float progress;
    varying vec2 flagUv;
    varying vec3 meta;
    varying float windlight;
    #include <fog_pars_fragment>
    void main(){
      vec2 p=flagUv;
      if(p.y<.086*(1.-abs(p.x*2.-1.)))discard;
      vec3 ivory=vec3(.96,.88,.64);
      vec3 orange=vec3(1.24,.165,.018);
      vec3 navy=vec3(.012,.031,.041);
      vec3 pigment=progress>meta.x?vec3(.19,.73,.29):orange;
      if(meta.z>0.){
        pigment=mod(floor(p.x*4.)+floor(p.y*12.),2.)<1.?ivory:navy;
        if(p.y>.84||p.y<.14)pigment=orange;
      }else{
        if(p.y>.93||p.y<.172)pigment=navy;
        float a=p.y*4.2-2.33;
        if(abs(a)<1.&&abs(abs(a)-.5*(p.x+.32))<.185)pigment=ivory;
        if(p.y>.84)pigment=ivory;
      }
      gl_FragColor=vec4(pigment*windlight,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      #include <fog_fragment>
    }`
 })
 return m
}
export function gates(scene,grove){
 const hardware=new T.MeshStandardMaterial({vertexColors:true,metalness:.33,roughness:.63}),fabric=flagFabric(),parts=[]
 const seams=[],attrs=[],index=[],uv=[],hinges=[]
 let points=0
 const allGates=[...gateData,{s:FINISH,u:0,radius:3.96}]
 for(let k=0;k<allGates.length;k++){
   const {s,u,radius}=allGates[k],last=s===FINISH
   const height=last?4.4:1.86
   for(const side of [-1,1]){
     const offset=u+side*radius
     const x=trackX(s)+offset,y=ground(s,offset),z=-s
     const start=points,cloth=seams.length/3
     function post(r,h,base,color){
        let g=new T.CylinderGeometry(.88*r,r,h,8,1)
        g.translate(x,y+h*.5+base,z)
        points+=g.attributes.position.count
        let c=new T.Color(color),a=Array.from({length:g.attributes.position.count},()=>[c.r,c.g,c.b]).flat()
        g.setAttribute('color',new T.Float32BufferAttribute(a,3));parts.push(g)
     }
     post(last?.067:.034,height+.22,-.21,0x2c3639)
     post(last?.073:.045,.28,.21,0xf26832)
     post(last?.066:.04,.087,.54,0xffe7b5)
     post(last?.068:.042,.055,height-.028,0xf8efd8)
     const n=5,m=16
     for(let i=0;i<=n;i++)for(let j=0;j<=m;j++){
       const t=i/n,b=j/m,w=(last?.85:.372)*t,hh=last?3.68:1.13
       const point=seams.length/3
       seams.push(x+side*w,y+height-.035+hh*(b-1)-t*.036,z-.062*t-.041*side*dx(s))
       uv.push(t,b);attrs.push(s,side,last?1:0)
       if(i&&j)index.push(point-m-2,point-m-1,point-1,point-1,point-m-1,point)
     }
     hinges.push({start,end:points,cloth,tail:seams.length/3,side,s,x,y,z,height,slope:dx(s),angle:0})
   }
 }
 const posts=new T.Mesh(mergeGeometries(parts),hardware);posts.name='Gate posts'
 posts.castShadow=posts.receiveShadow=true;scene.add(posts);grove.shade(hardware)
 for(const g of parts)g.dispose()
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(seams,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setAttribute('detail',new T.Float32BufferAttribute(attrs,3))
 g.setIndex(index)
 const pennants=new T.Mesh(g,fabric);pennants.name='Course pennants';pennants.castShadow=true;scene.add(pennants)
 // Slalom poles hinge at the ground, with the fabric and its shadow attached.
 // Rotating the affected vertex ranges preserves a single batch for all posts.
 const rod=posts.geometry.getAttribute('position'),rodN=posts.geometry.getAttribute('normal'),flag=g.getAttribute('position')
 const source=rod.clone(),restN=rodN.clone(),sails=flag.clone()
 const point=new T.Vector3(),base=new T.Vector3(),hinge=new T.Quaternion(),axis=new T.Vector3()
 function tilt(self){
   const {start,end,cloth,tail,x,y,z,slope,angle}=self
   base.set(x,y,z)
   axis.set(-1,0,-slope).normalize()
   hinge.setFromAxisAngle(axis,angle)
   for(let i=start;i<end;i++){
     point.fromBufferAttribute(source,i).sub(base).applyQuaternion(hinge).add(base)
     rod.setXYZ(i,point.x,point.y,point.z)
     point.fromBufferAttribute(restN,i).applyQuaternion(hinge)
     rodN.setXYZ(i,point.x,point.y,point.z)
   }
   for(let i=cloth;i<tail;i++){
     point.fromBufferAttribute(sails,i).sub(base).applyQuaternion(hinge).add(base)
     flag.setXYZ(i,point.x,point.y,point.z)
   }
   rod.needsUpdate=rodN.needsUpdate=flag.needsUpdate=true
 }
 function deflection(bracket,position){
   const run=bracket.s+position.z
   if(run>3.75||run<-2.4)return 0
   const side=(position.x+bracket.slope*run-bracket.x)*bracket.side
   const across=Math.abs(side-clamp(side,0,bracket.height<2?.382:.87))/Math.hypot(1,bracket.slope)
   const force=smooth(1.12,.45,across)*smooth(3.72,.9,run)*smooth(-2.35,-.35,run)
   return force*1.41
 }
 function update({s,time,camera,lead,dt}){
   fabric.uniforms.clock.value=time;fabric.uniforms.progress.value=s
   for(const h of hinges){
     if(Math.abs(h.s-s)>40&&h.angle===0)continue
     const contact=Math.max(deflection(h,camera.position),deflection(h,lead))
     let angle=dt>0&&Math.abs(h.s-s)<40?Math.max(contact,ease(h.angle,contact,9,dt)):contact
     if(angle<.001)angle=0
     if(h.angle===angle)continue
     h.angle=angle;tilt(h)
   }
 }
 return {update}
}
