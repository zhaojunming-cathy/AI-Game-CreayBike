// A shot-to-shot screen-space diagnostic for the visible red jersey.
// Coordinates are fractions of the full frame. No tracking enters the game.
import {spawn} from 'node:child_process'
import {writeFile,mkdir} from 'node:fs/promises'

const [video='deliverables/Cloudbreak-ride.mp4',file='qa/perf/trace.json',original='reference.mp4']=process.argv.slice(2)
const w=480,h=480
function findJersey(rgb,previous){
 const queue=[],visited=new Uint8Array(w*h),isRed=new Uint8Array(w*h)
 for(let y=70;y<=365;y++)for(let x=110;x<368;x++){
   const j=y*w+x,i=j*3,r=rgb[i],g=rgb[i+1],b=rgb[i+2]
   if(r>60&&r>g*1.48&&r>b*1.25&&b>g*.58&&r-g>26){isRed[j]=1;queue.push(j)}
 }
 let best=null,score=0
 for(const start of queue){
   if(visited[start])continue
   const region=[start]
   visited[start]=1
   let mx=0,my=0
   for(let i=0;i<region.length;i++){
     const id=region[i]
     mx+=id%w;my+=Math.floor(id/w)
     for(let v=-3;v<=3;v++)for(let u=-3;u<=3;u++){
       const j=id+u+v*w
       if(isRed[j]&&!visited[j]){visited[j]=1;region.push(j)}
     }
   }
   const count=region.length
   if(count<7)continue
   mx/=count;my/=count
   const dist=(mx-previous.x*w)**2+(my-previous.y*h)**2
   const value=count/(1+dist/1000)
   if(value>score){score=value;best={x:+(mx/w).toFixed(5),y:+(my/h).toFixed(5),n:count}}
 }
 return best
}
async function decode(file){
 const ff=spawn('ffmpeg',['-loglevel','error','-i',file,'-an','-vf','scale=480:480','-pix_fmt','rgb24','-f','rawvideo','-'],{stdio:['ignore','pipe','inherit']})
 const done=new Promise(r=>ff.on('exit',r))
 const result=[],stride=w*h*3,frame=Buffer.alloc(stride)
 let used=0,last={x:.5,y:.6}
 for await(const chunk of ff.stdout){
   let src=0
   while(src<chunk.length){
     const n=Math.min(stride-used,chunk.length-src)
     chunk.copy(frame,used,src,src+n)
     used+=n;src+=n
     if(used===stride){
        const current=findJersey(frame,last)
        if(current)last=current
        result.push(current)
        used=0
     }
   }
 }
 if(await done)throw Error('ffmpeg could not decode '+file)
 return result
}
const reference=await decode(original),ride=await decode(video)
const samples=[]
for(let i=0;i<Math.min(ride.length,reference.length);i++){
 const a=reference[i],b=ride[i]
 if(a&&b)samples.push({n:i,r:a,g:b,dx:b.x-a.x,dy:b.y-a.y})
}
const regions=[]
for(const [from,to] of [[0,24],[25,90],[91,172],[173,205],[206,254],[255,294],[295,360],[0,360]]){
 const items=samples.filter(v=>v.n>=from&&v.n<=to)
 const mean=f=>+(items.reduce((s,v)=>s+f(v),0)/items.length*100).toFixed(2)
 regions.push({from,to,n:items.length,refX:mean(v=>v.r.x),gameX:mean(v=>v.g.x),refY:mean(v=>v.r.y),gameY:mean(v=>v.g.y),maeX:mean(v=>Math.abs(v.dx)),maeY:mean(v=>Math.abs(v.dy))})
}
console.log('Reference and game frames',reference.length,ride.length,'detected pairs',samples.length)
console.table(regions)
console.table(samples.filter(({n})=>n%24===0||[197,215,224,231,247,257,267,302,332].includes(n)).map(({n,r,g,dx,dy})=>[n,...[r.x,g.x,r.y,g.y,dx,dy].map(v=>+(v*100).toFixed(1)),r.n,g.n]))
await mkdir('qa/perf',{recursive:true})
await writeFile(file,JSON.stringify({referenceCount:reference.length,gameCount:ride.length,regions,samples}))
