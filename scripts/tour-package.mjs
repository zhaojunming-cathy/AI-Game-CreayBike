// Allowlist the game, tooling, licenses and technical evidence. User files,
// personal paths and footage used for comparison do not belong in this kit.
import {copyFile,mkdir,mkdtemp,readdir,readFile,rename,rm,stat,writeFile} from 'node:fs/promises'
import {createReadStream,existsSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {resolve,relative,join} from 'node:path'
import assert from 'node:assert/strict'
import {routes} from '../src/world/routes.js'

const root=resolve('deliverables'),tour=join(root,'Tour')
await mkdir(tour,{recursive:true})
const tmp=await mkdtemp(join(root,'.tour-'))
const media=process.argv.includes('--media')
const approved=new Map([
  ['src',/^(?:[\w/-]+\.(?:js|css|bin)|pwa\/helmet(?:-mask)?\.webp)$/],
  ['public',/^(?:[\w/-]+\.(?:hdr|webp|svg)|manifest\.webmanifest|install\/(?:coast|coast-touch|mirage|mirage-wide)\.jpg)$/],
  ['scripts',/^[\w/-]+\.(?:js|mjs|md|css|html|py|cpp|sh)$/],
  ['tests',/^[\w./-]+\.mjs$/],
  ['docs',/^(?:(?:CLASSIC|ARCHITECTURE|CREDITS|GAME-DESIGN|INTERFACE-VALIDATION|MOBILE|REFERENCE|REPRODUCE|RIDING|STREAMING|VALIDATION|canopy|ocean-credits|sky-credits|TOUR-ENGINEERING|TOUR-VALIDATION)\.md|windward\.svg)$/],
  ['qa/interface',/^report\.json$/],
  ['qa/art',/^[\w-]+\.(?:mjs|js|html|md)$/],
  ['qa/tour',/^(?:report|cadence|journey|controls|seeds|clearance|engines|guide|handling|keyboard|screens|media|inputs|context)\.json$/]
])
const entries=['README.md','THIRD_PARTY_LICENSES.txt','.gitignore','index.html','game.js','style.css',
  'package.json','package-lock.json','vite.config.js','qa/terrain.html','qa/terrain.js','qa/shots/.gitkeep']
const pictureNames=['01-home','02-career','03-atlas','04-garage','05-challenge','06-expedition',
  '07-first-ride','08-stars','09-sectors','10-replay','11-freestyle','12-trick-score','13-fork',
  '14-coast-trophy','15-rival','16-finish','17-champion','18-rider-profile','19-precision',
  ...routes.map((t,i)=>'trail-'+String(i+1).padStart(2,'0')+'-'+t.id)]
const screenshots=pictureNames.map(s=>s+'.jpg')
const files=['Cloudbreak.html','README.md','THIRD_PARTY_LICENSES.txt']
async function list(base,recursive=true) {
  const items=await readdir(base,{withFileTypes:true,recursive})
  return items.filter(d=>d.isFile()&&!d.name.startsWith('.'))
    .map(d=>relative(base,resolve(d.parentPath,d.name)).replaceAll('\\','/')).sort()
}
async function sha(path){
  const hash=createHash('sha256')
  for await(const chunk of createReadStream(path))hash.update(chunk)
  return hash.digest('hex')
}
async function archive(base,name,members) {
  const dest=join(tmp,name)
  const paths=[...members].sort()
  assert.equal(new Set(paths).size,paths.length)
  assert.ok(paths.length)
  for(const file of paths){
    assert.match(file,/^[\w.][\w./-]+$/)
    const legacyEntry=base==='dist'&&file==='deliverables/Cloudbreak.html'
    if(!legacyEntry)assert.doesNotMatch(file,/(?:^|\/)(?:\.\.|node_modules|\.git|originals|analysis|work|deliverables|dist)(?:\/|$)/)
    const path=resolve(base,file)
    assert.ok((await stat(path)).isFile())
    if(/\.(?:js|mjs|md|css|cpp|html|txt|json|sh|py)$/.test(file)){
      const data=await readFile(path,'utf8')
      assert.doesNotMatch(data,/\/(?:Users|home)\/[^/\s]+\/|\/private\/var\/folders\//,'Machine-local path in '+file)
    }
  }
  execFileSync('zip',['-X','-q','-6',dest,'-@'],{cwd:base,input:paths.join('\n')+'\n'})
  execFileSync('unzip',['-tq',dest])
  const listing=execFileSync('unzip',['-Z1',dest],{encoding:'utf8'}).trim().split('\n').sort()
  assert.deepEqual(listing,paths)
  console.log(name,listing.length,'files,',(await stat(dest)).size,'bytes')
  files.push(name)
}

try{
  for(const [dir,allow] of approved) {
    if(!existsSync(dir)&&['qa/tour','qa/interface'].includes(dir))continue
    const candidates=await list(dir,!['docs','qa/art','qa/tour'].includes(dir))
    for(const file of candidates) {
      if(allow.test(file))entries.push(dir+'/'+file)
      else if(['src','public','tests','scripts'].includes(dir))throw Error('Unexpected project file in '+dir+': '+file)
    }
  }
  await archive('.','Cloudbreak-source.zip',entries)
  const web=await list('dist')
  for(const key of ['index.html','THIRD_PARTY_LICENSES.txt','mark.svg','sw.js','manifest.webmanifest',
    'install/summit-apple-180.png','Cloudbreak.html','deliverables/Cloudbreak.html'])assert.ok(web.includes(key),key)
  for(const file of web)assert.match(file,/^(?:index\.html|(?:deliverables\/)?Cloudbreak\.html|sw\.js|manifest\.webmanifest|install\/[\w-]+\.(?:jpg|png)|THIRD_PARTY_LICENSES\.txt|mark\.svg|assets\/[\w./-]+\.(?:js|css|hdr|webp|woff2|bin))$/)
  await archive('dist','Cloudbreak-web.zip',web)
  await copyFile(join(root,'Cloudbreak.html'),join(tmp,'Cloudbreak.html'))
  await copyFile('THIRD_PARTY_LICENSES.txt',join(tmp,'THIRD_PARTY_LICENSES.txt'))
  const hasPhotos=existsSync(join(tour,'screenshots'))
  const guide='Cloudbreak-Guide.html',film='Cloudbreak-Tour.mp4',preview='Cloudbreak-Preview.mp4'
  const hasGuide=existsSync(join(tour,guide)),hasFilm=existsSync(join(tour,film))
  const hasPreview=existsSync(join(tour,preview))
  if(media)assert.ok(hasGuide&&hasPhotos&&hasFilm,'Generate the field guide, album and film before packaging with --media')
  if(hasPhotos)await archive(join(tour,'screenshots'),'Cloudbreak-screenshots.zip',screenshots)
  if(hasGuide)await copyFile(join(tour,guide),join(tmp,guide))
  const notes=`# 云脊速降 · 四山巡回

解压后双击 [Cloudbreak.html](Cloudbreak.html)。推荐在启用硬件加速的桌面 Chrome 或 Edge 中打开。游戏无需账户或网络，要求 WebGL 2。
${hasGuide?'\n打开[骑行手册](Cloudbreak-Guide.html)可看 16 条路线的实机图、坡度、选线、配车和赛事目标。请将手册与游戏保存在同一目录。\n':''}
## 第一趟

按 Enter 从海岸出发。W 踩踏，A、D 转向，S 刹车。第一跳松开转向，落地后稍向左靠，瞄准两面橙旗之间的空隙。第一场骑到终点即可解锁下一关。

- 在「选道骑行」中直接选择四个地区的任意路线。「花式赛」推荐赤岩峡谷的蜃楼飞台。「自由骑行」可以指定天气。
- 按住左 Shift 压车，在黄箭头处按空格起跳。离地后按 Z 甩尾，左 Shift + Z 转体，Q + Z 做桌面，X + Z 做车把旋转。收招后平稳落地得分。
- 车库中可拖动车身旋转，双指缩放或点放大镜查看细节。「性能」「外观」「骑手」可分别复原，改装后可直接试骑。
- V 切换跟车和第一人称，P 暂停，R 重试，M 静音，H 隐藏信息。营地设置可以调低镜头晃动、改键或切换辅助。
- 谨慎进入「山野远征」，三次摔车用尽救援就会结束本次远征。每次到营地可以选择补给和下一程的难度。
- 档案保存在本机当前浏览器。切换浏览器、路径、端口或清理数据前，请在「档案」中导出存档。导入会合并进度，回放和设置仅留在原浏览器。

## 版本说明

这是单人离线版，提供本机成绩与个人最佳幽灵。手机和实体手柄的表现仍需实机验证。完整源码包里的 README.md、docs/TOUR-ENGINEERING.md 与 docs/INTERFACE-VALIDATION.md 说明了安装、关卡扩展和本版测试范围。
`
  await writeFile(join(tmp,'README.md'),notes)
  const play=['Cloudbreak.html','README.md','THIRD_PARTY_LICENSES.txt']
  if(hasGuide)play.push(guide)
  await archive(tmp,'Cloudbreak-Play.zip',play)
  if(hasGuide)files.push(guide)
  const lines=[]
  for(const file of files)lines.push(await sha(join(tmp,file))+'  '+file)
  if(hasFilm)lines.push(await sha(join(tour,film))+'  '+film)
  if(hasPreview)lines.push(await sha(join(tour,preview))+'  '+preview)
  if(hasPhotos)for(const f of screenshots)lines.push(await sha(join(tour,'screenshots',f))+'  screenshots/'+f)
  await writeFile(join(tmp,'SHA256SUMS.txt'),lines.join('\n')+'\n')
  for(const f of [...files,'SHA256SUMS.txt'])await rename(join(tmp,f),join(tour,f))
  const legacyFile=join(root,'SHA256SUMS.txt')
  if(existsSync(legacyFile)){
    // The normal build writes only the new offline HTML at the old root.
    // Preserve every historical video, archive and checksum.
    const text=await readFile(legacyFile,'utf8')
    const line=await sha(join(root,'Cloudbreak.html'))+'  Cloudbreak.html'
    const update=text.replace(/^[a-f0-9]{64}  Cloudbreak\.html$/m,line)
    if(update!==text)await writeFile(legacyFile,update)
  }
  console.log('Prepared',lines.length,'validated entries in deliverables/Tour')
}finally{
  await rm(tmp,{recursive:true,force:true})
}
