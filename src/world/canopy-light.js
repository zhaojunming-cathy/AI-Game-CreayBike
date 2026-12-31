// Sun visibility from the fixed rock faces, ridges and tree crowns. This atlas
// covers the whole playable island chain. The rider keeps the sharper local
// moving shadow map and is never frozen into this static pass.
import * as T from 'three'
import {cloudShadowGLSL} from './weather.js'
import { SUN } from '../render/light.js'

const vertexUniforms=/* glsl */`
  uniform mat4 uIslandShadow;
  varying vec3 vIslandShadow;
`
const vertexProjection=/* glsl */`
  vec3 islandWorld=(vec4(mvPosition.xyz,0.)*viewMatrix).xyz+cameraPosition;
  #ifdef CROWN_COCKPIT
    // The separate near-field camera dollies back for narrow screens. Keep
    // the reference point near the player's handlebars across aspect ratios.
    islandWorld=uPlayerEye+islandWorld*min(1.,1.12/max(.35,length(islandWorld)));
  #endif
  vIslandShadow=(uIslandShadow*vec4(islandWorld,1.)).xyz;
  #ifdef ACTOR_WEATHER
    vCloudKey=cloudVisibility(uCloudMap,vec2(islandWorld.x,-islandWorld.z),uCloudTime);
  #endif
`
const shadowCode=/* glsl */`
  uniform highp sampler2DShadow uIslandDepth;
  uniform vec3 uIslandPixel;
  uniform float uCoastal;
  varying vec3 vIslandShadow;
  float islandVisibility(){
    if(uCoastal<.5)return 1.;
    vec3 q=vIslandShadow;
    // Account for the slope in shadow texels. A fixed offset makes narrow
    // pillars stripe at glancing angles, and lifts trees off flatter ground.
    #ifdef CROWN_COCKPIT
      // No cockpit surfaces are baked as casters, so varying the bias with
      // the slope of individual spokes or knuckles would only add shimmer.
      q.z-=.24*uIslandPixel.z;
    #else
      vec3 aligned=q/uIslandPixel;
      vec3 n=cross(dFdx(aligned),dFdy(aligned));
      float slope=clamp(length(n.xy)/max(abs(n.z),1.e-6),0.,7.);
      q.z-=uIslandPixel.z*(.40+1.06*slope);
    #endif
    vec2 rim=min(q.xy,vec2(1.)-q.xy);
    float fade=smoothstep(0.,.032,min(rim.x,rim.y));
    #ifdef ISLAND_SINGLE_TAP
      float key=texture(uIslandDepth,q);
    #else
      vec2 dp=uIslandPixel.xy;
      float key=.25*(texture(uIslandDepth,q+vec3(dp*vec2(-.48,-.29),0.))+
        texture(uIslandDepth,q+vec3(dp*vec2(.29,-.48),0.))+
        texture(uIslandDepth,q+vec3(dp*vec2(.48,.29),0.))+
        texture(uIslandDepth,q+vec3(dp*vec2(-.29,.48),0.)));
    #endif
    return mix(1.,key,fade);
  }
`
const pbr=/* glsl */`
  float cloudKey=islandVisibility();
  #ifdef ACTOR_WEATHER
    reflectedLight.directDiffuse*=mix(vec3(.51,.61,.72),vec3(1.11,1.06,.99),vCloudKey);
    reflectedLight.directSpecular*=.52+.69*vCloudKey;
    reflectedLight.indirectDiffuse*=mix(vec3(.88,.93,.98),vec3(1.),vCloudKey);
  #endif
  reflectedLight.directDiffuse*=mix(.13,1.,cloudKey);
  reflectedLight.directSpecular*=mix(.075,1.,cloudKey);
  reflectedLight.indirectDiffuse*=mix(vec3(.74,.85,.96),vec3(1.),cloudKey);
  #ifdef CROWN_COCKPIT
    reflectedLight.indirectSpecular*=mix(vec3(.48,.62,.8),vec3(1.),cloudKey);
  #endif
`
const painted=/* glsl */`
  gl_FragColor.rgb*=mix(vec3(.38,.47,.61),vec3(1.),islandVisibility());
`
export function islandShadows(scene,quality){
  const center=new T.Vector3(0,206,-939)
  const span=2550,depth=3340
  const eye=new T.OrthographicCamera(-span*.5,span*.5,span*.25,-span*.25,1,depth+1)
  eye.position.copy(center).addScaledVector(SUN,depth*.5)
  eye.lookAt(center);eye.updateMatrixWorld()
  const matrix=new T.Matrix4().set(
    .5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1
  ).multiply(eye.projectionMatrix).multiply(eye.matrixWorldInverse)
  const bound=new WeakSet()
  const uniforms={uIslandShadow:{value:matrix},uIslandDepth:{value:null},uIslandPixel:{value:new T.Vector3()},uCoastal:{value:1}}
  let target
  function shade(material,foliage=false,playerPosition=null,weather=null){
    if(Array.isArray(material)){for(const m of material)shade(m,foliage,playerPosition,weather);return}
    if(!material||bound.has(material))return
    const prior=material.onBeforeCompile
    const key=material.customProgramCacheKey()
    material.onBeforeCompile=function(shader,renderer){
      prior.call(this,shader,renderer)
      let {vertexShader:vs,fragmentShader:fs}=shader
      if(!vs.includes('#include <fog_vertex>')||!fs.includes('#include <tonemapping_fragment>'))return
      Object.assign(shader.uniforms,uniforms)
      if(weather){
        shader.uniforms.uCloudMap=weather.field
        shader.uniforms.uCloudTime=weather.clockSec
        vs='uniform sampler2D uCloudMap;uniform float uCloudTime;\n'+cloudShadowGLSL+vs
      }
      const mode=(weather?'#define ACTOR_WEATHER\n'+'varying float vCloudKey;\n':'')+(playerPosition?'#define CROWN_COCKPIT\n':'')
      if(playerPosition)shader.uniforms.uPlayerEye={value:playerPosition}
      shader.vertexShader=mode+(playerPosition?'uniform vec3 uPlayerEye;\n':'')+vertexUniforms+vs.replace('#include <fog_vertex>',vertexProjection+'\n#include <fog_vertex>')
      const economy=quality!=='high'||foliage
      const code=mode+(economy?'#define ISLAND_SINGLE_TAP\n':'')+(foliage?'#define CROWN_SHADOW\n':'')+shadowCode
      if(this.isMeshStandardMaterial||this.isMeshLambertMaterial){
        fs=fs.replace('#include <lights_fragment_end>','#include <lights_fragment_end>\n'+pbr)
      }else if(!foliage){
        fs=fs.replace('#include <tonemapping_fragment>',painted+'\n#include <tonemapping_fragment>')
      }
      shader.fragmentShader=code+fs
    }
    material.customProgramCacheKey=()=>key+'-island-'+quality+'-'+foliage+'-'+!!playerPosition+'-'+!!weather
    bound.add(material);material.needsUpdate=true
  }
  function bake(renderer,crownMesh,leafDetail,casters){
    if(!crownMesh)throw new Error('Call grove.finish() before baking island shadows')
    const w=Math.min(renderer.capabilities.maxTextureSize,quality==='high'?4096:quality==='medium'?3072:2048)
    const h=w>>1
    if(!target){
      const d=new T.DepthTexture(w,h,T.UnsignedShortType)
      d.magFilter=d.minFilter=T.LinearFilter
      d.compareFunction=T.LessEqualCompare
      target=new T.WebGLRenderTarget(w,h,{format:T.RedFormat,type:T.UnsignedByteType,depthTexture:d})
      uniforms.uIslandDepth.value=d
      uniforms.uIslandPixel.value.set(1/w,1/h,span/(w*depth))
    }
    if(!casters){
      casters=[]
      scene.traverse(node=>{
        if(node.isMesh&&/^(Watershed |Tidal karst )/.test(node.name))casters.push(node)
      })
    }
    const pass=new T.Scene(),stone=new T.MeshBasicMaterial({side:T.DoubleSide,colorWrite:false})
    for(const item of casters){
      const proxy=new T.Mesh(item.geometry,stone)
      item.updateWorldMatrix(true,false)
      proxy.matrixAutoUpdate=false;proxy.matrix.copy(item.matrixWorld)
      pass.add(proxy);shade(item.material)
    }
    const leafMat=new T.ShaderMaterial({
      defines:{CROWN_DEPTH:1},
      vertexShader:crownMesh.material.vertexShader,
      fragmentShader:`
        uniform sampler2D leaves;
        varying vec3 foliageUV;
        void main(){
          if(texture2D(leaves,foliageUV.xy).a<.4)discard;
          gl_FragColor=vec4(1.);
        }`,
      uniforms:{leaves:crownMesh.material.uniforms.leaves},
      colorWrite:false
    })
    const crowns=new T.Mesh(crownMesh.geometry,leafMat)
    crowns.frustumCulled=false
    pass.add(crowns)
    const active=renderer.getRenderTarget(),auto=renderer.autoClear
    try{
      renderer.autoClear=false;renderer.setRenderTarget(target)
      renderer.clear();renderer.render(pass,eye)
    }finally{
      renderer.setRenderTarget(active);renderer.autoClear=auto
      stone.dispose();leafMat.dispose()
    }
    shade(crownMesh.material,true);if(leafDetail)shade(leafDetail.material,true)
    return {width:w,height:h,casters:casters.length+1}
  }
  function shadeCockpit(material,playerPosition,weather){
    shade(material,false,playerPosition,weather)
  }
  return {shade,shadeCockpit,bake,coastal:uniforms.uCoastal,dispose(){target?.dispose()}}
}
