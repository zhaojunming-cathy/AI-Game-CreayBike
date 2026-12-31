import {prefs} from './preferences.js'
import {classic} from '../world/trail-model.js'
const {gateData}=classic

const key='windward-v2'
export function record(){
  try{
    const {time,splits}=JSON.parse(prefs.read(key,'null'))||{}
    if(!Number.isFinite(time)||time<=0||!Array.isArray(splits)||splits.length!==gateData.length)return null
    if(splits.some((t,i)=>!Number.isFinite(t)||t<=(splits[i-1]||0)||t>time))return null
    return {time,splits}
  }catch{return null}
}
export function saveRecord(r){
  if(r.mode!=='finish'||r.splits.length!==gateData.length)return
  const best=record()
  if(!best||r.total<best.time)prefs.write(key,JSON.stringify({time:r.total,splits:r.splits.map(s=>s.time)}))
}
export function award(r){
  if(r.total<=90&&r.penalty===0&&r.cleared===gateData.length)return '金牌 · 完美骑行'
  if(r.total<=105)return '银牌 · 风岬线'
  if(r.total<=120)return '铜牌 · 风岬线'
  return '风岬线 · 完赛'
}
export function deltaText(t){
  if(Math.abs(t)<.005)return '与纪录持平'
  return (t<0?'领先 ':'落后 ')+Math.abs(t).toFixed(2)+' 秒'
}
