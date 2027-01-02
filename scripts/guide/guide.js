// Packaged inline by tour-guide.mjs. Only generator-owned strings enter
// the interface. URL fragments are resolved against the route index.
const $=id=>document.getElementById(id)
const {worlds,trails}=data
const colors={gate:'#ffae72',jump:'#dcfa76',fork:'#63dfed',bridge:'#e2b196',feed:'#58b1ff',log:'#ff6b56',sprint:'#ffdc57'}
const categories={all:'全部',gate:'旗门',jump:'跳台',fork:'分岔',bridge:'木桥',feed:'补给站',log:'倒木',sprint:'途中冲刺'}
const km=m=>(m/1000).toFixed(2)+' km'
const wrap=i=>(i+trails.length)%trails.length
const link=(route,mode)=>'./Cloudbreak.html?trail='+route.id+'&mode='+mode
let active=-1,filter='all',list=[],point=0
const width=()=>Math.round($('chart').getBoundingClientRect().width)
const height=()=>Math.round($('chart').getBoundingClientRect().height)
const round=n=>Math.round(n*10)/10

function map(){
  const route=trails[active]
  const w=width(),h=height(),pad=9
  const view=$('profile')
  if(!w||!h||!list.length)return
  const xy=([d,e])=>[round(pad+(w-pad*2)*d/route.length),round(h-14-(h-30)*e/route.drop)]
  const path=route.profile.map(xy).map(p=>p.join(',')).join(' ')
  const selected=list[point]
  const [x,y]=xy(selected)
  const contour=`<defs><linearGradient id="shade" x1="0" x2="0" y1="0" y2="1"><stop stop-color="${worlds[route.world].accent}" stop-opacity=".24"/><stop offset="1" stop-color="${worlds[route.world].accent}" stop-opacity=".025"/></linearGradient></defs>
    <polygon points="${pad},${h-4} ${path} ${w-pad},${h-4}" fill="url(#shade)"/>
    <polyline points="${path}" stroke="var(--accent)" stroke-width="2" fill="none"/>`
  const lines=[0,.25,.5,.75,1].map(f=>{
    const y=round(16+(h-30)*f)
    return `<path d="M0 ${y}H${w}" stroke="#cde6e82b" stroke-width="1" stroke-dasharray="3 6"/>`
  }).join('')
  const nodes=list.map(row=>{
    const [x,y]=xy(row)
    return `<circle cx="${x}" cy="${y}" r="${row===selected?5:3.6}" fill="${colors[row[2]]}" stroke="#0c1b21" stroke-width="1.7"/>`
  }).join('')
  view.setAttribute('viewBox',`0 0 ${w} ${h}`)
  view.innerHTML=`${lines}${contour}<path d="M${x} 3V${h-4}" stroke="#fff9" stroke-width="1"/>${nodes}
    <circle cx="${x}" cy="${y}" r="8" stroke="#fff" stroke-width="1.6"/>`
}
function mark(index){
  point=Math.max(0,Math.min(list.length-1,index))
  const [meters,drop,kind,label]=list[point]
  $('prev').disabled=!point
  $('next').disabled=point>=list.length-1
  $('position').value=meters
  $('position').setAttribute('aria-valuetext',meters+' 米，'+label+'，距终点垂直高度 '+drop+' 米')
  $('description').innerHTML=`<strong style="color:${colors[kind]}">${meters} m</strong><span>${label}</span>`
  map()
}
function nearest(d){
  let index=0
  for(let i=1;i<list.length;i++)if(Math.abs(list[i][0]-d)<Math.abs(list[index][0]-d))index=i
  mark(index)
}
function selectFilter(key){
  const d=list[point]?.[0]||0
  filter=key
  const t=trails[active]
  list=t.marks.filter(m=>filter==='all'||m[2]===filter)
  $('position').max=t.length
  for(const btn of $('filters').querySelectorAll('button')){
    btn.setAttribute('aria-pressed',btn.dataset.kind===filter)
    btn.disabled=btn.dataset.kind!=='all'&&!t[btn.dataset.kind]
  }
  nearest(d)
}
function race(e){
  return `<div class="race"><label>${e.n?'生涯 '+e.n:'专项挑战'}</label>
    <strong>${e.name}</strong><small>${e.conditions} · ${e.meters} m</small><p>${e.pass}</p>
    <em><i>二星</i><b>${e.silver} s</b></em><em><i>三星</i><b>${e.gold} s</b></em>
    </div>`
}
function choose(i,fromHistory=false){
  if(i<0||i>=trails.length||active===i)return
  const t=trails[i],world=worlds[t.world]
  const initial=active===-1
  const switched=initial||trails[active].world!==t.world
  active=i
  if(!fromHistory&&location.hash.slice(1)!==t.id&&!initial)location.hash=t.id
  document.title=t.name+' · 四山骑行手册 | 云脊速降'
  document.documentElement.style.setProperty('--accent',world.accent)
  for(const b of $('regions').querySelectorAll('button'))b.setAttribute('aria-pressed',+b.dataset.region===t.world)
  if(switched){
    $('trails').replaceChildren(...trails.filter(item=>item.world===t.world).map(item=>{
      const button=document.createElement('button')
      button.dataset.route=item.id
      button.innerHTML=`<img alt=""><span><b>${item.name}</b><small>${km(item.length)} · ${item.weather}</small></span><svg><use href="#flip"/></svg>`
      button.querySelector('img').src=item.image
      button.addEventListener('click',()=>choose(item.index))
      return button
    }))
  }
  for(const b of $('trails').querySelectorAll('button'))b.setAttribute('aria-pressed',b.dataset.route===t.id)
  $('number').textContent='TRAIL '+t.idText+'　/　'+t.weather
  $('photoTitle').textContent=t.name
  $('scene').src=t.image
  $('scene').alt=world.name+' · '+t.name+'实机截图'
  $('feature').textContent=t.feature
  $('ride').href=link(t,$('mode').value)
  $('style').href=link(t,'style')
  $('stats').innerHTML=[['路线长度',(t.length/1000).toFixed(2),'km'],['净降',t.drop,'m'],['旗门',t.gate],['跳台',t.jump],['分岔',t.fork],['木桥',t.bridge]]
    .map(([label,num,unit])=>`<dl><dt>${label}</dt><dd>${num}${unit?'<small>'+unit+'</small>':''}</dd></dl>`).join('')
  $('start').textContent='起点　+'+t.drop+' m'
  $('end').textContent='终点　'+km(t.length)
  $('surface').textContent='沿线地表　'+t.terrain.join('、')
  const set=t.setup
  document.querySelector('.model').innerHTML=`<strong>${set.model}</strong><b>${set.name}</b>`
  $('parts').innerHTML=set.parts.map(([name,value])=>`<div><span>${name}</span>${value}</div>`).join('')
  $('bars').innerHTML=set.bars.map(([name,num])=>`<div class="barline">${name}<i aria-label="${num}%" style="--p:${num}%"></i></div>`).join('')
  $('tip').textContent=set.summary+set.tip
  $('races').innerHTML=t.races.map(race).join('')
  $('scores').innerHTML=['bronze','silver','gold'].map((k,index)=>`<div><i>${'★'.repeat(index+1)}</i><b>${t.style[k]} 分</b></div>`).join('')
  $('before').querySelector('span').textContent=trails[wrap(active-1)].name
  $('after').querySelector('span').textContent=trails[wrap(active+1)].name
  $('current').textContent=t.idText+' / '+trails.length
  list=[]
  selectFilter('all')
}
function jump(delta){
  choose(wrap(active+delta))
  window.scrollTo({top:0})
  $('photoTitle').focus({preventScroll:true})
}
function goHash(){
  const i=trails.findIndex(t=>t.id===location.hash.slice(1))
  choose(i<0?0:i,true)
}
$('regions').innerHTML=worlds.map((w,i)=>`<button data-region="${i}" style="--tone:${w.accent}"><span>${w.name}</span><small>${w.title}</small></button>`).join('')
for(const button of $('regions').querySelectorAll('button'))button.addEventListener('click',()=>{
  const i=+button.dataset.region
  if(i!==trails[active].world)choose(trails.findIndex(t=>t.world===i))
})
$('filters').innerHTML=Object.entries(categories).map(([kind,label])=>`<button data-kind="${kind}">${colors[kind]?'<i style="background:'+colors[kind]+'"></i>':''}${label}</button>`).join('')
for(const b of $('filters').querySelectorAll('button'))b.addEventListener('click',()=>selectFilter(b.dataset.kind))
$('position').addEventListener('input',e=>nearest(+e.currentTarget.value))
$('position').addEventListener('keydown',e=>{
  const target={ArrowRight:point+1,ArrowUp:point+1,ArrowLeft:point-1,ArrowDown:point-1,Home:0,End:list.length-1}[e.key]
  if(target!=null){e.preventDefault();mark(target)}
})
$('mode').addEventListener('change',()=>{$('ride').href=link(trails[active],$('mode').value)})
$('before').addEventListener('click',()=>jump(-1))
$('after').addEventListener('click',()=>jump(1))
$('prev').addEventListener('click',()=>mark(point-1))
$('next').addEventListener('click',()=>mark(point+1))
$('zoom').addEventListener('click',()=>{
  const image=$('full').querySelector('img')
  image.alt=$('scene').alt
  image.src=$('scene').src
  $('full').showModal()
})
$('learn').addEventListener('click',()=>$('controls').showModal())
for(const d of document.querySelectorAll('dialog')){
  d.querySelector('button').addEventListener('click',()=>d.close())
  d.addEventListener('click',e=>{if(e.target===d||e.target.tagName==='IMG')d.close()})
}
window.addEventListener('hashchange',goHash)
goHash()
new ResizeObserver(()=>map()).observe($('chart'))
