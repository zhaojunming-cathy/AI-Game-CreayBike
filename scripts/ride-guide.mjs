// Scale the course directly from the same longitudinal coordinate and
// elevation functions as the ride. These annotations stay outside the HUD.
import {readFile,writeFile} from 'node:fs/promises'
import {FINISH,LENGTH,JUMPS,ground,metres,SECTIONS} from '../src/world/course.js'
import {gateData} from '../src/sim/race.js'
import {turns} from '../tests/turns.mjs'
import assert from 'node:assert/strict'
const parse=async name=>JSON.parse(await readFile('qa/perf/'+name+'.json'))
const lap=await parse('distance'),simulation=await parse('sparse')
assert.deepEqual(turns,simulation.turns)
assert.ok(lap.steps.length===turns.length&&lap.finish.includes('金牌')&&lap.gates==='10 / 10')
assert.ok(!lap.errors.length&&!lap.requests.length)
const width=1200,height=434,left=78,right=1147,base=332
const x=m=>Math.round(left+(right-left)*m/LENGTH)
const y=h=>Math.round(base-.365*h)
const m=v=>Math.round(metres(v))
const axes='#a9c6cd',white='#f1faf9',gold='#ffc06c',green='#d8fa7c'
const items=[]
const text=(x,y,value,size=15,ink=white,anchor='middle',weight=550)=>items.push('<text x="'+x+'" y="'+y+'" font-size="'+size+'" font-weight="'+weight+'" text-anchor="'+anchor+'" fill="'+ink+'">'+value+'</text>')
const path=(d,stroke,w,attrs='')=>items.push('<path d="'+d+'" stroke="'+stroke+'" stroke-width="'+w+'" '+attrs+' />')
const dot=(x,y,r,c)=>items.push('<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+c+'"/>')
const at=(s)=>x(metres(s))
text(37,45,'风岬线',25,white,'start',800)
text(151,45,(LENGTH/1000).toFixed(3)+' km    /    ↓ '+Math.round(ground(0)-ground(FINISH))+' m',21,green,'start',600)
text(right,43,'橙色编号为旗门　·　绿色菱形为起跳点',16,axes,'end')
for(let h=0;h<=500;h+=100){
  const cy=y(h)
  text(left-15,cy+5,h+' m',13,axes,'end',500)
  path('M'+left+' '+cy+'H'+right,'#28404b',1)
}
for(const [i,[s,label]] of SECTIONS.entries()){
 const start=at(s),end=at(SECTIONS[i+1]?.[0]??FINISH)
 path('M'+start+' 102V'+base,'#39505b',1,'stroke-dasharray="3 5"')
 path('M'+start+' 105H'+(end-3),i%2?'#6a9d99':'#95beb2',3)
 text((start+end)/2,89,label,17,white)
}
const ridge=Array.from({length:FINISH/4+1},(_,i)=>at(i*4)+' '+y(ground(i*4))).join('L')
path('M'+ridge+'V'+base+'H'+left+'Z','none',0,'fill="url(#slope)"')
path('M'+ridge,green,2.5,'stroke-linejoin="round"')
for(const s of JUMPS){
  const cx=at(s),cy=y(ground(s))
  path('M'+cx+' '+(cy-7)+'l7 7 -7 7 -7 -7Z',green,2,'fill="#123b32"')
  text(cx,cy+26,m(s),14,green)
}
for(const [i,g] of gateData.entries()){
  const cx=at(g.s),cy=y(ground(g.s))
  dot(cx,cy,4,gold)
  path('M'+cx+' '+cy+'v-21',gold,2)
  dot(cx,cy-33,13,gold)
  text(cx,cy-28,i+1,14,'#1b2727','middle',750)
  text(cx,cy-54,m(g.s),14,gold)
}
for(const distance of [0,250,500,750,1000,1250,1500,Math.round(LENGTH)]){
 text(x(distance),base+26,distance+' m',14,axes)
}
text(left,402,'旗门位置',16,white,'start')
for(const [i,g] of gateData.entries()){
 const cx=left+135+i*100
 text(cx,402,String(i+1).padStart(2,'0'),15,gold)
 text(cx+33,404,g.u>0?'→':'←',24,white)
}
const svg='<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="风岬线沿途海拔、旗门及起跳点位置" viewBox="0 0 '+width+' '+height+'" width="'+width+'" height="'+height+'"><defs><linearGradient id="slope" x1="0%" y1="0%" x2="0%" y2="100%"><stop stop-color="#599970"/><stop offset="1" stop-color="#17393c"/></linearGradient></defs><rect width="100%" height="100%" fill="#0c1f27"/><g fill="none" font-family="system-ui, sans-serif">'+items.join('\n')+'</g></svg>'
await writeFile('docs/windward.svg',svg)
const cues=[
 '第一门过后，避开左侧挡路石，准备穿过右侧第二门。',
 '向左切回第三门。过门后松开，给弯道留余量。',
 '冲向右侧第四门，然后放松转向。',
 '瀑布前先向左，穿第五门。',
 '再次轻点左侧，绕开右侧岩石。',
 '绕过左侧岩石。下一次右移留到看见第六门再做。',
 '稍往右修正，从第六门中间穿过。',
 '躲开左侧碎石，及时松开。让弯道把车带向左侧第七门。',
 '向右越过左方石块。',
 '向左回正，避开右侧岩石。',
 '马上再向右准备过第八门。',
 '穿过偏左的第九门后向右，绕过左侧岩石。',
 '向左收一点，避开右侧最后一块大石。松开方向，朝第十门冲线。'
]
const table=turns.map(([meters,seconds],i)=>{
 const move=seconds<0?'A　←':'D　→'
 return '| '+meters+' m | '+move+' | '+Math.abs(seconds).toFixed(2)+' s | '+cues[i]+' |'
}).join('\n')
const checks=simulation.varied.map(r=>'| ±'+r.m+' m | ±'+r.ms+' ms | '+r.gold+' / '+r.size+' | '+r.p95.toFixed(2)+' s |').join('\n')
const out=`# 风岬线 · 金牌走线

第一次骑先看红衣骑手的落点。等前车进入旗门，再转向往往来不及，最好提前 15 至 25 米瞄准两根橙色旗杆之间的空隙。高速冲过坡顶会自动起跳，落地以后再大幅换线更稳。偏到草坡时松开方向，利用回正辅助重新找车辙。

![赛道高度与里程图](windward.svg)

上图横向按实际里程排列，纵向为海拔。橙色编号表示旗门，左右箭头表示门心在山脊中线的哪一侧。方向按键还要考虑弯道惯性。第九门在左侧，穿过后却要立刻向右避石。

## 一条可行的路线

从起点直接按住 **W**，全程保持踩踏。第一段不转向，经过约 ${m(gateData[0].s)} 米的第一道门后再动手。下表以屏幕上的米数为准，在对应位置只按一次方向键，随后松开。建议先记前三个长弯，后面的修正绝大多数都很短。若中途减速、碰撞或跳出预定落点，请看路面和旗门重新调整。

| 里程 | 操作 | 大致按住 | 观察点 |
| ---: | :---: | ---: | --- |
${table}

## 如何验证

在禁网的 Chrome 中直接打开单文件游戏，不带测试参数。自动按键脚本只读取画面显示的里程，按 W 和以上 ${turns.length} 次方向键。一次实跑成绩 **${lap.time}，${lap.gates}，零罚时**。具体按键时长和过门成绩见[离线实跑记录](../qa/perf/distance.json)。可用成品截图目录的 23-distance.jpg 对照。

另按 24、30、60、90、120、144 Hz 六种输入更新频率运行相同路线，均能拿到金牌。为检查提前和延后操作能有多少余地，再以 60 Hz 更新输入，分别给每次的起按里程和持续时间加入均匀随机偏差。

| 起按里程变化 | 持续时间变化 | 金牌次数 | 95% 的成绩不超过 |
| ---: | ---: | ---: | ---: |
${checks}

[输入偏差试验](../qa/perf/sparse.json)按同一批固定随机种子重跑，允许控制时机变化。它只测这条走线的容错程度，无法预测实际玩家的金牌率。触控可参考方向与地标，摇杆幅度会影响横移速度。
`
await writeFile('docs/RIDING.md',out)
console.log('Route guide:',lap.time,lap.gates,turns.length,'direction presses')
