// Use the decoded frame's mediaTime, not only the requested video.currentTime.
import {launch,prep} from '../browser.mjs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {readFile,writeFile,mkdtemp,copyFile,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import assert from 'node:assert/strict'
import {LENGTH,metres} from '../../src/world/course.js'

const browser=await launch(),result={browser:browser.version(),views:[],missing:null}
const from=resolve('deliverables/Review.html')
const path=JSON.parse(await readFile('qa/perf/course-coverage.json'))
const rate=path.rate,count=Math.ceil(LENGTH/25)
const temp=await mkdtemp(resolve(tmpdir(),'cloudbreak-road-'))
try {
 for(const [id,width,height,touch] of [['desktop',1440,940,false],['portrait',390,844,true],['small',320,568,true],['landscape',844,390,true]]){
  const p=await prep(browser,width,height,{isMobile:touch,hasTouch:touch})
  const fetched=[]
  p.on('request',r=>{if(r.url().startsWith('http'))fetched.push(r.url())})
  p.setDefaultTimeout(9000)
  await p.context().setOffline(true)
  await p.goto(pathToFileURL(from).href)
  const click=selector=>touch?p.tap(selector):p.click(selector)
  const idle=await p.locator('#courseFilm').evaluate((el,rate)=>{
    window.shown=-1
    function report(t,meta){
      window.shown=Math.round(meta.mediaTime*rate)
      el.requestVideoFrameCallback(report)
    }
    el.requestVideoFrameCallback(report)
    return [el.readyState,el.src]
  },rate)
  assert.deepEqual(idle,[0,''])
  const summary={id,width,height,samples:[],fetched}
  const check=async i=>{
    const target=12.5+25*i
    const lo=i*25,hi=Math.min(LENGTH,lo+25)
    await p.waitForFunction(rate=>{
       const v=document.getElementById('courseFilm')
       return v.readyState>=2&&v.paused&&!v.seeking&&window.shown===Math.floor(v.currentTime*rate+.0001)
    },rate)
    const state=await p.evaluate(()=>{
      const d=document.getElementById('road'),m=document.getElementById('courseFilm')
      return {zone:document.getElementById('roadTitle').textContent,n:window.shown,time:m.currentTime,
        open:d.open,spill:d.scrollWidth-d.clientWidth,muted:m.muted,
        prev:document.getElementById('roadBefore').disabled,next:document.getElementById('roadAfter').disabled}
    })
    const m=metres(path.rows[state.n][0])
    assert.ok(state.open&&state.muted&&state.spill<=1)
    assert.ok(state.zone.includes(lo+'–'+Math.round(hi)+' m'))
    assert.ok(m>=lo&&m<=hi&&Math.abs(m-(lo+Math.round(hi))/2)<.29,'Distance '+m+' should be near '+target)
    assert.equal(state.prev,i===0);assert.equal(state.next,i===count-1)
    summary.samples.push({index:i,n:state.n,m:+m.toFixed(3),spill:state.spill})
  }
  const move=async index=>{
    await p.locator('#location').evaluate((el,n)=>{el.value=String(n);el.dispatchEvent(new Event('input'))},index)
    await click('#viewRoad')
    await check(index)
  }
  await move(0)
  await click('#roadAfter')
  await check(1)
  await click('#roadBefore')
  await check(0)
  await click('#closeRoad')
  await move(25)
  await p.screenshot({path:'qa/shots/review-'+id+'-road.jpg',quality:95})
  const layout=await p.evaluate(()=>{
    const dialog=document.getElementById('road')
    const boxes=['courseFilm','roadTransport','roadNow'].map(id=>document.getElementById(id).getBoundingClientRect())
    return {scroll:dialog.scrollHeight-dialog.clientHeight,inside:boxes.every(b=>b.top>=0&&b.bottom<=innerHeight),overlay:boxes[1].top<boxes[0].bottom||document.getElementById('courseFilm').controls}
  })
  assert.ok(layout.inside&&!layout.overlay,JSON.stringify(layout));summary.layout=layout
  const slider=p.locator('#roadProgress'),target=summary.samples.at(-1).n
  assert.equal(await slider.inputValue(),String(target))
  await slider.focus()
  await p.keyboard.press('ArrowRight')
  await p.waitForFunction(n=>window.shown===n&&document.getElementById('courseFilm').paused,target+1)
  summary.stepped=target+1
  await click('#roadAudio')
  assert.equal(await p.locator('#courseFilm').evaluate(m=>m.muted),false)
  await click('#roadAudio')
  await click('#roadPlay')
  await p.waitForFunction(n=>window.shown>n+7,target)
  await click('#roadPlay')
  await p.waitForFunction(()=>document.getElementById('courseFilm').paused&&document.getElementById('roadPlay').textContent==='播放')
  await slider.focus()
  await p.keyboard.press('Home')
  await p.waitForFunction(()=>window.shown===0&&document.getElementById('roadTitle').textContent.includes('0–25 m'))
  await p.keyboard.press('End')
  await p.waitForFunction(n=>window.shown===n&&document.getElementById('roadAfter').disabled,path.frames-1)
  summary.endFrame=path.frames-1
  await click('#roadPlay')
  await p.waitForFunction(n=>window.shown<n&&window.shown>1,120)
  if(id==='desktop')await p.keyboard.press('Escape')
  else await click('#closeRoad')
  await p.waitForFunction(()=>!document.getElementById('road').open&&document.getElementById('courseFilm').paused)
  await move(count-1)
  await click('#closeRoad')
  assert.deepEqual(p.errors,[])
  assert.deepEqual(fetched,[])
  result.views.push(summary);console.log(id,JSON.stringify(summary.samples))
  await p.close()
 }
 const lonely=resolve(temp,'Review.html')
 await copyFile(from,lonely)
 const p=await prep(browser,390,844,{hasTouch:true,isMobile:true})
 await p.context().setOffline(true);await p.goto(pathToFileURL(lonely).href)
 await p.tap('#viewRoad');await p.waitForSelector('#roadError')
 await p.tap('#closeRoad');await p.tap('#slowest')
 assert.ok(await p.isVisible('#zone'))
 result.missing='graph'
}finally{
 await browser.close()
 await rm(temp,{force:true,recursive:true})
 await writeFile('qa/perf/review-road.json',JSON.stringify(result,null,2)+'\n')
}
