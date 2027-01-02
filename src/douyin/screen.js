import * as T from 'three'
import {HDRLoader} from 'three/addons/loaders/HDRLoader.js'
import valley from '../../public/assets/sky/valley.hdr'
import {createStage} from '../render/stage.js'
import {selectCourse} from '../world/course.js'
import {viewport} from './platform.js'
import {dimensions,document,localStorage} from './browser.js'
import {graphicsProfile,adaptiveQuality} from './quality.js'
import {drawLight} from './light.js'
import {softwareShowroom} from './software-showroom.js'

function reflection(){
  const {width,height,type,data}=new HDRLoader().parse(valley.buffer)
  const texture=new T.DataTexture(data,width,height,T.RGBAFormat,type)
  texture.colorSpace=T.LinearSRGBColorSpace
  texture.magFilter=texture.minFilter=T.LinearFilter
  texture.flipY=texture.needsUpdate=true
  return texture
}

function loadImage(path){
  return new Promise((resolve,reject)=>{
    const image=tt.createImage()
    image.onload=()=>resolve(image)
    image.onerror=()=>reject(Error('Image unavailable: '+path))
    image.src=path
  })
}

export function loadArt(art,request){
  const paths=['ridge.jpg','title.png','lockup.png','icons.png','type.png','regions.jpg']
  return Promise.all(paths.map(async path=>{
    art[path.split('.')[0]]=await loadImage('assets/ui/'+path)
    request()
  }))
}

// Snapshot only idle frames. During play the world goes straight to the
// display. The pause, results and settings sheets reuse the frozen scene.
function compositor(renderer,surface){
  const camera=new T.OrthographicCamera(-1,1,1,-1,0,2)
  camera.position.z=1
  const map=new T.CanvasTexture(surface)
  map.colorSpace=T.SRGBColorSpace
  map.generateMipmaps=false
  map.minFilter=map.magFilter=T.LinearFilter
  const geometry=new T.PlaneGeometry(2,2)
  const ui=new T.Mesh(geometry,new T.MeshBasicMaterial({
    map,transparent:true,depthTest:false,depthWrite:false,toneMapped:false
  }))
  const uniforms={picture:{value:null},offset:{value:new T.Vector2()}}
  const backdrop=new T.Mesh(geometry,new T.ShaderMaterial({
    uniforms,depthTest:false,depthWrite:false,toneMapped:false,
    vertexShader:'varying vec2 coord;void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:[
      'varying vec2 coord;uniform sampler2D picture;uniform vec2 offset;',
      'void main(){',
      'if(offset.x==0.){gl_FragColor=texture2D(picture,coord);return;}',
      'vec3 rgb=vec3(0.);float total=0.;',
      'for(int i=-2;i<=2;i++){for(int j=-2;j<=2;j++){',
      'vec2 k=vec2(float(i),float(j));float gain=exp(-dot(k,k)*.28);',
      'rgb+=texture2D(picture,coord+k*offset).rgb*gain;total+=gain;}}',
      'gl_FragColor=vec4(rgb/total,1.);}'
    ].join('\n')
  }))
  function resize(){
    map.dispose()
    uniforms.picture.value?.dispose()
    const frame=new T.FramebufferTexture(surface.width,surface.height)
    frame.minFilter=frame.magFilter=T.LinearFilter
    uniforms.picture.value=frame
  }
  function reset(){
    renderer.setRenderTarget(null)
    renderer.setViewport(0,0,surface.width,surface.height)
  }
  return {resize,
    freeze(){renderer.copyFramebufferToTexture(uniforms.picture.value)},
    backdrop(blur,layout){
      reset()
      uniforms.offset.value.set(blur/layout.width,blur/layout.height)
      renderer.render(backdrop,camera)
    },
    draw(){
      reset()
      map.needsUpdate=true
      renderer.render(ui,camera)
    }
  }
}

export function createScreen(){
  // The first canvas belongs to the host. Only the transparent HUD is
  // rasterized on a second, off-screen canvas.
  const canvas=tt.createCanvas()
  let renderer,reason=''
  try{
    const gl=canvas.getContext('webgl2',{antialias:false,alpha:true})
    if(gl?.createVertexArray){
      if(!canvas.addEventListener){
        canvas.addEventListener=()=>{}
        canvas.removeEventListener=()=>{}
      }
      renderer=new T.WebGLRenderer({canvas,context:gl,antialias:false,alpha:true})
      renderer.autoClear=false
    }else reason='WebGL 2 unavailable'
  }catch(error){reason=String(error.message||error)}
  const profile=graphicsProfile(renderer)
  const resolution=adaptiveQuality(profile,localStorage)
  const surface=renderer?tt.createCanvas():canvas
  const ctx=surface.getContext('2d')
  if(!ctx)throw Error('Canvas 2D unavailable')
  const layer=renderer&&compositor(renderer,surface)
  let info,layout,stage,pose,view,lastPage,dirty=false,frozen=false,software=!renderer,frames=0
  T.DefaultLoadingManager.setURLModifier(path=>{
    if(__MINIGAME_PLATFORM__==='wechat')path=path.replace(/ground\/(turf|herb)\.webp$/,'meadow/$1.webp')
    if(renderer?.capabilities.maxTextureSize<6144)path=path.replace(/(bank|stratus)\.webp$/,'$1-mobile.webp')
    return path.replace(/\.webp$/,path.includes('/canopy/')||path.includes('/ocean/')?'.png':'.jpg')
  })

  function measure(){
    let menu
    try{menu=tt.getMenuButtonBoundingClientRect?.()}catch{} // some hosts have no capsule
    layout=viewport(info,menu)
  }
  function resize(){
    info=tt.getSystemInfoSync()
    measure()
    dimensions(layout)
    const width=Math.round(layout.w*layout.dpr),height=Math.round(layout.h*layout.dpr)
    surface.width=width
    surface.height=height
    renderer?.setSize(width,height,false)
    layer?.resize()
    dirty=true
    frozen=false
  }
  resize()

  async function prepare(node,quality,progress,paint,auto){
    if(renderer){
      try{
        stage=await createStage(canvas,quality,progress,paint,{renderer,reflection})
      }catch(error){
        reason=String(error.message||error)
        console.warn('[Cloudbreak] WebGL',reason,error.stack)
        software=true
      }
    }
    if(software)stage={camera:{},falls:[],setCourse:selectCourse,drawModel:softwareShowroom(ctx)}
    if(stage.podium){
      const capture=stage.podium
      const photo=tt.createCanvas()
      photo.width=840
      photo.height=360
      stage.podium=(rows,node)=>{
        node.photo=null
        try{capture(rows,photo);node.photo=photo}
        catch(error){console.warn('Podium unavailable',error.message)}
      }
    }else stage.podium=()=>{}
    const render=stage.draw
    stage.snapshot=(photo,race)=>{
      if(software){
        drawLight({ctx,layout},{race},photo)
        return surface
      }
      renderer.setViewport(view.x*view.ratio,view.y*view.ratio,view.w*view.ratio,view.h*view.ratio)
      render(photo)
      return canvas
    }
    stage.draw=next=>{
      pose=next
      dirty=true
      frozen=false
    }
    stage.resize=(w,h,dpr)=>{
      const ratio=surface.width/layout.width
      view={x:(layout.width-w)/2,y:(layout.height-h)/2,w,h,ratio}
      node.width=surface.width
      node.height=surface.height
      stage.camera.aspect=w/h
      if(!software){
        stage.eye.aspect=w/h
        stage.eye.updateProjectionMatrix()
        stage.camera.updateProjectionMatrix()
        const target=stage.film.screen
        const samples=auto?resolution.samples:quality==='high'&&profile.msaa?2:0
        if(target.samples!==samples){
          target.dispose()
          target.samples=samples
        }
        if(auto){
          stage.camera.userData.grassRange=resolution.grassRange
          const shadow=stage.light.sun.shadow,side=resolution.shadow
          if(shadow.mapSize.x!==side){
            shadow.mapSize.set(side,side)
            shadow.map?.setSize(side,side)
          }
        }
        stage.film.resize(Math.round(w*dpr),Math.round(h*dpr))
      }
      dirty=true
      frozen=false
    }
    stage.paintScene=game=>{
      if(!pose||!view)return
      const {x,y,w,h,ratio}=view
      if(!software){
        const live=game.race.active||game.replay.playing
        const blur=['help','paused','finish','splits'].includes(game.screen())?3:
          game.hub?.page==='profile'?7:0
        if(dirty||!frozen){
          renderer.setViewport(x*ratio,y*ratio,w*ratio,h*ratio)
          render(pose)
          frames++
          if(!live){layer.freeze();frozen=true}
          dirty=false
          if(!blur)return
        }
        layer.backdrop(blur,layout)
      }else{
        ctx.fillStyle='#071114'
        ctx.fillRect(0,0,layout.width,layout.height)
        ctx.save()
        ctx.translate(x,y)
        ctx.beginPath()
        ctx.rect(0,0,w,h)
        ctx.clip()
        drawLight({ctx,layout:{width:w,height:h}},game,pose)
        ctx.restore()
        frames++
      }
    }
    return stage
  }

  function begin(game){
    // At cold start the host can return portrait capsule coordinates until
    // the first landscape frame. Recheck between pages without polling in a ride.
    const page=game.hub?.page||game.screen()
    if(page!==lastPage){
      lastPage=page
      measure()
    }
    const {width,height}=layout
    ctx.setTransform(surface.width/width,0,0,surface.height/height,0,0)
    ctx.clearRect(0,0,width,height)
    if(document.body.dataset.screen==='load')return
    const model=['career','trial','challenge','garage'].includes(game.hub?.page)
    if(!model)stage?.paintScene(game)
    else if(software){
      ctx.fillStyle='#102129'
      ctx.fillRect(0,0,width,height)
    }
  }
  function present(game){
    if(game.hub?.page)game.hub.resize()
    layer?.draw()
  }
  return {canvas,ctx,resize,measure,begin,present,prepare,resolution,get layout(){return layout},
    get frames(){return frames},get software(){return software},get reason(){return reason}}
}
