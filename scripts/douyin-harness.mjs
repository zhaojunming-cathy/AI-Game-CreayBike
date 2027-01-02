// A deterministic simulator for the minigame entry. It deliberately has
// no window, URL, DOM, browser audio, fetch, or WebGL implementation.
import assert from 'node:assert/strict'
import vm from 'node:vm'

export async function runGame(bundle,options={}){
  const {width=852,height=393,safeArea,menu,storage=new Map(),appName='Douyin'}=options
  let now=1000,id=0,latest=null,clipboard='',message,restarts=0
  const events={},frames=new Map(),timers=new Map(),log=[],files=new Set()
  const gradient={addColorStop(){}}
  function context(){
    const noop=(...args)=>{
      for(const value of args)if(typeof value==='number')assert.ok(Number.isFinite(value),'invalid canvas coordinate')
    }
    const ctx={createLinearGradient:()=>gradient,createRadialGradient:()=>gradient,
      measureText(value){return {width:[...String(value)].reduce((n,ch)=>n+(/[ -~]/.test(ch)?.57:1),0)*(parseFloat(this.font?.replace('bold ',''))||12)}},
      createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)})}
    return new Proxy(ctx,{get:(o,key)=>o[key]??noop})
  }
  const tt={
    createCanvas:()=>({getContext:type=>type==='2d'?context():null}),
    createImage:()=>({width:1024,height:576,set src(url){files.add(url);this.onload()}}),
    getSystemInfoSync:()=>({platform:'devtools',appName,windowWidth:width,windowHeight:height,pixelRatio:2,safeArea}),
    getMenuButtonBoundingClientRect:()=>menu,
    getStorageSync:k=>storage.get(k)??'',
    setStorageSync:(k,v)=>storage.set(k,v),
    removeStorageSync:k=>storage.delete(k),
    setClipboardData({data,success}){clipboard=data;success({})},
    getClipboardData({success}){success({data:clipboard})},
    showModal(request){message=request},
    loadSubpackage({name,success}){options.onPackage?.(name);success()},
    restartMiniProgramSync(){restarts++},
    inspect(frame){latest=frame}
  }
  for(const name of ['TouchStart','TouchMove','TouchEnd','TouchCancel','Hide','Show','WindowResize',
    'AudioInterruptionBegin','AudioInterruptionEnd','KeyDown','KeyUp','MouseDown','MouseMove','MouseUp','Wheel']){
    tt['on'+name]=callback=>{events[name]=callback}
  }
  vm.runInNewContext(bundle,{
    [options.platform==='wechat'?'wx':'tt']:tt,Date:class extends Date{static now(){return now}},
    requestAnimationFrame:fn=>{frames.set(++id,fn);return id},cancelAnimationFrame:k=>frames.delete(k),
    setTimeout:(fn,ms)=>{timers.set(++id,[now+ms,fn]);return id},clearTimeout:k=>timers.delete(k),
    console:{
      log(){},info(line){if(line.startsWith('[Cloudbreak] '))log.push(JSON.parse(line.slice(13)))},
      warn(...message){throw Error(message.join(' '))},error(...message){throw Error(message.join(' '))}
    }
  },{filename:'game.js',timeout:15000,contextCodeGeneration:{strings:false,wasm:false}})
  async function tick(count=1,ms=50){
    for(let i=0;i<count;i++){
      now+=ms
      for(const [key,[due,task]] of timers)if(due<=now){timers.delete(key);task()}
      const jobs=Array.from(frames.values())
      frames.clear()
      jobs.forEach(fn=>fn(now))
      await new Promise(resolve=>setImmediate(resolve))
    }
  }
  function area(selector){
    const hit=latest.areas.find(a=>a.node.matches(selector))
    assert.ok(hit,'No visible '+selector+' on '+latest.state.page)
    return hit
  }
  function point(selector,fx=.5,fy=.5){
    const a=area(selector)
    return [(a.x+a.w*fx)*latest.layout.scale,(a.y+a.h*fy)*latest.layout.scale]
  }
  function input(type,x,y,identifier=0){
    events['Touch'+type]({changedTouches:[{identifier,clientX:x,clientY:y}]})
  }
  async function tap(x,y){
    input('Start',x,y)
    input('End',x,y)
    await tick(2)
  }
  const click=(selector,fx,fy)=>tap(...point(selector,fx,fy))
  async function scroll(selector,delta){
    const [x,y]=point(selector)
    input('Start',x,y)
    input('Move',x,y-delta)
    input('End',x,y-delta)
    await tick(2)
  }
  // The first onShow is delivered after the host restores the game cache.
  if(options.onLaunch)options.onLaunch(storage)
  if(!options.skipShow)events.Show({})
  await tick(options.skipShow?39:18)
  return {tt,events,frames,storage,files,log,tick,area,point,input,tap,click,scroll,
    get ui(){return latest},get state(){return latest?.state||log.at(-1)},
    get clipboard(){return clipboard},set clipboard(value){clipboard=value},
    get confirmation(){return message},get restarts(){return restarts}}
}
