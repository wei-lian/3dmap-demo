import test from 'node:test'
import assert from 'node:assert/strict'
import { campusNames, getCampus } from '../src/views/campus/campus-data.js'
import { spatialIndex } from '../src/views/campus/spatial.js'
import { nearbyPlaces } from '../src/views/campus/nearby.js'
import { plan } from '../src/views/campus/paths.js'

for (const key of Object.keys(campusNames)) {
  test(campusNames[key] + ' · 周边只列出其它地点，按实际路网距离排序，同入口设施可互查', () => {
    const campus = getCampus(key)
    const index = spatialIndex(campus)
    const sites = campus.sites.map(p => index.getObjectInfo(index.idOf(p.id)))
    for (const current of [...sites,...index.facilities]) {
      const result = nearbyPlaces(campus, index, current)
      assert.equal(result.length, 4)
      assert.equal(new Set(result.map(r=>r.id)).size, 4)
      let previous = 0
      for (const item of result) {
        assert.notEqual(item.id, current.id)
        const other = index.getObjectInfo(item.id)
        assert.ok(item.meters >= previous)
        previous = item.meters
        if (current.site === other.site) assert.equal(item.meters, 0)
        else assert.equal(item.meters,plan(campus,[current.site.id,other.site.id]).meters)
      }
      if (current.type === 'facility') assert.equal(result[0].id,index.idOf(current.site.id))
    }
  })
}
