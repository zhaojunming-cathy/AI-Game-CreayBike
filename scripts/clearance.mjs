import {makeIslands} from '../src/world/islands.js'
import {ground,widthAt,trackX,FINISH} from '../src/world/course.js'
import * as T from 'three'
let failures=0;
for(const quality of ['high','medium','low']){
 const scene=new T.Scene(),blocked=[],crowns=[]
 makeIslands(scene,{},quality,{addContour(){},addFall(){}},{add(x,y,z,r){
   const s=-z,u=x-trackX(s);
   if(s<0||s>FINISH||Math.abs(u)>widthAt(s)+r*1.4)return
   const gap=Math.hypot(Math.max(0,Math.abs(u)-.75*widthAt(s)),Math.max(0,ground(s,u*.7)-y))
   if(gap<r*1.02)crowns.push([s,u,y,r,gap])
 }})
 const v=new T.Vector3(),tri=new T.Triangle(),closest=new T.Vector3(),groups={}
 const points=Array.from({length:FINISH*2+1},(_,i)=>{
  const s=i/2
  return {x:trackX(s),y:ground(s),z:-s,w:widthAt(s)}
 })
 let minimum=Infinity,where=0
 for(const m of scene.children){
  const g=m.geometry,a=g.attributes.position,ix=g.index.array
  for(let i=0;i<ix.length;i+=3){
   tri.setFromAttributeAndIndices(a,ix[i],ix[i+1],ix[i+2]);
   const {a:p,b:q,c:r}=tri
   if(Math.min(p.x,q.x,r.x)>198||Math.max(p.x,q.x,r.x)<-65)continue
   let lo=Math.max(0,Math.floor(-2*Math.max(p.z,q.z,r.z))-12),hi=Math.min(points.length-1,Math.ceil(-2*Math.min(p.z,q.z,r.z))+12)
   const minX=Math.min(p.x,q.x,r.x),maxX=Math.max(p.x,q.x,r.x),y=Math.max(p.y,q.y,r.y)
   for(let j=lo;j<=hi;j++){
    const c=points[j];if(minX>c.x+20||maxX<c.x-20||y<c.y-6)continue
    v.set(c.x,c.y+1.7,c.z);tri.closestPointToPoint(v,closest)
    const d=v.distanceTo(closest);
    if(d<minimum){minimum=d;where=-c.z}
    if(Math.abs(v.x-closest.x)<c.w+1&&Math.abs(v.z-closest.z)<1&&closest.y>c.y-1.5&&closest.y<c.y+6){
      const key=Math.floor(-c.z/5)*5;groups[key]=Math.min(groups[key]||100,d)
    }
   }
  }
 }
 console.log(quality, 'closest',minimum.toFixed(2),where,'m; blocked zones',groups,'crown clipping',crowns.length)
 if(Object.keys(groups).length||crowns.length)failures++
}
if(failures)process.exitCode=1
