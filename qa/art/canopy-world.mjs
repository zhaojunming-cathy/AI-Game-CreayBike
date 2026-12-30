import {launch,prep} from '../../scripts/browser.mjs'
const [phase='world',quality='high',views='0,41,136,168,224,279,381,423,560,720,880,1120,1300,1540',W='1000',H='850']=process.argv.slice(2)
const b=await launch(),p=await prep(b,+W,+H)
try{
 await p.goto('http://127.0.0.1:5173/qa/terrain.html?bare&q='+quality)
 await p.waitForFunction(()=>window.ready)
 console.log(await p.evaluate(()=>{
   const {grove,renderer}=window.stage
   const start=performance.now()
   const bake=grove.bakeShadows(renderer)
   return {count:grove.count,bake,submitMs:performance.now()-start}
 }))
 for(const i of views.split(',')){
   console.log(i,await p.evaluate(v=>{
      window.gotoRidge(+v)
      return window.stage.grove.group.children.map(c=>c.geometry.instanceCount)
   },i))
   await p.screenshot({path:'qa/art/canopy-'+phase+'-'+i+'.jpg',quality:95})
 }
 if(p.errors.length)process.exitCode=1
}finally{await b.close()}
