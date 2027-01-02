import {build} from 'esbuild'
import {makeArt} from './douyin-art.mjs'

export const wechatPacks=['ground','meadow','sky','canopy','ocean','audio'].map(name=>({
  name,root:(name==='audio'?'':'assets/')+name+'/'
}))

export async function bundleGame(output,test=false,{preview=false,platform='douyin',unitId=''}={}){
  if(!['douyin','wechat'].includes(platform)||preview&&(platform!=='douyin'||unitId))throw Error('Invalid minigame reward configuration')
  const {shell,atlas}=await makeArt(output)
  const {outputFiles}=await build({
    entryPoints:['src/douyin/main.js'],write:false,
    platform:'neutral',format:'iife',target:'es2019',bundle:true,minify:!test,
    mainFields:['module','main'],legalComments:'inline',
    // Both minigames share the Douyin renderer/quality path. The concrete
    // host determines the storage, asset packages and rewarded video API.
    define:{__WECHAT_PACKS__:JSON.stringify(platform==='wechat'?wechatPacks.map(x=>x.name):[]),
      __REWARD_PREVIEW__:String(preview),
      __MINIGAME_PLATFORM__:JSON.stringify(platform),__REWARD_UNIT__:JSON.stringify(unitId),
      ...(platform==='wechat'?{tt:'wx'}:{}),'import.meta.env.MODE':'"douyin"','import.meta.env.BASE_URL':'""','__CLOUDBREAK_TEST__':String(test),
      '__CLOUDBREAK_SHELL__':JSON.stringify(shell),'__CLOUDBREAK_ATLAS__':JSON.stringify(atlas)},
    loader:{'.bin':'dataurl','.hdr':'binary','.css':'empty'},inject:['src/douyin/compat.js','src/douyin/browser.js']
  })
  return outputFiles[0].contents
}
