// Build a self-contained field guide from the release routes, events and
// gameplay photos. No web server, modules, network fonts or storage required.
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import {join,dirname} from 'node:path'
import {fileURLToPath} from 'node:url'
import sharp from 'sharp'
import {worlds,weatherNames,routes} from '../src/world/routes.js'
import {makeTrail,surfaces} from '../src/world/trail-model.js'
import {career,challenges,styleEvents,trailFor,goal} from '../src/game/events.js'
import {buildBike,parts,handlingBars} from '../src/game/garage.js'
import {itemsFor} from '../src/sim/course-items.js'

const here=dirname(fileURLToPath(import.meta.url))
const root=join(here,'..')
const local=name=>readFile(join(here,'guide',name),'utf8')
const output=process.env.OUTPUT||'deliverables/Tour'
const photos=process.env.PHOTOS||join(output,'screenshots')
const esc=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const pad=n=>String(n).padStart(2,'0')
const notes=[
  ['trail',0,0,0,0,'初见云海只需到终点。第一跳松开转向，落地后先向左穿门，再向右修正。'],
  ['trail',0,0,2,0,'两处橙线先右后左。木桥上回到桥心，等前轮离开木板再加大转向。'],
  ['free',0,2,0,0,'在连续跳台前三四个车身开始压车。起跳前把车头对正，别在空中才想起换线。'],
  ['dh',0,0,1,1,'天色变暗后认准橙旗。抢快线时提前偏到侧边，在两条车辙合拢前回正。'],
  ['trail',2,0,0,0,'林间的第一处分岔紧接着弯道。先看出口，再向左走快线。'],
  ['enduro',0,1,1,2,'三座桥上都要克制急刹。进桥前用联动刹车稳住速度，桥上轻点方向，尽量不碰后刹。'],
  ['jump',2,0,0,0,'短轮距换向快。弯前轻刹，弯心松手，等车头摆过弯再踩踏。'],
  ['enduro',2,0,0,2,'车灯照到反光牌就开始准备。弯后桥头收窄，留在中心线再切向旗门。'],
  ['free',2,0,0,0,'碎石上避开重刹。越过岩台时把目光投向远处，用车头角度贴合落坡。'],
  ['enduro',2,1,0,0,'第一座桥就在起点下方，先稳住方向。想练干净走线，可以先试蓝色外道。'],
  ['free',2,2,0,0,'选花式赛，压车蓄力再在黄箭头处起跳。长跳转体，短跳甩尾，连续换招有加分。'],
  ['dh',2,0,1,1,'四处分岔会连续考验横移。重车收线较慢，别等到分道石前才转向。'],
  ['enduro',3,0,1,2,'在白雪上逐渐制动，滑过蓝冰时松刹。全程赛争取连续通过五道门。'],
  ['trail',3,1,0,2,'接连两处左侧快线前先看反光牌。落在冰面时尽量沿坡向前，避免大幅横移。'],
  ['enduro',3,0,0,2,'两座雪地木桥会收窄可骑范围。夜间先看橙旗，再以灯光确认轮下的冰带。'],
  ['dh',3,1,0,2,'追逐赛把罚时算在内。抢线挤不进橙道时，及时走蓝道能避免撞石和二次减速。']
]

function raceInfo(e) {
  const c=trailFor(e)
  return {name:e.title,kind:e.mode,n:e.order==null?'':pad(e.order+1),
    conditions:weatherNames[e.weather],meters:Math.round(c.LENGTH),
    pass:goal(e,c).description,gold:e.gold,silver:e.limit}
}
function equipment(index) {
  const [id,tires,suspension,wheels,brakes,tip]=notes[index]
  const bike=buildBike(id,{tires,suspension,wheels,brakes})
  return {name:bike.name,model:bike.model,summary:bike.summary,tip,
    bars:handlingBars(bike).map(([name,n])=>[name,Math.round(n*100)]),
    parts:Object.entries(parts).map(([k,item])=>[item.name,item.options[bike.fitted[k]].name])}
}
function terrain(r,t) {
  const sample=s=>[Math.round(t.metres(s)),Math.round(t.baseY(s)-t.baseY(t.FINISH))]
  const profile=Array.from({length:201},(_,i)=>sample(r.length*i/200))
  const marks=[]
  function add(s,kind,label) {
    marks.push([...sample(s),kind,label])
  }
  const dir=side=>side>0?'右':'左'
  const {stations,hurdles,sprints}=itemsFor(t)
  for(const zone of stations)add(zone.s,'feed','补给 · 左水壶 / 中闪电 / 右金币')
  for(const log of hurdles)add(log.s,'log','倒木 · 靠'+dir(-log.side)+'绕行或起跳')
  for(const [i,line] of sprints.entries())add(line.s,'sprint','途中冲刺 '+(i+1)+' · 争取前三')
  for(const g of t.gateData)add(g.s,'gate','第 '+(g.index+1)+' 门 · 靠'+dir(g.u))
  for(const [i,s] of t.JUMPS.entries())add(s,'jump','跳台 '+(i+1)+' · 坡顶')
  for(const f of t.forks)add(f.s,'fork','分岔 · '+dir(f.side)+'侧快线')
  for(const [i,b] of t.bridges.entries())add(b.start,'bridge','木桥 '+(i+1)+' · '+Math.round(t.metres(b.end)-t.metres(b.start))+' m')
  marks.sort((a,b)=>a[0]-b[0])
  const terrain=new Set()
  for(let s=0;s<t.FINISH;s+=2)terrain.add(surfaces[t.surfaceAt(s)].name)
  return {profile,marks,terrain:[...terrain],length:profile.at(-1)[0],drop:profile[0][1],
    gate:t.GATES.length,jump:t.JUMPS.length,fork:t.forks.length,bridge:t.bridges.length,
    feed:stations.length,log:hurdles.length,sprint:sprints.length}
}
async function entry(r,index) {
  const id=pad(index+1)
  const src=join(photos,'trail-'+id+'-'+r.id+'.jpg')
  const jpg=await sharp(src).resize(1520,855).jpeg({quality:88,mozjpeg:true}).toBuffer()
  const t=makeTrail(r)
  const {bronze,silver,gold}=styleEvents[index]
  return {id:r.id,name:r.name,world:r.world,index,idText:id,weather:weatherNames[r.weather],
    feature:r.feature,setup:equipment(index),...terrain(r,t),
    races:[...career,...challenges].filter(e=>e.index===index).map(raceInfo),
    style:{bronze,silver,gold},image:'data:image/jpeg;base64,'+jpg.toString('base64')}
}
const trails=[]
for(const [i,r] of routes.entries())trails.push(await entry(r,i))
const font=async(name,style)=>'data:font/woff2;base64,'+(await readFile(join(root,'node_modules/@fontsource',name,'files',name+'-latin-'+style+'.woff2'))).toString('base64')
const css=(await local('guide.css'))
  .replace('FONT_HEADING',await font('barlow-condensed','800-italic'))
  .replace('FONT_NUMBER',await font('barlow','700-normal'))
const copy=JSON.stringify({worlds,trails}).replaceAll('<','\\u003c')
const licenses=await readFile(join(root,'THIRD_PARTY_LICENSES.txt'),'utf8')
const html=(await local('guide.html')).replace('/*CSS*/',()=>css)
  .replace('/*JS*/',await local('guide.js')).replace('/*DATA*/',()=>copy)
  .replace('<!--LICENSE-->',()=>esc(licenses))
await mkdir(output,{recursive:true})
await writeFile(join(output,'Cloudbreak-Guide.html'),html)
console.log('Field guide',trails.length,'trails,',Buffer.byteLength(html),'bytes')
