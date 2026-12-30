// Local review only. Read the two videos on the first user gesture. No
// soundtrack is played. The reference does not enter either game bundle.
function motionPair({get,frames,trace,press,pins,show,plot,selected}){
 const ref=get('movieRef'),sim=get('movieGame'),movies=[ref,sim]
 const fps=24,last=trace.length-1
 const state={on:false,frame:0,seek}
 const tools=get('movieTools'),button=get('transport'),sync=get('sync'),message=get('mediaHelp')
 let running=false,ticket=0,raf=0,half=false
 let nextAdjustment=0,allowSeek=0
 const rate=()=>half?.5:1
 const constrain=n=>Math.max(0,Math.min(last,Math.round(n)))
 function stamp(n){
    state.frame=n
    get('step').value=n
    get('counter').textContent='#'+String(n).padStart(3,'0')
    get('stamp').textContent=(n/fps).toFixed(3)+' s'
    get('prev').disabled=n===0
    get('next').disabled=n===last
    for(let i=0;i<frames.length;i++){
       const el=get('moments').children[i],pressed=String(frames[i].n===n)
       if(el.getAttribute('aria-pressed')!==pressed)el.setAttribute('aria-pressed',pressed)
    }
    pins(trace[n])
    sync.textContent=running?'静音跟播　·　'+(half?'0.5×':'1×'):(movies.some(m=>m.seeking||m.readyState<2)?'定位中…':'已暂停　·　← → 逐帧查看')
 }
 function pause(){
    ++ticket
    running=false
    cancelAnimationFrame(raf)
    for(const m of movies){m.pause();if(m.playbackRate!==rate())m.playbackRate=rate()}
    button.textContent='播放'
 }
 function exit(){
    if(!state.on)return
    pause()
    state.on=false
    get('match').classList.remove('movies')
    tools.hidden=true
    get('step').max=frames.length-1
    get('motion').textContent='连续对照'
    press('motion',false)
    const d=frames.map(f=>Math.abs(f.n-state.frame))
    show(d.indexOf(Math.min(...d)))
 }
 function fail(){
    if(!state.on)return
    exit()
    message.textContent='未能播放本机两段 MP4，已回到静帧。请用支持 H.264 的浏览器打开项目里的 deliverables/Review.html，并保留上一级的 reference.mp4 与同目录的 Cloudbreak-ride.mp4。'
    message.hidden=false
 }
 // Seek slightly inside the desired frame to avoid ambiguity at a rounded
 // timestamp boundary, e.g. the original stream's 1/16000 second timebase.
 function align(n){
    for(const m of movies)m.currentTime=(n+.25)/fps
 }
 function seek(target){
    if(!state.on)return
    pause()
    const n=constrain(target)
    align(n)
    stamp(n)
    plot()
 }
 // A hard seek decodes from a preceding keyframe. Repeated hard seeks for
 // one-frame offsets can occupy a decoder for the whole clip. Keep the game
 // clock fixed, ease the reference toward it, and reserve seeks for stalls.
 function adjust(t){
    if(t<nextAdjustment||ref.seeking||sim.seeking||ref.readyState<2||sim.readyState<2)return
    nextAdjustment=t+170
    const delta=sim.currentTime-ref.currentTime,drift=Math.abs(delta)
    const base=rate()
    if(drift>.24&&t>=allowSeek){
       allowSeek=t+1000
       ref.playbackRate=base
       ref.currentTime=sim.currentTime
       return
    }
    const correction=drift<.012?0:Math.max(-.105,Math.min(.105,1.65*delta))
    const desired=base+Math.round(correction*1000)/1000
    if(Math.abs(desired-ref.playbackRate)>.006||(!correction&&ref.playbackRate!==base))ref.playbackRate=desired
 }
 function tick(t){
    if(!running)return
    const n=constrain(Math.floor(sim.currentTime*fps+1e-4))
    if(sim.ended||n===last){seek(last);return}
    if(!ref.ended)adjust(t)
    if(n!==state.frame)stamp(n)
    raf=requestAnimationFrame(tick)
 }
 function play(){
    if(state.frame>=last)seek(0)
    if(!state.on)return
    if(movies.some(m=>m.error)){fail();return}
    running=true
    const now=++ticket
    button.textContent='暂停'
    stamp(state.frame)
    const deadline=performance.now()+1350
    function begin(){
       if(now!==ticket)return
       // Both streams can start on the same frame even if one has a longer GOP.
       if(performance.now()<deadline&&movies.some(m=>m.readyState<2||m.seeking)){
          raf=requestAnimationFrame(begin)
          return
       }
       nextAdjustment=performance.now()+180
       allowSeek=nextAdjustment
       Promise.all(movies.map(m=>m.play())).then(()=>{
          if(now!==ticket)return
          raf=requestAnimationFrame(tick)
       },()=>{if(now===ticket)fail()})
    }
    begin()
 }
 function open(){
    state.on=true
    message.hidden=false
    message.textContent='左右键每次移动一帧。播放时以实机视频为时钟，解码可能暂时错开。暂停后两侧重新定位到同一个帧号，点击下方时间点可直接检查腾空姿态。'
    get('match').classList.add('movies')
    tools.hidden=false
    get('motion').textContent='返回静帧'
    press('motion',true)
    get('step').max=last
    for(const m of movies)m.preload='auto'
    if(!ref.src||ref.error)ref.src='../reference.mp4'
    if(!sim.src||sim.error)sim.src='./Cloudbreak-ride.mp4'
    for(const m of movies){m.muted=true;m.playbackRate=half?.5:1}
    seek(frames[selected()].n)
    play()
 }
 for(const m of movies){
    m.addEventListener('error',fail)
    m.addEventListener('seeked',()=>{if(state.on&&!running)stamp(state.frame)})
    m.addEventListener('loadeddata',()=>{if(state.on&&!running)stamp(state.frame)})
 }
 button.onclick=()=>running?seek(state.frame):play()
 get('rate').onclick=()=>{
    half=!half
    press('rate',half)
    nextAdjustment=performance.now()+240
    for(const m of movies)m.playbackRate=rate()
    stamp(state.frame)
 }
 get('motion').onclick=()=>{if(state.on){message.hidden=true;exit()}else open()}
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&state.on&&running)seek(state.frame)})
 document.addEventListener('keydown',e=>{
    if(!state.on||e.target instanceof HTMLButtonElement||get('zoom').open||get('road').open)return
    if(e.code==='Space'&&!e.repeat){e.preventDefault();button.click()}
 })
 return state
}
