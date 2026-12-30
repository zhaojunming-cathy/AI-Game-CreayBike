// Decode both H.264 and AAC end to end. Compare decoded RGB frames to the
// original WebGL captures at the exact frame numbers used for encoding.
import {execFileSync,spawn} from 'node:child_process'
import {once} from 'node:events'
import {readFile,writeFile,mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
import sharp from 'sharp'
const read=async file=>JSON.parse(await readFile(file))
const fmt=n=>Number(n.toFixed(4))
async function verify(name,frames,stills,width,height,fps,tag){
 const path='deliverables/Cloudbreak-'+name+'.mp4'
 const probeArgs=['-v','error','-show_entries','stream=codec_name,width,height,avg_frame_rate,nb_frames,duration,channels,sample_rate','-of']
 const probe=form=>execFileSync('ffprobe',[...probeArgs,form,path],{encoding:'utf8'})
 const {streams}=JSON.parse(probe('json'))
 const v=streams.find(s=>s.codec_name==='h264'),a=streams.find(s=>s.codec_name==='aac')
 assert.equal(streams.length,2)
 assert.equal(+v.nb_frames,frames)
 assert.equal(v.width,width)
 assert.equal(v.height,height)
 assert.equal(v.avg_frame_rate,fps+'/1')
 assert.ok(Math.abs(+v.duration-frames/fps)<.001)
 assert.equal(a.channels,2)
 assert.equal(+a.sample_rate,48000)
 assert.ok(Math.abs(+v.duration-Number(a.duration))<=1/fps)
 const samples=stills.map(s=>s.n)
 assert.deepEqual([...new Set(samples)].sort((x,y)=>x-y),samples)
 const select='select='+samples.map(n=>'eq(n\\,'+n+')').join('+')
 const ff=spawn('ffmpeg',['-nostats','-hide_banner','-loglevel','info','-xerror','-i',path,'-map','0:v:0','-vf',select,'-fps_mode','passthrough','-pix_fmt','rgb24','-f','rawvideo','pipe:1','-map','0:a:0','-af','volumedetect','-f','null','-'],{stdio:['ignore','pipe','pipe']})
 const done=once(ff,'exit')
 let log=''
 ff.stderr.on('data',d=>log+=d)
 const stride=width*height*3,frame=Buffer.allocUnsafe(stride)
 let used=0
 const rows=[]
 try{
   for await(const chunk of ff.stdout){
      let pos=0
      while(pos<chunk.length){
        const size=Math.min(chunk.length-pos,stride-used)
        chunk.copy(frame,used,pos,pos+size)
        used+=size;pos+=size
        if(used===stride){
          const s=stills[rows.length],id=s.mark??s.n
          const data=await sharp('qa/shots/'+tag+'-'+id+'.jpg').removeAlpha().raw().toBuffer()
          assert.equal(data.length,stride)
          let sum=0,squared=0
          for(let i=0;i<stride;i++){
             const x=data[i]-frame[i]
             sum+=Math.abs(x);squared+=x*x
          }
          rows.push({index:s.n,id,mae:fmt(sum/stride),psnr:fmt(10*Math.log10(255*255*stride/squared))})
          used=0
        }
      }
   }
   const [code]=await done
   assert.equal(code,0,log.slice(-1100))
 }finally{if(ff.exitCode===null)ff.kill()}
 assert.equal(used,0)
 assert.equal(rows.length,stills.length)
 const nSamples=Number(log.match(/n_samples: ([1-9][0-9]+)/)?.[1])
 const volume=k=>Number(log.match(new RegExp(k+'_volume: (-?[0-9.]+) dB'))?.[1])
 const mean=volume('mean'),peak=volume('max')
 assert.ok(nSamples>0&&mean>-65&&peak<0,log.slice(-1000))
 const summary={count:rows.length,mae:fmt(rows.reduce((x,r)=>x+r.mae,0)/rows.length),maxMAE:Math.max(...rows.map(r=>r.mae)),minPSNR:Math.min(...rows.map(r=>r.psnr))}
 console.log(name,frames,'frames decoded',summary,'audio peak',peak)
 assert.ok(summary.minPSNR>21&&summary.maxMAE<15)
 await writeFile('qa/perf/'+name+'-probe.txt',probe('compact'))
 return {name,streams,summary,rows,nSamples,mean,peak}
}
await mkdir('qa/perf',{recursive:true})
if(process.argv[2]==='live'){
 const d=await read('qa/perf/live.json')
 const result=await verify('live',d.frames,d.stills,d.width,d.height,d.rate,'live')
 await writeFile('qa/perf/live-encoded.json',JSON.stringify(result,null,2)+'\n')
}else{
const ride=await verify('ride',361,await read('qa/shots/final-poses.json'),1080,1080,24,'final')
if(process.argv[2]!=='ride'){
 const data=await read('qa/perf/course.json')
 const course=await verify('course',data.frames,data.stills,1920,1080,60,'course')
 const results=[ride,course]
 await writeFile('qa/perf/encoded.json',JSON.stringify(results,null,2))
 await writeFile('qa/perf/media.txt',results.map(r=>[r.name,'n_samples: '+r.nSamples,'mean_volume: '+r.mean+' dB','max_volume: '+r.peak+' dB'].join('\n')).join('\n')+'\n')
}
}
