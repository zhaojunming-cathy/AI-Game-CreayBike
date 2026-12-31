import * as T from 'three'
import {bell} from '../math.js'
import { makeArms, makeBars, makeFork, makeFrame, makeWheel, AXLE, RADIUS } from './cockpit-geometry.js'

const { clamp, lerp, smoothstep } = T.MathUtils
const { sin } = Math
const TAU = Math.PI * 2

const grain = /* glsl */ `
  varying vec3 vLocal;
  float grain(vec3 p) {
    p = fract(p*vec3(.1031,.1030,.0973));
    p += dot(p,p.yxz+33.33);
    return fract((p.x+p.y)*p.z);
  }
`

function hardware(pull,travel,blur) {
  const material=new T.MeshStandardMaterial({ vertexColors:true, fog:false })
  material.userData.paint={value:new T.Color(0x182532)}
  material.userData.grip={value:new T.Color()}
  material.userData.stripe={value:new T.Color()}
  material.userData.accent={value:new T.Color()}
  material.userData.custom={value:new T.Vector2()}
  material.onBeforeCompile = shader=>{
    shader.uniforms.brakePull=pull
    shader.uniforms.forkTravel=travel
    shader.uniforms.treadBlend=blur
    shader.uniforms.bikePaint=material.userData.paint
    shader.uniforms.gripTint=material.userData.grip
    shader.uniforms.stripeTint=material.userData.stripe
    shader.uniforms.accentTint=material.userData.accent
    shader.uniforms.customFinish=material.userData.custom
    shader.vertexShader = `
      uniform float forkTravel;
      uniform float treadBlend;
      attribute vec3 finish;
      varying vec3 vFinish;
      varying vec3 vLocal;
      uniform float brakePull;
    ` + shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vFinish=finish;
      vLocal=position;
      float lever = finish.z==1. ? smoothstep(205.,272.,abs(position.x))*brakePull : 0.;
      transformed += lever*vec3(-1.3*sign(position.x),2.5,9.3);
      // Flexible front brake line terminates at the moving fork lower.
      if(finish.z==2.) transformed.yz += forkTravel*smoothstep(58.,264.,-position.y)*vec2(1.,.55);
      // Blend fast, sub-pixel tread toward a continuous rotating tyre shell.
      if(finish.z==-1.) transformed.yz*=1.+.01*treadBlend*smoothstep(343.,362.,length(position.yz));
      if(finish.z==-2.) transformed*=1.-vec3(.12,.056,.056)*treadBlend;
    `)
    shader.fragmentShader=grain+`
      uniform vec3 bikePaint, gripTint, stripeTint, accentTint;
      uniform vec2 customFinish;
      uniform float treadBlend;
      varying vec3 vFinish;
    `+shader.fragmentShader
      .replace('#include <roughnessmap_fragment>',`
        float grit = grain(floor(vLocal*1.8));
        if(abs(vFinish.y-.44)<.002 && abs(vFinish.x-.37)<.002) diffuseColor.rgb=bikePaint;
        if(vFinish.z==3. && customFinish.x>.5) diffuseColor.rgb=gripTint*(vFinish.y>.5?1.3:.96);
        if(abs(vFinish.y-.28)<.01) {
          float x=abs(vLocal.x);
          if(customFinish.y>.5 && x>58. && x<151.) {
            float mark=x+vLocal.y*.48;
            if(mark>70. && mark<122. && mod(mark-70.,19.)<13.) diffuseColor.rgb=stripeTint;
            if(mark>128. && mark<136.) diffuseColor.rgb=accentTint;
          } else if(x>73. && x<104.) {
            float band=mod(x+vLocal.y*.37,11.);
            if(band<6.) diffuseColor.rgb=mix(diffuseColor.rgb,bikePaint,.81);
          }
        }
        float roughnessFactor = vFinish.x + .06*(grit-.5);
        diffuseColor.rgb *= .91+.18*grit;
        // Dust highlights in the weave, softer contact darkening under the hand.
        float dust = grain(floor(vLocal*vec3(.59,.37,.57)));
        if(vFinish.y>.2 && vFinish.y<.62) diffuseColor.rgb += smoothstep(.965,1.,dust)*.015;
        float contact=1.-.4*smoothstep(234.,279.,abs(vLocal.x));
        diffuseColor.rgb*=contact;
        // Fine bias-ply weave, gradually filtered when individual strands are below pixel size.
        float pixelWidth = length(fwidth(vLocal));
        float twill = cos(vLocal.x*2.+vLocal.z*2.5)*cos(vLocal.x*2.-vLocal.z*2.5)
          * (1.-smoothstep(.32,1.62,pixelWidth));
        if (abs(vFinish.y-.28) < .01) {
          diffuseColor.rgb *= 1.+.14*twill;
          roughnessFactor += .04*twill;
        }
        if (vFinish.z<-.5) {
          float x = abs(vLocal.x);
          float grooves = smoothstep(0.,2.8,min(x,abs(x-14.)));
          float dirt = .77+.23*sin(.73*x+1.3)+.17*sin(1.95*x);
          diffuseColor.rgb *= mix(1.,.61+1.1*grooves*dirt,treadBlend);
          roughnessFactor -= .12*grooves*treadBlend;
        }
      `)
      .replace('#include <metalnessmap_fragment>','float metalnessFactor = vFinish.y;')
  }
  return material
}

function skin(pull,pose) {
  const material=new T.MeshStandardMaterial({ vertexColors:true,roughness:.49,metalness:0,fog:false })
  material.userData.glove={value:new T.Color()}
  material.userData.wear={value:0}
  material.onBeforeCompile=shader=>{
    shader.uniforms.brakePull=pull
    shader.uniforms.handRelief={value:material.userData.relief}
    shader.uniforms.glove=material.userData.glove
    shader.uniforms.wear=material.userData.wear
    shader.uniforms.armPose=pose
    const bindings=`
      varying float vVisibility;
      varying vec3 vDorsal;
      varying vec3 vAxisX;
      varying vec3 vAxisZ;
    `
    shader.vertexShader=bindings+`
      attribute float visibility;
      uniform vec2 armPose;
      uniform float brakePull;
      attribute float brakeWeight;
      varying vec3 vLocal;
    ` + shader.vertexShader.replace('#include <beginnormal_vertex>',`
      #include <beginnormal_vertex>
      float side=sign(position.x);
      float flex=(armPose.x+side*armPose.y)*smoothstep(102.,181.,position.z);
      mat2 bend=mat2(cos(flex),sin(flex),-sin(flex),cos(flex));
      objectNormal.yz=bend*objectNormal.yz;
      vec2 uvLocal=mat2(.990216,-.139543,.139543,.990216)*vec2(abs(position.x)-304.,position.z-34.);
      vDorsal=vec3((uvLocal+vec2(56.,40.))/vec2(128.,256.),smoothstep(.12,.85,normal.y));
      vAxisX=normalize(normalMatrix*vec3(.990216*side,0.,.139543));
      vAxisZ=normalize(normalMatrix*vec3(-.139543*side,0.,.990216));
    `).replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vLocal=position;
      const vec2 wrist=vec2(32.,109.);
      transformed.yz=bend*(transformed.yz-wrist)+wrist;
      vVisibility=visibility;
      transformed += brakeWeight*brakePull*vec3(-1.3*sign(position.x),2.5,9.3);
    `)
    shader.fragmentShader=grain+bindings+'uniform vec3 glove; uniform float wear; uniform sampler2D handRelief;\n'+shader.fragmentShader
      .replace('#include <color_fragment>',`
        #include <color_fragment>
        vec4 relief = texture2D(handRelief,vDorsal.xy);
        diffuseColor.rgb *= 1.+vDorsal.z*((relief.b-.5)*1.14-relief.a*vec3(.118,.032,.013));
        float pores=grain(floor(vLocal*1.9));
        float freckle=grain(floor(vLocal*.55));
        diffuseColor.rgb *= .93+.094*pores+.046*freckle-.18*smoothstep(.957,1.,freckle);
        // Sparse, fine forearm hair fades before subpixel detail can shimmer.
        vec2 uv = vec2(abs(vLocal.x)+vLocal.y*.43-.24*vLocal.z, vLocal.z);
        vec2 cells = uv*vec2(.28,.15);
        float hair = grain(vec3(floor(cells),.37));
        vec2 q = fract(cells)-.5;
        float line = abs(q.x + .31*(hair-.5) + .32*q.y*q.y);
        float fine = (1.-smoothstep(.026,.092,line))*(1.-smoothstep(.21,.5,abs(q.y)));
        fine *= smoothstep(.2,.68,hair)*smoothstep(91.,160.,vLocal.z);
        diffuseColor.rgb *= 1.-.25*fine*(1.-smoothstep(.46,1.31,fwidth(uv.x)));
        if(wear>.5) {
          float z=vLocal.z;
          float backing=smoothstep(16.,34.,vLocal.y);
          float seam=step(.6,fract((abs(vLocal.x)+z*.26)*.054));
          vec3 cloth=glove*(.52+.26*backing+.19*pores+.18*relief.b);
          cloth=mix(cloth,vec3(.016,.021,.025),.82*(1.-smoothstep(4.,15.,z)));
          cloth=mix(cloth,vec3(.012,.016,.021),smoothstep(82.,86.,z));
          cloth+=seam*.33*backing*smoothstep(41.,46.,z)*(1.-smoothstep(59.,65.,z));
          cloth+=glove*.7*step(96.,z)*step(z,101.);
          diffuseColor.rgb=mix(cloth,diffuseColor.rgb,smoothstep(112.,115.,z));
        }
      `)
      .replace('#include <normal_fragment_maps>',`
        #include <normal_fragment_maps>
        vec2 slopes = (relief.rg-.5)*vDorsal.z*.72;
        normal=normalize(normal + slopes.x*vAxisX + slopes.y*vAxisZ + vec3(pores-.5,freckle-.5,.0)*.073);
      `)
      .replace('#include <opaque_fragment>',`
        // Small warm wrap term for the thin, grazing edge of the knuckles.
        outgoingLight *= mix(.52,1.05,vVisibility);
        float skinRim = pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),2.);
        outgoingLight *= 1.+skinRim*vec3(.18,.082,.04);
        #include <opaque_fragment>
      `)
  }
  return material
}

/**
 * Camera space, 64° vertical field of view. All mechanical dimensions
 * stay fixed. Framing uses a dolly so a phone can still show both hands.
 */
export function createCockpit() {
  const root=new T.Group()
  root.name='Downhill cockpit'
  const bike=new T.Group()
  bike.scale.setScalar(.001)
  root.add(bike)
  const pull={value:0}
  const armPose={value:new T.Vector2()},forkTravel={value:0},treadBlend={value:0}
  const hard=hardware(pull,forkTravel,treadBlend)
  const turning=new T.Group()
  turning.position.set(0,0,42)
  const bars=makeBars(hard), arms=makeArms(skin(pull,armPose))
  const axle=new T.Group(), fork=makeFork(hard), wheel=makeWheel(hard)
  wheel.position.set(...AXLE)
  axle.add(fork,wheel)
  const pivot=new T.Group()
  pivot.position.z=-42
  pivot.add(bars,arms,axle)
  turning.add(pivot)
  const frame=makeFrame(hard)
  let spec=null
  function equip(bikeSpec) {
    spec=bikeSpec
    hard.userData.paint.value.set(spec?.color??0x182532)
    hard.userData.grip.value.set(spec?.gripStyle?.color??0x11151c)
    hard.userData.stripe.value.set(spec?.decal?.primary??0)
    hard.userData.accent.value.set(spec?.decal?.accent??0)
    hard.userData.custom.value.set(spec?.fitted.grips??0,spec?.fitted.decal??0)
    arms.material.userData.wear.value=spec?.kit.glove?1:0
    arms.material.userData.glove.value.set(spec?.kit.glove??0x111921)
    bars.scale.x=arms.scale.x=spec?.bar??1
    const radius=(spec?.frontRadius??.366)/.366
    wheel.scale.set([1,.87,1.11,1.04][spec?.fitted.tires??0],radius,radius)
  }
  bike.add(frame,turning)
  const axis=new T.Vector3(0,1,.55).normalize()
  let last=-1, wheelAngle=0, steer=0, compression=0, bodyLoad=0, stroke=0, flight=0

  let contact=-10,drop=0,clearance=0,wasAir=false

  function update(p={}) {
    const {
      time=0, dt=0, speed=0, pitch=0, lean=0, air=0, vy=0,
      aspect=1, rough=0, spin=0, hit=0, reducedMotion=false, camRoll=0, preload=0
    }=p
    const snap=last<0 || time<last || Math.abs(time-last)>.25
    const ease=k=>snap ? 1 : 1-Math.exp(-k*dt)
    last=time
    steer=lerp(steer,clamp(p.steer || 0,-1,1),ease(13))
    pull.value=lerp(pull.value,clamp(Math.max(p.brake||0,p.rear||0),0,1),ease(22))
    compression=lerp(compression,clamp(p.compress || 0,-.23,1),ease(28))
    // Hands take the first load. The slower body response lets the bar rebound.
    bodyLoad=lerp(bodyLoad,compression,ease(6.5))
    const impact=.053*(compression-bodyLoad)
    // The front tyre settles before the rider's arms. Keep the slower
    // transfer of weight tied to actual landing energy and time of contact.
    if(snap){contact=-10;clearance=drop=0;wasAir=false}
    if(air>.003){clearance=Math.max(clearance,air);wasAir=true}
    else if(wasAir){
      contact=time;drop=smoothstep(clearance,.5,2.3)
      clearance=0;wasAir=false
    }
    const unload=drop*bell(time-contact,.56,.22)
    const airborne = smoothstep(air,0,.42)
    // A downhill landing can have a negative world-space vertical velocity
    // while the rider is still rising relative to the trail.
    const separation=vy-speed*sin(pitch)
    stroke=lerp(stroke,clamp(separation*.074,-.64,.58)*airborne,ease(12))
    flight=lerp(flight,airborne,ease(12))
    const move=smoothstep(speed,.2,8)*smoothstep(time,0,.53)
    const gain=reducedMotion ? .18 : 1
    const hum=gain*move*(1-flight)*(.3+.7*clamp(rough,0,1))
    const chatter=(sin(time*37.)*.33+sin(time*69.)*.19+sin(time*24.2)*.48)*hum
    const breathe=gain*(.15+.85*move)
    // The rider shifts their weight beneath the head on uneven ground.
    // With deliberate steering or while airborne, the hands settle.
    const sway=.42*sin(time*1.7+2.2)+.46*sin(time*2.9+1.01)+.12*sin(time*4.91+.8)
    // The approach sweeps left, right, then across the landing shoulder.
    // Preload the outer arm on these banks. Braking changes when each arrives,
    // and active steering takes precedence over the coasting body language.
    const s=p.s??-1000,approach=p.s==null?0:1-smoothstep(s,236,261)
    const shift=.10*bell(s,13,13)+.55*bell(s,33,12)+.99*bell(s,62,13)
      -1.04*bell(s,100,21)+.36*bell(s,140,14)+.15*bell(s,173,15)
      -1.15*bell(s,211,17)-.62*bell(s,234,11)
    const rhythm=lerp(sway,shift,.87*approach*move)
    const balance=rhythm*breathe*(1-.76*flight)*(1-.91*Math.abs(steer))
    const shock=hit*gain*sin(47*time)
    const bodyLean=clamp(.52*lean*(1-.68*flight)+.086*steer,-.248,.248)
    const trick=sin(TAU*spin)*Math.sin(Math.PI*spin)*gain
    const load=preload*breathe*(1-.81*Math.abs(steer))+(p.press||0)*.87
    const yaw=-.122*steer+.109*balance+.014*chatter+.143*trick+.034*shock+.062*load
    const rawRoll=-bodyLean*(.57+.43*gain)+.19*balance+.028*chatter+.109*trick+.051*gain+.031*shock+.123*load+.047*flight*gain-.46*clamp(camRoll,-.18,.18)*gain
    // A tilted steerer also affects apparent roll. Ease their sum towards 21°
    // so the leading hand stays visible in hard, airborne turns.
    const tilt=Math.abs(rawRoll+yaw)
    const roll=tilt<.23 ? rawRoll : Math.sign(rawRoll+yaw)*(.23+.135*Math.tanh((tilt-.23)/.135))-yaw
    const ground=move*(1-flight)
    const pump=ground*(.43*sin(time*1.27+2.4)+.28*sin(time*3.45-.62)+.29*sin(time*.94-1.65))
    const crouch=ground*(.022-.031*smoothstep(-pitch,.41,.71))
    const reach=move*(1-flight)*(.066*bell(s,33,11)+.082*bell(s,65,13)-.043*bell(s,219,20))
    const extension=(.083*unload+reach)*(1-.75*Math.abs(steer))*(1-.22*smoothstep(aspect,1,2.1))
    const rise = (impact+flight*.022+stroke*.022+compression*.034+chatter*.011+.033*pump+crouch-.021*load-extension
      +.006*breathe*sin(time*4.75)-.008*pull.value+.042*smoothstep(tilt,.15,.36)+.009*shock)*gain

    const narrow=Math.max(1,.94/Math.max(aspect,.32))
    const wide=smoothstep(aspect,1,2.1)
    const distance=.823*narrow-.112*wide+.013*pump*gain+.16*((spec?.wheelbase??1)-1)
    const height=.443+.038*(1-1/narrow)-.015*wide
    const slide = (-steer*.023+.051*balance+.004*chatter+.041*trick+.033*load)/narrow
    root.position.set(slide,-distance*height+rise,-distance+.023*gain*compression)
    root.rotation.set(.321+.118*pitch+.116*stroke*gain+.132*flight*gain
      +.038*chatter-.048*pull.value+.23*(p.balance||0)*flight, -.026*steer-.04*(p.skid||0)*steer,roll,'ZXY')
    turning.quaternion.setFromAxisAngle(axis,yaw)
    armPose.value.set(.085+.15*compression+.042*flight+.057*load,.5*roll)
    const travel=clamp(19-17*flight+56*compression*(spec?.travel??1)+17*pull.value+10*chatter+19*load,0,91)
    forkTravel.value=travel
    treadBlend.value=smoothstep(speed,1.2,6.4)
    axle.position.set(0,travel,travel*.55)
    wheelAngle = snap ? 0 : (wheelAngle-speed*dt*1000/(RADIUS*wheel.scale.y))%TAU
    wheel.rotation.x=wheelAngle
  }
  update()
  function dispose() {
    for(const o of [bars,arms,fork,wheel,frame]) o.geometry.dispose()
    arms.material.userData.relief.dispose()
    arms.material.dispose()
    hard.dispose()
    root.removeFromParent()
  }
  return {root,update,dispose,equip}
}
