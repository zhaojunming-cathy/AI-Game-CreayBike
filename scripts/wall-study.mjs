// Inspect the main cliff under the real sky, with the production shadow atlas.
import {launch,prep} from './browser.mjs'
import {mkdir,writeFile} from 'node:fs/promises'
const base=process.env.SITE||'http://127.0.0.1:5173/'
const [phase='test',width=1060,height=720]=process.argv.slice(2)
await mkdir('work',{recursive:true})
const b=await launch(),p=await prep(b,+width,+height)
try{
  await p.goto(base+'qa/terrain.html?bare')
  await p.waitForFunction(()=>window.ready)
  for(const [name,x,y,s,cx,cy,cs,fov] of [
   ['wall',70,346,35,94,259,400,35],
   ['cliff',194,270,265,126,255,399,38],
   ['arch',8,296,485,60,315,750,42],
   ['surf',376,144,205,210,65,416,45],
   ['islands',11,479,-22,-30,243,680,51]
  ]){
    const img=await p.evaluate(([x,y,s,cx,cy,cs,fov])=>{
      stage.draw({camX:x,camY:y,s,time:0,speed:0,dt:0,camPitch:Math.atan2(cy-y,Math.hypot(cx-x,cs-s)),camYaw:Math.atan2(cx-x,cs-s),camRoll:0,fov,cockpit:false})
      return stage.renderer.domElement.toDataURL('image/jpeg',.96).split(',')[1]
    },[x,y,s,cx,cy,cs,fov])
    await writeFile('work/'+phase+'-'+name+'.jpg',Buffer.from(img,'base64'))
  }
  if(p.errors.length)process.exitCode=1
}finally{await b.close()}
