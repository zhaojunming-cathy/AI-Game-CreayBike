import {readFile,writeFile,mkdir,copyFile} from 'node:fs/promises'
import {existsSync} from 'node:fs'
import sharp from 'sharp'
import assert from 'node:assert/strict'
import {notes,scenarios,tiers} from './notes.mjs'
import {variation} from '../variability.mjs'
import {LENGTH,ground,metres} from '../../src/world/course.js'
const getJSON=async name=>JSON.parse(await readFile(name,'utf8'))
const perf=key=>getJSON('qa/perf/'+key+'.json')
const src=name=>readFile('scripts/review/'+name,'utf8')
const inline=async (name,type='image/jpeg')=>'data:'+type+';base64,'+(await readFile(name)).toString('base64')
const shot=label=>'qa/shots/'+label+'.jpg'
const toJpg=async (path,w=1280,quality=95)=>{
 const file=await sharp(path).resize({width:w,withoutEnlargement:true}).jpeg({quality}).toBuffer()
 return 'data:image/jpeg;base64,'+file.toString('base64')
}
await mkdir('deliverables/screenshots',{recursive:true})
const [poses,trace,play,short,all,keys,layout,rig,visibility,portable,context,platforms]=await Promise.all([
 getJSON('qa/shots/final-poses.json'),perf('trace'),perf('play'),perf('publish'),perf('coast'),
 perf('inputs'),perf('layouts'),getJSON('qa/art/rider-validation.json'),perf('visibility'),perf('portable'),perf('context'),perf('platforms')
])
const frames=[]
assert.equal(poses.length,notes.length)
assert.ok(trace.samples.length===361&&trace.referenceCount===361&&trace.gameCount===361)
for(const [i,f] of poses.entries()){
 const {n,speed,actorBox,air}=f
 const reference=await inline('analysis/reference/shot-'+String(i+1).padStart(2,'0')+'.png','image/png')
 frames.push({n,speed,box:actorBox.height,air,reference,game:await inline(shot('final-'+n)),title:notes[i][0],note:notes[i][1]})
}
const iterations=[]
// Historic crops are kept as pairs in the source package for local rebuilds.
await mkdir('qa/history',{recursive:true})
const beforeAfter=[
 ['10-0','final-0','脊线纵深','拉长第二次下坡，增强背阴面的层次，把孤立树冠改成贴坡灌丛。'],
 ['10-224','final-224','腾空姿态','改变领骑员的飞行弧线、倾角和收腿时机，缩短车身的拖影。'],
 ['lawn40-118','lawn41-118','草叶接地','相同的地形测试镜头。草根遮蔽按每一株的真实位置写入地面，分块滚动。',[382,408,720,312]],
 ['r49-1145','r50-1145','石拱暗部','相同行进位置。调整拱洞轮廓，加入海面和草地的近似反射光，让背光面能读出岩层。'],
 ['v61-103','final-103','陡坡取景','同样松手滑行 4.292 秒。调整首段横坡和取景，给远处的刀脊留出更完整的轮廓。',[0,24,1080,600]],
 ['v61-302','final-302','落坡后的视野','同样滑行 12.583 秒。拉高第二座山脊，收窄视角，降低偏航变化的幅度。',[0,60,1080,600]]
]
for(const [idx,[a,b,title,desc,rect]] of beforeAfter.entries()){
  const stems=[]
  for(const [j,file] of [a,b].entries()){
    const target='qa/history/'+(idx+1)+'-'+(j?'after':'before')+'.jpg'
    if(existsSync(shot(file))){
      let im=sharp(shot(file))
      if(rect)im=im.extract({left:rect[0],top:rect[1],width:rect[2],height:rect[3]})
      else if(idx<2){const {width}=await im.metadata();im=im.extract({left:0,top:Math.round(width*(idx?.11:.05)),width,height:Math.round(width*.55)})}
      await im.resize(625,348,{fit:'cover'}).jpeg({quality:94}).toFile(target)
    }
    stems.push(await inline(target))
  }
  iterations.push({title,desc,old:stems[0],now:stems[1]})
}
const copies=[
 ['final-0','01-crest','花海坡　·　首帧，隐藏界面'],
 ['final-224','02-spin','侧身腾空　·　9.333 秒'],
 ['play-1','03-start','键盘骑行　·　冲出花丛'],
 ['play-290','04-gate','鹰脊　·　接近第一道旗门'],
 ['play-754','05-whip','白瀑湾前　·　侧倾飞跃'],
 ['play-1150','06-arch','双岩岬　·　穿越岩拱'],
 ['play-1352','07-cutback','回摆　·　第五处腾空'],
 ['play-1562','08-approach','逐浪崖　·　最后一道旗门'],
 ['inputs-phone-input','09-touch','触屏模拟　·　转向与踩踏'],
 ['play-finish','10-finish','键盘完赛　·　十门全过'],
 ['inputs-ready','11-ready','出发界面'],
 ['portable-split','12-split','离线版　·　与个人纪录比较'],
 ['course-1','13-panorama','起坡　·　宽屏无界面'],
 ['course-158','14-flight','山脊腾空　·　宽屏无界面'],
 ['course-215','15-ridge','双瀑　·　宽屏无界面'],
 ['course-1145','16-flowers','花海石拱　·　宽屏无界面'],
 ['course-1354','17-bay','海湾　·　宽屏无界面'],
 ['course-1585','18-checkered','冲线　·　宽屏无界面'],
 ['touch-lap-155','19-mobile','横屏双指操作　·　首跳'],
 ['touch-lap-finish','20-touchfinish','触控模拟　·　十门全过'],
 ['mouse-lap-finish','21-mousefinish','鼠标操作　·　十门全过'],
 ['gold-finish','22-fullhd','1080p 高画质　·　正式性能测试冲线'],
 ['distance-finish','23-distance','离线挑战　·　13 次转向，金牌完赛'],
 ['safari-full','24-safari','iOS 模拟器　·　Safari 横屏滑行'],
 ['safari-ride','25-safarifinish','iOS 模拟器　·　Safari 第二次冲线'],
 ['android-portraitride','26-android','Android 模拟器　·　Chrome 竖屏出发'],
 ['android-twin','27-androidwide','Android 模拟器　·　Chrome 横屏滑行'],
 ['android-finished','28-androidfinish','Android 模拟器　·　Chrome 触控完赛'],
 ['square-1','29-square','横向窗口　·　1∶1 方屏模式'],
 ['square-webkit-tall','30-portrait','WebKit 模拟触控　·　方屏模式'],
 ['square-chrome-wide','31-landscape','Chrome 模拟触控　·　方屏模式']
]
// Mobile screenshots are captured outside Playwright on disposable devices.
const external=/^(?:safari-|android-)/
const gallery=[]
for(const [i,[label,id,title]] of copies.entries()){
 if(!external.test(label)||existsSync(shot(label)))await copyFile(shot(label),'deliverables/screenshots/'+id+'.jpg')
 if(i>=2&&i<10)gallery.push({title,src:await toJpg(shot(label),1400,92)})
}
const rows=short.map(r=>[
  scenarios[r.name],[...new Set(r.changes.map(c=>c[1].replace('x',' × ')))].join(' → '),r.q==='auto'?'自动 · '+tiers[r.quality]:tiers[r.quality],
  r.stats.fps.toFixed(2),r.stats.p95.toFixed(1),r.stats.onePercentLow.toFixed(2),r.stats.max.toFixed(1)
])
const r=all[0],total=key=>visibility.reduce((n,v)=>n+v[key],0)
assert.ok(r.final.mode==='finish'&&!r.glError)
assert.equal(play.final.cleared,10);assert.equal(play.final.penalty,0)
assert.equal(layout.failures.length,0);assert.ok(!Object.values(keys.checks).includes('FAIL'))
for(const row of [...all,...short])assert.ok(!row.glError&&!row.errors.length&&!row.unhandled.length)
const gold=(await perf('gold'))[0],mouse=await perf('mouse-lap'),touch=await perf('touch-lap')
for(const run of [gold,mouse,touch]){
 assert.ok(run.final.mode==='finish'&&run.final.cleared===10&&run.final.penalty===0)
 assert.equal(run.errors.length,0)
}
assert.ok(!gold.glError&&!gold.unhandled.length)
const sizes=run=>[...new Set(run.changes.map(c=>c[1].replace('x',' × ')))].join(' → ')
const summary=run=>run.all.frames+' 个间隔，平均 '+run.all.fps.toFixed(2)+' FPS，P99 为 '+run.all.p99.toFixed(1)+' 毫秒。'+run.all.over25+' 帧超过 25 毫秒，最大间隔 '+run.all.max.toFixed(1)+' 毫秒。'
const distance=await perf('distance')
assert.ok(distance.medal.includes('金牌')&&!distance.errors.length&&distance.steps.length===13)
const repeated=await variation()
const mobile=await perf('mobile')
const ios=mobile.find(v=>v.label==='ios'),android=mobile.find(v=>v.label==='android')
assert.ok(android.rides.length===2&&android.rides.every(r=>r.mode==='finish'&&!r.glErrors))
assert.ok(ios.rides.length===2&&ios.rides.every(r=>r.mode==='finish'&&!r.glErrors))
// Match by the centre-line distance of each recorded frame. Race timing varies
// with the input sequence and is not an alignment between test and film.
const path=await perf('course-coverage'),full=await perf('course')
assert.ok(path.frames===full.frames&&path.rows.length===path.frames&&path.rate===full.rate)
const metreMarks=path.rows.map(([s])=>Math.round(metres(s)*100))
assert.ok(metreMarks.every((m,i)=>!i||m>metreMarks[i-1]))
const scope=await perf('framing')
assert.ok(scope.length===17&&scope.filter(r=>r.size).every(r=>r.maximum===0))
const stream=await Promise.all(['v63-',''].map(p=>Promise.all([1,2,3].map(i=>perf(p+'pace-'+i)))))
const countSlow=group=>group.reduce((n,r)=>n+r.rows.filter(s=>s[r.columns.indexOf('rocks')]>8).length,0)
const totals=(await Promise.all(['tiles-square','tiles-wide'].map(perf))).map(p=>p.stats.byteEqual)
const boot=await Promise.all(['v62-ac-cold','cold'].map(perf))
const waitFor=mode=>boot.map(series=>series.filter(t=>t.mode===mode).map(t=>t.next).sort((a,b)=>a-b)[1].toFixed(1)).join(' → ')
const onset=(await perf('response')).tests
const devices={keyboard:'键盘',mouse:'鼠标',touch:'模拟触屏'}
const flight=await perf('course-continuity')
const measurements={
  ride:{cm:metreMarks,rate:path.rate},
  rows,zones:repeated.races.map(r=>r.zones),
  run:'路线长 '+(LENGTH/1000).toFixed(3)+' 公里，净下降 '+Math.round(ground(0)-ground(1600))+' 米。自动测试在真实浏览器中发送 W、A、D，未直接改写车速或位置。计时 '+play.final.elapsed.toFixed(3)+' 秒，10 门全过，零罚时。下图来自这次键盘测试及一次模拟触屏检查。',
  bench:'同一台 Apple M3 Pro、18 GB 统一内存、macOS 15.8.3，使用 Playwright 驱动无头 Chrome '+play.browser+'，ANGLE Metal 开启硬件加速。游戏保持计时界面和声音，统计 requestAnimationFrame 回调间隔。',
  long:'高画质键盘竞速 '+sizes(gold)+' 跑了三趟，保留开头 2 秒。三趟均十门全过、零罚时，用时 '+repeated.time+' 秒，平均帧率依次为 '+repeated.races.map(t=>t.all.fps.toFixed(2)).join('、')+' FPS，P95 为 '+repeated.p95+' 毫秒。三趟的最长帧间隔分别为 '+repeated.races.map(t=>t.all.max.toFixed(1)).join('、')+' 毫秒。另用自动画质自然滑行 '+sizes(r)+'，用时 '+r.final.elapsed.toFixed(3)+' 秒。'+summary(r),
  tests:[
    ['三种输入完赛','键盘、鼠标、模拟触屏均跑完了全程，十门全过且没有罚时。鼠标中键加左键拖动用时 '+mouse.final.elapsed.toFixed(3)+' 秒，双指触控模拟用时 '+touch.final.elapsed.toFixed(3)+' 秒。'],
    ['离线金牌路线','禁网后直接打开游戏文件。按住 W，只根据屏幕显示的里程点按 13 次 A 或 D，成绩 '+distance.time+'，零罚时。转向位置和时长见源码包 docs/RIDING.md。'],
    ['输入与界面',Object.keys(keys.checks).length+' 项输入与状态检查，'+new Set(layout.cases.map(a=>a.id)).size+' 种视口，'+layout.cases.length+' 项布局检查。桌面验证了鼠标组合按键，触屏模拟验证了双指操控和旋转屏幕。'],
    ['原片画幅','按 C 在全窗口和方屏之间切换。用 720×720 原生视口、1280×720 横屏和 720×1040 竖屏对比 5 个时刻，画面中心的 720×720 区域逐像素一致。另在禁网 Chrome 与 WebKit 的触屏模拟中验证了旋转与菜单切换。'],
    ['Safari 模拟器','iOS 26.3 模拟器中由触控出发，实测起跳、横竖屏切换、重赛、转向和刹车。另用竖屏单测踩踏、暂停与继续。两趟均到达终点，最长帧间隔分别为 '+ios.rides.map(t=>(t.max/1000).toFixed(2)).join(' 和 ')+' 秒。模拟器表现不能用来估算实体手机性能。'],
    ['Android 模拟器','Android 16 的 Chrome 134 在 OpenGL ES 模拟路径上两趟完赛。触控、旋转和暂停后恢复均有响应。两趟估算均值分别为 '+android.rides.map(t=>t.fps.toFixed(2)).join(' 和 ')+' FPS，最长间隔分别为 '+android.rides.map(t=>Math.round(t.max)).join(' 和 ')+' 毫秒。另两种图形后端曾出现空白画面和浏览器退出。故障截图和复验条件见源码包 docs/MOBILE.md。'],
    ['出发响应','接电后交替用新进程断网打开旧版和交付版。从输入事件到下次动画回调的中位数，按 W 为 '+waitFor('control')+' 毫秒，触屏点击为 '+waitFor('control-tap')+' 毫秒。交付版在起点加载阶段准备音频。未测屏幕出光时间。'],
    ['骑行反馈','在游戏中分别测试踩踏、转向、刹车和起跳。从页面接收事件到观察到物理状态变化的中位数，'+onset.map(t=>devices[t.mode]+' '+t.onset.median.toFixed(1)+' 毫秒').join('，')+'。共 '+onset.reduce((n,t)=>n+t.rows.length,0)+' 个动作，不含屏幕和输入硬件延时。'],
    ['碎石与地形','优化前后各加测三趟，碎石更新超过 8 毫秒的总次数由 '+countSlow(stream[0])+' 变为 '+countSlow(stream[1])+'。方屏 '+totals[0]+' 对和宽屏 '+totals[1]+' 对实机图逐字节相同。测试时后台负载有差异。'],
    ['宽屏全程','逐帧投影领骑员与前车的 '+flight.vertices.toLocaleString('en-US')+' 个蒙皮顶点，共 '+flight.frames.toLocaleString('en-US')+' 帧。超出画面的有 '+flight.clipped.length+' 帧。缩小后与前一帧像素完全相同的有 '+flight.duplicates.length+' 帧。只描述这趟固定走线的录像。'],
    ['引导动作',rig.samples.toLocaleString('en-US')+' 个骨骼姿态，'+rig.jumps+' 个飞跃区间。贴地滚行时，前后轮与解析地表的绝对差 P95 分别为 '+(rig.terrain.front.p95Abs*1000).toFixed(1)+' 和 '+(rig.terrain.rear.p95Abs*1000).toFixed(1)+' 毫米。'],
    ['取景与遮挡',visibility.length+' 种组合共 '+total('frames').toLocaleString('en-US')+' 次领骑员中心投影，出画 '+total('misses')+' 次。'+total('probes').toLocaleString('en-US')+' 组视线与地表抽样，发现遮挡 '+total('obstructed')+' 次。检查范围限于中心点与山脊地表。'],
    ['离线与恢复','单文件断网完赛，HTTP 请求 '+portable.requests.length+' 次。刷新后读取全部 10 个分段。测试浏览器主动释放 WebGL 上下文，暂停时刻 '+context.before.elapsed.toFixed(3)+' 秒，恢复时刻 '+context.restored.elapsed.toFixed(3)+' 秒。'],
    ['兼容性',platforms.filter(v=>['chrome','webkit','firefox'].includes(v.id)).map(v=>({chrome:'Chrome',webkit:'WebKit',firefox:'Firefox'}[v.id])+' '+v.version).join('、')+' 通过启动、跳跃、落地和暂停。Firefox 有纹理翻转、深度过滤和顶点属性 0 的兼容性提醒。']
  ]
}
const dataset={frames,iterations,gallery,measurements,trace:trace.samples.map(t=>[t.n,t.r.x,t.r.y,t.g.x,t.g.y]),stats:trace.regions.at(-1)}
const template=await src('index.html')
const css=(await src('view.css')).replace('__FONT__',await inline('node_modules/@fontsource/barlow-condensed/files/barlow-condensed-latin-800-italic.woff2','font/woff2'))
const app=await src('app.js'),motion=await src('motion.js')
const rights=await readFile('node_modules/@fontsource/barlow-condensed/LICENSE','utf8')
const html=template.replace('/*CSS*/',()=>css).replace('/*APP*/',()=>app).replace('/*MOTION*/',()=>motion).replace('__DATA__',()=>JSON.stringify(dataset).replaceAll('<','\\u003c'))
await writeFile('deliverables/Review.html',html+'\n<!--\n'+rights.replaceAll('--','—')+'\n-->\n')
console.log('Saved Review.html',frames.length,'pairs',iterations.length,'iterations',gallery.length,'game shots,',Math.round(html.length/1048576),'MiB')
