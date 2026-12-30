// Frame-stepped capture of the in-game follow camera and the guide trajectory.
// Render the previous frame as well so motion blur sees a genuine 1/60 s step.
import { launch, prep } from './browser.mjs';
import { mkdir, writeFile } from 'node:fs/promises';
import { Race, emptyControls } from '../src/sim/race.js';
const { followCamera } = await import(process.env.RIDER_CAMERA || '../src/sim/camera.js');
import sharp from 'sharp';
const size=Number(process.argv[2]??864);
const dir='qa/art/rider-follow' + (process.env.RIDER_PASS ? '-' + process.env.RIDER_PASS : '');
await mkdir(dir,{recursive:true});
const browser=await launch();
const page=await prep(browser,size,size);
try {
  await page.goto('http://127.0.0.1:5173/qa/terrain.html',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.ready,null,{timeout:35000});
  const shots=[],stats=[];
  const moments=[0,1,2,3,5,7,8,8.5,8.83,9,9.375,9.625,10,10.25,10.5,11,12,13,14,15];
  const race=new Race(),follow=followCamera();
  let frame=0, now=follow.frame(race,0,1),prev=now;
  race.start();
  for(const [i,t] of moments.entries()){
    while(frame<Math.round(t*60)){
      const dt=race.advance(1/60,emptyControls);
      prev=now;now=follow.frame(race,dt,1);frame++;
    }
    const bounds=await page.evaluate(([a,b])=>{
      const stage=window.stage;
      stage.draw(a);stage.draw(b);
      const mesh=stage.mountainBike.root.children[0],v=stage.camera.position.clone();
      let top=-Infinity,left=Infinity,right=-Infinity,bottom=Infinity;
      for(let j=0;j<mesh.geometry.attributes.position.count;j++){
        mesh.getVertexPosition(j,v).applyMatrix4(mesh.matrixWorld).project(stage.camera);
        left=Math.min(left,v.x);right=Math.max(right,v.x);top=Math.max(top,v.y);bottom=Math.min(bottom,v.y);
      }
      return {left:(left+1)/2,top:(1-top)/2,width:(right-left)/2,height:(top-bottom)/2};
    },[prev,now]);
    stats.push({seconds:frame/60,s:now.s,guideAir:now.lead.air,spin:now.lead.spin,...bounds});
    const shot=await page.screenshot({path:dir+'/time-'+t+'.jpg',type:'jpeg',quality:96});
    const input=await sharp(shot).resize(334,334).jpeg({quality:95}).toBuffer();
    shots.push({input,left:i%4*334,top:Math.floor(i/4)*334});
  }
  await sharp({create:{width:1336,height:1670,channels:3,background:'#162027'}})
    .composite(shots).jpeg({quality:95}).toFile(dir+'/at-speed.jpg');
  await writeFile(dir+'/neutral-run.json',JSON.stringify(stats,null,2)+'\n');
  console.log(stats.map(v=>[v.seconds.toFixed(2),v.s.toFixed(1),...[v.top,v.height,v.width].map(n=>(n*100).toFixed(1)+'%')]));
  if(page.errors.length)process.exitCode=1;
}finally{await browser.close()}
