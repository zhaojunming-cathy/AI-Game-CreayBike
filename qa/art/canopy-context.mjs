// Test a real WebGL context loss in this test browser's own canvas only.
import {launch,prep} from '../../scripts/browser.mjs'
import {strict as assert} from 'node:assert'
const b=await launch(),p=await prep(b,880,720)
try{
 await p.goto('http://127.0.0.1:5173/qa/terrain.html?q=high')
 await p.waitForFunction(()=>window.ready)
 await p.evaluate(()=>window.gotoRidge(700))
 const render=key=>p.screenshot({path:'qa/art/canopy-context-'+key+'.jpg',quality:94})
 const before=await render('before')
 const out=await p.evaluate(async()=>{
   const r=window.stage.renderer,c=r.domElement,gl=r.getContext()
   if(!gl.getExtension('WEBGL_lose_context'))return null
   const fire=async (name,trigger)=>{
      const ev=new Promise((resolve,reject)=>{
       const tid=setTimeout(()=>reject(new Error('Missing '+name)),4500)
       c.addEventListener(name,()=>{clearTimeout(tid);resolve()},{once:true})
      })
      trigger();await ev
   }
   await fire('webglcontextlost',()=>r.forceContextLoss())
   await new Promise(requestAnimationFrame)
   await fire('webglcontextrestored',()=>r.forceContextRestore())
   await new Promise(requestAnimationFrame)
   window.gotoRidge(700)
   return {error:r.getContext().getError(),count:window.stage.grove.count}
 })
 assert.ok(out,'WEBGL_lose_context not available')
 const after=await render('after')
 console.log('Restoration',out,'Same bytes',before.equals(after))
 assert.equal(out.error,0)
 assert.equal(p.errors.length,0)
}finally{await b.close()}
