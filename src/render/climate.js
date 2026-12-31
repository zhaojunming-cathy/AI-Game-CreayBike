import * as T from 'three'
import {HAZE} from './light.js'
import {random} from '../math.js'
import {currentCourse} from '../world/course.js'

const conditions={
  clear:{fog:HAZE,density:.000528,key:0xffebc7,fill:0xd9edff,power:3.5,sky:1.65,exposure:1,filter:0xffffff},
  mist:{fog:0x9facb1,density:.0032,key:0xe9ebdd,fill:0xd6f6ff,power:1.91,sky:2,exposure:.93,filter:0xdfeaf2},
  dusk:{fog:0xcd8b73,density:.00127,key:0xffac65,fill:0xdddeff,power:3.77,sky:1.22,exposure:.92,filter:0xffbaa0},
  rain:{fog:0x72858c,density:.0042,key:0xd0e0eb,fill:0xcad9eb,power:1.55,sky:1.65,exposure:.84,filter:0xb8cbd6},
  snow:{fog:0xadc3d3,density:.0049,key:0xf2f8ff,fill:0xc8e4ff,power:2.14,sky:2.05,exposure:.94,filter:0xe1eeff},
  night:{fog:0x24334c,density:.003,key:0x9ebaff,fill:0x81a1db,power:.61,sky:.76,exposure:.88,filter:0x4c6286}
}

function precipitation(scene,quality) {
  const count=quality==='high'?2700:quality==='medium'?1640:820
  const rng=random(5451)
  const geometry=new T.BufferGeometry()
  const data=new Float32Array(count*3)
  for(let k=0;k<data.length;k++)data[k]=rng()
  geometry.setAttribute('position',new T.BufferAttribute(data,3))
  const uniforms={clock:{value:0},snow:{value:0},height:{value:800}}
  const material=new T.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,
    vertexShader:`
      uniform float clock,snow,height;
      varying float vFade;
      void main(){
        vec3 drift=vec3(1.3*clock+.53*snow*sin(clock*1.76+position.y*92.),-mix(16.,3.5,snow)*clock,.3*clock);
        vec3 box=vec3(38.,22.,38.);
        vec3 p=mod(position*box+drift-cameraPosition+box*.5,box)-box*.5;
        vec4 eye=viewMatrix*vec4(cameraPosition+p,1.);
        vFade=(1.-smoothstep(13.,19.,length(p)))*smoothstep(.48,2.,-eye.z);
        gl_Position=projectionMatrix*eye;
        gl_PointSize=clamp(height*mix(.12,.051,snow)/max(1.,-eye.z),1.,mix(33.,12.,snow));
      }`,
    fragmentShader:`
      uniform float snow;
      varying float vFade;
      void main(){
        vec2 q=gl_PointCoord-.5;
        float drop=1.-smoothstep(.007,.066,abs(q.x-q.y*.21));
        float wet=drop*(1.-smoothstep(.23,.5,abs(q.y)))*.45;
        float powder=(1.-smoothstep(.14,.42,length(q)))*.89;
        gl_FragColor=vec4(vec3(.83,.921,1.),vFade*mix(wet,powder,snow));
      }`
  })
  const mesh=new T.Points(geometry,material)
  mesh.name='Spindrift in the air'
  mesh.frustumCulled=false
  mesh.renderOrder=12
  scene.add(mesh)
  return {mesh,uniforms}
}

export function climate(scene,fg,sky,film,maps,quality) {
  const weather=precipitation(scene,quality)
  const lamp=new T.SpotLight(0xfff1ce,0,62,.61,.71,1.46)
  lamp.name='Handlebar lamp'
  scene.add(lamp,lamp.target)
  const rigs=[scene,fg].map(g=>({
    key:g.children.find(o=>o.isDirectionalLight),
    fill:g.children.find(o=>o.isHemisphereLight),
    strength:g.environmentIntensity
  }))
  function set(name) {
    const c=conditions[name]||conditions.clear
    const night=name==='night'
    const world=currentCourse.route.world
    sky.headlands.visible=world===0
    scene.fog.color.set(c.fog)
    scene.fog.density=c.density*(world===1?1.18:1)
    if (name==='clear' && world===2)scene.fog.color.set(0xdca58a)
    if (name==='clear' && world===3)scene.fog.color.set(0xa5bccb)
    if(world===3&&name!=='night')scene.fog.density*=name==='snow'?.7:1.3
    rigs.forEach(({key,fill,strength},i)=>{
      key.color.set(c.key)
      key.intensity=c.power*(world===3?.87:1)
      fill.color.set(c.fill)
      fill.intensity=c.sky*(world===3?.86:1)
      fill.groundColor.set([0x85936a,0x5f7156,0xb98060,0xa9cfe0][world])
      const stage=i===0?scene:fg
      stage.environmentIntensity=strength*(night?.24:1)
    })
    lamp.intensity=night?235:0
    maps.rainfall.value=name==='rain'?1:0
    maps.region.value=world
    maps.tourTrail.value=currentCourse.route.id==='windward'?0:1
    sky.conditions.tint.value.set(c.filter)
    sky.conditions.polar.value=night && world===3 ? 1:0
    sky.conditions.night.value=night?1:0
    sky.conditions.sunset.value=name==='dusk'?1:0
    film.light.value=c.exposure
    weather.mesh.visible=name==='snow'||name==='rain'
    weather.uniforms.snow.value=name==='snow'?1:0
  }
  function update(p,camera) {
    if(lamp.intensity) {
      // The light travels with the handlebar in either view. A chase
      // lens several metres behind would otherwise flood the rider's back.
      if(p.external)lamp.position.set(p.playerX+.51*Math.sin(p.heading),p.playerY+1.06,-p.s-.51*Math.cos(p.heading))
      else {
        lamp.position.copy(camera.position)
        lamp.position.y-=.44
      }
      const d=p.s+14
      lamp.target.position.set(currentCourse.trackX(d),currentCourse.ground(d)+.23,-d)
    }
    if(weather.mesh.visible) {
      weather.uniforms.clock.value=p.time
      weather.uniforms.height.value=film.screen.height
    }
  }
  return {set,update}
}
