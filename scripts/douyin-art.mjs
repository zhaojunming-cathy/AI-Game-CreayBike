import sharp from 'sharp'
import {openSync} from 'fontkit'
import {parseHTML} from 'linkedom/worker'
import {readFile} from 'node:fs/promises'
import {join} from 'node:path'
import {trailBadge} from '../src/ui/badges.js'
import {worlds} from '../src/world/routes.js'

// Extract the actual SVGs and the typeface shipped by the web game. Douyin's
// image decoder does not need SVG, CSS or WOFF support at runtime.
export async function makeArt(output){
  const html=await readFile('index.html','utf8')
  // Take only the game tree. The web-only installation dialog is outside
  // #app, and its launch buttons should not exist in the minigame either.
  const app=parseHTML(html).document.getElementById('app')
  for(const node of app.querySelectorAll('#installGame,#installSettings,#installPanel,#expand'))node.remove()
  const shell='<html><head></head><body data-screen="load">'+app.outerHTML.replace(/>\s*\n\s*</g,'><')+'</body></html>'
  const file=name=>join(output,'assets/ui',name+'.png')
  const colors={white:'#ffffff',acid:'#dcfc63',ink:'#112027',gold:'#ffcd65',mist:'#c2d3d5'}
  const size=64,cols=16
  const icons={},pieces=[]
  function append(name,viewBox,content,color,stroke=1.8){
    const n=pieces.length,x=n%cols*size,y=Math.floor(n/cols)*size
    icons[name]=[x,y]
    pieces.push('<svg x="'+x+'" y="'+y+'" width="64" height="64" viewBox="'+viewBox+'" fill="none" stroke="'+color+
      '" stroke-linecap="round" stroke-linejoin="round" stroke-width="'+stroke+'">'+content.replaceAll('currentColor',color)+'</svg>')
  }
  const symbols=html.matchAll(/<symbol id="(?:i-)?([^"]+)" viewBox="([^"]+)">([\s\S]*?)<\/symbol>/g)
  for(const [,id,box,paths] of symbols){
    if(id==='install'||id==='full'||id==='exit')continue
    for(const [key,color] of Object.entries(colors))append(id+'-'+key,box,paths,color)
  }
  for(const [i,region] of worlds.entries()){
    for(const earned of [false,true]){
      const color=earned?region.accent:'#96abb5'
      const content=trailBadge(i,earned).replace(/^<svg[^>]+>|<\/svg>$/g,'')
        .replace('class="edge"',earned?'fill="#203d42"':'fill="#102631"')
      append('badge'+i+'-'+(earned?'lit':'off'),'0 0 64 64',content,color,2.1)
    }
  }
  const wrap=(w,h,content)=>Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'">'+content+'</svg>')
  await sharp(wrap(cols*size,Math.ceil(pieces.length/cols)*size,pieces.join(''))).png().toFile(file('icons'))
  const lockup=html.match(/class="launch-title"[^>]*>([\s\S]*?)<\/div>/)[1]
  for(const [,id,w,h,paths] of lockup.matchAll(/<svg( class="lockup")? viewBox="0 0 (\d+) (\d+)"[^>]*>([\s\S]*?)<\/svg>/g)){
    await sharp(wrap(w*2,h*2,'<g fill="'+(id?colors.acid:'#fff')+'" transform="scale(2)">'+
      paths.replaceAll('currentColor','#fff')+'</g>')).png().toFile(file(id?'lockup':'title'))
  }
  const font=openSync('node_modules/@fontsource/barlow-condensed/files/barlow-condensed-latin-800-italic.woff2')
  const glyphs={},out=[]
  const em=72,cell=96
  for(const char of ' 0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz:./+–-'){
    const glyph=font.glyphForCodePoint(char.codePointAt(0))
    const x=out.length%12*cell,y=Math.floor(out.length/12)*cell
    glyphs[char]=[x,y,glyph.advanceWidth/font.unitsPerEm]
    out.push('<path fill="white" transform="translate('+(x+8)+' '+(y+72)+') scale('+em/font.unitsPerEm+' '+(-em/font.unitsPerEm)+')" d="'+glyph.path.toSVG()+'"/>')
  }
  await sharp(wrap(12*cell,Math.ceil(out.length/12)*cell,out.join(''))).png().toFile(file('type'))
  return {shell,atlas:{icons,glyphs}}
}
