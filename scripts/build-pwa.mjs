// Run after offline.mjs so the double-click edition stays entirely self-contained.
import {createHash} from 'node:crypto'
import {mkdir,readFile,readdir,writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import sharp from 'sharp'

const dir='dist'
const mark=(await readFile('public/mark.svg','utf8')).match(/<path [^>]* d="([^"]+)"/)[1]
await mkdir(join(dir,'install'),{recursive:true})
for(const [name,size,scale] of [['apple-touch-icon',180,6.9],['icon-192',192,7.2],['icon-512',512,7.2],['maskable-512',512,6.1]]){
  // Leave the mark inside Android's central 80% safe circle. The ridges bleed
  // to the edge so iOS and maskable launchers can choose their own silhouette.
  const radius=name.startsWith('icon-')?110:0
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 512 512">
    <defs>
      <linearGradient id="sky" x2="0" y2="1"><stop stop-color="#0d2632"/><stop offset="1" stop-color="#387674"/></linearGradient>
      <linearGradient id="light" x2="0" y2="1"><stop stop-color="#efff9d"/><stop offset="1" stop-color="#c5f54b"/></linearGradient>
      <clipPath id="edge"><rect width="512" height="512" rx="${radius}"/></clipPath>
    </defs>
    <g clip-path="url(#edge)">
      <rect width="512" height="512" fill="url(#sky)"/>
      <circle cx="153" cy="153" r="36" fill="#ffb764"/>
      <path fill="#20454f" d="M0 173 65 231 100 202 174 265 238 224 340 274 456 132 512 199V512H0Z"/>
      <path fill="#142e38" d="M0 268 114 331 219 288 277 319 355 252 388 287 512 203V512H0Z"/>
      <path fill="#0c2029" d="M0 402 124 315 225 342 298 309 414 373 512 292V512H0Z"/>
      <path fill="url(#light)" transform="translate(256 257) scale(${scale}) translate(-27.5 -18)" d="${mark}"/>
    </g>
  </svg>`
  await sharp(Buffer.from(svg)).png().toFile(join(dir,'install',name+'.png'))
}

const head=` <link rel="manifest" href="./manifest.webmanifest">
 <link rel="apple-touch-icon" sizes="180x180" href="./install/apple-touch-icon.png">
 <meta name="mobile-web-app-capable" content="yes">
 <meta name="apple-mobile-web-app-capable" content="yes">
 <meta name="apple-mobile-web-app-title" content="云脊速降">
 <meta name="apple-mobile-web-app-status-bar-style" content="black">
`
const html=(await readFile(join(dir,'index.html'),'utf8')).replace('</head>',head+'</head>')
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
