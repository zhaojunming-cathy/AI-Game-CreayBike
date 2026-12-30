// Procedural leaf clouds. Rasterise isolated sprays at 2x supersampling, derive
// a per-leaf ambient visibility field, and pack projected normals / AO / coverage.
// No photographic sources or game/video assets are used by this baker.
import sharp from 'sharp'
import { mkdir } from 'node:fs/promises'
import { random, TAU } from '../src/math.js'
const N=256, P=N*2, output=Buffer.alloc((4*N)**2*4)
const sqrt=Math.sqrt
function direction(rng){
 const z=rng()*2-1,a=rng()*TAU,t=sqrt(1-z*z)
 return [Math.cos(a)*t,Math.sin(a)*t,z]
}
function normalize(x,y,z){const r=1/(sqrt(x*x+y*y+z*z)||1);return [x*r,y*r,z*r]}
function tile(k){
 const rng=random(77771+k*223)
 const depth=new Float32Array(P*P).fill(-1e5)
 const tone=new Float32Array(P*P), nx=new Float32Array(P*P),ny=new Float32Array(P*P)
 const open= k%4===1, sprays= k>=12, bushy= k%4===3
 // Layered branch terminals. Logical radius is ~0.86 of a tile.
 function leaf(x,y,z,l,angle,n,ao,tip=false){
  let cx=x*(P*.5)+P*.5,cy=y*(P*.5)+P*.5
  let rx=Math.max(.91,l*P*.5),ry=rx*(.26+.47*rng()), ca=Math.cos(angle),sa=Math.sin(angle)
  let lz=(rng()-.47)*.015,z2=(rng()-.5)*.01
  let shade=(.76+.43*rng())*(tip?1.05:1)
  for(let j=Math.max(0,Math.floor(cy-rx));j<Math.min(P,cy+rx);j++)for(let i=Math.max(0,Math.floor(cx-rx));i<Math.min(P,cx+rx);i++){
   const dx=i-cx,dy=j-cy
   const u=(ca*dx+sa*dy)/rx, v=(-sa*dx+ca*dy)/ry, q=u*u+v*v*(1+.86*Math.abs(u))
   if(q>=1)continue
   const p=j*P+i,h=z+lz*u+z2*v-.003*q
   if(depth[p]>=h)continue
   depth[p]=h;nx[p]=n[0]+ca*u*.08-sa*v*.17;ny[p]=n[1]+sa*u*.08+ca*v*.17
   tone[p]=ao*shade*(1.05-.08*q)
  }
 }
 function sprig(x,y,z,r,ex,ey,ez,value){
  const count=Math.floor((sprays?55:33)*(open?.87:1))
  let stem=rng()*TAU
  for(let i=0;i<count;i++){
   const [a,b,c]=direction(rng),scale=r*(.4+.62*rng()),dr=rng()
   const lx=x+a*scale,ly=y+b*scale,lz=z+c*scale
   if(lx*lx+ly*ly>.967)continue
   const [dx,dy,dz]=normalize(lx+ex*.59+a*.40,ly+ey*.59+b*.40,lz+ez*.59+c*.4)
   const n=normalize(dx+.73*(rng()-.5),dy+.73*(rng()-.5),dz+.73*(rng()-.5))
   const angle=stem*.38+Math.atan2(ey+b,ex+a)+.56*(rng()-.5)
   const size=(sprays?.034:.016)*(.6+.95*dr)*(bushy?1.12:1)
   leaf(lx,ly,lz,size,angle,n,value*(.84+.16*(lx*dx+ly*dy+lz*dz)),dr>.8)
  }
 }
 function limb(x,y,z,r,tone){
  const count=sprays?21:48
  for(let j=0;j<count;j++){
   const [a,b,c]=direction(rng),l=(.35+.64*rng())*r
   const p=x+a*l,q=y+b*l,w=z+c*l
   if(p*p+q*q>.87)continue
   const [u,v,s]=normalize(a+.46*x,b+.46*y,c+.46*z)
   const rr=r*(.22+.23*rng())
   sprig(p,q,w,rr,u,v,s,tone*(.77+.28*rng()))
  }
 }
 const clusters= sprays?12:19+(bushy?7:0),phase=rng()*TAU
 for(let i=0;i<clusters;i++){
   // Fibonacci points avoid a preference for one side of the crown.
   const y=1-2*(i+.5)/clusters,a=i*2.39996+phase,b=sqrt(1-y*y)
   const d=(sprays?.49:.522)+.10*rng(),r=(sprays?.34:.285)*(.81+.4*rng())*(open?.89:1)
   limb(Math.cos(a)*b*d,y*d,Math.sin(a)*b*d,r,.85+.2*rng())
 }
 for(let i=0;i<(sprays?5:10);i++){
   const [a,b,c]=direction(rng)
   limb(a*.32,b*.32,c*.32,.34,.70+.22*rng())
 }
 // Contact darkening derived from the nearest depth on each ray. Wide and
 // short kernels model shadow between leaf clusters and between sprays.
 const offsets=[]
 for(let j=0;j<32;j++){
   const r=P*.004*Math.pow(33,j/32)
   offsets.push([Math.round(Math.cos(2.4*j)*r),Math.round(Math.sin(2.4*j)*r),1/(.027+2*r/P)])
 }
 const baseX=(k&3)*N,baseY=(k>>2)*N
 for(let y=0;y<N;y++)for(let x=0;x<N;x++){
  let count=0,red=0,green=0,blue=0
  for(let j=y*2;j<y*2+2;j++)for(let i=x*2;i<x*2+2;i++){
   const p=j*P+i,z=depth[p]
   if(z<-1)continue
   let acc=0
   for(const [a,b,r] of offsets) {
     const e=i+a,f=j+b
     if(e<0||f<0||e>=P||f>=P)continue
     const delta=depth[e+P*f]-z
     if(delta>0)acc+=Math.min(1,delta*r)
   }
   const occ=Math.exp(-1.20*acc/offsets.length)
   let u=nx[p],v=ny[p],l=Math.max(.99,sqrt(u*u+v*v))
   red+=.5+.5*u/l;green+=.5+.5*v/l
   blue+=Math.min(1,occ*tone[p]*.97);count++
  }
  const p=((baseY+N-y-1)*N*4+(baseX+x))*4
  // Associated data lets ordinary anisotropic filtering and mipmaps recover
  // an unbiased normal at ragged leaf edges.
  output[p]=Math.round(red*63.75);output[p+1]=Math.round(green*63.75)
  output[p+2]=Math.round(blue*63.75);output[p+3]=Math.round(count*63.75)
 }
}
for(let i=0;i<16;i++)tile(i)
await mkdir('public/assets/canopy',{recursive:true})
await sharp(output,{raw:{width:N*4,height:N*4,channels:4}})
 .webp({quality:92,alphaQuality:92,effort:5,smartSubsample:true})
 .toFile('public/assets/canopy/jade.webp')
