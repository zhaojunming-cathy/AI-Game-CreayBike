// Short requestAnimationFrame baseline on an otherwise empty local page.
// No game, GPU queries, user profile, or browser extensions are involved.
import {launch,prep} from './browser.mjs'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const name=process.argv[2]||'refresh'
const browser=await launch()
try {
  const page=await prep(browser,1920,1080)
  await page.context().setOffline(true)
  await page.setContent('<!doctype html><title>Refresh check</title>')
  const result=await page.evaluate(()=>new Promise(done=>{
    const deltas=[]
    let last=0,start=0
    function frame(t){
       if(!start)start=t
       if(last&&t>last)deltas.push(+(t-last).toFixed(2))
       last=t
       if(t-start<3500){requestAnimationFrame(frame);return}
       done({width:innerWidth,height:innerHeight,hidden:document.hidden,visibility:document.visibilityState,
            fps:+(1000*deltas.length/(t-start)).toFixed(2),max:Math.max(...deltas),min:Math.min(...deltas),intervals:deltas})
    }
    requestAnimationFrame(frame)
  }))
  assert.ok(result.intervals.length>2&&!result.hidden)
  result.version=browser.version()
  result.errors=page.errors
  await mkdir('qa/perf',{recursive:true})
  await writeFile('qa/perf/'+name+'.json',JSON.stringify(result,null,2)+'\n')
  console.log(name,result.fps,result.min,result.max,result.intervals.length)
}finally{await browser.close()}
