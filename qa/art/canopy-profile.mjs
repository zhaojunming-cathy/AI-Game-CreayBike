import {launch,prep} from '../../scripts/browser.mjs'
const [quality='high',width='1280',height='720']=process.argv.slice(2)
const b=await launch(),p=await prep(b,+width,+height)
try{
 await p.goto('http://127.0.0.1:5173/qa/terrain.html?bare&q='+quality)
 await p.waitForFunction(()=>window.ready)
 const results=await p.evaluate(()=>{
   const st=window.stage,g=st.grove,renderer=st.renderer,gl=renderer.getContext()
   const read=new Uint8Array(4)
   const flush=()=>gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,read)
   const ranges=[0,340,615,832,1270,1500]
   const totals=[]
   function benchmark(s,on=true,n=24){
     g.group.visible=on
     window.gotoRidge(s)
     flush()
     const t=performance.now()
     for(let i=0;i<n;i++)window.gotoRidge(s+.15*i)
     flush()
     const ms=(performance.now()-t)/n
     const {calls,triangles}=renderer.info.render
     totals.push({s,ms:Math.round(ms*100)/100,calls,triangles,on,count:g.count,detail:g.group.getObjectByName('Crown terminals')?.geometry.instanceCount})
   }
   for(const s of ranges){
     benchmark(s,false)
     benchmark(s,true)
   }
   const ext=gl.getExtension('WEBGL_debug_renderer_info')
   return {totals,error:gl.getError(),vendor:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER)}
 })
 console.log(results.vendor,results.error)
 console.table(results.totals)
 if(p.errors.length||results.error)process.exitCode=1
}finally{await b.close()}
