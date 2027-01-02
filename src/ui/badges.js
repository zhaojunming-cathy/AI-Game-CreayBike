import {worlds} from '../world/routes.js'
import {career} from '../game/events.js'

// Four enamel trail badges. Each is tied to the final heat in its region,
// while the stars remain an optional mastery goal after the first finish.
const motifs=[
  '<path d="M12 37l14-19 7 10 5-5 13 14M12 40q6 5 12 0t12 0 13 0M20 46q4 3 9 0t10 0"/><circle cx="41" cy="16.5" r="3.5"/>',
  '<path d="M32 12l-9 14h5l-9 12h26L36 26h5ZM32 39v9M20 46h24M18 22l-7 11h5l-4 8h9M46 22l7 11h-5l4 8h-9"/>',
  '<path d="M10 36h6l4-17h9l-1 5 5 2 1 9h5l1-12h6l5 13h3M11 41h42M19 46h26M19 27h6M40 31h6"/><circle cx="36" cy="16" r="3"/>',
  '<path d="M9 39l14-21 4 6 7-12 20 27ZM19 39l8-15M29 22l4 4 4-4 6 5M17 44h29M23 48h16"/>'
]
export function trailBadge(i,earned=true){
  return `<svg viewBox="0 0 64 64" role="img" aria-label="${worlds[i].name}${earned?'冠军':'尚未通关'}" class="trail-badge ${earned?'claimed':''}" style="--enamel:${worlds[i].accent}">
    <path class="edge" d="M32 3 58 13v18q-1 18-26 30Q7 49 6 31V13Z"/>
    <path d="M9 16v-1L32 6l23 9v1M15 45q8 8 17 12 9-4 17-12" stroke-width=".83"/>
    <g stroke-width="2.35">${motifs[i]}</g></svg>`
}

export function trophyCase(p){
  return `<div class="trophy-case">${worlds.map((world,i)=>{
    const chapter=career.filter(e=>e.route.world===i)
    const sum=chapter.reduce((n,e)=>n+(p.stars[e.key]||0),0)
    const completed=!!p.stars[chapter.at(-1).key]
    return `<div class="badge-slot">${trailBadge(i,completed)}<div><strong>${world.name}</strong><span>${sum} / 36 ★</span></div></div>`
  }).join('')}</div>`
}

export function podium(event,grade){
  if(event.mode!=='career'||!grade||(event.order+1)%12)return ''
  const i=event.route.world
  return `<div class="podium">${i===3?worlds.map((w,j)=>trailBadge(j)).join(''):trailBadge(i)}
    <strong>${i===3?'四山生涯达成':worlds[i].name+'通关'}</strong>
    <span>${i===3?'48 场生涯赛全部完成':'下一站　'+worlds[i+1].name}</span></div>`
}
