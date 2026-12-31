// Mark the actual edit points on the MP4 timeline. Make a lighter copy for
// quick review, then decode and check both streams from beginning to end.
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {readFile,writeFile,rename,mkdir} from 'node:fs/promises'
import {join,dirname} from 'node:path'
import assert from 'node:assert/strict'

const run=promisify(execFile)
const dir=process.env.TRACE_DIR||'work/tour/film'
const movie=process.env.CLIP||'deliverables/Tour/Cloudbreak-Tour.mp4'
const preview=join(dirname(movie),'Cloudbreak-Preview.mp4')
const film=JSON.parse(await readFile(join(dir,'film.json'),'utf8'))
assert.ok(film.complete&&!film.errors.length)
const metadata=join(dir,'chapters.txt')
const chaptered=join(dir,'chaptered.mp4')
const sample=join(dir,'review.mp4')
const options=['-hide_banner','-loglevel','error','-y']
const header=[';FFMETADATA1','title=云脊速降 · 四山巡回','comment=游戏内实机画面，按固定帧步长录制与剪辑']
const chapters=film.scenes.flatMap(({first,frames,name})=>[
  '[CHAPTER]','TIMEBASE=1/'+film.rate,'START='+first,'END='+(first+frames),'title='+name
])
await writeFile(metadata,[...header,...chapters].join('\n')+'\n')
const map=['-map','0:v:0','-map','0:a:0','-map_chapters','1','-map_metadata','1','-movflags','+faststart']
await run('ffmpeg',[...options,'-i',movie,'-i',metadata,...map,'-c','copy',chaptered])
await run('ffmpeg',[...options,'-i',movie,'-i',metadata,...map,'-vf','fps=30,scale=1280:720:flags=lanczos',
  '-c:v','libx264','-pix_fmt','yuv420p','-preset','medium','-threads','5','-crf','23',
  '-maxrate','6M','-bufsize','10M','-c:a','copy',sample])

const framesDir=join(dir,'frames')
await mkdir(framesDir,{recursive:true})
async function verify(path,width,rate,review){
  const {stdout}=await run('ffprobe',['-v','error','-of','json','-show_chapters','-show_format','-show_streams',path])
  const {streams,format,chapters}=JSON.parse(stdout)
  const v=streams.find(s=>s.codec_type==='video'),a=streams.find(s=>s.codec_type==='audio')
  assert.equal(v.width,width)
  assert.equal(v.height,width*9/16)
  assert.equal(v.r_frame_rate,rate+'/1')
  assert.equal(v.codec_name,'h264')
  assert.equal(+v.nb_frames,Math.round(film.seconds*rate))
  assert.equal(a.codec_name,'aac')
  assert.equal(a.channels,2)
  assert.equal(+a.sample_rate,48000)
  assert.ok(Math.abs(v.duration-a.duration)<.025)
  assert.ok(Math.abs(v.duration-film.seconds)<.025)
  assert.equal(chapters.length,film.scenes.length)
  for(const [i,chapter] of chapters.entries()){
    const scene=film.scenes[i]
    assert.ok(Math.abs(+chapter.start_time-scene.first/film.rate)<.002)
    assert.equal(chapter.tags.title,scene.name)
  }
  const check=['-xerror','-hide_banner','-nostats','-y','-threads','5','-i',path,
    '-map','0:v:0','-map','0:a:0','-vf','blackdetect=d=0.1:pix_th=.015:pic_th=.995',
    '-af','volumedetect','-f','null','-']
  if(review){
    const mid=film.scenes.map(s=>'eq(n\\,'+Math.round((s.first+s.frames*.54)*rate/film.rate)+')').join('+')
    check.push('-map','0:v:0','-vf','select='+mid+',scale=640:360','-fps_mode','vfr',
      '-q:v','2','-threads','2',join(framesDir,'%02d.jpg'))
  }
  const {stderr}=await run('ffmpeg',check,{maxBuffer:2e6})
  const averageDB=Number(stderr.match(/mean_volume:\s*(-?[\d.]+) dB/)?.[1])
  const peakDB=Number(stderr.match(/max_volume:\s*(-?[\d.]+) dB/)?.[1])
  assert.ok(averageDB> -50&&peakDB<=0&&peakDB> -15)
  const blackSpans=stderr.match(/black_start:/g)?.length||0
  assert.equal(blackSpans,0)
  return {width,height:v.height,rate,frames:Number(v.nb_frames),seconds:Number(v.duration),bytes:Number(format.size),
    chapters:chapters.length,codec:v.codec_name,audio:a.codec_name,sampleRate:+a.sample_rate,
    channels:a.channels,averageDB,peakDB,blackSpans}
}
const primary=await verify(chaptered,film.width,film.rate,false)
const compressed=await verify(sample,1280,30,true)
await rename(chaptered,movie)
await rename(sample,preview)
const media={primary,compressed,shots:film.scenes.map(s=>({name:s.name,first:s.first,frames:s.frames})),stars:film.stars}
await writeFile(join(dir,'media.json'),JSON.stringify(media,null,2)+'\n')
console.log({primary,compressed})
