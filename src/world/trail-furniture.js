import * as T from 'three'
import {currentCourse as course} from './course.js'
import {random} from '../math.js'

// Rails, weathered ties and direction boards use the same sampled centre
// and elevation as the wheels. Each material needs one instanced draw.
export function trailFurniture(group) {
  const rand=random(course.route.seed+3)
  const wood=[],steel=[],bright=[]
  const transform=new T.Object3D(), up=new T.Vector3(0,1,0)
  const point=(s,u,height=0)=>new T.Vector3(course.trackX(s)+u,course.ground(s,u)+height,-s)
  const ink=0x223237,orange=0xff883f,blue=0x65dcff
  function beam(batch,a,b,width,depth,color) {
    transform.position.copy(a).lerp(b,.5)
    transform.scale.set(width,a.distanceTo(b),depth)
    transform.quaternion.setFromUnitVectors(up,b.clone().sub(a).normalize())
    transform.updateMatrix()
    batch.push([transform.matrix.clone(),color])
  }
  function board(batch,s,u,height,w,h,color) {
    transform.position.copy(point(s,u,height))
    transform.rotation.set(0,-Math.atan(course.dx(s)),0)
    transform.scale.set(w,h,.043)
    transform.updateMatrix()
    batch.push([transform.matrix.clone(),color])
  }
  for(const {start,end} of course.bridges) {
    const span=end-start
    const supports=Math.ceil(span/9.5)
    // Paired trestles open out at their feet. The upper chords follow the
    // sampled deck, including bridges on a decreasing-radius bend.
    for(let j=0;j<=supports;j++) {
      const s=start+j*span/supports
      beam(wood,point(s,-3.19,-.21),point(s,3.19,-.21),.27,.28,0x64462d)
      if(j>0&&j<supports) {
        const depth=Math.min(52,span*.68)+3
        for(const side of [-1,1]) {
          const foot=point(s,side*3.53,-depth)
          const top=point(s,side*2.43,-.22)
          beam(wood,top,foot,.41,.41,0x493627)
          beam(wood,top,point(s,-2.8*side,-9),.22,.24,0x68462e)
          if(j>1) {
            const at=s-span/supports
            beam(wood,point(at,side*2.45,-.21),top,.29,.25,0x624636)
            beam(steel,point(at,side*2.55,-10),top,.13,.12,0x483a30)
            beam(steel,point(s,side*2.55,-10),point(at,side*2.43,-.21),.13,.12,0x483a30)
          }
        }
      }
    }
    const painted=course.route.world===2?0xa5421a:course.route.world===3?0xb53724:0x795035
    const high=course.route.world===2?7.7:7.2
    for(const s of [start+2,end-2]) {
      for(const side of [-1,1]){
        const u=side*3.04
        beam(wood,point(s,u,-2.5),point(s,u,high+.7),.34,.43,painted)
        beam(wood,point(s,u,high-1.88),point(s,side*1.32,high),.22,.28,0x583f28)
        for(const off of [.23,1.6,high-1.3,high+.43]){
          beam(steel,point(s,u,off),point(s,u,off+.14),.37,.47,ink)
        }
        beam(bright,point(s,u,.84),point(s,u,1.33),.38,.45,side>0?0xff9836:0xffefcf)
        beam(bright,point(s,u,5.36),point(s,u,5.59),.36,.44,0xffdeb0)
      }
      beam(wood,point(s,-3.57,high),point(s,3.57,high),.47,.44,painted)
      beam(steel,point(s,-3.62,high+.25),point(s,3.62,high+.25),.09,.44,ink)
      for(let i=-2;i<=2;i++) {
        beam(bright,point(s,i*.52-.16,high+.35),point(s,i*.52+.16,high+.35),.075,.071,0xffc982)
      }
    }
    for(const side of [-1,1]) {
      const u=side*3.04
      const n=Math.ceil(span/2.9)
      let last
      for(let j=0;j<=n;j++){
        const fraction=j/n,s=start+2+(span-4)*fraction
        const h=high+.44-4*fraction*(1-fraction)*(high-1.48)
        const joint=point(s,u,h)
        if(last)beam(steel,last,joint,.063,.067,ink)
        if(j>0&&j<n)beam(steel,point(s,side*2.87,.03),joint,.026,.03,0x565250)
        last=joint
      }
    }
    const planks=Math.ceil((end-start)/.31)
    for (let i=0;i<planks;i++) {
      const s=start+(i+.5)*(end-start)/planks
      const shade=.78+rand()*.37
      const tint=new T.Color(0xa67a50).multiplyScalar(shade)
      const position=point(s,0,-.034)
      const ds=(end-start)/planks, dx=course.trackX(s+ds/2)-course.trackX(s-ds/2)
      const dy=course.baseY(s+ds/2)-course.baseY(s-ds/2)
      const matrix=new T.Matrix4().makeBasis(new T.Vector3(5.96,0,0),new T.Vector3(0,.122,0),
        new T.Vector3(-dx*.97,-dy*.97,ds*.97))
      matrix.setPosition(position)
      wood.push([matrix,tint])
    }
    for (const side of [-1,1]) {
      const u=side*2.86,n=Math.ceil((end-start)/3)
      for(let j=0;j<=n;j++) {
        const s=start+j*(end-start)/n
        const base=point(s,u,-.36),top=point(s,u,1)
        beam(wood,base,top,.109,.103,0x6e4732)
        beam(bright,point(s,u,.8),point(s,u,.93),.12,.113,j%2?0xffc55c:0xf3f2ce)
        if(j>0) {
          const prev=s-(end-start)/n
          for(const h of [.42,.77])beam(steel,point(prev,u,h),point(s,u,h),.028,.026,0x434640)
          beam(wood,point(prev,u,.075),point(s,u,.075),.12,.16,0x563c2a)
        }
      }
    }
  }
  for(const fork of course.forks) {
    for(const side of [-1,1]) {
      const color=fork.side===side?orange:blue
      for(const ds of [-28,-12,8,24]) {
        const s=fork.s+ds, u=side*course.widthAt(s)*.947
        const rise=Math.max(0,course.ground(s,course.splitAt(s)*side)-course.ground(s,u))
        beam(steel,point(s,u,-.29),point(s,u,1.25+rise),.057,.057,ink)
        board(bright,s,u,1.09+rise,.21,.34,color)
      }
      const s=fork.s-39
      const u=side*(course.widthAt(s)+.35)
      const h=1.16+Math.max(0,course.ground(s)-course.ground(s,u))
      beam(steel,point(s,u,-.41),point(s,u,h+.27),.087,.087,ink)
      board(steel,s,u,h,1.34,.86,ink)
      const yaw=-Math.atan(course.dx(s))
      const origin=point(s,u,h)
      for(let i=0;i<2;i++) {
        const a=(i-.5)*.47
        function local(x,y) {
          return new T.Vector3(x*side+a,y,.05).applyAxisAngle(up,yaw).add(origin)
        }
        for(const dy of [-.25,.25])beam(bright,local(-.14,dy),local(.13,0),.12,.087,color)
      }
    }
  }
  // Short staggered reflective stakes signal the outside of a tight bend.
  for(let s=38;s<course.route.length-8;s+=14) {
    if(course.forkAt(s)||course.bridgeAt(s)) continue
    const bend=course.bend(s,14)
    if(Math.abs(bend)<.013 && course.route.world!==3) continue
    const u=(bend>0?-1:1)*course.widthAt(s)*1.04
    beam(steel,point(s,u,-.19),point(s,u,.83),.06,.059,ink)
    beam(bright,point(s,u,.57),point(s,u,.79),.071,.069,0xffdb87)
  }
  function batch(list,material,name,cast) {
    if(!list.length){material.dispose();return}
    const mesh=new T.InstancedMesh(new T.BoxGeometry(),material,list.length)
    mesh.name=name
    const color=new T.Color()
    list.forEach(([matrix,c],i)=>{
      mesh.setMatrixAt(i,matrix)
      mesh.setColorAt(i,color.set(c))
    })
    mesh.castShadow=mesh.receiveShadow=cast
    mesh.computeBoundingSphere()
    group.add(mesh)
  }
  const timber=new T.MeshStandardMaterial({roughness:.87})
  timber.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 vTimber;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vTimber=position;
    `)
    shader.fragmentShader='varying vec3 vTimber;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float grain=sin(vTimber.z*126.+sin(vTimber.x*14.+vTimber.z*7.)*1.7+vTimber.y*80.);
      float wear=smoothstep(.36,.5,abs(vTimber.z));
      float nail=1.-smoothstep(.033,.076,length(vec2((abs(vTimber.x)-.417)*17.,abs(vTimber.z)-.21)));
      float strip=1.-smoothstep(.08,.26,abs(abs(vTimber.x)-.067));
      diffuseColor.rgb*=(.83+.066*grain+.042*sin(grain*5.))*(1.-.16*wear-.77*nail-.086*strip);
    `)
  }
  batch(wood,timber,'Timber boardwalks',true)
  batch(steel,new T.MeshStandardMaterial({roughness:.65,metalness:.27}),'Route hardware',true)
  batch(bright,new T.MeshBasicMaterial(),'Reflectors',false)
}
