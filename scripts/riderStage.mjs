// Drive the same camera and terrain used for the project-wide art pass.
// The projected rider extent is a geometry metric; actual occlusion is
// checked in the resulting screenshots.
import { launch, prep } from './browser.mjs';
import { mkdir, writeFile } from 'node:fs/promises';
import sharp from 'sharp';
const dir='qa/art/rider-stage';
await mkdir(dir,{recursive:true});
const browser=await launch();
const page=await prep(browser,960,960);
try{
  await page.goto('http://127.0.0.1:5173/qa/terrain.html',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.ready,null,{timeout:35000});
  const shots=[], stats=[];
  const positions=[0,45,136,148,151,154,157,160,163,166,169,172,178,190,230,442];
  for (const [i,s] of positions.entries()) {
    const info=await page.evaluate(s=>{
      window.gotoRidge(s);
      const {mountainBike,camera}=window.stage;
      const mesh=mountainBike.root.children[0], n=mesh.geometry.attributes.position.count;
      const v=camera.position.clone();
      let top=-Infinity,left=Infinity,right=-Infinity,bottom=Infinity;
      for(let i=0;i<n;i++){
        mesh.getVertexPosition(i,v).applyMatrix4(mesh.matrixWorld).project(camera);
        left=Math.min(left,v.x);right=Math.max(right,v.x);
        top=Math.max(top,v.y);bottom=Math.min(bottom,v.y);
      }
      return {s,left:(left+1)/2,top:(1-top)/2,width:(right-left)/2,height:(top-bottom)/2};
    },s);
    stats.push(info);
    const shot=await page.screenshot({path:dir+'/ridge-'+s+'.jpg',type:'jpeg',quality:95});
    const thumb=await sharp(shot).resize(394,394).jpeg({quality:94}).toBuffer();
    shots.push({input:thumb,left:i%4*394,top:Math.floor(i/4)*394});
  }
  await sharp({create:{width:1576,height:1576,channels:3,background:'#162027'}})
    .composite(shots).jpeg({quality:94}).toFile(dir+'/motion.jpg');
  await writeFile(dir+'/rider-projection.json',JSON.stringify(stats,null,2)+'\n');
  console.log(stats.map(({s,width,height})=>[s,(100*width).toFixed(1)+'%',(100*height).toFixed(1)+'%']));
  if(page.errors.length)process.exitCode=1;
}finally{await browser.close()}
