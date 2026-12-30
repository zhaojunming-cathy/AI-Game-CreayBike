// Update only the measured portions. Keep the hand-reviewed platform setup,
// launch instructions, screen observations and historical failures intact.
import {readFile,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {tiers} from './review/notes.mjs'

const load=async name=>JSON.parse(await readFile('qa/perf/'+name+'.json','utf8'))
const input=process.argv[2]||'mobile',dest=process.argv[3]||'docs/MOBILE.md'
const [devices,aa]=await Promise.all([load(input),load('canvas-aa')])
const workloads=await Promise.all(['base','repeat'].map(s=>load('mobile-profile-'+s)))
const labels={ios:'iOS · Safari',android:'Android · Chrome'}
const columns=(...cols)=>'| '+cols.join(' | ')+' |'
const number=n=>n.toLocaleString('en-US')
const lines=[
  '### 系统实测数据','',
  columns('系统浏览器','竖横屏尺寸（CSS 像素）','系统像素比','自动档','首屏就绪 s','布局超界次数'),
  columns('---','---','---:','---','---:','---:'),
]
for(const device of devices){
 const {label,loaded,browser,bounds,issues,rides}=device
 assert.ok(label in labels&&rides.length===2&&loaded.length>=1)
 const sizes=bounds.map(v=>v.view.slice(0,2).join('×')).join('、')
 lines.push(columns(labels[label],sizes,browser[0].view[4],tiers[loaded[0].quality],(loaded[0].t/1000).toFixed(3),issues.length))
}
lines.push('','各趟用时按完整游戏计时与罚时相加，最后截取到百分之一秒。就绪时间从页面内诊断程序加载开始计算。','',
 columns('顺序','游戏计时 s','旗门','撞石','跌落','起跳','罚时 s','结算显示','估算 FPS','最长间隔 ms','声音运行样本 / 总数','WebGL 错误样本'),
 columns('---','---:','---:','---:','---:','---:','---:','---:','---:','---:','---:','---:'))
for(const {label,rides} of devices){
  for(const [i,r] of rides.entries()){
    assert.ok(r.mode==='finish'&&typeof r.result==='string'&&r.audio.samples>0)
    lines.push(columns(labels[label]+' '+(i+1),r.elapsed.toFixed(3),r.cleared+' / 10',r.hits,r.crashes,r.jumps,r.penalty,r.result,r.fps.toFixed(2),r.max.toFixed(1),r.audio.playing+' / '+r.audio.samples,r.glErrors))
  }
}
lines.push('','声音列统计骑行开始至结算的状态样本中，游戏输出节点所在的 Web Audio 上下文处于 running 的次数。包括暂停与旋转的状态变化。它只能验证浏览器音频状态，不能验证实体扬声器的音量或延迟。','')
for(const {label,rides} of devices){
 const r=rides[0]
 for(const [i,span] of r.pauseSpans.entries()){
    lines.push(labels[label]+' 第一趟第 '+(i+1)+' 次暂停持续 '+(span.ms/1000).toFixed(3)+' 秒。暂停与恢复采样的里程分别为 '+span.distance+' 米和 '+span.resumed+' 米，游戏时间分别为 '+span.elapsed.toFixed(3)+' 和 '+span.resumedElapsed.toFixed(3)+' 秒。','')
 }
}
const descriptions={idle:'仅等回调',clear:'清屏',physics:'只算物理和相机',still:'重绘同一位置',ride:'渲染骑行',half:'宽高减半骑行'}
const testRows=workloads.map(log=>{
  const first=log[0],data=log.filter(v=>v.kind==='workload')
  assert.equal(first.kind,'browser')
  assert.equal(first.quality,'low')
  assert.equal(data.length,12)
  assert.equal(log.at(-1).kind,'complete')
  for(const [index,s] of data.entries()){
    assert.ok(s.visible&&!s.lost&&!s.gl&&s.elapsed>=5900)
    assert.deepEqual(s.view,first.viewport.slice(0,2))
    assert.equal(s.round,index+1)
    assert.equal(s.deltas10.length,s.interval.n)
    assert.equal(s.mode,data.at(-1-index).mode)
    assert.ok(Math.abs(s.fps-1000*s.interval.n/s.elapsed)<.01)
  }
  return data
})
lines.push('### Android 画面负载对照','',
  '这两组短测在四趟比赛之后单独运行。使用同一临时设备与省电画质，保留已加载的三维场景。每一列都表示相同任务在不同时间段的两次测量，顺序由日志中的 round 标明。宽高减半指相对该次测试的绘制尺寸再各减一半。','',
  columns('任务','第一组 FPS','第一组最长 ms','第二组 FPS','第二组最长 ms'),
  columns('---','---:','---:','---:','---:'))
for(const [mode,title] of Object.entries(descriptions)){
 const result=testRows.flatMap(data=>{
    const pair=data.filter(r=>r.mode===mode)
    assert.equal(pair.length,2)
    return [pair.map(r=>r.fps.toFixed(2)).join(' / '),pair.map(r=>r.interval.max.toFixed(1)).join(' / ')]
 })
 lines.push(columns(title,...result))
}
const pixels=series=>['ride','half'].map(mode=>series.find(r=>r.mode===mode).size.join('×')).join(' 和 ')
lines.push('','[第一组](../qa/perf/mobile-profile-base.json)绘制尺寸为 '+pixels(testRows[0])+'。[第二组](../qa/perf/mobile-profile-repeat.json)为 '+pixels(testRows[1])+'。第二组把低分辨率移到常规分辨率之前，两组都各自逆序复测。浏览器可用高度有变化。','')
let body=await readFile('docs/MOBILE.md','utf8')
const from=body.indexOf('### 系统实测数据'),to=body.indexOf('[采样汇总]')
const aaFrom=body.indexOf('| 横屏 '),aaTo=body.indexOf('[逐帧结果]')
assert.ok(to>from&&aaFrom>to&&aaTo>aaFrom)
const rows=aa.map(r=>columns((r.kind==='wide'?'横屏 ':'竖屏 ')+r.before.size.map(number).join(' × '),
   r.mae.toFixed(4),r.upper===0?'0':r.upper.toFixed(4),(r.over16*100).toFixed(4)+'%'))
body=body.slice(0,from<0?to:from)+lines.join('\n')+'\n'+body.slice(to,aaFrom)+rows.join('\n')+'\n\n'+body.slice(aaTo)
await writeFile(dest,body)
console.log('Mobile measurements saved to',dest)
