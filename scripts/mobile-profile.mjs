// Runs only in the local test harness, on an explicitly requested manual page.
// Keep the same WebGL context, loaded scene, aspect and camera for every trial.
// Reverse the order to reveal warm-up, paging, host contention and time drift.
export async function mobileProfile() {
 const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve))
 const send=async item=>{
   const res=await fetch('/sample',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({t:Math.round(performance.now()),...item})})
   if(!res.ok)throw Error('HTTP '+res.status)
 }
 const die=async reason=>{
   await send({kind:'error',message:String(reason).slice(0,250)})
   document.title='Profile error'
 }
 try{
  const params=new URLSearchParams(location.search)
  if(!(params.has('qa')&&params.has('manual')))return
  const start=performance.now()
  while(!window.ridge){await frame(); if(performance.now()-start>100000)throw Error('profile load timeout')}
  const r=window.ridge,renderer=r.stage.renderer,gl=renderer.getContext()
  const viewport=[innerWidth,innerHeight,devicePixelRatio]
  const [w,h]=viewport
  const info=gl.getExtension('WEBGL_debug_renderer_info')
  const gpu=gl.getParameter(info?.UNMASKED_RENDERER_WEBGL??gl.RENDERER)
  await send({kind:'browser',ua:navigator.userAgent,cores:navigator.hardwareConcurrency,viewport,gpu,quality:r.quality,hdr:r.stage.film.hdr})
  const group=params.has('flip')?['physics','still','idle','clear','half','ride']:['idle','clear','physics','still','ride','half']
  let round=0
  const describe=values=>{
   const sorted=[...values].sort((a,b)=>a-b)
   const p=n=>+sorted[Math.max(0,Math.ceil(n*sorted.length)-1)].toFixed(2)
   return {n:values.length,median:p(.5),p95:p(.95),max:p(1),over25:values.filter(n=>n>25).length}
  }
  const original=renderer.getClearColor({copy:c=>c.clone()})
  for(const mode of [...group,...group.toReversed()]){
   round++
   if(w!==innerWidth||h!==innerHeight||document.hidden)throw Error('viewport changed')
   const scale=1.45*.68*(mode==='half'?.5:1)
   r.stage.resize(w,h,scale)
   renderer.setClearColor(original)
   r.actions.restart()
   for(let i=0;i<12;i++)r.step(.2,{},false)
   r.redraw()
   const size=r.read().size
   if(mode==='clear')renderer.setClearColor(0x326968)
   const advance=(t,dt)=>{
     if(mode==='clear'){
       // Vary the clear colour slightly to exercise presentation.
       renderer.setClearColor((t%1100)<550?0x326968:0x356c6b)
       renderer.clear()
     }else if(mode==='physics')r.step(dt,{},false)
     else if(mode==='still')r.redraw()
     else if(mode!=='idle')r.step(dt,{},true)
   }
   const warm=await frame()
   let last=warm
   while(last-warm<1500){
     const t=await frame()
     advance(t,Math.min(.24,(t-last)*.001));last=t
   }
   const deltas=[],durations=[]
   const from=last,gameTime=r.read().elapsed
   do {
     const t=await frame()
     if(t<=last)continue
     const a=performance.now()
     advance(t,Math.min(.24,(t-last)*.001))
     durations.push(performance.now()-a)
     deltas.push(t-last);last=t
   }while(last-from<6000&&deltas.length<900)
   const state=r.read(),data={kind:'workload',round,mode,size,visible:!document.hidden,
     elapsed:+(last-from).toFixed(2),gameTime:+(state.elapsed-gameTime).toFixed(4),
     fps:+(1000*deltas.length/(last-from)).toFixed(2),interval:describe(deltas),submit:describe(durations),
     lost:gl.isContextLost(),gl:gl.getError(),view:[innerWidth,innerHeight],deltas10:deltas.map(x=>Math.round(x*10))}
   await send(data)
   if(data.lost||data.gl||!data.visible||state.mode!=='ride'||state.size.join()!==size.join())throw Error('changed or invalid sample')
  }
  r.actions.pause()
  await send({kind:'complete',trials:round})
  document.title='Profile complete'
 }catch(error){await die(error)}
}
