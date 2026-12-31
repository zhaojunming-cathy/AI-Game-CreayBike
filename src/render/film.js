import * as T from 'three'
const quadVS=`varying vec2 vUv;
void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`
function pass(frag,uniforms,defs={},display=false){
 const geometry=new T.BufferGeometry();
 geometry.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3))
 geometry.setAttribute('uv',new T.Float32BufferAttribute([0,0,2,0,0,2],2))
 const mat=new T.ShaderMaterial({defines:defs,uniforms,vertexShader:quadVS,fragmentShader:frag,depthWrite:false,depthTest:false,toneMapped:display})
 const q=new T.Mesh(geometry,mat);q.frustumCulled=false
 return q
}
const bloomFS=`uniform sampler2D colorFrame;uniform vec2 pixel;
varying vec2 vUv;
void main(){
 vec3 sum=vec3(0.);
 for(int k=-1;k<=1;k++){
   for(int j=-1;j<=1;j++){
    vec3 c=texture2D(colorFrame,vUv+pixel*vec2(float(k),float(j))*1.6).rgb;
    sum+=clamp(c-.72,0.,3.);
   }
 }
 gl_FragColor=vec4(sum/9.,1.);
}`
// Split the bloom filter at 1/5 resolution. Linear interpolation between
// adjacent texels gives the footprint of a nine-tap Gaussian in five fetches.
const blurFS=`
uniform sampler2D frame;
uniform vec2 direction;
varying vec2 vUv;
void main(){
 vec3 c=texture2D(frame,vUv).rgb*.227027;
 c+=texture2D(frame,vUv+direction*1.384615).rgb*.316216;
 c+=texture2D(frame,vUv-direction*1.384615).rgb*.316216;
 c+=texture2D(frame,vUv+direction*3.230769).rgb*.070270;
 c+=texture2D(frame,vUv-direction*3.230769).rgb*.070270;
 gl_FragColor=vec4(c,1.);
}`
const gradeFS=`
uniform sampler2D colorFrame,depthFrame,glow;
uniform mat4 recycle,leadToLast;
uniform vec2 pixel;
uniform float exposureTime,hit,elapsed,sceneLight;
varying vec2 vUv;
void main(){
 vec2 p=vUv;
 vec4 src=texture2D(colorFrame,p);
 vec3 rgb=src.rgb;
 float depth=texture2D(depthFrame,p).r;
 if(exposureTime>.001&&depth<.995){
    // Alpha is coverage of the static world. The bike and its rider move
    // several metres per second through it, so compensate for root motion.
    vec4 here=vec4(vec3(p,depth)*2.-1.,1.);
    vec4 prev=mix(leadToLast*here,recycle*here,src.a);
    vec2 delta=(p-(.5*prev.xy/prev.w+.5))*exposureTime;
    // Clamp a fast turn. Centre the shutter so thin stems do not trail a full frame.
    delta*=min(1.,.066/max(length(delta),.0001));
    float ramp=smoothstep(.0009,.003,length(delta))*smoothstep(.04,.24,length(p-vec2(.5,.42)));
    float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
    vec3 sum=rgb; float total=1.;
    for(int i=0;i<TAPS;i++){
       vec2 coord=p+delta*((float(i)+jitter)/float(TAPS)-.44);
       vec4 tap=texture2D(colorFrame,coord);
       float weight=1.-.95*abs(tap.a-src.a);
       sum+=tap.rgb*weight;total+=weight;
    }
    // Frame-relative motion is known at the hub, not at each spinning
    // spoke. Reserve a shorter shutter for the deforming skinned mesh.
    rgb=mix(rgb,sum/total,ramp*mix(.19,1.,src.a));
 }
 #ifdef HAS_GLOW
  rgb+=texture2D(glow,p).rgb*.126;
 #endif
 vec2 center=p-.5;
 float l=dot(rgb,vec3(.22,.67,.11));
 rgb*=mix(vec3(.88,1.,1.11),vec3(1.04,1.011,.96),smoothstep(.09,.53,l));
 rgb=mix(vec3(l),rgb,1.01);
 // A soft graduated ND filter over the very distant peaks. Fade over
 // world depth so a rider or rock crossing the skyline retains its light.
 float farField=smoothstep(.99956,.999965,depth);
 float mids=smoothstep(.12,.47,p.y)*(1.-smoothstep(.52,.83,p.y));
 float field=farField*smoothstep(.25,.85,p.y);
 rgb*=mix(vec3(1.),vec3(.53,.55,.557),field);
 // Raise grass and the shadowed rock, keep the specular light intact.
 rgb*=1.+vec3(.218,.174,.116)*mids*(1.-field)*(1.-smoothstep(.16,.47,l));
 rgb+=vec3(.0023,.0020,.0018)*mids*(1.-field);
 // Warm forward-scattered skylight in middle-distance spray.
 float mist=smoothstep(.99912,.99964,depth)*(1.-smoothstep(.99979,.99999,depth));
 rgb+=vec3(.011,.011,.010)*mist*mids;
 float v=smoothstep(.06,.66,dot(center,center));
 rgb*=1.-.29*v;
 rgb=mix(rgb,vec3(.33,.037,.01),hit*v*.76);
 gl_FragColor=vec4(max(rgb*sceneLight,0.),1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 gl_FragColor.rgb+=vec3(fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))-.5)*.006;
}`
// Three renders in linear light until the last pass. The foreground uses a second
// projection and is drawn over the graded image, never smeared by world velocity.
export function createFilm(renderer,quality){
 const hdr=renderer.extensions.has('EXT_color_buffer_float')
 const type=hdr?T.HalfFloatType:T.UnsignedByteType, rich=quality==='high'
 const screen=new T.WebGLRenderTarget(1,1,{type,samples:rich&&hdr?2:0,depthTexture:new T.DepthTexture(1,1,T.UnsignedIntType)})
 const glow=new T.WebGLRenderTarget(1,1,{type,depthBuffer:false})
 const scratch=new T.WebGLRenderTarget(1,1,{type,depthBuffer:false})
 const last=new T.Matrix4(),vp=new T.Matrix4(),recycle=new T.Matrix4()
 const leadToLast=new T.Matrix4(),travel=new T.Matrix4(),prevLead=new T.Vector3()
 const u={sceneLight:{value:1},colorFrame:{value:screen.texture},depthFrame:{value:screen.depthTexture},glow:{value:glow.texture},pixel:{value:new T.Vector2()},
          exposureTime:{value:0},elapsed:{value:0},recycle:{value:recycle},leadToLast:{value:leadToLast},hit:{value:0}}
 const useGlow=quality!=='low'&&hdr
 const ortho=new T.OrthographicCamera(-1,1,1,-1,0,1)
 const down=pass(bloomFS,{colorFrame:u.colorFrame,pixel:u.pixel})
 const kernel={frame:{value:glow.texture},direction:{value:new T.Vector2()}}
 const diffuse=pass(blurFS,kernel)
 const grade=pass(gradeFS,u,{TAPS:rich?11:quality==='low'?4:7,...(useGlow?{HAS_GLOW:1}:{})},true)
 let hasPrev=false
 renderer.autoClear=false;renderer.info.autoReset=false
 renderer.toneMapping=T.ACESFilmicToneMapping
 function resize(w,h){
   screen.setSize(w,h);glow.setSize(Math.ceil(w/5),Math.ceil(h/5));scratch.setSize(glow.width,glow.height)
   u.pixel.value.set(1/w,1/h);hasPrev=false
 }
 function draw(scene,camera,fg,eye,{dt,time,hit=0,blur=1,lead}){
   renderer.info.reset()
   renderer.setRenderTarget(screen);renderer.clear()
   renderer.render(scene,camera)
   vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
   recycle.copy(vp).invert()
   if(lead){
     travel.makeTranslation(prevLead.x-lead.x,prevLead.y-lead.y,prevLead.z-lead.z)
     leadToLast.copy(recycle).premultiply(travel).premultiply(last)
     prevLead.copy(lead)
   }else leadToLast.multiplyMatrices(last,recycle)
   recycle.premultiply(last)
   u.exposureTime.value=dt>0&&dt<.09&&hasPrev?Math.min(2.4,.012/dt)*blur:0
   u.hit.value=hit;u.elapsed.value=time
   last.copy(vp);hasPrev=true
   if(useGlow){
     renderer.setRenderTarget(glow);renderer.render(down,ortho)
     kernel.direction.value.set(1/glow.width,0);kernel.frame.value=glow.texture
     renderer.setRenderTarget(scratch);renderer.render(diffuse,ortho)
     kernel.direction.value.set(0,1/glow.height);kernel.frame.value=scratch.texture
     renderer.setRenderTarget(glow);renderer.render(diffuse,ortho)
   }
   renderer.setRenderTarget(null);renderer.clear();renderer.render(grade,ortho)
   if(fg)renderer.render(fg,eye)
 }
 function releaseBuffers(){
   for(const target of [screen,glow,scratch])target.dispose()
   for(const quad of [down,diffuse,grade]){
     quad.geometry.dispose()
     quad.material.dispose()
   }
   hasPrev=false
 }
 return {draw,resize,screen,hdr,light:u.sceneLight,releaseBuffers}
}
