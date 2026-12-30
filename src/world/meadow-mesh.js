import * as T from 'three'
import {random,TAU} from '../math.js'

// Each instance has its own root, size and heading. A tuft is an open fan
// of tapered ribbons, flower heads have separate petals, anthers and stems.
class Plant {
  p=[];n=[];c=[];index=[]
  point(x,y,z,nx,ny,nz,color,intensity=1){
    let i=this.p.length/3;this.p.push(x,y,z)
    let norm=Math.hypot(nx,ny,nz)||1
    this.n.push(nx/norm,ny/norm,nz/norm)
    this.c.push(color[0]*intensity,color[1]*intensity,color[2]*intensity)
    return i
  }
  face(a,b,c){this.index.push(a,b,c)}
  quad(a,b,c,d){this.index.push(a,b,c,b,d,c)}
  leaf(x,y,z,a,h,reach,w,pigment,blade=true){
    const dx=Math.cos(a),dz=Math.sin(a),r=reach*.337
    const i=this.point(x+w*dz,y,z-w*dx,dx,.36,dz,pigment,.14)
    this.point(x-w*dz,y,z+w*dx,dx,.37,dz,pigment,.27)
    const mid=blade?.61:.5,l=blade?.65:1.73
    this.point(x+dx*r+w*l*dz,y+h*mid,z+dz*r-w*l*dx,dx*.7,.59,dz*.7,pigment,.68)
    this.point(x+dx*r-w*l*dz,y+h*mid,z+dz*r+w*l*dx,dx*.5,.79,dz*.5,pigment,.85)
    this.point(x+dx*reach,y+h,z+dz*reach,dx*.68,.92,dz*.68,pigment,1.53)
    this.quad(i,i+1,i+2,i+3);this.face(i+2,i+3,i+4)
  }
  stalk(x,y,z,bx,by,bz,r,col){
    const i=this.p.length/3
    for(let j=0;j<3;j++){
      const a=j*TAU/3,dx=Math.cos(a),dz=Math.sin(a)
      this.point(x+r*dx,y,z+r*dz,dx,.3,dz,col,.34)
      this.point(bx+r*.68*dx,by,bz+r*.68*dz,dx,.3,dz,col)
    }
    this.quad(i,i+1,i+2,i+3);this.quad(i+2,i+3,i+4,i+5);this.quad(i+4,i+5,i,i+1)
  }
  daisy(x,y,z,r,pigment,count,seed,tilt){
    const heart=[.97,.46,.028]
    const i=this.point(x,y+.27*r,z,.19,.95,0,heart)
    for(let j=0;j<count;j++){
      const a=seed+j*TAU/count,dx=Math.cos(a),dz=Math.sin(a)
      this.point(x+dx*.29*r,y+.13*r+dx*tilt*.29*r,z+dz*.29*r,dx,.87,dz,heart,1.32)
    }
    for(let j=0;j<count;j++){
      const a=seed+(j+.5)*TAU/count,dx=Math.cos(a),dz=Math.sin(a)
      const u=i+1+j,v=i+1+(j+1)%count
      this.face(i,u,v)
      const w=r*2.8/count,l=r*(1+.09*Math.sin(j*17+seed))
      const h=y+r*(.21+.19*Math.sin(j*7.4)+tilt*dx)
      const t=this.point(x+dx*l+dz*w,h,z+dz*l-dx*w,dx*.54-tilt,.62,dz*.42,pigment,1.15)
      this.point(x+dx*l-dz*w,h+.15*r,z+dz*l+dx*w,dx*.53-tilt,1,dz*.57,pigment,1.42)
      this.point(x+dx*r*.58,y+r*(.16+tilt*dx*.58),z+dz*r*.58,dx*.12,.95,dz*.12,pigment,.79)
      this.face(u,v,t+2);this.face(u,t,t+2);this.face(t,t+1,t+2);this.face(t+1,v,t+2)
    }
  }
  buffer(){
    const g=new T.InstancedBufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(this.p,3))
    g.setAttribute('normal',new T.Float32BufferAttribute(this.n,3))
    g.setAttribute('color',new T.Float32BufferAttribute(this.c,3))
    g.setIndex(this.index)
    return g
  }
}
const leaf=[.108,.225,.033],stalk=[.197,.294,.045],ivory=[.98,.916,.68]
export function specimen(kind){
  const b=new Plant(),rand=random(395+kind*79)
  if(kind===0||kind===1){
    const n=kind===1?5:9
    for(let j=0;j<n;j++){
      const a=j*2.39996+rand()*.41,l=rand()*.087
      const h=.125+rand()*.236
      const tone=rand(),col=[.097+.101*tone,.193+.097*tone,.018+.027*tone]
      b.leaf(Math.cos(a)*l,-.013,Math.sin(a)*l,a,h,.038+rand()*.188,kind===1?.016:.007+rand()*.006,col)
    }
  }else if(kind===2){
    for(let i=0;i<3;i++){
      const x=.077*Math.cos(i*2.15),z=.092*Math.sin(i*2.15),h=.345+rand()*.164
      b.stalk(0,0,0,x,h,z,.0055,stalk)
      b.leaf(x*.19,h*.16,z*.19,i*2.29,.15,.124,.011,leaf,false)
      b.daisy(x,h,z,i===1?.054:.037,[1,.043+.107*rand(),.046],6,i,.77*Math.sin(i*3.94))
    }
  }else if(kind===3){
    // A branched umbel, separate cream petals and golden centres.
    b.stalk(0,-.01,0,.049,.38,.01,.0056,stalk)
    for(let i=0;i<5;i++){
      const a=i*2.4,l=i*.023,x=.049+l*Math.cos(a),z=.01+l*Math.sin(a),h=.47-.18*l+.02*rand()
      b.stalk(.039,.327,0,x,h,z,.0029,stalk)
      b.daisy(x,h,z,.028,ivory,5,a,rand()-.46)
    }
    b.leaf(0,.08,0,1,.18,.11,.013,leaf,false)
    b.leaf(.02,.16,0,4,.133,.17,.012,leaf,false)
  }else if(kind===4){
    b.stalk(0,-.01,0,-.065,.56,0,.0054,stalk)
    for(let i=0;i<14;i++){
      const a=i*2.4,dx=Math.cos(a),dz=Math.sin(a),h=.321+.017*i,r=.032-.0012*i
      const col=[.135+i*.021,.186+i*.017,.77]
      if(i<4)b.leaf(0,.037,0,a,.169,.13,.014,leaf,false)
      const x=-h*.115,z=0
      let k=b.point(x,h,z,0,1,0,col,.73)
      b.point(x+dx*r+dz*r*.48,h+r*.3,z+dz*r-dx*r*.48,dx,.8,dz,col,1.2)
      b.point(x+dx*r-dz*r*.48,h+r*.3,z+dz*r+dx*r*.48,dx,.7,dz,col)
      b.point(x+dx*r*1.55,h+r*1.31,z+dz*r*1.55,dx,.3,dz,col,1.63)
      b.quad(k,k+1,k+2,k+3)
    }
  }else if(kind===5){
    // Dry glumes on a bent stem.
    for(let i=0;i<4;i++){
      const a=i*2.4,x=.121*Math.cos(a),z=.121*Math.sin(a),h=.32+.244*rand()
      b.stalk(0,-.01,0,x,h,z,.0032,stalk)
      for(let k=0;k<4;k++)b.leaf(x,h-.018, z,a+k*2.4,.105+rand()*.06,.02+rand()*.04,.0052,[.64,.501,.187],false)
    }
  }else if(kind===6){
    for(let i=0;i<9;i++){
      const a=i*2.4,h=rand()*.18+.18
      b.leaf(0,-.03,0,a,h,.185+rand()*.148,.0212,[.063+.045*rand(),.181,.025],false)
    }
  }
  return b.buffer()
}
