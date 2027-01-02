import * as T from 'three'
import {releaseGpu} from '../render/resources.js'
import {clamp,noise,smooth} from '../math.js'
import {worlds} from '../world/routes.js'
import {createRider} from '../bike/rider.js'

function relief(course) {
  const {world,length,seed}=course.route
  const model=new T.Group()
  const cols=96, rows=240, vertices=[], colors=[], indices=[]
  const shade=new T.Color(),stone=new T.Color([0x163636,0x092e28,0x693931,0x29435c][world])
  const high=new T.Color([0x7c9f56,0x589061,0xde8657,0xcce5fa][world])
  const accent=worlds[world].accent
  const heightAt=s=>(course.baseY(s)-course.baseY(length))*1.76/course.route.drop
  function top(s,delta=0) {
    return new T.Vector3((s/length-.5)*6.6,heightAt(s),course.trackX(s)*.0075+delta)
  }
  function vertex(i,j) {
    const s=length*j/rows
    const d=(i/cols-.5)*3.6
    const center=top(s)
    const east=d-center.z
    const erode=noise(i*.12,j*.075+seed)+noise(i*.32,j*.19)*.31
    const ridgeline=Math.exp(-Math.abs(east)*2.47)
    const profile=center.y*(.56+.44*ridgeline)+(.26*erode+.12)*(1-ridgeline)-Math.abs(east)*.47
    const border=Math.min(cols-i,i,rows-j,j)
    const h=border===0?-.74:Math.max(-.66,profile)
    vertices.push(center.x,h,d)
    const light=smooth(-1.1,2.78,h+erode*.32)*(.77+.23*ridgeline)
    const line=Math.pow(.5+.5*Math.sin(h*93),5)
    shade.copy(stone).lerp(high,light).multiplyScalar((.39+line*.09)*(border===0?.09:1))
    colors.push(shade.r,shade.g,shade.b)
    if(i&&j) {
      const k=j*(cols+1)+i
      indices.push(k-cols-2,k-cols-1,k-1,k-1,k-cols-1,k)
    }
  }
  for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++)vertex(i,j)
  const land=new T.BufferGeometry()
  land.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  land.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  land.setIndex(indices)
  land.computeVertexNormals()
  const surface=new T.MeshStandardMaterial({vertexColors:true,roughness:.94,side:T.DoubleSide})
  surface.onBeforeCompile=shader=>{
    shader.vertexShader='varying float height;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nheight=position.y;')
    shader.fragmentShader='varying float height;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      float t=height*9.;
      float contour=1.-smoothstep(.018,.02+min(.28,fwidth(t)),abs(fract(t)-.5));
      diffuseColor.rgb*=.68+smoothstep(-.75,.4,height)*.32;
      diffuseColor.rgb+=vec3(.034,.041,.036)*contour;
    `)
  }
  model.add(new T.Mesh(land,surface))
  const outline=new T.MeshBasicMaterial({color:0x15292a,side:T.BackSide})
  function routeMark(shape,mat,order){
    const part=new T.Mesh(shape,mat)
    part.renderOrder=order
    part.material.depthTest=false
    part.material.depthWrite=false
    model.add(part)
    return part
  }
  const path=new T.MeshBasicMaterial({color:accent})
  const inactive=new T.MeshBasicMaterial({color:0x8ea4a6})
  function line(from,to,mat,side=0) {
    if(to-from<1)return
    const points=[]
    const count=Math.max(15,Math.ceil((to-from)/5))
    for (let i=0;i<=count;i++) {
      const s=from+(to-from)*i/count
      const q=top(s,course.splitAt(s)*side*.055)
      q.y+=.063
      points.push(q)
    }
    const spline=new T.CatmullRomCurve3(points)
    const thickness=mat===inactive?.013:.033
    routeMark(new T.TubeGeometry(spline,count,thickness+.018,7,false),outline,1)
    routeMark(new T.TubeGeometry(spline,count,thickness,7,false),mat,2)
  }
  line(0,course.START,inactive)
  let through=course.START
  for (const f of course.forks) {
    if(f.s<=course.START || f.s>=course.FINISH)continue
    const a=Math.max(f.start,through),b=Math.min(f.end,course.FINISH)
    line(through,a,path)
    line(a,b,new T.MeshBasicMaterial({color:0xff893b}),f.side)
    line(a,b,new T.MeshBasicMaterial({color:0x5cdfed}),-f.side)
    through=b
  }
  line(through,course.FINISH,path)
  line(course.FINISH,length,inactive)
  for(const s of course.JUMPS) {
    if(s<=course.START||s>=course.FINISH)continue
    const tip=routeMark(new T.ConeGeometry(.061,.138,5),new T.MeshBasicMaterial({color:0xffcc58}),4)
    tip.position.copy(top(s))
    tip.position.y+=.155
    const rim=routeMark(new T.ConeGeometry(.087,.195,5),outline,3)
    rim.position.copy(tip.position)
    rim.position.y+=.005
  }
  for(const s of [course.START,course.FINISH]) {
    const mark=top(s)
    const post=routeMark(new T.CylinderGeometry(.019,.019,.53,8),path,4)
    post.position.copy(mark)
    post.position.y+=.29
    const sphere=new T.SphereGeometry(.105,20,12)
    const sign=routeMark(sphere,new T.MeshBasicMaterial({color:s===course.START?0xff9849:0xfafffb}),6)
    sign.position.copy(mark)
    sign.position.y+=.59
    const rim=routeMark(new T.SphereGeometry(.141,20,12),outline,5)
    rim.position.copy(sign.position)
  }
  for(const g of course.gateData) {
    const dot=routeMark(new T.SphereGeometry(.052,12,8),new T.MeshBasicMaterial({color:0xf5f9ff}),4)
    dot.position.copy(top(g.s,0))
    dot.position.y+=.082
    const ring=routeMark(new T.SphereGeometry(.075,12,8),outline,3)
    ring.position.copy(dot.position)
  }
  model.position.y=-.71
  const samples=[]
  for(let i=0;i<vertices.length;i+=15)samples.push(new T.Vector3().fromArray(vertices,i))
  for(const s of [course.START,course.FINISH])samples.push(top(s).add(new T.Vector3(0,.78,0)))
  model.userData.bounds=samples
  return model
}

function stand(equipment,showRider=false) {
  const model=new T.Group()
  const bike=createRider(null,equipment,!showRider,'showroom')
  bike.update({pedal:showRider?-.17:-1.52})
  bike.root.rotation.y=-Math.PI/2
  model.add(bike.root)
  const base=new T.Mesh(new T.CylinderGeometry(1.08,1.14,.066,96),
    new T.MeshStandardMaterial({color:0x182830,metalness:.52,roughness:.63}))
  base.position.y=-.034
  base.receiveShadow=true
  model.add(base)
  const edge=new T.Mesh(new T.TorusGeometry(1.079,.003,8,144),new T.MeshBasicMaterial({color:equipment.color}))
  edge.rotation.x=Math.PI/2
  edge.position.y=.001
  model.add(edge)
  // Radial reference marks on the stand make changes in yaw easy to read.
  const ticks=new T.InstancedMesh(new T.BoxGeometry(.009,.002,.04),
    new T.MeshBasicMaterial({color:0x859ea8}),96)
  const marker=new T.Object3D()
  for(let i=0;i<96;i++){
    const turn=i*Math.PI/48
    marker.position.set(Math.sin(turn)*1.046,.002,Math.cos(turn)*1.046)
    marker.rotation.y=turn
    marker.scale.set(i%8===0?2.4:1,1,i%8===0?1:.36)
    marker.updateMatrix()
    ticks.setMatrixAt(i,marker.matrix)
  }
  model.add(ticks)
  const floor=new T.Mesh(new T.CylinderGeometry(1.136,1.12,.054,96),new T.MeshStandardMaterial({color:0x0b171d,roughness:.72}))
  floor.position.y=-.094
  model.add(floor)
  for(const offset of [-.614,.614]) {
    const contact=new T.Mesh(new T.CircleGeometry(.16,32),new T.ShaderMaterial({
      transparent:true,depthWrite:false,
      vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:'varying vec2 v;void main(){gl_FragColor=vec4(.002,.004,.005,.82*(1.-smoothstep(.04,.51,distance(v,vec2(.5)))));}'
    }))
    contact.rotation.x=-Math.PI/2
    contact.position.set(offset,.002,0)
    contact.scale.y=.55
    model.add(contact)
  }
  const brace=new T.Mesh(new T.CylinderGeometry(.018,.021,.39,12),new T.MeshStandardMaterial({color:0x20272b,metalness:.58}))
  brace.rotation.x=-.51
  brace.position.set(-.166,.17,.108)
  model.add(brace)
  model.position.y=showRider?-.76:-.38
  const samples=[]
  for(let i=0;i<72;i++) {
    const a=i/72*Math.PI*2
    for(const y of [0,-.12])samples.push(new T.Vector3(1.14*Math.cos(a),y,1.14*Math.sin(a)))
  }
  for(const x of [-.68,.57])for(const z of [-.39,.39])samples.push(new T.Vector3(x,1.06,z))
  if(showRider){
    for(const x of [-.26,.53])for(const z of [-.26,.26])samples.push(new T.Vector3(x,1.78,z))
  }
  model.userData.bounds=samples
  return model
}

function disposeModel(model) {
  if(!model)return
  const resources=new Set()
  model.traverse(node=>{
    if(node.isMesh){
      if(node.isInstancedMesh)resources.add(node)
      resources.add(node.geometry)
      resources.add(node.material)
      if(node.material.roughnessMap)resources.add(node.material.roughnessMap)
      if(node.skeleton)resources.add(node.skeleton)
    }
  })
  for(const object of resources)object.dispose()
  model.removeFromParent()
}

// Draw this behind the geometry rather than tinting the bike with a CSS
// overlay. Edge colours match the renderer clear colour, even on tall screens.
function lightBox(){
  const mat=new T.ShaderMaterial({
    uniforms:{vehicle:{value:1},aspect:{value:1},tint:{value:new T.Color()}},
    depthTest:false,depthWrite:false,toneMapped:false,
    vertexShader:'varying vec2 point;void main(){point=uv;gl_Position=vec4(position.xy,0.998,1.);}',
    fragmentShader:`varying vec2 point;
      uniform vec3 tint;
      uniform float vehicle,aspect;
      void main(){
        vec2 pos=(point-.5)*vec2(aspect,1.);
        vec3 base=vec3(16.,33.,41.)/255.;
        vec2 edge=min(point,1.-point);
        float fade=smoothstep(0.,.18,edge.x)*smoothstep(0.,.13,edge.y);
        float spot=exp(-4.7*dot(pos,pos));
        vec3 colour=mix(vec3(.075,.129,.149),vec3(.165,.245,.28),vehicle);
        colour+=.08*tint;
        vec2 g=pos*14.;
        float depth=max(.05,.46-point.y);
        if(vehicle>.5)g=vec2(pos.x*2.5/depth,2./depth);
        vec2 lines=abs(fract(g-.5)-.5)/max(vec2(.001),fwidth(g));
        float grid=1.-min(1.,min(lines.x,lines.y));
        float mask=mix(.56,smoothstep(.07,.25,depth),vehicle);
        float shine=vehicle*exp(-65.*pow(abs(point.y-.32),2.));
        vec3 rgb=base+fade*(colour*spot*(.79+.37*shine)+vec3(.052)*mask*grid);
        gl_FragColor=vec4(rgb,1.);
      }`
  })
  const sheet=new T.Mesh(new T.PlaneGeometry(2,2),mat)
  sheet.frustumCulled=false
  sheet.renderOrder=-100
  return sheet
}

// Use the game's existing WebGL context. Only redraw while dragging,
// choosing a different build or changing the dimensions of the viewport.
export function createShowroom(stage) {
  const {renderer}=stage
  const scene=new T.Scene()
  const box=lightBox()
  scene.add(box)
  renderer?.domElement.addEventListener('webglcontextlost',()=>releaseGpu(scene))
  scene.background=new T.Color(0x102129)
  scene.environment=stage.scene?.environment??null
  scene.environmentIntensity=stage.film?.hdr?.48:1.8
  const camera=new T.PerspectiveCamera(34,1,.015,65)
  const main=new T.DirectionalLight(0xffebc9,2.72)
  main.position.set(3,5,3)
  const rim=new T.DirectionalLight(0xa4eaff,2.42)
  rim.position.set(-3,4,-4)
  const fill=new T.HemisphereLight(0xe2f6ff,0x83a5ad,1.34)
  const key=new T.DirectionalLight(0xffffff,.72)
  key.position.set(0,2.5,5)
  scene.add(main,rim,fill,key)
  main.castShadow=true
  main.shadow.mapSize.set(1024,1024)
  Object.assign(main.shadow.camera,{left:-1.6,right:1.6,bottom:-1.6,top:1.6,near:1,far:12})
  main.shadow.camera.updateProjectionMatrix()
  main.shadow.bias=-.00032
  main.shadow.normalBias=.004
  let node,model,vehicle=false,yaw=0,tilt=0,zoom=1,lastKind=''
  function clear() {
    disposeModel(model)
    model=null
    node=null
  }
  function draw() {
    if(!model||!node?.isConnected)return
    const rect=node.getBoundingClientRect()
    if(!rect.width||!rect.height)return
    camera.aspect=rect.width/rect.height
    box.material.uniforms.aspect.value=camera.aspect
    const direction=new T.Vector3(Math.sin(yaw)*Math.cos(tilt),Math.sin(tilt),Math.cos(yaw)*Math.cos(tilt))
    const right=new T.Vector3().crossVectors(camera.up,direction).normalize()
    const up=new T.Vector3().crossVectors(direction,right)
    const ray=new T.Vector3()
    const half=Math.tan(camera.fov*Math.PI/360)
    let radius=0
    // Fit the projected silhouette, including the near rim of the turntable
    // and the top flag. Width alone crops both when the display turns.
    for(const point of model.userData.bounds){
      ray.copy(point).add(model.position)
      const extent=Math.max(Math.abs(ray.dot(right))/camera.aspect,Math.abs(ray.dot(up)))
      radius=Math.max(radius,ray.dot(direction)+extent/half)
    }
    const d=radius*(vehicle?1.025:1.05)/zoom
    camera.position.copy(direction).multiplyScalar(d)
    camera.lookAt(0,0,0)
    main.castShadow=vehicle
    camera.updateProjectionMatrix()
    if(stage.drawModel)return stage.drawModel(model,camera,rect)
    const ratio=renderer.domElement.width/innerWidth
    const x=rect.left*ratio,y=(innerHeight-rect.bottom)*ratio
    renderer.setRenderTarget(null)
    renderer.setViewport(0,0,renderer.domElement.width,renderer.domElement.height)
    renderer.setClearColor(0x102129,1)
    renderer.clear()
    renderer.setViewport(x,y,rect.width*ratio,rect.height*ratio)
    renderer.render(scene,camera)
    renderer.setViewport(0,0,renderer.domElement.width,renderer.domElement.height)
    renderer.setClearColor(0x000000,1)
  }
  function show(element,kind,subject) {
    clear()
    node=element
    vehicle=kind!=='map'
    box.material.uniforms.vehicle.value=vehicle?1:0
    box.material.uniforms.tint.value.set(vehicle?subject.color:worlds[subject.route.world].accent)
    if(kind!==lastKind) {
      yaw=kind==='rider'?.72:vehicle?.33:.34
      tilt=kind==='rider'?.08:vehicle?.17:.65
      zoom=1
      lastKind=kind
    }
    model=vehicle?stand(subject,kind==='rider'):relief(subject)
    scene.add(model)
    const inspect=node.parentElement.querySelector('.inspect-bike')
    function syncLens(){
      if(!inspect)return
      const enlarged=zoom>1.02
      inspect.title=enlarged?'查看全车':'放大细节'
      inspect.setAttribute('aria-label',inspect.title)
      inspect.querySelector('use').setAttribute('href',enlarged?'#i-zoom-out':'#i-zoom-in')
    }
    const scale=value=>{
      zoom=clamp(value,.74,1.85)
      syncLens()
      draw()
    }
    if(inspect)inspect.onclick=()=>scale(zoom>1.02?1:1.65)
    syncLens()
    const pointers=new Map()
    let drag,pinch
    function resetDrag(){
      const [a,b]=pointers.values()
      drag=a&&{x:a.x,y:a.y,yaw,tilt}
      pinch=b&&{initial:Math.max(1,Math.hypot(b.x-a.x,b.y-a.y)),zoom}
    }
    node.onpointerdown=e=>{
      node.setPointerCapture(e.pointerId)
      pointers.set(e.pointerId,{x:e.clientX,y:e.clientY})
      resetDrag()
    }
    node.onpointermove=e=>{
      if(!pointers.has(e.pointerId))return
      pointers.set(e.pointerId,{x:e.clientX,y:e.clientY})
      if(pinch){
        const [a,b]=pointers.values()
        return scale(pinch.zoom*Math.hypot(b.x-a.x,b.y-a.y)/pinch.initial)
      }
      yaw=drag.yaw+(drag.x-e.clientX)*.009
      tilt=clamp(drag.tilt+(e.clientY-drag.y)*.007,.046,1.46)
      draw()
    }
    node.onlostpointercapture=node.onpointercancel=node.onpointerup=e=>{
      if(pointers.delete(e.pointerId))resetDrag()
    }
    node.onwheel=e=>{
      if(node.closest('#hubContent').scrollHeight>node.closest('#hubContent').clientHeight&&!e.ctrlKey)return
      e.preventDefault()
      scale(zoom*Math.exp(-e.deltaY*.0017))
    }
    node.ondblclick=()=>{yaw=kind==='rider'?.72:vehicle?.33:.34;tilt=kind==='rider'?.08:vehicle?.17:.65;scale(1)}
    draw()
  }
  return {draw,show,clear}
}
