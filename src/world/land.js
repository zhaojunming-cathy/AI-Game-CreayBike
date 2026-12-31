import * as T from 'three'
import {section,crossHeight,trailWidth,rockData,currentCourse} from './course.js'
import {surfaceTypes} from './trail-model.js'
import {terrainMaterial} from './surfaces.js'
import {clamp,noise,smooth} from '../math.js'

const half=[0,.05,.1,.155,.22,.29,.38,.48,.59,.71,.85,1,1.16,1.34,1.53,1.72,1.94,2.17,2.41,2.66,2.91,3.17,3.4,3.6]
export const fractions=[...half.slice(1).reverse().map(x=>-x),...half]
const chunkSize=48;
export const ridgeEnd=length=>Math.ceil((length+260)/chunkSize)*chunkSize
export function outerEdge(s,side){
 const p=section(s),u=p.w*side*3.6;
 return {x:p.x+u,y:crossHeight(p,u),z:-s}
}
// Within an LOD all ridge sections have identical, immutable topology.
// Reuse one typed index buffer instead of rebuilding a list for every section.
const topology=new Map()
function indexFor(rows){
 if(topology.has(rows))return topology.get(rows)
 const w=fractions.length
 const indices=new Uint16Array(rows*(w-1)*6)
 let j=0
 for(let row=1;row<=rows;row++)for(let i=1;i<w;i++){
   const k=row*w+i,a=k-w-1,b=a+1,c=k-1
   indices[j++]=a;indices[j++]=b;indices[j++]=c
   indices[j++]=b;indices[j++]=k;indices[j++]=c
 }
 const attr=new T.BufferAttribute(indices,1)
 topology.set(rows,attr)
 return attr
}
function* ridgeGeometry(start,rows){
 const verts=new Float32Array((rows+1)*fractions.length*3)
 const attrs=new Float32Array((rows+1)*fractions.length*4)
 const details=new Float32Array((rows+1)*fractions.length*3)
 let k=0
 const rocks=rockData.filter(o=>o.s>start-4&&o.s<start+chunkSize+4)
 for(let row=0;row<=rows;row++){
  if(row>0&&row%12===0)yield
  const s=start+row*chunkSize/rows,p=section(s),w=trailWidth(s)
  for(let i=0;i<fractions.length;i++,k++){
    const q=fractions[i],u=q*p.w
    const x=p.x+u,y=crossHeight(p,u)
    const ravine=p.bridge?Math.min(52,(p.bridge.end-p.bridge.start)*.68)*
      smooth(0,9,s-p.bridge.start)*smooth(0,9,p.bridge.end-s)*smooth(3.6,2.5,Math.abs(q)):0
    verts[3*k]=x;verts[3*k+1]=y-ravine;verts[3*k+2]=-s
    let ao=1-.43*smooth(1.18,3.6,Math.abs(q));
    for(let j=0;j<rocks.length;j++){
      const o=rocks[j],d2=((o.x-x)**2+(s-o.s)**2)/(o.r*o.r)
      if(d2<5)ao*=1-.78*Math.exp(-d2*.77)
    }
    attrs[4*k]=u-p.trail;attrs[4*k+1]=w;attrs[4*k+2]=Math.abs(q);attrs[4*k+3]=ao
    details[3*k]=surfaceTypes.indexOf(currentCourse.surfaceAt(s,u))
    details[3*k+1]=p.split??0
    details[3*k+2]=u
  }
 }
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.BufferAttribute(verts,3));geo.setAttribute('ridge',new T.BufferAttribute(attrs,4))
 geo.setAttribute('road',new T.BufferAttribute(details,3))
 geo.setIndex(indexFor(rows))
 yield
 geo.computeVertexNormals()
 // Shared tile borders have the same derivative for every LOD.
 const normal=geo.getAttribute('normal'),dir=new T.Vector3(),fwd=new T.Vector3()
 for(const row of [0,rows]){
   const s=start+row*chunkSize, a=section(s-.36), b=section(s+.36)
   for(let j=0;j<fractions.length;j++){
     let q=fractions[j],k=row*fractions.length+j
     const prev=3*(k-(j>0)),next=3*(k+(j<fractions.length-1))
     dir.set(verts[next]-verts[prev],verts[next+1]-verts[prev+1],0)
     fwd.set(b.x-a.x+q*(b.w-a.w),crossHeight(b,q*b.w)-crossHeight(a,q*a.w),-.72)
     dir.cross(fwd).normalize();normal.setXYZ(k,dir.x,dir.y,dir.z)
   }
 }
 geo.computeBoundingSphere()
 return geo
}
function complete(generator){
 let part
 do{part=generator.next()}while(!part.done)
 return part.value
}
export function makeRidge(scene,maps,quality){
 const material=terrainMaterial(maps),tiles=[]
 const count=ridgeEnd(currentCourse.route.length)/chunkSize
 for(let i=-1;i<count;i++){
  const start=i*chunkSize,mesh=new T.Mesh(complete(ridgeGeometry(start,16)),material)
  mesh.receiveShadow=true;mesh.name='Watershed '+start;scene.add(mesh)
  tiles.push({start,mesh,coarse:mesh.geometry,fine:null,job:null})
 }
 function update({s}){
   for(const t of tiles){
     const ahead=t.start-s, near=ahead<111&&ahead>-78;
     t.mesh.visible=ahead>=-96
     // Start refining the next visible tile one whole section in advance.
     // First load, recovery and discontinuous jumps still draw the correct LOD.
     if(!t.fine&&ahead<111+chunkSize&&ahead>-78){
       t.job??=ridgeGeometry(t.start,quality==='low'?80:144)
       if(near)t.fine=complete(t.job)
       else{
         const result=t.job.next()
         if(result.done)t.fine=result.value
       }
       if(t.fine)t.job=null
     }
     t.mesh.geometry=near?t.fine:t.coarse
   }
 }
 function dispose(){
   for (const tile of tiles) {
     tile.coarse.dispose()
     tile.fine?.dispose()
   }
 }
 update({s:currentCourse.START});return {update,dispose}
}
