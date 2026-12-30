import {launch,prep} from '../../scripts/browser.mjs'
import sharp from 'sharp'
const [quality='high',W='1000',H='920',frames='0,657,700,1290']=process.argv.slice(2)
const b=await launch(),p=await prep(b,+W,+H)
try{
 await p.goto('http://127.0.0.1:5173/qa/terrain.html?q='+quality)
 await p.waitForFunction(()=>window.ready)
 // Test only. Both shots use the stage's hand and bar shaders with identical
 // geometry. Isolate the shadow input by placing the probe outside the atlas.
 await p.evaluate(()=>{
   const st=window.stage,seen=new Set()
   window.probes=[]
   const openSky=st.camera.position.clone().set(6100,0,-100)
   st.fg.traverse(o=>{
     const m=o.material
     if(!o.isMesh||seen.has(m))return
     seen.add(m)
     const bind=m.onBeforeCompile,key=m.customProgramCacheKey()
     m.onBeforeCompile=function(s,r){
       bind.call(this,s,r)
       if(s.uniforms.uPlayerEye){
         const probe=s.uniforms.uPlayerEye
         window.probes.push(probe)
         probe.value=openSky
       }
     }
     m.customProgramCacheKey=()=>key+'-canopy-ab'
     m.needsUpdate=true
   })
 })
 const pics=[]
 for(const mode of ['clear','shade']){
   if(mode==='shade') await p.evaluate(()=>{
     if(!window.probes.length)throw new Error('No active foreground shadow receiver')
     for(const probe of window.probes)probe.value=window.stage.camera.position
   })
   for(const num of frames.split(',')){
     await p.evaluate(i=>window.gotoRidge(+i),num)
     const image=await p.screenshot({type:'png',clip:{x:0,y:Math.floor(+H*.65),width:+W,height:Math.floor(+H*.35)}})
     const {data,info}=await sharp(image).removeAlpha().raw().toBuffer({resolveWithObject:true})
     if(mode==='clear'){pics.push(data);continue}
     const before=pics.shift();let changed=0,contrast=0
     for(let k=0;k<data.length;k+=3){
       if(before[k]-data[k]>3){changed++;contrast+=before[k]-data[k]}
     }
     console.log(num,changed,Math.round(contrast/(changed||1)))
     const name='qa/art/canopy-bars-'+quality+'-'+num+'.jpg'
     await sharp(Buffer.concat([before,data]),{raw:{width:info.width,height:info.height*2,channels:3}}).jpeg({quality:95}).toFile(name)
   }
 }
 if(p.errors.length)process.exitCode=1
}finally{await b.close()}
