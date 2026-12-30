import assert from 'node:assert/strict'
import {launch,prep} from './browser.mjs'
const b=await launch()
const tab=await prep(b,1000,1000)
try {
 await tab.goto('http://127.0.0.1:5173/qa/art/cockpit.html')
 await tab.waitForFunction(()=>window.ready,null,{timeout:8000})
 console.log(await tab.evaluate(()=>window.ready))
 const shots=[
  ['base',1000,1000,{}],
  ['ride',1440,840,{time:2.5,speed:15,pitch:-.48,lean:.09,steer:.2}],
  ['turn',1400,830,{time:4.45,speed:19,pitch:-.26,lean:-.34,steer:-.9,brake:.6}],
  ['air',1100,1100,{time:9.1,speed:16,pitch:-.08,air:1.5,vy:4.2}],
  ['phone',390,844,{time:6.7,speed:16,lean:.06,steer:.15}],
  ['mobileturn',390,844,{time:7.2,speed:15,lean:.35,steer:1}],
  ['hand',1050,680,{eye:[.265,-.135,-.62], target:[.296,-.339,-.739]}],
  ['press',1050,680,{eye:[.265,-.135,-.62], target:[.296,-.339,-.739],brake:1}],
  ['grip',1050,680,{eye:[.262,-.346,-.928],target:[.287,-.345,-.76]}],
  ['stunt',1600,820,{time:5,speed:24,air:2.3,vy:3,lean:.4,steer:1,spin:.68}],
  ['dive',1600,820,{time:7.2,speed:21,pitch:-.57,lean:.37,brake:1,steer:1}],
  ['landing',1590,820,{time:7,speed:21,pitch:-.57,lean:-.44,compress:1,brake:1,steer:-1}],
  ['dark',1000,1000,{direct:0,ambient:0,ibl:0}],
  ['skyonly',1000,1000,{direct:0}],
  ['sunonly',1000,1000,{ambient:0,ibl:0}],
  ['sunleft',1000,1000,{sun:[-.9,.46,-.08]}],
  ['fork',1000,750,{eye:[.95,-.425,-1.06],target:[0,-.65,-1.05]}],
  ['forkcomp',1000,750,{eye:[.95,-.425,-1.06],target:[0,-.65,-1.05],compress:1,brake:1}],
  ['stem',960,650,{eye:[.026,-.126,-.56],target:[0,-.35,-.79]}],
 ]
 for (const [name,width,height,params] of shots){
   if(process.argv[2]&&!process.argv.slice(2).includes(name))continue
   await tab.setViewportSize({width,height})
   await tab.waitForFunction(()=>typeof window.show==='function')
   await tab.evaluate(p=>window.show(p),params)
   const y=params.eye?0:Math.round(height*.54)
   await tab.screenshot({timeout:5000,path:'qa/art/cockpit-'+name+'.png',clip:{x:0,y,width,height:height-y}})
 }
 await tab.waitForFunction(()=>typeof window.survey==='function')
 const report=await tab.evaluate(()=>window.survey())
 console.table(report.results.map(row=>Object.fromEntries(Object.entries(row).map(([k,v])=>[k,+v.toFixed(4)]))))
 const {results,...summary}=report
 console.log(summary)
 assert.equal(report.invalid.length,0)
 assert.ok(report.frozen && report.restored)
 assert.ok(Math.abs(report.wheelRad + 16/.369/60)<1e-6)
 for(const r of results) assert.equal(r.clipped,0,'grip centre left the frame at aspect '+r.aspect)
 if(tab.errors.length)throw Error(tab.errors)
}finally{await b.close()}
