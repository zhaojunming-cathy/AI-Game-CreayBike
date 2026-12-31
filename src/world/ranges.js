import * as T from 'three'
import {bell,clamp,lerp,noise,random,smooth,TAU} from '../math.js'
import {currentCourse as trail} from './course.js'
import {islandContour} from './ocean-coast.js'
import {ridgeEnd,fractions} from './land.js'
import {lighthouse} from './landmarks.js'

// Extend the physical ribbon into a continuous valley. Further from the
// trail the mesh becomes progressively coarser, keeping the foreground
// silhouette independent of the distant peaks.
export function flank(s,side,d) {
  const at=clamp(s,0,trail.route.length)
  const p=trail.section(s)
  const w=p.w*3.6
  const base=trail.crossHeight(p,side*w)
  const {world,seed,length}=trail.route
  const x=lerp(p.x+side*w,side*18,smooth(0,565,d))+side*d
  const drift=seed+side*87
  const folds=noise(s*.006,d*.008+drift)+.44*noise(s*.011+drift,d*.017)
  const crags=.64*noise(s*.026+drift,d*.032)+.32*noise(s*.073,d*.066+drift)+.17*noise(s*.19,d*.156)
  const fault=Math.abs(noise(x*.0031+seed,s*.0042))+.42*Math.abs(noise(x*.008,s*.006))
  const ridge=1-Math.min(1,fault)
  const local=lerp(trail.baseY(at),515-trail.route.drop*at/trail.route.length,smooth(0,180,d))
  let h
  if(world===0) {
    h=base-4.8*d+Math.min(26,d)*crags
  } else if(world===1) {
    const hill=(.47+ridge*ridge*.65+.29*folds)*Math.min(310,d*.53)
    h=local-35-d*.095+hill+crags*Math.min(35,d*.33)
  } else if(world===2) {
    const step=.36*folds+.28*noise(s*.014,d*.015+seed)+.46*ridge
    const shelves=70*smooth(.15,.27,step)+84*smooth(.34,.48,step)+48*smooth(.56,.69,step)
    h=local-157+shelves+Math.min(72,d*.35)*folds+crags*13
  } else {
    // Vary the silhouettes on a glacial scale, in world space. Projecting
    // sharp track bends into the ridges makes every hairpin a tooth.
    const f=x*.00182+s*.00041, g=s*.00215-x*.00058
    const saddle=noise(f+drift,g)
    const crest=1-Math.abs(saddle+.137*noise(g*2.81,f*2.93+drift))
    const apron=smooth(20,1070,d)
    const scree=19*noise(g*7.3+seed,f*6.4)+8.5*noise(f*12.4+seed,g*16.8)
    const bowl=53*noise(f*2.72+seed,g*1.78)+23*noise(f*5.4,g*3.21+drift)
    const snowfield=smooth(210,25,d)*(21*folds+4.65*crags)
    h=local-108+apron*(209+391*crest+.084*Math.max(0,s-length))
      +smooth(0,325,d)*(bowl+scree)+Math.min(d*.16,4)*crags+snowfield
  }
  const start=world===0?0:3
  let y=world===3?lerp(base-1.3*d+Math.min(d,6)*.42*crags,h,smooth(0,109,d)):
    lerp(base,h,smooth(start,world===0?4:35,d))
  const beyond=s-ridgeEnd(length)
  if(beyond>0)y=lerp(y,hinterland(x,s,beyond),smooth(0,162+d*.85,beyond))
  return [x,y,-s]
}

// A single height field closes the saddle beyond the end of the playable
// ribbon. Both shoulders share this field, including its low-frequency folds.
function hinterland(x,s,d) {
  const {world,length,seed}=trail.route
  if(world===0)return -22
  const u=x*.0027+seed,v=s*.0022
  const ridge=1-Math.abs(noise(u,v)+.15*noise(u*3.3,v*2.6))
  const detail=17*noise(u*5,v*7)+9*noise(u*16,v*11)+4*noise(u*34,v*23)
  const h=trail.baseY(length)-92
  if(world===2)return h-64+detail+88*smooth(.47,.61,ridge)+91*smooth(.74,.87,ridge)
  const amplitude=world===1?217:559
  return h+detail+smooth(20,world===1?430:990,d)*amplitude*(.35+.65*ridge)
}

function valleyFloor(group,mat,start) {
  const end=ridgeEnd(trail.route.length)
  const grid=new Terrain()
  // Match the exact 48 m land tiles and the 14 m horizon rows.
  const rows=[end]
  for(let s=end+3;s<start;s+=3)rows.push(s)
  for(let i=0;i<=96;i++)if(start+i*14>end)rows.push(start+i*14)
  grid.grid(fractions.length-1,rows.length-1,(i,j)=>{
    const s=rows[j],q=fractions[i]
    const p=trail.section(s),x=p.x+p.w*q
    const h=trail.crossHeight(p,p.w*q)
    const d=s-end
    return [x,lerp(h,hinterland(x,s,d),smooth(0,162,d)),-s]
  })
  grid.mesh(group,mat,'Valley floor')
}

function mountainMaterial(maps) {
  const mat=new T.MeshStandardMaterial({roughness:.96,side:T.DoubleSide})
  mat.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,maps)
    const vars='varying vec3 vTerrain,vMountainNormal;\n'
    shader.vertexShader=vars+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vTerrain=position;vMountainNormal=normal;
    `)
    shader.fragmentShader=vars+`
      uniform sampler2D basalt,lichen,shale,field;
      uniform float region;
    `+shader.fragmentShader.replace('#include <color_fragment>',`
      vec3 p=vTerrain;
      vec3 n=normalize(vMountainNormal);
      vec2 uv=vec2(p.x-.64*p.z,p.y+p.z*.19+p.x*.049);
      vec3 stain=texture2D(field,p.xz*.0027).rgb;
      vec3 a=texture2D(basalt,uv*vec2(.044,.022)+.13*stain.gr).rgb;
      vec3 b=texture2D(shale,uv*vec2(.112,.063)).rgb;
      vec3 c=texture2D(lichen,p.xz*.053).rgb;
      float lightness=clamp(.54*a.b+.58*b.b+.45*c.b+.18*stain.g,.24,1.32);
      float angle=n.y+.79*(a.r-.5)+.53*(stain.r-.5)+.51*(c.g-.5);
      float coverMix=smoothstep(.27,.86,angle);
      float variation=clamp(.09+.49*stain.g+.37*stain.r+.32*(b.b-.5),0.,1.);
      vec3 rock=mix(vec3(.048,.062,.068),vec3(.28,.21,.144),variation);
      vec3 land=mix(vec3(.023,.058,.042),vec3(.115,.194,.062),variation);
      if(region<.5){
        land=mix(vec3(.015,.061,.036),vec3(.228,.307,.042),variation);
        coverMix=smoothstep(.04,.7,angle+.26*stain.g);
      }else if(region>1.5 && region<2.5) {
        float band=p.y*.152+stain.r*2.9+p.x*.016+.45*sin(p.x*.049+p.z*.017);
        float lines=.6*sin(band*1.76)+.29*sin(band*6.8+.6*a.r)+.11*sin(band*36.);
        float stone=.49+.34*lines+.26*(b.g-.5);
        rock=mix(vec3(.172,.03,.012),vec3(.64,.242,.096),stone);
        float cleft=texture2D(field,uv*vec2(.019,.0031)).g;
        float joint=abs(cleft-.38+.046*(a.r-.5));
        float dark=(1.-smoothstep(.004,.039,joint))*smoothstep(.25,.75,stain.r);
        rock*=(.59+.52*variation)*(.88+.27*cleft-.4*dark);
        rock*=mix(.56,1.,smoothstep(.0,.28,abs(sin(band*.81+.063*a.r))));
        land=mix(vec3(.51,.192,.055),vec3(.86,.5,.21),variation);
      }else if(region>2.5) {
        rock=mix(vec3(.028,.037,.058),vec3(.157,.187,.224),variation);
        land=mix(vec3(.29,.46,.62),vec3(.86,.91,.98),variation);
        float ridge=texture2D(field,p.xz*.0076+vec2(p.y*.00077)).g;
        float drift=ridge*.29+(b.g-.5)*.41;
        coverMix=smoothstep(.62,1.,angle+drift+.21*smoothstep(330.,875.,p.y));
        rock*=.59+.48*c.r;
      }
      float ao=smoothstep(-19.,51.,p.y);
      if(region>1.5)ao*=smoothstep(-252.,-29.,p.y-cameraPosition.y);
      float stainMask=.77+.48*texture2D(field,p.xz*.0018+p.y*.00072).r;
      diffuseColor.rgb=mix(rock,land,coverMix)*pow(lightness,1.57)*mix(.43,1.,ao)*stainMask;
      vec2 relief=(a.rg-.5)*.74+(b.rg-.5)*.46;
    `).replace('#include <normal_fragment_maps>',`
      normal=normalize(normal+mat3(viewMatrix)*vec3(relief.x,relief.y,-relief.x)*.74);
    `).replace('#include <fog_fragment>',`
      float mistAmount=1.-exp(-pow(max(0.,fogDensity*vFogDepth),1.67));
      gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,mistAmount*.89);
    `)
  }
  mat.customProgramCacheKey=()=> 'four-mountains'
  return mat
}

class Terrain {
  points=[]
  indices=[]
  grid(n,m,sample,reverse=false) {
    const base=this.points.length/3
    for(let j=0;j<=m;j++) for(let i=0;i<=n;i++) {
      this.points.push(...sample(i,j))
      if(!i || !j) continue
      const d=base+j*(n+1)+i, a=d-n-2,b=a+1,c=d-1
      if(reverse) this.indices.push(a,c,b,b,c,d)
      else this.indices.push(a,b,c,b,d,c)
    }
  }
  mesh(group,material,name) {
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(this.points,3))
    geo.setIndex(this.indices)
    geo.computeVertexNormals()
    const mesh=new T.Mesh(geo,material)
    mesh.name=name
    group.add(mesh)
    return mesh
  }
}

function spire(batch,center,radius,rise,rng,style,quality) {
  const [x,y,z]=center
  const seed=rng()*50, depth=radius*(.63+rng()*.62)
  const steps=quality==='low'?16:32
  const rows=quality==='low'?18:34
  const tilt=rng()*.31-.155
  batch.grid(steps,rows,(i,j)=>{
    const t=j/rows,a=i*TAU/steps
    const u=Math.cos(a),v=Math.sin(a)
    const strata=Math.sin(rise*t*.28+seed)*.037+noise(seed,t*13)*.07
    const cuts=noise(u*3.3+seed+v*1.7,t*3.1)*.22+noise(seed+u*7.8,v*7.8+t*1.93)*.092
    let shape,altitude=t
    if(style===2) {
      const ledge=.216*smooth(.37,.34,t)+.14*smooth(.66,.63,t)
      shape=.62+.35*(1-t)**4+ledge+.081*smooth(.82,.88,t)
      const flutes=Math.abs(noise(seed+u*8,v*8+t*.28))
      shape+=.17*(flutes-.3)
      altitude=Math.min(.999,t*1.115)+.016*noise(seed+2*u,2*v)*smooth(.77,1,t)
    } else if(style===3) shape=1.87*(1-t)**.83
    else shape=.62+.46*(1-t)**4+.22*bell(t,.68,.29)
    const r=Math.max(.07,shape+cuts+strata)*smooth(1,style===2?.89:.79,t)
    const cap=(cuts+strata)*rise*.12*smooth(.47,.95,t)
    const chisel=style===2?.72+.28/Math.max(Math.abs(u),Math.abs(v)):1
    return [x+(u*r*chisel+tilt*t)*radius,y+rise*altitude+cap,z+v*r*chisel*depth]
  },true)
}

function outcrops(group,mat,quality,contours) {
  const {world,seed,length}=trail.route
  const rng=random(seed+719)
  for(let cell=0;cell<8;cell++) {
    const batch=new Terrain()
    const count=world===0?27:20
    for(let i=0;i<count;i++) {
      const s=(cell+rng())*(length+620)/8
      const side=rng()>.5?1:-1
      const d=world===0?143+rng()**1.46*1080:58+rng()**1.42*1160
      const radius=Math.min(d*.27,18+rng()**1.52*148)
      const base=trail.baseY(Math.min(length,s))
      const height=world===0?40+rng()*(base*.71+radius*.73):178+rng()*189
      const x=trail.trackX(Math.min(s,length))+d*side
      if(Math.abs(x)<180 && s<length && radius>24) continue
      const bottom=world===0?-18:base-222
      spire(batch,[x,bottom,-s],radius,height,rng,world,quality)
      if(world===0)contours.push({points:islandContour(x,-s,.97*radius,.86*radius,0,i),height})
    }
    if(batch.points.length) batch.mesh(group,mat,'Escarpment '+cell)
  }
}

// A near shelf is sampled together with its waterfall outlet so the liquid
// begins inside a rocky lip, facing away from the player's line.
function seaCliffs(group,mat,contours,falls,plants) {
  const {id,seed,length}=trail.route
  const batch=new Terrain(),rng=random(seed+3902)
  for(let n=0;n<(id==='spray'?8:4);n++){
    const s=148+n*(length-220)/(id==='spray'?8:4)
    const side=n%2?1:-1
    const radius=31+rng()*25
    let left=Infinity,right=-Infinity
    for(let t=s-105;t<s+105;t+=4){
      const x=trail.trackX(t)
      left=Math.min(left,x)
      right=Math.max(right,x)
    }
    const x=side>0?right+radius+33:left-radius-33
    const y=trail.baseY(s)+rng()*114-57
    const z=-s
    const angle=-side*Math.PI*.38
    const surface=(a,k)=>{
      const lobe=noise(seed+Math.sin(a)*4,Math.cos(a)*4)
      const ridge=.083*lobe+.07*noise(Math.cos(a)*7,k*6+Math.sin(a)*6)
      const widening=.71+.27*(1-k)**3+ridge+.066*bell(k,.81,.14)
      return [x+Math.sin(a)*radius*widening,k*y,z+Math.cos(a)*radius*widening]
    }
    batch.grid(48,52,(i,j)=>{
      const a=i/48*TAU
      const k=clamp((j-1)/46)
      const point=surface(a,k)
      if(j===0)point[1]=-13
      if(j>47){
        const t=(j-47)/5
        point[0]=lerp(point[0],x,t)
        point[1]+=t*(14+12*(1-t)*noise(seed+point[0]*.08,point[2]*.09))
        point[2]=lerp(point[2],z,t)
      }
      return point
    })
    const [a,b,c]=surface(angle,1)
    falls.push({x:a,y:b+.2,z:c,width:radius*.31,angle,seed:seed+n,runout:radius*.83})
    const points=Array.from({length:52},(_,j)=>{
      const [x,,z]=surface(j/52*TAU,0)
      return {x,z}
    })
    contours.push({points,height:y})
    if(id==='tide'&&n===2)lighthouse(group,x,y+14,z)
    for(let i=0;i<350;i++){
      const a=rng()*TAU,t=rng()*.94
      if(Math.cos(a-angle)>.88&&t<.24)continue
      const pt=surface(a,1)
      const tx=lerp(pt[0],x,t),tz=lerp(pt[2],z,t)
      const h=y+t*(14+12*(1-t)*noise(seed+tx*.08,tz*.09))
      plants.push([tx,h+.25,tz,1.64+rng()*3.68])
      if(t<.14) {
        const fall=7+rng()**2*54
        for(let d=0;d<fall;d+=2.1) {
          const [u,v,w]=surface(a,1-d/y)
          plants.push([u,v,w,1.1+rng()*2.1])
        }
      }
    }
  }
  const rock=batch.mesh(group,mat,'Coastal cataracts')
  rock.castShadow=true

}

// A bent tube with non-circular sections and rocky undercuts. The high
// opening leaves both branches clear even with a charged take-off.
function rockArch(group,mat,s,seed,plants) {
  const x=trail.trackX(s), y=trail.baseY(s)
  const batch=new Terrain()
  const half=27+seed%9
  batch.grid(26,68,(i,j)=>{
    const t=j/68, angle=t*Math.PI
    const a=TAU*i/26
    const c=Math.cos(angle),v=Math.sin(angle),ax=Math.cos(a),az=Math.sin(a)
    const r=5.2+Math.abs(c)*6.5+noise(t*13,seed+az*2)*1.29+noise(t*21+ax*4,az*4)*1.1
    const top=(half+18)*v-16-Math.abs(c)**5*42
    const point=[x+(half+r*ax)*c,y+top+v*r*ax,-s+az*r*1.48+4.1*Math.sin(t*6)]
    // Shear the arch in the direction of travel so its upstream and
    // downstream feet clear the entire trail, including a tight bend.
    point[0]+=.79*(trail.trackX(-point[2])-x)
    if(trail.route.world===0 && ax>.38 && noise(i*.09,t*25+seed)>.02)
      plants.push([...point,.95+.82*noise(t*13,i*.78)])
    return point
  })
  batch.mesh(group,mat,'Wind-carved arch').castShadow=true
}

export function addRanges(group,maps,quality) {
  const {length,world,seed}=trail.route
  const material=mountainMaterial(maps)
  const count=Math.ceil(ridgeEnd(length)/264)
  if(world!==0)valleyFloor(group,material,count*264)
  const contours=[],falls=[],plants=[]
  const distances=[0,3,7,11,15,18,22,26,30,35,40,46,52,58,65,73,81,91,102,114,127,141,156,173,192,213,239,260,283,310,337,367,400,438,480,535,588,656,720,805,900,1020,1160,1310,1460,1660,1850,2080,2360]
  for(const side of [-1,1]) {
    for(let cell=-1;cell<count;cell++) {
      const terrain=new Terrain()
      const n=world===0?23:distances.length-1
      const rows=quality==='low'?88:176
      terrain.grid(n,rows,(i,j)=>flank((cell+j/rows)*264,side,distances[i]),side<0)
      terrain.mesh(group,material,'Valley shoulder '+cell)
    }
    if(world!==0) {
      const far=new Terrain()
      const s0=count*264
      far.grid(distances.length-1,96,(i,j)=>flank(s0+j*14,side,distances[i]),side<0)
      far.mesh(group,material,'Mountain horizon')
    }
  }
  if(world===0||world===2)outcrops(group,material,quality,contours)
  if(world===0) {
    const points=[]
    for(const side of [1,-1])for(let i=0;i<=length;i+=5){
      const s=side>0?i:length-i
      let a=0,b=173
      for(let k=0;k<7;k++) {
        const d=(a+b)*.5
        if(flank(s,side,d)[1]>0)a=d
        else b=d
      }
      const [x,,z]=flank(s,side,a)
      points.push({x,z})
    }
    contours.push({points,height:(x,z)=>trail.baseY(-z)})
    seaCliffs(group,material,contours,falls,plants)
  }
  if(world===2 || world===0) {
    rockArch(group,material,length*.45,seed,plants)
    rockArch(group,material,length*.85,seed+8,plants)
  }
  return {contours,falls,plants}
}
