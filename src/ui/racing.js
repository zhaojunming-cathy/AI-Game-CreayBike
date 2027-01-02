import {supply} from '../sim/course-items.js'

const $=id=>document.getElementById(id)
function set(el,value){
  if(el.textContent!==String(value))el.textContent=value
}
function bar(id,n){
  const el=$(id)
  const value=Math.floor(n)
  el.style.setProperty('--fill',value+'%')
  set(el.lastElementChild,value)
}
function gap(id,near,front){
  const el=$(id)
  el.hidden=!near
  if(!near)return
  const {entry,gap}=near
  el.style.setProperty('--bib','#'+entry.color.toString(16).padStart(6,'0'))
  set(el,(front?'前 ':'后 ')+entry.name+'　'+Math.abs(gap).toFixed(1)+' m')
}
// One compact dot per active rider. The triangle stays on top of the
// group at the start and on compact screens with only a few pixels per gap.
let previousPlan,markers
function courseStrip(r){
  const b=r.pack,strip=$('raceDots')
  strip.hidden=!b
  if(!b){previousPlan=null;return}
  if(previousPlan!==b.plan){
    previousPlan=b.plan
    const marker=color=>{
      const el=document.createElement('i')
      el.style.background=color
      return el
    }
    markers=b.plan.entries.map(e=>marker('#'+e.color.toString(16).padStart(6,'0')))
    markers.push(marker('var(--acid)'))
    strip.replaceChildren(...markers)
  }
  b.plan.entries.forEach((e,i)=>{
    const dot=markers[i]
    dot.hidden=b.out.has(e.id)||b.plan.event.rule==='chase'&&e.id===0
    dot.style.left=(100*b.positions[e.id]).toFixed(2)+'%'
  })
  markers.at(-1).style.left=(100*r.fraction).toFixed(2)+'%'
}
export function countdown(n,title){
  const el=$('gridStart')
  el.hidden=n<0
  $('raceHud').classList.toggle('starting',n>0)
  if(n<0)return
  set(el.querySelector('small'),title)
  set(el.querySelector('b'),n||'出发')
  el.dataset.step=n
}
export function racingHud(r,names,pad){
  const b=r.pack
  $('raceHud').hidden=!b
  document.body.classList.toggle('pack',!!b)
  courseStrip(r)
  if(!b)return
  const starting=$('raceHud').classList.contains('starting')
  if(starting){
    set($('speed'),0)
    $('velocity').style.setProperty('--speed',0)
  }
  const hand=pad?'L3':names.sprint
  const active=b.sprint>0
  const ready=b.energy>=50&&b.stamina>=10
  set($('currentRank'),b.place)
  set($('totalRiders'),'/ '+(b.size-b.out.size))
  $('racePlace').classList.toggle('podium-place',b.place<=3)
  gap('frontGap',b.front,true)
  gap('backGap',b.back,false)
  set($('clockPenalty'),r.penalty?'罚时 +'+r.penalty+' s':'')
  set($('coinCount'),b.coins+b.intermediate)
  const item=b.lastItem&&supply[b.lastItem.type]
  const got=item&&r.elapsed-b.pickupTime<1.2
  set($('pickup'),got?(item.coins?'+'+item.coins:item.energy?'爆发 +45':item.stamina?'体力 +38':'持续恢复'):'')
  bar('stamina',b.stamina)
  bar('energy',b.energy)
  $('stamina').classList.toggle('empty',b.stamina<20)
  $('sprint').classList.toggle('available',ready||active)
  $('sprint').classList.toggle('running',active)
  $('sprint').style.setProperty('--ring',active?b.sprint/b.plan.tactic.duration*100+'%':Math.min(100,b.energy*2)+'%')
  set($('sprintText'),active?b.sprint.toFixed(1)+' s':b.final?'冲刺':ready?'爆发':'蓄能')
  $('sprint').dataset.key=hand
  const status=starting?'':active?'全力冲刺':b.draft&&r.speed>6?'跟车破风':b.gel>0?'体力恢复':b.stamina<16?'松开踩踏恢复体力':''
  const chain=b.combo>=2&&r.elapsed-b.lastSkill<2.2?'连击 ×'+b.combo:''
  set($('slipstream'),[chain,status].filter(Boolean).join('　'))
  $('raceHud').classList.toggle('charging',active)
  $('meters').classList.toggle('finalMetres',!!b.final)
  if(b.plan.cuts.length){
    const cut=b.plan.cuts.find(s=>!b.crossings.has(s))
    set($('rideGoal'),cut?'淘汰线 '+Math.max(0,Math.ceil(r.course.metres(cut)-r.course.metres(r.s)))+' m':'决胜冲刺')
  }
}
export function raceAdvice(r,keys,touch,pad){
  const b=r.pack
  if(!b||r.mode!=='ride')return ''
  const upcoming=o=>o.s>r.s&&o.s-r.s<Math.max(26,1.95*r.speed)
  if(b.layout.stations.some(upcoming))return '左补体力　中补爆发　右取金币'
  const log=b.layout.hurdles.find(upcoming)
  if(log)return '倒木　·　'+(log.side>0?'靠左':'靠右')+'绕行或起跳'
  const burst=pad?'按下左摇杆':touch?'点闪电':'按 '+keys.sprint
  const gate=r.course.gateData[r.gate]
  // An imminent gate, landing or precision cue takes priority over a
  // sprint prompt. On the first descent this teaches the second turn.
  if(gate&&gate.s-r.s<54&&(r.course.precision||b.plan.event.order===0))return ''
  if(b.final&&b.plan.event.order===0&&r.s>389&&r.s<425)return ''
  if(b.final){
    const remaining='最后 '+Math.ceil(r.course.LENGTH-r.distance)+' 米'
    if(b.sprint>0)return remaining+'　·　全力冲刺'
    if(b.energy>=50&&b.stamina>=10)return remaining+'　·　'+burst+' 冲刺'
    return remaining
  }
  const line=b.layout.sprints.find(o=>o.s>r.s&&o.s-r.s<Math.max(32,2.5*r.speed))
  if(line&&b.plan.event.order!==0&&!r.course.precision&&r.grounded){
    const bonus=b.size===2?'争第一':'争前三'
    const distance=Math.ceil(r.course.metres(line.s)-r.course.metres(r.s))
    return '途中冲刺 '+distance+' 米　·　'+bonus
  }
  if(b.plan.event.order===0&&!b.bursts&&b.energy>=50&&r.s<145)return burst+' 释放爆发'
  return ''
}
