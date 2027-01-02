import {clockText} from '../sim/race.js'
import {wallet} from '../game/league.js'

const $=id=>document.getElementById(id)
const labelGap=n=>n<.005?'不足 0.01 秒':n.toFixed(2)+' 秒'
export function showClassification(e,r,p,result){
  const race=result.classification,purse=result.purse
  $('finishPanel').classList.toggle('ranked',!!race)
  $('placement').hidden=$('fieldReport').hidden=!race
  $('purse').hidden=!purse
  if(!race)return
  const {place,rows,average,margin,roadPlace}=race
  const b=r.pack
  const lost=r.eliminated
  const out=e.mode==='knockout'
  const medal=lost?'淘汰':e.mode==='duel'?(place===1?'胜出':'惜败'):place===1?'冠军':place===2?'亚军':place===3?'季军':'完赛'
  const gap=out?(lost?'未能晋级下一段':'完成全部淘汰段'):margin==null?'':place===1?'领先第二名 '+labelGap(margin):'距前一名 '+labelGap(margin)
  const title=$('placement')
  title.querySelector('b').textContent=medal+'　'+place+' / '+rows.length
  title.querySelector('span').textContent=gap
  title.dataset.rank=lost||e.mode==='duel'&&place===2?'out':place
  $('average').textContent=average.toFixed(1)
  if(purse){
    const {total,points,xp,technical,award,tasksWon,bonus}=purse
    $('purse').innerHTML='<div><b><svg><use href="#i-coin"/></svg> +'+total+'</b><span>积分 +'+points+'</span><span>经验 +'+xp+'</span><span>余额 '+wallet(p)+'</span></div>'+
      '<small>拾取 '+b.coins+'　名次 '+award+'　技术 '+technical+'　途中 '+b.intermediate+(tasksWon?'　任务 '+tasksWon:'')+(bonus?'　首奖 '+bonus:'')+'</small>'
  }
  if(!lost&&roadPlace!==place)$('penalties').textContent+='　冲线第 '+roadPlace+' 名'
  $('podiumArt').hidden=$('podiumNames').hidden=lost
  const order=rows.length===2||out?[0,1]:[1,0,2]
  $('podiumNames').innerHTML=order.map(i=>'<span><b>'+['1','2','3'][i]+'</b> '+rows[i].name+'</span>').join('')
  $('boardTitle').textContent=out?'淘汰赛位次':e.mode==='cup'?'本站排名 · 含罚时':'本场排名 · 含罚时'
  $('classRows').innerHTML=rows.map((row,i)=>{
    const status=row.out?'淘汰':lost?'在赛中':row.player?'你':rows.length===2?'地区车王':''
    const time=row.out?clockText(row.out):lost?'—':clockText(row.finish)
    const rank=lost&&!row.out?'–':i+1
    return '<li class="'+(row.player?'player':'')+'"><i>'+rank+'</i><strong style="--bib:'+
      (row.player?'var(--acid)':'#'+row.color.toString(16).padStart(6,'0'))+'">'+row.name+'</strong><small>'+
      (row.player?(row.out?'淘汰':'本场成绩'):status)+'</small><b>'+time+'</b></li>'
  }).join('')
  const lines=b.lines.map((x,i)=>'冲刺点 '+(i+1)+'　第 '+x.place+' 名').join('　')
  $('achievementLine').innerHTML='超越 '+b.passed.size+' 人　·　爆发 '+b.bursts+' 次　·　破风 '+b.draftTime.toFixed(1)+' 秒<br>'+
    '最高连击 ×'+b.bestCombo+'　·　技术 '+b.skillPoints+' 分　·　体力 '+Math.floor(b.stamina)+'%'+(lines?'<br>'+lines:'')
}
