import * as T from 'three'
export const SUN=new T.Vector3(.82,.55,-.42).normalize()
export const HAZE=0x8ca5af
export function lights(scene,quality='high',shadow=true){
 const sun=new T.DirectionalLight(0xffebc7,3.5)
 scene.add(new T.HemisphereLight(0xd9edff,0x85936a,1.65),sun,sun.target)
 sun.castShadow=shadow;
 if(shadow){
   const resolution=quality==='high'?2048:quality==='medium'?1024:768
   sun.shadow.mapSize.set(resolution,resolution)
   const camera=sun.shadow.camera
   Object.assign(camera,{top:17,bottom:-17,left:-17,right:17,near:1,far:106})
   camera.updateProjectionMatrix();sun.shadow.bias=-.00017;sun.shadow.normalBias=.009
   sun.shadow.radius=1.5
 }
 const right=new T.Vector3().crossVectors(new T.Vector3(0,1,0),SUN).normalize(),up=new T.Vector3().crossVectors(SUN,right)
 const snap=a=>{const r=sun.shadow.mapSize.x/34;return Math.round(a*r)/r-a}
 function update(x=0,y=0,z=0){
   const target=sun.target.position.set(x,y,z)
   if(shadow){target.addScaledVector(right,snap(target.dot(right)));target.addScaledVector(up,snap(target.dot(up)))}
   sun.position.copy(target).addScaledVector(SUN,62)
 }
 update()
 return {sun,update}
}
