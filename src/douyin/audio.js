import {makeLibrary,rideMix} from '../sim/audio.js'
import {clamp} from '../math.js'

// Each backend provides a voice with a level and a lifetime. The race
// still selects all sounds, rates, cooldowns and delays in rideMix().
function buffers(api){
  const ctx=api.getAudioContext?.()
  if(!ctx?.createBuffer||!ctx.createBufferSource||!ctx.createGain)return
  const bank=makeLibrary(ctx)
  return {mode:'buffers',bank,open(buffer,loop,onEnd){
    const src=ctx.createBufferSource(),amp=ctx.createGain()
    src.buffer=buffer
    src.loop=loop
    src.connect(amp)
    amp.connect(ctx.destination)
    function detach(){
      src.onended=null
      src.disconnect?.()
      amp.disconnect?.()
    }
    if(!loop)src.onended=()=>{detach();onEnd()}
    return {
      set(gain,rate){
        amp.gain.value=clamp(gain*.9)
        if(src.playbackRate)src.playbackRate.value=rate
      },
      start(offset){src.start(0,offset)},
      stop(){src.onended=null;src.stop();detach()}
    }
  }}
}

// Older clients can play the same bank from the package without constructing
// AudioBuffers. Keep one reusable InnerAudioContext per loop or effect.
function clips(api){
  if(!api.createInnerAudioContext)return
  const bank={}
  for(const name of 'breeze cascade tyre slow fast pads grab metal blades impact skid flyby bird crowd pickup start'.split(' '))bank[name]=name
  bank.chips=Array.from({length:6},(_,i)=>'chips'+i)
  const channels=new Map()
  return {mode:'clips',bank,open(key,loop,onEnd,slot){
    const id=loop?slot:key
    if(!channels.has(id)){
      const sound=api.createInnerAudioContext()
      sound.loop=loop
      sound.src='audio/'+key+'.wav'
      const channel={sound}
      sound.onEnded?.(()=>channel.end?.())
      channels.set(id,channel)
    }
    const channel=channels.get(id),{sound}=channel
    if(channel.end){sound.stop();channel.end()}
    channel.end=onEnd
    return {
      set(gain){sound.volume=clamp(gain*.9)},
      start(){sound.play()},
      stop(){channel.end=null;sound.stop()}
    }
  },dispose(){for(const {sound} of channels.values())sound.destroy?.();channels.clear()}}
}

function mixer(backend){
  const clock={get currentTime(){return Date.now()*.001}}
  const loops=new Map(),voices=new Set(),pending=new Set()
  function loop(key,low,high,offset=0){
    const slot=Symbol()
    return (t,gain,rate)=>{
      let voice=loops.get(slot)
      if(gain<.001){
        if(voice){loops.delete(slot);voice.stop()}
      }else if(!voice){
        voice=backend.open(key,true,null,slot)
        loops.set(slot,voice)
        voice.set(gain,rate)
        voice.start(offset)
      }else voice.set(gain,rate)
    }
  }
  function play(key,gain,pan=0,rate=1,delay=0){
    if(gain<.0001||voices.size+pending.size>=32)return
    const start=()=>{
      const voice=backend.open(key,false,()=>voices.delete(voice))
      voices.add(voice)
      voice.set(gain,rate)
      voice.start(0)
    }
    if(!delay)return start()
    const token=setTimeout(()=>{
      pending.delete(token)
      try{start()}catch{} // the host may revoke audio during an interruption
    },delay*1000)
    pending.add(token)
  }
  function release(){
    for(const token of pending)clearTimeout(token)
    pending.clear()
    for(const voice of voices)voice.stop()
    voices.clear()
  }
  function stop(){
    release()
    for(const voice of loops.values())voice.stop()
    loops.clear()
  }
  const cues=rideMix(clock,backend.bank,loop,play,release)
  return {...cues,mode:backend.mode,stop,dispose(){stop();backend.dispose?.()}}
}

export function sounds(api){
  let muted=false,paused=true,output,attempted=false
  function fallback(){
    try{output?.dispose()}catch{}
    output=null
    try{
      const channels=clips(api)
      if(channels)output=mixer(channels)
    }catch{}
  }
  function prepare(){
    if(muted||attempted)return
    attempted=true
    try{
      const ctx=buffers(api)
      if(ctx){output=mixer(ctx);return}
    }catch{}
    fallback()
  }
  function send(method,...args){
    try{output?.[method](...args)}
    catch{fallback()}
  }
  return {prepare,unlock:prepare,get mode(){return output?.mode},
    setMuted(v){muted=v;if(muted)send('stop')},
    pause(v){paused=v;if(v)send('stop')},
    update(p){if(!muted&&!paused)send('update',p)},
    event(key,amount){if(key==='reset'||!muted&&!paused)send('event',key,amount)},
    dispose(){send('dispose');output=null}
  }
}
