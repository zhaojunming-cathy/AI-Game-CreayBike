import {build} from 'esbuild'
import {makeArt} from './douyin-art.mjs'

export async function bundleGame(output,test=false){
  const {shell,atlas}=await makeArt(output)
  const {outputFiles}=await build({
    entryPoints:['src/douyin/main.js'],write:false,
    platform:'neutral',format:'iife',target:'es2019',bundle:true,minify:!test,
    mainFields:['module','main'],legalComments:'inline',
    define:{'import.meta.env.MODE':'"douyin"','import.meta.env.BASE_URL':'""','__CLOUDBREAK_TEST__':String(test),
      '__CLOUDBREAK_SHELL__':JSON.stringify(shell),'__CLOUDBREAK_ATLAS__':JSON.stringify(atlas)},
    loader:{'.bin':'dataurl','.hdr':'binary','.css':'empty'},inject:['src/douyin/compat.js','src/douyin/browser.js']
  })
  return outputFiles[0].contents
}
