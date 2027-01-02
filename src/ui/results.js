import {showClassification} from './classification.js'
import {clockText} from '../sim/race.js'
import {award,deltaText} from '../sim/score.js'
import {goal,career,challenges} from '../game/events.js'
import {careerDone,starCount} from '../game/profile.js'
import {stars,icon} from './hub.js'
import {podium} from './badges.js'

const byId=id=>document.getElementById(id)
const set=(id,value)=>byId(id).textContent=value

// Select a place to train from this run's actual gate sequence. Give a
// missed gate priority over a slow split, and compare individual sections.
export function weakest(r,previous) {
  const missed=r.splits.findIndex(s=>!s.pass)
  if(missed>=0)return {index:missed,missed:true}
  if(r.course?.precision){
    const wide=r.splits.findIndex(s=>!s.precise)
    if(wide>=0)return {index:wide,missed:false,wide:true}
  }
  const before=previous?.splits||[]
  let index=0,loss=0
  for(let i=0;i<r.splits.length;i++) {
    if(!before[i])continue
    const diff=r.splits[i].time-(r.splits[i-1]?.time||0)-before[i]+(before[i-1]||0)
    if(diff>loss){loss=diff;index=i}
  }
  return {index,loss,missed:false}
}

const tips={
  clean:'放慢入弯速度，绕开石块并通过所有旗门。',
  rain:'湿地试试深齿胎，尽量在入弯前完成减速。',
  snow:'试试冰钉胎，在进入蓝冰前减速。',
  safe:'别贴着崖边过弯，提前轻刹再回正。',
  land:'主动按下起跳，再顺着坡度调整车头。自然腾空不计入目标。',
  precision:'瞄准绿色菱形。贴旗杆通过仍算过门，只有中央区域计入精准次数。',
  launch:'在离地前主动按下起跳，自动腾空不计数。',
  jump:'离坡顶约 7 米时主动起跳，自动腾空不计数。',
  brake:'接近急弯时轻刹，入弯后再松开。',
  line:'注意橙色箭头，沿分岔快线绕过中间的岩石。',
  outer:'跟随蓝色标志，在岔口提前切到稳线。'
}

function coaching(event,r,weak,grade) {
  if(['duel','cup','race','knockout'].includes(event.mode)){
    if(r.penalty)return '下次先保住旗门，减少 '+r.penalty+' 秒罚时。'
    if(grade===3)return '夺得第一名　·　试试挑战地区杯。'
    if(event.mode==='race'&&grade===1)return '离前三还有距离，跟车充能，在直道完成超越。'
    return '跟在对手侧后方省体力，最后一段留 50 点爆发。'
  }
  if(event.mode==='style'){
    if(!grade)return '从黄箭头处起跳，腾空后立刻做动作。甩尾更容易及时收车。'
    const next=grade===1?event.silver:event.gold
    return '成功落地 '+r.tricks+' 个动作　·　'+(grade===3?'三星达成，试试相邻坡换招。':'再得 '+(next-r.points)+' 分升星。')
  }
  if(event.mode==='expedition')return r.eliminated?'救援机会用尽。前面各程的纪录已保留。':'在营地选择补给，准备下一程。'
  if(event.mode==='free')return '自由骑行免罚时，不参与排名。'
  if(event.mode==='practice'){
    if(r.course.precision)return r.precise?'精准过门，可以回到正赛了。':tips.precision
    return r.cleared===r.course.GATES.length?'旗门全部通过，可以回到正赛了。':'看向两根旗杆中间，提前转向，过门后回正。'
  }
  if(!grade&&event.rule==='land'&&!r.cleanLaunches)return tips.land
  if(!grade&&event.rule==='precision'&&r.precise<goal(event,r.course).count)return tips.precision
  if(!grade&&goal(event,r.course).field==='bestStreak'&&r.bestStreak<goal(event,r.course).count)
    return '最长连过 '+r.bestStreak+' 门，漏门会中断连击。提前对准下一道门。'
  if(!grade&&goal(event,r.course).field==='lipJumps'&&r.lipJumps<goal(event,r.course).count)return tips.jump
  if(weak.missed) {
    const g=r.course.gateData[weak.index]
    return '漏过第 '+(weak.index+1)+' 门，接近时先向'+(g.u<0?'左':'右')+'靠。'
  }
  if(!grade&&tips[event.rule])return tips[event.rule]
  if(!grade&&event.rule==='corners')return tips.brake
  if(!grade&&event.rule==='twin')return tips.line
  if(!grade&&goal(event,r.course).limit)return '距离限时差 '+(r.total-event.limit).toFixed(2)+' 秒。过门和走快线可提速。'
  if(weak.loss>.12)return '第 '+(weak.index+1)+' 门这一段比纪录慢 '+weak.loss.toFixed(2)+' 秒。'
  if(r.hits)return '有 '+r.hits+' 次撞石，提前绕行或起跳越过。'
  if(r.crashes)return tips.safe
  if(grade<3)return '全门零罚时，再快 '+Math.max(0,r.total-event.gold).toFixed(2)+' 秒即可拿'+(event.mode==='classic'?'金牌。':'满星。')
  return '全门零罚时　·　平稳落地 '+r.cleanLandings+' 次　·　腾空 '+r.airSeconds.toFixed(1)+' 秒'
}

export function splitTable(r,previous) {
  const before=previous?.splits||[]
  const comparable=before.length===r.splits.length
  const totals=r.splits.map(s=>s.time)
  const rows=r.splits.map((split,i)=>({
    pass:split.pass,gate:i,total:split.time,record:comparable?before[i]:null
  }))
  if(!r.eliminated)rows.push({gate:null,total:r.total,record:comparable?previous?.time:null})
  return rows.map((row,i)=>{
    const duration=row.total-(totals[i-1]||0)
    return {...row,duration,delta:row.record!=null?duration-row.record+(before[i-1]||0):null}
  })
}

function buildSplits(event,r,previous) {
  const canTrain=!['expedition','cup','practice'].includes(event.mode)
  set('splitTotal',clockText(r.total))
  const note=previous?'按上一份个人最佳逐段比较，已计罚时。':'每段从上一道旗门开始计时，含罚时。'
  set('splitHint',note+(r.course.precision?'◆ 为精准过门。':'')+(canTrain?'选择旗门可单独练习。':''))
  const html=splitTable(r,previous).map(({gate,pass,total,duration,delta})=>{
    const number=gate===null?'终点':String(gate+1).padStart(2,'0')
    const missed=gate!==null&&!pass
    const precise=gate!==null&&r.course.precision&&r.splits[gate].precise
    const label=(missed?'漏门 ':gate===null?'':precise?'精准旗门 ':'旗门 ')+number
    const sign=delta===null?'—':Math.abs(delta)<.005?'持平':(delta>0?'+':'−')+Math.abs(delta).toFixed(2)
    const kind=delta>.005?'loss':delta<-.005?'gain':''
    const active=canTrain&&gate!==null
    const open=active?`<button class="split-row" data-gate="${gate}" aria-label="${label}，练习第 ${gate+1} 门">`:'<div class="split-row">'
    return open+`<span class="${missed?'loss':precise?'precise':''}">${missed?'× ':precise?'◆ ':''}${number}</span>
      <b>${duration.toFixed(2)}</b><span class="${kind}">${sign}</span><span>${clockText(total)}</span>
      <span>${active?icon('chevron'):''}</span>`+(active?'</button>':'</div>')
  }).join('')
  byId('splitRows').innerHTML=html
  byId('splitRows').scrollTop=0
  set('rideDetails','最长连过 '+r.bestStreak+' 门　·　平稳落地 '+r.cleanLandings+' 次　·　腾空 '+r.airSeconds.toFixed(1)+' 秒')
}

export function showResults(event,r,profile,result) {
  const {stars:grade,previous,best,rewards,run}=result
  const mode=event.mode,expedition=mode==='expedition',practice=mode==='practice'
  const scored=!['classic','free','practice','expedition'].includes(mode)
  const target=goal(event,r.course), weak=weakest(r,previous)
  let label=event.title+' · '+(grade?'完赛':'目标未达成')
  if(mode==='knockout'&&r.eliminated)label='第 '+r.pack.out.size+' 道淘汰线出局'
  if(expedition)label=r.eliminated?'远征结束':run?'第 '+run.leg+' 程 · 抵达营地':'本程已在其他窗口结束'
  if(mode==='classic')label=award(r)
  byId('ceremony').innerHTML=podium(event,grade)
  byId('finishPanel').classList.toggle('unplaced',!grade&&scored)
  const graded=scored&&!['cup','race','knockout','duel'].includes(mode)
  byId('medal').innerHTML=label+(graded?stars(grade):'')
  set('result',mode==='style'?r.points+' 分':clockText(mode==='knockout'&&r.eliminated?r.elapsed:r.total))
  let summary=target.description
  if(!grade && target.field && target.count)summary=target.label+'　'+r[target.field]+' / '+target.count
  if(!grade && target.secondary)summary=summary.split(' · ')[0]+'　·　旗门 '+r.cleared+' / '+target.secondary.count
  if(grade && best)summary=previous?'个人纪录提升 '+(previous.time-r.total).toFixed(2)+' 秒':'首次完赛纪录'
  else if(grade && previous)summary='最佳 '+clockText(previous.time)+'　'+deltaText(r.total-previous.time)
  if(mode==='knockout'&&r.eliminated)summary='通过 '+(r.pack.out.size-1)+' / 6 道淘汰线　·　已骑行 '+Math.round(r.distance)+' m'
  if(mode==='style'&&grade)summary=(best?'个人新纪录':'个人最佳 '+previous.points+' 分')+'　·　用时 '+clockText(r.total)
  if(mode==='career'&&grade)summary+='　·　生涯 '+careerDone(profile.data)+' / 48'
  if(expedition && run)summary='完成 '+run.leg+' 程　·　'+run.score+' 分　·　剩余救援 '+run.lives
  set('record',summary)
  set('average',(r.distance*3.6/Math.max(.001,r.elapsed)).toFixed(1))
  set('top',Math.round(r.peak*3.6))
  set('longest',r.bestJump.toFixed(1))
  set('finalGate',r.cleared+' / '+r.course.GATES.length)
  buildSplits(event,r,previous)
  set('penalties',mode==='knockout'&&r.eliminated?'淘汰线按通过顺序判定　·　摔车 '+r.crashes+' 次':
    '骑行 '+clockText(r.elapsed)+'　罚时 +'+r.penalty+' 秒　摔车 '+r.crashes+' 次')
  showClassification(event,r,profile.data,result)
  byId('souvenir').hidden=!result.classification||r.eliminated
  const hint=result.cup?'地区杯第 '+result.cup.leg+' / 4 站　·　累计 '+result.cup.points+' 分　·　总排名第 '+result.cup.rank+' 名':
    mode==='cup'?'本场杯赛已在其他窗口结束或切换，未重复计分。':
    r.eliminated&&mode==='knockout'?'下一场试试提前用爆发抢过淘汰线。':coaching(event,r,weak,grade)
  byId('lesson').innerHTML=`<span class="${grade?'':'improve'}">${hint}</span>`+
    (rewards.length?`<b>${icon('cup')}已解锁　${rewards.join('　·　')}</b>`:'')+
    (!profile.saved?'<b>未能写入存储，请到档案页导出存档。</b>':'')
  const next=mode==='career'?career[event.order+1]:mode==='challenge'?challenges[event.index*2+event.slot+1]:null
  const forward=grade&&next
  const primary=mode==='cup'||expedition||practice||!!forward||!!event.fitting||mode==='career'&&grade>0&&!next
  let title=forward?'下一关':mode==='career'?'生涯地图':mode==='daily'||mode==='challenge'?'选择挑战':'更换路线'
  if(['race','duel','knockout'].includes(mode))title='竞速大厅'
  if(mode==='cup')title=result.cup?.leg<4?'下一站':'杯赛总榜'
  if(expedition)title=r.eliminated?'远征营地':'选择补给'
  if(event.fitting)title='返回车库'
  if(practice)title='回到正赛'
  if(mode==='career'&&grade&&!next)title=starCount(profile.data)===144?'查看成就':'回顾生涯'
  set('advanceText',title)
  byId('advance').classList.toggle('secondary',!primary)
  byId('restart').classList.toggle('secondary',primary)
  byId('restart').hidden=expedition||mode==='cup'
  byId('toStart').hidden=!!event.fitting
  byId('practice').hidden=mode==='cup'||expedition||practice||!r.splits.length||mode==='style'
  set('practiceText','练第 '+(weak.index+1)+' 门')
  byId('finishPanel').scrollTop=0
  return {weak:weak.index,next:forward||null,primary,classification:result.classification}
}
