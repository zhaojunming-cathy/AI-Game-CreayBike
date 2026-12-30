import {launch,prep} from './browser.mjs';
const browser=await launch();
try {
  const page=await prep(browser,+process.env.WIDTH||1152,+process.env.HEIGHT||744);
  await page.goto((process.env.BASE||'http://127.0.0.1:5173')+'/qa/art/ocean.html?still&quality='+(process.env.QUALITY||'high')+(process.env.WORLD?'&world':''));
  await page.waitForFunction(()=>window.oceanInfo,{},{timeout:12000});
  console.log(await page.evaluate(()=>window.oceanInfo));
  for(const shot of process.argv.slice(2)) {
    const [view,time]=shot.split('-');
    await page.evaluate(([name,at])=>window.viewOcean(name,at),[view,Number(time||1)]);
    await page.screenshot({path:'qa/art/ocean-'+shot+'.jpg',quality:96});
  }
  if(process.env.BENCH)console.log(await page.evaluate(()=>window.testOcean(120)));
  if(page.errors.length) throw new Error(page.errors.join('\n'));
} finally {await browser.close()}
