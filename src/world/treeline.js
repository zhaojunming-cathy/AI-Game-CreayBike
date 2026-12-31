import * as T from 'three'
import {currentCourse as trail} from './course.js'
import {random,TAU,noise} from '../math.js'
import {flank} from './ranges.js'

// Branch cards use an original cutout of a single fir bough. Several
// staggered whorls give the near silhouette real parallax in the turns.
function foliageTexture(snow,whole) {
  const canvas=document.createElement('canvas')
  canvas.width=512
  canvas.height=whole?1024:512
  const ctx=canvas.getContext('2d')
  const rng=random(whole?840:38)
  ctx.lineCap='round'
  function stroke(x,y,xx,yy,w,color) {
    ctx.beginPath()
    ctx.moveTo(x,y)
    ctx.lineTo(xx,yy)
    ctx.strokeStyle=color
    ctx.lineWidth=w
    ctx.stroke()
  }
  function bough(x,y,u,v,width,light) {
    stroke(x,y,x+u,y+v,2.5*width,'#503d2c')
    const length=Math.hypot(u,v)
    const n=whole?22:54
    for(let i=0;i<n;i++) {
      const t=(i+rng())/n
      const direction=i%2===0?-1:1
      const reach=length*(.034+.279*(1-t)**.77)*(.51+.59*rng())
      const a=Math.atan2(v,u)+direction*(.45+rng()*.74)
      const px=x+u*t,py=y+v*t
      const dx=Math.cos(a)*reach,dy=Math.sin(a)*reach
      const shade=Math.round(light*(.52+rng()*.62))
      const green='rgb('+Math.round(shade*.75)+','+Math.round(shade*.91)+','+Math.round(shade*.59)+')'
      stroke(px,py,px+dx,py+dy,width*(whole?5.7:3.1),green)
      const needles=whole?5:21
      for(let k=0;k<needles;k++) {
        const f=k/needles
        const ang=a+(k%2===0?1:-1)*(.4+rng()*.74)
        const size=(whole?6:13)*(1.35-f*.58)*width
        const x0=px+f*dx,y0=py+f*dy
        const value=shade*(.76+f*.41+rng()*.26)
        const needle=whole?green:'rgb('+Math.round(value*(.68+f*.21))+','+Math.round(value*.96)+','+Math.round(value*.59)+')'
        stroke(x0,y0,x0+size*Math.cos(ang),y0+size*Math.sin(ang),width*(whole?3:1.55),needle)
      }
      if(snow && rng()<.74) stroke(px,py-4,px+dx,py+dy-5,width*(whole?9:7),
        rng()>.42?'#d5e3e7':'#a4c1cf')
    }
  }
  if(whole) {
    stroke(256,1024,256,62,17,'#493c30')
    for(let k=0;k<85;k++) {
      const f=k/85
      const h=829-805*f
      const width=(1-f)**.77
      const side=k%2===0?1:-1
      bough(256,h,side*(137+82*rng())*width,33+width*rng()*88,.9+width*.62,65+f*53+rng()*26)
    }
  } else {
    bough(256,506,0,-485,1.38,114)
    bough(255,480,124,-306,.85,149)
    bough(255,462,-137,-308,.87,99)
  }
  const texture=new T.CanvasTexture(canvas)
  texture.colorSpace=T.SRGBColorSpace
  texture.anisotropy=4
  return texture
}

function treeShape(far,seed) {
  const vertices=[],uv=[],color=[],indices=[]
  const rng=random(seed)
  function quad(a,b,c,d,tint) {
    const i=vertices.length/3
    vertices.push(...a,...b,...c,...d)
    indices.push(i,i+1,i+2,i,i+2,i+3)
    uv.push(0,0,1,0,1,1,0,1)
    for(const shade of [.72,.72,1,1]) color.push(tint*shade,tint*shade,tint*shade)
  }
  if(far) {
    for(let i=0;i<3;i++) {
      const angle=i*Math.PI/3, x=.24*Math.cos(angle),z=.24*Math.sin(angle)
      quad([-x,0,-z],[x,0,z],[x,1,z],[-x,1,-z],1.18)
    }
  } else {
    // Needled tiers grow from a bare lower bole. Group the branches by
    // height, leaving some sky between whorls instead of a solid cone.
    for(let i=0;i<112;i++) {
      const ring=Math.floor(i/5),f=ring/22.5
      const a=i*1.25664+ring*1.93+.53*rng()
      const y=.194+f*.789+rng()*.021
      const size=.014+(.16+.113*rng())*(1-f)**.73
      const x=Math.cos(a),z=Math.sin(a),w=size*.835
      const end=.014*f-size*(.15+.38*rng())
      const offset=(k,r,dy)=>[x*r-z*k*w,y+dy,z*r+x*k*w]
      const light=.77+f*.58+.22*rng()
      quad(offset(-.65,.002,.014),offset(.65,.002,.014),offset(1,size,end),offset(-1,size,end),light)
      if(i%2===0)quad(offset(-.055,.001,-w*.31),offset(.055,.001,w*.43),offset(.1,size,end+w*.31),offset(-.1,size,end-w*.36),light*.83)
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setAttribute('color',new T.Float32BufferAttribute(color,3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

export function treeline(group,quality,site) {
  const {world,length,seed}=trail.route
  const snow=world===3, forest=world===1
  if (world===2) return null
  const nearMap=foliageTexture(snow,false),farMap=foliageTexture(snow,true)
  const wind={value:0}
  function foliage(map) {
    const m=new T.MeshLambertMaterial({map,side:T.DoubleSide,alphaTest:map===nearMap?.33:.4,vertexColors:true})
    m.onBeforeCompile=shader=>{
      shader.uniforms.treeClock=wind
      shader.vertexShader='uniform float treeClock;\n'+shader.vertexShader.replace('#include <beginnormal_vertex>',`
        #include <beginnormal_vertex>
        objectNormal=normalize(vec3(position.x*1.28,.29,position.z*1.28));
      `).replace('#include <begin_vertex>',`
        #include <begin_vertex>
        float crown=position.y*position.y;
        float phase=.074*instanceMatrix[3].x+.14*instanceMatrix[3].z;
        transformed.x+=.0062*crown*sin(treeClock*1.6+phase);
        transformed.y+=.009*length(position.xz)*cos(treeClock*2.65+phase+position.y*11.);
      `)
      shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_begin>',`
        #include <normal_fragment_begin>
        normal=normalize(vNormal);
      `)
    }
    return m
  }
  const needles=foliage(nearMap),crowns=foliage(farMap)
  const bark=new T.MeshStandardMaterial({color:0x54372b,roughness:1})
  const wood=new T.CylinderGeometry(.0015,.016,.973,8,2)
  wood.translate(0,.4865,0)
  const near=treeShape(false,seed+10),far=treeShape(true,seed)
  const object=new T.Object3D(),tone=new T.Color()
  const rng=random(561+seed),tiles=[]
  const spacing=forest?1.88:snow?5.3:12
  function instance(geo,mat,trees,name) {
    const mesh=new T.InstancedMesh(geo,mat,trees.length)
    mesh.name=name
    trees.forEach((t,i)=>{
      object.position.set(t.x,t.y,-t.s)
      object.rotation.set(0,t.heading,t.lean)
      object.scale.set(t.radius,t.h,t.radius)
      object.updateMatrix()
      mesh.setMatrixAt(i,object.matrix)
      const tint=snow||mat===bark?0:noise(t.s*.061,t.x*.072)
      mesh.setColorAt(i,tone.setRGB(t.tone*(1.07+.36*tint),t.tone*(1+.09*tint),t.tone*(1-.24*tint)))
    })
    mesh.computeBoundingSphere()
    group.add(mesh)
    return mesh
  }
  const span=78
  for(let origin=-span;origin<length+190;origin+=span) {
    const trees=[]
    const density=quality==='low'?.59:quality==='medium'?.83:1
    for(let i=0;i<span*4*density/spacing;i++) {
      const s=origin+rng()*span
      if(snow && s<length*.18 || trail.bridges.some(b=>s>b.start-9 && s<b.end+9)) continue
      const side=i%2?1:-1
      const p=trail.section(s)
      const close=forest && rng()<.37
      const h=(forest?15:snow?10:7)*(rng()*.78+.67)*(close?1:.87)
      const clearance=p.w*.84+h*.258+1.23
      const u=side*Math.max(clearance,close?p.w*1.35+.68+rng()*1.45:p.w*(1.68+1.59*rng()))
      if(noise(s*.037,side*seed) < (forest?-.42:-.22))continue
      const y=trail.crossHeight(p,u)-.61
      if(site&&Math.abs(p.x+u-site.x)<11&&Math.abs(s-site.s)<15)continue
      if(snow && Math.abs(trail.crossHeight(p,u-1)-trail.crossHeight(p,u+1))>3.2)continue
      if(y<1)continue
      trees.push({x:p.x+u,y,s,h,radius:h*(.64+rng()*.34),heading:rng()*TAU,lean:(rng()-.5)*.101,
        tone:(.46+rng()*.81)*(snow?1.14:1)})
    }
    if (!trees.length) continue
    const trunk=instance(wood,bark,trees,'Fir trunks')
    const leaf=instance(near,needles,trees,'Fir boughs')
    const outline=instance(far,crowns,trees,'Fir skyline')
    tiles.push({origin,trunk,leaf,outline})
  }
  if(forest || snow) {
    for (const side of [-1,1]) {
      const woods=[]
      const count=forest?8100:2170
      for(let i=0;i<count;i++) {
        const s=rng()*(length+243),d=(snow?52:19)+Math.pow(rng(),1.68)*315
        if(snow && s<length*.24 || noise(s*.013,d*.012)<-.28)continue
        const [x,y]=flank(s,side,d)
        // Suppress trees on bare rock faces. Distant crowns are sunk into
        // the lower of the two adjacent terrain samples to avoid floating.
        const span=3+d*.07
        const a=flank(s,side,d-span)[1], b=flank(s,side,d+span)[1]
        if(Math.max(Math.abs(y-a),Math.abs(y-b))>span*1.41)continue
        const h=(forest?17:9)*(.72+rng()*.68)
        woods.push({x,y:Math.min(y,(a+b)*.5)-h*.24,s,h,radius:h,heading:rng()*TAU,lean:0,tone:.62+rng()*.37})
      }
      instance(far,crowns,woods,'Valley woodland')
    }
  }
  function update({s,time}) {
    wind.value=time
    for (const {origin,trunk,leaf,outline} of tiles) {
      const d=origin-s
      const detailed=d< (quality==='low'?58:117) && d> -span-24
      trunk.visible=leaf.visible=detailed
      trunk.castShadow=leaf.castShadow=detailed && d<24
      outline.visible=!detailed && d>0 && d<832
    }
  }
  return {update,dispose(){nearMap.dispose();farMap.dispose()}}
}
