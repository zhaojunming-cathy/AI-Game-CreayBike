// Continuous high-resolution render. The deterministic driver records ordinary
// steering and pedal inputs. The browser advances the real race at 120 Hz, and
// the normal WebAudio mixer is clocked to the exact frame presentation times.
import {launch,prep} from './browser.mjs'
import {syncMixer,mux} from './capture-audio.mjs'
import {Race} from '../src/sim/race.js'
import {riderInput,landmarks} from '../tests/driver.mjs'
import {mkdir,writeFile} from 'node:fs/promises'
import {dirname} from 'node:path'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import assert from 'node:assert/strict'
const [name='course',w=1920,h=1080,hz=60,dest='deliverables/Cloudbreak-course.mp4',limit='0']=process.argv.slice(2)
const site=process.env.SITE||'http://127.0.0.1:4174/', dt=1/hz
assert.ok([24,30,60].includes(+hz)&&w%2===0&&h%2===0)
const tape=[],sim=new Race()
sim.start()
for(let i=0;sim.active&&i<hz*180;i++){
  const keys=riderInput(sim,landmarks)
  sim.advance(dt,keys)
  tape.push({s:sim.s,keys})
}
assert.ok(sim.finished&&sim.penalty===0&&sim.cleared===10)
if(+limit)tape.length=Math.min(tape.length,Math.floor(hz*limit))
const frames=tape.length+1,rate=+hz,marks=[1,45,104,131,153,158,164,170,178,215,248,270,296,301,308,350,368,382,398,438,442,447,464,512,533,563,612,629,657,707,738,754,758,763,781,801,810,814,850,880,905,930,951,969,1011,1032,1038,1044,1087,1116,1145,1184,1205,1233,1261,1293,1313,1347,1354,1361,1382,1422,1433,1444,1475,1500,1514,1519,1524,1544,1565,1576,1585,1591,1596,1600]
const b=await launch(),p=await prep(b,+w,+h)
const temp='work/'+name+'-silent.mp4'
const coverage={width:+w,height:+h,rate,frames,fields:['s','left','top','right','bottom','redLeft','redTop','redRight','redBottom','near','far'],rows:[]}
const info={frames,rate,width:+w,height:+h,browser:b.version(),source:'WebGL2, 120 Hz race, analogue test input, HUD hidden, production WebAudio mixer',stills:[]}
let ff,done
try{
  for(const dir of ['work','qa/shots','qa/perf',dirname(dest)])await mkdir(dir,{recursive:true})
  await p.addInitScript(syncMixer,{frames,rate})
  await p.goto(site+'?qa&manual&q=high',{waitUntil:'domcontentloaded'})
  await p.waitForFunction(()=>window.ridge)
  await p.click('#go');await p.keyboard.press('h')
  assert.equal(await p.evaluate(()=>ridge.options.mute),false)
  ff=spawn('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','image2pipe','-vcodec','mjpeg','-framerate',String(rate),'-i','-','-an','-vcodec','libx264','-threads','6','-preset','fast','-crf','18','-maxrate','38M','-bufsize','76M','-pix_fmt','yuv420p','-movflags','+faststart',temp],{stdio:['pipe','inherit','inherit']})
  let encoderError
  ff.stdin.on('error',e=>encoderError=e)
  done=once(ff,'exit')
  const started=performance.now()
  for(let n=0;n<frames;n++){
    const {s,keys}=tape[n-1]||{s:0,keys:{}}
    const mark=s>=marks[0]?marks.shift():null
    const {data,box,vertices,redVertices,...sample}=await p.evaluate(async ({keys,s,n,dt,mark})=>{
       await recordedSound.toFrame(n)
       if(n===0)ridge.redraw()
       else ridge.step(dt,keys,true)
       if(Math.abs(ridge.race.s-s)>.001)throw Error('Race divergence at '+s)
       const canvas=ridge.stage.renderer.domElement
       const data=canvas.toDataURL('image/jpeg',mark===null?.967:.986).split(',')[1]
       // Measure the full skinned mesh on every frame after drawing. A projected
       // rectangle and a patch of red in the encoded image are two independent
       // checks. Neither can guarantee visibility of every part of the bike.
       const root=ridge.stage.mountainBike.root,mesh=root.getObjectByName('Pacemaker')
       const vertex=root.position.clone(),rgb=mesh.geometry.getAttribute('color')
       let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity
       let rl=Infinity,rt=Infinity,rr=-Infinity,rb=-Infinity,near=Infinity,far=-Infinity,redVertices=0
       for(let i=0;i<rgb.count;i++){
         mesh.getVertexPosition(i,vertex).applyMatrix4(mesh.matrixWorld).project(ridge.stage.camera)
         const x=(vertex.x+1)*.5,y=(1-vertex.y)*.5
         left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y)
         near=Math.min(near,vertex.z);far=Math.max(far,vertex.z)
         const red=rgb.getX(i)
         if(red>0.05&&red>rgb.getY(i)*6&&red>rgb.getZ(i)*4){
           redVertices++
           rl=Math.min(rl,x);rr=Math.max(rr,x);rt=Math.min(rt,y);rb=Math.max(rb,y)
         }
       }
       const box=[s,left,top,right,bottom,rl,rt,rr,rb,near,far].map(v=>+v.toFixed(6))
       if(!box.every(Number.isFinite))throw Error('Missing lead projection at '+n)
       const measure={data,box,vertices:rgb.count,redVertices}
       if(mark===null)return measure
       const {lead,camYaw,camPitch,camRoll,fov}=ridge.frame
       return {...measure,n,mark,lead,camYaw,camPitch,camRoll,fov,...ridge.read()}
    },{keys,s,n,dt,mark})
    if(!n)Object.assign(coverage,{vertices,redVertices})
    assert.equal(vertices,coverage.vertices)
    assert.equal(redVertices,coverage.redVertices)
    coverage.rows.push(box)
    const bytes=Buffer.from(data,'base64')
    if(encoderError)throw encoderError
    if(!ff.stdin.write(bytes))await once(ff.stdin,'drain')
    if(mark!==null){
      info.stills.push(sample)
      await writeFile('qa/shots/'+name+'-'+mark+'.jpg',bytes)
    }
    if(n%(rate*5)===0)console.log('film',n,'/',frames,'time',Math.round(n/rate),'s',Math.round(s),'rendered in',Math.round((performance.now()-started)/1000))
  }
  ff.stdin.end()
  const [code]=await done
  if(code!==0)throw Error('Video encoding failed')
  info.final=await p.evaluate(()=>({...ridge.read(),splits:ridge.race.splits,jumps:ridge.race.jumps,peak:ridge.race.peak,bestJump:ridge.race.bestJump,glError:ridge.stage.renderer.getContext().getError()}))
  if(!+limit){
    assert.ok(info.final.mode==='finish'&&info.final.cleared===10&&info.final.penalty===0)
    assert.equal(marks.length,0)
  }
  await mux(p,temp,dest)
  info.errors=p.errors
  assert.equal(coverage.rows.length,frames)
  await writeFile('qa/perf/'+name+'-coverage.json',JSON.stringify(coverage)+'\n')
  await writeFile('qa/perf/'+name+'.json',JSON.stringify(info,null,2))
  console.log('finish',info.final.mode,'race time',info.final.elapsed,'penalties',info.final.penalty,'frames',frames,'file',dest)
  assert.equal(p.errors.length,0);assert.equal(info.final.glError,0)
}finally{
  if(ff&&ff.exitCode===null)ff.kill()
  await b.close()
}
