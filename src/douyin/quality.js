// Scene geometry and shaders are built once. Adjust the render buffers in
// flight, and remember sustained pressure for the next scene cold start.
const grades=['low','medium','high']
const hintKey='cloudbreak.douyin.graphics.v1'

export function graphicsProfile(renderer){
  if(!renderer)return {initial:0,ceiling:0,msaa:false}
  const {maxTextureSize,maxSamples}=renderer.capabilities
  const hdr=renderer.extensions.has('EXT_color_buffer_float')
  let msaa=false
  if(hdr&&maxSamples>=2){
    try{
      const gl=renderer.getContext()
      // MAX_SAMPLES alone does not guarantee multisampled half-float colour.
      msaa=gl.getInternalformatParameter(gl.RENDERBUFFER,gl.RGBA16F,gl.SAMPLES)?.some(n=>n>=2)??false
    }catch{} // Some native WebGL 2 implementations omit format queries.
  }
  const ceiling=maxTextureSize>=8192?2:1
  const initial=maxTextureSize<=4096?0:msaa&&maxTextureSize>=16384?2:1
  return {initial,ceiling,msaa}
}

export function adaptiveQuality(profile,storage){
  const {initial,ceiling}=profile
  let tier=initial
  try{
    const saved=grades.indexOf(storage.getItem(hintKey))
    if(saved>=0)tier=Math.min(saved,ceiling)
  }catch{} // Storage is optional, including on the first launch.
  let hint=tier,level=0,warm=0,cooldown=0,elapsed=0,frames=0,stable=0,slow=0,steady30=0
  // Lower steps tolerate fewer fps before sacrificing more detail. Separate
  // recovery thresholds keep a steady 35–45 fps ride from oscillating.
  const scales=[1,.9,.8,.7,.62],grass=[1,.9,.76,.66,.56]
  const down=[45,38,33,29,29],up=[56,56,51,46,40]
  function remember(next){
    if(next===hint||next<0||next>ceiling)return
    hint=next
    try{storage.setItem(hintKey,grades[next])}catch{}
  }
  function resized(){
    warm=1.25
    elapsed=frames=steady30=slow=stable=0
  }
  resized()
  function sample(dt){
    if(!Number.isFinite(dt)||dt<=0||dt>.24)return false
    cooldown=Math.max(0,cooldown-dt)
    if(warm>0){warm-=dt;return false}
    elapsed+=dt
    frames++
    if(Math.abs(dt-1/30)<.0035)steady30++
    if(elapsed<2)return false
    const fps=frames/elapsed
    const capped=steady30>=frames*.88&&fps>=28.5
    frames=elapsed=steady30=0
    // A stable 30 Hz host cannot recover to 60 by dropping pixels.
    if(!capped&&fps<down[level]){
      stable=0
      slow++
      if(level===scales.length-1){
        if(slow>=3)remember(tier-1)
        return false
      }
      if(fps>=27&&slow<2)return false
      level=Math.min(scales.length-1,level+(fps<27?2:1))
      cooldown=12
    }else if(fps>=up[level]){
      slow=0
      stable++
      if(!level){
        if(stable>=7)remember(Math.min(ceiling,tier+1))
        return false
      }
      if(stable<4||cooldown>0)return false
      level--
      cooldown=6
    }else{
      stable=slow=0
      return false
    }
    resized()
    return true
  }
  function pressure(){
    remember(tier-1)
    level=scales.length-1
    cooldown=45
    resized()
  }
  return {quality:grades[tier],sample,resized,pressure,get scale(){return scales[level]},
    get samples(){return tier===2&&profile.msaa&&level===0?2:0},
    get grassRange(){return grass[level]},
    get shadow(){return tier===0||level>=3?768:tier===2&&level===0?2048:1024}}
}
