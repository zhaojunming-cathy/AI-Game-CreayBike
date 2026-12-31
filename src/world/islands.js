import * as T from 'three'
import {clamp,lerp,smooth,noise,random,TAU,bell} from '../math.js'
import {outerEdge} from './land.js'
import {baseY,section,crossHeight,trackX,widthAt,ground} from './course.js'
import {StoneBatch,stoneMaterial} from './stone.js'

// Height above the surf, not above the local trail. A few distinctive groups
// sit between the path and the low, broken skyline of the volcanic shelf.
// x, s, top elevation, X and Z semiaxes, growth, fall heading, width
const landmarks=[
 [-255,258,90,32,39,.5],[-153,315,107,15,20,1],[-183,329,66,17,13,.62],
 [-98,239,52,9,16,.66],[-148,198,42,9,10,.42],[-114,358,117,20,25,1],
 [-110,470,232,27,29,1],[-132,478,155,16,22,.84],[-96,494,296,17,23,.92],
 [-595,1184,281,120,74,.82,.62,11],[-668,1197,280,107,81,.84],[-425,1218,293,111,76,.95],
 [-265,1126,348,73,65,.98],[-340,1168,337,79,86,.8],[-504,1238,291,132,123,1],
 [-638,442,257,155,104,.88,.64,22],[-476,533,223,64,67,.82],
 [129,331,104,11,13,.78],[186,302,103,18,13,.69],[250,380,121,13,18,.72],[231,405,37,21,13,.8],
 [152,402,143,22,33,.89],[246,478,192,40,46,.98,-.34,8],[298,593,287,42,58,.86],
 [361,702,182,32,49,.96],[298,697,268,14,18,.89],[320,679,161,41,52,.63],
 [207,667,259,43,45,.98],[79,274,71,14,11,.72],[94,362,169,15,17,.95],
 [-27,561,300,17.5,28,.91],[-28,554,270,14,17,.86],[-32,576,243,18,27,1],
 [-183,871,276,71,84,.93,.88,13],[-62,891,222,24,44,.98],[-203,930,280,105,91,1],
 [158,873,302,58,77,.94,-.9,15],[205,813,311,84,67,.83],[183,1005,223,28,48,.72],
 [-207,1100,191,76,72,.98],[-138,1160,214,31,63,1,.64,10],[79,1093,165,35,46,.87],
 [148,1150,203,73,50,.68],[-223,1279,130,35,42,.66],[-91,1379,155,27,42,.96],
 [187,1371,223,88,51,.97,-.86,12],[122,1423,147,48,31,.93],
 [-182,1540,133,93,54,.77,.86,12],[-96,1634,108,41,34,.85],[75,1620,77,17,23,.9],
 [130,1692,99,31,51,.82],[-75,1801,76,25,24,.8],[207,1829,120,73,78,.92],
 [-136,2050,140,35,56,.87],[67,1985,163,30,29,.76],
 [-203,551,91,15,18,.97],[-274,590,45,17,14,.76],[-172,689,134,14,17,.73],
 [-378,608,45,13,15,.92],[-322,738,74,10,13,.61]
]
// x, s, arch elevation at the top, half span, cross-section radius, depth
const portals=[[-146,902,388,61,16,32],[59,754,342,77,19,40],[368,1190,293,124,35,79],
 [-324,1290,347,155,45,106],[5,1251,241,104,14,24],[-32,1977,156,99,16,41],
 [453,1697,227,135,24,52],[-396,2018,254,135,26,63]]

const {sin,cos,abs,pow}=Math
// Distant shelves erode into individual coves and crumpled spurs, not flat caps.
// Successive radial rings use the same world-space elevation field. The crest
// can move off the centre and the final ring is the actual coastline polygon.
function horizonIsland(batch,shore,grove,rng,data,id,detail){
 const x=data[0],z=-data[1],h=data[2],rx=data[3],rz=data[4]
 const res=Math.round(29*detail),rings=Math.round(13*detail)
 const first=batch.pos.length/3,bay=[],seed=1894+id*.73
 const slope=rng()*.48,lean=rng()-.5
 function terrain(u,v){
   let n=.26*noise(u*1.6+seed,v*1.35)+.168*noise(u*3,v*3.2+seed)
   n+=.069*noise(u*7.1,v*6.7+seed)+.028*noise(u*16+seed,v*18+seed)
   const height=h*(.85+.22*u*lean-v*slope*.64+n)
   return {height,n}
 }
 const core=batch.vert(x,terrain(0,0).height,z,.82,.44,.28,1)
 for(let i=0;i<res;i++){
   const a=TAU*i/res,c=cos(a),t=sin(a)
   const f=1+.39*noise(seed+c*2.3,t*2.4)+.21*noise(c*6.4,t*5.1+seed)
   for(let j=0;j<rings;j++){
     const q=(j+1)/rings,u=q*f*c,v=q*f*t
     const {height,n}=terrain(u,v)
     const cover=1-smooth(.31+.38*lean+.089*noise(c*2,t*3+seed),1.003,q)
     const posX=x+rx*u,posZ=z+rz*v,y=lerp(-5,height,cover)
     const k=batch.vert(posX,y,posZ,.69+n*.35,.31+.34*noise(u*5,v*5+seed),.36,1)
     if(j===rings-1)bay.push({x:posX,z:posZ})
     if(i>0&&j>0)batch.quad(k-rings-1,k-1,k-rings,k)
     if(i>0&&!j)batch.ix.push(core,k,k-rings)
   }
 }
 for(let j=1;j<rings;j++){
   const a=first+1+(res-1)*rings+j-1,b=first+j
   batch.quad(a,b,a+1,b+1)
 }
 batch.ix.push(core,first+1,first+1+(res-1)*rings)
 shore.addContour(bay,h*.73)
}
function peak(batch,shore,grove,falls,rng,data,id,far,detail){
 if(far)return horizonIsland(batch,shore,grove,rng,data,id,detail)
 // Most peaks have six numbers. Only waterfalls have the final pair.
 // WebKit in standalone mode can throw while destructuring these mixed
 // lengths in this hot loop. Read the fixed positions without an iterator.
 const x=data[0],s=data[1],h=data[2],rx=data[3],rz=data[4],z=-s
 const life=data[5],fallHeading=data[6],fallWidth=data[7]
 const major=Math.max(rx,rz)>23
 const res=Math.round((major?64:35)*detail),offset=rng()*310
 const drift=rng()*2-1, slope=rng()*.128-.044
 const peakColor=rng(),shoreline=[],footprint=(rx+rz)*.5,creeper=random(id*379+293104)
 // Slender stacks erode along one bedding plane. Keep the waterfall
 // launch surfaces fixed, and preserve the coastline at the base of each stack.
 const erode=fallWidth?0:smooth(1.9,5.1,h/footprint)*smooth(69,40,footprint)
 const strike=id*2.41, summit=.5+.5*sin(id*4.63)
 const levels=[-.035,.036,.092,.21,.37,.52,.64,.72,.79,.84,.9,.946,.98,1,1.013,1.029,1.038]
 const first=batch.pos.length/3
 let bx=0,by=0,bz=0,bestD=-1e5
 const fallDir=fallWidth?[sin(fallHeading),cos(fallHeading)]:null
 for(let i=0;i<res;i++){
   const a=TAU*i/res,c=cos(a),t=sin(a)
   const crag=noise(c*2.2+offset,t*2.2+7)
   const flutes=noise(c*9.7-offset,t*10.3)
   const broad=.96+.18*crag+.096*flutes+.084*noise(4.2*c,4.2*t+offset)
   const l=life*(.45+.55*noise(c*4+offset,t*4))+.29*flutes
   const topWarp=fallWidth?1:1.89+erode*(1.45+summit)
   const windward=cos(a-strike)
   const taper=.19+.15*summit+.139*windward+.14*crag
   const fracture=.47+.192*windward+.122*crag
   const maxY=h+Math.min(h*.85,footprint*2.14)*(-.022+.061*crag+.03*flutes+slope*(.88*c-.38*t))*topWarp
   let previous=0
   for(let j=0;j<levels.length;j++){
    const v=levels[j],capT=clamp((v-1)/.04)
    const top=j===levels.length-1
    const cut=noise(c*4.8+v*1.74+offset,t*5.3-v*3.15)
    const pit=noise(16*v+offset,c*8.1+t*4.1)
    const foot=1-smooth(.0,.27,v)
    const scar=noise(c*22+v*.71,t*21+offset)
    const shoulder=.14*smooth(.57,.66,v)*(1-smooth(.66,.71,v))*clamp(.54+crag)
    const breakline=bell(v,fracture,.113+.051*crag)
    const spur=clamp(.59+.97*flutes+.64*crag+.55*windward)
    const profile=1+erode*smooth(.034,.22,v)*(
       .24*smooth(.68,.25,v)+(.15*cut+.12*pit+.086*flutes)
       +(.27*spur-.11)*breakline+.17*spur*smooth(.82,.25,v)
       -taper*smooth(.45,1.,v))
    const scale=profile*(1.04+.36*foot-.17*smooth(.24,.86,v)+.116*cut+.046*pit+.055*flutes+(.066*scar+shoulder)*smooth(.07,.21,v))*broad*(1-pow(capT,.74)*.94)
    const shift=(.14*sin(8*v+strike)+.097*sin(4*v-strike))*erode*smooth(.04,.4,v)*smooth(1.045,.91,v)
    const u=x+rx*(c*scale+drift*.18*v+shift*cos(strike)),w=z+rz*(t*scale-.147*drift*v+shift*sin(strike))
    const y=top?h+footprint*.034:v<1?maxY*v+Math.min(5,h*.02)*(pit*.45+cut):
      lerp(maxY,h+footprint*.038,capT)+Math.min(5,h*.02)*(pit*.45+cut)*(1-capT)
    const acl=clamp(.55+.23*flutes+.22*cut+.18*pit+.19*v-.28*foot+.16*scar,.24,1)
    const moss=-.11+.38*l+.57*smooth(.67,.996,v)*life+.81*bell(v,.57+.17*drift,.061)*life*clamp(cut+.52)+.16*cut+.15*scar
    const ind=batch.vert(u,y,w,acl,moss,peakColor)
    if(j===0)shoreline.push({x:u,z:w})
    if(i&&j)batch.quad(previous-levels.length,previous,ind-levels.length,ind,true)
    previous=ind
    if(v===1){
      if(fallWidth){
        let dx=u-x,dz=w-z
        let dot=(dx*fallDir[0]+dz*fallDir[1])/Math.hypot(dx,dz)
        if(dot>bestD){bestD=dot;bx=u;by=y;bz=w}
      }
    }
    if(j&&v<1.037&&rng()<(v>.965?.96:.032)*life*(l+.95)){
      let r=Math.min(footprint*.225,.82+footprint*.048)*(rng()+.54)
      if(v<.94)r*=.68
      let lit=v>.996?1:clamp(c*.82-t*.38+.24,.16,1)
      if(v>.965||l>.5){
        grove.add(u,y+.11*r,w,r,id*1300+j+149*i,lit)
        if(v>=.98&&v<1.02&&major)grove.add(u+r*.61,y-r*.47,w+r*.78,r*.86,id*1379+j*5+53*i,lit)
        if(v<.985){
          grove.add(u+.46*r,y-.84*r,w+.31*r,.73*r,id*1500+j+97*i,lit)
          grove.add(u+.32*r,y-1.53*r,w+.23*r,.44*r,id*1800+j+64*i,lit)
        }
      }
    }
   }
 }
 // Root a subset of hanging plants directly on edges of the triangulated
 // cliff. The irregular chains run from the lip to the first wet ledges.
 if(s<1520&&h>82&&life>.62){
   const n=levels.length
   for(let i=0;i<res;i++){
     const a=TAU*i/res,dx=cos(a),dz=sin(a)
     const growth=noise(dx*5+id,dz*5)
     if(growth<-.14||creeper()>.43*life||fallWidth&&dx*fallDir[0]+dz*fallDir[1]>.92)continue
     const k=first+i*n,base=Math.min(2.85,footprint*.032+.54)*(.73+.66*creeper())
     const length=clamp(h*(.046+.133*creeper()**2)*(.97+growth),5,47)
     const lit=clamp(dx*.8-dz*.41+.25,.28,1)
     let j=12
     const top=batch.pos[(k+j)*3+1],bottom=top-length
     for(let b=0,y=top;y>bottom&&b<19;b++){
       while(j>1&&batch.pos[(k+j-1)*3+1]>y)j--
       const p=3*(k+j),v=batch.pos
       const t=clamp((v[p+1]-y)/Math.max(.1,v[p+1]-v[p-2]))
       const r=base*(.78+.56*creeper())*(.28+.82*smooth(0,.89,(y-bottom)/length))
       const x=lerp(v[p],v[p-3],t)+r*(.31*dx+.33*(creeper()-.5))
       const z=lerp(v[p+2],v[p-1],t)+r*(.31*dz+.33*(creeper()-.5))
       grove.add(x,y,z,r,id*2609+i*52+b,lit)
       y-=Math.max(.51,r*(.72+creeper()*.55))
     }
   }
 }
 for(let j=1;j<levels.length;j++){
   let a=first+(res-1)*levels.length+j-1,b=first+j-1
   batch.quad(a,b,a+1,b+1,true)
 }
 const crown=batch.vert(x+rx*.18*drift,h+footprint*.034,z-rz*.147*drift,1,.84,peakColor)
 for(let i=0;i<res;i++)batch.ix.push(crown,first+((i+1)%res+1)*levels.length-1,first+(i+1)*levels.length-1)
 shore.addContour(shoreline,h)
 if(fallWidth){
    const p={x:bx,y:by+.32,z:bz,width:fallWidth,angle:fallHeading,seed:id,runout:Math.max(.22*h,footprint*.62)}
    falls.push(p);shore.addFall(p)
 }
}

function arch(batch,shore,grove,rng,info,id,detail){
 const x=info[0],s=info[1],h=info[2],rx=info[3],r=info[4],depth=info[5]
 const n=Math.floor(78*detail),m=Math.floor(19*detail);
 const first=batch.pos.length/3
 // The continuous underside joins the waterline on both sides.
 for(let i=0;i<=n;i++){
   const t=i/n, a=Math.PI*t,k=sin(a)
   const bridge=smooth(.69,.97,k)
   const u=x+rx*cos(a)+noise(t*9,id)*r*(.55-.32*bridge)+Math.sin(t*Math.PI*3.6)*r*.46
   const y=-10+(h-r+10)*pow(Math.max(k,0),.56)+noise(t*7,id+1)*r*(.89-.62*bridge)+noise(t*21,id)*r*(.23-.14*bridge)
   const z=-s+depth*(.56*sin(a*2)+.21*noise(id*9,t*4))
   // Use a continuous radial frame on the inner rim. A Frenet frame on
   // a tall ellipse can cross itself where radius exceeds local curvature.
   const angle=a+.193*sin(2*a)
   const rimX=cos(angle),rimY=sin(angle)
   const foot=1-clamp(k*1.34),rad=r*(1+1.74*foot+.29*noise(t*17,id)+.17*noise(t*9,id-1))
   const ring=[]
   for(let j=0;j<m;j++){
     const b=TAU*j/m
     const rough=noise(id*9+cos(b)*4+t*6,sin(b)*4+t*4)
     const under=bridge*smooth(0,1,-cos(b))
     const gouge=noise(t*57+cos(b)*4,id+sin(b)*4)
     const q=(1+(.21*rough+.125*noise(t*13+cos(b)*8,id+sin(b)*7)+.152*gouge*bridge)*(1-.22*under))*lerp(1,r/rad,.36*under)
     const ix=u+rad*q*rimX*cos(b),iy=y+rad*q*rimY*cos(b)*(1+.37*smooth(.27,.99,-cos(b))),iz=z+depth*q*sin(b)
     ring.push({x:ix,z:iz})
     let ao=clamp(.66+cos(b)*.22+rough*.22+gouge*.11,.29,1)
     batch.vert(ix,iy,iz,ao,.1+.32*cos(b)+rough*.28+gouge*.23,.7,1)
     if(i>0&&i<n&&cos(b)>.18){
       const growth=noise(t*11,cos(b)*3.4+id)+.38*noise(t*17,sin(b)*5+id)
       if(growth>.03&&rng()<.82){
         const r=(rng()*3.47+1.78)*(.77+.43*growth)
         grove.add(ix,iy,iz,r,id*123+i*m+j)
         grove.add(ix+2.64*(rng()-.5),iy-r*.74,iz+r*.38,r*.87,id*321+i*m+j)
         grove.add(ix-2.78*(rng()-.5),iy-r*1.21,iz-r*.47,r*.68,id*431+i*m+j)
       }
     }
   }
   if(i===0||i===n)shore.addContour(ring,h*.63)
   if(i)for(let j=0;j<m;j++){
     const a=first+(i-1)*m+j,b=first+(i-1)*m+(j+1)%m
     batch.quad(a,b,a+m,b+m,true)
   }
 }
}


// The broken shoulder of the western divide extends beyond the rideable
// saddle. A convex grass cap joins a recessed, basalt waterline. It has no
// wheel line and never overlaps the cycling corridor.
function westernSpur(batch,shore,grove,detail){
 const rng=random(784351),base=batch.pos.length/3
 const rows=Math.round(86*detail)
 const samples=[-12,-4,-1.9,-1.32,-1.1,-.9,-.73,-.56,-.4,-.26,-.12,0,.12,.26,.4,.56,.73,.9,1.1,1.32,1.9,4,12]
 const n=samples.length,near=[],far=[]
 for(let i=0;i<=rows;i++){
   const t=i/rows,x=-100+94*t
   const summit=280+30*sin(t*2.45)+42*bell(t,.61,.29)+41*bell(t,.985,.208)+2.45*noise(t*7,3)+1.16*noise(t*18,7)
   const line=392-40*t+12*sin(t*3.55)+2.8*noise(t*6,2)
   const w=(17+4*noise(t*4,1)+5*sin(2*t))*(.095+.905*smooth(0,.145,t))
   for(let j=0;j<n;j++){
      const v=samples[j],q=abs(v),f=smooth(1.1,4,q)
      const split=noise(x*.21,v*.84)
      const r=noise(x*.08,v*.56)
      const spread=v/(1+Math.max(0,q-1.17)*.863)
      const u=x+split*2*smooth(.4,1.2,q)
      const s=line+spread*(w+2*r)+Math.sign(v)*f*(r*6+split*3)
      const cut=q<1.9?q*q*(8.4+2*r)+q*(3.4+2*split):q<4?51+r*12:q===4?167+split*35:summit+11
      const y=summit-cut-220*(1-smooth(.03,.135,t))
      const k=batch.vert(u,y,-s,.78+.08*r+.13*split,.25+.36*r+.53*smooth(2.4,.27,q),.29+split*.14,2+smooth(1.15,.64,q)*smooth(.105,.2,t))
      if(j===0)near.push({x:u,z:-s})
      if(j===n-1)far.push({x:u,z:-s})
      if(i&&j)batch.quad(k-n-1,k-1,k-n,k)
      if(q>.33&&q<1.4&&rng()<.28+.2*r+.17*split+.16*bell(t,.18,.33)){
        const size=(1.18+rng()*2.51)*smooth(.3,.83,q)
        grove.add(u,y+.25*size,-s,size,283104+k)
        if(q>.56)grove.add(u,y-1.04*size,-s+size*.44,size*.88,78511+k)
      }
   }
 }
 for(const i of [0,rows]){
   const idx=base+n*i
   for(let j=2;j<n;j++){
     if(i===0)batch.ix.push(idx,idx+j-1,idx+j)
     else batch.ix.push(idx,idx+j,idx+j-1)
   }
 }
 shore.addContour(near.concat(far.reverse()),350)
}

function walls(batch,shore,grove,rng,detail){
 const coast=[]
 for(const side of [-1,1]){
   let rim=[],n=0
   // The waterline remains fixed for the surf mask. Between it and the
   // cycling surface use discontinuous, near-vertical basalt ribs. Stagger
   // the bands in height so they read as ledges, not rings around a cone.
   const levels=[0,.012,.029,.055,.086,.125,.17,.22,.27,.33,.4,.48,.55,.62,.71,.8,.88,.94,1.04]
   const shrubs=random(side*554193+17081),spacing=detail>.9?1.5:3
   let start=batch.pos.length/3
   for(let s=-48;s<=1872;s+=spacing){
     const top=outerEdge(s,side),center=trackX(s)
     // Grow a rocky skirt through the edge so coarse and fine tiles overlap.
     const wallWidth=Math.abs(top.x-center)
     const spine=noise(.051*s,side*14),rib=noise(.23*s,side*23)
     const shelf=.24+.16*spine+.03*rib
     const shingle=clamp(.46+noise(.117*s,side*7.33))
     const growth=noise(.106*s,side*5-11)+.3*spine
     let prev
     for(let j=0;j<levels.length;j++){
       const v=levels[j], strata=noise(s*.032,side*5+v*2.5)
       const rough=noise(s*.148,v*6+side*2.3)
       const fissure=noise(s*.384+v*3,side*53+v*4.1)
       const lip=smooth(0,.092,v)*(1-smooth(.81,1.04,v))
       const ledge=shingle*bell(v,shelf,.058)
       const fold=lerp(0,.012*noise(.023*s,v*6.7+side*3),lip)
       const protrusion=lip*(3*rib+3.2*spine+1.7*fissure+ledge*7+1.7*noise(13*v,s*.116))
       const y=lerp(top.y+1,-6,v+fold)
       const x=center+side*(wallWidth-1.42+(4+strata*7+3*rough+v*14)*smooth(.0,.14,v)+protrusion)
       const light=clamp(.57+.21*strata+.18*rough+.14*fissure+.14*rib+.15*ledge,.18,1)
       const life=clamp(.055+.405*(1-v)**2+.23*growth+.14*rough+.26*ledge,.005,1)
       batch.vert(x,y,-s,light,life,.34+.18*rib+.19*spine)
       // Anchors follow the actual triangulated vertical edge. The clumps
       // are shaded with, and cast shadows onto, the same stone surface.
       if(prev&&y>6&&v<.64&&growth>-.37&&shrubs()<(.135+growth*.22+.38*ledge)*spacing*detail**2){
         const extent=clamp((.32+life)*(.032+shrubs()*.073)*top.y,2,27)
         let fall=shrubs()*.67
         while(fall<extent&&fall<prev.y-y){
           const q=fall/(prev.y-y),r=(.63+shrubs()**1.3*2.44)*(1.16-.69*fall/extent)
           const px=lerp(prev.x,x,q)+r*side*(.06+.29*shrubs())
           grove.add(px,prev.y-fall,-s+(shrubs()-.5)*r*.8,r,998714+n*239+j*47+Math.round(fall*13),clamp(light+.17*side,.15,1))
           fall+=r*(.78+.55*shrubs())
         }
       }
       prev={x,y}
       if(j===levels.length-1)rim.push({x,z:-s})
       if(n&&j){
         const k=start+n*levels.length+j
         batch.quad(k-levels.length-1,k-1,k-levels.length,k,side>0)
       }
     }
     n++
   }
   coast.push(...(side===-1?rim:rim.reverse()))
   // The forest grows up the flanks inside damp gullies. The broken
   // margins taper into the hillside, with adjacent roots sharing a canopy.
   const edgeRand=random(3748+side*56)
   for(let s=45;s<1618;s+=1.17/detail){
     const p=section(s),rank=noise(s*.055,side*5+18)+.38*noise(s*.15,side+7)
     if(rank<.066)continue
     const edge=2.39-.77*smooth(.04,.87,rank)+.13*noise(s*.41,side)
     const breadth=Math.min(1.21,p.w*.215)
     for(let q=edge,k=0;q<2.93&&k<8;k++){
       const a=section(s+.68*(edgeRand()-.5))
       const u=a.w*side*(q+.07*(edgeRand()-.5))
       const r=(1.45+.81*edgeRand())*breadth*(.43+.57*smooth(edge-.09,edge+.5,q))
       grove.add(a.x+u,crossHeight(a,u)-r*.07,-a.s,r,10443+s*34+k,side<0?.77:.98)
       q+=.58*r/a.w
     }
   }
   // Forest shoulders, tight at the edge of a cliff and patchy on a meadow bank.
   for(let s=-25;s<1840;s+=1.05/detail){
     const p=section(s)
     for(let k=0;k<5;k++){
       let q=1.93+k*.395+rng()*.48+.51*noise(s*.015,side+31)+.38*smooth(43,138,s)*smooth(608,485,s)
       let u=p.w*side*q
       const a=noise(s*.041,side*5+q*.74)
       if(a<-.59||(q<1.62&&a<.22))continue
       const r=(.86+rng()**1.33*3.01)*clamp(p.w*.25,.8,1.6)
       const y=crossHeight(p,u)
       if(y<1)continue
       grove.add(p.x+u,y+r*.08,-s+rng()*1.8,r,Math.round(100*s+k*3+side+4406))
     }
   }
 }
 shore.addContour(coast,(x,z)=>baseY(-z))
}

export function makeIslands(scene,maps,quality,shore,forest){
 // Cull any crown whose envelope overlaps the cycling corridor, including a jump.
 const grove={add(x,y,z,r,seed,sun=1){
   const s=-z
   if(s>-12&&s<1635){
     const lateral=x-trackX(s),w=widthAt(s)
     if(Math.abs(lateral)<r*1.55+w*1.16){
       let missing=Math.max(0,Math.abs(lateral)-w*1.08)
       let above=Math.max(0,ground(s,lateral*.7)-y)
       r=Math.min(r,Math.hypot(missing,above)*.74)
       if(r<.42)return
     }
   }
   forest.add(x,y,z,r,seed,sun)
 }}
 const rng=random(1494),detail=quality==='low'?.59:quality==='medium'?.8:1
 const mat=stoneMaterial(maps),batches=new Map(),falls=[]
 // A depth-only partition keeps offscreen islands on both sides of the
 // archipelago alive. Keep each tower intact, but group by coast and depth.
 function batchAt(x,s){
   const id=Math.floor(s/330)*64+Math.floor((x+120)/375)
   if(!batches.has(id))batches.set(id,new StoneBatch())
   return batches.get(id)
 }
 const all=landmarks.slice()
 // Flanking sea stacks and fragments of lower shelf. Leave open channels of water.
 for(let i=0;i<115;i++){
   const s=230+rng()*1940, dir=rng()<.56?-1:1
   const gap=164+Math.pow(rng(),1.06)*757
   const x=trackX(Math.min(s,1600))+gap*dir
   const r=6+rng()**1.87*Math.min(76,gap*.29)
   const h=(.13+rng()*.47)*Math.max(123,baseY(Math.min(s,1350))*(.87+gap*.00048))
   // Leave the lower channel visible below the western escarpment.
   const inChannel=x<-94&&x>-745&&s<1070
   // Slender spires still need a buttress when seen edge-on across the bay.
   const footprint=Math.max(r,h*.098)
   all.push([inChannel?x-591:x,s,h,footprint,Math.max(h*.09,footprint*(.74+rng())),rng()*.64+.34])
 }
 for(let i=0;i<128;i++){
   const side=rng()<.5?-1:1
   let x,s
   if(i<87){s=rng()*2800+140;x=side*(770+rng()*1040)}
   else{s=rng()*832+2180;x=(rng()-.5)*2800}
   const h=38+145*rng()**1.65+24*cos(.005*s)
   const size=x>0&&s<2000?.51:.61
   const rx=(71+rng()*136)*size,rz=(85+rng()*185)*size
   if(x>0&&s<2030&&i%6!==1)continue
   all.push([x+(x>0?1:-1)*(i<87?184:75),s,Math.min(h,Math.min(rx,rz)*1.38),rx,rz,.41])
 }
 all.forEach((p,i)=>peak(batchAt(p[0],p[1]),shore,grove,falls,random(73892+i*361),p,i+7,i>=landmarks.length+115,detail))
 const pillars=[[-194,275,99,19,27,.95],[-134,367,213,25,27,.96],[58,534,387,19,22,.96],[48,528,241,17,39,.95],
  [-135,458,160,17,32,.86],[237,569,166,21,28,.87],[-458,652,189,41,48,.84],
  [-363,729,206,49,56,.87],[-478,441,147,33,38,.94],[-210,332,84,17,24,.86]]
 pillars.forEach((p,i)=>peak(batchAt(p[0],p[1]),shore,grove,falls,random(61891+i*367),p,i+404,false,detail))
 westernSpur(batchAt(-60,368),shore,grove,detail)
 portals.forEach((p,i)=>arch(batchAt(p[0],p[1]),shore,grove,random(9954+i*197),p,i+18,detail))
 batches.set('rim',new StoneBatch())
 walls(batches.get('rim'),shore,grove,rng,detail)
 const cliffs=[],clip=new T.Frustum(),vp=new T.Matrix4()
 for(const [key,b] of batches){
   const mesh=new T.Mesh(b.geometry(),mat)
   mesh.geometry.computeBoundingBox()
   mesh.name='Tidal karst '+key;scene.add(mesh);cliffs.push(mesh)
 }
 function update({camera}){
   clip.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
   for(const m of cliffs)m.visible=clip.intersectsBox(m.geometry.boundingBox)
 }
 return {falls,update}
}
