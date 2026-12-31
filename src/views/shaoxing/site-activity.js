import { planActivity } from '../city-life/plan-activity.js'
import { activityOnPaths } from '../city-life/site-activity.js'
import { walkGround } from './walk-ground.js'

export function siteActivity(model, stops) {
  if (model.userData.landscape) return planActivity(model.userData.landscape.plan)
  if (!stops?.length) return null
  return activityOnPaths(stops, walkGround(model))
}
