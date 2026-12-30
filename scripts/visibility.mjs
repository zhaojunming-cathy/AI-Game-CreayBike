// Verify the racing line from the actual following camera. Projected centre
// includes the lead bike's world position, but not its skeletal pose or flags.
import {PerspectiveCamera,Vector3} from 'three'
import {Race} from '../src/sim/race.js'
import {followCamera} from '../src/sim/camera.js'
import {ground,trackX} from '../src/world/course.js'
import {riderInput,landmarks} from '../tests/driver.mjs'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const modes={
  coast:r=>({}),race:r=>riderInput(r,landmarks),
  wide:r=>({steer:.27*Math.sin(.11*r.s),pedal:.58,jump:r.s%75<.35}),
  stop:r=>({brake:r.elapsed>7&&r.elapsed<10||r.elapsed>23&&r.elapsed<27?1:0,pedal:.74})
}
const point=new Vector3(),cam=new PerspectiveCamera(),results=[]
function check(aspect,hz,scenario,reduced){
 const r=new Race(),eye=followCamera(),bad=[],behind=[],zoom=[],rates=[],roll=[],angles=[]
 let prev,h=0,frames=0,closest=300,minX=1,minY=1,maxX=0,maxY=0,obstructed=0
 r.start()
 for(let i=0;r.active&&i<hz*200;i++){
  const dt=r.advance(1/hz,modes[scenario](r))
  const p=eye.frame(r,dt,aspect,reduced)
  if(r.mode!=='ride')continue
  const lead=p.lead
  cam.aspect=aspect;cam.fov=p.fov
  cam.position.set(p.camX,p.camY,-r.s);cam.rotation.set(p.camPitch,-p.camYaw,p.camRoll,'YXZ')
  cam.updateProjectionMatrix();cam.updateMatrixWorld()
  point.set(lead.x,lead.y+.85,lead.z).project(cam)
  const x=(point.x+1)/2,y=(1-point.y)/2
  minX=Math.min(x,minX);maxX=Math.max(x,maxX)
  minY=Math.min(y,minY);maxY=Math.max(y,maxY)
  const s=Number(r.s.toFixed(2))
  if(x<0||x>1||y<0||y>1)bad.push({s,x:+x.toFixed(3),y:+y.toFixed(3)})
  const gap=-lead.z-r.s
  closest=Math.min(closest,gap)
  if(gap<2)behind.push(s)
  if(i%4===0){
    zoom.push(s)
    for(let j=1;j<10;j++){
      const t=j/10,d=r.s+gap*t
      if(p.camY+(lead.y+.85-p.camY)*t<ground(d,p.camX+(lead.x-p.camX)*t-trackX(d))){
        obstructed++
        break
      }
    }
  }
  if(prev&&r.s>prev.s){
   const deg=hz*180/Math.PI
   const speed=Math.hypot(p.camPitch-prev.camPitch,p.camYaw-prev.camYaw,p.camRoll-prev.camRoll)*deg
   rates.push(speed)
   roll.push(Math.abs(p.camRoll*180/Math.PI))
   if(speed>h){h=speed;angles[0]=s}
  }
  prev=p
  frames++
 }
 const q=(arr,a)=>+arr.sort((a,b)=>a-b)[Math.floor(a*arr.length)].toFixed(2)
 const report={aspect,hz,scenario,reduced,frames,misses:bad.length,obstructed,probes:zoom.length,behind:behind.length,
   closest:+closest.toFixed(2),p95:q(rates,.95),p99:q(rates,.99),peak:+h.toFixed(2),at:angles[0],roll95:q(roll,.95),
   minX:+minX.toFixed(3),maxX:+maxX.toFixed(3),minY:+minY.toFixed(3),maxY:+maxY.toFixed(3),crashes:r.crashes,
   bad:bad.filter((v,i)=>!i||v.s-bad[i-1].s>3)}
 results.push(report)
}
for(const ar of [1.7778,1,.462,.36]){
 for(const key of Object.keys(modes))check(ar,60,key,false)
 check(ar,24,'race',false);check(ar,60,'race',true)
}
console.table(results.map(({frames,probes,behind,closest,bad,...v})=>v))
await mkdir('qa/perf',{recursive:true})
await writeFile('qa/perf/'+(process.argv[2]||'visibility')+'.json',JSON.stringify(results,null,2))
for(const x of results){
 assert.equal(x.behind,0)
 if(x.scenario==='race'||x.scenario==='coast')assert.equal(x.misses,0,x.scenario+' centre left the view at aspect '+x.aspect)
}
