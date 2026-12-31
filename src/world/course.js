import {classic} from './trail-model.js'

// One world is rendered at a time. Scenes and the pacer use live bindings.
// Race objects and map previews keep their own immutable trail references.
export let currentCourse
export let START, FINISH, LENGTH, GATES, JUMPS, SECTIONS, gateData, rockData
export let trackX, baseY, widthAt, trailOffset, trailWidth, section, crossHeight
export let ground, dx, bend, slopeAt, grade, metres, flowerZone, safeLine

export function selectCourse(trail) {
  currentCourse = trail
  ;({ START, FINISH, LENGTH, GATES, JUMPS, SECTIONS, gateData, rockData,
    trackX, baseY, widthAt, trailOffset, trailWidth, section, crossHeight,
    ground, dx, bend, slopeAt, grade, metres, flowerZone, safeLine } = trail)
}

selectCourse(classic)
