// Run after offline.mjs so the double-click edition stays entirely self-contained.
import {createHash} from 'node:crypto'
import {mkdir,readFile,readdir,writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import sharp from 'sharp'

const dir='dist'
// Use the close-up for small tiles. Android launchers crop the wider portrait
// around a central safe circle. Neither the Apple nor maskable images have alpha.
await mkdir(join(dir,'install'),{recursive:true})
for(const [name,size] of [['summit-apple-180',180],['summit-192',192],['summit-512',512],['summit-maskable-512',512]]){
  const maskable=name.includes('maskable')
  const icon=sharp('src/pwa/helmet'+(maskable?'-mask':'')+'.webp').resize(size)
  if(!maskable&&size!==180){
    const clip=Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><rect width="100%" height="100%" rx="${size*.205}"/></svg>`)
    icon.ensureAlpha().composite([{input:clip,blend:'dest-in'}])
  }else icon.removeAlpha()
  await icon.png({palette:true,colours:256,effort:9,dither:.34}).toFile(join(dir,'install',name+'.png'))
}

const head=` <link rel="manifest" href="./manifest.webmanifest">
 <link rel="apple-touch-icon" sizes="180x180" href="./install/summit-apple-180.png">
 <meta name="mobile-web-app-capable" content="yes">
 <meta name="apple-mobile-web-app-capable" content="yes">
 <meta name="apple-mobile-web-app-title" content="云脊速降">
 <meta name="apple-mobile-web-app-status-bar-style" content="black">
`
// The launch artwork and its critical styles are already in the first HTML.
// Fetch the UI and static module graph in parallel instead of waiting for
// index.js -> game.js -> engine.js on high-latency mobile connections.
const bundles=await readdir(join(dir,'assets'))
const preload=bundles.filter(f=>/^(engine|grip|game)-[\w-]+\.js$/.test(f)).sort()
  .map(f=>` <link rel="modulepreload" crossorigin href="./assets/${f}">`).join('\n')
const html=(await readFile(join(dir,'index.html'),'utf8'))
  .replace('type="image/svg+xml" href="./mark.svg"', 'type="image/png" sizes="192x192" href="./install/summit-192.png"')
  .replace('<link rel="stylesheet"', '<link data-theme rel="stylesheet" media="print" fetchpriority="high" onload="this.media=\'all\'"')
  .replace('</head>',head+preload+'\n</head>')
for(const file of ['index.html','Cloudbreak.html'])await writeFile(join(dir,file),html)
await mkdir(join(dir,'deliverables'),{recursive:true})
await writeFile(join(dir,'deliverables/Cloudbreak.html'),`<!doctype html>
<html lang="zh-CN"><meta charset="utf-8"><title>云脊速降</title>
<script>location.replace('../' + location.search + location.hash)</script>
<a href="../">打开云脊速降</a></html>`)

// Bind the worker to the exact bytes served by this build. Exclude the worker
// itself and the duplicate entry page, which is served from the same cache key.
const files=(await readdir(dir,{recursive:true,withFileTypes:true})).filter(f=>f.isFile())
  .map(f=>join(f.parentPath,f.name).slice(dir.length+1).replaceAll('\\','/'))
  .filter(f=>!['sw.js','Cloudbreak.html'].includes(f)).sort()
const assets={}
let bytes=0
for(const file of files){
  const data=await readFile(join(dir,file))
  bytes+=data.length
  assets[file]='sha256-'+createHash('sha256').update(data).digest('base64')
}
const template=await readFile('src/pwa/worker.js','utf8')
const version=createHash('sha256').update(JSON.stringify(assets)).update(template).digest('hex').slice(0,16)
await writeFile(join(dir,'sw.js'),`const revision='${version}', assets=${JSON.stringify(assets,null,2)}\n`+template)
console.log('Offline web app:',files.length,'files,',(bytes/1048576).toFixed(2),'MiB,',version)
