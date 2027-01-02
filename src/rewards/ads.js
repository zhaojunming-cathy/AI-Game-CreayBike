// An explicit host and a build-time mode are required. Never discover ads
// from URL parameters, user agents or the mere presence of a global SDK.
export function rewardedAds({platform,host,unitId='',debug=false,simulate,timeout=120000}={}){
  let player,pending=false
  const native=platform==='douyin'||platform==='wechat'
  const preview=platform==='douyin'&&typeof simulate==='function'
  const crazy=platform==='crazygames'
  function available(){
    if(debug)return false
    if(preview)return true
    if(native)return !!unitId.trim()&&typeof host?.createRewardedVideoAd==='function'
    return crazy&&host?.environment==='crazygames'&&typeof host.ad?.requestAd==='function'
  }
  function play(placement){
    if(!available()||pending)return Promise.resolve('unavailable')
    pending=true
    return new Promise(resolve=>{
      let done=false,ad,started=false
      const timer=setTimeout(()=>end('timeout'),timeout)
      function end(status){
        if(done)return
        done=true
        clearTimeout(timer)
        try{ad?.offClose?.(closed)}catch{}
        try{ad?.offError?.(failed)}catch{}
        pending=false
        resolve(status)
      }
      const failed=()=>end('unavailable')
      const closed=result=>{
        // One gesture grants this game's offer at most once, even if a
        // newer Douyin client returns a count of multiple completed views.
        const full=platform==='douyin'&&result?.count!=null
          ?Number.isSafeInteger(result.count)&&result.count>0:result?.isEnded===true
        end(started&&full?'completed':'cancelled')
      }
      try{
        if(preview){
          Promise.resolve(simulate(placement)).then(ok=>end(ok===true?'completed':'cancelled'),failed)
        }else if(crazy){
          host.ad.requestAd('rewarded',{adStarted:()=>{},adFinished:()=>end('completed'),adError:failed})
        }else{
          player??=host.createRewardedVideoAd({adUnitId:unitId.trim()})
          ad=player
          ad.onError(failed)
          ad.onClose(closed)
          const show=()=>{
            if(done)return
            started=true
            return ad.show()
          }
          if(platform==='wechat'){
            Promise.resolve(show()).catch(()=>{
              if(done)return
              started=false
              return ad.load().then(show)
            }).catch(failed)
          }else Promise.resolve(show()).catch(failed)
        }
      }catch{failed()}
    })
  }
  return {play,available,preview,get busy(){return pending}}
}
