export function storageFor(api){
  return {
    getItem(key){
      const value=api.getStorageSync(key)
      return value===''||value==null?null:String(value)
    },
    setItem(key,value){
      try{api.setStorageSync(key,String(value))}
      catch(error){
        if(/quota|limit|exceed|容量|上限/i.test(String(error.errMsg||error.message||error))){
          const full=Error('Local storage full')
          full.name='QuotaExceededError'
          throw full
        }
        throw error
      }
    },
    removeItem:key=>api.removeStorageSync(key)
  }
}

export function viewport(info,menu){
  const {windowWidth:w,windowHeight:h,safeArea:s}=info
  // Work in the same CSS pixels as the pointer recognisers. Only very
  // small phones need a uniform reduction of the landscape breakpoints.
  const scale=Math.min(1,h/360,w/650)
  const width=w/scale,height=h/scale
  let left=0,right=0,bottom=0,top=0
  if(s&&s.bottom<=h+1&&s.right<=w+1){
    left=s.left; right=w-s.right; bottom=h-s.bottom; top=s.top
  }else if(s&&w>h&&s.bottom<=w+1){
    // Some simulators report the portrait safe area after rotation.
    left=right=Math.max(s.top,w-s.bottom)
    bottom=16
  }
  const cap=menu&&menu.right<=w+1&&menu.left>w*.55&&menu.top<h*.4?{
    left:menu.left/scale,top:menu.top/scale,right:menu.right/scale,bottom:menu.bottom/scale
  }:null
  return {width,height,scale,w,h,left:Math.max(0,left/scale),right:Math.max(0,right/scale),
    top:Math.max(0,top/scale),bottom:Math.max(0,bottom/scale),cap,
    dpr:Math.min(info.pixelRatio||1,2,Math.sqrt(1300000/(w*h)))}
}
