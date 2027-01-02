// These are lexical bindings in the minigame bundle only. The virtual tree
// owns text and event handlers. All drawing and image decoding is native.
import {parseHTML,Event,EventTarget,HTMLElement,HTMLSelectElement,HTMLOptionElement,HTMLInputElement,HTMLButtonElement} from 'linkedom/worker'
import {storageFor} from './platform.js'
export {Event}

export const {document}=parseHTML(__CLOUDBREAK_SHELL__)
export const window=new EventTarget()
export const localStorage=storageFor(tt)
export const performance={now:()=>Date.now()}
export const desktop=tt.getSystemInfoSync().appName==='douyin_web'
export const navigator={}
export const matchMedia=query=>({matches:!desktop&&query.includes('pointer:coarse')})
export let innerWidth,innerHeight,devicePixelRatio

window.localStorage=localStorage
document.hidden=false
document.fonts={ready:Promise.resolve()}
document.fullscreenEnabled=false
const byId=document.getElementById.bind(document)
const permanent=new Map(Array.from(document.querySelectorAll('[id]'),node=>[node.id,node]))
document.getElementById=id=>permanent.get(id)??byId(id)

const create=document.createElement.bind(document)
document.createElement=tag=>{
  if(tag==='canvas')return tt.createCanvas()
  if(tag!=='img')return create(tag)
  const image=tt.createImage()
  if(!image.addEventListener){
    image.addEventListener=(name,handler)=>{image['on'+name]=()=>handler.call(image)}
    image.removeEventListener=name=>{image['on'+name]=null}
  }
  return image
}
document.createElementNS=(_,tag)=>document.createElement(tag)

export function dimensions(layout){
  innerWidth=layout.width
  innerHeight=layout.height
  devicePixelRatio=layout.dpr*layout.scale
}

const rects=new WeakMap()
export function bounds(node,x,y,width,height){
  rects.set(node,{x,y,width,height,left:x,top:y,right:x+width,bottom:y+height})
}
const empty={x:0,y:0,left:0,top:0,bottom:0,right:0,width:0,height:0}
const element=HTMLElement.prototype
element.getBoundingClientRect=function(){return rects.get(this)??empty}
element.getClientRects=function(){return rects.has(this)?[rects.get(this)]:[]}
element.setPointerCapture=()=>{} // The touch adapter captures each identifier.
element.scrollIntoView=function(){this.scrollToChoice?.()}
Object.defineProperty(element,'open',{
  get(){return this.hasAttribute('open')},
  set(value){this.toggleAttribute('open',!!value)}
})
Object.defineProperties(HTMLSelectElement.prototype,{
  selectedIndex:{
    get(){return Math.max(0,Array.from(this.options).findIndex(option=>option.hasAttribute('selected')))},
    set(index){Array.from(this.options).forEach((option,i)=>option.toggleAttribute('selected',i===index))}
  },
  value:{
    get(){return this.options[this.selectedIndex]?.value??''},
    set(value){this.selectedIndex=Array.from(this.options).findIndex(option=>option.value===value)}
  }
})
Object.defineProperty(HTMLOptionElement.prototype,'text',{get(){return this.textContent}})
Object.defineProperty(HTMLButtonElement.prototype,'value',{
  get(){return this.getAttribute('value')??''},
  set(value){this.setAttribute('value',value)}
})
for(const key of ['min','max','step']){
  Object.defineProperty(HTMLInputElement.prototype,key,{
    get(){return this.getAttribute(key)??''},
    set(value){this.setAttribute(key,String(value))}
  })
}
Object.defineProperty(HTMLInputElement.prototype,'valueAsNumber',{
  get(){return Number(this.value)},
  set(value){this.value=String(value)}
})

export function fire(target,type,detail={}){
  const e=new Event(type,{bubbles:true,cancelable:true})
  Object.assign(e,detail)
  target.dispatchEvent(e)
  return e
}
