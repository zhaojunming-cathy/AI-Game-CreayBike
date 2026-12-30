// Compare fixed-clock, equally encoded WebGL stills from two renderer builds.
// Run after capture-run for the square view, route-audit for the full course.
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import sharp from 'sharp'
const [a,b,name='integrity',mode='wide',heightFraction='1']=process.argv.slice(2)
const portion=Number(heightFraction)
assert.ok(portion>0&&portion<=1)
const get=async path=>JSON.parse(await readFile(path))
const wide=mode==='wide',key=wide?'next':'n'
const path=prefix=>'qa/shots/'+prefix+'-'+(wide?'run':'poses')+'.json'
const load=async prefix=>{
 if(wide&&prefix==='course'){
   const shots=(await get('qa/perf/course.json')).stills
   return shots.map(item=>({...item,next:item.mark}))
 }
 return get(path(prefix))
}
const [from,to]=await Promise.all([load(a),load(b)])
const summary={from:a,to:b,mode,heightFraction:portion,items:[]}
assert.deepEqual(from.map(f=>f[key]),to.map(f=>f[key]))
let sum=0,count=0,diffPixels=0,byteEqual=0
const pixels=(jpg,width,height)=>sharp(jpg).extract({left:0,top:0,width,height}).removeAlpha().raw().toBuffer({resolveWithObject:true})
for(let i=0;i<from.length;i++){
 const left=from[i],right=to[i],id=left[key]
 assert.ok(Math.abs(left.s-right.s)<1e-6)
 assert.ok(Math.abs(left.elapsed-right.elapsed)<1e-6)
 assert.deepEqual(left.size,right.size)
 const [src,dst]=await Promise.all([a,b].map(tag=>readFile('qa/shots/'+tag+'-'+id+'.jpg')))
 const equal=src.equals(dst)
 let max=0,error=0,changed=0
 const h=Math.floor(left.size[1]*portion),n=left.size[0]*h
 if(!equal){
   const [f,g]=await Promise.all([src,dst].map(jpg=>pixels(jpg,left.size[0],h)))
   assert.equal(f.info.channels,3);assert.deepEqual(f.info,g.info)
   for(let j=0;j<f.data.length;j+=3){
      const r=Math.abs(f.data[j]-g.data[j]),s=Math.abs(f.data[j+1]-g.data[j+1]),t=Math.abs(f.data[j+2]-g.data[j+2])
      const delta=Math.max(r,s,t)
      if(delta>8)changed++
      max=Math.max(max,delta);error+=r+s+t
   }
 }else byteEqual++
 count+=n;sum+=error;diffPixels+=changed
 const metrics={id,elapsed:left.elapsed,s:left.s,before:left.triangles,after:right.triangles,equal,max,mae:error/(n*3),over8:changed/n}
 summary.items.push(metrics)
}
const average=field=>Math.round(summary.items.reduce((v,r)=>v+r[field],0)/summary.items.length)
const stats={samples:from.length,byteEqual,mae:sum/(count*3),over8:diffPixels/count,maxOver8:Math.max(...summary.items.map(i=>i.over8)),before:average('before'),after:average('after')}
summary.stats=stats
console.log(stats)
console.log('largest differences',summary.items.sort((x,y)=>y.over8-x.over8).slice(0,3).map(u=>[u.id,u.over8,u.max]))
summary.items.sort((a,b)=>a.id-b.id)
await mkdir('qa/perf',{recursive:true})
await writeFile('qa/perf/'+name+'.json',JSON.stringify(summary,null,2))
