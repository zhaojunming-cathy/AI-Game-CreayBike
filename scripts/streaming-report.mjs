// Rebuild measured geometry and browser diagnostics without any renderer.
import {readFile,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {tiers} from './review/notes.mjs'
import {metres} from '../src/world/course.js'

const get=async id=>JSON.parse(await readFile('qa/perf/'+id+'.json','utf8'))
const integer=n=>n.toLocaleString('en-US')
const fmt=n=>n.toFixed(2)
const row=(...cols)=>'| '+cols.join(' | ')+' |'
const link=(text,file)=>'['+text+'](../qa/perf/'+file+'.json)'
const header=cols=>[row(...cols),row(...cols.map((_,i)=>i?'---:':'---'))]
const sum=values=>values.reduce((a,b)=>a+b,0)
const key=r=>r.columns.indexOf('rocks')
const updates=r=>r.rows.map(x=>x[key(r)])
const above=(r,n)=>updates(r).filter(v=>v>n).length
const maxCost=r=>Math.max(...updates(r))
const zones=[[600,650],[950,975]]
const [before,after,square,wide,old,base]=await Promise.all(
  ['v63-terrain','terrain','tiles-square','tiles-wide','v63-cross-race-frames','v63-cross'].map(get))
const versions=[{name:'单帧生成',prefix:'v63-',result:before},{name:'提前分批',prefix:'',result:after}]
for(const v of versions){
  v.runs=await Promise.all([1,2,3].map(i=>get(v.prefix+'pace-'+i)))
  for(const run of v.runs){
    assert.ok(run.final.mode==='finish'&&run.final.penalty===0&&run.final.cleared===10&&!run.gl&&!run.errors.length)
    assert.ok(key(run)>=0&&run.rows.every((r,i)=>r.length===run.columns.length&&r.every(Number.isFinite)&&(!i||r[0]>=run.rows[i-1][0])))
    assert.equal(run.metrics.rocks.peak,maxCost(run))
  }
}
const [a,b]=versions
assert.deepEqual(before.geometry,after.geometry)
assert.ok(before.steps===after.steps&&before.cycles.length===3&&after.cycles.length===3)
for(const check of [square,wide])assert.ok(check.stats.samples>0&&check.stats.samples===check.stats.byteEqual)
const worst=old.reduce((a,b)=>a[1]>b[1]?a:b)
const peak=a.runs.reduce((u,v)=>maxCost(u)>maxCost(v)?u:v)
const rid=a.runs.indexOf(peak)+1
const peakIndex=peak.rows.findIndex(r=>r[key(peak)]===maxCost(peak))
const pos=peak.rows[peakIndex],next=peak.rows[peakIndex+1]
const beforeCount=sum(a.runs.map(r=>above(r,8)))
const afterCount=sum(b.runs.map(r=>above(r,8)))
const lines=[
  '# 地形与碎石的逐帧开销','',
  '交付版把岩块和高精度山脊的生成分散到前面的多帧。三次浏览器诊断中，单次碎石更新超过 8 毫秒的次数从 '+beforeCount+' 次变为 '+afterCount+' 次。旧版的 '+integer(square.stats.samples+wide.stats.samples)+' 张截图与调整后逐字节相同。这里的诊断增加了计时开销，常规帧率另见[实测报告](VALIDATION.md)。','',
  '## 如何定位','',
  'v63 的'+link('第二趟竞速','v63-cross')+'平均 '+base[0].all.fps+' FPS，但在约 '+Math.round(metres(worst[2]))+' 米处遇到 '+worst[1]+' ms 的长间隔。在 600–650 米也有 '+old.filter(r=>r[1]>25&&metres(r[2])>=600&&metres(r[2])<650).length+' 次超过 25 ms 的间隔。'+link('原始帧序列','v63-cross-race-frames')+'无法区分代码、驱动等待和后台任务。因此增加了独立的诊断轮次，沿用 W、A、D 键输入，固定 1920 × 1080 高画质。','',
  '其中'+link('调整前第 '+rid+' 次诊断','v63-pace-'+rid)+'在 '+fmt(pos[3])+' 米处，场景更新和绘制提交用时 '+pos[6]+' ms，碎石生成占 '+pos[14]+' ms，世界与车把的渲染和后期提交占 '+pos[17]+' ms。下个回调距本次 '+next[4]+' ms。两次记录属于不同趟次，不能据此断定旧版最长间隔完全由岩块造成。','',
  ...header(['诊断趟次','回调 FPS','碎石 >4 ms','碎石 >8 ms','碎石最长 ms','地形最长 ms','绘制与更新 P99 ms','总长间隔 >25 ms','600–650 m 最长 ms','950–975 m 最长 ms'])
]
for(const v of versions)for(const [i,r] of v.runs.entries()){
  const maxByZone=zones.map(([lo,hi])=>Math.max(...r.rows.filter(p=>p[3]>=lo&&p[3]<hi).map(p=>p[4])))
  lines.push(row(link(v.name+' '+(i+1),v.prefix+'pace-'+(i+1)),fmt(r.fps),above(r,4),above(r,8),maxCost(r),
    Math.max(...r.rows.map(p=>p[8])),r.metrics.scene.p99,r.slow.length,...maxByZone))
}
lines.push('','每一趟打开全新 Chrome 进程，页面内使用 performance.now() 计时。碎石、地形两列测的是整个模块 update 函数的调用时间，可能包含垃圾回收、等待和换出时间。绘制与更新时间从进入 stage.draw 到返回，含同步 API 调用，不包含所有 GPU 工作。表格最后两列为按位置查到的浏览器回调间隔。显示器出光时间未测。测试期间电脑上另有渲染任务，后台负载有变化。诊断也会增加少量开销，不能把所有帧率差异解释为这次优化的收益。','',
  '## 离屏几何测试','',
  '另在 Node.js '+after.node+' 中按高画质单独生成可骑地形和碎石，沿纵深每三分之一米更新一次，共 '+integer(after.steps)+' 个位置。初始化后才开始统计各次更新，不需要创建浏览器或图形设备。','',
  ...header(['测试','初始化 ms','地形峰值 ms','碎石峰值 ms','合计 P99 ms','合计 >4 ms','合计 >8 ms']))
for(const v of versions)for(const [i,r] of v.result.cycles.entries()){
 lines.push(row(link(v.name+' '+(i+1),v.prefix+'terrain'),fmt(r.init),fmt(r.land.max),fmt(r.rocks.max),fmt(r.combined.p99),r.combined.over4,r.combined.over8))
}
lines.push('','## 保真核对','',
 '在连续行进之后增加重赛、后退和跳到另一段等位置变化。核对每次的可见网格名称、顺序、投射与接收阴影标记。每份不同几何单独核对位置、顶点色或地表属性、法线、索引和包围球的 SHA-256。重复创建的同名同精度网格需产生一致的内容。','',
 ...header(['画质','检查位置','不同网格','累计顶点','几何逐项一致','可见顺序一致']))
for(const g of after.geometry){
 lines.push(row(tiers[g.quality],integer(g.frames),g.count,integer(g.verts),'是','是'))
}
lines.push('','保留'+link('方屏的 '+square.stats.samples+' 对实机图记录','tiles-square')+'和'+link('宽屏的 '+wide.stats.samples+' 对实机图记录','tiles-wide')+'。方屏 1080 × 1080 以 24 fps 自然滑行。宽屏 1376 × 774 以 30 fps 骑完全程，覆盖地形切换、旗门、过坡与碎石分块。两组比较的是相同尺寸、输入和取景下的 JPEG 文件。没有降低密度、材质精度、阴影质量或输出分辨率。未取样的视角不能据此保证所有细节完全相同。','')
await writeFile('docs/STREAMING.md',lines.join('\n'))
console.log('Browser rock updates over 8 ms:',beforeCount,afterCount)
