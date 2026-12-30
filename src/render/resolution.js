import {clamp} from '../math.js'

// Adapt only after a sustained change. A single shader compilation, a tab
// switch or an interrupted animation tick must not reduce scene resolution.
export function resolutionController(){
  let scale=1,warm=1.35,total=0,count=0,stable=0,cooldown=0
  function resized(){
    warm=1.2;total=0;count=0;stable=0
  }
  function sample(dt){
    if(!Number.isFinite(dt)||dt<=0||dt>.18)return false
    cooldown=Math.max(0,cooldown-dt)
    if(warm>0){warm-=dt;return false}
    total+=dt;count++
    if(total<1.9)return false
    const fps=count/total
    total=0;count=0
    const prior=scale
    if(fps<53.5){
      // Lower linear resolution in proportion to the persistent shortfall.
      // Large drops merit a larger step. Keep geometry, shadows and MSAA.
      scale=Math.max(.68,scale-clamp(.055+(53.5-fps)*.009,.055,.16))
      stable=0;cooldown=12
    }else if(scale<1&&fps>59){
      // Wait for at least 7.6 s of stable cadence. A failed step up starts
      // a further cooldown to avoid alternating sharp and soft frames.
      if(++stable>=4&&cooldown<=0){
        scale=Math.min(1,scale+.055);stable=0;cooldown=6
      }
    }else stable=0
    if(Math.abs(prior-scale)<.001){scale=prior;return false}
    resized()
    return true
  }
  return {sample,resized,get scale(){return scale}}
}
