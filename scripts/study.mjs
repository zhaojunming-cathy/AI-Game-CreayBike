import {launch,prep,hardware} from './browser.mjs'
const [phase='land',args='0,56,151,230,474,909,1535',wid=900,hei=900,path='qa/terrain.html']=process.argv.slice(2)
const b=await launch(),p=await prep(b,+wid,+hei)
try{
 await p.goto('http://127.0.0.1:5173/'+path,{waitUntil:'domcontentloaded'})
 await p.waitForFunction(()=>window.ready,null,{timeout:35000})
 for(let s of args.split(',')){
  console.log(s,await p.evaluate(n=>window.gotoRidge(+n),s))
  await p.screenshot({path:'qa/shots/'+phase+'-'+s+'.jpg',quality:94})
 }
 if(p.errors.length)process.exitCode=1
}finally{await b.close()}
