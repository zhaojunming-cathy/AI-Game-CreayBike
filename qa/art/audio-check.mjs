// Run from the project root while Vite is serving. AUDIO_WAV=1 keeps the
// stereo render for listening. AUDIO_SOAK=1 adds five test laps at different
// update rates. The headless browser never emits device audio.
import { chromium } from 'playwright'
import { writeFile } from 'node:fs/promises'
import { strict as assert } from 'node:assert'
import { existsSync } from 'node:fs'

const sr = 48000
function fft(frame) {
  const n = frame.length, im = new Float64Array(n)
  for(let i=1,j=0;i<n;i++){
    let bit=n>>1
    for(;j&bit;bit>>=1)j^=bit
    j^=bit
    if(i<j)[frame[i],frame[j]]=[frame[j],frame[i]]
  }
  for(let length=2;length<=n;length*=2) {
    const half=length/2, angle=2*Math.PI/length
    for(let i=0;i<n;i+=length) {
      for(let j=0;j<half;j++){
        const a=i+j,b=i+j+half
        const cos=Math.cos(angle*j),sin=Math.sin(angle*j)
        const re=frame[b]*cos-im[b]*sin, ii=frame[b]*sin+im[b]*cos
        frame[b]=frame[a]-re; im[b]=im[a]-ii
        frame[a]+=re; im[a]+=ii
      }
    }
  }
  return frame.slice(0,n/2).map((re,i)=>re*re+im[i]*im[i])
}
function analyse(buffer) {
  const samples=new Int16Array(buffer.buffer,buffer.byteOffset,buffer.length/2)
  const db=v=>+Math.max(-120,20*Math.log10(v)).toFixed(2)
  function section(start,end){
    const from=Math.round(start*sr), to=Math.round(end*sr), n=to-from
    let left=0,right=0,peak=0,clipped=0,sum=0
    for(let i=from;i<to;i++){
      const l=samples[2*i]/32767, r=samples[2*i+1]/32767
      left+=l*l; right+=r*r
      sum+=l+r
      peak=Math.max(peak,Math.abs(l),Math.abs(r))
      if(Math.max(Math.abs(l),Math.abs(r))>=.999)clipped++
    }
    const bands=[0,0,0,0,0], size=4096
    let total=0,peakBin=0
    for(let i=from;i+size<=to;i+=size>>1){
      const frame=new Float64Array(size)
      for(let k=0;k<size;k++)frame[k]=(samples[2*(k+i)]+samples[2*(k+i)+1])*(.5-.5*Math.cos(2*Math.PI*k/size))
      const power=fft(frame)
      let max=0,energy=0
      for(let k=0;k<power.length;k++){
        const hz=k*sr/size
        bands[hz<80?0:hz<250?1:hz<1000?2:hz<4000?3:4]+=power[k]
        energy+=power[k]
        max=Math.max(max,power[k])
      }
      if(energy>0)peakBin=Math.max(peakBin,max/energy)
      total+=energy
    }
    return {
      seconds:[start,end], rmsDb:db(Math.sqrt((left+right)/(2*n))), peakDb:db(peak), clipped,
      dc:+(sum/(2*n)).toFixed(6), leftMinusRightDb:+(db(Math.sqrt(left/n))-db(Math.sqrt(right/n))).toFixed(2),
      bandsPct:bands.map(v=>+(100*v/(total||1)).toFixed(1)), peakFftBinPct:+(peakBin*100).toFixed(1)
    }
  }
  return {
    total:section(0,24), idle:section(.55,1.9), slowlyCoasting:section(2.45,3.95), pedal:section(4.35,6.85),
    rough:section(7.35,8.65), brake:section(9.35,10.4), flight:section(11.28,11.91),
    landing:section(12,12.34), leftWater:section(13.52,14.7), rightWater:section(15.28,16.44),
    hit:section(16.5,16.92), fall:section(17.12,17.91), fullSpeed:section(18.95,19.22),
    stress:section(19.25,19.95), mute:section(20.25,20.67), pause:section(20.93,21.47),
    finish:section(22.04,23.76)
  }
}
function wav(pcm) {
  const header=Buffer.alloc(44)
  header.write('RIFF');header.writeUInt32LE(pcm.length+36,4);header.write('WAVEfmt ',8)
  header.writeUInt32LE(16,16);header.writeUInt16LE(1,20);header.writeUInt16LE(2,22)
  header.writeUInt32LE(sr,24);header.writeUInt32LE(sr*4,28);header.writeUInt16LE(4,32)
  header.writeUInt16LE(16,34);header.write('data',36);header.writeUInt32LE(pcm.length,40)
  return Buffer.concat([header,pcm])
}
const launch=existsSync(chromium.executablePath())?{}:{channel:'chrome'}
const browser=await chromium.launch({...launch,headless:true,args:['--mute-audio','--autoplay-policy=no-user-gesture-required']})
const errors=[]
try {
  const page=await browser.newPage()
  // Other art pages may still be edited while this 24 s trace is rendered.
  // Keep Vite's development websocket from navigating the isolated test.
  await page.routeWebSocket(/.*/,()=>{})
  page.on('pageerror',e=>errors.push(String(e)))
  await page.goto(new URL('qa/art/audio.html',process.env.QA_URL||'http://127.0.0.1:5173/').href)
  await page.waitForFunction(()=>window.audit)
  const live=await page.evaluate(()=>window.audit.live())
  console.log(live)
  const {pcm,voices,renderMs,startupMs}=await page.evaluate(sr=>window.audit.render(sr),sr)
  const samples=Buffer.from(pcm,'base64')
  const metrics=analyse(samples)
  const report={sr,live,offline:{voices,renderMs,startupMs,bandsHz:[0,80,250,1000,4000,sr/2],metrics},errors}
  console.log({voices,renderMs,startupMs,errors})
  console.table(Object.entries(metrics).map(([name,m])=>({name,rms:m.rmsDb,peak:m.peakDb,LR:m.leftMinusRightDb,bandPct:m.bandsPct.join('/'),tone:m.peakFftBinPct})))
  await writeFile(new URL('audio-report.json',import.meta.url),JSON.stringify(report,null,2)+'\n')
  if(process.env.AUDIO_WAV) {
    await writeFile(new URL('audio-run.wav',import.meta.url),wav(samples))
    const natural=await page.evaluate(sr=>window.audit.render(sr,true),sr)
    await writeFile(new URL('audio-ride.wav',import.meta.url),wav(Buffer.from(natural.pcm,'base64')))
  }
  if(process.env.AUDIO_SOAK) {
    const soak=await page.evaluate(()=>window.audit.render(24000,false,[24,60,120,30,90]))
    console.log(soak)
    await writeFile(new URL('audio-soak.json',import.meta.url),JSON.stringify({sampleRate:24000,seconds:120,...soak},null,2)+'\n')
    assert(soak.voices.maxActive<=soak.voices.loops+32)
    assert(soak.laps.every(l=>l.activeDuringPause===soak.voices.loops))
    const loudness=soak.laps.map(l=>l.rmsDb)
    assert(Math.max(...loudness)-Math.min(...loudness)<1.5)
    assert(soak.laps.every(l=>l.peakDb<-1))
  }
  assert.deepEqual(errors,[])
  assert.equal(live.contexts,1)
  assert.equal(live.paused,'suspended')
  assert.equal(live.resumed,'running')
  assert.equal(live.muted,'suspended')
  assert.equal(live.mutedThenPaused,'suspended')
  assert.equal(live.disposed,'closed')
  assert.equal(live.afterDisposeUnlock,false)
  assert(live.activeRms>.001&&live.resumedRms>.001)
  assert(live.stress.maxActive<=live.stress.loops+32)
  assert.equal(live.afterReset.active,live.afterReset.loops)
  assert.equal(metrics.total.clipped,0)
  assert(metrics.total.peakDb<-1)
  assert(metrics.total.rmsDb>-33 && metrics.total.rmsDb<-12)
  assert(metrics.rough.rmsDb>metrics.idle.rmsDb+8)
  assert(metrics.leftWater.leftMinusRightDb>3&&metrics.rightWater.leftMinusRightDb<-3)
  assert(metrics.mute.peakDb<-90&&metrics.pause.peakDb<-90)
  assert(metrics.landing.peakDb>metrics.flight.peakDb+1)
  console.log('Web Audio checks passed')
} finally {
  await browser.close()
}
