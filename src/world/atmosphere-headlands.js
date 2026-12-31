import * as THREE from 'three';
import { noise, smooth, bell } from '../math.js';

// Two shallow ranges beyond the sea stacks. Keep their full scale so the
// foreground cliffs can move across the peaks throughout the descent.
function ranges(quality){
  const positions=[],indices=[],siteData=[];
  const steps = quality==='high' ? .137 : quality==='low' ? .28 : .19;
  const heights = quality==='low' ? [0,.21,.51,.79,.94,1] : [0,.10,.26,.44,.62,.78,.89,.95,1];
  function erupt(start, end, layer){
    const reference = layer===0 ? 4060 : 3460;
    const seed=24.55+layer*9.17;
    const count=Math.ceil((end-start)/steps);
    for(let i=0;i<=count;i++){
      const a=start+(end-start)*i/count;
      const rad=a*Math.PI/180;
      const s=Math.sin(rad),c=Math.cos(rad);
      const d=a+.81*noise(a*.298,seed);
      const ridge=1-Math.abs(noise(d*.24,seed+10));
      const high=layer===0;
      const basin = high ? -36*bell(a,-9,5)-126*bell(a,1,5)+11*bell(a,10,5)
                         : 20*bell(a,-37,5)-78*bell(a,-13,4)+4*bell(a,2,7);
      const roughness = 98*noise(d*.105,seed-21)+79*ridge + 62*noise(d*.47,seed-10) +
                        24*noise(d*1.2,seed+10) + 14*noise(d*2.4,seed-3.2) + 8*noise(d*5.16,seed);
      const decay = Math.min(smooth(start,start+11,d),1-smooth(end-15,end,d));
      const peak = ((high?280:156)+basin+roughness)*decay*(1-.315*bell(a,-49,9)-.42*bell(a,-21,5)-.18*bell(a,-3.5,4));
      const base = reference+95*noise(a*.083,seed-17)+41*noise(a*.364,seed);
      const apron = (high?386:235)+74*noise(d*.16,seed+10.1);
      for(let j=0;j<heights.length;j++){
        const h=heights[j],w=1-h;
        const rock = noise(d*.43+h*.7,seed+h*2.1);
        const spur = noise(a*.18,seed+h*1.54)*.6 + .4*rock;
        const erosion = Math.sin(h*Math.PI);
        const r = base - apron*w*(.96+.22*w) + erosion * (125*spur+42*noise(1.17*a,h*4.8));
        const y = (peak+9)*h - 9 + erosion*(32*spur+12*rock)*decay;
        const at = positions.length/3;
        positions.push(s*r,y,-c*r);
        siteData.push(rock,layer,h);
        if(i&&j){
          const prev=at-heights.length;
          indices.push(prev-1,at-1,at,prev-1,at,prev);
        }
      }
    }
  }
  for (const layer of [0,1]) {
    erupt(-108,layer===0?27:19,layer);
    erupt(layer===0?62:73,106,layer);
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('siteData',new THREE.Float32BufferAttribute(siteData,3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

const vertexShader=/* glsl */ `
  attribute vec3 siteData;
  uniform vec3 uHorizon;
  varying vec3 vRadiance;
  varying vec3 vPos;
  void main(){
    vec4 view = viewMatrix*vec4(position,1.);
    float range=length(view.xyz);
    vec3 towardSun=normalize(vec3(.82,.55,-.42));
    vec3 look=normalize(position-cameraPosition);
    float keystone=max(dot(normal,towardSun),0.);

    float glint=pow(max(0.,dot(towardSun,look)),3.);
    float warm = smoothstep(.13,.89,look.x);
    float surf = 1.-smoothstep(6.,229.,position.y);
    float ridge = smoothstep(.66,.97,siteData.z);
    vec3 albedo = mix(vec3(.008,.022,.034),vec3(.023,.051,.045),ridge);
    albedo *= .87+.17*siteData.x;
    albedo += vec3(.118,.114,.071)*keystone*(.76+.24*siteData.x);
    float cover = mix(.186,.398,smoothstep(1260.,4100.,range));
    cover -= .066*siteData.y;
    cover = mix(cover,.78,surf*.87);
    vec3 air = uHorizon * vec3(.74,.81,.86) + vec3(.166,.095,.024)*glint;
    vRadiance = mix(albedo,air,cover);
    vRadiance += vec3(.042,.028,.009)*warm;

    vRadiance = mix(vRadiance,uHorizon,smoothstep(4200.,4490.,-view.z));
    vPos=position;
    gl_Position=projectionMatrix*view;
  }
`;
const fragmentShader=/* glsl */ `
  uniform highp sampler3D uField;
  uniform vec3 uHorizon;
  varying vec3 vRadiance;
  varying vec3 vPos;
  void main() {
    vec3 p=vPos*vec3(.0043,.0024,.0043);
    float swale=texture(uField,.35*p).r-.5;
    float rock=texture(uField,p+.26*swale).r-.5;
    float scree=texture(uField,4.82*p+.26*rock).r-.5;
    float cover=smoothstep(0.,105.,vPos.y+110.*swale+32.*rock);
    vec3 color=vRadiance*(1.+.42*swale+.37*rock+.15*scree);
    gl_FragColor=vec4(mix(uHorizon,color,cover),1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function makeHeadlands(scene,quality,horizon,field){
  const terrain = ranges(quality);
  const material = new THREE.ShaderMaterial({vertexShader,fragmentShader,
    uniforms:{uHorizon:{value:horizon},uField:{value:field}},side:THREE.DoubleSide});
  const cliffs = new THREE.Mesh(terrain,material);
  cliffs.name='Windward • distant capes';
  cliffs.renderOrder=1000;
  scene.add(cliffs);
  return {cliffs,dispose(){scene.remove(cliffs);terrain.dispose();material.dispose();}};
}
