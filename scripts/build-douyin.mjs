import sharp from 'sharp'
import {readFile,writeFile,mkdir,mkdtemp,rm,copyFile,readdir,stat,rename} from 'node:fs/promises'
import {execFileSync} from 'node:child_process'
import {dirname,join} from 'node:path'
import {tmpdir} from 'node:os'
import {fileURLToPath} from 'node:url'
import {makeLibrary} from '../src/sim/audio.js'
import {bundleGame,wechatPacks} from './douyin-bundle.mjs'

process.chdir(fileURLToPath(new URL('../',import.meta.url)))
const test=process.argv.includes('--test')
const preview=process.argv.includes('--preview-ads')
const wechat=process.argv.includes('--wechat')
const platform=wechat?'wechat':'douyin'
const unitId=wechat?process.env.WECHAT_REWARDED_AD_ID:process.env.DOUYIN_REWARDED_AD_ID
if(wechat&&(preview||process.argv.includes('--zip')))throw Error('Use build:wechat for the dedicated WeChat project')
const target=wechat?(test?'work/wechat-test':'dist-wechat'):test?'work/douyin-test':preview?'dist-douyin-preview':'dist-douyin'
if(preview&&process.argv.includes('--zip'))throw Error('Preview rewards cannot be packaged for release')
const config=JSON.parse(await readFile('src/douyin/project.config.json','utf8'))
if(wechat)config.appid=process.env.WECHAT_APP_ID||'touristappid'
else if(process.env.DOUYIN_APP_ID)config.appid=process.env.DOUYIN_APP_ID
// LinkeDOM distributes its worker entry with the parser and CSS selector
// libraries already bundled. Include their license texts with the game.
async function notices(){
  const text=[await readFile('THIRD_PARTY_LICENSES.txt','utf8')]
  const {packages}=JSON.parse(await readFile('package-lock.json','utf8'))
  for(const [dir,meta] of Object.entries(packages)){
    if(!dir||meta.dev||meta.optional||dir==='node_modules/three'||dir.startsWith('node_modules/@fontsource/'))continue
    const file=(await readdir(dir)).find(f=>/^license(\.txt)?$/i.test(f))
    if(!file)throw Error('Missing third-party notice for '+dir)
    text.push(dir.split('node_modules/').at(-1)+' '+meta.version+'\n'+await readFile(join(dir,file),'utf8'))
  }
  return text.join('\n---\n\n')
}

async function assemble(output){
  await writeFile(join(output,'project.config.json'),JSON.stringify(config,null,2)+'\n')
  const manifest=JSON.parse(await readFile('src/douyin/game.json','utf8'))
  if(wechat)manifest.subpackages=wechatPacks
  await writeFile(join(output,'game.json'),JSON.stringify(manifest,null,2)+'\n')
  await writeFile(join(output,'THIRD_PARTY_LICENSES.txt'),await notices())

  // Keep alpha in the two packed data maps and include the original LDR
  // sky for devices without floating-point render targets.
  const maps={
    ground:['turf','herb','trail','cover','shale','basalt','lichen'],
    sky:['stratus-mobile','bank-mobile','stratus','bank','valley-ldr'],
    canopy:['jade'],ocean:['swell'],ui:['ridge','regions']
  }
  for(const [dir,keys] of Object.entries(maps)){
    for(const key of keys){
      const path='assets/'+dir+'/'+key
      const dest=join(output,path)
      await mkdir(dirname(dest),{recursive:true})
      const image=sharp('public/'+path+'.webp')
      const alpha=(await image.metadata()).hasAlpha
      const width={sky:key.endsWith('-mobile')?3072:6144,ui:1672,ground:1024,canopy:1024,ocean:512}[dir]
      image.resize({width,withoutEnlargement:true})
      if(alpha)await image.png().toFile(dest+'.png')
      else await image.jpeg({quality:91,chromaSubsampling:'4:4:4'}).toFile(dest+'.jpg')
    }
  }

  // Render the existing procedural sound bank to PCM at build time.
  // InnerAudioContext can stream these clips without a browser AudioContext.
  const bank=makeLibrary({
    createBuffer(numberOfChannels,length,sampleRate){
      const channels=Array.from({length:numberOfChannels},()=>new Float32Array(length))
      return {numberOfChannels,length,sampleRate,getChannelData:i=>channels[i]}
    }
  })
  await mkdir(join(output,'audio'),{recursive:true})
  for(const [key,clip] of Object.entries(bank).flatMap(([key,value])=>
    Array.isArray(value)?value.map((clip,i)=>[key+i,clip]):[[key,value]])){
    const {length,sampleRate,getChannelData,numberOfChannels}=clip
    const stride=numberOfChannels*2
    const wav=Buffer.alloc(44+length*stride)
    wav.write('RIFF',0)
    wav.writeUInt32LE(wav.length-8,4)
    wav.write('WAVEfmt ',8)
    wav.writeUInt32LE(16,16)
    wav.writeUInt16LE(1,20)
    wav.writeUInt16LE(numberOfChannels,22)
    wav.writeUInt32LE(sampleRate,24)
    wav.writeUInt32LE(sampleRate*stride,28)
    wav.writeUInt16LE(stride,32)
    wav.writeUInt16LE(16,34)
    wav.write('data',36)
    wav.writeUInt32LE(length*stride,40)
    for(let n=0;n<numberOfChannels;n++){
      const channel=getChannelData(n)
      for(let i=0;i<length;i++)wav.writeInt16LE(Math.round(channel[i]*32767),44+i*stride+n*2)
    }
    await writeFile(join(output,'audio',key+'.wav'),wav)
  }

  if(wechat){
    for(const {root} of wechatPacks){
      await mkdir(join(output,root),{recursive:true})
      await writeFile(join(output,root,'game.js'),'// Local game assets\n')
    }
    for(const key of ['turf','herb']){
      await rename(join(output,'assets/ground',key+'.jpg'),join(output,'assets/meadow',key+'.jpg'))
    }
  }
  await writeFile(join(output,'game.js'),await bundleGame(output,test,{platform,preview,unitId:preview?'':unitId||''}))
}

// Prepare everything outside the watched IDE project. Copy changed files
// only, and make the entry available after all its local assets.
async function publishLocal(output){
  const files=[]
  let bytes=0
  const sizes={}
  for(const file of await readdir(output,{recursive:true})){
    const entry=await stat(join(output,file))
    if(!entry.isFile())continue
    bytes+=entry.size
    if(wechat){
      const name=wechatPacks.find(pack=>file.startsWith(pack.root))?.name||'main'
      sizes[name]=(sizes[name]||0)+entry.size
    }
    if(file!=='game.js')files.push(file)
  }
  if(wechat){
    for(const [name,size] of Object.entries(sizes)){
      if(!test&&size>4*1024*1024)throw Error('WeChat bundle exceeds build budget: '+name)
    }
    console.log('WeChat sizes (bytes)',sizes)
  }
  if(!wechat&&bytes>20*1024*1024)throw Error('Douyin package exceeds 20 MiB')
  for(const file of [...files,'game.js']){
    const dest=join(target,file),src=join(output,file)
    try{
      if((await readFile(src)).equals(await readFile(dest)))continue
    }catch(error){if(error.code!=='ENOENT')throw error}
    await mkdir(dirname(dest),{recursive:true})
    await copyFile(src,dest)
  }
  console.log((wechat?'WeChat · ':'Douyin · ')+target+' · '+(bytes/1048576).toFixed(2)+' MiB · '+(['testappid','touristappid'].includes(config.appid)?'test App ID':'custom App ID'))
}

// Archive only this build. A project opened by the IDE may contain private
// settings, stale assets or caches which must not travel with the game.
async function archive(output){
  const dir=join(process.cwd(),'deliverables')
  await mkdir(dir,{recursive:true})
  const staging=await mkdtemp(join(dir,'.douyin-'))
  const name='Cloudbreak-Douyin.zip',dest=join(staging,name)
  try{
    execFileSync('zip',['-X','-q','-r',dest,'.'],{cwd:output})
    execFileSync('unzip',['-tq',dest])
    await rename(dest,join(dir,name))
    console.log('Douyin · deliverables/'+name)
  }finally{
    await rm(staging,{recursive:true,force:true})
  }
}

const output=await mkdtemp(join(tmpdir(),'cloudbreak-build-'))
try{
  await assemble(output)
  await publishLocal(output)
  if(!test&&process.argv.includes('--zip'))await archive(output)
}finally{
  await rm(output,{recursive:true,force:true})
}
