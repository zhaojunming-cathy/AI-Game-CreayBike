// Assemble only the reproducible QA summaries. Never include browser
// profiles, example saves, full HTML traces or local reference material.
import {readFile,writeFile,mkdir,readdir,stat} from 'node:fs/promises'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import {routes,worlds} from '../src/world/routes.js'
import {makeTrail} from '../src/world/trail-model.js'
import {career,challenges,styleEvents} from '../src/game/events.js'

const base=process.env.TRACE_BASE||'work/tour'
const destination=process.env.EVIDENCE_OUT||'qa/tour'
const release=process.env.OUTPUT||'deliverables/Tour'
const evidence={}
async function read(path){
  const data=JSON.parse(await readFile(join(base,path+'.json'),'utf8'))
  if(data.errors)assert.deepEqual(data.errors,[],path)
  return data
}
async function certified(file,run=file){
  const data=await read('final-'+run+'/'+file)
  evidence[file]=data
  return data
}
function total(rows,k){
  return rows.reduce((sum,row)=>sum+(row[k]||0),0)
}
function equal(a,b){assert.deepEqual(a,b)}
const journey=await certified('journey')
const controls=await certified('controls')
const seeds=await certified('seeds')
const handling=await certified('handling')
const clearance=await certified('clearance','clear')
const screens=await certified('screens')
const keyboard=await certified('keyboard')
assert.ok(keyboard.passed&&keyboard.rides.length===4&&!keyboard.requests.length)
const guide=await certified('guide')
const album=await read('final-album/stills')
const media=await certified('media','film')
const cadence=await certified('cadence')
const inputs=evidence.inputs=await read('qa/perf/inputs')
const context=evidence.context=await read('qa/perf/tour-final')
delete context.site
const engines=evidence.engines=await Promise.all(['chrome','firefox','webkit'].map(name=>read('final-engines/'+name+'-offline')))
const html=await readFile(join(release,'Cloudbreak.html'))
equal(html,await readFile('deliverables/Cloudbreak.html'))
const hash=bytes=>createHash('sha256').update(bytes).digest('hex')
const {version}=JSON.parse(await readFile('package.json','utf8'))
const trails=routes.map(route=>{
  const c=makeTrail(route)
  return {id:route.id,title:route.name,region:worlds[route.world].name,metres:c.LENGTH,
    drop:c.baseY(0)-c.baseY(c.FINISH),gates:c.GATES.length,jumps:c.JUMPS.length,
    forks:c.forks.length,bridges:c.bridges.length,rocks:c.rockData.length}
})
const content={trails:trails.length}
for(const field of ['metres','drop','gates','jumps','forks','bridges','rocks'])
  content[field]=+total(trails,field).toFixed(3)
Object.assign(content,{career:career.length,challenge:challenges.length,style:styleEvents.length,
  pursuit:[...career,...challenges].filter(e=>e.rule==='chase').length})

const stars=[...career,...challenges,...styleEvents]
for(const e of stars)assert.ok(journey.rides.some(row=>row.key===e.key&&row.finished&&row.grade===3),e.key)
equal(new Set(journey.rides.filter(r=>r.mode==='trial'&&r.finished).map(r=>r.key)).size,routes.length)
assert.ok(journey.rides.length>=130&&journey.checks.length>=29)
assert.ok(controls.checks.length>=33)
assert.ok(Object.values(inputs.checks).every(v=>v==='ok'||v===0))
equal(context.error,0)
for(const k of ['s','u','elapsed','speed'])equal(context.before[k],context.restored[k])
assert.ok(context.meanAbsChange<1)
equal(seeds.failures,[])
assert.ok(seeds.size>=4096)
equal(handling.invalid,[])
equal(handling.sets,540)
equal(handling.runs,2160)
equal(total(handling.rows,'passes'),handling.runs)
for(const e of ['career','challenge','style']){
  equal(handling.controls['analog-30Hz'][e][3],content[e])
  equal(handling.controls['keys-10Hz'][e][0],0)
}
equal(clearance.runs.length,84)
for(const r of clearance.runs){
  assert.ok(r.triangles>0)
  equal(r.hits,{})
}
assert.ok(screens.passed&&screens.screens>=221)
equal(screens.failures,[])
assert.ok(guide.passed&&guide.courses===16&&guide.links.length===3&&!guide.requests.length)
for(const row of engines)assert.ok(row.offline&&row.passed&&row.checks.length>=18&&!row.requests.length,row.name)
equal(cadence.runs.map(r=>r.route),routes.map(r=>r.id))
equal(cadence.quality,'high')
equal(cadence.device.size,[1920,1080])
for(const [i,r] of cadence.runs.entries()){
  equal(r.error,0)
  equal(r.misses+r.hits+r.falls,0)
  equal(r.gates,trails[i].gates)
  equal(r.minScale,1)
  assert.ok(r.frames>600&&r.changes>r.frames*.9&&Math.abs(r.runtime-r.clock)<1.5)
}
equal(media.stars,144)
equal(media.primary.chapters,media.shots.length)
equal(media.compressed.seconds,media.primary.seconds)
equal(album.ledger.length,35)
for(const image of album.ledger){
  assert.match(image.id,/^[a-z0-9-]+$/)
  const metadata=await sharp(join(release,'screenshots',image.id+'.jpg')).metadata()
  equal([metadata.width,metadata.height],[1920,1080])
}
for(const [type,file] of [['primary','Cloudbreak-Tour.mp4'],['compressed','Cloudbreak-Preview.mp4']]){
  const {size}=await stat(join(release,file))
  equal(size,media[type].bytes)
}
const tests=(await readdir('tests')).filter(s=>s.endsWith('.test.mjs')).sort()
const tap=execFileSync(process.execPath,['--test','--test-reporter=tap',...tests.map(s=>join('tests',s))],{encoding:'utf8'})
const testCounts=Object.fromEntries(['tests','pass','fail','skipped'].map(k=>[k,Number(tap.match(new RegExp('^# '+k+' (\\d+)','m'))?.[1])]))
assert.ok(testCounts.tests>0&&testCounts.pass===testCounts.tests)
const sumRuntime=total(cadence.runs,'runtime')
const report=evidence.report={
  version,generated:new Date().toISOString(),node:process.version,
  html:{bytes:html.byteLength,sha256:hash(html)},content,
  tests:testCounts,
  journey:{runs:journey.rides.length,checks:journey.checks.length,uniqueThreeStarEvents:stars.length,...journey.maxima},
  controls:{modern:controls.checks.length,classic:Object.keys(inputs.checks).length,meanAbsChange:context.meanAbsChange},
  screens:{views:screens.sizes.length,checks:screens.screens,guideWidths:guide.widths.length},
  integration:{engines:engines.map(row=>row.name),offlineChecks:total(engines.map(r=>({n:r.checks.length})),'n')},
  handling:{setups:handling.sets,runs:handling.runs,passes:total(handling.rows,'passes'),crashes:total(handling.rows,'falls')},
  seeds:{size:seeds.size,layouts:seeds.layouts,misses:total(seeds.worlds,'misses'),
    crashes:total(seeds.worlds,'crashes'),hits:total(seeds.worlds,'hits'),minMargin:Math.min(...seeds.worlds.map(w=>w.minimumMargin))},
  clearance:{runs:clearance.runs.length,rows:total(clearance.runs,'rows'),triangles:total(clearance.runs,'triangles')},
  cadence:{routes:cadence.runs.length,runtime:+sumRuntime.toFixed(3),samples:total(cadence.runs,'frames'),
    maxP99:Math.max(...cadence.runs.map(r=>r.p99)),worst:Math.max(...cadence.runs.map(r=>r.max)),
    over40:total(cadence.runs,'over40'),minFps:Math.min(...cadence.runs.map(r=>r.fps))},
  album:{width:album.width,height:album.height,stills:album.ledger.length},
  routes:trails.map(r=>({...r,metres:+r.metres.toFixed(3),drop:+r.drop.toFixed(3)}))
}
await mkdir(destination,{recursive:true})
for(const [id,o] of Object.entries(evidence)){
  const json=JSON.stringify(o,null,2)+'\n'
  assert.doesNotMatch(json,/file:\/\/|\/(?:Users|home|private)\/|data:(?:image|video|audio)|cloudbreak\.tour\.v1/)
  await writeFile(join(destination,id+'.json'),json)
}
console.log('Validated',Object.keys(evidence).length,'reports.',{...report,routes:trails.length})
