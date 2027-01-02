// One continuous opening race at fixed simulation time. Recording the normal
// production renderer and sound mixer keeps slow encoders out of the physics.
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {mkdir,writeFile} from 'node:fs/promises'
import {join,dirname} from 'node:path'
import {captureRig} from './tour-capture.mjs'
import {mux} from './capture-audio.mjs'

const dir=process.env.TRACE_DIR||'work/race/film'
const clip=process.env.CLIP||'deliverables/Competition/Cloudbreak-Race.mp4'
await mkdir(dir,{recursive:true})
await mkdir(dirname(clip),{recursive:true})
const tmp=join(dir,'race-picture.mp4')
const width=1920,height=1080,rate=60,frames=rate*31
const {page,b,click,wait,key,jpeg}=await captureRig({width,height,rate,frames})
const ff=spawn('ffmpeg',['-loglevel','error','-y','-f','image2pipe','-vcodec','mjpeg',
  '-framerate',String(rate),'-i','-','-an','-vf','scale=in_range=full:out_range=limited:in_color_matrix=bt601:out_color_matrix=bt709',
  '-vcodec','libx264','-preset','medium','-crf','20','-threads','5','-pix_fmt','yuv420p',
  '-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709',tmp],{stdio:['pipe','inherit','inherit']})
const ended=once(ff,'exit')
let frame=0
async function send(data){
  if(!ff.stdin.write(data))await once(ff.stdin,'drain')
  frame++
}
async function hold(n,delay=225){
  assert.ok(n>0)
  await page.waitForTimeout(delay)
  const still=await jpeg()
  await page.evaluate(i=>recordedSound.toFrame(i),frame+n-1)
  for(let i=0;i<n;i++)await send(still)
}
const ledger={width,height,rate,frames,trail:'windward',samples:[]}
try{
  await hold(rate*1.5)
  await click('#go')
  await wait('ride')
  const switches=new Set([5.3,8.9,13.8,18.2].map(t=>Math.round(t*rate)))
  for(let i=0;i<rate*26;i++){
    if(switches.has(i))await key('v')
    const done=await page.evaluate(async i=>{
      await recordedSound.toFrame(i)
      playStep('race')
      return ridge.race.finished
    },frame)
    if(done)break
    if(i%rate===0){
      const sample=await page.evaluate(()=>{
        const {s,pack,elapsed}=ridge.race
        return {at:+elapsed.toFixed(2),s:Math.round(s),rank:pack.place,coins:pack.coins,bursts:pack.bursts,
          stamina:Math.floor(pack.stamina),camera:ridge.options.chase?'chase':'rider'}
      })
      ledger.samples.push(sample)
      console.log('Frame',frame,'at',sample.s,'m, place',sample.rank)
    }
    await send(await jpeg(95))
  }
  await wait('finish')
  const result=ledger.result=await page.evaluate(()=>{
    const {race,profile}=ridge
    return {rank:document.querySelector('#placement b').innerText,stars:document.querySelectorAll('#medal .lit').length,
      clock:document.querySelector('#result').innerText,bursts:race.pack.bursts,passes:race.pack.passed.size,
      coins:profile.data.league.earned,station:race.pack.stationChoice.length,lines:race.pack.lines.length,
      average:document.querySelector('#average').innerText}
  })
  console.log('Finish',result)
  assert.match(result.rank,/冠军/)
  assert.equal(result.stars,3)
  assert.ok(result.passes===7&&result.bursts>=2&&result.station&&result.lines&&result.coins>0)
  await hold(frames-frame-rate*2,390)
  const download=page.waitForEvent('download')
  await click('#souvenir')
  await (await download).saveAs(join(dirname(clip),'Cloudbreak-Result.png'))
  await click('#toStart')
  await wait('ready')
  await click('#raceNow')
  await wait('menu')
  await hold(rate*2,370)
  ff.stdin.end()
  const [code]=await ended
  assert.equal(code,0)
  assert.equal(frame,frames)
  assert.deepEqual(page.errors,[])
  await mux(page,tmp,clip)
  ledger.complete=true
  console.log('Saved',clip,frames,'frames')
}finally{
  if(!ff.stdin.writableEnded)ff.stdin.end()
  await writeFile(join(dir,'ride.json'),JSON.stringify({...ledger,errors:page.errors},null,2)+'\n')
  await b.close()
}
