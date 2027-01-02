// On a cold start the IDE can expose an empty cache and portrait menu
// coordinates until the first show event. Subscribe in the entry script,
// before the game reads its preferences and selects the next career stage.
// Both imports are bundled locally. The bridge always owns the first canvas.
let started=false
function start(){
  if(started)return
  started=true
  clearTimeout(fallback)
  tt.offShow?.(start)
  const boot=()=>import('./bridge.js').then(()=>import('../../game.js'))
  if(__MINIGAME_PLATFORM__!=='wechat')return boot()
  const pending=new Set(__WECHAT_PACKS__)
  async function load(){
    tt.showLoading?.({title:'加载赛道资源',mask:true})
    try{
      await Promise.all([...pending].map(name=>new Promise((resolve,reject)=>{
        tt.loadSubpackage({name,success(){pending.delete(name);resolve()},fail:reject})
      })))
    }catch{
      tt.hideLoading?.()
      tt.showModal?.({title:'资源加载失败',content:'请检查网络连接后重试。',confirmText:'重试',showCancel:false,
        success:()=>load()})
      return
    }
    tt.hideLoading?.()
    boot()
  }
  load()
}
// Older runtimes may only report onShow after a background interruption.
const fallback=setTimeout(start,1000)
tt.onShow(start)
