// A depth buffer for the same map and workshop geometry on 2D-only devices.
// This path is idle on WebGL 2. It only runs after a selection or gesture.
import {Matrix4,Vector3,Color} from 'three'

export function softwareShowroom(ctx){
  const surface=tt.createCanvas(),dst=surface.getContext('2d')
  let lastModel,signature
  return (model,camera,rect)=>{
    const {left,top,width,height}=rect
    const w=Math.round(width),h=Math.round(height)
    const key=[w,h,...camera.position].join('/')
    if(!w||!h)return
    if(key!==signature||lastModel!==model){
      surface.width=w
      surface.height=h
      const pixels=dst.createImageData(w,h)
      if(!pixels)return
      const depth=new Float32Array(w*h).fill(Infinity)
      const color=new Color(),pos=new Vector3()
      model.updateMatrixWorld(true)
      camera.updateMatrixWorld(true)
      const projection=new Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
      const mvp=new Matrix4()
      model.traverseVisible(node=>{
        if(!node.isMesh||node.isInstancedMesh||node.material.isShaderMaterial)return
        const {attributes:{position:p,color:tint},index}=node.geometry
        if(!p)return
        mvp.multiplyMatrices(projection,node.matrixWorld)
        const coords=new Float32Array(3*p.count)
        for(let i=0;i<p.count;i++){
          pos.fromBufferAttribute(p,i).applyMatrix4(mvp)
          coords[3*i]=(1+pos.x)*w/2
          coords[3*i+1]=(1-pos.y)*h/2
          coords[3*i+2]=pos.z
        }
        const count=index?index.count:p.count
        for(let i=0;i<count;i+=3){
          const a=(index?index.getX(i):i)*3,b=(index?index.getX(i+1):i+1)*3,c=(index?index.getX(i+2):i+2)*3
          const x=coords[a],y=coords[a+1],u=coords[b],v=coords[b+1],s=coords[c],t=coords[c+1]
          const det=(v-t)*(x-s)+(s-u)*(y-t)
          if(Math.abs(det)<.01)continue
          const x0=Math.max(0,Math.floor(Math.min(x,u,s))),x1=Math.min(w,Math.ceil(Math.max(x,u,s)))
          const y0=Math.max(0,Math.floor(Math.min(y,v,t))),y1=Math.min(h,Math.ceil(Math.max(y,v,t)))
          if(tint)color.fromBufferAttribute(tint,a/3)
          else color.copy(node.material.color)
          const light=node.material.isMeshBasicMaterial?1:.66+Math.min(.6,Math.abs(det)*.03)
          color.multiplyScalar(light).convertLinearToSRGB()
          for(let j=y0;j<y1;j++)for(let k=x0;k<x1;k++){
            const l=((v-t)*(k+.5-s)+(s-u)*(j+.5-t))/det
            const m=((t-y)*(k+.5-s)+(x-s)*(j+.5-t))/det,n=1-l-m
            if(l<0||m<0||n<0)continue
            const z=l*coords[a+2]+m*coords[b+2]+n*coords[c+2]-node.renderOrder
            const offset=j*w+k
            if(z>=depth[offset])continue
            depth[offset]=z
            pixels.data[offset*4]=color.r*255
            pixels.data[offset*4+1]=color.g*255
            pixels.data[offset*4+2]=color.b*255
            pixels.data[offset*4+3]=255
          }
        }
      })
      dst.putImageData(pixels,0,0)
      lastModel=model
      signature=key
    }
    ctx.drawImage(surface,left,top,width,height)
  }
}
