import { launch } from './browser.mjs';
import { mkdir } from 'node:fs/promises';
import sharp from 'sharp';
const folder = 'qa/art/rider-' + (process.argv[2] || 'study');
await mkdir(folder, {recursive:true});
const browser=await launch();
try {
  const shots=[],errors=[];
  const page=await browser.newPage({viewport:{width:1024,height:900}});
  page.on('console', msg=>{if(msg.type()==='error')errors.push(msg.text());console.log(msg.type(),msg.text())});
  page.on('pageerror', msg=>{errors.push(msg.message);console.error(msg.message)});
  await page.goto('http://127.0.0.1:5173/qa/art/rider.html');
  await page.waitForFunction(()=>!!window.pose,{}, {timeout:15000});
  console.log(await page.evaluate(()=>window.deviceInfo));
  const list={
    descent:{s:0,dist:4.42,y:4.1},downhill:{s:0,angle:80,dist:4.55,y:2.23},
    back: {},right:{angle:90,dist:3.95},front:{angle:162},left:{angle:-64,dist:3.9,pedal:3.23},
    crouch:{angle:78,compress:1,pedal:1.57},steer:{angle:-8,steer:-1,lean:-.36,pedal:4.66},
    head:{angle:138,at:1.42,dist:1.27,y:1.65},
    pack:{angle:16,at:1.24,dist:1.65,y:1.92},
    flip1:{spin:.24,air:.63,angle:-6,dist:4.01,y:1.81},
    flip2:{spin:.45,air:.96,dist:3.61,y:1.76},
    flip3:{spin:.78,air:.52,dist:4.05,y:1.72},
    low:{angle:104,at:.405,dist:2.01,y:.44},
    chase:{angle:2,dist:5.25,y:1.83,at:1.42,fov:64},
    far:{dist:9.48,y:1.83,at:1.43,fov:64},
    ...Object.fromEntries(Array.from({length:16},(_,i)=>['jump-'+String(i).padStart(2,'0'),{s:144+i*2}]))
  };
  for (const [key,obj] of Object.entries(list)) {
    if(process.argv.length>3&&!process.argv.slice(3).includes(key))continue;
    const data=await page.evaluate(o=>o.s!=null?window.coursePose(o.s,o):window.pose({...o,info:false}),obj);
    console.log(key,data);
    const snap=await page.screenshot({path:folder+'/'+key+'.png'});
    if(key.startsWith('jump-')){
      const i=Number(key.slice(5));
      const input=await sharp(snap).resize(364,320).png().toBuffer();
      shots.push({input,left:i%4*364,top:Math.floor(i/4)*320});
    }
  }
  if(shots.length===16){
    await sharp({create:{width:1456,height:1280,channels:3,background:'#162027'}})
      .composite(shots).jpeg({quality:95}).toFile(folder+'/motion.jpg');
  }
  if(errors.length) process.exitCode=1;
}finally { await browser.close(); }
