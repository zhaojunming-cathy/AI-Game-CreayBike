// Collapse the built, tested release into a no-server edition. The same
// simulation and render modules run in both versions.
import {build} from 'esbuild'
import {readdir,readFile,writeFile,mkdir} from 'node:fs/promises'
import {extname,join} from 'node:path'
const fsPath='dist/'
let html=await readFile(fsPath+'index.html','utf8')
const js=html.match(/<script type="module"[^>]*src="(.+?)"><\/script>/)[1]
const css=html.match(/<link rel="stylesheet"[^>]*href="(.+?)">/)[1]
const packaged=await build({entryPoints:[join(fsPath,js)],platform:'browser',format:'esm',target:'es2022',minify:true,bundle:true,write:false})
const code=packaged.outputFiles[0].text.replaceAll(/<\/script/gi,'<\\/script')
const mime={'.webp':'image/webp','.hdr':'application/octet-stream','.woff2':'font/woff2','.svg':'image/svg+xml'}
const dataURL=async path=>'data:'+mime[extname(path)]+';base64,'+(await readFile(path)).toString('base64')
let style=await readFile(join(fsPath,css),'utf8')
for(const m of style.matchAll(/url\(([^)]*\.woff2)\)/g)){
 style=style.replace(m[1],await dataURL(join(fsPath,'assets',m[1])))
}
const bank={}
for(const f of await readdir('dist/assets',{recursive:true})){
 if(!/\.(hdr|webp)$/.test(f))continue
 if(f.startsWith('ui/')){
   const data=await dataURL(join('dist/assets',f))
   html=html.replaceAll('./assets/'+f,data)
   style=style.replaceAll('../assets/'+f,data).replaceAll('./'+f,data)
   continue
 }
 bank[f.replaceAll('\\','/')]=await dataURL(join('dist/assets',f))
}
const rights=await Promise.all(['three','@fontsource/barlow','@fontsource/barlow-condensed'].map(n=>readFile('node_modules/'+n+'/LICENSE','utf8')))
const license=rights.join('\n\n').replaceAll('--','—')
if(/assets\/ui\/[\w-]+\.webp/.test(style+html))throw new Error('Missing embedded interface art')
html=html.replace(/<link rel="modulepreload"[^>]*>/g,'')
 .replace(/<link rel="stylesheet"[^>]*>/,()=>'<style>'+style+'</style>')
 .replace('./mark.svg',await dataURL('public/mark.svg'))
 .replace(/<script type="module"[^>]*><\/script>/,()=>'<script>window.__LOCAL_TEXTURES__='+JSON.stringify(bank)+'</script><script type="module">'+code+'</script>')
 .replace('</html>','<!--\n'+license+'\n-->\n</html>')
await mkdir('deliverables',{recursive:true})
await writeFile('deliverables/Cloudbreak.html',html)
await writeFile('dist/THIRD_PARTY_LICENSES.txt',rights.join('\n\n'))
console.log('Standalone edition:',Math.round(Buffer.byteLength(html)/1024)+' KiB,',Object.keys(bank).length,'local assets.')
