import {launch,prep} from '../../scripts/browser.mjs'
const [phase='study',quality='high',views='0,1,2,3,4,5,6',bench='']=process.argv.slice(2)
const b=await launch(),p=await prep(b,1190,640)
try{
 p.on('console',m=>{if(m.type()==='log')console.log(m.text())})
 await p.goto('http://127.0.0.1:5173/qa/art/canopy.html?quality='+quality)
 await p.waitForFunction(()=>window.ready)
 for(const i of views.split(',')){
  console.log(i,await p.evaluate(v=>window.view(+v),i))
  await p.screenshot({path:'qa/art/canopy-'+phase+'-'+i+'.jpg',quality:95})
 }
 if(bench)for(const i of bench.split(','))console.log('benchmark mean/median/p95 ms, frame, update, render',i,await p.evaluate(v=>window.benchmark(+v),i))
 if(p.errors.length)process.exitCode=1
}finally{await b.close()}
