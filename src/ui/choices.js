// The saved preference, change events and option labels have a single source.
// Native selects are retained as progressive fallback and for save migration.
export function gameChoices(select,icons={}){
  const block=select.closest('.choice-row')
  const name=block.querySelector('.choice-label').textContent
  const buttons=block.querySelector('.choices')
  select.tabIndex=-1
  select.setAttribute('aria-hidden','true')
  const values=Array.from(select.options)
  const long=select.id==='recordSelect'
  if(long){
    const toggle=block.querySelector('.choices-open')
    toggle.hidden=false
    toggle.onclick=()=>{
      const show=buttons.hidden
      buttons.hidden=!show
      toggle.setAttribute('aria-expanded',show)
      if(show){
        const selected=buttons.querySelector('[aria-checked=true]')
        selected?.focus({preventScroll:true})
        selected?.scrollIntoView({block:'nearest'})
      }
    }
    block.onkeydown=e=>{
      if(e.code==='Escape'&&!buttons.hidden){
        e.preventDefault()
        e.stopPropagation()
        toggle.click()
        toggle.focus()
      }
    }
  }
  const list=values.map((option,index)=>{
    const button=document.createElement('button')
    button.type='button'
    button.value=option.value
    button.setAttribute('role','radio')
    if(icons[option.value])button.innerHTML='<svg aria-hidden="true"><use href="#i-'+icons[option.value]+'"/></svg>'
    button.append(document.createTextNode(option.text))
    button.onclick=()=>{
      if(index!==select.selectedIndex){
        select.selectedIndex=index
        select.dispatchEvent(new Event('change',{bubbles:true}))
      }
      if(long){
        const toggle=block.querySelector('.choices-open')
        buttons.hidden=true
        toggle.setAttribute('aria-expanded','false')
        toggle.focus()
      }
    }
    return button
  })
  const sync=()=>{
    list.forEach((button,i)=>{
      const active=i===select.selectedIndex
      button.setAttribute('aria-checked',active)
      button.tabIndex=active?0:-1
      button.disabled=select.disabled||values[i].disabled
    })
    if(long)block.querySelector('.choices-open span').textContent=values[select.selectedIndex]?.text||''
  }
  buttons.setAttribute('role','radiogroup')
  buttons.setAttribute('aria-label',name)
  buttons.replaceChildren(...list)
  buttons.onkeydown=e=>{
    const step={ArrowRight:1,ArrowDown:1,ArrowLeft:-1,ArrowUp:-1}[e.key]
    const current=list.indexOf(e.target)
    if(!step||current<0)return
    e.preventDefault()
    let next=current
    do next=(next+step+list.length)%list.length
    while(next!==current&&list[next].disabled)
    list[next].focus()
    if(!long)list[next].click()
  }
  select.addEventListener('change',sync)
  block.classList.add('enhanced')
  sync()
  return sync
}
