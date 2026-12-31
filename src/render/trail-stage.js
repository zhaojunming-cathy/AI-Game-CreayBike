import * as T from 'three'
import {currentCourse, selectCourse} from '../world/course.js'
import {makeRidge} from '../world/land.js'
import {treeline} from '../world/treeline.js'
import {scrubland} from '../world/scrub.js'
import {lift} from '../world/lift.js'
import {addRanges} from '../world/ranges.js'
import {trailFurniture} from '../world/trail-furniture.js'
import {meadow} from '../world/meadow.js'
import {createBoulders} from '../world/boulders.js'
import {groundCover} from '../world/ground-cover.js'
import {gates} from '../world/gates.js'
import {finishGantry} from '../world/finish.js'
import {landmark} from '../world/landmarks.js'
import {createRoost} from '../world/roost.js'

function release(root) {
  root.userData.banner?.dispose()
  const resources=new Set()
  root.traverse(o=>{
    if(o.geometry) resources.add(o.geometry)
    if(o.material) resources.add(o.material)
    if(o.customDepthMaterial) resources.add(o.customDepthMaterial)
    if(o.isInstancedMesh) resources.add(o)
  })
  for(const resource of resources) resource.dispose()
  root.removeFromParent()
}

const noGrove={shade(){}}

function createLandscape(scene,quality,maps,shade,base) {
  const group=new T.Group()
  const layers={...maps}
  const region=currentCourse.route.world
  group.name=currentCourse.route.name
  scene.add(group)
  const systems=[]
  const ridge=makeRidge(group,layers,quality)
  systems.push(ridge)
  if (region===0 || region===1) systems.push(meadow(group,layers,quality))
  else groundCover(layers,8,9)
  const {contours,falls,plants}=addRanges(group,layers,quality)
  if(plants.length)systems.push(base.grove.patch(group,plants))
  const coastline=region===0?base.ocean.coastline(group,contours,falls):null
  trailFurniture(group)
  const site=landmark(group)
  const trees=treeline(group,quality,site)
  if(trees)systems.push(trees)
  if(region===2)systems.push(scrubland(group,quality))
  if(region===3)systems.push(lift(group))
  systems.push(createBoulders(group,layers,quality,noGrove))
  shade(group)
  return {
    systems,falls,
    releaseBuffers(){
      ridge.dispose()
      layers.rootMap.value.dispose()
    },
    dispose(){
      for(const sys of systems) sys.dispose?.()
      coastline?.()
      release(group)
      layers.rootMap.value.dispose()
    }
  }
}

export function trailStage(scene,quality,base,maps,shade) {
  let landscape=null,flags=null,checks=null,showFinish=false
  const debris=createRoost(scene,quality)
  function change(course,tour) {
    const previous=currentCourse
    selectCourse(course)
    const classic=course.route.id==='windward'
    const coastal=course.route.world===0
    base.group.visible=classic
    base.water.visible=coastal
    for(const item of base.water.children) item.visible=classic || item.name==='Tidal shelf'
    base.grove.coastal.value=classic?1:0
    if(previous.route.id!==course.route.id || (!classic && !landscape)) {
      landscape?.dispose()
      landscape=classic?null:createLandscape(scene,quality,maps,shade,base)
    }
    if(!flags || showFinish!==tour || previous.route.id!==course.route.id || previous.START!==course.START || previous.FINISH!==course.FINISH) {
      if(flags)release(flags)
      flags=new T.Group()
      flags.name='Stage markers'
      scene.add(flags)
      checks=gates(flags,classic?base.grove:noGrove)
      showFinish=tour
      if(tour)finishGantry(flags,course)
      shade(flags)
    }
  }
  function update(p) {
    if(base.water.visible)base.ocean.update(p)
    for(const system of landscape?.systems??base.systems) system.update(p)
    checks.update(p)
    debris.update({...p,lead:p.wheelSource||p.lead})
  }
  return {change,update,releaseBuffers:()=>landscape?.releaseBuffers(),get falls(){return landscape?.falls}}
}
