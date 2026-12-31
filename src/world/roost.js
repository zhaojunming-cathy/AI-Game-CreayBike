import * as T from 'three'
import {clamp,random,lerp,smooth} from '../math.js'
import {ground,trackX,trailOffset,currentCourse} from './course.js'

// Short-lived straw, grit and a translucent powder component. Each emission
// owns its launch point in the world and keeps travelling after the wheel lifts.
export function createRoost(scene,quality){
 const capacity=quality==='high'?96:quality==='medium'?58:32
 const array=new Float32Array(capacity*8)
 const attr=new T.InstancedInterleavedBuffer(array,8).setUsage(T.DynamicDrawUsage)
 const geo=new T.InstancedBufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3))
 geo.setIndex([0,1,2,0,2,3])
 geo.setAttribute('speck',new T.InterleavedBufferAttribute(attr,4,0))
 geo.setAttribute('trailData',new T.InterleavedBufferAttribute(attr,4,4))
 const mat=new T.ShaderMaterial({
   uniforms:{region:{value:0}},
   vertexShader:`
    attribute vec4 speck,trailData;
    varying vec3 style;
    varying vec2 vCorner;
    void main(){
      vec4 view=modelViewMatrix*vec4(speck.xyz,1.);
      vec2 corner=position.xy;
      float a=trailData.x;
      style=trailData.yzw;
      vCorner=corner;
      corner.x*=style.x<.5?1.18:style.x<1.5?.24:.63;
      corner=mat2(cos(a),sin(a),-sin(a),cos(a))*corner;
      view.xy+=corner*speck.w;
      gl_Position=projectionMatrix*view;
    }`,
   fragmentShader:`
    uniform float region;
    varying vec3 style;
    varying vec2 vCorner;
    void main(){
      float r=dot(vCorner,vCorner);
      float edge=(1.-smoothstep(.21,1.,r));
      vec3 color;
      float alpha;
      if(style.x<.5){
        color=vec3(.38,.24,.083)*style.y;
        alpha=style.z*pow(max(0.,1.-r),2.);
      }else{
        color=(style.x<1.5?vec3(.22,.31,.038):vec3(.061,.043,.018))*style.y;
        alpha=style.z*edge;
      }
      if(region>2.5){
        color=vec3(.58,.73,.88)*style.y;
        alpha*=style.x<.5?2.1:.73;
      }else if(region>1.5){
        color=mix(vec3(.59,.29,.106),vec3(.29,.102,.037),step(.5,style.x))*style.y;
        alpha*=style.x<.5?1.45:.87;
      }
      gl_FragColor=vec4(color,alpha);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
   transparent:true,depthWrite:false
 })
 const mesh=new T.Mesh(geo,mat)
 mesh.renderOrder=5;mesh.frustumCulled=false;mesh.name='Rear tyre debris'
 scene.add(mesh)
 const grains=Array.from({length:capacity},()=>({life:0,born:-5}))
 const wheel=new T.Vector3(),last=new T.Vector3()
 let clock=-1,index=0,amount=0,wasAir=false,rand=random(5129)
 function update({time,s,dt,lead,camera,visible=true}){
   if(!visible){mesh.visible=false;clock=-1;return}
   mat.uniforms.region.value=currentCourse.route.world
   const x=Math.sin(lead.heading),z=-Math.cos(lead.heading)
   wheel.set(lead.x-.61*x,lead.y-.61*Math.sin(lead.pitch),lead.z-.61*z)
   const d=last.distanceTo(wheel)
   if(clock<0||time<clock||time-clock>.23||d>7){
     for(const g of grains)g.life=0
     amount=0;index=0;rand=random(5129)
     last.copy(wheel);wasAir=false;clock=time
   }
   const speed=smooth(3,21,lead.speed)
   const contact=lead.air<.054
   if(contact&&dt>0&&time>clock&&!currentCourse.bridgeAt(-wheel.z)){
     const landing=wasAir?16:0
     amount+=(speed*d*5.1+landing)*capacity/96
     const count=Math.floor(amount)
     amount-=count
     for(let k=0;k<count;k++){
       const t=wasAir?.91:(k+rand())/count
       const px=lerp(last.x,wheel.x,t)+.032*(rand()-.5)
       const pz=lerp(last.z,wheel.z,t)
       const py=ground(-pz,px-trackX(-pz))+.025
       const grass=Math.abs(px-trackX(-pz)-trailOffset(-pz))>.203
       const type=rand()<(grass?.14:.30)?0:grass&&rand()<.74?1:2
       const side=(rand()-.5)*(type===0?.9:2.45)
       const back=(.66+rand())*(type===0?1.2:2.96)
       const g=grains[index++%capacity]
       g.x=px;g.y=py;g.z=pz
       g.vx=-z*side-back*x;g.vz=x*side-back*z
       g.vy=type?.81+rand()*1.86:.71+rand()*.91
       g.gravity=type?12.3:4.1
       g.size=type===0?.072+rand()*.06:type===1?.012+.021*rand():.006+.013*rand()
       g.spin=rand()*32-16;g.angle=rand()*6.28;g.kind=type
       g.tone=.75+rand()*.93;g.opacity=type?.84:(landing?.16:.097)
       g.life=type?.16+rand()*.29:.28+rand()*.19
       g.born=time-dt*(1-t)
     }
   }
   last.copy(wheel);wasAir=!contact;clock=time
   let n=0
   for(const g of grains){
     const age=time-g.born
     if(age<0||age>=g.life)continue
     const z=g.z+g.vz*age,near=(camera?.position.z??-s)-z
     if(near<.75)continue
     const x=g.x+g.vx*age,y=g.y+age*(g.vy-.5*g.gravity*age)
     const t=age/g.life,alpha=g.opacity*(1-smooth(.36,1,t))*smooth(.75,2.31,near)
     const i=8*n++
     array[i]=x;array[i+1]=y;array[i+2]=z;array[i+3]=g.size*(g.kind?1:1+2.94*t)
     array[i+4]=g.angle+age*g.spin;array[i+5]=g.kind;array[i+6]=g.tone;array[i+7]=alpha
   }
   mesh.visible=n>0;geo.instanceCount=n
   if(n){
     attr.clearUpdateRanges();attr.addUpdateRange(0,n*8);attr.needsUpdate=true
   }
 }
 return {update}
}
