// Each global lookup crosses the host sandbox in the IDE. Keep the original
// Math object in a module binding for the terrain and vegetation inner loops.
const nativeMath=globalThis.Math
export {nativeMath as Math}

// Older mobile engines support the ES2019 bundle syntax but may lack
// the ES2022 array and object helpers used by the trail and UI modules.
const hasOwn=Object.hasOwn??((o,key)=>Object.prototype.hasOwnProperty.call(o,key))
export {hasOwn as 'Object.hasOwn'}
if(!Array.prototype.at)Object.defineProperty(Array.prototype,'at',{
  configurable:true,writable:true,
  value(index){
    const i=Math.trunc(Number(index)||0)
    return this[i<0?this.length+i:i]
  }
})

// Three constructs its default LoadingManager at import time, even when
// every asset is a packaged image and no fetch request will ever be issued.
export const AbortController=globalThis.AbortController??class LocalController{
  constructor(){this.signal={aborted:false}}
  abort(){this.signal.aborted=true}
}

const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
export function atob(value){
  let bits=0,acc=0,out=''
  for(const ch of value){
    if(ch==='=')break
    const n=alphabet.indexOf(ch)
    if(n<0)throw Error('Invalid base64')
    acc=(acc<<6)|n
    bits+=6
    if(bits>=8){
      bits-=8
      out+=String.fromCharCode((acc>>>bits)&255)
    }
  }
  return out
}
export function btoa(value){
  let out=''
  for(let i=0;i<value.length;i+=3){
    const n=(value.charCodeAt(i)<<16)|(value.charCodeAt(i+1)<<8)|value.charCodeAt(i+2)
    out+=alphabet[n>>>18]+alphabet[(n>>>12)&63]+
      (i+1<value.length?alphabet[(n>>>6)&63]:'=')+(i+2<value.length?alphabet[n&63]:'=')
  }
  return out
}
