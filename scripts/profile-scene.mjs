// Attribute approximate costs by masking render groups in a completely stationary
// camera. Batch-end readback is included equally in each sample.
import {launch,prep} from './browser.mjs'
import {mkdir,writeFile} from 'node:fs/promises'
const b=await launch(),[run='scene',q='high',start='0',w='1536',h='900']=process.argv.slice(2)
const p=await prep(b,+w,+h)
try{
 await p.goto((process.env.SITE||'http://127.0.0.1:4174/')+'?qa&manual&q='+q)
 await p.waitForFunction(()=>window.ridge)
 await p.click('#sound');await p.click('#go')
 const results=await p.evaluate(async s=>{
  while(ridge.race.s<s)ridge.step(1/60,{},false)
  const {scene,fg,renderer,camera}=ridge.stage
  const gl=renderer.getContext()
  const groups=[['land',/Watershed/],['meadow',/Alpine meadow/],['trees',/Canopy|Crown/],['rocks',/Rockfall/],['cliff',/Tidal karst/],['rider',/Pacemaker/],['water',/water|sea|crest|splash|spray|break|fall|swell|surf|Ocean|Coast/i],['air',/sky|mist|cloud|fog|headland/i],['poles',/pennant|Gate post/]]
  const items=[],draws={},tx={}
  for(const sc of [scene,fg])sc.traverse(o=>{
    if(!o.isMesh)return
    const g=groups.find(([k,rx])=>rx.test(o.name))?.[0]||(sc===fg?'grips':o.name||'other')
    items.push([o,g])
    const before=o.onBeforeRender
    o.onBeforeRender=function(...args){
      before.apply(this,args)
      const geo=this.geometry
      const tris=(geo.index?.count||geo.attributes.position.count)/3*(geo.instanceCount??this.count??1)
      draws[g]=(draws[g]||0)+1;tx[g]=(tx[g]||0)+tris
    }
  })
  ridge.redraw()
  items.forEach(([o])=>o.onBeforeRender=()=>{})
  const data=Object.keys(draws).map(g=>({group:g,draws:draws[g],triangles:tx[g]}))
  const names=['all',...data.map(({group})=>group),'noShadows','noMSAA']
  const cameraFrame={...ridge.frame,dt:1/60,blur:1}
  const pixel=new Uint8Array(4)
  const render=()=>{
    // The same objects and buffers as a race frame with the camera held still.
    ridge.stage.film.draw(scene,camera,fg,ridge.stage.eye,cameraFrame)
  }
  const block=()=>gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel)
  const saved=items.map(([o])=>o.visible),screen=ridge.stage.film.screen,msaa=screen.samples
  function batch(name){
    for(let i=0;i<items.length;i++)items[i][0].visible=saved[i]&&items[i][1]!==name
    renderer.shadowMap.autoUpdate=name!=='noShadows'
    const x=name==='noMSAA'?0:msaa
    if(screen.samples!==x){screen.dispose();screen.samples=x}
    for(let k=0;k<3;k++)render()
    block()
    const t=performance.now()
    for(let i=0;i<12;i++)render()
    block()
    return (performance.now()-t)/12
  }
  const timings={}
  for(let k=0;k<3;k++){
    for(const name of names){
      await new Promise(requestAnimationFrame)
      if(!timings[name])timings[name]=[]
      timings[name].push(+batch(name).toFixed(3))
    }
  }
  const mid=key=>timings[key].sort((a,b)=>a-b)[1]
  const costs=names.map(name=>({group:name,ms:mid(name),delta:+(mid('all')-mid(name)).toFixed(3),samples:timings[name]}))
  return {data,costs}
 },+start)
 console.table(results.data);console.table(results.costs)
 await mkdir('qa/perf',{recursive:true});await writeFile('qa/perf/'+run+'.json',JSON.stringify(results,null,2))
 if(p.errors.length)process.exitCode=1
}finally{await b.close()}
