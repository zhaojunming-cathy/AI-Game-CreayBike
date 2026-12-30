// Exercise the actual course. Watch all dynamic detail buffers, not just chosen stills.
import {launch,prep} from '../../scripts/browser.mjs'
import assert from 'node:assert/strict'
const b=await launch()
try{
 for(const quality of ['low','medium','high']){
  const p=await prep(b,900,640)
  await p.goto('http://127.0.0.1:5173/qa/terrain.html?bare&q='+quality)
  await p.waitForFunction(()=>window.ready)
  const out=await p.evaluate(async ()=>{
    const {stage:st}=window,g=st.grove,c=st.camera
    const {trackX,baseY,ground,widthAt,FINISH}=await import('/src/world/course.js')
    const patches=g.group.children.filter(m=>m.name.startsWith('Canopy '))
    const detail=g.group.getObjectByName('Crown terminals')
    const raw=new Float32Array(g.count*8)
    let filled=0
    for(const mesh of patches){
      const data=mesh.geometry.attributes.crown.data.array
      raw.set(data,filled)
      filled+=data.length
    }
    if(filled!==raw.length)throw Error('Static crown buffer mismatch')
    let minDistance=1e6,maxRadius=0,invalid=0
    for(let i=0;i<raw.length;i+=8){
      const x=raw[i],y=raw[i+1],z=raw[i+2],r=raw[i+3]
      if(!(r>0)||!(raw[i+5]>=0&&raw[i+5]<=1.00001)||!(raw[i+6]>=0&&raw[i+6]<=1.00001))invalid++
      maxRadius=Math.max(maxRadius,r)
      if(z>10||z<-FINISH-10||Math.abs(x-trackX(-z))>r*2.5+16)continue
      for(let s=Math.max(0,-z-r-2);s<=Math.min(FINISH,-z+r+2);s+=.75){
       for(const offset of [-1,0,1]){
         const u=offset*widthAt(s)
         const d=Math.hypot(trackX(s)+u-x,ground(s,u)+1.58-y,-s-z)/r
         minDistance=Math.min(minDistance,d)
       }
      }
    }
    let maxCount=0,worstS=0,overflow=0
    const cap=detail?.geometry.attributes.crown.data.count||0
    const active=[]
    if(detail){
      for(let s=0;s<=FINISH;s++){
       const u=.75*widthAt(s)*Math.sin(s*.05)
       c.position.set(trackX(s)+u,ground(s,u)+1.58,-s)
       c.lookAt(trackX(s+22),baseY(s+22)-3,-s-22)
       const start=performance.now()
       g.update({time:s/20,camera:c,s,dt:.05})
       active.push(performance.now()-start)
       const n=detail.geometry.instanceCount
       if(n>maxCount){maxCount=n;worstS=s}
       if(n>=cap)overflow++
      }
    }
    active.sort((a,b)=>a-b)
    window.gotoRidge(700)
    return {count:g.count,finite:raw.every(Number.isFinite),invalid,maxRadius,
      minDistance,maxCount,worstS,cap,overflow,
      cpuMedian:active[Math.floor(active.length*.5)],cpuP95:active[Math.floor(active.length*.95)],
      error:st.renderer.getContext().getError()}
  })
  console.log(quality,out)
  assert.equal(out.error,0)
  assert.equal(out.overflow,0)
  assert.equal(out.invalid,0)
  assert.equal(out.finite,true)
  assert.ok(out.minDistance>1)
  assert.equal(p.errors.length,0)
  await p.close()
 }
}finally{await b.close()}
