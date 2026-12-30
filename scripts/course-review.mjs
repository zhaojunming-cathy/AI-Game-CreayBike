// Extract thumbnails directly from the encoded course video. Frame numbers
// are zero-based and ordered by the diagnostic, not by presentation time.
import {mkdir,readFile,rm,mkdtemp} from 'node:fs/promises'
import {execFile} from 'node:child_process'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {promisify} from 'node:util'
import assert from 'node:assert/strict'
import sharp from 'sharp'

const run=promisify(execFile)
const film=JSON.parse(await readFile('qa/perf/course-continuity.json','utf8'))
const groups=Object.entries(film.review)
const ids=Array.from(new Set(groups.flatMap(([,frames])=>frames))).sort((a,b)=>a-b)
const temp=await mkdtemp(join(tmpdir(),'cloudbreak-frames-'))
const w=512,h=288,bar=34
try{
  await mkdir('qa/history',{recursive:true})
  const filter="select='"+ids.map(n=>'eq(n,'+n+')').join('+')+"',scale=512:288:flags=lanczos"
  await run('ffmpeg',['-nostdin','-loglevel','error','-xerror','-i','deliverables/Cloudbreak-course.mp4','-an',
      '-vf',filter,'-fps_mode','passthrough','-pix_fmt','rgb24','-start_number','0',join(temp,'%02d.png')])
  for(const [key,frames] of groups){
    assert.equal(frames.length,6)
    const images=[]
    for(const [i,n] of frames.entries()){
      const top=Math.floor(i/2)*(h+bar),left=i%2*w
      const path=join(temp,String(ids.indexOf(n)).padStart(2,'0')+'.png')
      const text='F '+n+'    /    '+(n/film.hz).toFixed(3)+' s'
      const label='<svg width="'+w+'" height="'+bar+'" xmlns="http://www.w3.org/2000/svg"><text x="14" y="23" font-size="17" font-family="monospace" font-weight="500" fill="#e3f0e5">'+text+'</text></svg>'
      images.push({input:path,left,top},{input:Buffer.from(label),left,top:top+h})
    }
    const dest='qa/history/coverage-'+key+'.jpg'
    await sharp({create:{width:w*2,height:(h+bar)*3,channels:3,background:'#0f1a21'}})
       .composite(images).jpeg({quality:95,chromaSubsampling:'4:4:4'}).toFile(dest)
    console.log(dest,frames.join(' '))
  }
}finally{await rm(temp,{recursive:true,force:true})}
