// Reconcile the three runs with raw requestAnimationFrame timestamps.
// All times are from the browser. The elapsed race clock can diverge on stalls.
import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {metres,LENGTH,SECTIONS} from '../src/world/course.js'

const read=async id=>JSON.parse(await readFile('qa/perf/'+id+'.json','utf8'))
const fixed=(x,n=2)=>Number(x.toFixed(n))

function stats(frames){
 const series=frames.map(row=>row[1]).sort((a,b)=>a-b)
 const n=series.length
 assert.ok(n>0&&series[0]>0)
 const sum=s=>s.reduce((a,b)=>a+b,0)
 const p=f=>series[Math.ceil(f*n)-1]
 const seconds=sum(series)/1000
 const worst=series.slice(-Math.ceil(n/100))
 return {
   frames:n,fps:fixed(n/seconds),median:p(.5),p95:p(.95),p99:p(.99),max:series.at(-1),
   over25:series.filter(t=>t>25).length,over50:series.filter(t=>t>50).length,
   onePercentLow:fixed(1000*worst.length/sum(worst))
 }
}
// Retain the original physical distances on the old ridge. The old and new
// runs have the same longitudinal parameter and different arc lengths.
export async function distances(id) {
 if(!/^v(?:58|60|61)-/.test(id))return {at:metres,length:LENGTH}
 const table=await read('v61-distances')
 assert.ok(table.length===1601&&table[0]===0&&table.every((m,i)=>i===0||m>table[i-1]))
 const at=s=>{
   const t=Math.max(0,Math.min(table.length-1,s)),k=Math.floor(t)
   return table[k]+(t-k)*(table[Math.ceil(t)]-table[k])
 }
 return {at,length:table.at(-1)}
}
async function load(id){
 const route=await distances(id)
 const results=await read(id)
 for(const run of results){
   assert.ok(!run.glError&&!run.unhandled.length&&!run.errors.length)
   const rows=await read(id+'-'+run.name+'-frames')
   for(const [i,rec] of rows.entries()){
     assert.ok(rec.length===6&&rec.every(Number.isFinite))
     assert.ok(Math.abs(rec[0]-(rows[i-1]?.[0]||0)-rec[1])<.025)
   }
   for(const [key,frames] of [['all',rows],['stats',rows.filter(row=>row[0]>2000)]]){
     const res=stats(frames)
     for(const field in res)assert.equal(res[field],run[key][field],id+' '+run.name+' '+key+' '+field)
   }
   if(run.name!=='race')continue
   assert.equal(results.length,1)
   assert.ok(run.final.mode==='finish'&&run.final.cleared===10&&!run.final.penalty)
   assert.ok(run.q==='high'&&run.quality==='high'&&run.changes.length===1&&run.changes[0][1]==='1920x1080')
   const peak=rows.reduce((a,b)=>b[1]>a[1]?b:a)
   run.peak={t:peak[0]*.001,m:Math.round(route.at(peak[2]))}
   run.watch=stats(rows.filter(row=>row[0]>=26000&&row[0]<28000))
   run.id=id
   // Buckets share physical positions even if keypress timing differs.
   const length=25
   const segments=Array.from({length:Math.ceil(route.length/length)},()=>[])
   for(const row of rows)segments[Math.floor(route.at(row[2])/length)].push(row)
   run.zones=segments.map((seg,i)=>{
     const start=i*length,stop=Math.min(start+length,route.length)
     const name=SECTIONS.findLast(([s])=>route.at(s)<=(start+stop)/2)[1]
     const {frames,max,over25,p95,fps}=stats(seg)
     return {start,stop:Math.round(stop),name,frames,max,over25,p95,fps}
   })
   assert.equal(run.zones.reduce((n,z)=>n+z.frames,0),run.all.frames)
   assert.equal(Math.max(...run.zones.map(z=>z.max)),run.all.max)
 }
 return results
}

export async function variation(prefix=''){
 const sample=id=>load(prefix+id)
 const labels=['gold','cross','endurance']
 const races=(await Promise.all(labels.map(sample))).flat()
 const short=await sample('publish'),again=await sample('second')
 const first=await read(prefix+'cost'),last=await read(prefix+'expense')
 const pair=(a,b,keys)=>assert.deepEqual(a.map(v=>keys.map(k=>v[k])),b.map(v=>keys.map(k=>v[k])))
 pair(short,again,['name','width','height','deviceScaleFactor','q','quality','seconds'])
 pair(first,last,['name','viewport'])
 assert.equal(races.length,3)
 assert.equal(short.length,6)
 assert.equal(last.length,5)
 assert.ok([...races,...short,...again,...first,...last].every(v=>v.renderer===races[0].renderer))
 for(const sample of [...first,...last]){
   assert.ok(!sample.error&&!sample.errors.length&&!sample.invalid&&!sample.pending)
   assert.ok(sample.cpu.n===320&&sample.batches.length===8&&sample.samples.length===320)
   if(sample.timer)assert.equal(sample.gpu.n,320)
 }
 const list=(key,field)=>races.map(r=>r[key][field])
 const range=(values,precision=2)=>{
   const min=Math.min(...values).toFixed(precision),max=Math.max(...values).toFixed(precision)
   return min===max?min:min+'–'+max
 }
 const fps=range(list('all','fps')),p95=range(list('all','p95'),1)
 const time=range(list('final','elapsed'),3)
 const slowest=Math.max(...list('all','max'))
 return {races,short,again,first,last,fps,p95,slowest,time}
}
