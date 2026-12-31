// Intersect the actual world meshes with road cross sections sampled
// every metre. Exclude intentional rocks, loose plants and hinge flags.
// Checks the central riding corridor, not all possible airborne camera poses.
import {launch,prep} from './browser.mjs'
import {singleEvent,expeditionEvent} from '../src/game/events.js'
import {routes} from '../src/world/routes.js'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'

const dir=process.env.TRACE_DIR||'work/tour/clearance'
await mkdir(dir,{recursive:true})
const site=new URL(process.env.SITE||'http://127.0.0.1:4174/')
site.search='?qa&tour&manual&q=high'
const report={runs:[]}
const events=routes.map((_,i)=>singleEvent(i))
for(let i=0;i<(Number(process.argv[2])||0);i++){
  const seed=(Math.imul(i,2654435761)+145612433)>>>0
  events.push(expeditionEvent({leg:0,seed,lives:3,boon:''},(i>>2)%2))
}
const b=await launch()
try{
  const p=await prep(b,960,576)
  await p.goto(site.href)
  await p.waitForFunction(()=>window.ridge)
  for(const event of events){
    const result=await p.evaluate(async event=>{
      await ridge.actions.launch(event)
      const c=ridge.race.course
      const scene=ridge.stage.scene
      const start=performance.now()
      scene.updateMatrixWorld(true)
      const rows=Array.from({length:c.FINISH+1},(_,s)=>{
        const x=c.trackX(s),w=c.widthAt(s)*.81
        return {s,x,w,y:c.ground(s)}
      })
      let triangles=0,sections=0
      const hits={}
      // A triangle intersects a transverse plane in a single line.
      // Check both ends, the middle, and the projection of the centre.
      function test(name,a,b,d){
        const lo=Math.max(0,Math.ceil(Math.min(a.s,b.s,d.s))),hi=Math.min(c.FINISH,Math.floor(Math.max(a.s,b.s,d.s)))
        if(hi<lo)return
        const left=Math.min(a.x,b.x,d.x),right=Math.max(a.x,b.x,d.x)
        const bottom=Math.min(a.y,b.y,d.y),top=Math.max(a.y,b.y,d.y)
        for(let s=lo;s<=hi;s++){
          const {x,w,y}=rows[s]
          if(left>x+w||right<x-w||bottom>y+5||top<y-3)continue
          const pts=[]
          function intersect(a,b){
            if(a.s===s)pts.push(a)
            if((a.s<s&&b.s>s)||(a.s>s&&b.s<s)){
              const t=(s-a.s)/(b.s-a.s)
              pts.push({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t})
            }
          }
          intersect(a,b);intersect(b,d);intersect(d,a)
          sections++
          if(!pts.length)continue
          for(let i=0;i<pts.length;i++){
            const m=pts[i],n=pts[(i+1)%pts.length]
            const du=n.x-m.x,dy=n.y-m.y
            const qs=[0,.5,1]
            if(du)qs.push((x-m.x)/du,(x+w-m.x)/du,(x-w-m.x)/du)
            if(dy)qs.push((y+1-m.y)/dy,(y+2.2-m.y)/dy)
            for(const t of qs) {
              if(t<0||t>1)continue
              const u=m.x+du*t-x
              if(Math.abs(u)>w)continue
              const rise=m.y+t*dy-c.ground(s,u)
              if(rise<.17||rise>2.52)continue
              const key=name.replace(/ \d+$/,'')
              const h=hits[key]??={count:0,at:s,u,rise}
              h.count++
              if(Math.abs(u)<Math.abs(h.u))Object.assign(h,{at:s,u,rise})
              return
            }
          }
        }
      }
      const assets=new Set()
      const selected=/^(Escarpment|Wind-carved arch|Coastal cataracts|Tidal karst|Crest tramway|Gondola |Finish truss|Fir trunks|Fire lookout|Old winding tower|Crest light|Timber boardwalks|Route hardware|Valley shoulder)/
      scene.traverse(obj=>{
        if(!obj.isMesh)return
        const name=obj.name||obj.parent.name
        if(!selected.test(name))return
        let parent=obj.parent
        while(parent){if(!parent.visible)return;parent=parent.parent}
        assets.add(name)
        const {position:attr}=obj.geometry.attributes
        const indexes=obj.geometry.index?.array
        const xyz=Array.from({length:attr.count},()=>({}))
        const model=obj.matrixWorld.clone(),instance=model.clone()
        for(let k=0;k<(obj.isInstancedMesh?obj.count:1);k++){
          if(obj.isInstancedMesh){
            obj.getMatrixAt(k,instance)
            model.multiplyMatrices(obj.matrixWorld,instance)
          }
          const e=model.elements
          for(let i=0;i<attr.count;i++){
            const x=attr.getX(i),y=attr.getY(i),z=attr.getZ(i),pt=xyz[i]
            pt.x=e[0]*x+e[4]*y+e[8]*z+e[12]
            pt.y=e[1]*x+e[5]*y+e[9]*z+e[13]
            pt.s=-(e[2]*x+e[6]*y+e[10]*z+e[14])
          }
          const n=indexes?.length||attr.count
          triangles+=n/3
          for(let i=0;i<n;i+=3){
            if(indexes)test(name,xyz[indexes[i]],xyz[indexes[i+1]],xyz[indexes[i+2]])
            else test(name,xyz[i],xyz[i+1],xyz[i+2])
          }
        }
      })
      return {id:c.route.id,rows:rows.length,assets:assets.size,triangles,sections,hits,ms:Math.round(performance.now()-start)}
    },event)
    console.log(result.id,result.triangles,result.ms,'ms',JSON.stringify(result.hits))
    report.runs.push(result)
    await writeFile(dir+'/clearance.json',JSON.stringify(report,null,2)+'\n')
  }
  assert.deepEqual(p.errors,[])
  assert.ok(report.runs.every(r=>r.triangles>0&&!Object.keys(r.hits).length))
}finally{await b.close()}
