import * as T from 'three'

// Three r180's PCFSoftShadowMap averages nine depth tests. The subpixel
// offset extends the footprint to four texels in each dimension. Hardware
// comparison samplers can evaluate two neighbouring tests with one lookup,
// so we can reproduce those weights with four bilinear reads rather than 16
// unpacked RGBA reads. The orthographic shadow camera keeps a linear depth.
const filter=/* glsl */`
uniform highp sampler2DShadow uSunDepth;
float localVisibility(vec2 size, float intensity, float bias, float radius, vec4 st){
  vec3 p=st.xyz/st.w;
  p.z+=bias;
  if(any(lessThan(p.xy,vec2(0.)))||any(greaterThan(p,vec3(1.))))return 1.;
  vec2 f=fract(p.xy*size+.5);
  // Split [1-f, 1, 1, f] into two pairs. Choose their sample positions
  // using the right texel's weight divided by the pair's total.
  vec2 a=2.-f, b=1.+f;
  vec2 lo=p.xy+(-f-(1.-f)/a)/size;
  vec2 hi=p.xy+(1.-f+f/b)/size;
  float visibility=texture(uSunDepth,vec3(lo,p.z))*a.x*a.y
                  +texture(uSunDepth,vec3(hi.x,lo.y,p.z))*b.x*a.y
                  +texture(uSunDepth,vec3(lo.x,hi.y,p.z))*a.x*b.y
                  +texture(uSunDepth,vec3(hi,p.z))*b.x*b.y;
  return mix(1.,visibility/9.,intensity);
}
`

export function installSunFilter(scene,sun){
 const before='getShadow( directionalShadowMap[ i ],'
 const lights=T.ShaderChunk.lights_fragment_begin
 if(!lights.includes(before))return ()=>{} // preserve Three's native fallback if upgraded
 const patched=lights.replace(before,'localVisibility(')
 const {x:w,y:h}=sun.shadow.mapSize
 const depth=new T.DepthTexture(w,h,T.UnsignedIntType)
 depth.compareFunction=T.LessEqualCompare
 depth.minFilter=depth.magFilter=T.LinearFilter
 sun.shadow.map=new T.WebGLRenderTarget(w,h,{format:T.RedFormat,type:T.UnsignedByteType,depthTexture:depth})
 const applied=new WeakSet()
 function apply(root){
 const receivers=new Set()
 root.traverse(item=>{
    if(!item.isMesh)return
    if(item.receiveShadow)receivers.add(item.material)
    if(item.customDepthMaterial)item.customDepthMaterial.colorWrite=false
 })
 for(const mat of receivers){
   if(applied.has(mat))continue
   applied.add(mat)
   const compile=mat.onBeforeCompile,cacheKey=mat.customProgramCacheKey()
   mat.onBeforeCompile=function(shader,renderer){
     compile.call(this,shader,renderer)
     shader.uniforms.uSunDepth={value:depth}
     shader.fragmentShader=filter+shader.fragmentShader.replace('#include <lights_fragment_begin>',patched)
   }
   mat.customProgramCacheKey=()=>cacheKey+'-sun-depth'
   mat.needsUpdate=true
 }
 }
 apply(scene)
 return apply
}
