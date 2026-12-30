// Allowlist the runtime, tools, reports and non-media evidence. No original clip,
// frame captures from the reference, credentials, local caches or build output
// belong in the source distribution.
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {createReadStream,existsSync} from 'node:fs'
import {mkdir,mkdtemp,readdir,readFile,rename,rm,stat,writeFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'

const output=resolve('deliverables')
await mkdir(output,{recursive:true})
const temp=await mkdtemp(resolve(output,'.pack-'))
async function contents(dir){
  const files=await readdir(dir,{recursive:true,withFileTypes:true})
  return files.filter(d=>d.isFile()&&!d.name.startsWith('.')).map(d=>
    resolve(d.parentPath,d.name).slice(resolve(dir).length+1).replaceAll('\\','/')).sort()
}
const runs=/^(?:release(?:-[a-z-]+)?|repeat(?:-long-frames)?|race(?:-race-frames)?|shipping(?:-[a-z-]+)?|gpu|inputs|layouts|visibility|context|course|play|portable(?:-webkit|-firefox)?|entries|platforms|review(?:-motion|-road|-webkit|-firefox|-seek)?|trace(?:25|35|41|43|45|47)?|first-jump|touch-lap|mouse-lap|fallback|fallback-before|integrity|hud29|hud30|integrity-square|upper|encoded|distance|sparse|rebuild|canvas-aa|mobile(?:-buffer|-ios(?:-pedal)?|-profile-(?:base|repeat|interrupted)|-android(?:-view|-initial|-angle|-probe|-gles|-soft)?)?|presentation-(?:desktop|angle|gles|soft)|(?:cross|endurance)(?:-race-frames)?|second(?:-[a-z-]+)?|expense|phone|restarts|image-motion|cadence(?:-144|-90|-59\.94|-119\.88)?|smooth-(?:wide|square)|v60-(?:publish(?:-[a-z-]+)?|second(?:-[a-z-]+)?|(?:gold|cross|endurance)(?:-race-frames)?|coast(?:-long-frames)?|cost|expense)|posture(?:58|60|62)|trim5[67](?:-race-frames)?|(?:v58-)?(?:publish(?:-[a-z-]+)?|gold(?:-race-frames)?|coast(?:-long-frames)?|cost))\.json$/
const evidence=/^(?:terrain|tiles-(?:square|wide)|(?:v63-)?pace-[123]|v63-(?:terrain|cold|activation|(?:gold|cross|endurance)(?:-race-frames)?)|refresh|battery(?:-race-frames|-refresh|-short(?:-desktop-frames)?)?|activation|cold|opening-trace|response|audio-prep|v62-(?:ac-activation|ac-cold|activation|cold|audio-start|(?:gold|cross|endurance)(?:-race-frames)?)|framing|launches(?:-cold)?|live(?:-encoded)?|simulate|course-coverage|course-continuity|chosen-square|(?:saddle|lens|scope|grade|spine|bank|spur|comb|gale|cirrus|reach)-(?:trace|motion)|v60-mobile(?:-ios(?:-pedal)?|-android)?|v61-(?:distances|trace|image-motion|publish(?:-[a-z-]+)?|second(?:-[a-z-]+)?|(?:gold|cross|endurance)(?:-race-frames)?|coast(?:-long-frames)?|cost|expense|cadence|smooth-(?:wide|square)|course|first-jump|restarts|posture60|visibility))\.json$/
const reports=/^(?:test|clearance|simulate|offline|(?:course|ride|live)-probe|live-rejected|mobile-restart|media)\.txt$/
const entries=['README.md','THIRD_PARTY_LICENSES.txt','.gitignore','index.html','game.js','style.css','package.json','package-lock.json','vite.config.js','qa/terrain.html','qa/terrain.js','qa/shots/.gitkeep']
for(const dir of ['src','public','docs','scripts','tests','qa/art','qa/perf','qa/history','qa/shots']){
  for(const file of await contents(dir)){
    // Keep unrelated workspace notes and other project documents out of the source archive.
    if(dir==='docs'&&!/^(?:(?:ARCHITECTURE|CREDITS|MOBILE|REFERENCE|REPRODUCE|RIDING|STREAMING|VALIDATION|canopy|ocean-credits|sky-credits)\.md|windward\.svg)$/.test(file))continue
    if(dir==='qa/perf'&&!runs.test(file)&&!reports.test(file)&&!evidence.test(file))continue
    if(dir==='qa/art'&&!/^[^/]+\.(?:html|js|mjs|txt|json|md)$/.test(file))continue
    if(dir==='qa/shots'&&file!=='final-poses.json')continue
    if(dir==='qa/history'&&!/^(?:[1-6]-(?:before|after)|coverage-(?:weakRed|edge|brightness|change|stillest)|portable-(?:webkit|firefox)|android-(?:buffer|firsttip|initial|calibration|loss|resume|green))\.jpg$/.test(file))continue
    if(dir==='scripts'&&!/\.(?:md|html|css|js|mjs|py|cpp|sh)$/.test(file))continue
    entries.push(dir+'/'+file)
  }
}

async function zip(cwd,name,files){
  const dest=resolve(temp,name)
  assert.ok(files.length>0)
  for(const file of files){
    assert.ok(!file.startsWith('/')&&!file.includes('..')&&!/[\r\n]/.test(file),'Invalid file '+file)
    assert.ok((await stat(resolve(cwd,file))).isFile())
    if(/\.(?:js|mjs|md|css|cpp|html|txt|json|sh|py)$/.test(file)){
      const data=await readFile(resolve(cwd,file),'utf8')
      assert.ok(!/\/(?:Users|home)\/[^/\s]+\/|\/private\/var\/folders\//.test(data),'Machine-local path in '+file)
    }
  }
  execFileSync('zip',['-X','-q','-6',dest,'-@'],{cwd,input:files.join('\n')+'\n'})
  execFileSync('unzip',['-tq',dest])
  const listing=execFileSync('unzip',['-Z1',dest],{encoding:'utf8'}).trim().split('\n')
  assert.deepEqual(listing.sort(),[...files].sort())
  console.log(name,files.length,'entries,',(await stat(dest)).size,'bytes')
  await rename(dest,resolve(output,name))
}
const archives=['Cloudbreak-source.zip','Cloudbreak-web.zip']
try{
  await zip('.',archives[0],entries.sort())
  const web=await contents('dist')
  assert.ok(web.includes('index.html')&&web.includes('THIRD_PARTY_LICENSES.txt'))
  await zip('dist',archives[1],web)
  const pictures='deliverables/screenshots'
  if(existsSync(pictures)){
    const shots=(await contents(pictures)).filter(f=>/^\d\d-[a-z]+\.jpg$/.test(f))
    if(shots.length){archives.push('Cloudbreak-screenshots.zip');await zip(pictures,archives[2],shots)}
  }
  const lines=[]
  for(const file of ['Cloudbreak.html',...archives,'Review.html','Cloudbreak-ride.mp4','Cloudbreak-course.mp4','Cloudbreak-live.mp4']){
    const path=resolve(output,file)
    if(!existsSync(path))continue
    const hash=createHash('sha256')
    for await(const chunk of createReadStream(path))hash.update(chunk)
    lines.push(hash.digest('hex')+'  '+file)
  }
  await writeFile(resolve(temp,'SHA256SUMS.txt'),lines.join('\n')+'\n')
  await rename(resolve(temp,'SHA256SUMS.txt'),resolve(output,'SHA256SUMS.txt'))
}finally{await rm(temp,{recursive:true,force:true})}
