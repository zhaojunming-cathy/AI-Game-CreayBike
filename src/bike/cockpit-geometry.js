// Original cockpit assets in millimetres. x right, y up, z towards rider.
// Batch surfaces per moving assembly instead of submitting each fastener.
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import handAsset from './cockpit-hand.bin?url&inline'

const V = (a) => new T.Vector3(...a)
const Y = new T.Vector3(0,1,0)
const ID = new T.Matrix4()
const SURF = {
  paint:[0x182532,.37,.44], carbon:[0x22303e,.31,.28], shadow:[0x0a0e10,.75,.08],
  seal:[0x14181c,.76,.02], rubber:[0x222527,.82,.05], knob:[0x242a2b,.84,.05],
  brake:[0x4b5a66,.27,.59], machined:[0x79848c,.3,.7], steel:[0xa2afb3,.23,.84],
  clamp:[0x3c4b59,.33,.54], gold:[0xb8762a,.27,.7], blue:[0x1d64ac,.29,.64],
  ink:[0x9eb6bf,.53,.23], white:[0xd6e0df,.48,.26], cable:[0x111719,.44,.12],
  ceramic:[0x142932,.38,.4], red:[0xc63220,.44,.43], nail:[0x48525b,.26,.72],
}

class Batch {
  constructor() {
    this.p=[]; this.n=[]; this.c=[]; this.s=[]; this.i=[]
    this.frame=ID
    this.flex=0
  }

  add(g, surface) {
    const [hex,r,m] = SURF[surface]
    const c = new T.Color(hex)
    const base = this.p.length/3
    const inv = this.frame.determinant() < 0
    if (this.frame !== ID) g.applyMatrix4(this.frame)
    const { position:p, normal:n } = g.attributes
    for (let j=0; j<p.count; j++) {
      this.p.push(p.getX(j),p.getY(j),p.getZ(j))
      this.n.push(n.getX(j),n.getY(j),n.getZ(j))
      this.c.push(c.r,c.g,c.b)
      this.s.push(r,m,this.flex)
    }
    const index = g.index?.array
    const size = index ? index.length : p.count
    for (let j=0;j<size;j+=3) {
      const a=(index? index[j] : j)+base
      const b=(index? index[j+1] : j+1)+base
      const d=(index? index[j+2] : j+2)+base
      this.i.push(a, inv?d:b, inv?b:d)
    }
  }

  rod(from,to,r,s,r2=r,sides=12,open=false) {
    const a=V(from), b=V(to)
    const dir = b.clone().sub(a)
    const g = new T.CylinderGeometry(r2,r,dir.length(),sides,1,open)
    const center = a.lerp(b,.5)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(Y,dir.normalize()))
    this.add(g.translate(...center.toArray()),s)
  }

  box(at,size,r,s,rot) {
    const g = r ? new RoundedBoxGeometry(...size,1,r) : new T.BoxGeometry(...size)
    if (rot) g.applyQuaternion(new T.Quaternion().setFromEuler(new T.Euler(...rot)))
    this.add(g.translate(...at),s)
  }

  // Smooth swept tube for riser bar and hydraulic lines.
  tube(points,r,s,sides=8,segments=20) {
    const path=new T.CatmullRomCurve3(points.map(V))
    const g=new T.TubeGeometry(path,segments,Array.isArray(r)?1:r,sides,false)
    if (Array.isArray(r)) {
      const a=g.attributes.position
      const buf=new T.Vector3()
      for(let j=0;j<=segments;j++){
        const t=j/segments
        const q = path.getPointAt(t)
        const index = r.findIndex(k=>k[0]>=t)
        const [u0,r0]=r[Math.max(0,index-1)], [u1,r1]=r[index]
        const radius = index===0 ? r0 : T.MathUtils.lerp(r0,r1,(t-u0)/(u1-u0))
        for(let k=0;k<=sides;k++){
          const i=j*(sides+1)+k
          buf.fromBufferAttribute(a,i).sub(q).multiplyScalar(radius).add(q)
          a.setXYZ(i,buf.x,buf.y,buf.z)
        }
      }
      g.computeVertexNormals()
    }
    this.add(g,s)
  }

  finish(name,mat) {
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(this.p,3))
    g.setAttribute('normal',new T.Float32BufferAttribute(this.n,3))
    g.setAttribute('color',new T.Float32BufferAttribute(this.c,3))
    g.setAttribute('finish',new T.Float32BufferAttribute(this.s,3))
    g.setIndex(this.i)
    const mesh=new T.Mesh(g,mat)
    mesh.name=name
    return mesh
  }
}

// 8 degree backsweep. The palms and the levers share the same local coordinates.
function grip(side) {
  return new T.Matrix4().makeRotationY(-.14)
    .setPosition(304,18,34)
    .premultiply(new T.Matrix4().makeScale(side,1,1))
}

function screw(b,[x,y,z],r=3.6,s='steel') {
  b.rod([x,y-1.2,z],[x,y+1,z],r,s,r*.96,12)
  b.rod([x,y+1,z],[x,y+1.2,z],r*.55,'shadow',r*.55,6)
}

function controls(b,side) {
  b.frame=grip(side)
  const band=(a,d,r,s)=>b.rod([a,0,0],[a+d,0,0],r,s,r,18)
  // ID 3 tags just the grip and its lock rings, independently of the
  // identical rubber and metal finishes used elsewhere on the bike.
  b.flex=3
  band(-72,121,15.98,'seal')
  for(const x of [-69,-65,-61,-57,41,44,47]) band(x,1.8,16.6,'rubber')
  band(49,5,17.2,'clamp')
  band(-80,9,16.7,'clamp')
  b.flex=0
  band(-74.8,1.5,16.9,'machined')
  band(-98,14,16.5,'paint')
  band(-115,9,14.5,'clamp')
  band(-116,1.1,14.8,'steel')
  b.box([-92,1,13],[16,17,10],2,'brake')
  screw(b,[-92,9,13],3.1)
  b.box([-110,6,11],[12,14,10],2,'paint')
  screw(b,[-110,12,12],2.6)
  // Lever body, oil reservoir, piston pivot.
  b.box([-98,6,-20],[30,24,32],5,'clamp',[.26,.1,0])
  b.box([-102,14,-19],[48,10,26],4,'brake',[.16,.1,0])
  b.box([-102,19,-19],[42,3,19],1.3,'machined',[.16,.1,0])
  b.box([-102,20,-19],[38,2,17],.95,'clamp',[.16,.1,0])
  for(const x of [-117,-87]) screw(b,[x,21,-20],2)
  for(let i=0;i<3;i++) b.box([-108+i*4,21.4,-19],[1.4,.3,8],0,'ink',[.16,-.26,0])
  b.rod([-98,5,-30],[-107,-3,-44],12,'brake',8)
  b.rod([-104,-12,-43],[-104,7,-43],7,'clamp',7)
  screw(b,[-104,7,-43],4.8)
  b.rod([-116,2,-26],[-135,3,-29],5.1,'seal',4)
  b.rod([-126,3,-28],[-130,3,-29],5.6,'steel',5.6,6)
  // Distal finger, lever and piston use the same pull coefficient.
  b.flex=1
  b.tube([[-105,-3,-43],[-93,-13,-43],[-74,-17,-41],[-56,-19,-38],[-38,-21,-37],[-31,-21,-40]],4.2,'brake',8,9)
  b.rod([-37,-21,-37],[-31,-21,-40],4.5,'machined',5.4)
  b.flex=0
  // Linked shifter pod below the palm.
  b.box([-92,-21,2],[29,23,24],5,'paint',[.35,0,.15])
  b.rod([-90,-27,8],[-80,-43,20],5.4,'clamp',4.1)
  b.box([-72,-42,20],[19,10,13],2.5,'seal',[.14,-.4,.12])
  b.rod([-92,-18,-14],[-110,-22,-30],5.5,'rubber',3.8)
  b.frame=ID
}

const head=(h)=>[0,h,42+h*.55]
export function makeBars(mat) {
  const b=new Batch()
  // 35 mm clamp, double-butted carbon bar.
  for(const side of [-1,1]) {
    b.frame = new T.Matrix4().makeScale(side,1,1)
    b.tube([[0,0,0],[62,0,0],[98,4,5],[135,15,11],[162,18,14],[232,18,24],[318,18,36]],
      [[0,17.5],[.18,17.5],[.35,15],[.55,11.5],[1,11.4]],'carbon',16,18)
    b.rod([29,0,0],[31,0,0],17.7,'brake',17.7,16,true)
    for(let k=0;k<4;k++) b.box([37+4*k,17.55,0],[1,.45,k===0?11:5],0,'ink')
    b.box([127,27,14],[24,.6,5],0,'clamp',[.08,-.2,.21])
    b.box([138,29.4,16],[5,.7,5],0,'gold',[.08,-.2,.21])
    // Clamp and face plate.
    b.rod([5,0,0],[22,0,0],21.4,'clamp',21.4,18)
    b.box([14,0,0],[17,45,24],4,'paint')
    b.box([14,0,-12],[16,45,13],3.4,'brake')
    for(const y of [-16,16]) {
      b.rod([14,y,10],[14,y,14],4.2,'machined')
      b.rod([14,y,14],[14,y,14.4],2.4,'shadow',2.4,6)
    }
    controls(b,side)
  }
  // Reservoir sockets, fork-side cable guide and frame ports.
  b.tube([[-177,21,-13],[-111,23,-31],[-57,35,-64],[1,28,-83],[44,6,-83],[51,-49,-38],[36,-76,-11],[19,-97,-5]],2.2,'cable',7,34)
  b.flex=2
  b.tube([[177,21,-13],[119,18,-29],[45,19,-69],[-11,31,-88],[-58,7,-108],[-91,-75,-106],[-89,-172,-92],[-76,-268,-105]],2.25,'cable',7,39)
  b.flex=0
  b.tube([[201,-4,-10],[137,1,-43],[64,8,-64],[-10,22,-67],[-32,5,-57],[-34,-43,-18],[-20,-66,14]],1.95,'paint',6,27)
  b.tube([[-201,-4,-10],[-152,4,-42],[-60,7,-56],[12,-8,-45],[34,-38,-21],[17,-70,22]],1.82,'cable',6,23)
  // Stem, top cap and opposing pinch screws.
  b.box([0,-1,26],[39,31,48],5,'paint',[.03,0,0])
  b.rod(head(-23),head(15),21.8,'clamp',21.8,24)
  b.rod(head(15),head(18.2),18.4,'shadow',18.4,24)
  b.rod(head(18.2),head(19.4),15.4,'brake',15.4,24)
  b.rod(head(19.4),head(20),14.3,'paint',14.3,24)
  b.rod(head(20),head(22.4),6.2,'machined',6.1,12)
  b.rod(head(22.4),head(22.6),3.4,'shadow',3.4,6)
  b.box([0,-2,62],[24,30,9],3,'clamp',[.43,0,0])
  for(const y of [-7,6]) b.rod([-13,y,62+y*.46],[-16,y,62+y*.46],4.4,'steel')
  b.rod(head(-36),head(-23),21.4,'seal',21.4,24)
  b.rod(head(-27),head(-25),21.5,'machined',21.5,24)
  // Fork crown. Dials are differentiated by function, not arbitrary accents.
  b.rod(head(-155),head(-131),28,'clamp',29,18)
  for(const sign of [-1,1]) {
    const x=sign*56
    b.box([x*.5,-144,-37],[62,23,37],6,'paint',[.5,0,sign*.035])
    const cap=(h)=>[x,h-32,42+(h-32)*.55]
    b.rod(cap(-125),cap(-98),23,'clamp',23,18)
    b.rod(cap(-98),cap(-95),20,'seal',20,18)
    b.rod(cap(-95),cap(-91),17,'brake',16,12)
    b.rod(cap(-91),cap(-89),14,'shadow',14,18)
    b.rod(cap(-89),cap(-85),11.6,sign>0?'blue':'nail',11.6,12)
    b.rod(cap(-85),cap(-84),4.2,'seal',4.2,6)
    b.box([x,-116,-22],[17,3,3],.8,sign>0?'ink':'gold',[.5,.38*sign,0])
    b.rod(cap(-124),cap(-300),17.4,'gold',17.4,16)
  }
  return b.finish('Handlebar • stem / fork crown / hydraulic remotes',mat)
}

export function makeFrame(mat) {
  const b=new Batch()
  b.rod(head(-131),head(-38),25,'ceramic',23,18)
  b.rod(head(-52),head(-42),25,'clamp',25,18)
  b.rod(head(-43),head(-40),24,'machined',24,18)
  b.rod(head(-40),head(-36),23,'shadow',23,18)
  b.rod(head(-68),[0,-181,413],22,'ceramic',19,16)
  b.rod(head(-123),[0,-410,331],29,'paint',29,12)
  // Small plate follows the pitch of the top tube.
  b.box([0,-54,50],[21,3.4,43],1.5,'paint',[.276,0,0])
  for(const s of [-1,1]) {
    b.box([s*3.5,-52,50],[2.1,1.2,15],0,'ink',[.276,.45*s,0])
    b.rod([s*18,-69,16],[s*22,-69,16],5.3,'seal')
    b.rod([s*23,-86,-5],[s*26,-86,-5],4.7,'seal')
  }
  b.add(new T.TorusGeometry(9,.85,5,24).rotateX(1.847).translate(0,-52,51),'machined')
  return b.finish('Carbon frame • tapered head tube',mat)
}

export function makeFork(mat) {
  const b=new Batch()
  for(const sign of [-1,1]){
    const x=sign*56
    b.rod([x,-613,-295],[x,-274,-109],22,'paint',21,14)
    b.rod([x,-277,-110],[x,-254,-98],23,'rubber',22,14)
    b.rod([x,-254,-98],[x,-250,-96],21,'seal',19,14)
    b.rod([x,-608,-292],[x,-628,-352],20,'clamp',12)
  }
  b.tube([[-56,-312,-130],[-51,-275,-172],[-36,-241,-205],[0,-228,-212],[36,-241,-205],[51,-275,-172],[56,-312,-130]],9,'paint',9,18)
  // Front brake caliper and flexible hose seat on the sliding lower.
  b.box([-74,-268,-105],[12,15,13],2,'clamp',[.5,0,0])
  b.tube([[-76,-268,-105],[-77,-324,-123],[-72,-433,-196],[-59,-517,-274],[-45,-551,-304]],2.4,'cable',6,15)
  b.box([-41,-551,-302],[25,47,37],6,'brake',[.95,0,0])
  b.box([-56,-544,-273],[19,49,18],4,'clamp',[.68,0,0])
  return b.finish('Suspension • sliding lowers',mat)
}

export const AXLE = [0,-628,-352]
export const RADIUS = 369
export function makeWheel(mat) {
  const b=new Batch()
  // Rolling 29er front tyre with staggered shoulder and centre lugs.
  b.flex=-1
  b.add(new T.TorusGeometry(332,32,14,72).rotateY(Math.PI/2),'rubber')
  b.flex=0
  b.add(new T.TorusGeometry(304,14,8,64).rotateY(Math.PI/2),'paint')
  for(let i=0;i<60;i++) {
    const a = i*Math.PI/30
    const alt = i%2 ? 1 : -1
    b.frame = new T.Matrix4().makeRotationX(a)
    b.flex=-2
    for(const s of [-1,1]){
      b.box([s*(9+alt),362,0],[14,10,17],0,'knob',[0,.15*s,.21*-s])
      b.box([s*23.8,354,13],[13,9,16],0,'seal',[0,.2*s,.73*-s])
    }
    b.flex=0
    if(i%10===0) b.rod([-36,14,-2],[-36,90,19],4.2,'clamp',5.1,5,true)
    if(i%2===0) {
      const s=i%4===0?1:-1
      b.rod([s*29,0,12],[0,302,s*26],1.2,'brake',1.05,4,true)
    }
  }
  b.frame=ID
  b.rod([-58,0,0],[58,0,0],14,'clamp')
  b.rod([-43,0,0],[-33,0,0],22,'brake',21,16)
  b.add(new T.RingGeometry(85,101.5,36).rotateY(Math.PI/2).translate(-35,0,0),'steel')
  b.add(new T.RingGeometry(85,101.5,36).rotateY(-Math.PI/2).translate(-37,0,0),'steel')
  b.rod([-37,0,0],[-35,0,0],101.5,'machined',101.5,36,true)
  return b.finish('29 inch front wheel',mat)
}

export function makeArms(mat) {
  const payload=handAsset.slice(handAsset.indexOf(',')+1)
  let bytes
  if(Uint8Array.fromBase64) bytes=Uint8Array.fromBase64(payload).buffer
  else {
    const raw=atob(payload), view=new Uint8Array(raw.length)
    for(let i=0;i<raw.length;i++) view[i]=raw.charCodeAt(i)
    bytes=view.buffer
  }
  const [count,nIndex] = new Uint32Array(bytes,0,2)
  const pos = new Int16Array(bytes,8,3*count)
  const rgb = new Uint8Array(bytes,8+6*count,3*count)
  const visibility = new Uint8Array(bytes,8+9*count,2*count)
  const indices = new Uint16Array(bytes,(8+11*count+1)&~1,nIndex)
  const atlas=new Uint8Array(bytes,indices.byteOffset+indices.byteLength,128*256*4)
  const map=new T.DataTexture(atlas,128,256)
  map.minFilter=T.LinearMipmapLinearFilter
  map.magFilter=T.LinearFilter
  map.generateMipmaps=true
  map.needsUpdate=true
  mat.userData.relief=map
  const g=new T.BufferGeometry()
  const position=new Float32Array(count*6)
  const color=new Float32Array(count*6)
  const weight=new Float32Array(count*2)
  const ix=new Uint16Array(nIndex*2)
  const p=new T.Vector3(), c=new T.Color()
  for(let i=0;i<2;i++) {
    const frame=grip(i===0?1:-1)
    const off=i*count
    for(let k=0;k<count;k++){
      p.fromArray(pos,k*3).multiplyScalar(1/64)
      weight[k+off] = T.MathUtils.smoothstep(-p.z,9,43)*T.MathUtils.smoothstep(-p.x,19,27)
      p.x *= 1.042
      p.applyMatrix4(frame).toArray(position,(k+off)*3)
      c.fromArray(rgb,k*3).multiplyScalar(1/255).convertSRGBToLinear().toArray(color,(k+off)*3)
    }
    for(let k=0;k<nIndex;k+=3) {
      ix[k+i*nIndex]=indices[k]+off
      ix[k+1+i*nIndex]=indices[k+1+i]+off
      ix[k+2+i*nIndex]=indices[k+2-i]+off
    }
  }
  g.setAttribute('position',new T.BufferAttribute(position,3))
  g.setAttribute('color',new T.BufferAttribute(color,3))
  g.setAttribute('brakeWeight',new T.BufferAttribute(weight,1))
  g.setAttribute('visibility',new T.BufferAttribute(visibility,1,true))
  g.setIndex(new T.BufferAttribute(ix,1))
  g.computeVertexNormals()
  const mesh=new T.Mesh(g,mat)
  mesh.name='Rider • arms with single-finger brake articulation'
  return mesh
}
