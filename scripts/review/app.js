const data=JSON.parse(document.getElementById('payload').textContent)
document.getElementById('payload').remove()
const get=id=>document.getElementById(id)
const {frames,trace,stats,measurements}=data
const percent=v=>(100*v).toFixed(1)+'%'
const press=(id,on)=>get(id).setAttribute('aria-pressed',String(on))
const pairOn=matchMedia('(min-width:661px)').matches
let current=0,axis='y',mark=false
function mode(wipe){
 get('viewer').classList.toggle('wipe',wipe)
 get('slider').hidden=get('handle').hidden=!wipe
 press('wipe',wipe);press('pair',!wipe)
}
mode(!pairOn)
get('wipe').onclick=()=>mode(true)
get('pair').onclick=()=>mode(false)
get('slider').oninput=e=>get('viewer').style.setProperty('--cut',e.target.value+'%')
const movie=motionPair({
  get,frames,trace,press,pins:(sample)=>pin(sample),show:display,plot,
  selected:()=>current
})
get('target').onclick=()=>{mark=!mark;press('target',mark);pin(trace[movie.on?movie.frame:frames[current].n])}
const ticks=frames.map((frame,i)=>{
 const t=document.createElement('button')
 t.textContent=(frame.n/24).toFixed(2)
 t.setAttribute('aria-label',frame.title+'，第 '+frame.n+' 帧')
 t.onclick=()=>movie.on?movie.seek(frame.n):display(i)
 get('moments').append(t)
 return t
})
get('step').oninput=e=>movie.on?movie.seek(+e.target.value):display(+e.target.value)
function shift(dir){if(movie.on)movie.seek(movie.frame+dir);else display(current+dir)}
get('next').onclick=()=>shift(1)
get('prev').onclick=()=>shift(-1)
document.addEventListener('keydown',e=>{
 if(e.target instanceof HTMLInputElement||get('zoom').open||get('road').open||e.ctrlKey||e.altKey||e.metaKey)return
 if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
    e.preventDefault();shift(e.key==='ArrowRight'?1:-1)
 }
})
function pin(sample){
 document.querySelectorAll('.dot').forEach((el,j)=>{
    el.hidden=!mark||!sample
    if(sample){el.style.left=percent(sample[j*2+1]);el.style.top=percent(sample[j*2+2])}
 })
}
function display(i){
 current=Math.max(0,Math.min(frames.length-1,i))
 const f=frames[current]
 const sample=trace.find(t=>t[0]===f.n)
 get('ref').src=f.reference;get('real').src=f.game
 get('ref').alt=f.title+'，参考视频第 '+f.n+' 帧'
 get('real').alt=f.title+'，游戏实机第 '+f.n+' 帧'
 pin(sample)
 get('prev').disabled=current===0;get('next').disabled=current===frames.length-1
 get('counter').textContent=String(current+1).padStart(2,'0')+' / '+frames.length
 get('step').value=current
 get('stamp').textContent=(f.n/24).toFixed(3)+' s'
 ticks.forEach((el,j)=>el.setAttribute('aria-pressed',String(j===current)))
 get('label').textContent=f.title+'　·　#'+f.n
 get('note').textContent=f.note
 const stats=[['游戏速度',Math.round(f.speed*3.6),' km/h'],['骑手占高',percent(f.box),''],['玩家离地',f.air.toFixed(2),' m']]
 get('fields').innerHTML=stats.map(([k,v,u])=>'<div><dt>'+k+'</dt><dd>'+v+'<small>'+u+'</small></dd></div>').join('')
 plot()
}
function plot(){
 const y=axis==='y',col=y?2:1
 press('yaxis',y);press('xaxis',!y)
 get('axis').textContent=y?'距画面上边缘的比例':'距画面左边缘的比例'
 const w=Math.max(278,get('chart').clientWidth),h=w>530?226:172
 const x=n=>40+(w-55)*n/360, v=t=>12+(h-37)*(t-.18)/.55
 const line=(n,color)=>'<path d="'+trace.map((t,i)=>(i?'L':'M')+x(t[0]).toFixed(2)+','+v(t[n]).toFixed(2)).join('')+'" stroke="'+color+'" fill="none" stroke-width="1.85" stroke-linejoin="round"/>'
 let s='<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="参考与游戏在第 0 秒到第 15 秒的红衣中心轨迹" viewBox="0 0 '+w+' '+h+'" fill="#93adb4" font-family="system-ui" font-size="11">'
 for(const t of [20,30,40,50,60,70])s+='<path stroke="#2d4046" d="M40 '+v(t/100)+'H'+(w-15)+'"/><text x="0" y="'+(v(t/100)+4)+'">'+t+'%</text>'
 for(const t of [0,3,6,9,12,15])s+='<text x="'+x(t*24)+'" y="'+(h-4)+'" text-anchor="middle">'+t+'s</text>'
 const n=movie.on?movie.frame:frames[current].n
 s+='<rect x="'+x(206)+'" y="0" width="'+(x(254)-x(206))+'" height="'+(h-22)+'" fill="#536864" opacity=".2"/>'
 s+=line(col,'#ffb77a')+line(col+2,'#dcfa77')
 s+='<path stroke="#edf4e9" stroke-dasharray="4 3" d="M'+x(n)+' 0V'+(h-24)+'"/>'
 get('chart').innerHTML=s+'</svg>'
 get('traceNote').textContent='361 对画面中，红衣中心的横向平均绝对偏差为画宽的 '+stats.maeX.toFixed(2)+'%，纵向为画高的 '+stats.maeY.toFixed(2)+'%。阴影区标出首跳附近的 49 帧。'
}
get('yaxis').onclick=()=>{axis='y';plot()}
get('xaxis').onclick=()=>{axis='x';plot()}
get('chart').onclick=e=>{
 const u=(e.clientX-get('chart').getBoundingClientRect().left-40)/(get('chart').clientWidth-55)
 const d=frames.map(f=>Math.abs(f.n/360-u))
 if(movie.on)movie.seek(Math.round(u*360));else display(d.indexOf(Math.min(...d)))
}
window.addEventListener('resize',plot)
function enlarge(src,caption){
 get('enlarged').src=src;get('enlarged').alt=caption;get('caption').textContent=caption
 get('zoom').showModal()
}
get('zoom').addEventListener('click',e=>{if(e.target!==get('enlarged'))get('zoom').close()})
for(const f of data.iterations){
 const row=document.createElement('div')
 for(const [label,src] of [['早期',f.old],['改后',f.now]]){
   const figure=document.createElement('figure'),img=document.createElement('img'),cap=document.createElement('figcaption')
   cap.textContent=label;img.src=src;img.alt=f.title+' '+label
   figure.append(img,cap);row.append(figure)
 }
 const text=document.createElement('p')
 text.innerHTML='<b>'+f.title+'</b>'+f.desc
 row.append(text);get('iterations').append(row)
}
for(const f of data.gallery){
 const btn=document.createElement('button'),img=document.createElement('img'),label=document.createElement('span')
 img.src=f.src;img.alt=f.title;label.textContent=f.title
 btn.append(img,label);btn.onclick=()=>enlarge(f.src,f.title)
 get('gallery').append(btn)
}
get('race').textContent=measurements.run
get('bench').textContent=measurements.bench
get('long').textContent=measurements.long
const columns=Array.from(document.querySelectorAll('thead th'),e=>e.textContent)
get('perfRows').innerHTML=measurements.rows.map(values=>'<tr>'+values.map((x,i)=>'<td data-title="'+columns[i]+'">'+x+'</td>').join('')+'</tr>').join('')
const strips=measurements.zones
const at=get('location')
at.max=strips[0].length-1
const labels=['首次','复测 1','复测 2']
const stripsRoot=get('strips')
strips.forEach((samples,n)=>{
 const row=document.createElement('div')
 row.append(Object.assign(document.createElement('span'),{textContent:labels[n]}))
 const cells=document.createElement('div')
 samples.forEach(z=>{
    const item=document.createElement('i')
    item.style.background=z.max>50?'#fc796d':z.max>25?'#ffb77a':'#6db79b'
    item.title=z.start+'–'+z.stop+' m / '+z.max.toFixed(1)+' ms'
    cells.append(item)
 })
 cells.onclick=e=>{
   const idx=Math.floor((e.clientX-cells.getBoundingClientRect().left)/cells.clientWidth*samples.length)
   showZone(idx)
 }
 row.append(cells);stripsRoot.append(row)
})
function showZone(idx){
 at.value=idx
 idx=+at.value
 const {start,stop,name}=strips[0][idx]
 get('zone').textContent=name+'　·　'+start+'–'+stop+' m'
 get('localPerf').innerHTML=strips.map((line,n)=>{
   const sample=line[idx]
   stripsRoot.children[n].lastElementChild.querySelectorAll('i').forEach((s,j)=>s.classList.toggle('chosen',j===idx))
   return '<div><b>'+labels[n]+'</b><strong>'+sample.max.toFixed(1)+' ms</strong><span>'+sample.fps.toFixed(2)+' FPS</span><span>'+sample.over25+' / '+sample.frames+' 帧超过 25 ms</span></div>'
 }).join('')
}
function slowest(){
 const worst=strips.flat().reduce((x,y)=>x.max>=y.max?x:y)
 showZone(worst.start/25)
}
at.oninput=()=>showZone(+at.value)
get('slowest').onclick=slowest
const road=get('road'),fullFilm=get('courseFilm'),take=measurements.ride
const progress=get('roadProgress'),roadPlay=get('roadPlay')
progress.max=take.cm.length-1
let selectedFrame=0
function selectRoad(index){
 if(+at.value!==index)showZone(index)
 get('roadBefore').disabled=index===0
 get('roadAfter').disabled=index===strips[0].length-1
 get('roadTitle').textContent=get('zone').textContent
}
function elapsedFrame(n){
 const total=take.cm.length
 n=Math.min(total-1,Math.max(0,n))
 const label=Math.round(take.cm[n]/100)+' m　·　'+(n/take.rate).toFixed(2)+' s'
 progress.value=n;progress.setAttribute('aria-valuetext',label)
 get('roadNow').textContent=label
 const index=Math.min(strips[0].length-1,Math.floor(take.cm[n]/2500))
 if(index!==+at.value)selectRoad(index)
}
function jumpRoad(offset=0){
 const index=Math.max(0,Math.min(strips[0].length-1,+at.value+offset))
 selectRoad(index)
 const zone=strips[0][index],centimetres=(zone.start+zone.stop)*50
 selectedFrame=take.cm.findIndex(d=>d>=centimetres)
 if(selectedFrame===-1)selectedFrame=take.cm.length-1
 if(selectedFrame&&centimetres-take.cm[selectedFrame-1]<take.cm[selectedFrame]-centimetres)selectedFrame--
 setFrame(selectedFrame)
}
function setFrame(n){
 selectedFrame=n
 fullFilm.pause()
 if(fullFilm.readyState>=1)fullFilm.currentTime=(selectedFrame+.25)/take.rate
 elapsedFrame(selectedFrame)
}
get('viewRoad').onclick=()=>{
 if(movie.on)movie.seek(movie.frame)
 if(!fullFilm.hasAttribute('src')||fullFilm.error){
    fullFilm.hidden=false;get('roadError').hidden=true
    fullFilm.preload='auto';fullFilm.src='./Cloudbreak-course.mp4'
 }
 jumpRoad()
 fullFilm.muted=true
 press('roadAudio',false)
 road.showModal()
}
fullFilm.onloadedmetadata=()=>{
 get('roadTransport').hidden=false
 if(road.open)jumpRoad()
}
function showFilmTime(){
 if(road.open&&!fullFilm.seeking&&fullFilm.readyState>=2){
    elapsedFrame(Math.floor(fullFilm.currentTime*take.rate+1e-4))
 }
}
fullFilm.ontimeupdate=fullFilm.onseeked=showFilmTime
progress.oninput=()=>setFrame(+progress.value)
fullFilm.onplay=()=>{roadPlay.textContent='暂停'}
fullFilm.onpause=()=>{roadPlay.textContent='播放';showFilmTime()}
fullFilm.onclick=roadPlay.onclick=()=>{
 if(fullFilm.paused){
    if(fullFilm.ended||+progress.value===take.cm.length-1)fullFilm.currentTime=0
    fullFilm.play().catch(error=>{
       if(error.name!=='AbortError')get('roadError').hidden=false
    })
 }else fullFilm.pause()
}
get('roadAudio').onclick=()=>{fullFilm.muted=!fullFilm.muted;press('roadAudio',!fullFilm.muted)}
fullFilm.onerror=()=>{get('roadError').hidden=false;get('roadTransport').hidden=true;fullFilm.hidden=true}
get('roadBefore').onclick=()=>jumpRoad(-1)
get('roadAfter').onclick=()=>jumpRoad(1)
get('closeRoad').onclick=()=>road.close()
road.onclose=()=>fullFilm.pause()
road.onclick=e=>{
 if(e.target!==road)return
 const rect=road.getBoundingClientRect()
 if(e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom)road.close()
}
slowest()
get('tests').innerHTML=measurements.tests.map(([k,v])=>'<div><b>'+k+'</b><span>'+v+'</span></div>').join('')
display(0)
