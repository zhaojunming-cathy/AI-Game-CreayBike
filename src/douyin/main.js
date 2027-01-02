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
  import('./bridge.js').then(()=>import('../../game.js'))
}
// Older runtimes may only report onShow after a background interruption.
const fallback=setTimeout(start,1000)
tt.onShow(start)
