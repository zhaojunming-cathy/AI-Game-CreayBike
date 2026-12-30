import {bell,clamp,curve,noise,smooth,sq} from '../math.js';

export const FINISH=1600;
export const JUMPS=[151,434,747,1028,1346,1510];
export const GATES=[305,375,522,637,816,957,1121,1271,1438,1570];
export const SECTIONS=[
  [0,'花海坡','Wildflower Drop'],[305,'鹰脊','Kestrel Ridge'],[522,'潮门','Tide Arch'],
  [816,'白瀑湾','The Cascades'],[1121,'双岩岬','The Twins'],[1438,'逐浪崖','Breaker Point']
];
// s grows towards -Z. Lateral coordinates are in a horizontal X cross section.
const ridgeX=curve([
  [-120,15,0],[-30,-1,.08],[0,0,-.018],[26,-1],[54,1.9],[92,-3.9],[128,-10],[154,-9,.066],
  [207,1],[252,3],[311,3],[353,8],[385,47],[413,90],[454,132],[503,158,-.08],[554,119],[603,62,-1.02],
  [658,35],[709,57],[754,70],[785,67],[833,48],[862,28],[904,13],[966,17],[1004,8],[1058,-22],
  [1110,-41,-.1],[1166,-35],[1199,-19],[1238,11],[1284,32],[1324,30],[1373,9],
  [1430,-8],[1475,-2],[1520,12],[1567,20],[1600,16],[1668,7],[1780,46],[2030,-142]
]);
const ridgeY=curve([
  [-100,465,-.04],[-14,444,-.5],[0,435,-.74],[25,414.6,-.84],[48,396,-.61],[83,379,-.43],
  [123,363.5,-.25],[143,361.5,-.035],[151,361.1,-.075],[181,354,-.22],[223,340.2,-.241],[263,332,-.116],
  [301,330,-.038],[330,328,-.11],[389,312,-.32],[429,305,-.085],[459,300,-.24],[487,288],[540,279,-.05],
  [585,282,.04],[616,280,-.2],[689,252,-.32],[731,245,.04],[747,245,-.12],[790,233,-.31],[828,220,-.17],
  [870,216,-.025],[915,218,0],[967,210,-.34],[1008,199,-.1],[1028,198,-.12],[1098,173,-.26],[1148,166,-.1],
  [1220,164,.04],[1274,147,-.33],[1316,133,-.2],[1346,130,-.08],[1384,120,-.32],[1425,106,-.21],
  [1465,100,-.14],[1510,96,-.07],[1551,82,-.37],[1600,72,-.04],[1684,73,.01],[1798,68,-.2],[1920,-10,0]
]);
const ridgeWidth=curve([
 [-140,15],[0,8],[65,12],[110,10.5],[150,7.6],[195,10.1],[245,8.5],[289,6.5],[313,5.8],[355,3.6],[401,6.2],[455,4.8],
 [505,3.7],[573,6.9],[640,4.1],[680,3.25],[737,5.8],[773,6.3],[821,4.1],[914,3.3],[955,5.2],[1018,5.9],
 [1098,3.1],[1160,4.3],[1219,3.2],[1286,3.1],[1351,5.8],[1386,4.3],[1427,3.5],[1475,4.6],[1516,5.3],[1557,5.2],[1600,8.5],[1737,12],[1920,24]
]);
// The opening follows a broad saddle. Bank into the first tight turn only
// once the landing is visible, then restore the unfiltered ridge line.
export function trackX(s){
  const merge=smooth(222,304,s)
  return ridgeX(s)*(.46+.54*merge)-2.14*bell(s,299,31)+2.0*bell(s,216,32)+(.29*Math.sin(.184*s)+.22*Math.sin(.077*s+1)-.18)*(.25+.75*merge)
}
export const widthAt=s=>Math.max(2.95,ridgeWidth(s)+.35*noise(s*.049,9));
// An elevated shelf between the wind gap and Tide Arch keeps the far crest
// visible as the player descends and gives the outer bend an exposed summit.
const swell=curve([[0,0,0],[191,0,0],[263,6,.183],[319,22,.28],[382,33,.06],[422,37,.11],[459,36,-.153],[554,19,-.183],[680,0,0],[800,0,0]])
export function baseY(s){
  let y=ridgeY(s)+swell(s)+7.85*(1-smooth(99,159,s))+58*(1-smooth(164,405,s))+24*bell(s,446,96)+.16*noise(s*.071,21)+.05*noise(s*.159,-11);
  // Small earthen lips with a continuous top. Never carve the collider separately.
  for(const at of JUMPS)if(s>at-9&&s<at+6) y+=1.12*smooth(at-9,at+.35,s)*(1-smooth(at+.35,at+6,s));
  return y;
}
export const trailOffset=s=>.15*Math.sin(s*.33)+.11*Math.sin(s*.51+1)+.07*noise(s*.8,-9);
export const trailWidth=s=>.185+.062*noise(s*.26,36)+.073*noise(s*.094,73)+.156*smooth(275,630,s);
export function section(s){
  return {s,x:trackX(s),y:baseY(s),w:widthAt(s),bank:noise(s*.03,15)*.073,trail:trailOffset(s)};
}
export function crossHeight(p,u){
  const {s,y,w,bank,trail}=p, d=Math.abs(u),q=d/w;
  const hills=1+.22*noise(.036*s,u*.047)+.12*noise(.084*s,u*.093);
  const undulation=noise(s*.47,u*.86)*.075+noise(s*1.3,u*1.5)*.024+noise(s*.16,u*.13)*.18;
  // The rounded tyre line eases into a wind-cut ridge beyond the playable
  // shoulders. The rock skirt, plant roots and wheel contacts sample it too.
  const lip=Math.max(0,d-1.72)
  const fin=(1-.61*bell(s,74,53)-.69*bell(s,180,52))*lip*smooth(0,2.85,lip)*(.17+.61*smooth(17,83,s)*smooth(627,434,s)-.334*bell(s,215,64))*(.84+.18*noise(.088*s,u*.05))
  const wear=.031*(1-smooth(.04,.41,Math.abs(u-trail)));
  let edge=0;
  if(q>1.1){
    let a=q-1.1;
    edge=w*(a*.12+a*a*.37+Math.pow(Math.max(0,a-1.3),2)*.65);
  }
  return y+u*(bank+(.115*bell(s,37,38)-.10*bell(s,170,40))*smooth(0,1.8,d))*(1-smooth(.8,4,q))-(w*q*q*.178+edge+fin)*hills
    +undulation*(.25+.75*smooth(.15,2.4,d))+.31*q*noise(s*.076,u*.25)-wear;
}
export const ground=(s,u=0)=>crossHeight(section(s),u);
export const grade=s=>(baseY(s+1.1)-baseY(s-1.1))/2.2;
export const dx=(s,b=1.5)=>(trackX(s+b)-trackX(s-b))/(2*b);
export function bend(s,b=8){
  return (trackX(s+b)+trackX(s-b)-2*trackX(s))/(b*b);
}
export function slopeAt(s,u=0,reach=1.1){
  return Math.atan2(ground(s+reach,u)-ground(s-reach,u),Math.hypot(reach*2,trackX(s+reach)-trackX(s-reach)));
}
export const flowerZone=s=>clamp(.02+.068*smooth(311,437,s)+.94*(1-smooth(26,94,s))+.77*bell(s,521,60)+.65*bell(s,788,34)+.97*bell(s,1154,45)+.78*bell(s,1568,30));
export const safeLine=s=>trailOffset(s)*.55+.42*Math.sin(s*.093)*Math.sin(s*.037);
export const rockData=[
 [32,3.7,.8],[66,-4.5,1.12],[98,3.4,.62],[186,-3.5,.7],[235,3.1,.84],[294,-2.31,.7],
 [330,1.38,.58],[365,-3.46,.79],[401,-1.75,.63],[480,2.13,.84],[506,-1.31,.58],[560,3.4,1.2],
 [587,1.85,.92],[605,-1.6,.68],[664,1.42,.83],[716,-2.8,.76],[782,2.48,1.15],[800,-1.15,.46],
 [845,1.41,.65],[898,-1.17,.53],[935,1.62,.69],[980,-2.15,.95],[1069,1.28,.61],[1092,-1.55,.63],
 [1163,1.51,.77],[1211,-1.32,.72],[1246,1.16,.59],[1300,-1.35,.65],[1398,1.47,.65],[1461,-1.28,.6],[1548,1.9,.85]
].map(([s,u,r],i)=>({s,u,r,id:i,x:trackX(s)+u,y:ground(s,u),z:-s,h:r*(.84+.13*Math.sin(i*3.7))}));
const arc=new Float64Array(FINISH+1);
for(let i=1;i<=FINISH;i++)arc[i]=arc[i-1]+Math.hypot(1,trackX(i)-trackX(i-1),baseY(i)-baseY(i-1));
export function metres(s){s=clamp(s,0,FINISH);const k=Math.floor(s);return k===FINISH?arc[k]:arc[k]+(s-k)*(arc[k+1]-arc[k])}
export const LENGTH=arc[FINISH];
