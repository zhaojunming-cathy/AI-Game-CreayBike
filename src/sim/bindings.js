import {prefs} from './preferences.js'

export const defaultKeys={
  left:'KeyA', right:'KeyD', pedal:'KeyW', brake:'KeyS',
  jump:'Space', pump:'ShiftLeft', rear:'KeyX', forward:'KeyQ', back:'KeyE', trick:'KeyZ', sprint:'KeyB'
}
const captions={
  left:'左转',right:'右转',pedal:'踩踏',brake:'刹车',jump:'起跳',
  pump:'压车',rear:'后刹',forward:'压车头',back:'抬车头',trick:'空中特技',sprint:'爆发'
}
export const arrows={ArrowUp:'pedal',ArrowDown:'brake',ArrowLeft:'left',ArrowRight:'right'}
export const shortcuts={KeyH:'hide',KeyC:'square',KeyM:'mute',KeyV:'switchView',KeyF:'full',KeyR:'restart',Escape:'pause',KeyP:'pause',Enter:'confirm'}
const allowed=code=>typeof code==='string' && /^(?:Key[A-Z]|Digit\d|ShiftLeft|ShiftRight|Space|BracketLeft|BracketRight|Comma|Period|Slash|Minus|Equal)$/.test(code)&&!shortcuts[code]
const names={ShiftLeft:'左 Shift',ShiftRight:'右 Shift',Space:'空格',BracketLeft:'[',BracketRight:']',Comma:',',Period:'.',Slash:'/',Minus:'-',Equal:'='}
const glyph=code=>names[code]||code.replace(/^(?:Key|Digit)/,'')

export function readKeys(){
  try {
    const bindings=JSON.parse(prefs.read('keys','{}'))
    if(bindings && !bindings.trick)bindings.trick=['KeyZ','KeyT','KeyB'].find(code=>!Object.values(bindings).includes(code))
    if(bindings&&!bindings.sprint)bindings.sprint=['KeyB','KeyT','KeyG','KeyJ','KeyK','KeyL','KeyO','KeyU','KeyI','KeyY','KeyN'].find(code=>!Object.values(bindings).includes(code))
    const values=Object.keys(defaultKeys).map(key=>bindings[key])
    if(values.every(allowed)&&new Set(values).size===values.length)
      return Object.fromEntries(Object.keys(defaultKeys).map((key,i)=>[key,values[i]]))
  } catch { /* Use factory controls when the saved map is damaged. */ }
  return {...defaultKeys}
}

export function bindingEditor(container,options,changed){
  let waiting='', note
  function render(){
    const expanded=container.firstElementChild?.open
    container.innerHTML=`<details ${expanded?'open':''}><summary><svg aria-hidden="true"><use href="#i-keys"/></svg>键鼠与自定义按键</summary>
     <div class="key-table">${Object.keys(defaultKeys).map(k=>`<button data-key="${k}">${captions[k]}<kbd>${glyph(options.bindings[k])}</kbd></button>`).join('')}</div>
     <button class="link" data-key="factory">恢复默认按键</button>
     <small role="status"></small>
     <p>方向键也能转向、踩踏和制动。按住压车蓄力，再按起跳。空中压低或抬高车头，尽量顺坡落地。</p>
     <p>腾空后按特技键做甩尾。按住压车做 360° 转体，按住压低车头做桌面动作，按住后刹做车把旋转。按视角键可从后方观看。</p>
     <p>鼠标左键拖动转向，轻点起跳，中键踩踏，右键刹车。</p>
     <p>P 暂停　R 重试　V 视角　M 静音　H 隐藏界面${document.getElementById('expand')?'　F 全屏':''}　C 方形画幅</p>
    </details>`
    note=container.querySelector('small')
    container.firstElementChild.ontoggle=e=>{if(!e.target.open)cancel()}
  }
  function cancel(){
    if(!waiting)return
    container.querySelector('[data-key="'+waiting+'"] kbd').textContent=glyph(options.bindings[waiting])
    waiting=''
    note.textContent=''
  }
  function save(){
    const focus=waiting
    waiting=''
    prefs.write('keys',JSON.stringify(options.bindings))
    render()
    container.querySelector('[data-key="'+focus+'"]')?.focus({preventScroll:true})
    changed()
  }
  function keydown(e){
    if(!waiting)return false
    if(e.code==='Escape'||e.code==='Tab'){cancel();return true}
    if(!allowed(e.code)) {
      note.textContent='请选择字母、数字、Shift 或空格，避开固定快捷键。'
      return true
    }
    const current=options.bindings
    const conflict=Object.keys(current).find(key=>current[key]===e.code)
    if(conflict)current[conflict]=current[waiting]
    current[waiting]=e.code
    save()
    return true
  }
  container.onclick=e=>{
    const btn=e.target.closest('button')
    if(!btn)return
    cancel()
    waiting=btn.dataset.key
    if(waiting==='factory'){options.bindings={...defaultKeys};save();return}
    btn.querySelector('kbd').textContent='…'
    note.textContent='按下新键，重复按键将互换。Esc 取消。'
  }
  container.onfocusout=e=>{if(waiting&&!container.contains(e.relatedTarget))cancel()}
  render()
  return {cancel,keydown}
}

export const keyNames=options=>Object.fromEntries(Object.entries(options.bindings).map(([k,v])=>[k,glyph(v)]))
