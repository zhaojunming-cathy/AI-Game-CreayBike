import * as T from 'three'
import {clone} from 'three/addons/utils/SkeletonUtils.js'

// Capture the actual racers with an isolated orthographic studio camera.
// Reuse the game's context, skin buffers and fitted bike. No second canvas
// WebGL context, reads from the racing depth buffer or changes to race time.
export function podiumShot(renderer,rows,canvas,player,team){
  const scene=new T.Scene()
  const w=canvas.width,h=canvas.height
  const camera=new T.OrthographicCamera(-3.55,3.55,3.55*h/w,-3.55*h/w,.1,30)
  camera.position.set(0,2.85,11)
  camera.lookAt(0,1.42,0)
  const key=new T.DirectionalLight(0xfff5e4,3.3)
  key.position.set(-4,7,5)
  const fill=new T.DirectionalLight(0x98deff,2.2)
  fill.position.set(3,2,-3)
  scene.add(new T.HemisphereLight(0xffffff,0xd4e5f0,1.8),key,fill)
  const box=new T.BoxGeometry()
  const fabric=new T.MeshStandardMaterial({vertexColors:true,roughness:.72})
  const dispose=[box,fabric]
  function block(x,y,width,height,tint){
    const mat=new T.MeshStandardMaterial({color:tint})
    const piece=new T.Mesh(box,mat)
    dispose.push(mat)
    piece.scale.set(width,height,1.62)
    piece.position.set(x,y,0)
    scene.add(piece)
  }
  for(const [i,row] of rows.slice(0,3).entries()){
    const source=row.player?player:team[row.id]
    const x=(rows.length===2?1.12:[0,-2.28,2.28][i])*(rows.length!==2?1:i?1:-1)
    const top=[1.01,.65,.39][i]
    source.update({pedal:i-.3,steer:i===2?.2:-.2})
    const model=clone(source.root)
    model.traverse(o=>{
      if(!o.isSkinnedMesh)return
      o.material=fabric
      o.castShadow=o.receiveShadow=false
      dispose.push(o.skeleton)
    })
    model.visible=true
    model.position.set(x,top,0)
    model.rotation.set(0,x>0?2.13:-2.13,0)
    scene.add(model)
    block(x,top/2-.07,2.22,top+.05,0x163343)
    block(x,top-.03,2.22,.067,[0xffc441,0xbddbef,0xe98855][i])
  }
  const target=new T.WebGLRenderTarget(w,h,{colorSpace:T.SRGBColorSpace,samples:2})
  const previous=renderer.getRenderTarget(),clear=renderer.getClearColor(new T.Color()),alpha=renderer.getClearAlpha()
  const auto=renderer.autoClear
  try{
    renderer.autoClear=true
    renderer.setRenderTarget(target)
    renderer.setClearColor(0,0)
    renderer.render(scene,camera)
    const pixels=new Uint8Array(w*h*4)
    renderer.readRenderTargetPixels(target,0,0,w,h,pixels)
    const ctx=canvas.getContext('2d')
    const image=ctx.createImageData(w,h)
    for(let j=0;j<h;j++)image.data.set(pixels.subarray(j*4*w,(j+1)*4*w),(h-1-j)*4*w)
    ctx.putImageData(image,0,0)
  }finally{
    renderer.setRenderTarget(previous)
    renderer.setClearColor(clear,alpha)
    renderer.autoClear=auto
    for(const o of dispose)o.dispose()
    target.dispose()
  }
}
