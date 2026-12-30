import {chromium} from 'playwright'
import {existsSync} from 'node:fs'
export async function launch(overrides={}){
 const channel=process.env.CHROMIUM_BIN ? {executablePath:process.env.CHROMIUM_BIN}:existsSync('/Applications/Google Chrome.app')?{channel:'chrome'}:{}
 return await chromium.launch({...channel,headless:true,args:['--enable-gpu','--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows','--no-first-run','--no-default-browser-check'], ...overrides})
}
export async function prep(b,width=1200,height=768,opts={}){
 const p=await b.newPage({viewport:{width,height},deviceScaleFactor:1,...opts})
 p.errors=[]
 p.on('pageerror',e=>{console.error(e);p.errors.push(e.message)})
 p.on('console',m=>{if(['error','warning'].includes(m.type())) console.log(m.type(),m.text().slice(0,1600));if(m.type()==='error')p.errors.push(m.text())})
 return p
}
export async function hardware(page){
 console.log(await page.evaluate(()=>{let gl=document.createElement('canvas').getContext('webgl2');return [navigator.userAgent,gl?.getParameter(gl.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL)]}))
}
