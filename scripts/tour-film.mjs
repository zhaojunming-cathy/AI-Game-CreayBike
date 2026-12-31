// Shot list for an in-engine tour. Route cuts trim uneventful riding.
// Races, progression, equipment and sounds come from the game. The visual
// export uses deterministic ticks, independent of GPU or encoder speed.
import {mkdir,writeFile} from 'node:fs/promises'
import {join,dirname} from 'node:path'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import assert from 'node:assert/strict'
import {captureRig} from './tour-capture.mjs'
import {mux} from './capture-audio.mjs'

const pilot=process.argv.includes('--pilot')
const width=pilot?960:1920,height=width*9/16,rate=pilot?30:60
const dir=process.env.TRACE_DIR||'work/tour/'+(pilot?'pilot':'film')
const out=process.env.CLIP||(pilot?join(dir,'preview.mp4'):'deliverables/Tour/Cloudbreak-Tour.mp4')
await mkdir(dir,{recursive:true})
await mkdir(dirname(out),{recursive:true})
const temp=join(dir,'ride-picture.mp4')
const scenes=[]
const cut=(name,len,action)=>scenes.push({name,frames:Math.round(len*rate),action})
cut('营地',1.8,async n=>hold(n))
cut('初见云海',4.4,async n=>{
  await click('#go')
  await wait('ride')
  await ride(n)
})
cut('风岬线 · 第一跳',6.6,async n=>{
  await camera(false,true)
  await ride(n)
})
cut('过门',3.6,async n=>{
  await camera(false,false)
  await rideTo(268)
  await ride(n)
})
cut('冲线',4.2,async n=>{
  await rideTo(415)
  await ride(n)
  await wait('finish')
})
cut('初次三星',1.8,async n=>{
  assert.equal(await page.locator('#medal .lit').count(),3)
  await hold(n,260)
})
cut('回放 · 腾空',3.8,async n=>{
  await click('#watch')
  await wait('replay')
  await click('#highlight')
  await page.evaluate(()=>ridge.replay.draw(3.15))
  await series(n,async()=>page.evaluate(dt=>ridge.replay.draw(dt),1/rate))
  await home()
})
cut('生涯地图',2.5,async n=>{
  await button('career')
  await button('slot-2')
  await rotate(n,-80,16)
})
cut('车库 · 林道',1.1,async n=>{
  await click('#hubNav [data-do=garage]')
  await hold(n,160)
})
cut('车库 · 速降',2.5,async n=>{
  await button('frame-dh')
  await click('button[data-part=brakes][data-index="1"]')
  await click('button[data-part=tires][data-index="3"]')
  await rotate(n,97,14)
  await button('frame-trail')
  await button('fitted')
  await home()
})
function onTrail(label,index,at,seconds,chase=false,clean=true,policy='finish'){
  cut(label,seconds,async n=>{
    await launchRide(index,policy==='mix'?'style':'time')
    await camera(chase,clean)
    await rideTo(at,policy)
    await ride(n,policy)
    if(policy==='mix')assert.ok(await page.evaluate(()=>ridge.race.tricks>=2))
    const end=await state()
    await home()
    return end
  })
}
onTrail('飞瀑线 · 石拱',2,492,5.8)
onTrail('潮汐长脊 · 快线',3,832,5.5,true,false)
onTrail('冷杉坡 · 巡林塔',4,28,3.8)
onTrail('溪谷木道 · 雨桥',5,559,6)
cut('精准过门',4.6,async n=>{
  await completeUpTo(21)
  await camera(false,false)
  await rideTo(134)
  await ride(n)
  assert.ok(await page.evaluate(()=>ridge.race.precise>0))
  const end=await state()
  await home()
  return end
})
onTrail('夜枭巡林',7,630,4.9)
onTrail('旧矿道 · 井架',9,32,4.6)
onTrail('丹霞台地',8,95,4.1,true,true,'jump')
onTrail('蜃楼飞台 · 转体与甩尾',10,48,11.6,true,false,'mix')
onTrail('赤壁天堑',11,608,4.8)
onTrail('霜原 · 缆车',12,107,4.2)
onTrail('极光山口',14,319,6.4,true,true,'jump')
cut('四山决赛',5.9,async n=>{
  await completeUpTo(47,async order=>{if(order%12===11)console.log('Finished career stage',order+1)})
  await camera(true,false)
  const start=await rideTo(1705)
  console.log('Final approach',start)
  await ride(n)
  await wait('finish')
  assert.equal(await page.locator('#medal .lit').count(),3)
})
cut('四山冠军',3.6,async n=>{
  await hold(n,850)
  const stars=await page.evaluate(()=>Object.entries(ridge.profile.data.stars)
    .filter(([id])=>id.startsWith('career-')).reduce((sum,[,n])=>sum+n,0))
  console.log('Career stars',stars)
  assert.equal(stars,144)
  ledger.stars=stars
})
const frames=scenes.reduce((n,s)=>n+s.frames,0)
const ledger={width,height,frames,rate,seconds:frames/rate,scenes:[]}
console.log('Rendering',ledger)
const rig=await captureRig({width,height,rate,frames})
const {b,page,click,button,wait,home,launchRide,camera,rideTo,completeUpTo,jpeg}=rig
const ff=spawn('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','image2pipe','-vcodec','mjpeg',
  '-framerate',String(rate),'-i','-','-an','-vf','scale=in_range=full:out_range=limited:in_color_matrix=bt601:out_color_matrix=bt709',
  '-vcodec','libx264','-preset',pilot?'veryfast':'fast','-crf',pilot?'20':'17','-threads','6',
  '-pix_fmt','yuv420p','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709',temp],
  {stdio:['pipe','inherit','inherit']})
const done=once(ff,'exit')
let frame=0
async function pipe(pic){
  if(!ff.stdin.write(pic))await once(ff.stdin,'drain')
  frame++
}
async function advance(i){
  await page.evaluate(i=>recordedSound.toFrame(i),i)
}
async function hold(n,ms=150){
  await page.waitForTimeout(ms)
  const pic=await jpeg()
  // Advancing only at the last sample keeps static pages at constant rate.
  await advance(frame+n-1)
  for(let i=0;i<n;i++)await pipe(pic)
}
async function series(n,fn){
  for(let i=0;i<n;i++) {
    await advance(frame)
    await fn(i)
    await pipe(await jpeg(pilot?92:96))
  }
}
async function ride(n,policy=''){
  for(let i=0;i<n;i++){
    await page.evaluate(async({frame,policy})=>{
      await recordedSound.toFrame(frame)
      playStep(policy)
    },{frame,policy})
    await pipe(await jpeg(pilot?92:96))
  }
}
async function rotate(n,dx,dy) {
  const zone=await page.locator('.model-zone').boundingBox()
  const x=zone.x+zone.width*.5,y=zone.y+zone.height*.5
  await page.mouse.move(x,y)
  await page.mouse.down()
  await series(n,i=>{
    const t=(1-Math.cos(Math.PI*i/(n-1)))/2
    return page.mouse.move(x+t*dx,y+t*dy)
  })
  await page.mouse.up()
}
function state(){
  return page.evaluate(()=>({key:ridge.event.key,screen:ridge.actions.screen(),s:+ridge.race.s.toFixed(3),
    time:+ridge.race.elapsed.toFixed(3),score:ridge.race.points,hits:ridge.race.hits,falls:ridge.race.crashes}))
}
try {
  for(const scene of scenes) {
    const first=frame
    console.log(scene.name,first,'/',frames)
    const captured=await scene.action(scene.frames)
    assert.equal(frame-first,scene.frames)
    const info=captured??await state()
    ledger.scenes.push({name:scene.name,first,frames:scene.frames,...info})
  }
  ff.stdin.end()
  const [code]=await done
  assert.equal(code,0)
  await mux(page,temp,out)
  assert.deepEqual(page.errors,[])
  ledger.complete=true
  console.log(out,frame,'frames')
}finally{
  if(!ff.stdin.writableEnded)ff.stdin.end()
  await writeFile(join(dir,'film.json'),JSON.stringify({...ledger,errors:page.errors},null,2)+'\n')
  await b.close()
}
