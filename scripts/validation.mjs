// Compose the delivered report from checked-in run data and the course itself.
import {readFile,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {LENGTH,FINISH,GATES,JUMPS,SECTIONS,rockData,ground,metres} from '../src/world/course.js'
import {tiers,scenarios} from './review/notes.mjs'
import {Race,STEP,clockText} from '../src/sim/race.js'
import {variation,distances} from './variability.mjs'
const get=async path=>JSON.parse(await readFile(path,'utf8'))
const perf=key=>get('qa/perf/'+key+'.json')
const art=key=>get('qa/art/'+key+'.json')
const single=async key=>(await perf(key))[0]
const fixed=(x,n=2)=>x.toFixed(n),int=x=>x.toLocaleString('en-US')
const frac=(x,n=2)=>fixed(x*100,n)+'%'
const row=items=>'| '+items.join(' | ')+' |'
const table=(header,rows)=>[row(header),row(header.map((_,i)=>i?'---:':'---')),...rows.map(row)].join('\n')
const runs=await perf('publish'),race=await single('gold'),coast=await single('coast')
const battery=await single('battery'),batteryShort=await single('battery-short'),blank=await perf('battery-refresh'),line=await perf('refresh')
const batteryFrames=await perf('battery-race-frames')
assert.equal(batteryFrames.length,battery.all.frames)
assert.ok(!battery.glError&&battery.final.cleared===10&&battery.final.mode==='finish'&&battery.final.penalty===0)
const raceOld=await single('race'),shortOld=await perf('shipping'),testRuns=await perf('release')
const long1=await single('release-long'),long2=await single('repeat'),long3=await single('shipping-all')
const gpu=await perf('cost'),jump=await perf('first-jump'),keys=await perf('inputs'),layout=await perf('layouts')
const offline=await perf('portable'),platforms=await perf('platforms'),lost=await perf('context'),fallback=await perf('fallback')
const kbd=await perf('play'),mouse=await perf('mouse-lap'),touch=await perf('touch-lap'),course=await perf('course')
const trace=await perf('trace'),early=await perf('trace25'),see=await perf('visibility'),rig=await art('rider-validation')
const coverage=await perf('course-coverage'),continuity=await perf('course-continuity')
assert.equal(coverage.vertices,rig.vertices)
assert.equal(continuity.vertices,rig.vertices)
assert.equal(coverage.redVertices,continuity.redVertices)
assert.equal(continuity.frames,course.frames)
assert.equal(continuity.rows.length,course.frames)
assert.equal(coverage.rows.length,course.frames)
assert.ok(coverage.rows.every((r,i,rows)=>r.length===11&&r.every(Number.isFinite)&&(i===0||r[0]>rows[i-1][0])))
const picks=table(['复查项','最极端处帧号','影片秒数','所在里程','另五个帧号'],[
  ['weakRed','红色连通块最小'],['edge','最靠近画面边界'],['brightness','亮度跳变最大'],['change','帧间变化最大'],['stillest','帧间变化最小']
].map(([id,topic])=>{
  const [n,...more]=continuity.review[id]
  assert.equal(more.length,5)
  return ['['+topic+'](../qa/history/coverage-'+id+'.jpg)',n,fixed(n/course.rate,3),fixed(metres(coverage.rows[n][0]),1)+' m',more.join('、')]
}))
const playbackCheck=await perf('review-motion')
const routeCheck=await perf('review-road')
assert.equal(routeCheck.views.length,4)
assert.ok(routeCheck.views.every(r=>r.samples.length===5&&!r.fetched.length))
assert.equal(routeCheck.missing,'graph')
assert.ok(playbackCheck.views.length===3&&playbackCheck.missingVideo==='stills')
assert.ok(playbackCheck.views.every(v=>v.checked.length>=6&&!v.remote.length&&!v.errors.length))
assert.ok(routeCheck.views.every(r=>r.layout.inside&&!r.layout.overlay&&r.stepped===r.samples[3].n+1&&r.endFrame===course.frames-1))
const oldPlay=(await perf('review-seek')).playback
const seekCounts=Object.values(playbackCheck.playback.seeks).map(v=>v.length)
const otherReviews=await Promise.all([perf('review-webkit'),perf('review-firefox')])
assert.ok(otherReviews.every(list=>list.length===3&&list.every(r=>r.requests===0&&r.errors.length===0)))
const film=await get('qa/shots/final-poses.json'),reviews=await perf('review')
const diff=await perf('integrity'),square=await perf('integrity-square')
const total=k=>see.reduce((z,r)=>z+r[k],0)
const glow=trace.regions.at(-1),air=trace.regions.find(r=>r.from===206)
assert.equal(trace.samples.length,361)
assert.equal(film.length,16)
assert.equal(course.stills.length,76)
assert.equal(runs.length,6)
assert.equal(gpu.length,5)
for(const r of [race,coast,...runs])assert.ok(!r.glError&&!r.errors.length&&!r.unhandled.length)
for(const r of [race,kbd,touch,mouse,course])assert.ok(r.final.mode==='finish'&&r.final.cleared===10&&r.final.penalty===0)
assert.ok(!layout.failures.length&&!Object.values(keys.checks).includes('FAIL'))
assert.ok(fallback.every(r=>!r.errors.length&&r.steps.every(a=>!a.glError)))
const stats=(label,r,all=true)=>{
 const s=all?r.all:r.stats
 return [label,int(s.frames),fixed(s.fps),s.p95,s.p99,fixed(s.onePercentLow),s.over25,s.max]
}
const v=await variation(),baseline=await variation('v60-')
const inView=baseline.races.map(r=>r.zones[25])
assert.ok(inView.every(z=>z.start===625&&z.stop===650))
const stageTimes=inView.map(z=>fixed(z.max,1)+' ms（'+z.over25+'/'+z.frames+' 个间隔超过 25 ms）').join('、')
const followup=inView.slice(1).every(z=>z.max<=25)?'后两次在这一段都未遇到超过 25 ms 的间隔。':inView.slice(1).every(z=>z.max<inView[0].max)?'后两次仍有长帧，但未重现首轮幅度。':'复测时仍见较大波动。'
const viewNow=v.races.map(r=>r.zones[25])
const cadence=await perf('cadence')
const matching=[await perf('smooth-square'),await perf('smooth-wide')]
assert.deepEqual(matching.map(d=>d.stats.samples),[16,76])
assert.ok(cadence.runs.every(run=>!run.state.gl&&run.render.duplicates===0))
const placement=table(['模拟刷新率 Hz','前 6 秒帧数','原来重复位置','现在重复位置','原纵深速度突变 P95','现纵深速度突变 P95'],
 cadence.comparisons.map(({hz,before,after})=>[hz,before.samples,before.duplicates,after.duplicates,before.p95,after.p95]))
assert.ok(cadence.duration===17&&cadence.runs.length===4&&cadence.runs.every(t=>t.maxError<1e-7))
const cadenceLong=table(['指定频率 Hz','17 秒帧数','原 P95','现 P95','原最大值','现最大值','重复位置（原 → 现）','首跳最高 m'],
 cadence.runs.map(run=>{
  const {before,after}=cadence.comparisons.find(c=>c.hz===run.hz).full
  return ['['+run.hz+'](../qa/perf/cadence-'+run.hz+'.json)',after.samples,before.p95,after.p95,before.max,after.max,before.duplicates+' → '+after.duplicates,run.peak]
 }))
const longRows=[
 ...v.races.map(r=>stats('键盘竞速 · 高 · '+r.id,r)),stats('无操作滑行 · 自动 · 1536×900',coast)]
const repeats=table(['1080p 轮次','用时 s','通过数','罚时 s','全程最长间隔所在时刻 / 里程','26–28 s 平均 FPS','同段 P95 ms','同段最长 ms','同段 >25 ms'],v.races.map(r=>[
 '['+r.id+'](../qa/perf/'+r.id+'-race-frames.json)',fixed(r.final.elapsed,3),r.final.cleared,r.final.penalty,fixed(r.peak.t,3)+' s / '+r.peak.m+' m',fixed(r.watch.fps),r.watch.p95,r.watch.max,r.watch.over25]))
const ranges=table(['场景','首测 FPS','复测 FPS','复测 P95 ms','复测 P99 ms','复测最长 ms','复测渲染宽高','首测 / 复测初始就绪 s'],v.again.map((r,i)=>[
 scenarios[r.name],fixed(runs[i].stats.fps),fixed(r.stats.fps),r.stats.p95,r.stats.p99,r.stats.max,
 [...new Set(r.changes.map(t=>t[1].replace('x','×')))].join(' → '),fixed(runs[i].time*.001)+' / '+fixed(r.time*.001)]))
const qtime=(t,k)=>t.gpu?fixed(t.gpu[k]):'–'
const costs=table(['场景','复测 CPU P95','复测 GPU 中位','复测 GPU P95','首测 GPU 最长','复测 GPU 最长','复测批量读回均值'],v.last.map((r,i)=>[
 scenarios[r.name],fixed(r.cpu.p95),qtime(r,'median'),qtime(r,'p95'),qtime(gpu[i],'max'),qtime(r,'max'),fixed(r.batchMean)]))
const speedHeader=['场景','帧间隔数','平均 FPS','P95 ms','P99 ms','最慢 1% FPS','>25 ms','最长 ms']
const bench=table(['场景','CSS 宽高','DPR','渲染宽高','画质','平均 FPS','P95 ms','最慢 1% FPS','最长 ms'],runs.map(r=>[
 scenarios[r.name],r.width+'×'+r.height,r.deviceScaleFactor,[...new Set(r.changes.map(v=>v[1].replace('x','×')))].join(' → '),(r.q==='auto'?'自动 / ':'')+tiers[r.quality],fixed(r.stats.fps),r.stats.p95,fixed(r.stats.onePercentLow),r.stats.max]))
const topRows=async label=>{
 const f=await perf(label+'-frames'),route=await distances(label)
 return f.sort((a,b)=>b[1]-a[1]).slice(0,3).map(([t,dt,s])=>fixed(t/1000,3)+' s（约 '+Math.round(route.at(s))+' m）'+fixed(dt,1)+' ms').join('、')
}
const gpuTable=table(['场景','样本','CPU 提交均值','CPU P95','GPU 查询均值','GPU P95','批量读回均值'],gpu.map(r=>[
 scenarios[r.name],r.cpu.n,fixed(r.cpu.mean),fixed(r.cpu.p95),r.gpu.n?fixed(r.gpu.mean):'–',r.gpu.n?fixed(r.gpu.p95):'–',fixed(r.batchMean)]))
const courseTable=table(['区段','中心线起点 m','海拔 m','旗门 m','自动起跳点 m'],SECTIONS.map(([s,title],i)=>{
 const list=values=>values.filter(v=>v>=s&&v<(SECTIONS[i+1]?.[0]??FINISH)).map(t=>Math.round(metres(t))).join('、')||'–'
 return [title,fixed(metres(s),1),fixed(ground(s),1),list(GATES),list(JUMPS)]
}))
const result=(label,r)=>[label,fixed(r.final.elapsed,3),r.final.cleared+' / 10',r.final.hits,r.final.crashes,r.final.penalty,fixed(r.final.elapsed+r.final.penalty,3)]
const [unattended,steadyPedal]=await perf('simulate')
for (const sim of [unattended,steadyPedal]){
 assert.equal(sim.distance,LENGTH)
 assert.equal(sim.mode,'finish')
 assert.equal(sim.penalty,2*(GATES.length-sim.gates)+sim.hits+3*sim.crashes)
}
for (const k of ['hits','crashes','penalty','elapsed'])assert.equal(unattended[k],coast.final[k])
assert.equal(unattended.gates,coast.final.cleared)
const trials=table(['输入','骑行秒数','通过','撞石','滑落','罚时秒数','成绩秒数'],[
 result('键盘 1600 × 960，沿途截图',kbd),result('键盘 1920 × 1080，仅冲线后截图',race),
 result('鼠标中键与左键拖动',mouse),result('触屏模拟，双指同时操控',touch),
 result('全程宽屏录像，固定模拟输入',course),
 ['离线文件，只按 W，未转向',fixed(offline.stored.time-steadyPedal.penalty,3),steadyPedal.gates+' / '+GATES.length,steadyPedal.hits,steadyPedal.crashes,steadyPedal.penalty,fixed(offline.stored.time,3)],result('完全无操作',coast)])
const intervals=async label=>{
 const data=await perf(label+'-race-frames')
 return [0,15,25,45,65].map((start,i)=>{
 const to=[15,25,45,65,Infinity][i],section=data.filter(f=>f[0]>start*1000&&f[0]<=to*1000)
 return {fps:fixed(section.length*1000/section.reduce((n,f)=>n+f[1],0)),slow:section.filter(f=>f[1]>25).length}
 })
}
const start=await intervals('race'),after=await intervals('gold')
const sections=table(['经过秒数','调整前 FPS','调整后 FPS','调整前 >25 ms','调整后 >25 ms'],start.map((a,i)=>[['0–15','15–25','25–45','45–65','65–冲线'][i],a.fps,after[i].fps,a.slow,after[i].slow]))
const ldr=fallback.find(r=>r.test==='adapt').steps
const riderBox=key=>frac(film.find(v=>v.n===key).actorBox.height,1)

const trim1=await single('trim56'),trim2=await single('trim57'),prev=await single('v58-gold'),priorCoast=await single('v58-coast')
const burst=(await perf('v58-publish')).find(r=>r.name==='balanced')
const world=await perf('upper'),motion=await perf('posture62')
const distance=await perf('distance'),sensitivity=await perf('sparse')
assert.ok(distance.steps.length===13&&distance.medal.includes('金牌')&&distance.gates==='10 / 10'&&!distance.errors.length&&!distance.requests.length)
assert.ok(sensitivity.clean&&sensitivity.exact.length===6)
const soak=await art('audio-soak'),audio=await art('audio-report')
const previousStarts=await perf('v62-ac-cold'),starts=await perf('cold'),mixedStarts=await perf('activation'),soundPrep=await perf('audio-prep')
assert.ok(soundPrep.length===8&&soundPrep.every(r=>!r.error&&!r.errors.length&&!r.ready.connections&&!r.ready.sources&&r.end.metres>16))
assert.ok(mixedStarts.length===8&&mixedStarts.every(r=>!r.debug&&!r.errors.length&&r.mode==='ride'&&(r.kind.endsWith('-muted')?r.connected===null:r.connected>0)))
assert.ok(previousStarts.length===6&&starts.length===6&&starts.every(r=>r.created<0&&r.running>0&&!r.errors.length))
const median=(rows,key)=>{
 const a=rows.map(r=>r[key]).sort((x,y)=>x-y)
 return (a[Math.floor((a.length-1)/2)]+a[Math.floor(a.length/2)])/2
}
const initialDelays=['control','control-tap'].map(mode=>fixed(median(starts.filter(r=>r.mode===mode),'ready')-median(previousStarts.filter(r=>r.mode===mode),'ready'),1))
const firstKey=table(['输入','版本','起点就绪 s','输入至输出接通 ms','输入至恢复声音 ms','输入至下次回调 ms','输入至第二次回调 ms'],['control','control-tap'].flatMap((mode,i)=>[previousStarts,starts].map((rows,j)=>{
 const shots=rows.filter(r=>r.mode===mode)
 assert.equal(shots.length,3)
 return [i?'触屏点击':'W 键',j?'交付版':'v62',fixed(median(shots,'ready')/1000,3),...['connected','running','next','second'].map(key=>fixed(median(shots,key),1))]
})))
const responsiveness=await perf('response')
const actions={pedal:'踩踏',steer:'转向',brake:'刹车',jump:'起跳'}
const devicesForInput={keyboard:'键盘',mouse:'鼠标',touch:'模拟触屏'}
assert.equal(responsiveness.tests.length,3)
const responses=table(['输入','动作','次数','开始变化中位 ms','开始变化最大 ms','达到 50% 中位 ms'],responsiveness.tests.flatMap(s=>{
 assert.ok(s.rows.length>=48&&s.rows.every(r=>r.trusted&&r.ms>0&&r.reached>=r.ms&&r.first>=1&&r.step>0))
 assert.ok(!s.gl&&!s.errors.length&&!s.requests.length)
 return s.byAction.map(a=>[devicesForInput[s.mode],actions[a.action],a.n,fixed(a.onset.median,1),fixed(a.onset.max,1),a.action==='jump'?'—':fixed(a.threshold.median,1)])
}))
const stallGroups=v.races[0].zones.map(({start,stop},i)=>({start,stop,n:v.races.reduce((s,r)=>s+r.zones[i].over25,0)})).filter(z=>z.n)
const stallNotes=stallGroups.length?'分布在 '+stallGroups.slice(0,8).map(z=>z.start+'–'+z.stop+' 米（'+z.n+' 次）').join('、')+(stallGroups.length>8?'等 '+stallGroups.length+' 个区间':'')+'。':''
const taskCount=v.races.reduce((n,r)=>n+r.stallEvents.length,0)
const audibleLevels=soundPrep.filter(t=>t.playing).map(t=>t.playing.rms)
const entries=await perf('entries'),earlyStats=early.regions.at(-1)
const [movie1,movie2]=await perf('encoded')
const live=await perf('live'),liveEncoded=await perf('live-encoded')
assert.ok(live.errors.length===0&&live.requests.length===0&&live.steps.length===13&&live.finish.includes('金牌')&&live.finish.includes('罚时 +0'))
assert.ok(liveEncoded.summary.count===live.stills.length&&liveEncoded.peak<0&&live.frames===live.timeline.length)
assert.ok(live.timeline.every(i=>Number.isInteger(i)&&i>=0&&i<live.captures))
assert.ok(live.source.frames===live.browserTimestamps.length&&live.audio.trackChannels===2)
assert.ok(live.audioClock.clocks.length>500&&Math.abs(live.audio.activeGapMs)<90&&Math.abs(live.audio.mixGapMs)<55&&Math.abs(live.audio.driftMs)<200)
assert.ok(Math.max(...live.audioClock.delayRange.map(Math.abs))<100)
const launches=(await perf('launches')).runs
assert.equal(launches.length,9)
const coldRuns=(await perf('launches-cold')).runs
assert.ok(coldRuns.length===8&&coldRuns.every(row=>row.mode==='race'&&!row.glCode&&row.openingStats.length===2))
const coldRows=table(['新进程','起点就绪 s','0–0.5 s 最长 ms','0–2 s 最长 ms','前 2 s 超过 25 ms','整段最长 ms','整段 FPS','长任务数量'],
 coldRuns.map((r,i)=>[i+1,fixed(r.ready/1000),r.openingStats[0].peak,r.openingStats[1].peak,r.openingStats[1].over25,r.peak,fixed(r.fps),r.slow.length]))
const coldPeak=Math.max(...coldRuns.map(r=>r.openingStats[1].peak))
const coldSkips=coldRuns.flatMap((r,i)=>r.selected.map(p=>'第 '+(i+1)+' 次约 '+fixed(p.m,1)+' 米处的 '+p.dt+' ms'))
const traced=await perf('opening-trace')
assert.ok(traced.length===10&&traced.every(s=>s.task>0&&s.anim>0&&s.timings.length>0))
const taskRows=table(['诊断进程','最大间隔 ms','超过 25 ms 的间隔','最长主线程任务 ms','最长动画回调事件 ms','最长内存回收事件 ms'],
 traced.map(s=>[s.run,fixed(s.peak,1),s.slow.filter(a=>a.spacing>25).length,fixed(s.task,2),fixed(s.anim,2),fixed(s.gc,2)]))
const originalLap=await perf('gold-race-frames')
const opening=originalLap.filter(r=>r[0]<=2000)
const earlyMiss=opening.reduce((x,y)=>x[1]>y[1]?x:y)
const freshCount=threshold=>coldRuns.filter(r=>r.openingStats[1].peak>threshold).length
const launchTable=table(['顺序','操作与画幅','就绪 s','平均 FPS','全段最长 ms','0–25 米最长 ms','50–75 米最长 ms','>25 ms'],launches.map((r,i)=>[i+1,r.mode==='race'?'踩踏 · 宽屏':'滑行 · 方屏',fixed(r.ready*.001),fixed(r.fps),r.peak,r.opening,r.flowers,r.selected.length]))
assert.ok(movie1.summary.count===16&&movie2.summary.count===76&&movie1.peak<0&&movie2.peak<0)
const txt=async file=>(await readFile('qa/perf/'+file+'.txt','utf8')).trim()
const tests=Number((await txt('test')).match(/# pass (\d+)/)?.[1])
const verts=motion.reduce((s,r)=>s+r.frames,0)
const fmtTime=(e)=>fixed(e.elapsed,3)
const med=(r,k)=>r.map(t=>t[k]).sort((a,b)=>a-b).slice(7,9).reduce((v,t)=>v+t,0)/2
const pitch=motion.find(r=>r.poses.length).poses
const deviceNames={chrome:'Chrome',webkit:'WebKit',firefox:'Firefox'}
const portables=await Promise.all(['webkit','firefox'].map(id=>perf('portable-'+id)))
const portableTable=table(['内核与原始记录','成绩','旗门','奖牌','回调间隔数','平均 FPS','P95 ms','最长 ms','超过 25 ms'],portables.map(r=>{
  const {id,metrics:m,result:t,intervals:dt}=r
  assert.ok(r.passed&&t.mode==='finish'&&!r.errors.length&&!r.requests.length)
  assert.ok(r.steps.length===13&&r.steps.every(v=>v.display.distance>=v.at))
  assert.deepEqual(r.reloaded,r.saved)
  if(r.saved){
    assert.equal(r.saved.splits.length,GATES.length)
    assert.equal(clockText(r.saved.time),t.time)
    assert.match(r.split,/落后|领先|持平/)
  }
  assert.equal(m.samples,dt.length)
  assert.equal(m.p95,[...dt].sort((a,b)=>a-b)[Math.ceil(.95*dt.length)-1])
  assert.equal(m.max,Math.max(...dt))
  assert.equal(m.over25,dt.filter(t=>t>25).length)
  assert.equal(m.fps,+fixed(dt.length*1000/dt.reduce((a,b)=>a+b,0)))
  return ['['+deviceNames[id]+' '+r.version+'](../qa/perf/portable-'+id+'.json)',t.time,t.gates,t.medal.split(' · ')[0],int(m.samples),fixed(m.fps),m.p95,m.max,m.over25]
}))
const portableDetails=portables.map(({id,landmark,saved,result,split})=>
  '- ['+deviceNames[id]+' 骑行画面](../qa/history/portable-'+id+'.jpg)在 '+landmark.distance+' 米附近截取。结算为「'+result.penalty+'」。'+(saved?'重载读回 '+saved.splits.length+' 个分段，再次过第一门显示「'+split.trim()+'」。':'本地文件未能读回成绩。')
).join('\n')
const engines=platforms.filter(v=>deviceNames[v.id]).map(v=>deviceNames[v.id]+' '+v.version).join('、')
const ct=rig.terrain,grounded=ct.front.samples,lift=ct.frontLift.samples
const mobile=await perf('mobile')
const ios=mobile.find(r=>r.label==='ios')
const android=mobile.find(r=>r.label==='android')
assert.ok(android&&!android.issues.length&&!android.errors.length&&android.loaded[0].attrs.antialias&&!android.loaded[0].probe)
assert.ok(android.rides.length===2&&android.rides.every(r=>r.mode==='finish'&&r.distance===Math.round(LENGTH)&&!r.glErrors))
const [touchSystem,rollSystem]=android.rides
const panels=({bounds})=>bounds.map(b=>b.view.slice(0,2).join(' × ')).join(' 与 ')
const pauseAndroid=touchSystem.pauseSpans[0]
assert.ok(pauseAndroid&&pauseAndroid.distance===pauseAndroid.resumed)
// Safari pedal recheck. Keep this incomplete run separate from the four finishes.
const pedalProbe=await perf('mobile-ios-pedal')
const acted=pedalProbe.filter(e=>e.kind==='press')
const probes=pedalProbe.filter(e=>e.kind==='state'&&e.mode!=='finish')
assert.deepEqual(acted.map(e=>e.role),['restart','pedal','pause','continue','pedal','pause'])
assert.ok(pedalProbe.every(e=>e.kind!=='error'&&!e.gl))
for(const p of acted){
 const last=pedalProbe.findLast(q=>q.t<=p.t&&q.kind==='state')
 const [x,y,w,h]=last.controls[p.role]
 assert.ok(p.type==='touch'&&p.x>=x-1&&p.y>=y-1&&p.x<=x+w+1&&p.y<=y+h+1)
}
const pausedAt=probes.findIndex(e=>e.mode==='paused')
const stopped=probes[pausedAt],continued=probes[pausedAt+1]
assert.equal(continued.mode,'ride')
for(const key of ['elapsed','distance','s','speed','penalty'])assert.equal(stopped[key],continued[key])
const noPedal=new Race()
noPedal.start()
const matched=probes.map(p=>{
 while(noPedal.elapsed+STEP/2<p.elapsed&&noPedal.active)noPedal.advance(STEP)
 assert.ok(Math.abs(noPedal.elapsed-p.elapsed)<1e-5)
 const diff=(p.speed-noPedal.speed)*3.6
 if(p.t<acted[1].t){
   assert.ok(Math.abs(diff)<.001)
   assert.equal(Math.round(noPedal.distance),p.distance)
 }
 return {...p,controlDistance:noPedal.distance,controlSpeed:noPedal.speed,diff}
})
const comparison=matched.findLast(p=>p.t<acted[2].t&&p.mode==='ride')
assert.ok(comparison.t>acted[1].t&&comparison.diff>0&&comparison.distance>comparison.controlDistance)
// Replay every sampled Android state on the same 120 Hz clock. Pauses and
// browser stalls can change the wall time of a completed ride.
const droidLog=(await perf('mobile-android')).sort((a,b)=>a.t-b.t)
const restartIndex=droidLog.findIndex(e=>e.role==='restart')
assert.ok(restartIndex!==-1)
assert.equal(droidLog.slice(restartIndex+1).filter(e=>e.kind==='press').length,0)
const manualEnds=droidLog.slice(0,restartIndex).filter(e=>e.kind==='state'&&e.timings)
const largest=manualEnds.reduce((a,b)=>a.timings.max>b.timings.max?a:b)
const relaxed=droidLog.slice(restartIndex).filter(e=>e.kind==='state')
assert.ok(relaxed.length>2&&relaxed.at(-1).mode==='finish')
const model=new Race()
model.start()
for(const sample of relaxed){
 while(model.elapsed+STEP/2<sample.elapsed&&model.active)model.advance(STEP)
 for(const key of ['elapsed','speed','s','u','air','gate','hits','penalty','cleared','crashes','jumps']){
   assert.ok(Math.abs(sample[key]-model[key])<1e-6,'Android sample '+sample.distance+' '+key)
 }
 assert.equal(Math.round(model.distance),sample.distance)
}
const systemVoices=mobile.flatMap(r=>r.rides.map(t=>t.audio))
assert.ok(ios&&!ios.issues.length&&!ios.errors.length&&ios.rides.length===2)
assert.ok(ios.rides.every(r=>r.mode==='finish'&&r.distance===Math.round(LENGTH)&&!r.glErrors))
const devices=table(['平台','游戏计时 s','浏览器时长 s','扣除暂停 s','采样间隔数','估算 FPS','最长 ms','通过数','罚时 s','起跳数'],mobile.flatMap(({label,rides})=>rides.map((r,i)=>[
 (label==='ios'?'iOS 模拟器 Safari':'Android 模拟器 Chrome')+' '+(i+1),fixed(r.elapsed,3),fixed(r.wall,3),fixed(r.withoutPauses,3),int(r.intervals),r.fps===null?'–':fixed(r.fps),r.max,r.cleared,r.penalty,r.jumps])))
const restart=await perf('restarts'),link=await perf('phone')
assert.equal(restart.laps.length,6)
const duplicate=restart.laps.flatMap(l=>l.images.filter(f=>Number.isFinite(f.mae)))
assert.ok(duplicate.length===18&&duplicate.every(f=>f.mae<.75))
const last=restart.laps.at(-1).memory
assert.ok(restart.laps.slice(2).every(r=>!r.memory.gl&&r.memory.geometries===last.geometries&&r.memory.programs===last.programs&&r.memory.textures===last.textures))
assert.ok(link.results.length===2&&link.results.every(r=>!r.badStatus.length&&!r.errors.length&&r.browserReports.join(',')==='standalone'))
const durability=table(['趟次','操作脚本','绘制帧数','罚时 s','几何体','纹理','着色器程序','回收后 JS 堆 MiB','相同路段最大 RGB 平均绝对差'],restart.laps.map(t=>[
 t.index,({race:'竞速',coast:'松手滑行',fall:'滑落再复位'})[t.mode],int(t.frames),t.result.penalty,t.memory.geometries,t.memory.textures,t.memory.programs,fixed(t.memory.heap/1048576),
 t.index>3?fixed(Math.max(...t.images.map(f=>f.mae)),5):'–']))
const checks=Object.keys(keys.checks).length
const item=(label,r)=>[label,fixed(r.all.fps),r.all.p95,r.all.over25,int(r.all.triangles),r.all.draws]
const earlier=await single('v61-gold')
const history=table(['整程高画质 1080p','平均 FPS','P95 ms','>25 ms','平均三角形','平均绘制调用'],[
 item('优化前 · race',raceOld),item('裁剪和分块 · trim56',trim1),item('阴影采样 · trim57',trim2),
 item('自适应逻辑加入后 · v58-gold',prev),item('调整车把动作后 · v60-gold',baseline.races[0]),item('显示平滑后 · v61-gold',earlier),item('山脊与取景调整后 · gold',race)])
const priorRides=await variation('v61-')
const priorPosition=(await perf('v61-trace')).regions.at(-1)
const traceRows=table(['范围','匹配帧数','横向偏差 / 画宽','纵向偏差 / 画高'],[
 ['较早版本，全段',earlyStats.n,earlyStats.maeX+'%',earlyStats.maeY+'%'],
 ['调整前 v61，全段',priorPosition.n,priorPosition.maeX+'%',priorPosition.maeY+'%'],
 ['交付版本，全段',glow.n,glow.maeX+'%',glow.maeY+'%'],
 ['交付版本，首跃附近 206–254 帧',air.n,air.maeX+'%',air.maeY+'%']])
assert.equal(world.stats.samples,76)
assert.equal(diff.stats.samples,76)
assert.equal(square.stats.samples,16)
assert.ok(tests>=29&&/# fail 0\b/.test(await txt('test')))
assert.ok(entries.length>=3&&entries.every(e=>!e.errors.length&&!e.network.length))
assert.equal(offline.requests.length,0)
assert.deepEqual(offline.stored,offline.restored)
assert.ok(!lost.errors.length&&lost.before.elapsed===lost.restored.elapsed&&lost.before.s===lost.restored.s)
assert.ok(see.every(i=>!i.obstructed&&!i.misses))
assert.ok(motion.every(r=>!r.clipped))
assert.ok(platforms.every(r=>!r.errors.length))
assert.ok(gpu.every(r=>!r.errors.length&&!r.error&&!r.invalid))
assert.ok(reviews.length===3&&reviews.every(r=>r.images===16&&!r.errors.length&&!r.requests))
assert.ok(!course.final.glError&&!mouse.gl&&!touch.gl)
assert.ok(race.q==='high'&&race.initial.size.join('x')==='1920x1080')
assert.ok(offline.first.includes(steadyPedal.gates+' / '+GATES.length)&&offline.first.includes('+'+steadyPedal.penalty+' 秒'))
assert.ok(Math.abs(offline.stored.time-(steadyPedal.elapsed+steadyPedal.penalty))<.001)
const framing=await perf('framing'),screens=framing.filter(r=>r.size),touchScreens=framing.filter(r=>r.remote)
assert.ok(screens.length===15&&screens.every(r=>r.aspect===1&&r.maximum===0&&!r.gl))
assert.ok(touchScreens.length===2&&touchScreens.every(r=>!r.remote.length&&!r.errors.length&&r.landscape[0]===r.landscape[1]&&r.portrait[0]===r.portrait[1]))
const previousFrames=[await perf('v61-smooth-square'),await perf('v61-smooth-wide')]
const imageData=await perf('image-motion'),newMotion=imageData.game.at(-1).bands,originalMotion=imageData.reference.at(-1).bands
assert.equal(imageData.gameSamples.length,361)
assert.equal(imageData.referenceSamples.length,361)
const preSplitRuns=await Promise.all(['gold','cross','endurance'].map(k=>single('v63-'+k)))
const drawDiagnostics=await Promise.all(['v63-',''].map(p=>Promise.all([1,2,3].map(n=>perf(p+'pace-'+n)))))
const longestUpdate=r=>Math.max(...r.rows.map(s=>s[r.columns.indexOf('rocks')]))
const over8=group=>group.reduce((n,r)=>n+r.rows.filter(s=>s[r.columns.indexOf('rocks')]>8).length,0)
const shapeProof=[await perf('tiles-square'),await perf('tiles-wide')]
assert.ok(shapeProof.every(proof=>proof.stats.samples===proof.stats.byteEqual))
assert.deepEqual((await perf('terrain')).geometry,(await perf('v63-terrain')).geometry)
const summaryOf=(r)=>r.all.fps.toFixed(2)+' FPS，最长 '+r.all.max+' ms'
const report=`# 云脊速降 · 风岬线实测

**1920 × 1080 高画质，键盘自动驾驶跑完 3 趟，每次十门全过、零罚时。** 用时 ${v.time} 秒，各趟平均 ${v.fps} FPS，P95 为 ${v.p95} ms，最长 ${v.slowest} ms。测试平台为 Apple M3 Pro。手机模拟器的结果单独列出，实体手机和其他 GPU 的表现尚未验证。

看画面可双击成品目录的 Review.html，切换并排、滑动和红衣定位。16 个时刻的逐项观察见[参考分析](REFERENCE.md)，运行方法见[说明](../README.md)，复验命令见[测试步骤](REPRODUCE.md)。原视频和参考帧不进入游戏与源码包。

## 验收清单

| 检查项 | 实际结果 | 证据 |
| --- | --- | --- |
| 首帧可同时看到下段山脊、海面、两侧石壁、云层和车把 | 方屏前车连人占高 ${riderBox(0)}，2.625 秒时缩至 ${riderBox(63)}，8.208 秒时回到 ${riderBox(197)} | [投影与相机](../qa/shots/final-poses.json)，实机图 01、02 |
| 跟骑、腾空和回正有时间顺序 | 自然滑行时领骑员从 ${fixed(jump.leadFrom,3)} 到 ${fixed(jump.leadTo,3)} 秒腾空转体，玩家 ${fmtTime(jump.events[1])} 秒离地，${fmtTime(jump.events[2])} 秒落地，最高 ${fixed(jump.peakPlayer,3)} 米 | [首跳事件](../qa/perf/first-jump.json)，对照页 06 至 12 |
| 转弯、制动和缓冲动作可读 | 车把随前臂受力倾斜，刹把、前叉和线管联动。${motion.length} 种操作与画幅组合、${int(verts)} 个姿态，左右握点中心未出画。允许手掌边缘和前臂被裁切 | [近景姿态](../qa/perf/posture62.json)，[结构测试](../qa/art/cockpit-notes.md) |
| 骑手的脚、膝、手和车轮跟随车身 | ${int(rig.samples)} 个骨骼姿态，${int(grounded)} 次正常滚行、${lift} 次抬轮、${rig.samples-grounded-lift} 次腾空。滚行前后轮相对解析地表的绝对误差 P95 分别为 ${fixed(ct.front.p95Abs*1000,1)} 和 ${fixed(ct.rear.p95Abs*1000,1)} 毫米，最大下陷约 ${fixed(-Math.min(ct.front.min,ct.rear.min)*1000,1)} 毫米 | [骑手采样](../qa/art/rider-validation.json) |
| 领骑员保持可追踪 | ${see.length} 种组合，${int(total('frames'))} 次中心投影未出画，${int(total('probes'))} 组视线与主山脊地表抽样未见遮挡。未逐像素检测每片草或整车 | [相机采样](../qa/perf/visibility.json) |
| 近、中、远景可分辨 | 前景草叶压弯及投影、中景石拱背光、远景雾中岛屿有视差。三个画质档位的骑行走廊未检出旁侧岩岛及树冠侵入，8 道瀑布的主体与入水点抽样通过 | [净空](../qa/perf/clearance.txt)、[瀑布](../qa/art/ocean-audit.txt)、[树冠](../qa/art/canopy-audit.txt)，实机图 13 至 18 |
| 全窗口与方形投影切换 | C 键、菜单与网址参数均能切换。五个时刻对照 Chrome 原生 720×720 与宽屏、竖屏里的方屏输出，逐像素一致。另测了 Chrome、WebKit 两种禁网触控环境切换画幅、暂停、旋转和继续 | [渲染与触控记录](../qa/perf/framing.json)，实机图 29 至 31 |
| 操作、计分与复位 | ${tests} 个自动化单元及模拟测试通过。覆盖高低帧率、过门、刹停、跳石、跌落后复位、暂停、分段和存档 | [自动化结果](../qa/perf/test.txt)，[浏览器输入](../qa/perf/inputs.json) |

### 参考片与实机的连续对照

工作区可解码的参考视频为 480 × 480、24 fps、361 帧。取相同方画幅，游戏首段不踩踏、不转向。将两段视频解码至相同尺寸，逐帧在中央区域查找红色连通块，并依上一帧的距离与色块面积选取衣服和背包的近似中心。偏差取每一帧两个中心的距离在相应轴上的绝对值，再取均值。

${traceRows}

[361 对坐标及分段误差](../qa/perf/trace.json)记录了每帧的候选像素数。[较早版本](../qa/perf/trace25.json)用同一计算方式。红花、遮挡、压缩和曝光会影响定位。数据只衡量红衣在画面中的位置，无法据此评价场景相似度、身体姿态、材质或清晰度。

- **速度感**　[相邻帧光流](../qa/perf/image-motion.json)在上、中、下三带测得的位移中位数，原片依次为 ${Object.values(originalMotion).map(k=>fixed(k.px,3)).join("、")} 像素，实机为 ${Object.values(newMotion).map(k=>fixed(k.px,3)).join("、")} 像素。下带近景掠过感偏弱，有效点占比为原片 ${frac(originalMotion.lower.valid,1)}、实机 ${frac(newMotion.lower.valid,1)}。模糊与取景都影响结果，不能把位移换算为车速。分带亮度、11 次取景试验与取舍见[逐帧分析](REFERENCE.md)。
- **山体与光照**　游戏增加了中央石拱与瀑布，远处坡顶更圆，云底偏蓝，海面浪线、逆光亮度和天空占比与视频不同。天空使用预计算云层，谷雾按三维位置与场景深度绘制。
- **草地与树冠**　路面轮迹更清楚，花带较饱和。原片部分坡面更开阔，碎石和草籽的分布更杂乱。高速移动时细草、车轮辐条仍会有闪烁，侧看远岛能辨出部分重复树冠。
- **人物与第一视角**　头盔、背包、车架和手部为本作造型。握把下探和压车随位置、转向和真实落点变化。前车横展的开始时刻、转轴、双腿姿势、镜头抖动及落地俯仰没有与参考片重合。
- **操控边界**　第一人称玩家操纵跟骑车。领骑员沿引导线自动表演，双方无实体碰撞。辅助循迹、低速助力、弹簧和离地抛物线服务于速降操控，未求解完整自行车多刚体接触。后续区段与计时规则为原创。

### 画面调整与复查

| 发现 | 实际修改 | 同一视角的实机局部 |
| --- | --- | --- |
| 首坡之后纵深不足 | 加陡落地后的刀脊，分开阳面和背阴面，打散树林的整齐轮廓 | [早期](../qa/history/1-before.jpg) · [调整后](../qa/history/1-after.jpg) |
| 首次转身收腿偏晚、车体拖影长 | 重新分配前后轮抬升、转身、收腿和尾轮回摆，缩短前车运动模糊 | [早期](../qa/history/2-before.jpg) · [调整后](../qa/history/2-after.jpg) |
| 草叶像浮在地面 | 以真实草根位置写入滚动遮蔽贴图，并保留掠过草丛的动态阴影 | [早期](../qa/history/3-before.jpg) · [调整后](../qa/history/3-after.jpg) |
| 石拱背面缺少层次 | 增加岩层侵蚀轮廓，加入海面和草地的近似反射光 | [早期](../qa/history/4-before.jpg) · [调整后](../qa/history/4-after.jpg) |
| 首坡陡降时远景移动过快 | 调平前段左右弯的变化，放宽山脊横坡，调整偏航和俯仰跟随速度 | [调整前](../qa/history/5-before.jpg) · [调整后](../qa/history/5-after.jpg) |
| 落坡后远处地势太低 | 提高下一道脊线和支脊，重新摆放海蚀柱，微调谷雾与上坡时的视角 | [调整前](../qa/history/6-before.jpg) · [调整后](../qa/history/6-after.jpg) |

调整手臂负重后，方屏 16 个采样点的夹座高度中位为 ${frac(med(pitch,'y'))}，两握点水平间距中位为 ${frac(med(pitch,'span'))}。采用 24 Hz 采样，4.292 和 6.000 秒两手连线的角度分别为 ${fixed(pitch[3].tilt,1)}°、${fixed(pitch[4].tilt,1)}°。落地先压缩前叉，随后手臂伸展。11.125 秒夹座位置约在距画面顶部 ${frac(pitch[12].y,1)}。不同刷新率的插值会略有差异。

## 路线与整程操作

从海拔 ${fixed(ground(0),1)} 米到 ${fixed(ground(FINISH),1)} 米。三维中心线长 ${fixed(LENGTH,1)} 米，净下降 ${fixed(ground(0)-ground(FINISH),1)} 米。表内数值按中心线里程换算并四舍五入。源码中的 s 是水平纵深，终点为 ${FINISH}，与实际里程有差别。

${courseTable}

共 ${rockData.length} 处可碰撞岩石。擦碰减速并加 1 秒，漏门加 2 秒，滑出悬崖加 3 秒并复位。每次通过旗门提速，金牌要求 90 秒以内、10 门全过且零罚时。

${trials}

- [连续摔车试验](../tests/consistency.test.mjs)通过控制输入在 10 道门之后各滑出一次悬崖，摔车中途暂停，再恢复到终点。10 门都算通过，复位 10 次，罚时共 30 秒，过门没有重复加速。另用同一组转向、刹车和踩踏输入，分别以 120 Hz 和不均匀时间步推进，核对位置、速度、碰撞、旗门、计时和全部事件。此项在模拟层运行。
- [键盘截图测试](../qa/perf/play.json)和[键盘性能测试](../qa/perf/gold.json)根据车辆状态计算方向，Playwright 在浏览器内发出 W、A、D。两者均走正式输入处理、物理、碰撞和计时，发键时刻受系统调度影响。这些是自动驾驶验证，不能代替真人难度测试。
- [鼠标](../qa/perf/mouse-lap.json)使用中键踩踏、左键横拖。[触控](../qa/perf/touch-lap.json)用两路同时按下的浏览器触点分别转向与踩踏。[无操作滑行](../qa/perf/coast.json)验证辅助循迹也会漏门和碰撞。游戏时钟和录制帧数分开记录。
- [13 次方向修正](../qa/perf/distance.json)用禁网单文件再跑一轮，全程按 W，只看屏幕里程发键。离线计时显示 ${distance.time}，十门全过、零罚时。另做 ${int(sensitivity.varied.reduce((n,a)=>n+a.size,0))} 趟输入时机偏差模拟，见[金牌走线与容错试验](RIDING.md)。
- [离线实测](../qa/perf/portable.json)使用禁网的独立浏览器配置文件直接打开单文件，无测试参数。全程 HTTP 请求 ${offline.requests.length} 个。刷新后读取 ${offline.restored.splits.length} 个分段，再过第一门显示「${offline.comparison.trim()}」。只按 W 的碰撞数另经[同输入物理模拟](../qa/perf/simulate.txt)核对。

### 骑行中的输入响应

断网打开单文件，启用只读观测所需的 qa 接口。键盘与鼠标用 1920 × 1080，触屏模拟用 844 × 390 视口。三种输入一共记录 ${responsiveness.tests.reduce((n,t)=>n+t.rows.length,0)} 次[实际页面事件和物理状态变化](../qa/perf/response.json)。每种输入连续测三轮起步路段，左右交替转向，起跳前确认车轮已着地。

${responses}

${responsiveness.tests.map(t=>devicesForInput[t.mode]+'的 '+t.rows.length+' 次动作中，首次观测回调已有变化的共 '+t.rows.filter(a=>a.first===1).length+' 次，总体中位等待为 '+fixed(t.onset.median,1)+' ms。').join('')}

计时从页面捕获按键按下、踏板或触屏跳跃按下、拖动转向的第一次有效移动、鼠标点击起跳的抬起事件开始。起步与重赛按钮不计入。监听器在动画回调中读取 120 Hz 模拟状态，转向、踩踏或刹车沿输入方向变化超过 0.02 记作开始，持续按住直到该通道达到 0.5。起跳取跳跃次数递增的时刻。这里只能得到事件到可观察状态变化的时间，不含鼠标、键盘和手机的硬件输入延时，也无法测量显示器实际出光时间。

## 实时性能

测试机为 Apple M3 Pro、18 GB 统一内存、macOS 15.8.3。Playwright 驱动无头 Chrome ${kbd.browser}，WebGL 渲染器报告为 ${race.renderer}。真实时间运行，保留游戏界面与声音。采集浏览器 requestAnimationFrame 回调间隔，无法测到显示器实际出光时间或输入至显示延迟。每组单独启动测试页，性能测试与录像分开执行。

### 完整路线

${table(speedHeader,longRows)}

含开头 2 秒。平均 FPS 为间隔数除以间隔总秒数。P95 / P99 使用排序后向上取整的分位位置。最慢 1% FPS 用 1000 除以最慢 1% 帧间隔的均值（毫秒）。最长间隔和超过 25 ms 的数量用于发现局部卡顿。一次长间隔可跨多个显示刷新周期。

- [1080p 键盘全程](../qa/perf/gold-race-frames.json)的三个最长间隔位于 ${await topRows('gold-race')}。
- [自动画质滑行](../qa/perf/coast-long-frames.json)的三个最长间隔位于 ${await topRows('coast-long')}。

### 重跑和局部停顿

${repeats}

同一构建、固定 1920 × 1080 高画质，按 gold、cross、endurance 的顺序跑了三次。此前的版本在 26 至 28 秒出现了较长停顿，因此保留这一观察窗口，按每帧末端的浏览器时间筛选。每轮的自动转向和调度时机都有细微差异，时间和里程只能近似对齐。原始帧数据包含逐帧的绘制批次、三角形数和纵深位置。

在[v60 第一次竞速](../qa/perf/v60-gold-race-frames.json)中，约 626 米处有一个 99.9 ms 的间隔。页面也报告了一个 99 ms 长任务，计时原点不同。对比同版的[首次复测](../qa/perf/v60-cross-race-frames.json)和[二次复测](../qa/perf/v60-endurance-race-frames.json)，625–650 米三个最大值依次为 ${stageTimes}。${followup}现有数据不足以把停顿归因于特定模型或着色器。

[v61](../qa/perf/v61-gold.json) 三趟全程的平均帧率为 ${priorRides.fps} FPS。v60 与 v61 同用[原赛道里程](../qa/perf/v61-distances.json)分段。新赛道改变了坡形，每个 25 米区间的世界坐标略有变化，不能据此孤立判断单个物件的耗时。交付版本 625–650 米段的最长间隔为 ${viewNow.map(z=>fixed(z.max,1)).join("、")} ms。成品 Review.html 的「帧率」可以按每 25 米逐段核对，包含全部 ${int(v.races.reduce((n,r)=>n+r.all.frames,0))} 个间隔。

### 地形与碎石的开销

分批处理前的三次 1080p 高画质全程，最长回调间隔分别为 ${preSplitRuns.map(r=>r.all.max).join('、')} ms。保留[首轮](../qa/perf/v63-gold.json)、[复测](../qa/perf/v63-cross.json)和[第三次](../qa/perf/v63-endurance.json)的记录。复测的长间隔促使我们把精细地形和岩块生成分散到前面的帧，密度与细节等级不变。

对新旧版各增加 3 次带计时的诊断。岩块模块每次调用超过 8 ms 的次数合计由 ${over8(drawDiagnostics[0])} 变为 ${over8(drawDiagnostics[1])}。两版每趟的最大耗时分别为 ${drawDiagnostics[0].map(longestUpdate).join('、')} ms 与 ${drawDiagnostics[1].map(longestUpdate).join('、')} ms。分档几何验证和 ${shapeProof.reduce((n,r)=>n+r.stats.samples,0)} 对截图逐字节一致。详见[分批处理与实测](STREAMING.md)。旧版部分测试期间另有渲染任务运行。系统负载、浏览器和内存管理都会影响耗时，未将帧率差全部归因于这次调整。

### 低电量时的一次完整比赛（v63）

单列引入分批生成之前 v63 的一次不同供电状态实测。Mac 当时使用电池，跑完后系统报告剩余 12%。[单独一趟全程](../qa/perf/battery.json)为 1920 × 1080 高画质，${int(batteryFrames.length)} 个[回调间隔](../qa/perf/battery-race-frames.json)在 ${Math.min(...batteryFrames.map(r=>r[1]))} 至 ${battery.all.max} ms，平均 ${fixed(battery.all.fps)} FPS。骑行 ${fixed(battery.final.elapsed,3)} 秒，10 门全过，零罚时。随后完成的[1536 × 900 短测](../qa/perf/battery-short.json)为 ${fixed(batteryShort.all.fps)} FPS。这轮电池供电测试只取一趟整程和一组短测。

同一台电脑、相同的无头 Chrome 配置在稍后的[空白页](../qa/perf/battery-refresh.json)上测得 ${blank.intervals.length} 个间隔，范围 ${blank.min} 至 ${blank.max} ms，平均 ${fixed(blank.fps)} FPS。接电后复查[同一空白页](../qa/perf/refresh.json)，共 ${line.intervals.length} 个回调间隔，范围 ${line.min} 至 ${line.max} ms，平均 ${fixed(line.fps)} FPS。空白页没有渲染游戏或调用 WebGL。浏览器当时的送帧频率已经较低，这组结果不足以断定是电池、显示器刷新策略或浏览器自身节能机制中的哪一项所致，不并入三趟基准。

### 起步响应与声音

整程帧率从比赛开始算起，容易漏掉按下出发键时的等待。接电后交替测试[改动前](../qa/perf/v62-ac-cold.json)与[交付版](../qa/perf/cold.json)，每格取 3 次的中位数。每种输入均按旧、新两版成对测试，第二轮交换顺序。各试验单独启动 Chrome 进程，使用全新浏览器配置，断网打开正式单文件。W 键视口为 1440 × 900，触屏模拟为 844 × 390。两版均未清理系统缓存。

${firstKey}

首个音频上下文原先在输入处理程序里建立，构建耗时 ${Math.min(...previousStarts.map(r=>r.constructorMs))} 至 ${Math.max(...previousStarts.map(r=>r.constructorMs))} ms。交付版把这部分工作和 19 段音效的合成安排在起点加载期间，按下出发键后等待缩短。起点就绪耗时的中位数变化量为键盘 ${initialDelays[0]} ms、触屏 ${initialDelays[1]} ms，正数代表就绪变慢。两版还存在地形分批计算等差异，测量时后台负载未固定。就绪包含页面自动化轮询耗时。起点可见后再过约 280 ms 触发按键或点击。表内各列独立计时，起算点为页面捕获 keydown 或 click，声音用 Web Audio 的连接与 resume 回调为准，画面用后两次 requestAnimationFrame 回调为准。未测量触屏按下到 click 的延时、屏幕出光时间与扬声器出声时间。

此前 v63 的[六个新进程](../qa/perf/v63-cold.json)和[八个独立页面](../qa/perf/v63-activation.json)也验证了声音准备的效果。

[交付版同进程复查](../qa/perf/activation.json)在 8 个独立页面交替使用键盘、触屏和静音。第一次按 W 到下次回调由[旧版](../qa/perf/v62-ac-activation.json)的 ${(await perf('v62-ac-activation'))[0].next} ms 降至 ${mixedStarts[0].next} ms。[两种浏览器的声音检查](../qa/perf/audio-prep.json)分别覆盖正常出发、先前已静音、首次构造报错、无音频接口。起点均未连接输出或启动播放节点。6 次可用音频的骑行在出发或解除静音后，瞬时波形均方根为 ${Math.min(...audibleLevels)} 至 ${Math.max(...audibleLevels)}，用来确认恢复输出。两次缺少接口的试验也都正常前进。

### 开场和花坡复测

三趟竞速中共 ${v.races.reduce((sum,r)=>sum+r.all.over25,0)} 个帧间隔超过 25 ms。${stallNotes}浏览器在这三趟记录到 ${taskCount} 个主线程长任务。v62 的[第一趟](../qa/perf/v62-gold-race-frames.json)、[第二趟](../qa/perf/v62-cross-race-frames.json)和[第三趟](../qa/perf/v62-endurance-race-frames.json)在最初 25 米和 50–75 米各有两次超过 25 ms。另用 1920 × 1080 视口做两组出发测试，检查开场及这两个区间能否稳定复现。

交付版第一趟竞速的前 2 秒共有 ${opening.length} 个间隔，最长 ${earlyMiss[1]} ms，发生在回调时间约 ${fixed(earlyMiss[0]*.001,3)} 秒、里程 ${fixed(metres(earlyMiss[2]),1)} 米处。浏览器当趟的长任务时长为 ${race.stallEvents.map(v=>v[1]+' ms').join('、')||'无记录'}。回调和长任务的计时起点不同。下表另外用 8 个新 Chrome 进程逐次加载，记录 W 键出发后约 5.8 秒。

${coldRows}

[新进程原始记录](../qa/perf/launches-cold.json)中前两秒最长 ${coldPeak} ms，8 次中有 ${freshCount(25)} 次超过 25 ms，${freshCount(50)} 次超过 50 ms。${coldSkips.length?'全段超过 25 ms 的样本包括'+coldSkips.slice(0,4).join('、')+'。':''}表内间隔以结束时刻归到各窗口，不包含触发出发事件到第一帧的等待时间。下表复用一个浏览器进程，每轮使用不同页面和存储空间。

${launchTable}

[逐帧和窗口记录](../qa/perf/launches.json)中宽屏固定高画质，按 W 出发，计约 5.8 秒。方屏为自动选出的高画质，按 Enter 出发再按 H，渲染 1080 × 1080，计约 15.1 秒。都包含开始送帧的前两秒。每次重新打开页面，未清空驱动、文件系统或系统缓存。就绪时长含自动化轮询延迟。每帧的位置取自该次回调时最近完成的绘制，成本可能发生在更早的提交中。

### 额外启动诊断

另有 10 个成功打开页面的独立 Chrome 进程，在 1920 × 1080 视口禁网打开正式离线版，不启用游戏的 qa 入口。按 W 出发，记录约 4.3 秒。[启动时序](../qa/perf/opening-trace.json)包含每次浏览器给出的回调时间戳、实际观察时间和慢帧附近的事件。仅筛选对应页面渲染器主线程上时长至少 0.3 ms、起始时间位于按键和末帧标记之间的完整事件。按键发生前已开始的任务不会计入，任务内部稍后开始的脚本仍会记录。下表的三类事件可能彼此嵌套，各列最长值也可能来自不同时刻，不能叠加。

${taskRows}

${traced.filter(s=>s.peak>25).length} 个诊断进程出现超过 25 ms 的间隔。记录详细事件会影响启动开销，本组不能与无跟踪的结果直接合并。第 3 次完成后，有一次 Chrome 进程在打开页面前没有响应，终止该临时进程后从第 4 次继续。未完成启动的进程没有页面帧数据。最后几次诊断期间有其他渲染任务同时占用 CPU。前述比赛和短测没有启用这一跟踪，无法由本次事件确定前面慢帧的原因。

### 不同刷新率下的镜头运动

${placement}

[送帧间距检查](../qa/perf/cadence.json)在前 6 秒自然滑行时，以画面纵深变化除以帧间隔，再取相邻两次所得速度差的绝对值，单位为 m/s。它会同时计入坡度和车速变化。原始列使用最近一次完整的物理步，平滑列取显示时刻的插值。119.88 Hz 在前 6 秒的 P95 和最大值按四位小数计都与原始值相同，未通过最初的严格减小判断。59.94 Hz 在这段的 P95 还略高。6 秒时这两种频率相对于最近的整数倍物理步只多出 0.72 个物理步，尚未第一次跨过整步边界。

保留以上结果，另把全部 13 种频率延长到 17 秒，覆盖约 8.33 和 16.67 秒两次跨步。使用独立的 120 Hz 自然滑行位置表，在相邻位置间按目标时刻线性插值，逐帧验证纵深坐标。在 24、30、60 和 120 Hz，显示采样与原物理步一致。在其余九种频率，17 秒全段的 P95 和最大值都降低。再用以下四种指定时钟在实际 WebGL 游戏中分别渲染 17 秒，记录相机、首跳、落地和 WebGL 状态。相机纵深与位置表的最大绝对差都小于 0.0000001 米。这个精度只说明两种数值计算一致，不能代表场景尺度的现实精度。表中 P95 和最大值均为相邻纵深速度之差，单位 m/s。指定时钟不代表设备实际显示帧率。

${cadenceLong}

交付版本在同一构建下按录像的时刻、输入和分辨率重新渲染[24 fps 方屏](../qa/perf/smooth-square.json)和 [60 fps 全程](../qa/perf/smooth-wide.json)。16 张方屏中 ${matching[0].stats.byteEqual} 张、76 张宽屏中 ${matching[1].stats.byteEqual} 张与生成录像时的 JPEG 逐字节一致。这一项检查重放一致性。此前加入显示插值前后，固定整数步的[方屏](../qa/perf/v61-smooth-square.json)和[宽屏](../qa/perf/v61-smooth-wide.json)另有跨版本试验，分别有 ${previousFrames[0].stats.byteEqual} 和 ${previousFrames[1].stats.byteEqual} 张一致。

### 六组短测

${bench}

[短测原始汇总](../qa/perf/publish.json)每组自然滑行 25 秒，表中去掉前 2 秒。DPR 是设备像素比，实际渲染缓冲区受画质像素预算和动态分辨率限制。缓冲区尺寸变化和逐帧明细均在 qa/perf 中。两种手机设置使用 Mac 模拟视口、DPR 和触控，不能据此推算真机帧率、续航或发热。

### 短测复验

${ranges}

[第二轮原始记录](../qa/perf/second.json)与前表设置相同。就绪时间从页面导航开始，到测试脚本读到场景、材质和首帧就绪，取自本机 HTTP 环境，包含初始化和浏览器调度。两轮均关闭本项目的模拟器和诊断页，未控制其他应用的后台负载。个别窗口的波动须与全程记录结合查看。

### 为什么继续优化

${history}

${sections}

- 先将离岛和树冠分块，独立判断每块是否在镜头内，压缩草地阴影需要绘制的范围。再使用硬件双线性深度比较减少方向光阴影的纹理采样。几何裁剪会增加少量绘制调用。[同一批 16 个方屏场景](../qa/perf/integrity-square.json)在改变手臂动作之前，平均每帧提交三角形由 ${int(square.stats.before)} 降至 ${int(square.stats.after)}，等质量 JPEG 解码后 RGB 平均绝对差 ${fixed(square.stats.mae,4)} / 255。
- 早期的[76 个宽屏采样](../qa/perf/integrity.json)对比当时的调整前后画面。每一对遵循相同时间步、输入、里程和渲染大小。包含车把的整幅 RGB 平均绝对差 ${fixed(diff.stats.mae,3)} / 255。为排除大部分手臂改动，另统计[画面顶部 55%](../qa/perf/upper.json)，差值 ${fixed(world.stats.mae,4)} / 255。两项只对比本作版本，包含 JPEG 编码影响。
- 同机读数有波动。早先两轮 1080p 开场短测为 ${fixed(testRuns.find(r=>r.name==='hd').stats.fps)} 和 ${fixed(shortOld.find(r=>r.name==='hd').stats.fps)} FPS。连续跑完的多趟 1536 × 900 自动滑行依次为 ${[long1,long2,long3,priorCoast,coast].map(r=>fixed(r.all.fps)).join('、')} FPS。其中一次开头出现 ${long2.all.max} ms 间隔。[前一轮均衡档短测](../qa/perf/v58-publish.json)记录到 ${burst.stats.max} ms，复测同档最长 ${runs.find(r=>r.name==='balanced').stats.max} ms。未单独定位每次停顿成因，不能把跨轮差值完全归于某一项优化。
- 自动模式每约 1.9 秒评估一次，低于 53.5 FPS 才下调。线性分辨率最低 68%，满足冷却和连续四个高于 59 FPS 的窗口后恢复。[主动限速验证](../qa/perf/fallback.json)记录到比例 ${[...new Set(ldr.map(s=>frac(s.scale,1)))].join(' → ')}。锁定档位不自动降低清晰度。

### 单独的帧成本实验

${gpuTable}

单位为毫秒。[查询数据](../qa/perf/cost.json)来自每档 8 段各 40 帧。CPU 为提交耗时，GPU 为 EXT_disjoint_timer_query_webgl2 的异步耗时，最后一列为连续提交 18 帧再同步读取像素所得的摊销时间。不同实验中驱动排队和同步方式不同，三列不能相加，也不宜按 GPU 查询的倒数推算实时帧率。

${costs}

[同一批场景复测](../qa/perf/expense.json)保留 GPU 查询的单个极端值。[v60 版本](../qa/perf/v60-cost.json)均衡档 320 个查询中位数 ${qtime(baseline.first[2],'median')} ms，最高 ${qtime(baseline.first[2],'max')} ms，拉高了算术平均。[同版本复测](../qa/perf/v60-expense.json)最大为 ${qtime(baseline.last[2],'max')} ms。实时表现请看上面的连续路线。

## 移动端模拟器

${devices}

iPhone 17 Pro 模拟器运行 iOS 26.3 的 Safari。首趟竖屏出发，手动起跳，途中转为横屏。第二趟从结算页重赛，测试轻点画面、摇杆转向和刹车。两趟都到达了 ${int(Math.round(LENGTH))} m 的终点。触摸、布局、画质和抽样检查见[移动端汇总](../qa/perf/mobile.json)和[原始记录](../qa/perf/mobile-ios.json)。画面使用自动模式的${tiers[ios.loaded[0].quality]}档。触控键在 ${panels(ios)} CSS 像素下均在可见范围内，抽样没有发现 WebGL 错误。

第一趟从加载诊断脚本到就绪为 ${fixed(ios.loaded[0].t*.001)} 秒，最长回调间隔为 ${fixed(ios.rides[0].max*.001,3)} 秒。第二趟在同一页面重赛，最长间隔 ${fixed(ios.rides[1].max*.001,3)} 秒。两趟包含屏幕方向、资源预热和其他负载差异，无法单独确定原因。

[Safari 独立短测](../qa/perf/mobile-ios-pedal.json)中，竖屏两次按下踩踏键。第一次按下前各次采样与同版本松手模拟的速度和取整里程一致。在骑行 ${fixed(comparison.elapsed)} 秒时，触控组 ${fixed(comparison.speed*3.6,1)} km/h、${comparison.distance} 米，松手模拟 ${fixed(comparison.controlSpeed*3.6,1)} km/h、约 ${Math.round(comparison.controlDistance)} 米。速度差还会受到两车所在坡面的影响。暂停与恢复均为 ${stopped.distance} 米、${fixed(stopped.elapsed,3)} 秒。这段测试结束于第二次暂停，未计入四趟完赛数据。

Android 16 模拟器运行 Chrome 134，自动选择${tiers[android.loaded[0].quality]}档，保留画布抗锯齿。视口为 ${panels(android)} CSS 像素。首趟测试竖屏起跳、暂停、旋转、转向、踩踏和刹车。手动暂停 ${fixed(touchSystem.pauseSpans[0].ms/1000,3)} 秒，前后里程均为 ${pauseAndroid.distance} 米，两次相邻采样的计时差 ${fixed(Math.abs(pauseAndroid.elapsed-pauseAndroid.resumedElapsed),3)} 秒。第二趟点击再骑一次，全程松手，相比桌面同输入的骑行时间相差 ${fixed(Math.abs(rollSystem.elapsed-coast.final.elapsed),3)} 秒。两趟均从起点滑到终点，抽样 WebGL 错误 ${touchSystem.glErrors+rollSystem.glErrors} 次。

第一趟的最长间隔 ${fixed(largest.timings.max,1)} 毫秒出现在以 ${int(largest.distance)} 米结束的采样窗口内。第二趟骑行途中没有截图操作，最长间隔 ${fixed(rollSystem.max,1)} 毫秒。两趟控制输入、系统负载和方向变化不同，无法据此分离截图开销。将第二趟的 ${relaxed.length} 个状态样本逐个与无输入模拟对照，取相同游戏时刻，取整里程、过门、撞石、罚时、跌落和跳跃次数一致，纵深、横移、离地高度和速度的绝对差均小于百万分之一（米或米/秒）。这项测试验证帧间隔变化时的物理一致性，掉帧仍会让体感变慢。

在四趟实测中，${systemVoices.filter(s=>s.playing>0).length} 趟采样到游戏输出端的 Web Audio 处于运行状态。这些记录来自游戏自己的音频节点，无法验证扬声器的响度。[移动端采样表](MOBILE.md#系统实测数据)给出了各趟次数与结算成绩。

本表 Android 数据采用模拟器的 OpenGL ES 路径。早先的两种图形设置分别遇到空白画面、浏览器图形进程重启与退出。独立的纯色网页也能复现其中一些问题。[移动平台复查](MOBILE.md)同时保留了失败画面、试验条件、受影响里程和数据。未将这些异常试验混入上表。

游戏逻辑每次最多推进 0.24 秒以避免停顿后跨过大段地形。浏览器时长按首次进入骑行到记录完赛的时间差计算，包含其间的停顿和暂停。估算 FPS 用每个采样窗口的间隔数除以窗口帧率，先得到各窗口时长，再以总间隔数除以这些时长之和。窗口跳过单独的首尾间隔，与浏览器时长略有差异。这些结果用来排查卡顿和验证功能，不能用作真机性能基准。另用[两组共 24 个分项窗口](MOBILE.md#android-画面负载对照)检查空闲、清屏、物理、静止重绘和两种分辨率的骑行。降低到四分之一像素的收益不稳定，[实机对照图](../qa/history/android-buffer.jpg)有可见清晰度损失。

## 兼容性与异常恢复

1. [${checks} 项输入及状态检查](../qa/perf/inputs.json)、[${new Set(layout.cases.map(x=>x.id)).size} 种视口下 ${layout.cases.length} 项布局检查](../qa/perf/layouts.json)均通过。覆盖方向、踩踏、刹车、主动起跳、暂停、重置、落崖、画质、音量、方向切换和失焦。不同启动方式见[入口结果](../qa/perf/entries.json)。
2. [浏览器抽检](../qa/perf/platforms.json)中 ${engines} 均完成出发、起跳、落地、暂停。Firefox 提示纹理翻转、深度过滤和顶点属性 0 等兼容性警告。桌面 1080p 整程性能基准使用 Chrome，另测了 iOS 模拟器中的 Safari 与 Android 模拟器中的 Chrome。
3. [模拟释放 WebGL 上下文](../qa/perf/context.json)时计时 ${fmtTime(lost.before)} 秒，恢复时刻 ${fmtTime(lost.restored)} 秒，纵深参数保持 ${fixed(lost.before.s,3)}。暂停画面的 RGB 平均绝对变化 ${fixed(lost.meanAbsChange,5)} / 255。另在屏蔽浮点缓冲后发现[初始化错误 1286](../qa/perf/fallback-before.json)，改用离线预滤的环境图后[重测通过](../qa/perf/fallback.json)。主动阻止 WebGL 初始化的用例会出现预期失败提示，恢复支持后能重试。
4. [音频状态](../qa/art/audio-report.json)检查解锁、暂停、恢复和静音。实时音频采样率 ${int(audio.live.sampleRate)} Hz。[离线混音压力测试](../qa/art/audio-soak.json)共 ${soak.laps.length} 轮、${soak.seconds} 秒，采样率 ${int(soak.sampleRate)} Hz，最高峰值 ${fixed(Math.max(...soak.laps.map(v=>v.peakDb)))} dBFS。未使用原片音轨或配乐。
5. [离线对照页](../qa/perf/review.json)由 Chrome、[WebKit](../qa/perf/review-webkit.json) 和 [Firefox](../qa/perf/review-firefox.json) 在 ${reviews.map(r=>r.width+'×'+r.height).join('、')} 视口分别切换 16 对画面，测试滑动、键盘、定位、轨迹、放大与按里程复查三趟帧时间。均可断网查看，游戏与视频链接需要配套文件。
6. [连续对照检查](../qa/perf/review-motion.json)用两个本地视频的浏览器解码回调核对时间。桌面从头播到尾，浏览器报告两路视频分别向合成器提交了 ${playbackCheck.playback.presented.join(" 和 ")} 帧，包含重定位后的提交。浏览器的 requestVideoFrameCallback 回调中，参考片与实机分别观察到 ${playbackCheck.playback.frames.join(" 和 ")} 个不同帧号。以回调时刻就近配对，帧号绝对差 P95 为 ${playbackCheck.playback.p95} 帧，最大 ${playbackCheck.playback.max} 帧。回调本身可能漏采。早先逐次跳转修正小幅时间差时，参考片的[浏览器帧计数](../qa/perf/review-seek.json)为 ${int(oldPlay.metrics[0].totalVideoFrames)}，配对差 P95 为 ${oldPlay.p95} 帧。现在两路等到有首帧再播放，微调原片速率，偏差较大才跳转。本次参考片总计数 ${int(playbackCheck.playback.metrics[0].totalVideoFrames)}，两路分别有 ${seekCounts.join(' 和 ')} 次 seeking 事件，包括首尾定位。浏览器可重复统计同一段视频的多次解码，计数不代表文件的帧数。三种视口共 ${playbackCheck.views.reduce((n,r)=>n+r.checked.length,0)} 次暂停定位，均核对了两侧媒体时间和目标帧。移走配套录像后仍能切换内嵌静帧。
7. [录像按里程定位](../qa/perf/review-road.json)将三趟性能图的里程与独立录制的整程影片相连。在横竖四种尺寸合计 ${routeCheck.views.reduce((n,r)=>n+r.samples.length,0)} 次暂停定位，使用浏览器实际解码帧的时间戳反查中心线距离。另核对每个视口的播放条均在画面外，滑杆右移一步对应相邻一帧，定位到第 ${int(course.frames-1)} 帧后可重播。录像缺失时保留图表可用。
8. [手机预览服务](../qa/perf/phone.json)在回环端口运行，Chrome 和 WebKit 均用触屏模拟操作出发、起跳、暂停、继续和返回。每页只有一次 HTTP 请求。未使用诊断参数或访问本机以外的地址。未测试路由器对跨设备访问的限制。

### 断网打开单文件并完赛

在同一台 Mac 上依次运行 Playwright 的两个桌面内核。用独立、禁网的浏览器配置直接打开 Cloudbreak.html，1280 × 800，默认自动画质。不开测试参数。全程按住 W，根据屏幕上的里程读数操作 [13 次转向](../tests/turns.mjs)。结算后刷新并松手滑过第一门，暂停，返回起点，再核对本地最佳成绩。两趟均未发起 HTTP 请求，未捕获到页面异常或控制台错误。Firefox 在起点提示声音要等待用户操作，并报告了上文的 WebGL 警告。

${portableTable}

${portableDetails}

从骑行开始至结算按 requestAnimationFrame 的正时间差采样，包含中途截图、读取里程和真实按键的开销。不同内核的时间戳精度、调度及测试时的系统负载有差异。该表用于检查断网骑行的完整性，不能据此推断手机性能或不同浏览器的速度排名。

### 同一页面连续重赛

${durability}

[六趟重赛](../qa/perf/restarts.json)在同一 Chrome 标签页用均衡档绘制 ${int(restart.laps.reduce((n,x)=>n+x.frames,0))} 帧。三种走线分别重复一次，每趟计时、碰撞、旗门与独立物理计算对照。每种走线选 6 个位置，用原始 PNG 读回值比较重复运行的画面。尺度为 0–255。此测试使用固定或预定间隔推进，仅观察同页重赛的稳定性。计数来自 Three.js 和 Chrome，回收后的 JS 堆用量不含全部 GPU 和系统内存，不能据此排除更长时间的内存增长。

## 录像与图片

**带计时界面的实时录屏。** Cloudbreak-live.mp4 在禁网的 Chrome 中直接打开单文件，按 W 与 13 次方向键，成绩 ${live.time}。画幅 ${live.width} × ${live.height}，从按下 W 到冲线后松开相隔 ${fixed(live.realSeconds,3)} 秒。录制时骑行期间的浏览器回调约 ${fixed(live.source.fps)} FPS，标签页抓图约 ${fixed(live.captured.fps)} 帧/秒。录屏会增加负载，这些数字不计入独立性能基准。

以浏览器抓图时间戳排列 ${int(live.frames)} 个 60 fps 输出位置，实际采用 ${int(live.distinctCaptures)} 张来源图像。抓图间隙沿用上一帧，未平滑掉停顿。声音从同页游戏混音器的输出端分流，按录音开始时刻对齐，浏览器录音和编码有缓冲延迟，未验证采样级同步。[按键与时间戳](../qa/perf/live.json)和[解码检查](../qa/perf/live-encoded.json)包含 ${liveEncoded.summary.count} 个采样画面与声音电平。测试只录这一游戏页。

**无界面重放。** 成品目录内，Cloudbreak-ride.mp4 包含 361 帧、1080 × 1080、24 fps，覆盖 0 至 15 秒的取样时刻。[宽屏全程](../qa/perf/course.json)为 ${course.width} × ${course.height}、${course.rate} fps、${int(course.frames)} 帧，视频流长 ${fixed(course.frames/course.rate,3)} 秒，含出发帧。录像用相同游戏渲染器、物理和声音逐帧重放，隐藏计时界面。宽屏每帧做两个物理步，以单独运行的比赛核对位置。视频编码帧率不代表实时表现。

[第一次整程试录](../qa/perf/live-rejected.txt)发现音频比录音窗口短 2186.6 ms，未采用这段素材。当时主机还有其他任务，且游戏在结算后会淡出并挂起声音，无法用原来的单一开始和结束时间戳还原具体原因。重新录制时只要进入结算就松开 W，同时记录音频时钟和挂起事件。

交付录屏共采样 ${int(live.audioClock.clocks.length)} 次 Web Audio 状态。声音流时长减去录音窗口时长为 ${fixed(live.audio.driftMs,1)} ms，减去游戏音频挂起前的录制时长为 ${fixed(live.audio.activeGapMs,1)} ms，减去 Web Audio 上下文推进时长为 ${fixed(live.audio.mixGapMs,1)} ms。运行状态下，墙钟相对音频时钟的差值范围为 ${live.audioClock.delayRange.map(n=>fixed(n,1)).join(' 至 ')} ms，均从开始采集附近算起。保留录得的原始音效节奏，头尾按录制窗口补静音，音画精度仍受浏览器和编码器缓冲影响。

### 逐帧检查宽屏重放

1. **视野。** 每帧对领骑员和自行车的 ${int(coverage.vertices)} 个蒙皮顶点做相机投影，同时记录红色材质的 ${int(coverage.redVertices)} 个顶点。检查了 ${int(coverage.rows.length)} 个位置。[投影记录](../qa/perf/course-coverage.json)中超出画幅或深度范围的帧数为 ${continuity.clipped.length}。前车连人占高 ${frac(continuity.subjectHeight.min)} 至 ${frac(continuity.subjectHeight.max)}，最近的画面边缘距包围盒为所在轴的 ${frac(continuity.margin.min)}。
2. **成片。** 逐帧解码为 960 × 540，在红衣顶点的投影框内检查红色像素。找不到红色的有 ${continuity.missing.length} 帧，最大红色连通块小于 4 像素的有 ${continuity.weak.length} 帧。将全图缩至 160 × 90，灰度标准差低于 4 的近纯色帧有 ${continuity.flat.length} 帧，与前一帧像素完全相同的有 ${continuity.duplicates.length} 帧。相邻帧平均灰度最大变化 ${fixed(continuity.brightnessStep.max)} / 255。相邻帧 RGB 平均绝对差的中位数为 ${fixed(continuity.frameMAE.median)} / 255。
3. **复看。** [逐帧数据](../qa/perf/course-continuity.json)每项选六个位置，至少相隔 35 帧。表内链接给出从编码成片直接抽取的局部检查图。包围盒无法判断被遮挡的部位，红色阈值会受花草、衣物背光和压缩影响。相邻帧差值可提示突变或重复，不能排除细小的草叶、辐条闪烁。

${picks}

复查时，红衣连片面积最小的 6 处有 5 处在第 2 道门附近的临海窄脊。此时前车较远，红衣很小。最靠近画面边缘的时刻是第 552 帧，前车落在车把上方，车轮下缘接近前景。平均灰度变化最大和 RGB 差异最大的两组各 6 处，均距最近的过门时刻不超过 ${fixed(1000*Math.max(...[...continuity.review.brightness,...continuity.review.change].map(n=>Math.min(...course.final.splits.map(s=>Math.abs(n/course.rate-s.time))))),1)} ms。图里能看到橙白旗杆从画面边缘掠过或刚刚离开。相邻帧差最小的样本包括前车远离和腾空段，仍能看到视角在连续改变。

[方屏流信息](../qa/perf/ride-probe.txt) · [全程流信息](../qa/perf/course-probe.txt) · [声音电平](../qa/perf/media.txt)。两段均为 H.264 与 48 kHz 双声道 AAC。经 FFmpeg 从头到尾解码后，按时间戳对应的帧号对照录制时的静帧。[编码复核](../qa/perf/encoded.json)中方屏 16 帧和宽屏 76 帧的 RGB 平均绝对差分别为 ${fixed(movie1.summary.mae)} 和 ${fixed(movie2.summary.mae)} / 255，音频峰值分别为 ${movie1.peak} 与 ${movie2.peak} dBFS。截图包保留 31 张原尺寸 JPEG，含实玩界面、无界面沿途景色、模拟触屏、离线分段、各输入方式的冲线成绩、iOS 和 Android 模拟器的五张系统截屏及三张方屏切换图。
`
await writeFile('docs/VALIDATION.md',report)
console.log('Validation report saved.',summaryOf(race),summaryOf(coast))
