// Draw an untouched run with the production race, controls, camera and WebGL scene.
// 24 fps matches the local reference. Simulation runs 5 fixed physics ticks per image.
import {launch,prep} from './browser.mjs'
import {mkdir,writeFile} from 'node:fs/promises'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {syncMixer,mux} from './capture-audio.mjs'
const [phase='ride',w='960',h=w,clip='',quality='high']=process.argv.slice(2)
if(clip&&(+w%2||+h%2))throw Error('H.264 export requires an even width and height')
const frames=[0,24,63,103,144,197,215,224,231,240,247,257,267,302,332,360]
const base=process.env.SITE||'http://127.0.0.1:4174/'
await mkdir('qa/shots',{recursive:true})
const b=await launch(),p=await prep(b,+w,+h)
const temp='work/'+phase+'-picture.mp4'
await mkdir('work',{recursive:true})
try{
 if(clip)await p.addInitScript(syncMixer,{frames:frames.at(-1)+1,rate:24})
 await p.goto(base+'?qa&manual&q='+quality,{waitUntil:'domcontentloaded'})
 await p.waitForFunction(()=>window.ridge)
 if(!clip&&!await p.evaluate(()=>ridge.options.mute))await p.click('#sound')
 await p.click('#go'); await p.keyboard.press('h')
 const meta=[],first=frames[0],last=frames.at(-1)
 const ff=clip&&spawn('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','image2pipe','-vcodec','mjpeg','-framerate','24','-i','-','-an','-vcodec','libx264','-preset','fast','-crf','16','-pix_fmt','yuv420p','-movflags','+faststart',temp],{stdio:['pipe','inherit','inherit']})
 const done=ff&&once(ff,'exit')
 for(let n=first;n<=last;n++){
   const capture=frames.includes(n)
   if(!capture&&!ff)continue
   const {pic,...sample}=await p.evaluate(async({n,capture})=>{
     if(window.recordedSound)await recordedSound.toFrame(n)
     const canvas=document.getElementById('game')
     if(!n)ridge.redraw()
     else for(let j=(window.lastStep||0)+1;j<=n;j++)ridge.step(1/24,{},true)
     window.lastStep=n
     const {lead,camYaw,camPitch,camRoll,camY,fov}=ridge.frame
     const bounds=ridge.stage.mountainBike.root.position.clone()
     bounds.y+=.8;bounds.project(ridge.stage.camera)
     const center=[(bounds.x+1)/2,(1-bounds.y)/2]
     const pic=canvas.toDataURL('image/jpeg',capture?.985:.967).split(',')[1]
     let actorBox=null
     if(capture){
       const bike=ridge.stage.mountainBike.root,mesh=bike.getObjectByName('Pacemaker')
       const vertex=bike.position.clone(),v=mesh.geometry.getAttribute('position')
       let top=1,bottom=0,left=1,right=0
       for(let i=0;i<v.count;i++){
         mesh.getVertexPosition(i,vertex).applyMatrix4(mesh.matrixWorld).project(ridge.stage.camera)
         const u=(1+vertex.x)*.5,y=(1-vertex.y)*.5
         top=Math.min(top,y);bottom=Math.max(bottom,y);left=Math.min(left,u);right=Math.max(right,u)
       }
       actorBox={top,bottom,left,right,height:bottom-top,width:right-left}
     }
     return {pic,n,center,actorBox,lead,camYaw,camPitch,camRoll,camY,fov,...ridge.read()}
   },{n,capture})
   const jpeg=Buffer.from(pic,'base64')
   if(ff&&!ff.stdin.write(jpeg))await once(ff.stdin,'drain')
   if(capture){
    meta.push(sample)
    await writeFile('qa/shots/'+phase+'-'+n+'.jpg',jpeg)
    console.log(n,...[sample.elapsed,sample.s,sample.air,sample.lead.spin,...sample.center].map(v=>v.toFixed(3)))
   }
 }
 if(ff){ff.stdin.end();const [code]=await done;if(code)throw Error('Video encoding failed');await mux(p,temp,clip)}
 await writeFile('qa/shots/'+phase+'-poses.json',JSON.stringify(meta,null,2))
 if(p.errors.length)process.exitCode=1
}finally{await b.close()}
