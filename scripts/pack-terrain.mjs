// Packs CC0 photogrammetry into linear data textures for the ground shaders.
// R,G = two tangent normal components. B = reflectance modulated by occlusion.
import sharp from 'sharp'
import {mkdir,access} from 'node:fs/promises'
import {promisify} from 'node:util'
import {execFile} from 'node:child_process'
const run=promisify(execFile)
const get=async (name,channel)=>{
 const f=name+'_'+channel+'_1k.jpg',path='work/textures/'+f
 try{await access(path)}catch{
  await run('curl',['--fail','--location','--retry','3','--max-time','60','https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/'+name+'/'+f,'-o',path]);
 }
 return sharp(path).removeAlpha().toColourspace('srgb').raw().toBuffer()
}
await mkdir('work/textures',{recursive:true})
await mkdir('public/assets/ground',{recursive:true})
for(const [name,out,med,ao] of [
 ['grass_ground','turf',96,206],['leafy_grass','herb',131,221],['grass_path_3','trail',101,244],
 ['aerial_grass_rock','cover',94,139],['cliff_side','shale',90,251],['rock_face_04','basalt',72,247],['mossy_rock','lichen',106,225]
]){
 const [n,d,o]=await Promise.all(['nor_gl','diff','ao'].map(c=>get(name,c)))
 for(let i=0;i<n.length;i+=3){
  let l=(.299*d[i]+.587*d[i+1]+.114*d[i+2])/med
  let oc=Math.pow(o[i]/ao,.86)
  n[i+2]=Math.min(255,Math.max(0,128*l*oc))
 }
 await sharp(n,{raw:{width:1024,height:1024,channels:3}}).webp({quality:92,effort:5,smartSubsample:true}).toFile('public/assets/ground/'+out+'.webp')
 console.log(name,out)
}
