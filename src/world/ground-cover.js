import * as T from 'three'

// A moving, single-channel ambient-occlusion atlas. The longitudinal coordinate
// wraps, and the lateral coordinate follows the winding tyre track. Keep two
// free strips so a tuft can shade the soil on BOTH sides of a strip boundary.
export function groundCover(maps,step,span){
  const scale=20,w=20*scale,h=(span+2)*step*scale
  const pixels=new Uint8Array(w*h)
  const tex=new T.DataTexture(pixels,w,h,T.RedFormat)
  tex.magFilter=tex.minFilter=T.LinearFilter
  tex.wrapT=T.RepeatWrapping
  maps.rootMap={value:tex}
  maps.rootScale={value:new T.Vector2(scale/w,scale/h)}
  const kernels=[]
  for(let r=2;r<=11;r++){
    const points=[]
    for(let j=-r+1;j<r;j++)for(let i=-r+1;i<r;i++){
      const weight=Math.exp(-(i*i+j*j)*4.7/(r*r))
      if(weight>.014)points.push([i,j,Math.round(weight*Math.min(190,80+r*18))])
    }
    kernels[r]=points
  }
  function move(head,reset){
    if(reset)pixels.fill(0)
    else{
      const first=((head+span)%(span+2)+(span+2))%(span+2)
      pixels.fill(0,first*w*step*scale,(first+1)*w*step*scale)
    }
  }
  function plant(p,u,size){
    const x=Math.floor(w*.5+(u-p.trail)*scale)
    if(x<12||x>=w-12)return
    const z=Math.floor((p.s*scale+h)%h)
    const r=Math.min(11,2+Math.floor(size*5.8))
    const stencil=kernels[r]
    for(let n=0;n<stencil.length;n++){
      const pt=stencil[n]
      let y=z+pt[1]
      if(y<0)y+=h
      if(y>=h)y-=h
      const idx=x+pt[0]+y*w
      const prev=pixels[idx]
      pixels[idx]=prev+((255-prev)*pt[2]>>8)
    }
  }
  return {move,plant,commit(){tex.needsUpdate=true}}
}
