// Rebuild the per-frame observations from the game, plus the paired diagnostics
// from the decoded clips. The source distribution can run this without videos.
import {readFile,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {notes} from './review/notes.mjs'
const data=async file=>JSON.parse(await readFile(file,'utf8'))
const raw=key=>data('qa/perf/'+key+'.json')
const link=(name,id)=>'['+name+'](../qa/perf/'+id+'.json)'
const row=values=>'| '+values.join(' | ')+' |'
const fmt=(v,n=2)=>v.toFixed(n)
const pc=(v,n=1)=>fmt(v*100,n)+'%'
const degrees=v=>fmt(v*180/Math.PI,1)
const doc='docs/REFERENCE.md'
const original=await readFile(doc,'utf8')
const poses=await data('qa/shots/final-poses.json')
assert.equal(poses.length,notes.length)
const table=poses.map((f,i)=>{
 assert.deepEqual(f.size,[1080,1080])
 assert.ok(Math.abs(f.n/24-f.elapsed)<1e-6)
 return row([f.n,fmt(f.n/24,3),degrees(f.camPitch),degrees(f.camRoll),fmt(f.fov,1),pc(f.actorBox.height),fmt(f.air),notes[i][1]])
}).join('\n')
let current=original.replace(/\n\| 0 \| 0\.000 [\s\S]*?\n\n原始投影数据/,'\n'+table+'\n\n原始投影数据')
assert.ok(current.includes(table))
const prev=await raw('v61-image-motion'),now=await raw('image-motion')
const lines=[]
const samples=record=>record.at(-1).bands
const bands=['upper','middle','lower']
const h=['上','中','下']
assert.deepEqual(prev.reference,now.reference)
assert.equal(now.referenceSamples.length,361)
assert.equal(now.gameSamples.length,361)
lines.push('## 画面运动和亮度','',
 '逐张静帧能看清车把与山脊的相对位置，但速度感还取决于画面两侧掠过的细节。以 480 × 480、24 fps 解码参考片和方屏实机，按高度分成三带。每个数值组从左到右分别为参考片、上一个版本、交付版。','',
 row(['画带与 y 像素范围','相邻帧位移中位数（像素）','跟踪点有效率','平均亮度 Y′（0–255）']),
 row(['---','---:','---:','---:']))
for(const [i,band] of bands.entries()){
 const [top,stop]=now.bands[band]
 const triple=[now.reference,prev.game,now.game].map(v=>samples(v)[band])
 const values=f=>triple.map(f).join(' / ')
 lines.push(row([h[i]+'　'+top+'–'+(stop-1),values(t=>fmt(t.px,3)),values(t=>pc(t.valid)),values(t=>fmt(t.y))]))
}
lines.push('',
 '上、中带的位移比之前更接近原片。下带主要能看见路边花草，位移仍偏小。它同时受高速模糊、地形远近、空中镜头中海天所占面积以及特征丢失影响。下带有效点减少时，快速掠过的近物会被低估。这个量不能换算成自行车速度，也不宜把三带合成相似度分数。','',
 '位移采用稀疏金字塔 Lucas–Kanade 光流。每 12 像素设一个候选点，横向只取左侧 36–168 和右侧 312–444 像素，尽量避开前车与底部车把。窗口 21 × 21，要求前后向均成功、回投误差小于 1.5 像素、匹配误差小于 28。每带有效点不足 12 个的帧对不计。先求单个帧对内位移模长的中位数，再取全段中位数。有效率为通过筛选的点占全部候选点的比例。亮度另用画带内的完整中间区域，横向从 24 到 455，两个方向均隔一像素采样。用 0.2126、0.7152、0.0722 对解码后的非线性 RGB 加权，未还原场景物理照度。','',
 link('交付版和参考片','image-motion')+'　·　'+link('旧版和参考片','v61-image-motion')+'　·　[光流与取色程序](../scripts/image-motion.py)','',
 '### 取景方案如何选择','',
 '在旧版基础上，另做了 11 次完整方屏录制，分别调整坡形、长焦取景、偏航平滑、首跳俯仰和光照。表中位置为红衣中心的平均绝对偏差，单位为画宽或画高的百分比。首跳取第 206 至 254 帧。每一行的试验名可打开定位数据，最后一列链接到对应的光流记录。','',
 row(['录制','横向','纵向','首跳横向','首跳纵向','上 / 中 / 下带位移（像素）']),row(['---','---:','---:','---:','---:','---:']))
for(const id of ['v61','saddle','lens','grade','scope','spine','bank','spur','comb','gale','cirrus','reach','交付版']){
 const key=id==='交付版'?'':id+'-'
 const t=key+'trace',m=key+(['v61','交付版'].includes(id)?'image-motion':'motion')
 const record=await raw(t),img=await raw(m)
 const all=record.regions.at(-1),flight=record.regions.find(r=>r.from===206)
 assert.equal(all.n,361)
 assert.equal(flight.n,49)
 assert.deepEqual(img.reference,now.reference)
 lines.push(row([link(id,t),...[all.maeX,all.maeY,flight.maeX,flight.maeY].map(n=>fmt(n)+'%'),link(bands.map(b=>fmt(samples(img.game)[b].px,3)).join(' / '),m)]))
}
lines.push('','较窄视野的 scope 让更多近景从下方掠过，但前车偏离较大。spur 的下带位移更接近原片，首跳位置却偏得更多。最终使用 reach 的地形和取景。开场压低支脊、加宽鞍部，落地后让下一道脊线抬高。松手时降低偏航和横滚的高频摆动，有主动输入时保留车把响应。这样能看清落点和旗门，代价是近景仍不如原片迅疾。滚动构图的试验只改变游戏自己的几何、镜头与灯光。','')
const start=current.indexOf('## 画面运动和亮度')
if(start!==-1)current=current.slice(0,start).trimEnd()+'\n\n'
await writeFile(doc,current.trimEnd()+'\n\n'+lines.join('\n'))
console.log('Reference report',poses.length,'moments,',bands.length,'bands')
