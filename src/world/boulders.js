import * as T from 'three'
import {noise,random,TAU,clamp,bell} from '../math.js'
import {rockData,trackX,ground,widthAt,trailOffset,currentCourse} from './course.js'

function screeMaterial(maps){
 const m=new T.MeshStandardMaterial({vertexColors:true,roughness:.91})
 m.onBeforeCompile=shader=>{
   shader.uniforms.lichen=maps.lichen;shader.uniforms.basalt=maps.basalt
   shader.uniforms.region=maps.region
   shader.vertexShader='varying vec3 vCrag;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
     #include <begin_vertex>
     vCrag=position;
   `)
   shader.fragmentShader='uniform sampler2D basalt,lichen; uniform float region; varying vec3 vCrag;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
    #include <color_fragment>
    vec2 p=vec2(vCrag.x+.58*vCrag.y,vCrag.z-.88*vCrag.y);
    vec3 r=texture2D(lichen,p*.73).rgb;
    vec3 d=texture2D(basalt,p*.39).rgb;
    float growth=smoothstep(.70,.83,r.b);
    diffuseColor.rgb*=mix(vec3(1.),vec3(.47,.66,.22),growth*.91)*pow(d.b+r.b,1.5);
    if(region==2.)diffuseColor.rgb*=vec3(2.45,.9,.41);
    if(region==3.)diffuseColor.rgb=mix(diffuseColor.rgb*vec3(.9,1.14,1.25),vec3(.68,.77,.89),smoothstep(.46,.92,(vec4(normalize(vNormal),0.)*viewMatrix).y+d.g*.19));
   `).replace('#include <normal_fragment_maps>',`
     vec2 b=(r.xy-.5)*.75+(d.xy-.5)*.68;
     normal=normalize(normal+mat3(viewMatrix)*vec3(b.x,b.y,b.y));
   `)
 }
 m.customProgramCacheKey=()=> 'weathered-chert'
 return m
}
export function createBoulders(scene,maps,quality,grove){
 const mat=screeMaterial(maps)
 const solids=[0,1,2,3].map(k=>new T.IcosahedronGeometry(1,k).getAttribute('position'))
 const tiles=[],detail=quality==='high'?1:quality==='medium'?.7:.42
 const tint=new T.Color()
 grove.shade(mat)
 function* build(n){
   const start=n*55,end=start+55
   const rand=random(71782+n*7189)
   // The largest possible chunk bounds the temporary storage. Fill it
   // directly, avoiding large resizable JS arrays and their garbage collection.
   const heroCount=rockData.reduce((t,p)=>t+Number(p.s>=start&&p.s<end),0)
   const capacity=heroCount*(solids[3].count+12*solids[1].count)
     +Math.ceil(66*detail)*8*solids[1].count+Math.ceil(731*detail)*solids[0].count
     +(n<=2?Math.ceil(36*detail)*7*solids[0].count:0)
   const positions=new Float32Array(capacity*3),colors=new Float32Array(capacity*3)
   let used=0
   function chunk(x,y,z,size,h,depth,level,shade=1,hero=false){
      const ico=solids[level]
      const seed=rand()*37
      const material=rand(),v=.134*shade*(.54+material*.82)
      tint.setRGB(v*(1.03+.07*rand()),v*(1.02+.1*rand()),v*(.96+.11*rand()))
      const a=rand()*TAU,c=Math.cos(a),t=Math.sin(a)
      for(let j=0;j<ico.count;j++){
        const u=ico.getX(j),v=ico.getY(j),w=ico.getZ(j)
        const gain=1+.194*noise(seed+u*2.21+w*1.15,v*1.83+w)+.121*noise(seed+w*5.83,u*4.36+v*1.5)
        const ax=(u+.076*v)*size*gain,az=w*depth*gain
        const top=hero?Math.min(.99,.93*gain+.01):gain
        positions[used]=x+c*ax-t*az;positions[used+1]=y+v*h*top;positions[used+2]=z+t*ax+c*az
        const ao=(.52+.39*v)*(.84+.31*gain)
        colors[used]=tint.r*ao;colors[used+1]=tint.g*ao;colors[used+2]=tint.b*ao;used+=3
      }
   }
   function piece(s,u,size,h,d,shade,level=0){
     if(currentCourse.bridgeAt(s))return
     const x=trackX(s)+u,y=ground(s,u)-.114*h
     chunk(x,y,-s,size,h,d,level,shade)
   }
   for(const o of rockData){
     if(o.s<start||o.s>=end)continue
     chunk(o.x,o.y+.049*o.h,o.z,o.r*.95,o.h,o.r*.89,3,1.6,true)
     for(let k=0;k<12;k++){
       const a=k*2.399+rand(),r=(.69+.95*rand())*o.r
       const u=o.u+r*Math.sin(a)
       if(Math.abs(u)<Math.abs(o.u)-o.r*.68)continue
       const v=o.r*(.08+rand()**2.2*.38)
       piece(o.s+r*Math.cos(a),u,v,v*.71,v*.85,1.43,1)
     }
     yield
   }
   // Clusters of soft scree beside the racing line, below the collision threshold.
   for(let i=0;i<66*detail;i++){
     if(i&&i%4===0)yield
     const s=start+rand()*55,dir=rand()<.5?-1:1
     const w=widthAt(s),u=dir*(.85+rand()*w*1.43)
     const edge=Math.abs(u)>w*1.34
     const size=edge?(.42+rand()*1.28)*(1-.79*bell(s,253,86)):.052+rand()*.164
     for(let k=0;k<8;k++){
       const r=size*(.21+rand()**1.65)
       piece(s+rand()*size*2,u+dir*rand()*.54,r,edge?r*.68:Math.min(.115,r*.6),r*.87,rand()*.9+1,edge?1:0)
     }
   }
   for(let i=0;i<731*detail;i++){
     if(i%64===0)yield
     const s=start+rand()*55,u=trailOffset(s)+(rand()-.5)*2.07
     const r=.009+rand()**3*.051
     piece(s,u,r,r*.57,r*.83,.65+rand()*1.2)
   }
   // Low flakes along the first wind-scoured verge. These never rise
   // above the ground clearance used for the decorative scree.
   if(n<=2)for(let i=0;i<36*detail;i++){
     if(i%8===0)yield
     const s=start+rand()*55,u=(rand()<.5?-1:1)*(.65+rand()*3.3)
     if(s>119)continue
     const size=.073+rand()*.145
     for(let j=0;j<7;j++){
       const z=s+(rand()-.5)*1.58,x=u+(rand()-.5)*.81
       const w=size*(.22+rand()**1.8)
       piece(z,x,w,Math.min(.11,w*(.49+.21*rand())),.68*w,.94+rand()*.9)
     }
   }
   if(used>positions.length)throw new RangeError('Rock tile exceeded its capacity')
   const geo=new T.BufferGeometry()
   geo.setAttribute('position',new T.BufferAttribute(positions.slice(0,used),3))
   geo.setAttribute('color',new T.BufferAttribute(colors.slice(0,used),3))
   yield
   geo.computeVertexNormals()
   yield
   geo.computeBoundingSphere()
   const m=new T.Mesh(geo,mat)
   m.name='Rockfall '+n;m.receiveShadow=true;m.castShadow=true
   return m
 }
 // Assemble one future tile while the intervening two are already present.
 // A teleport or a lost frame may jump over the runway. In that case complete
 // the needed tile immediately. Only promoted geometry enters the scene.
 let next=-1,job=null,prepared=null
 function prepare(n){
    next=n
    job=build(n)
    prepared=null
 }
 function advance(){
    const result=job.next()
    if(result.done){prepared=result.value;job=null}
 }
 function update({s}){
   const head=Math.floor(s/55)
   for(let n=Math.max(head-1,0);n<=head+2;n++)if(!tiles[n]){
     if(next!==n)prepare(n)
     while(job)advance()
     tiles[n]=prepared
     scene.add(prepared)
     next=-1;prepared=null
   }
   const future=head+3
   if(!tiles[future]&&next!==future)prepare(future)
   if(job)advance()
   for(let i=0;i<tiles.length;i++){
     const mesh=tiles[i]
     if(!mesh)continue
     const ahead=i*55-s
     mesh.visible=ahead>=-61&&ahead<104
     mesh.castShadow=mesh.visible&&ahead<34
     if(ahead< -119||ahead>180){
       mesh.geometry.dispose();scene.remove(mesh);tiles[i]=null
     }
   }
 }
 update({s:0})
 return {update}
}
