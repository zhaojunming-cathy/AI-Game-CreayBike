// Compare canvas MSAA for the cockpit only. The 3D world uses its own target.
import {launch,prep} from './browser.mjs'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import sharp from 'sharp'
const site=process.env.SITE||'http://127.0.0.1:4174/'
const b=await launch()
await Promise.all(['qa/shots','qa/perf'].map(d=>mkdir(d,{recursive:true})))
const out=[]
const snaps=[0,24,63,103,144,197,224,240,267,332,360]
async function inspect(quality,disable,width,height,label){
 const p=await prep(b,width,height,{deviceScaleFactor:2.625,isMobile:true,hasTouch:true})
 try{
  if(disable)await p.addInitScript(()=>{
   const get=HTMLCanvasElement.prototype.getContext
   HTMLCanvasElement.prototype.getContext=function(type,opts){
    if(this.id==='game'&&type==='webgl2')return get.call(this,type,{...opts,antialias:false})
    return get.call(this,type,opts)
   }
  })
  await p.goto(site+'?qa&manual&q='+quality)
  await p.waitForFunction(()=>window.ridge)
  await p.tap('#sound');await p.tap('#go')
  const status=await p.evaluate(()=>{
    const g=ridge.stage.renderer.getContext()
    return {size:ridge.read().size,quality:ridge.quality,aa:g.getContextAttributes().antialias,samples:g.getParameter(g.SAMPLES),worldSamples:ridge.stage.film.screen.samples}
  })
  assert.equal(status.quality,quality)
  assert.equal(status.aa,!disable)
  const images=[]
  for(const frame of snaps){
    const {pic,gl,state}=await p.evaluate(frame=>{
      if(!frame)ridge.redraw()
      else for(let step=window.lastStep+1;step<=frame;step++)ridge.step(1/24,{})
      window.lastStep=frame
      return {pic:document.getElementById('game').toDataURL('image/png').split(',')[1],gl:ridge.stage.renderer.getContext().getError(),state:ridge.read()}
    },frame)
    assert.equal(gl,0)
    const png=Buffer.from(pic,'base64')
    if(frame===0||frame===224)await writeFile('qa/shots/aa-'+label+'-'+frame+'.png',png)
    const {data,info}=await sharp(png).removeAlpha().raw().toBuffer({resolveWithObject:true})
    images.push({frame,state,pixels:data,w:info.width,h:info.height})
  }
  assert.ok(!p.errors.length)
  return {status,images}
 }finally{await p.close()}
}
try{
 for(const [width,height,kind] of [[864,303,'wide'],[411,784,'portrait']]){
   const before=await inspect('low',false,width,height,'before-'+kind)
   const after=await inspect('low',true,width,height,'after-'+kind)
   const results=before.images.map(({frame,state,pixels,w,h},i)=>{
     const fresh=after.images[i]
     assert.deepEqual(fresh.state,state)
     assert.equal(fresh.pixels.length,pixels.length)
     let sum=0,upper=0,big=0
     const mid=w*Math.floor(h*.45)*3
     for(let j=0;j<pixels.length;j++){
       const d=Math.abs(pixels[j]-fresh.pixels[j])
       sum+=d
       if(d>=16)big++
       if(j<mid)upper+=d
     }
     return {frame,mae:+(sum/pixels.length).toFixed(5),upper:+(upper/mid).toFixed(5),over16:+(big/pixels.length).toFixed(6)}
   })
   const avg=k=>+(results.reduce((total,v)=>total+v[k],0)/results.length).toFixed(6)
   const summary={kind,width,height,before:before.status,after:after.status,mae:avg('mae'),upper:avg('upper'),over16:avg('over16')}
   console.log(summary)
   out.push({...summary,results})
 }
 await writeFile('qa/perf/canvas-aa.json',JSON.stringify(out,null,2)+'\n')
}finally{await b.close()}
