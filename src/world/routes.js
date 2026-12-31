import {random} from '../math.js'

export const worlds = [
  {id:'coast', name:'翡翠海岸', title:'Emerald Coast', accent:'#dbfa76', height:501, advice:'看向落点，越过临海刀脊。'},
  {id:'forest', name:'雾隐森林', title:'Mistwood', accent:'#91e4b7', height:1125, advice:'在松林里提前收速，给出弯留足空间。'},
  {id:'canyon', name:'赤岩峡谷', title:'Redstone Canyon', accent:'#ffac73', height:1560, advice:'砂砾会吞掉速度，找准岩台的起跳点。'},
  {id:'alpine', name:'极境雪峰', title:'Polar Divide', accent:'#ade3ff', height:2670, advice:'在雪地完成制动，稳住方向滑过冰带。'}
]

export const weatherNames = {clear:'晴昼', mist:'云雾', rain:'雨幕', dusk:'落日', night:'夜骑', snow:'降雪'}

// Heights are vertical metres. Each authored sequence of eastings describes
// the plan view. Pitch weights divide the descent between those same turns.
// Fork markers give the apex and the side of the faster, narrower line.
function route(id,name,world,seed,length,drop,turns,pitches,jumps,forks,bridges,weather,feature) {
  return {id,name,world,seed,length,drop,turns,pitches,jumps,forks,bridges,weather,feature}
}

export const routes = [
  route('windward','风岬线',0,0,1600,429,[],[],[],[],[],'clear','沿花坡直下，穿越天然石拱与白瀑。'),
  route('halcyon','林谷线',0,11,1620,388,
    [0,-12,41,66,24,-32,-14,39,53,-13,-61,-32,12,3,56,17,-21,0],
    [4,3,2,1,5,2,3,4,1,2,2,4,3,1,5,3,2],
    [118,386,512,802,1130,1385],[[266,1],[958,-1]],[[607,656],[1481,1530]],'mist','穿过林间栈桥，抢占两个分岔处的内线。'),
  route('spray','飞瀑线',0,27,1460,420,
    [0,24,85,109,35,-12,18,77,54,-9,-40,12,55,26,7],
    [5,2,4,3,4,1,2,5,2,3,4,2,2,4],
    [94,212,458,685,838,1004,1267,1370],[[337,-1],[1124,1]],[[551,603]],'clear','用短促的压车衔接八次腾空。'),
  route('tide','潮汐长脊',0,39,1820,450,
    [0,-24,-87,-34,23,78,65,18,59,114,46,-36,-89,-72,-7,43,-18,-26,18,62,54,2],
    [3,1,4,2,2,5,1,3,5,2,4,2,4,1,3,3,1,5,2,2,4],
    [131,360,479,769,1083,1325,1679],[[235,1],[904,1],[1459,-1]],[[590,654],[1154,1212]],'dusk','在退潮前横穿群岛，完成海岸的长距离决赛。'),
  route('cedar','冷杉坡',1,50,1248,305,
    [0,21,-8,-46,-22,13,56,42,11,-21,-46,-19,34,25,-12,-54,-42,0],
    [3,2,2,1,3,2,5,2,4,1,3,4,2,2,1,4,3],
    [148,452,715,944,1150],[[296,-1],[838,1]],[[535,596]],'clear','树影下有两条车辙，松开方向再切入。'),
  route('creek','溪谷木道',1,61,1380,288,
    [0,-24,-46,-15,18,-9,-55,-64,-20,21,65,46,0,-31,-11,28,62,21,-22,5],
    [3,1,1,2,3,4,2,3,1,2,2,1,3,4,3,2,3,1,1],
    [178,498,771,1095],[[352,1],[930,-1]],[[65,114],[589,673],[1186,1280]],'rain','湿木板抓地力低，进桥前完成转向。'),
  route('switch','回声发卡',1,77,1490,355,
    [0,-4,34,56,13,-23,-1,49,53,10,-24,-49,-15,32,67,31,-12,10,49,22,-29,-43,-13,24,0],
    [5,2,1,2,3,2,3,1,4,2,3,4,2,3,1,4,2,3,2,4,3,2,4,2],
    [110,395,610,870,1146,1350],[[243,-1],[734,1],[1013,-1]],[[1231,1275]],'mist','听见刹车摩擦后松开，利用回弹衔接连续弯。'),
  route('owls','夜枭巡林',1,87,1680,401,
    [0,37,64,15,-15,31,42,-8,-65,-16,-41,-54,-2,37,14,-38,-79,-32,13,69,33,-27,-46,12],
    [4,1,3,2,3,4,1,3,4,3,4,1,2,5,2,2,3,2,3,2,5,3,2],
    [99,286,540,821,1109,1334,1564],[[410,1],[956,-1],[1443,1]],[[643,722],[1196,1249]],'night','跟随车灯和反光路标，从林场骑到山脚。'),
  route('ember','丹霞台地',2,98,1330,343,
    [0,32,94,127,59,-26,-46,38,75,21,-48,-70,15,80,47,0],
    [4,2,3,2,5,1,4,2,2,4,3,5,2,4,2],
    [133,277,529,683,943,1098,1241],[[399,1],[807,-1]],[],'clear','岩台的落差很大，观察下一片砂砾的位置。'),
  route('kiln','旧矿道',2,106,1512,372,
    [0,-28,-72,-57,0,67,34,-28,-64,-26,57,91,74,17,-27,-58,5,51,26],
    [3,2,4,1,2,4,2,4,3,3,5,1,3,1,4,3,1,3],
    [173,467,833,1114,1398],[[310,-1],[705,1],[1256,-1]],[[70,114],[555,629],[933,1021]],'dusk','跨越三座木桥，留意桥头的收窄。'),
  route('mirage','蜃楼飞台',2,115,1440,436,
    [0,6,39,60,31,5,-44,-10,48,112,84,36,-12,-86,-61,0],
    [4,1,5,1,4,3,4,1,4,2,2,5,1,4,3],
    [95,207,322,566,693,803,1038,1151,1353],[[444,1],[914,1]],[[1225,1269]],'clear','在九个起跳点之间选择贴地或高飞。'),
  route('furnace','赤壁天堑',2,129,1812,473,
    [0,-17,39,101,63,15,-54,-96,-49,12,80,101,47,8,-18,41,59,-14,-59,-13,48,69,13],
    [3,3,5,2,2,4,3,2,1,4,3,2,4,1,2,4,6,1,4,3,2,4],
    [132,373,665,908,1034,1301,1533,1713],[[255,-1],[788,1],[1170,-1],[1423,1]],[[456,534]],'dusk','连续四次选线，穿过峡谷最后一座石门。'),
  route('rime','霜原',3,143,1304,319,
    [0,15,68,97,54,-24,-54,-19,33,52,1,-42,-30,10,0],
    [3,2,3,1,2,4,2,3,4,1,2,2,4,3],
    [136,445,630,927,1168],[[280,-1],[775,1]],[[1023,1072]],'clear','宽雪坡上练习提前制动，平稳滑过蓝冰。'),
  route('glacial','裂冰川',3,156,1520,414,
    [0,-22,15,77,42,6,-57,-115,-38,15,36,7,-69,-93,-37,24,85,70,19],
    [5,4,2,3,4,1,2,2,5,2,4,3,1,4,2,3,2,4],
    [120,415,710,942,1187,1411],[[267,1],[577,-1],[1060,-1]],[[803,859],[1287,1332]],'snow','顶着落雪掠过冰川，靠近旗门再做小修正。'),
  route('aurora','极光山口',3,170,1630,402,
    [0,57,93,52,-26,-111,-73,-15,40,24,-31,-65,3,68,88,40,-22,-76,-21,10],
    [3,1,2,4,5,2,3,1,2,4,3,3,2,5,3,2,3,4,1],
    [88,347,551,793,1050,1309,1510],[[227,-1],[920,1],[1180,1]],[[632,707],[1411,1454]],'night','沿反光旗门飞越雪线上的夜色。'),
  route('summit','天际终章',3,184,1830,502,
    [0,19,75,33,-36,-73,-9,18,69,82,48,-33,-78,-11,55,14,-22,-49,34,96,70,26,0],
    [4,3,1,4,3,2,4,2,3,5,3,3,1,2,4,1,5,3,2,2,4,3],
    [145,378,646,793,1043,1300,1511,1732],[[265,1],[506,-1],[905,-1],[1409,1]],[[1146,1228],[1589,1650]],'snow','完成四座山的最后一场速降，追上红衣骑手。')
]

export const routeById = new Map(routes.map(r => [r.id,r]))

// Each region draws from a different deck. Three 80 m spans connect a
// neutral entry to a neutral exit. Feature windows leave a full landing
// and enough space to line up before the next fork or bridge.
const blocks={
  sweep: {x:[.55,.92,.22],y:[3,1.3,2.4],jumps:[104]},
  roll:  {x:[.21,-.48,-.09],y:[2.9,1.5,3.1],jumps:[68,177]},
  ridge: {x:[.86,.42,.04],y:[2.1,2.8,2.2],fork:129},
  hairpin:{x:[.66,-.42,.06],y:[1.8,1.5,3.9],fork:86},
  gully: {x:[.63,.93,.34],y:[2.7,1.8,1.8],bridge:[115,169],jumps:[52]},
  ladder:{x:[.09,.43,-.13],y:[1.8,2.7,3.2],bridge:[35,106],jumps:[170]},
  edge:  {x:[.21,.79,.29],y:[2.5,3.3,1.6],fork:169,jumps:[61]},
  slalom:{x:[-.6,.39,-.23],y:[1.8,2.2,2.1],jumps:[143]}
}
const decks=[
  ['sweep','ridge','gully','roll','sweep','edge','slalom'],
  ['ladder','slalom','ridge','gully','hairpin','slalom','edge'],
  ['roll','edge','sweep','gully','roll','hairpin','ridge'],
  ['sweep','ladder','edge','slalom','gully','ridge','hairpin']
]
const campRoutes=[
  ['海天长坡','浮岛双台','潮沟栈桥','海岬折返'],
  ['林隙下切','落叶飞台','杉影木道','密林连弯'],
  ['干河床','赤沙飞台','风蚀栈桥','断崖折返'],
  ['雪原直降','云上跳台','冰川栈道','雪脊回旋']
]

export function wildRoute(seed, world, risk = 0) {
  const rand=random(seed)
  const count=3+Math.floor(rand()*3)+risk
  const turns=[0], pitches=[], jumps=[], forks=[], bridges=[], sequence=[]
  const forcedFork=1+Math.floor(rand()*(count-1-risk))
  let direction=rand()>.5?1:-1
  for(let block=0;block<count;block++){
    const at=240*block
    const needFork=block===forcedFork || (risk && block===count-1 && forks.length<2)
    const pool=decks[world].filter(name=>name!==sequence.at(-1) &&
      (block!==0||blocks[name].jumps) && (!needFork||blocks[name].fork))
    const name=pool[Math.floor(rand()*pool.length)]
    const part=blocks[name]
    const wide=world===1?43:59
    const scale=26+rand()*(wide-26)+risk*4
    if(rand()<.66)direction*=-1
    sequence.push(name)
    for(let i=0;i<3;i++){
      const swing=part.x[i]+(rand()-.5)*.16
      turns.push(Math.round(direction*scale*swing))
      pitches.push(part.y[i]*(.81+.38*rand()))
    }
    const jitter=()=>Math.floor(rand()*15)-7
    for(const lip of part.jumps||[]) jumps.push(at+lip+jitter())
    if(part.fork)forks.push([at+part.fork+jitter(),rand()>.5?1:-1])
    if(part.bridge){
      const delta=jitter()
      bridges.push(part.bridge.map(s=>at+s+delta))
    }
  }
  const type=bridges.length>=2?2:sequence.includes('roll')?1:
    sequence.some(n=>n==='hairpin'||n==='slalom')?3:0
  const weather=['clear','mist','dusk',world===3?'snow':'rain','night'][Math.floor(rand()*5)]
  const result=route('wild-'+world+'-'+seed+'-'+risk,campRoutes[world][type],world,seed,count*240,
    Math.round(count*(49+rand()*16+risk*5)),turns,pitches,jumps,forks,bridges,weather,
    risk?'陡坡窄门，完成后获得双倍里程分。':'沿山脊探索下一处营地。')
  return {...result,risk,sequence}
}
