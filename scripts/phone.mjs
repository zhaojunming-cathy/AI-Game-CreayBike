// Optional phone preview on a trusted LAN. No shared directory, dependencies or
// reference material. Snapshot the standalone game on startup, serve one path.
import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {randomBytes} from 'node:crypto'
import {networkInterfaces} from 'node:os'
import {isIPv4} from 'node:net'
import {pathToFileURL} from 'node:url'
import {once} from 'node:events'
import qrcode from 'qrcode-generator'

function isPrivate(ip){
  if(!isIPv4(ip))return false
  const [a,b]=ip.split('.').map(Number)
  return a===10||(a===192&&b===168)||(a===172&&b>=16&&b<32)
}
export function hosts(devices=networkInterfaces()){
  const list=[]
  for(const [name,interfaces] of Object.entries(devices)){
    if(!interfaces||/^(?:utun|tun|tap|wg\d|lo\d|docker|bridge|veth|vmnet|vbox|zt\d|tailscale)/i.test(name))continue
    for(const {internal,address} of interfaces){
      if(!internal&&isPrivate(address))list.push({name,address})
    }
  }
  const preference=k=>/^(en0|wi-?fi|wl)/i.test(k.name)?1:0
  return list.sort((a,b)=>preference(b)-preference(a))
}

export function qrCode(url){
  const qr=qrcode(0,'M')
  qr.addData(url)
  qr.make()
  return qr.createASCII(1,4)
}

export async function servePhone({host='127.0.0.1',port=0,html}={}){
  if(host!=='127.0.0.1'&&!isPrivate(host))throw Error('仅支持回环地址或电脑的局域网 IPv4 地址。')
  if(!Number.isSafeInteger(port)||port<0||port>65535)throw Error('端口无效。')
  const content=html??await readFile(new URL('../deliverables/Cloudbreak.html',import.meta.url))
  const path='/'+randomBytes(9).toString('base64url')+'/'
  const server=createServer((req,res)=>{
    res.setHeader('Cache-Control','private, no-store')
    res.setHeader('Referrer-Policy','no-referrer')
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('X-Frame-Options','DENY')
    if(req.headers.host!==host+':'+server.address().port||req.url.split('?',1)[0]!==path){
      res.writeHead(404);res.end();return
    }
    if(req.method!=='GET'&&req.method!=='HEAD'){
      res.writeHead(405,{Allow:'GET, HEAD'});res.end();return
    }
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Content-Length':content.length})
    res.end(req.method==='HEAD'?undefined:content)
  })
  server.listen({host,port,exclusive:true})
  await once(server,'listening')
  const url='http://'+host+':'+server.address().port+path
  return {url,code:qrCode(url),close:()=>new Promise(resolve=>{server.close(resolve);server.closeAllConnections()})}
}

async function main(){
  const list=hosts(),args=process.argv.slice(2)
  if(args.some(a=>!/^--(?:loopback|host=[\d.]+|port=\d+)$/.test(a)))throw Error('支持 --loopback、--host=内网地址 和 --port=端口。')
  const value=k=>args.find(s=>s.startsWith('--'+k+'='))?.split('=')[1]
  const host=args.includes('--loopback')?'127.0.0.1':value('host')||list[0]?.address
  if(!host||host!=='127.0.0.1'&&!list.some(i=>i.address===host))throw Error('未找到指定的局域网 IPv4 地址。请连接 Wi-Fi，或使用 npm run preview 在本机试玩。')
  const port=Number(value('port')??4188)
  const game=await servePhone({host,port})
  console.log(host==='127.0.0.1'?'仅此电脑可访问':'在同一个可信局域网内用手机扫码，建议使用横屏。')
  console.log(game.url)
  for(const line of game.code.split('\n'))console.log(process.stdout.isTTY?'\x1b[97;40m'+line+'\x1b[0m':line)
  if(host!=='127.0.0.1'&&list.length>1){
    console.log('其他可选地址 '+list.filter(i=>i.address!==host).map(i=>i.name+' '+i.address).join(' / '))
    console.log('切换地址先退出，再运行 npm run phone -- --host=所选地址')
  }
  console.log('只提供当前离线游戏文件。按 Ctrl+C 关闭服务，重启会更换链接。')
  for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>game.close())
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  main().catch(e=>{
    console.error(e.code==='ENOENT'?'未找到游戏文件，请先运行 npm run build。':
      e.code==='EADDRINUSE'?'端口被占用，可使用 npm run phone -- --port=0 自动选择端口。':e.message)
    process.exitCode=1
  })
}
