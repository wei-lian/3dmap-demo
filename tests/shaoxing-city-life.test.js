import test from 'node:test'
import assert from 'node:assert/strict'
import { places, modelFor } from '../src/views/shaoxing/places.js'
import { oldWalk } from '../src/views/shaoxing/models/old-walk.js'
import { townWalk } from '../src/views/shaoxing/models/town-walk.js'
import { gardenWalk } from '../src/views/shaoxing/models/garden-walk.js'
import { siteActivity } from '../src/views/shaoxing/site-activity.js'
import { release } from '../src/views/shaoxing/viewer.js'

const stops = { ...oldWalk, ...townWalk, ...gardenWalk }

for (const place of places) {
  test(`${place.name} 的访客沿可行走地面活动`, async () => {
    const { root } = await modelFor(place.id)
    let activity
    try {
      activity = siteActivity(root, stops[place.id])
      assert.ok(activity, '景区应有可用的访客路径')
      let people = 0
      activity.root.traverse(node => {
        if (node.isInstancedMesh && node.name === '街道活动 · person') people += node.count
      })
      assert.ok(people > 0, '访客应实际生成')
      activity.update(0)
      activity.update(.1)
    } finally {
      activity?.dispose()
      release(root)
    }
  })
}
