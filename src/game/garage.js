// Dimensions are gameplay tuning, with independent trade-offs. Neutral
// parts multiply their respective response by one.
export const bikes = [
  {id:'trail', name:'林道', model:'Drift 29', summary:'轻巧转向，容易修正走线。', color:'#31c4ad',
    turn:1.09, stable:.97, drive:1.06, lift:1, travel:.96, top:30.4, wheelbase:1, bar:1},
  {id:'enduro', name:'耐力', model:'Traverse', summary:'连续碎石和湿滑弯道更稳。', color:'#ff9a47',
    turn:.98, stable:1.13, drive:.98, lift:.98, travel:1.14, top:30.8, wheelbase:1.03, bar:1.02},
  {id:'dh', name:'速降', model:'Rift DH', summary:'高速稳定，长避震吸收重落地。', color:'#e0f669',
    turn:.87, stable:1.25, drive:.89, lift:.91, travel:1.29, top:33.1, wheelbase:1.075, bar:1.06},
  {id:'free', name:'自由骑', model:'Arc FR', summary:'坡顶弹起更高，空中容易调姿。', color:'#e180a7',
    turn:1.04, stable:.93, drive:.97, lift:1.22, travel:1.08, top:30.5, wheelbase:.975, bar:.99},
  {id:'jump', name:'土坡', model:'Kite DJ', summary:'加速快，适合短跳和小半径弯。', color:'#6da9fa',
    turn:1.19, stable:.85, drive:1.15, lift:1.12, travel:.81, top:28.9, wheelbase:.91, bar:.94}
]

export const parts = {
  tires:{name:'轮胎', options:[
    {name:'全地形', summary:'混合路面，抓地均衡', drag:1,grip:{}},
    {name:'半光头', summary:'硬地滚阻低，泥雪易打滑',drag:.7,grip:{dirt:1.05,stone:1.05,mud:.68,snow:.73,gravel:.82,ice:.63}},
    {name:'深齿胎', summary:'泥地、砂砾抓地强，滚阻高',drag:1.19,grip:{grass:1.22,mud:1.47,gravel:1.25,sand:1.25,wood:.93}},
    {name:'冰钉胎', summary:'稳住冰雪，硬地阻力大',drag:1.38,grip:{ice:1.86,snow:1.34,stone:.86,dirt:.93}}
  ]},
  suspension:{name:'避震',options:[
    {name:'均衡',summary:'标准行程与回弹',travel:1,lift:1,rebound:1},
    {name:'舒适',summary:'吸收冲击，起跳较柔和',travel:1.23,lift:.92,rebound:.83},
    {name:'紧致',summary:'强回弹，重落地损速更多',travel:.83,lift:1.14,rebound:1.16}
  ]},
  wheels:{name:'轮组',options:[
    {name:'混合轮径',summary:'兼顾滚动与灵敏度',turn:1,drive:1,stable:1},
    {name:'双 29″',summary:'越障稳定，换向稍慢',turn:.91,drive:.94,stable:1.12},
    {name:'双 27.5″',summary:'灵活加速，颠簸更明显',turn:1.1,drive:1.05,stable:.91}
  ]},
  brakes:{name:'制动',options:[
    {name:'线性',summary:'制动力均匀递增',power:1,response:1,slip:1},
    {name:'四活塞',summary:'制动快，重刹更容易侧滑',power:1.24,response:1.2,slip:1.23},
    {name:'渐进',summary:'刹车柔和，冰雪转向更稳定',power:.91,response:.79,slip:.68}
  ]}
}

// Cosmetic parts are kept separate from handling parts so the garage can
// present them as a deliberate appearance collection. They do not affect
// race parameters.
export const cosmetics = {
  decal:{name:'纹贴',options:[
    {name:'原厂线条',primary:null,accent:null,summary:'保留车架原厂涂装'},
    {name:'海岸脉冲',primary:'#7ce8e0',accent:'#ffbf59',summary:'青绿色流线和暖橙标记'},
    {name:'赤岩切面',primary:'#ff765d',accent:'#ffe28a',summary:'珊瑚红切线，适合峡谷路线'},
    {name:'极光折线',primary:'#dafa73',accent:'#8ad8ff',summary:'荧光黄和冰蓝几何线'},
    {name:'夜行反光',primary:'#f2f6f4',accent:'#a86cff',summary:'暗处更醒目的反光线'}
  ]},
  grips:{name:'把套',options:[
    {name:'石墨',color:'#11151c',summary:'低调耐磨的黑色把套'},
    {name:'海蓝',color:'#3f9fb1',summary:'青蓝色软胶把套'},
    {name:'沙金',color:'#d7a44c',summary:'暖金色锁定把套'},
    {name:'珊瑚',color:'#ef705d',summary:'珊瑚色锁定把套'}
  ]}
}

export const paints = [
  {name:'原厂',color:null,stars:0},{name:'霜白',color:'#e5eff2',stars:0},
  {name:'石榴',color:'#f44438',stars:3},{name:'珊瑚',color:'#ff7857',stars:9},
  {name:'冰蓝',color:'#65c9ff',stars:18},{name:'紫霞',color:'#bf8eff',stars:36},
  {name:'冠军金',color:'#ffc64f',stars:72},
  {name:'湾流蓝',color:'#126cff',stars:0,sku:'bay',price:120},
  {name:'电光紫',color:'#ba3dff',stars:0,sku:'neon',price:480},
  {name:'山火橙',color:'#ff6616',stars:0,sku:'lava',price:900}
]

export const kits = [
  {name:'原野',glove:null,jersey:'#258682',helmet:'#202935',stars:0},
  {name:'海雾',glove:'#253947',jersey:'#387b9c',helmet:'#deeff2',stars:0},
  {name:'林风',glove:'#87bf66',jersey:'#69af8c',helmet:'#204b43',stars:6},
  {name:'赤焰',glove:'#eb6743',jersey:'#dd5d39',helmet:'#ffc669',stars:24},
  {name:'冰川',glove:'#d5edff',jersey:'#7eb3eb',helmet:'#5496e6',stars:48},
  {name:'日出领骑',glove:'#ffcc24',jersey:'#ffc514',helmet:'#101827',stars:0,sku:'sun',price:320},
  {name:'蓝莓冰沙',glove:'#ebf4ff',jersey:'#6e54e3',helmet:'#d6f4ff',stars:0,sku:'berry',price:780},
  {name:'荧光巡回',glove:'#bfe72a',jersey:'#c1fa32',helmet:'#f3fa8c',stars:0,sku:'tour',price:1500}
]

export const stock = {tires:0,suspension:0,wheels:0,brakes:0,paint:0,kit:0,decal:0,grips:0}

export function normalizeSetup(value={},stars=0,owned=[]) {
  const out = {...stock}
  const choices = {...Object.fromEntries(Object.entries(parts).map(([k,v])=>[k,v.options])),
    ...Object.fromEntries(Object.entries(cosmetics).map(([k,v])=>[k,v.options])),paint:paints,kit:kits}
  for (const [key,options] of Object.entries(choices)) {
    const i = value?.[key]
    if (Number.isInteger(i) && options[i] && (options[i].stars||0)<=stars && (stars===Infinity||!options[i].price||owned.includes(options[i].sku))) out[key]=i
  }
  return out
}

export function buildBike(bikeId='trail', setup=stock, boon='') {
  const frame = bikes.find(b=>b.id===bikeId) ?? bikes[0]
  const fitted=normalizeSetup(setup,Infinity)
  const selected = key=>parts[key].options[fitted[key]]
  const wheels=selected('wheels'), suspension=selected('suspension')
  return {
    ...frame, fitted,tires:selected('tires'), brakes:selected('brakes'),
    frontRadius:fitted.wheels===2?.349:.366,rearRadius:fitted.wheels===1?.366:.349,
    color:paints[fitted.paint].color || frame.color, kit:kits[fitted.kit],
    decal:cosmetics.decal.options[fitted.decal], gripStyle:cosmetics.grips.options[fitted.grips],
    turn:frame.turn*wheels.turn, stable:frame.stable*wheels.stable,
    drive:frame.drive*wheels.drive*(boon==='drive'?1.13:1),
    lift:frame.lift*suspension.lift, travel:frame.travel*suspension.travel*(boon==='travel'?1.2:1),
    rebound:suspension.rebound, grip:boon==='grip'?1.14:1
  }
}

export function handlingBars(bike) {
  return [
    ['转向',bike.turn/1.34],['稳定',bike.stable/1.46],
    ['起跳',bike.lift/1.45],['减震',bike.travel/1.63],
    ['制动',bike.brakes.power/1.28],['加速',bike.drive/1.25]
  ]
}
