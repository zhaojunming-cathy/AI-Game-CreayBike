import * as THREE from 'three';

// A tileable scalar field. Each layer is fixed in world space, including when
// the view changes. The small LUT avoids evaluating 32+ hashes per fragment.
function turbulence(size) {
  const count = size ** 3;
  const values = new Float32Array(count);
  let state = 78617;
  const random = () => ((state = Math.imul(1664525, state) + 1013904223 >>> 0) / 4294967296);
  const ease = x => x * x * (3 - 2 * x);
  for (const [n, amplitude] of [[3, .48], [6, .27], [12, .16], [24, .09]]) {
    const grid = Float32Array.from({length: n ** 3}, random);
    const stride = n*n;
    const base = new Uint8Array(size), next = new Uint8Array(size), f = new Float32Array(size);
    for (let i=0; i<size; ++i) {
      base[i] = i*n/size;
      next[i] = (base[i]+1)%n;
      f[i] = ease(i*n/size-base[i]);
    }
    let i=0;
    for (let z=0;z<size;z++) for (let y=0;y<size;y++) {
      const z0 = base[z]*stride, z1 = next[z]*stride, y0=base[y]*n, y1=next[y]*n;
      const a=z0+y0, b=z0+y1, c=z1+y0, d=z1+y1;
      const fa = amplitude * (1-f[y]) * (1-f[z]), fb = amplitude * f[y] * (1-f[z]);
      const fc = amplitude * (1-f[y]) * f[z], fd = amplitude * f[y] * f[z];
      for (let x=0;x<size;++x) {
        const l=base[x], r=next[x];
        const v0=fa*grid[a+l]+fb*grid[b+l]+fc*grid[c+l]+fd*grid[d+l];
        const v1=fa*grid[a+r]+fb*grid[b+r]+fc*grid[c+r]+fd*grid[d+r];
        values[i++]+=v0+(v1-v0)*f[x];
      }
    }
  }
  const texels = Uint8Array.from(values, v => Math.round(v*255));
  const texture = new THREE.Data3DTexture(texels,size,size,size);
  texture.format = THREE.RedFormat;
  texture.wrapS = texture.wrapT = texture.wrapR = THREE.RepeatWrapping;
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.unpackAlignment = 1;
  texture.needsUpdate = true;
  return texture;
}

const vertexShader = /* glsl */ `
  attribute vec4 originAlpha;
  attribute vec4 radiusSeed;
  varying vec3 vLocal;
  varying vec3 vOffset;
  varying vec3 vLight;
  varying vec2 vAttenuation;
  varying float vGlory;
  void main(){
    vec3 centre = originAlpha.xyz;
    vec3 radius = radiusSeed.xyz;
    vec3 view = cameraPosition - centre;
    vec3 axis = normalize(view / radius);
    vec3 ref = abs(axis.y)>.975?vec3(1,0,0):vec3(0,1,0);
    vec3 axisX = normalize(cross(ref, axis));
    vec3 axisY = cross(axis, axisX);
    vLocal = axisX * position.x + axisY * position.y + axis * position.z;
    vec3 p = centre + vLocal * radius;
    vOffset = fract(radiusSeed.w * vec3(.632912,.253731,.81421));
    vec3 sun = normalize(vec3(.82,.55,-.42));
    vLight = normalize(sun / radius);
    vGlory = pow(max(0., dot(-normalize(view),sun)), 4.);
    float distanceFade = smoothstep(400.,1800.,length(view));
    vAttenuation = vec2(originAlpha.w, distanceFade);
    gl_Position = projectionMatrix * viewMatrix * vec4(p,1.);
  }
`;
const fragmentShader = /* glsl */ `
  uniform highp sampler3D uTurbulence;
  uniform vec3 uHorizon;
  uniform float uTime;
  varying vec3 vLocal;
  varying vec3 vOffset;
  varying vec3 vLight;
  varying vec2 vAttenuation;
  varying float vGlory;

  void main() {
    float r2 = dot(vLocal,vLocal);
    vec3 drift = vec3(-.008, -.002, .001) * uTime;
    vec3 p = vLocal * vec3(.88,.37,.59) + vOffset + drift;
    float broad = texture(uTurbulence,p).r;
    float detail = texture(uTurbulence,2.59*p - .41*drift).r;
    float f = .77*broad + .48*detail;
    #ifdef DETAILED
      f += .26 * (texture(uTurbulence,6.4*p + drift*.64).r-.5);
    #endif
    float thickness = smoothstep(.50,.79,f + (.31 - r2)*.32) * (1.-smoothstep(.60,.98,r2));
    float shade = texture(uTurbulence,p + .11*vLight).r;
    float up = .43 + vLocal.y*.30 + dot(vLocal,vLight)*.33;
    float beam = clamp(up + (broad-shade)*1.64,.0,1.);
    vec3 color = mix(vec3(.075,.099,.134),vec3(.45,.51,.575),beam);
    color += vec3(.58,.44,.29) * (vGlory+.13) * beam * beam;
    color = mix(color, uHorizon, vAttenuation.y * .75);
    // Beer-Lambert opacity over the thickness of one sampling slice.
    float alpha = 1.-exp(-thickness * vAttenuation.x * STEP_LENGTH*.83);
    gl_FragColor = vec4(color, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// Stacked view-aligned sections of an ellipsoid. Every section goes through
// the regular depth test, so terrain can occlude just the rear part of a wisp.
export function createMist(scene, quality, horizon) {
  const n = quality === 'low' ? 4 : quality === 'high' ? 10 : 7;
  const geometry = new THREE.InstancedBufferGeometry();
  const positions=[], indices=[];
  const sides=12;
  for(let i=0;i<n;i++){
    const z = 2*(i+.5)/n-1;
    const r = Math.sqrt(1-z*z);
    const start = positions.length/3;
    positions.push(0,0,z);
    for(let j=0;j<sides;j++){
      const angle=j*2*Math.PI/sides;
      positions.push(r*Math.cos(angle),r*Math.sin(angle),z);
      indices.push(start,start+1+j,start+1+(j+1)%sides);
    }
  }
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setIndex(indices);
  geometry.instanceCount=0;
  const lut=turbulence(48);
  const material=new THREE.ShaderMaterial({
    vertexShader,fragmentShader,
    uniforms:{uTime:{value:0},uHorizon:{value:horizon},uTurbulence:{value:lut}},
    defines:{STEP_LENGTH:(5.2/n).toFixed(6),...(quality==='high'?{DETAILED:1}:{})},
    depthTest:true,depthWrite:false,transparent:true
  });
  const mesh=new THREE.Mesh(geometry,material);
  mesh.name='Drifting gorge mist';
  mesh.renderOrder=3;
  mesh.frustumCulled=false;
  scene.add(mesh);
  const banks=[],visible=[];
  const sphere=new THREE.Sphere();
  const projection=new THREE.Matrix4(), frustum=new THREE.Frustum();
  const view=new THREE.Vector3();
  let positionsAttr, radiiAttr;
  function allocate(capacity){
    positionsAttr=new THREE.InstancedBufferAttribute(new Float32Array(capacity*4),4).setUsage(THREE.DynamicDrawUsage);
    radiiAttr=new THREE.InstancedBufferAttribute(new Float32Array(capacity*4),4).setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('originAlpha',positionsAttr);
    geometry.setAttribute('radiusSeed',radiiAttr);
  }
  allocate(64);
  function addMist(x,y,z,width,height,depth,opacity=.55,seed=banks.length+1){
    if (!(width>0 && height>0 && depth>0)) return;
    const bank={x,y,z,rx:width*.5,ry:height*.5,rz:depth*.5,opacity,seed,distance:0};
    banks.push(bank);
    if(banks.length>positionsAttr.count) allocate(positionsAttr.count*2);
    return bank;
  }
  function update(time,camera){
    material.uniforms.uTime.value=time;
    camera.updateMatrixWorld();
    camera.getWorldDirection(view);
    projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(projection);
    visible.length=0;
    for(const bank of banks) {
      sphere.center.set(bank.x,bank.y,bank.z);
      sphere.radius=Math.max(bank.rx,bank.ry,bank.rz);
      if (!frustum.intersectsSphere(sphere)) continue;
      bank.distance=sphere.center.sub(camera.position).dot(view);
      if (bank.distance+sphere.radius<0) continue;
      visible.push(bank);
    }
    visible.sort((a,b)=>b.distance-a.distance);
    for(let i=0;i<visible.length;i++){
      const b=visible[i];
      positionsAttr.setXYZW(i,b.x,b.y,b.z,b.opacity);
      radiiAttr.setXYZW(i,b.rx,b.ry,b.rz,b.seed);
    }
    mesh.visible=visible.length>0;
    geometry.instanceCount=visible.length;
    positionsAttr.needsUpdate=radiiAttr.needsUpdate=true;
  }
  function dispose(){scene.remove(mesh);geometry.dispose();material.dispose();lut.dispose();}
  return {addMist,update,dispose,field:lut};
}
