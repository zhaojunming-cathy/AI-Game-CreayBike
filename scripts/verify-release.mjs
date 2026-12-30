// Local release verification. Run from a trusted tree after package.mjs.
// Install, build and play from a fresh directory outside the working tree.
import {createHash} from 'node:crypto'
import {createReadStream} from 'node:fs'
import {stat,readdir,readFile,mkdtemp,rm,writeFile} from 'node:fs/promises'
import {execFile} from 'node:child_process'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {extname,resolve,join,posix} from 'node:path'
import {tmpdir} from 'node:os'
import {promisify} from 'node:util'
import assert from 'node:assert/strict'
const exec=promisify(execFile)
const isCached=process.argv.includes('--cached')
const buildOnly=process.argv.includes('--build-only')
const products=resolve('deliverables')
const scratch=await mkdtemp(join(tmpdir(),'cloudbreak-check-'))
const src=join(scratch,'source'),web=join(scratch,'web')
const env={...process.env}
for(const key of ['SITE','RAW_SITE','DEV_SITE','NODE_PATH','NODE_OPTIONS'])delete env[key]
async function run(bin,args,cwd=src,options={}){
 try{
  const {stdout}=await exec(bin,args,{env,cwd,timeout:150000,maxBuffer:8*1024*1024,...options})
  return stdout.trim()
 }catch(e){console.error(e.stdout,e.stderr);throw e}
}
async function digest(path){
 const hash=createHash('sha256')
 for await(const buf of createReadStream(path))hash.update(buf)
 return hash.digest('hex')
}
async function catalogue(dir){
 const files=await readdir(dir,{recursive:true})
 const output={}
 for(const name of files.sort()){
   const full=join(dir,name)
   if((await stat(full)).isFile())output[name]=await digest(full)
 }
 return output
}
async function unpack(key,dir){
 const name=join(products,'Cloudbreak-'+key+'.zip')
 const files=(await run('unzip',['-Z1',name],scratch)).split('\n')
 for(const file of files){
   assert.ok(/^[A-Za-z0-9_.\-/]+$/.test(file)&&!file.startsWith('/')&&!file.includes('..'),file)
   assert.ok(!/\.(?:mp4|m4s)$|(?:^|\/)(?:work|originals|analysis|node_modules)\//i.test(file))
 }
 assert.equal(new Set(files).size,files.length)
 await run('unzip',['-qq',name,'-d',dir],scratch)
 return files.length
}
const data={node:process.version,platform:process.platform,arch:process.arch,cached:isCached}
let server
try{
 const sums=(await readFile(join(products,'SHA256SUMS.txt'),'utf8')).trim().split('\n')
 for(const entry of sums){
   const [value,name]=entry.split('  ')
   assert.match(name,/^[A-Za-z0-9.-]+$/)
   assert.equal(await digest(join(products,name)),value,name)
 }
 console.log('Verified product checksums',sums.length)
 const count=await unpack('source',src)
 const unzipped=await catalogue(src)
 // Only run the exact scripts and game sources in this working tree.
 for(const [name,hash] of Object.entries(unzipped)){
    if(name.startsWith('qa/perf/')||name.startsWith('docs/')||name.endsWith('.jpg'))continue
    assert.equal(await digest(resolve(name)),hash,name)
 }
 assert.ok(Object.keys(unzipped).length===count)
 const references=new Set()
 for(const file of Object.keys(unzipped).filter(f=>/\.(?:m?js|html)$/.test(f))){
   const code=await readFile(join(src,file),'utf8')
   for(const [,ref] of code.matchAll(/(?:\bfrom\s+|\bimport\s*(?:\(\s*)?)['"]([.][./][^'"]+)['"]/g)){
      const path=posix.normalize(posix.join(posix.dirname(file),ref.split('?')[0]))
      assert.ok(Object.hasOwn(unzipped,path),'Missing local import '+ref+' in '+file)
      references.add(file+' > '+path)
   }
 }
 data.localImports=references.size
 data.webFiles=await unpack('web',web)
 if(sums.some(s=>s.endsWith('Cloudbreak-screenshots.zip'))){
    const path=join(scratch,'pictures')
    data.screenshots=await unpack('screenshots',path)
    assert.deepEqual(await catalogue(path),await catalogue(join(products,'screenshots')))
 }
 console.log('Extracted',count,'source files,',data.webFiles,'site files and',data.screenshots,'photos')
 // Reports and the course elevation diagram must be reproducible without the
 // reference, archived builds, video encoders, npm dependencies or network.
 for(const name of ['validation','reference-report','ride-guide','mobile-report','streaming-report'])await run(process.execPath,['scripts/'+name+'.mjs'])
 data.reports=['docs/VALIDATION.md','docs/REFERENCE.md','docs/RIDING.md','docs/windward.svg','docs/MOBILE.md','docs/STREAMING.md']
 for(const doc of data.reports)assert.equal(await digest(join(src,doc)),unzipped[doc],doc)
 for(const doc of ['README.md',...Object.keys(unzipped).filter(k=>k.startsWith('docs/')&&k.endsWith('.md'))]){
   for(const [,href] of (await readFile(join(src,doc),'utf8')).matchAll(/\]\(([^)]+)\)/g)){
      if(/^(?:https?:|#)/.test(href))continue
      const file=resolve(src,doc,'..',href.split('#')[0])
      assert.ok((await stat(file)).isFile(),href)
   }
 }
 data.npm=await run('npm',['--version'])
 await run('npm',['ci','--no-audit','--no-fund',...isCached?['--offline']:[]])
 const report=await run('npm',['test'])
 data.passed=Number(report.match(/# pass (\d+)/)?.[1])
 assert.ok(data.passed>=29&&/# fail 0\b/.test(report))
 await run('npm',['run','build'])
 data.dist=await catalogue(web)
 assert.deepEqual(await catalogue(join(src,'dist')),data.dist)
 data.single=await digest(join(src,'deliverables/Cloudbreak.html'))
 assert.equal(await digest(join(products,'Cloudbreak.html')),data.single)
 console.log('Independent install, tests and build passed. Standalone and every web asset match.')
 if(!buildOnly){
  const offline=await run(process.execPath,['scripts/check-offline.mjs'])
  assert.ok(offline.includes('http requests 0 browser errors 0'))
  data.offline={http:0,errors:0}
  const prefix='/races/cloudbreak/'
  const types={'.css':'text/css','.html':'text/html; charset=utf-8','.js':'text/javascript','.webp':'image/webp','.svg':'image/svg+xml','.woff2':'font/woff2'}
  server=createServer((req,res)=>{
    const path=new URL(req.url,'http://localhost').pathname
    const file=path.slice(prefix.length)||'index.html'
    if(!path.startsWith(prefix)||!Object.hasOwn(data.dist,file)){
      res.writeHead(404);res.end();return
    }
    res.writeHead(200,{'Content-Type':types[extname(file)]||'application/octet-stream','Cache-Control':'no-store'})
    createReadStream(join(web,file)).pipe(res)
  })
  server.listen(0,'127.0.0.1');await once(server,'listening')
  const SITE='http://127.0.0.1:'+server.address().port+prefix
  await run(process.execPath,['scripts/entries.mjs'],src,{env:{...env,SITE}})
  data.starts=JSON.parse(await readFile(join(src,'qa/perf/entries.json'),'utf8')).map(({label,mode,quality,network,errors})=>({label,mode,quality,network,errors}))
  assert.equal(data.starts.length,3)
  assert.ok(data.starts.every(s=>s.mode==='paused'&&!s.errors.length&&!s.network.length))
  console.log('Offline jump, nested HTTP app, standalone file and folder entry passed.')
  await writeFile('qa/perf/rebuild.json',JSON.stringify(data,null,2)+'\n')
 }
}finally{
 if(server?.listening)server.close()
 await rm(scratch,{recursive:true,force:true})
}
