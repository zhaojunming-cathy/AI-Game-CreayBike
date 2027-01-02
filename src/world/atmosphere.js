import * as THREE from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { createMist } from './atmosphere-mist.js';
import { makeHeadlands } from './atmosphere-headlands.js';

// Equirectangular cloud radiance occupies only the upper hemisphere. The
// remaining directions meet the sea at the renderer's actual far-fog color.
const skyVertex = /* glsl */ `
  varying vec3 vRay;
  void main() {
    vRay = position;
    vec4 clip = projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
    gl_Position = clip.xyww;
  }
`;
const skyFragment = /* glsl */ `
  uniform sampler2D uSky, uBank;
  uniform vec3 uHorizon,tint;
  uniform float night,polar,sunset;
  uniform float uTime,uFar;
  varying vec3 vRay;
  void main() {
    vec3 ray = normalize(vRay);
    float rise = clamp(cameraPosition.y/8050.,.0,.06);
    float elevation = asin(clamp(ray.y,-1.,1.)) + rise;
    float azimuth = atan(ray.x,-ray.z);
    float tangentRise=max(0.,sin(elevation)), horizontal=max(.0001,cos(elevation));
    // Locate the lower edge of the distant shelf cloud just over the sea.
    float latitude = .255 + atan(tangentRise*2.55,horizontal)*.6366197724*.745;
    vec2 uv = vec2(azimuth*.159154943 + .741 - .000053*uTime, latitude);
    vec3 c = (exp2(texture2D(uSky,uv).rgb*5.)-1.)*.25;
    c = pow(max(c,vec3(.001)),vec3(1.55)) * .256;
    float silver = smoothstep(.14,1.27,dot(c, vec3(.21,.72,.07)));
    float warm = pow(max(0.,dot(ray,normalize(vec3(.82,.4,-.42)))),3.);
    float horizonGlow = exp(-max(0.,elevation)*65.);
    c *= mix(vec3(.83,1.,1.21),vec3(1.22,1.12,.93),silver);
    c *= 1.+.65*warm*(.35+silver*3.6);
    c += vec3(1.5,.85,.28)*pow(warm,1.3)*silver*silver*silver;
    c += vec3(.042,.065,.076);
    c += horizonGlow*vec3(.15,.173,.188)*(1.+2.*warm);
    c += horizonGlow*warm*.65*vec3(3.45,1.42,.18);

    // Intersect the viewing ray with an 8.8 km cylinder. This gives the
    // lower bank real angular parallax independent of the distant sky.
    vec2 eye = (cameraPosition.xz - vec2(5.5,1.7)*uTime)/8800.;
    vec2 heading = normalize(ray.xz + vec2(.000001,0));
    float b = dot(heading,eye);
    float travel = sqrt(max(0.,1.+b*b-dot(eye,eye))) - b;
    vec2 hit = eye + heading * travel;
    float bankAzimuth = atan(hit.x,-hit.y);
    float bankEl = atan(tangentRise*travel,horizontal);
    vec2 bankUv = vec2(.5+bankAzimuth*.159154943,bankEl*1.9098593);
    vec3 bank = texture2D(uBank,bankUv,-.72).rgb;
    float alpha = bank.r;
    float broadLight = bank.b;
    float direct = bank.g / max(.002,alpha);
    float forward = pow(max(0.,dot(ray,normalize(vec3(.57,.14,-1.)))),9.);
    vec3 diffuse = vec3(.069,.09,.106)*alpha + vec3(.085,.134,.153)*broadLight;
    vec3 rim = vec3(.57,.63,.68)*pow(max(direct,0.),1.72)*alpha;
    rim *= (.55+.72*warm+3.15*forward*(1.-alpha));
    float lightHole=pow(max(0.,dot(ray,normalize(vec3(.356,.048,-1.)))),113.);
    float flare=pow(max(0.,dot(ray,normalize(vec3(.356,.046,-1.)))),2140.);
    c *= 1.+forward*vec3(.48,.46,.33);
    c += vec3(1.25,1.11,.8)*(lightHole*.45+flare*3.2);
    rim += vec3(5.86,4.99,3.83)*lightHole*alpha*(1.-alpha);
    float nearCloud=smoothstep(.018,.066,bankEl);
    // Finer raking highlights on sun-facing crests. Use nearby transmittance
    // so the glint sticks to the optical-depth field as the cloud moves.
    float edge1=texture2D(uBank,bankUv + vec2(.00134,.0042)).r;
    float edge2=texture2D(uBank,bankUv + vec2(.00345,.011),1.).r;
    float fringe = max(0.,alpha - .46*edge1 - .54*edge2);
    float goldLight = .54*warm + .92*forward;
    rim += vec3(1.25,.98,.51) * fringe*rim.r * (.88+3.06*goldLight+2.1*lightHole);
    rim += vec3(.31,.22,.16) * fringe * (.23+goldLight*1.25);
    diffuse*=vec3(.67,.74,.79);
    c*=mix(vec3(.74,.80,.89),vec3(1.),silver);
    c+=vec3(1.8,1.26,.63)*goldLight*pow(silver,2.5);
    float bankDepth=.92+.08*nearCloud;
    c = c*(1.-alpha*bankDepth) + (diffuse + rim)*bankDepth;
    c += vec3(.025,.031,.043)*alpha*(1.-nearCloud);
    c *= vec3(.74,.83,.88);
    // Keep detail on sunlit cloud tops when the rider looks up over a jump.
    float luminance=dot(c,vec3(.2126,.7152,.0722));
    c *= mix(.94,.65,smoothstep(.72,2.6,luminance)) + .08*goldLight;
    // The warm light is visible through a very thin lower layer, fading
    // to the exact sea color before the ocean reaches the far clip.
    float gold = smoothstep(.11,.75,ray.x);
    float slit = exp(-abs(elevation-.010)*78.);
    c = mix(c,vec3(1.66,.874,.372),.77*gold*slit);
    float margin=ray.y-cameraPosition.y*(mat3(viewMatrix)*ray).z/uFar;
    float haze=smoothstep(.0008,.012,margin);
    vec3 farWater=uHorizon*mix(vec3(.871,.93,.984),vec3(1.08,1.04,1.),gold);
    float sunWake=gold*exp(-abs(elevation)*66.);
    farWater+=sunWake*vec3(.137,.067,.016);
    c=mix(farWater,c,smoothstep(-.006,.005,elevation));
    c=mix(uHorizon,c,haze);
    c*=tint;
    if(sunset>.5) {
      float glow=pow(max(0.,dot(ray,normalize(vec3(.36,.072,-1.)))),74.);
      c+=vec3(2.65,.76,.19)*glow+.26*vec3(1.,.4,.14)*horizonGlow;
    }
    if(night>.5) {
      c=mix(c*.13,vec3(.004,.011,.038),smoothstep(.03,.77,ray.y)*.7);
      c+=vec3(.006,.016,.043)*(1.-smoothstep(-.05,.28,elevation));
      vec2 starCell=vec2(azimuth,elevation)*320.;
      float speck=fract(sin(dot(floor(starCell),vec2(45.151,78.543)))*14362.829);
      float glow=(1.-smoothstep(.05,.29,length(fract(starCell)-.5)))*step(.989,speck);
      c+=glow*smoothstep(.06,.34,elevation)*vec3(.7,.9,1.);
      if(polar>.5) {
        float fold=.18+.12*sin(azimuth*3.+uTime*.071)+.05*cos(azimuth*11.+uTime*.04);
        float w=elevation-fold;
        float silk=smoothstep(-.11,.02,w)*(1.-smoothstep(.02,.39,w));
        float rayBand=.67+.25*sin(azimuth*73.-w*.71)+.08*cos(azimuth*292.);
        c+=mix(vec3(.014,.255,.14),vec3(.096,.016,.164),smoothstep(.014,.34,w))*silk*rayBand;
      }
    }
    gl_FragColor = vec4(c,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export async function createAtmosphere(scene,quality='high',hdr=true,loadReflection){
  const base=import.meta.env.BASE_URL+'assets/sky/';
  const dir=import.meta.env.BASE_URL?new URL(base,document.baseURI).href:base;
  const [sky,bank,reflection]=await Promise.all([
    new THREE.TextureLoader().loadAsync(dir+(quality==='high'?'stratus.webp':'stratus-mobile.webp')),
    new THREE.TextureLoader().loadAsync(dir+(quality==='high'?'bank.webp':'bank-mobile.webp')),
    hdr?(loadReflection?loadReflection():new HDRLoader().loadAsync(dir+'valley.hdr')):new THREE.TextureLoader().loadAsync(dir+'valley-ldr.webp')
  ]);
  sky.wrapS=bank.wrapS=THREE.RepeatWrapping;
  if(hdr){
    reflection.mapping=THREE.EquirectangularReflectionMapping;
  }else{
    // Three's automatic PMREM uses half-float render targets. The offline
    // atlas is already prefiltered, so an 8-bit device only has to sample it.
    reflection.mapping=THREE.CubeUVReflectionMapping;
    reflection.colorSpace=THREE.SRGBColorSpace;
    reflection.generateMipmaps=false;
    reflection.flipY=false;
    reflection.minFilter=reflection.magFilter=THREE.LinearFilter;
  }
  scene.environment=reflection;
  scene.environmentIntensity=hdr?.4:2.4;
  const horizon=scene.fog?.color ?? new THREE.Color(0xacc1cb);
  const conditions={tint:{value:new THREE.Color(0xffffff)},polar:{value:0},night:{value:0},sunset:{value:0}}
  const skyMat=new THREE.ShaderMaterial({
    uniforms:{...conditions,uSky:{value:sky},uBank:{value:bank},uTime:{value:0},uFar:{value:4500},uHorizon:{value:horizon}},
    vertexShader:skyVertex,fragmentShader:skyFragment,
    depthWrite:false, side:THREE.BackSide
  });
  const dome=new THREE.Mesh(new THREE.SphereGeometry(1,32,16),skyMat);
  dome.name='Cloudbreak • upper isles';
  dome.frustumCulled=false;
  dome.renderOrder=2000;
  scene.add(dome);

  const mist=createMist(scene,quality,horizon);
  const ranges=makeHeadlands(scene,quality,horizon,mist.field);
  function update({time=0,camera}){
    skyMat.uniforms.uTime.value=time;
    skyMat.uniforms.uFar.value=camera.far;
    mist.update(time,camera);
  }
  function dispose(){
    ranges.dispose();
    mist.dispose();
    scene.remove(dome);
    if(scene.environment===reflection)scene.environment=null;
    sky.dispose();bank.dispose();reflection.dispose();skyMat.dispose();dome.geometry.dispose();
  }
  return {update,addMist:mist.addMist,dispose,conditions,headlands:ranges.cliffs};
}
