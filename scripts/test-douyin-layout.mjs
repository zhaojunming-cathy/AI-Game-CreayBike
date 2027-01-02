// Exercise the actual touch regions, including their clipped positions as
// content scrolls. The host capsule must never hide a visible button.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {runGame} from './douyin-harness.mjs'

const bundle=await readFile('work/douyin-test/game.js','utf8')
const sizes=[[568,320],[640,360],[667,375],[720,360],[812,375],[852,393],[896,414],[932,430],[1024,768],[1280,720]]
const insets=[[0,8,0],[44,4,21],[59,69,16]]
const label=n=>n.id||n.dataset.do||n.dataset.part||n.textContent.slice(0,10)||n.className
let views=0

function check(game){
  const {areas,layout}=game.ui
  const {cap,width,height}=layout
  const where=layout.w+'×'+layout.h+' capsule y='+Math.round(cap.top*layout.scale)+' '+game.state.page
  // Dragging a scroll pane or model intentionally starts over its buttons.
  const controls=areas.filter(a=>a.kind!=='scroll'&&a.kind!=='model')
  assert.ok(controls.length,where+' has no controls')
  for(const [i,{x,y,w,h,node}] of controls.entries()){
    const item=where+' '+label(node)
    assert.ok(x+w<=cap.left||x>=cap.right||y+h<=cap.top||y>=cap.bottom,item+' under capsule')
    assert.ok(x>=0&&y>=0&&x+w<=width+.001&&y+h<=height+.001,item+' off screen')
    for(const b of controls.slice(0,i)){
      const dx=Math.min(x+w,b.x+b.w)-Math.max(x,b.x)
      const dy=Math.min(y+h,b.y+b.h)-Math.max(y,b.y)
      // The original controls have a small amount of touch slop.
      assert.ok(dx<=3||dy<=3,item+' overlaps '+label(b.node))
    }
  }
  views++
}

async function exercise([width,height],[left,top,bottom]){
  const safeArea={left,right:width-left,top:0,bottom:height-bottom}
  const menu={left:width-86,right:width-8,top,bottom:top+32}
  const game=await runGame(bundle,{width,height,safeArea,menu})
  const click=async selector=>{await game.click(selector);check(game)}
  const scroll=async (selector,dy)=>{await game.scroll(selector,dy);check(game)}
  check(game)
  assert.equal(game.ui.document.querySelector('#installGame,#installPanel,#installSettings,#expand'),null)
  await click('#sound')
  assert.equal(game.state.muted,true)
  await click('#sound')
  assert.equal(game.state.muted,false)
  await click('#collection-open')
  await click('#collection-ember')
  await click('#collection-action')
  await click('#collection-effects')
  if(game.state.preview){
    await click('#collection-shards')
    await click('#collection-cancel')
    await click('#collection-trial')
    await click('#collection-complete')
    assert.equal(game.state.trial,'ember')
    await click('#collection-normal')
  }
  await click('#collection-back')
  await click('#settings')
  for(let i=0;i<5;i++){
    await scroll('#helpPanel',62)
    assert.equal(game.state.sensitivity,100,'scrolling settings changed the sensitivity')
  }
  await click('#closeHelp')
  await click('#campNav [data-do=career]')
  for(const page of ['trial','challenge','expedition','profile','garage']){
    await click('#hubNav [data-do='+page+']')
  }
  for(const tab of ['appearance','rider','performance']){
    await click('[data-do=garage-'+tab+']')
    await scroll('.gear-list',31)
  }
  await click('#leaveHub')
  await click('#go')
  await game.tick(7)
  check(game)
  await click('#pause')
  await click('#continue')
  await game.tick(890)
  check(game)
  await click('#openSplits')
  await click('#closeSplits')
  await click('#watch')
  await game.tick(7)
  check(game)
}

for(const size of sizes){
  for(const inset of insets)await exercise(size,inset)
  console.log(size.join('×'),views,'views checked')
}
console.log('Douyin layouts passed ·',views,'views')
