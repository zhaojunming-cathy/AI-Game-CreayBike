// Local-only telemetry for a fresh Safari / Chrome emulator. Does not boot,
// steer, jump or alter the race. The optional manual profile is separate.
// The shipped game has no telemetry endpoint.
import {mobileProfile} from './mobile-profile.mjs'
import {createServer} from 'node:http'
import {readFile,readdir,writeFile,mkdir} from 'node:fs/promises'
import {createReadStream} from 'node:fs'
import {extname,join} from 'node:path'
import assert from 'node:assert/strict'
const tag=process.argv[2]||'trial',port=Number(process.argv[3]||4189)
assert.match(tag,/^[a-z0-9-]{1,32}$/)
const output='qa/perf/mobile-'+tag+'.json'
await mkdir('qa/perf',{recursive:true})
const files=new Set((await readdir('dist',{recursive:true,withFileTypes:true})).filter(f=>f.isFile()).map(f=>'/'+join(f.parentPath,f.name).slice(5)))
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.webp':'image/webp','.woff2':'font/woff2'}
const events=[]
const profileTag=tag.startsWith('profile-')
function monitor(){
 const started=performance.now()
 const send=item=>fetch('/sample',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({t:Math.round(performance.now()-started),...item})}).catch(()=>{})
 // Read the state of the game's existing context on connection. No new
 // contexts, resume calls or audio streams are introduced by this observer.
 let output,outputs=0
 if(globalThis.AudioNode){
   const connect=AudioNode.prototype.connect
   AudioNode.prototype.connect=function(target,...args){
     const value=connect.call(this,target,...args)
     if(target===this.context.destination){output=this.context;outputs++}
     return value
   }
 }
 const view=()=>[innerWidth,innerHeight,Math.round(visualViewport?.width||0),Math.round(visualViewport?.height||0),devicePixelRatio]
 send({kind:'browser',ua:navigator.userAgent,cores:navigator.hardwareConcurrency,touches:navigator.maxTouchPoints,view:view()})
 addEventListener('error',e=>send({kind:'error',message:String(e.message)}))
 addEventListener('unhandledrejection',e=>send({kind:'error',message:String(e.reason)}))
 addEventListener('pointerdown',e=>send({kind:'press',type:e.pointerType,role:e.target.closest('button,#stick,canvas')?.id||e.target.closest('[data-action]')?.dataset.action||'document',x:Math.round(e.clientX),y:Math.round(e.clientY)}),true)
 const q=id=>document.getElementById(id)
 const trace=[]
 let mode='',last=0,start=0,initial=false,previous='',until=0
 function sample(t){
   const r=window.ridge
   if(!r){
     if(q('retry')&&!q('retry').hidden){send({kind:'error',message:q('loadingTitle').innerText});return}
     if(t-started>75000){send({kind:'error',message:'load timeout'});return}
     requestAnimationFrame(sample);return
   }
   const state=r.read(),gl=r.stage.renderer.getContext()
   if(!initial){
     send({kind:'loaded',quality:r.quality,version:gl.getParameter(gl.VERSION),renderer:gl.getParameter(gl.RENDERER),hdr:r.stage.film.hdr,attrs:gl.getContextAttributes(),probe:new URLSearchParams(location.search).get('probe')})
     initial=true
   }
   const active=state.mode==='ride'||state.mode==='fall'
   if(active&&last&&t>last)trace.push(t-last)
   last=active?t:0
   const key=view().join('x')+'_'+state.size.join('x')
   if(mode!==state.mode||previous!==key||(active&&t>until)){
     const sorted=trace.splice(0).sort((a,b)=>a-b)
     let timings=null
     if(sorted.length>1)timings={frames:sorted.length,fps:+(1000*sorted.length/sorted.reduce((a,b)=>a+b,0)).toFixed(2),p95:+sorted[Math.ceil(.95*sorted.length)-1].toFixed(1),max:+sorted.at(-1).toFixed(1)}
     const controls={}
     for(const item of document.querySelectorAll('#go,#pause,#stick,[data-action],#continue,#restart,#again,#sound,#settings')){
        const {x,y,width,height}=item.getBoundingClientRect()
        if(width&&height)controls[item.id||item.dataset.action]=[x,y,width,height].map(Math.round)
     }
     send({kind:'state',audio:{outputs,state:output?.state||null,hz:output?.sampleRate||null},view:view(),controls,quality:r.quality,scale:r.scale,gl:gl.getError(),jumps:r.race.jumps,distance:Math.round(r.race.distance),...state,timings})
     previous=key;mode=state.mode;until=t+2500
   }
   requestAnimationFrame(sample)
 }
 requestAnimationFrame(sample)
}
const template=(await readFile('dist/index.html','utf8')).replace('</body>','<script>('+monitor.toString()+')()</script></body>')
// Isolated A/B experiment for the Android Emulator. This is never served on
// the production site. Change a single context attribute before first use.
function testWithoutCanvasAA(){
 const c=document.getElementById('game'),get=c.getContext.bind(c)
 c.getContext=(type,options)=>type==='webgl2'?get(type,{...options,antialias:false}):get(type,options)
}
let writing=Promise.resolve()
const server=createServer(async(req,res)=>{
 const url=new URL(req.url,'http://127.0.0.1:'+port),path=url.pathname==='/'?'/index.html':url.pathname
 if(req.method==='POST'&&path==='/sample'&&req.headers.origin==='http://127.0.0.1:'+port&&req.headers['content-type']==='application/json'){
   let body=''
   for await(const chunk of req){body+=chunk;if(body.length>5000){res.writeHead(413);res.end();return}}
   try{
     const sample=JSON.parse(body)
     assert.ok((profileTag?['error','browser','workload','complete']:['state','error','browser','press','loaded']).includes(sample.kind))
     assert.ok(events.length<1500)
     events.push(sample)
     console.log(sample.kind==='state'?[sample.mode,sample.elapsed.toFixed(2),sample.distance,sample.size.join('x'),sample.quality,'gl',sample.gl,sample.timings?.fps].join(' '):body)
     writing=writing.then(()=>writeFile(output,JSON.stringify(events,null,2)+'\n'))
     await writing;res.writeHead(204)
   }catch{res.writeHead(400)}
   res.end();return
 }
 if(!files.has(path)||req.method!=='GET'){res.writeHead(404);res.end();return}
 res.writeHead(200,{'Content-Type':types[extname(path)]||'application/octet-stream','Cache-Control':'no-store'})
 if(path==='/index.html'&&url.searchParams.has('qa')&&profileTag&&url.searchParams.has('manual')){
   res.end((await readFile('dist/index.html','utf8')).replace('</body>','<script>('+mobileProfile.toString()+')()</script></body>'))
 }else if(path==='/index.html'&&url.searchParams.has('qa'))res.end(url.searchParams.get('probe')==='noaa'?template.replace('</body>','<script>('+testWithoutCanvasAA.toString()+')()</script></body>'):template)
 else createReadStream('dist'+path).pipe(res)
})
server.listen(port,'127.0.0.1',()=>console.log('Mobile QA: http://127.0.0.1:'+port+'/?qa'+(profileTag?'&manual':'')))
