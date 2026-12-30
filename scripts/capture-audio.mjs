import {mkdir,writeFile,rm} from 'node:fs/promises'
import {promisify} from 'node:util'
import {execFile} from 'node:child_process'

// The production sound engine receives its usual controls, position and events.
// OfflineAudioContext advances only to the next recorded frame's timestamp.
// The mixer, sample bank and wind modulation are those used in the live game.
export function syncMixer({frames,rate}){
 const ctx=new OfflineAudioContext(2,Math.ceil(48000*frames/rate),48000)
 const proxy=new Proxy(ctx,{get(o,k){
   if(k==='state')return 'running'
   if(['resume','suspend','close'].includes(k))return async()=>{}
   const v=o[k];return typeof v==='function'?v.bind(o):v
 }})
 window.AudioContext=function(){return proxy}
 let output=null
 window.recordedSound={
   async toFrame(i){
     if(i<=0)return
     const next=ctx.suspend(i/rate)
     if(!output)output=ctx.startRendering()
     else await ctx.resume()
     await next
   },
   async finish(){
     await ctx.resume()
     const result=await output,pcm=new Int16Array(result.length*2)
     for(let ch=0;ch<2;ch++){
      const wave=result.getChannelData(ch)
      for(let i=0;i<wave.length;i++)pcm[2*i+ch]=Math.round(Math.min(1,Math.max(-1,wave[i]))*32767)
     }
     const bytes=new Uint8Array(pcm.buffer)
     let s=''
     for(let i=0;i<bytes.length;i+=0x4000)s+=String.fromCharCode(...bytes.subarray(i,i+0x4000))
     return btoa(s)
   }
 }
}
export async function mux(page,src,clip){
 const pcm=Buffer.from(await page.evaluate(()=>recordedSound.finish()),'base64')
 const audio=src+'.s16le'
 await mkdir('work',{recursive:true})
 await writeFile(audio,pcm)
 await promisify(execFile)('ffmpeg',['-y','-hide_banner','-loglevel','error','-i',src,
  '-f','s16le','-ar','48000','-ac','2','-i',audio,'-map','0:v','-map','1:a',
  '-c:v','copy','-c:a','aac','-b:a','192k','-af','afade=t=out:st='+(pcm.length/192000-.2).toFixed(4)+':d=0.2',
  '-movflags','+faststart',clip])
 await rm(src);await rm(audio)
}
