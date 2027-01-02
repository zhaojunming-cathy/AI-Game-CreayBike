import {podiumShot} from './podium.js'
import {racePickups} from '../world/race-items.js'
import {paddock} from '../world/paddock.js'
import {makePeloton} from './peloton.js'
import * as T from 'three'
import {loadSurfaces} from '../world/surfaces.js'
import {createBoulders} from '../world/boulders.js'
import {trailStage} from './trail-stage.js'
import {climate} from './climate.js'
import {meadow} from '../world/meadow.js'
import {makeRidge} from '../world/land.js'
import {createCanopy} from '../world/canopy.js'
import {makeIslands} from '../world/islands.js'
import {createOcean} from '../world/ocean.js'
import {createAtmosphere} from '../world/atmosphere.js'
import {sculptMist} from '../world/mist.js'
import {createCockpit} from '../bike/cockpit.js'
import {createRider} from '../bike/rider.js'
import {lights,HAZE} from './light.js'
import {createFilm} from './film.js'
import {installSunFilter} from './sun-filter.js'
import {baseY,ground,trackX,currentCourse,dx,slopeAt} from '../world/course.js'
import {guidePose} from '../sim/guide.js'
import {trickPose} from '../sim/freestyle.js'
import {clamp} from '../math.js'
import {releaseGpu} from './resources.js'
import {PRECISION_RADIUS} from '../world/trail-model.js'

export async function createStage(canvas,quality='high',progress=()=>{},paint=()=>{},options={}){
  const renderer=options.renderer??new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance',alpha:false})
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=T.PCFSoftShadowMap
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(66,1,.115,4500)
  scene.fog=new T.FogExp2(HAZE,.000528)
  const film=createFilm(renderer,quality)
  const light=lights(scene,quality)
  const fg=new T.Scene(),eye=new T.PerspectiveCamera(64,1,.014,8)
  lights(fg,quality,false)
  const group=new T.Group(),water=new T.Group()
  group.name='Windward';water.name='Pacific'
  scene.add(group,water)
  progress(.12)
  const [maps,ocean,sky,grove]=await Promise.all([
    loadSurfaces(quality),createOcean(water,quality),
    createAtmosphere(scene,quality,film.hdr,options.reflection),createCanopy(group,quality)
  ])
  fg.environment=scene.environment;fg.environmentIntensity=scene.environmentIntensity
  progress(.45,'正在生成山脊和海岸')
  await paint()
  const ridge=makeRidge(group,maps,quality)
  const islands=makeIslands(group,maps,quality,ocean,grove)
  ocean.finish();grove.finish()
  sculptMist(sky,islands.falls)
  progress(.59,'正在装配车辆')
  await paint()
  const mountainBike=createRider(),cockpit=createCockpit()
  const chase=createRider(mountainBike)
  scene.add(mountainBike.root,chase.root)
  let crank=0,wheel=0,last=-1
  // The controls keep a separate near lens but turn under world-space
  // illumination, including the sky reflection used by painted components.
  fg.add(eye);eye.add(cockpit.root)
  const grass=meadow(group,maps,quality)
  grove.bakeShadows(renderer)
  grove.shade(grass.material)
  mountainBike.root.traverse(o=>{if(o.isMesh)grove.shade(o.material,false,null,maps)})
  cockpit.root.traverse(o=>{if(o.isMesh)grove.shadeCockpit?.(o.material,camera.position,maps)})
  const systems=[ridge,grove,grass,islands,createBoulders(group,maps,quality,grove)]
  const weather=climate(scene,fg,sky,film,maps,quality)
  const shade=installSunFilter(scene,light.sun)
  const trails=trailStage(scene,quality,{group,water,ocean,grove,systems},maps,shade)
  canvas.addEventListener('webglcontextlost',()=>{
    releaseGpu(scene,fg)
    ridge.dispose()
    trails.releaseBuffers()
    maps.rootMap.value.dispose()
    film.releaseBuffers()
  })
  const updates=[sky,trails]
  const pickups=racePickups(scene),venue=paddock(scene)
  const peloton=makePeloton(scene,mountainBike)
  const ghost=createRider(mountainBike)
  const silhouette=ghost.root.getObjectByName('Chase bike shadow')
  silhouette.material.dispose()
  silhouette.material=new T.MeshBasicMaterial({color:0x85def5,transparent:true,opacity:.38,depthWrite:false})
  silhouette.castShadow=false
  ghost.root.name='Personal best'
  scene.add(ghost.root)
  let player=null,modelKey='',markJumps=false
  function setCourse(course,condition='clear',bike=null,marked=false){
    markJumps=marked
    trails.change(course,!!bike)
    weather.set(condition)
    cockpit.equip(bike)
    const key=bike?[bike.id,...Object.values(bike.fitted)].join(':'):'classic'
    if(!player || key!==modelKey) {
      player?.dispose()
      player=createRider(null,bike)
      player.root.visible=false
      scene.add(player.root)
      shade(player.root)
      modelKey=key
    }
    last=-1
  }
  setCourse(currentCourse)
  function drawGhost(p) {
    const g=p.ghost
    const distance=g?g.s-p.s:0
    ghost.root.visible=!!g && distance>1.05 && distance<82 && g.mode!=='fall'
    if(!ghost.root.visible)return
    silhouette.material.opacity=.4*clamp((distance-1.05)/3)
    const heading=Math.atan(dx(g.s)+g.du/Math.max(7,g.speed))
    const pitch=g.grounded?slopeAt(g.s,g.u,2.2):Math.atan2(g.vy,Math.max(6,g.speed))*.42+g.balance*.39
    ghost.root.position.set(trackX(g.s)+g.u,g.height,-g.s)
    ghost.root.rotation.set(pitch,-heading,0,'YXZ')
    ghost.update({...g,...trickPose(g),pitch,wheel:currentCourse.metres(g.s)/.366,pedal:g.time*6})
  }
  progress(.7)
  function resize(w,h,dpr=1){
    camera.aspect=eye.aspect=w/h;eye.updateProjectionMatrix();camera.updateProjectionMatrix()
    const dw=Math.max(2,Math.round(w*dpr)),dh=Math.max(2,Math.round(h*dpr))
    renderer.setSize(dw,dh,false);film.resize(dw,dh)
  }
  function draw(p){
    const {s,dt,time,speed}=p
    pickups.update(p,currentCourse)
    venue.update(p,currentCourse)
    const front=peloton.update(p,currentCourse)
    const lead=front||p.lead||guidePose(s,time,speed,dt)
    camera.position.set(p.camX,p.camY,p.camZ??-s)
    camera.rotation.set(p.camPitch,-p.camYaw,p.camRoll,'YXZ')
    eye.quaternion.copy(camera.quaternion)
    camera.fov=p.fov;camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    weather.update(p,camera)
    light.update(trackX(s+6),baseY(s+6),-s-6)
    maps.clockSec.value=time
    maps.jumpCue.value=markJumps?currentCourse.JUMPS.find(at=>at>=s-6&&at<=currentCourse.FINISH)??-1000:-1000
    const target=currentCourse.precision&&currentCourse.gateData.find(g=>g.s>=s-6)
    maps.gateCue.value.set(target?.s??-1000,target?.u??0,PRECISION_RADIUS)
    maps.riderAxis.value.set(lead.x,lead.z,Math.sin(lead.heading),-Math.cos(lead.heading))
    mountainBike.root.visible=!p.field&&p.showGuide!==false
    maps.riderLoad.value=front||mountainBike.root.visible?clamp(1-lead.air*3.2):0
    if(p.external) {
      maps.riderAxis.value.set(p.playerX,-s,Math.sin(p.heading),-Math.cos(p.heading))
      maps.riderLoad.value=clamp(1-p.air*3.2)
    }
    mountainBike.root.position.set(lead.x,lead.y,lead.z)
    mountainBike.root.rotation.set(lead.pitch,-lead.heading,0,'YXZ')
    if(mountainBike.root.visible)mountainBike.update(lead)
    drawGhost(p)
    chase.root.visible=p.cockpit!==false&&!p.fallen
    player.root.visible=!!p.external
    if(chase.root.visible||player.root.visible){
       if(time<last||last<0){wheel=0;crank=0}
       wheel+=speed*dt/.366
       if(!p.air)crank+=speed*dt*.448*Math.max(p.pedal||0,(p.sprint||0)*1.32)
       last=time
       const rider=player.root.visible?player:chase
       rider.root.position.set(p.playerX??trackX(s),p.playerY??ground(s),-s)
       rider.root.rotation.set(p.pitch||0,-(p.heading??p.camYaw),0,'YXZ')
       rider.update({...p,pedal:crank,wheel})
    }
    cockpit.update({...p,aspect:camera.aspect})
    const wheelSource=p.external?{x:p.playerX,y:p.playerY,z:-s,pitch:p.pitch,air:p.air,heading:p.heading,speed}:lead
    for(let sys of updates)sys.update({s,time,camera,dt,speed,lead,wheelSource,visible:p.external?!p.fallen:!!front||mountainBike.root.visible})
    film.draw(scene,camera,p.cockpit===false?null:fg,eye,p)
  }
  const podium=(rows,canvas)=>podiumShot(renderer,rows,canvas,player,peloton.team)
  return {draw,resize,setCourse,podium,scene,camera,eye,renderer,sky,islands,grove,film,fg,light,updates,maps,mountainBike,chase,peloton,
    get falls(){return trails.falls??islands.falls}}
}
