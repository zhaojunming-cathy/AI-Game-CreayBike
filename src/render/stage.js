import * as T from 'three'
import {loadSurfaces} from '../world/surfaces.js'
import {createBoulders} from '../world/boulders.js'
import {gates} from '../world/gates.js'
import {createRoost} from '../world/roost.js'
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
import {baseY,ground,trackX} from '../world/course.js'
import {guidePose} from '../sim/guide.js'
import {clamp} from '../math.js'

export async function createStage(canvas,quality='high',progress=()=>{}){
  const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance',alpha:false})
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=T.PCFSoftShadowMap
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(66,1,.115,4500)
  scene.fog=new T.FogExp2(HAZE,.000528)
  const film=createFilm(renderer,quality)
  const light=lights(scene,quality)
  const fg=new T.Scene(),eye=new T.PerspectiveCamera(64,1,.014,8)
  lights(fg,quality,false)
  progress(.12)
  const [maps,ocean,sky,grove]=await Promise.all([loadSurfaces(quality),createOcean(scene,quality),createAtmosphere(scene,quality,film.hdr),createCanopy(scene,quality)])
  fg.environment=scene.environment;fg.environmentIntensity=scene.environmentIntensity
  progress(.44)
  const ridge=makeRidge(scene,maps,quality)
  const islands=makeIslands(scene,maps,quality,ocean,grove)
  ocean.finish();grove.finish()
  sculptMist(sky,islands.falls)
  const mountainBike=createRider(),cockpit=createCockpit()
  const chase=createRider(mountainBike)
  scene.add(mountainBike.root,chase.root)
  let crank=0,wheel=0,last=-1
  // The controls keep a separate near lens but turn under world-space
  // illumination, including the sky reflection used by painted components.
  fg.add(eye);eye.add(cockpit.root)
  const grass=meadow(scene,maps,quality)
  grove.bakeShadows(renderer)
  grove.shade(grass.material)
  mountainBike.root.traverse(o=>{if(o.isMesh)grove.shade(o.material,false,null,maps)})
  cockpit.root.traverse(o=>{if(o.isMesh)grove.shadeCockpit?.(o.material,camera.position,maps)})
  const updates=[ridge,ocean,sky,grove,grass,islands,createBoulders(scene,maps,quality,grove),gates(scene,grove),createRoost(scene,quality)]
  installSunFilter(scene,light.sun)
  progress(.7)
  function resize(w,h,dpr=1){
    camera.aspect=eye.aspect=w/h;eye.updateProjectionMatrix();camera.updateProjectionMatrix()
    const dw=Math.max(2,Math.round(w*dpr)),dh=Math.max(2,Math.round(h*dpr))
    renderer.setSize(dw,dh,false);film.resize(dw,dh)
  }
  function draw(p){
    const {s,dt,time,speed}=p
    const lead=p.lead||guidePose(s,time,speed,dt)
    camera.position.set(p.camX,p.camY,-s)
    camera.rotation.set(p.camPitch,-p.camYaw,p.camRoll,'YXZ')
    eye.quaternion.copy(camera.quaternion)
    camera.fov=p.fov;camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    light.update(trackX(s+6),baseY(s+6),-s-6)
    maps.clockSec.value=time
    maps.riderAxis.value.set(lead.x,lead.z,Math.sin(lead.heading),-Math.cos(lead.heading))
    maps.riderLoad.value=clamp(1-lead.air*3.2)
    mountainBike.root.position.set(lead.x,lead.y,lead.z)
    mountainBike.root.rotation.set(lead.pitch,-lead.heading,0,'YXZ')
    mountainBike.update(lead)
    chase.root.visible=p.cockpit!==false&&!p.fallen
    if(chase.root.visible){
       if(time<last||last<0){wheel=0;crank=0}
       wheel+=speed*dt/.366
       if(!p.air)crank+=speed*dt*.448*(p.pedal||0)
       last=time
       chase.root.position.set(p.playerX??trackX(s),p.playerY??ground(s),-s)
       chase.root.rotation.set(p.pitch||0,-(p.heading??p.camYaw),0,'YXZ')
       chase.update({...p,pedal:crank,wheel})
    }
    cockpit.update({...p,aspect:camera.aspect})
    for(let sys of updates)sys.update({s,time,camera,dt,speed,lead})
    film.draw(scene,camera,p.cockpit===false?null:fg,eye,p)
  }
  return {draw,resize,scene,camera,eye,renderer,sky,islands,grove,film,fg,light,updates,maps,mountainBike,chase}
}
