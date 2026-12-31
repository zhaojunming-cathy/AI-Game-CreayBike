import {worlds,routes,weatherNames} from '../world/routes.js'
import {bikes,parts,cosmetics,paints,kits,buildBike,handlingBars,stock} from '../game/garage.js'
import {starCount,achievements,nextEvent,careerDone,challengeDone,styleDone,unlocked} from '../game/profile.js'
import {career,challenges,styleEvents,modeNames,goal,singleEvent,expeditionEvent,dailyEvent,recordedDaily,trailFor,recordKey} from '../game/events.js'
import {clockText} from '../sim/race.js'
import {record} from '../sim/score.js'
import {createShowroom} from './showroom.js'
import {trophyCase} from './badges.js'
import {prefs} from '../sim/preferences.js'
import {gameChoices} from './choices.js'

const byId=id=>document.getElementById(id)
const menu=[
  ['career','map','生涯地图'],['trial','watch','选道骑行'],['challenge','cup','挑战'],
  ['expedition','mountain','远征'],['garage','bike','车库'],['profile','rider','档案']
]
export const icon=name=>`<svg aria-hidden="true"><use href="#i-${name}"/></svg>`
export const stars=n=>`<span class="stars" aria-label="${n} 星">${[1,2,3].map(i=>`<i class="${n>=i?'lit':''}">${icon('star')}</i>`).join('')}</span>`
export function lengthText(metres) {
  return metres<1000?Math.round(metres)+' m':(metres/1000).toFixed(2)+' km'
}
const pad=n=>String(n).padStart(2,'0')
const action=(id,label,extra='')=>`<button data-do="${id}" ${extra}>${label}</button>`
const tab=(id,label,active)=>action(id,label,`aria-pressed="${active}"`)
const stat=(value,label)=>`<div><b>${value}</b><span>${label}</span></div>`
const nav=()=>menu.map(([id,symbol,name])=>action(id,icon(symbol)+'<span>'+name+'</span>')).join('')
const formatDate=t=>new Date(t).toLocaleDateString('zh-CN',{month:'numeric',day:'numeric'})

export function createHub(profile,options,actions,stage) {
  const hub=byId('hub'),content=byId('hubContent')
  const preview=createShowroom(stage)
  const camp=byId('campNav'),navbar=byId('hubNav')
  const notice=byId('toast')
  content.addEventListener('scroll',preview.draw,{passive:true})
  let page='', world=0,routeIndex=0,slot=0,free=false,daily=false,style=false,garageTab='performance'
  let weather='clear',pending=null,returnTo='',timer=0
  let recordId='',recordTop=0
  const boardsById=new Map()
  const activeBike=()=>buildBike(profile.data.bike,profile.data.setups[profile.data.bike])
  const model=()=>`<div class="viewer"><div class="model-zone" aria-label="拖动旋转，双击复位"></div>
    ${page==='garage'?'<button class="inspect-bike" aria-label="放大细节">'+icon('zoom-in')+'</button>':''}
    <div class="drag-hint">${icon('rotate')}拖动旋转</div></div>`
  function toast(message) {
    clearTimeout(timer)
    notice.textContent=message
    notice.hidden=false
    timer=setTimeout(()=>notice.hidden=true,2750)
  }
  function remember(event) {
    routeIndex=event.index>=0?event.index:event.route.world*4
    world=event.route.world
    slot=event.slot
    weather=event.weather
    daily=event.mode==='daily'
    free=event.mode==='free'
    style=event.mode==='style'
  }
  function open(next,event=null) {
    const prior=page
    if(next==='garage')garageTab='performance'
    if (next==='garage'&&!event?.fitting) returnTo=['career','trial','challenge'].includes(prior)?prior:''
    if(event&&!event.fitting) remember(event)
    else if(next==='career') remember(nextEvent(profile.data))
    else if(next!==prior && next!=='garage') {
      slot=0
      daily=free=style=false
      weather=routes[routeIndex].weather
    }
    page=next
    hub.hidden=false
    document.body.classList.add('in-hub')
    actions.menu(true)
    draw()
  }
  function close(redraw=true) {
    preview.clear()
    page=''
    hub.hidden=true
    document.body.classList.remove('in-hub')
    document.activeElement?.blur()
    if(redraw)actions.menu(false)
  }
  function back() {
    if(page==='garage' && returnTo) {
      page=returnTo
      returnTo=''
      draw()
    } else close()
  }
  function show(html) {
    preview.clear()
    content.innerHTML=html
    content.scrollTop=0
    content.dataset.page=page
  }
  function launch(event) {
    if(!event||!unlocked(profile.data,event))return
    close(false)
    actions.launch(event)
  }
  function worldSwitch() {
    return `<div class="regions" aria-label="地区">${worlds.map((w,i)=>
      action('world-'+i,`<span>${w.name}</span>`,
        `aria-pressed="${i===world}" style="--chapter:${w.accent};--frame:${i/3*100}%"`)).join('')}</div>`
  }
  function courseList() {
    const rows=routes.map((route,i)=>{
      if(route.world!==world)return ''
      const events=page==='career'?career.slice(i*3,i*3+3):challenges.slice(i*2,i*2+2)
      const total=events.reduce((n,e)=>n+(profile.data.stars[e.key]||0),0)
      const progress=page==='trial'?(style?stars(profile.data.stars[styleEvents[i].key]||0):weatherNames[route.weather]):unlocked(profile.data,events[0])?
        total+' / '+events.length*3+icon('star'):icon('lock')
      return tab('route-'+i,`<b>${route.name}</b><span>${progress}</span>`,!daily&&i===routeIndex)
    }).join('')
    let extra=''
    if(page==='challenge') extra=tab('daily',icon('watch')+'今日路线',daily)
    if(page==='trial' && world===0)extra=action('classic',icon('flag')+'经典风岬线')
    return `<aside class="lines"><div class="chapter-code">${worlds[world].title}</div><h2>${worlds[world].name}</h2><p>${worlds[world].advice}</p>
      <div class="select-list">${rows}</div><div class="more-modes">${extra}</div></aside>`
  }
  function eventList() {
    if(daily)return `<h2>每日赛道</h2><p>按本地日期生成，同一天的起伏和旗门位置相同。</p>`
    if(page==='trial') {
      return `<h2>${routes[routeIndex].name}</h2><div class="segmented">${tab('time','计时赛',!free&&!style)}${tab('style','花式赛',style)}${tab('free','自由骑行',free)}</div>
        ${free?`<div class="condition choice-row"><span class="choice-label">天气</span><select id="weather" aria-label="天气">${Object.entries(weatherNames).map(([id,name])=>
          `<option value="${id}" ${id===weather?'selected':''}>${name}</option>`).join('')}</select><div class="choices"></div></div>`:''}
        <p>${free?'碰撞与漏门免罚时，可在设置中隐藏领骑员。':style?'黄箭头处起跳。甩尾 100 分，转体 240 分，桌面 180 分，车把旋转 210 分。平稳落地加 40 分，相邻坡换招加 50 分。':routes[routeIndex].feature}</p>`
    }
    const list=(page==='career'?career:challenges).filter(e=>e.index===routeIndex)
    return `<div class="event-list">${list.map(e=>{
      const name=page==='career'?pad(e.order+1)+'　'+e.title:e.title
      return tab('slot-'+e.slot,`<span>${name}</span>${unlocked(profile.data,e)?stars(profile.data.stars[e.key]||0):icon('lock')}`,slot===e.slot)
    }).join('')}</div>`
  }
  function raceCard() {
    const chosen=page==='career'?career[routeIndex*3+slot]:page==='challenge'?
      (daily?dailyEvent():challenges[routeIndex*2+slot]):style?styleEvents[routeIndex]:singleEvent(routeIndex,free?'free':'trial',weather)
    pending=chosen
    const course=trailFor(chosen),target=goal(chosen,course), ready=unlocked(profile.data,chosen)
    const board=profile.data.boards[recordKey(chosen,options.assist)]
    const next=nextEvent(profile.data)
    const bike=activeBike()
    const challenge=chosen.mode==='free'?'':chosen.mode==='style'?
      `<small>二星　${chosen.silver} 分　　三星　${chosen.gold} 分</small>`:`<small>二星　${chosen.limit} 秒内不摔车<br>三星　${chosen.gold} 秒内全门零罚时</small>`
    const camera=chosen.mode==='classic'?'':`<div class="camera-choice" role="group" aria-label="骑行视角">
      <span>${icon('camera')}<span>视角</span></span>${tab('camera-first','第一人称',!options.chase)}${tab('camera-chase','跟车',options.chase)}</div>`
    return {course,html:`<aside class="race-card"><div class="race-details">${eventList()}
      <div class="mission"><strong>${target.description}</strong>${challenge}
      ${course.precision?'<small>对准两面橙旗中央的绿色菱形。</small>':''}
      ${board?`<small>个人最佳　${board[0].points?board[0].points+' 分':clockText(board[0].time)}</small>`:''}</div></div>
      <div class="race-foot">${camera}${action('garage',icon('bike')+bike.name+' · '+bike.tires.name+icon('chevron'),'class="to-garage"')}
      ${ready?action('ride',icon('play')+'出发','class="primary"'):
        action('recommended',icon('lock')+'先完成「'+next.title+'」','class="locked"')}</div></aside>`}
  }
  function mapPage() {
    const {course,html}=raceCard()
    const active=s=>s>course.START&&s<course.FINISH
    const jumps=course.JUMPS.filter(active).length, forks=course.forks.filter(f=>active(f.s)).length
    const legend=`<div class="keymarks">
      ${jumps?'<span class="lips">腾空坡 × '+jumps+'</span>':''}
      ${forks?'<span class="fast">快线</span><span class="safe">稳线</span>':''}</div>`
    const drop=Math.round(course.baseY(course.START)-course.baseY(course.FINISH))
    const data=`<div class="map-stats">${stat(lengthText(course.LENGTH),'路线')+stat(drop+' m','净降')+
      stat(course.GATES.length,'旗门')+stat(weatherNames[pending.weather],'天气')}</div>`
    show(`<div class="map-page">${worldSwitch()}<div class="track-layout">${courseList()}
      <div class="atlas">${legend}${model()}${data}</div>${html}</div></div>`)
    const region=daily?pending.route.world:world
    content.style.setProperty('--region',worlds[region].accent)
    if(byId('weather'))gameChoices(byId('weather'),{clear:'sun',mist:'mist',rain:'rain',dusk:'dusk',night:'night',snow:'snow'})
    preview.show(content.querySelector('.model-zone'),'map',course)
  }
  function garagePage() {
    const p=profile.data, bike=activeBike(),setup=p.setups[bike.id],count=starCount(p)
    const frames=bikes.map(b=>tab('frame-'+b.id,`<b style="--frame:${paints[p.setups[b.id].paint].color||b.color}">${b.name}</b><span>${b.model}</span>`,b.id===bike.id)).join('')
    const baseline=buildBike(bike.id,stock)
    const bars=handlingBars(bike).map(([name,n],i)=>{
      const base=handlingBars(baseline)[i][1],delta=n-base
      const sign=delta>-.005&&delta<.005?'—':(delta>0?'+':'')+Math.round(delta*100)+'%'
      return `<div><span>${name}</span><meter min="0" max="1" value="${n}"></meter><small class="bar-delta ${delta>=0?'up':'down'}">${sign}</small></div>`
    }).join('')
    function choiceStrip(key,part) {
      const index=setup[key]
      return `<div class="part part-${key}"><div class="part-heading"><b>${part.name}</b><span>${part.options[index].name}</span></div>
        <div class="option-strip" role="group" aria-label="${part.name}">${part.options.map((o,i)=>{
          const locked=(o.stars||0)>count
          const sample=key==='decal'?`<i class="decal" style="--stripe:${o.primary||bike.color};--trim:${o.accent||'#e9f5ff'}"></i>`:
            key==='grips'?`<i class="grip" style="--colour:${o.color}"></i>`:''
          return action('part',`${locked?icon('lock'):sample}<span>${o.name}</span>`,
            `data-part="${key}" data-index="${i}" aria-pressed="${index===i}" ${locked?'disabled':''}`)
        }).join('')}</div><small>${part.options[index].summary}</small></div>`
    }
    function swatches(key,title,list) {
      const current=list[setup[key]]
      return `<div class="part part-${key}"><div class="part-heading"><b>${title}</b><span>${current.name}</span></div><div class="swatches">${list.map((o,i)=>{
        const label=o.name+(o.stars>count?'　需要 '+o.stars+' 星':'')
        const color=o.color||baseline.color
        const locked=o.stars>count
        return action(key+'-'+i,locked?icon('lock'):setup[key]===i?icon('check'):'',
          `style="--paint:${color}" aria-label="${label}" aria-pressed="${setup[key]===i}" title="${label}"`)
      }).join('')}</div></div>`
    }
    const route=returnTo&&pending?pending.route:routes[routeIndex]
    const tabs=['performance','appearance','rider'].map((id,i)=>tab('garage-'+id,icon(['tune','paint','rider'][i])+['性能','外观','骑手'][i],garageTab===id)).join('')
    const outfits=kits.map((k,i)=>{
      const locked=k.stars>count
      return action('kit-'+i,`<span class="suit" style="--jersey:${k.jersey};--cap:${k.helmet}"></span><span>${k.name}</span>
        ${locked?`<span class="unlock">${icon('lock')}${k.stars} 星</span>`:setup.kit===i?icon('check'):''}`,
        `aria-pressed="${setup.kit===i}"`)
    }).join('')
    const resetLabel={performance:'原厂配件',appearance:'原厂外观',rider:'初始套装'}[garageTab]
    const controls=garageTab==='performance'
      ? Object.entries(parts).map(([key,part])=>choiceStrip(key,part)).join('')
      : garageTab==='appearance'
        ? swatches('paint','车漆',paints)+choiceStrip('decal',cosmetics.decal)+choiceStrip('grips',cosmetics.grips)
        : `<div class="outfits"><div class="part-heading"><b>骑行套装</b><span>${kits[setup.kit].name}</span></div>${outfits}</div>`
    show(`<div class="garage-page" data-category="${garageTab}">
      <aside class="lines"><div class="chapter-code">Workshop</div><h2>我的车库</h2><p>每辆车单独保存配置</p><div class="select-list">${frames}</div></aside>
      <div class="bike-show"><h1>${bike.model}</h1><p>${bike.summary}</p>${model()}${garageTab==='performance'?'<div class="handling-bars">'+bars+'</div>':''}
        <div class="garage-tools">${action('stock',icon('reset')+resetLabel,'aria-label="'+resetLabel+'"')}${action('test',icon('play')+'试骑 · '+route.name)}</div>
      </div>
      <aside class="bike-parts"><div class="garage-tabs" role="group" aria-label="改装类别">${tabs}</div>
      <div class="gear-list">${controls}</div>
      ${action('fitted',returnTo?'返回赛前准备':'完成改装','class="primary"')}</aside>
      </div>`)
    content.style.setProperty('--region','var(--acid)')
    preview.show(content.querySelector('.model-zone'),garageTab==='rider'?'rider':'bike',bike)
  }
  function expeditionPage() {
    const p=profile.data,run=p.expedition
    const headline=run?'第 '+(run.leg+1)+' 程':'山野远征'
    let choices
    if(!run) {
      choices=`<p>从随机山峰出发，连续骑过四个地区。每次摔车消耗一次救援，第三次摔车结束远征。每程结束可选择补给或强化。</p>
      <div class="stats">${stat(p.longest,'最远赛段')+stat(p.high,'最高积分')}</div>
      ${action('embark','开始新远征','class="primary"')}`
    } else {
      const supplies=[['heal','补给','恢复一次救援，最多三次'],['grip','抓地','下一程抓地力提升 14%'],['drive','传动','下一程踩踏动力提升 13%'],['travel','避震','下一程冲击吸收提升 20%']]
      const paths=[0,1].map(risk=>{
        const event=expeditionEvent(run,risk)
        return action('path-'+risk,`<strong>${risk?'险峰 · 双倍里程分':'山径 · 常规里程分'}</strong><span>${worlds[event.route.world].name} · ${event.route.name}　${weatherNames[event.weather]}</span><span>${lengthText(trailFor(event).LENGTH)}　${event.route.jumps.length} 处腾空　${event.route.forks.length} 个岔路</span>`)
      }).join('')
      const supply=supplies.map(([id,name,hint])=>action('supply-'+id,`<strong>${name}</strong><span>${hint}</span>`,id==='heal'&&run.lives===3?'disabled':'')).join('')
      choices=`<p>${run.reward?'选择一项营地补给':'选择下一段路线'}　·　每过一门另加 50 分</p>
        <div class="stats">${stat(run.lives,'剩余救援')+stat(run.score,'远征积分')+stat(run.leg,'完成赛段')}</div>
        <div class="paths">${run.reward?supply:paths}</div>
        ${action('retire','结束本次远征','class="link"')}`
    }
    show(`<div class="camp-view"><section><h1>${headline}</h1>${choices}</section></div>`)
    actions.backdrop()
  }
  function profilePage() {
    const p=profile.data,medals=achievements(p)
    const emblems=['wind','star','route','up','watch','mountain','bike','cup','flag','whip']
    const accomplishments=medals.map(([name,hint,done],i)=>
      `<li class="${done?'earned':''}"><span class="emblem" role="img" aria-label="${done?'已达成':'未达成'}">${icon(emblems[i])}</span><div><b>${name}</b><small>${hint}</small></div></li>`).join('')
    const optionsList=[]
    const available=[...career,...challenges,...styleEvents,...routes.map((r,i)=>singleEvent(i)),singleEvent(0,'classic')]
    const dailyKeys=new Set()
    for(const id of Object.keys(p.boards)){
      const e=recordedDaily(id)
      if(e&&!dailyKeys.has(e.key)){
        dailyKeys.add(e.key)
        available.push(e)
      }
    }
    boardsById.clear()
    for(const event of available) {
      const group=event.mode==='classic'?['classic']:['easy','standard','pro']
      for(const assist of group) {
        const id=recordKey(event,assist)
        const rows=p.boards[id]
        if(rows?.length) {
          const title=event.mode==='daily'?'每日 '+event.route.seed+' · '+event.route.name:
            modeNames[event.mode]+' · '+event.route.name+(event.mode!=='style'&&event.title!==event.route.name?' / '+event.title:'')
          boardsById.set(id,assist==='classic'?event:{...event,rideAssist:assist})
          optionsList.push({id,title:title+'　'+({easy:'轻松',standard:'标准',pro:'进阶',classic:'原版'})[assist],date:rows[0].date})
        }
      }
    }
    optionsList.sort((a,b)=>b.date-a.date)
    const boards=optionsList.length?`<div class="choice-row archive-select"><span class="choice-label">选择成绩</span><select id="recordSelect" aria-label="选择成绩">${optionsList.map(o=>`<option value="${o.id}" ${o.id===recordId?'selected':''}>${o.title}</option>`).join('')}</select>
      <button class="choices-open" aria-expanded="false" aria-controls="recordList" hidden><span></span>${icon('chevron')}</button>
      <div id="recordList" class="choices" hidden></div></div><ol id="ranking"></ol>
      <div class="archive-buttons">${action('archive',icon('replay')+'最佳回放')}${action('rematch',icon('play')+'同组再战')}</div>`:'<p>完成一场比赛后，可在这里对比本机前五名的成绩。</p>'
    const legacy=record()
    show(`<div class="profile-page"><header><h1>骑手档案</h1><div>${action('export','导出存档')}${action('import','合并存档')}</div></header>
      <div class="stats">${stat(careerDone(p)+' / 48','生涯')+stat(challengeDone(p)+' / 32','挑战')+stat((p.stats.metres/1000).toFixed(1)+' km','骑行里程')+stat(p.stats.speed+' km/h','最高时速')+stat(p.stats.rides,'骑行次数')}</div>
      ${trophyCase(p)}
      <div class="trophy-layout"><section><h2>成就　${medals.filter(m=>m[2]).length} / ${medals.length}</h2>
      <ul>${accomplishments}</ul></section><section><h2>本机排行榜</h2>${boards}
      <p>花式赛　${styleDone(p)} / 16　·　同分时用时少者优先</p>
      ${legacy?`<p>经典风岬个人最佳　${clockText(legacy.time)}</p>`:''}
      <p>${profile.saved?'进度保存在此浏览器。合并存档会保留更高星数和更快成绩，采用导入的车辆配置。':'浏览器存储不可用，请导出档案以保留本次进度。'} 幽灵仅保留在原设备。</p>
      </section></div></div>`)
    if(optionsList.length){
      gameChoices(byId('recordSelect'))
      drawBoard()
      content.scrollTop=recordTop
      recordTop=0
    }
    actions.backdrop()
  }
  function drawBoard() {
    recordId=byId('recordSelect').value
    const rows=profile.data.boards[recordId]
    const hasTape=!!profile.recording(recordId)
    content.querySelector('[data-do="archive"]').hidden=!hasTape
    content.querySelector('[data-do="rematch"]').hidden=!unlocked(profile.data,boardsById.get(recordId))
    byId('ranking').innerHTML=rows.map((row,i)=>`<li><b>${pad(i+1)}</b> <strong>${row.points?row.points+' 分':clockText(row.time)}</strong>
      <span>${bikes.find(b=>b.id===row.bike).name}　${row.points?clockText(row.time):'+'+row.penalty+' s'}</span><small>${formatDate(row.date)}</small></li>`).join('')
  }
  function draw() {
    if(!page)return
    content.style.removeProperty('--region')
    for(const button of navbar.querySelectorAll('button'))button.setAttribute('aria-pressed',button.dataset.do===page)
    byId('totalStars').innerHTML=icon('star')+starCount(profile.data)+' / 144'
    if(page==='profile')profilePage()
    else if(page==='expedition')expeditionPage()
    else if(page==='garage')garagePage()
    else mapPage()
  }
  function choose(name,btn) {
    const [command,value]=name.split('-')
    const n=Number(value),p=profile.data
    if(menu.some(([id])=>id===name))return open(name)
    switch(command) {
      case 'garage':garageTab=value;break
      case 'camera':
        options.chase=value==='chase'
        prefs.write('chase',options.chase?'1':'0')
        break
      case 'part':
        if(btn?.dataset.part)profile.equip(p.bike,{[btn.dataset.part]:Number(btn.dataset.index)})
        break
      case 'world':
        world=n;routeIndex=n*4;slot=0;daily=false;weather=routes[routeIndex].weather;break
      case 'route':
        routeIndex=n;slot=0;daily=false;weather=routes[n].weather;break
      case 'slot':slot=n;break
      case 'style':style=true;free=false;weather=routes[routeIndex].weather;break
      case 'free':free=true;style=false;break
      case 'time':style=free=false;weather=routes[routeIndex].weather;break
      case 'daily':remember(dailyEvent());break
      case 'ride':return launch(pending)
      case 'recommended':return open('career')
      case 'classic':return launch(singleEvent(0,'classic'))
      case 'frame':profile.equip(value);break
      case 'stock':{
        const keys=garageTab==='performance'?Object.keys(parts):garageTab==='appearance'?['paint',...Object.keys(cosmetics)]:['kit']
        profile.equip(p.bike,Object.fromEntries(keys.map(key=>[key,stock[key]])))
        break
      }
      case 'test':{
        const session=returnTo&&pending?pending:singleEvent(routeIndex,'free')
        const route=session.route
        return launch({...session,key:'test-'+route.id,mode:'free',rule:'finish',title:route.name+' · 试骑',
          start:0,end:route.length,fitting:true})
      }
      case 'paint':case 'kit': {
        const item=(command==='paint'?paints:kits)[n]
        if(item.stars>starCount(p))return toast('生涯累计 '+item.stars+' 星解锁「'+item.name+'」')
        profile.equip(p.bike,{[command]:n});break
      }
      case 'fitted':return back()
      case 'embark':profile.embark(Math.floor(Math.random()*4294967295));break
      case 'supply':profile.supply(value);break
      case 'path':return launch(expeditionEvent(p.expedition,n))
      case 'retire':btn.textContent='确认结束，结算本次积分';btn.dataset.do='confirmRetire';return
      case 'confirmRetire':profile.retire();break
      case 'rematch':return launch(boardsById.get(recordId))
      case 'archive':{
        const tape=profile.recording(recordId),race=boardsById.get(recordId)
        if(!tape||!race)return toast('本机未保留这场回放')
        recordTop=content.scrollTop
        close(false)
        return actions.archive(race,tape)
      }
      case 'export':{
        const blob=new Blob([JSON.stringify(p)],{type:'application/json'})
        const a=document.createElement('a')
        a.download='Cloudbreak-'+new Date().toISOString().slice(0,10)+'.json'
        a.href=URL.createObjectURL(blob)
        a.click()
        setTimeout(()=>URL.revokeObjectURL(a.href),1000)
        return
      }
      case 'import':return byId('loadProfile').click()
      default:return
    }
    redrawSelection(command==='garage')
  }
  function redrawSelection(newTab=false){
    const top=content.scrollTop
    const panes=['.lines','.race-details','.gear-list'].map(sel=>[sel,content.querySelector(sel)?.scrollTop])
    draw()
    content.scrollTop=top
    for(const [sel,y] of panes){
      const pane=content.querySelector(sel)
      if(pane && y&&!(newTab&&sel==='.gear-list'))pane.scrollTop=y
    }
    if(top)preview.draw()
  }
  function handle(e) {
    const button=e.target.closest('button[data-do]')
    if(!button)return
    const keyboard=e.detail===0
    const name=button.dataset.do
    choose(name,button)
    if(keyboard && page) {
      const control=name==='part'?content.querySelector('button[data-part="'+button.dataset.part+'"][data-index="'+button.dataset.index+'"]'):
        content.querySelector('[data-do="'+name+'"]')||navbar.querySelector('[data-do="'+name+'"]')
      if (control) control.focus({preventScroll:true})
      else byId('leaveHub').focus()
    }
  }
  camp.innerHTML=nav()
  navbar.innerHTML=nav()
  camp.addEventListener('click',handle)
  hub.addEventListener('click',handle)
  byId('leaveHub').onclick=back
  content.addEventListener('change',e=>{
    const el=e.target
    if(el.id==='recordSelect')return drawBoard()
    if(el.id==='weather'){
      weather=el.value
      redrawSelection()
      content.querySelector('.condition [aria-checked=true]')?.focus({preventScroll:true})
    }
  })
  byId('loadProfile').onchange=async e=>{
    const file=e.target.files[0]
    if(!file)return
    try {
      if(file.size>3000000)throw Error('size')
      profile.importData(await file.text())
      draw()
      toast('存档已合并')
    } catch {toast('无法读取存档，请选择导出的 Cloudbreak 文件。')}
    e.target.value=''
  }
  return {open,back,close,toast,draw,resize:preview.draw,get page(){return page}}
}
