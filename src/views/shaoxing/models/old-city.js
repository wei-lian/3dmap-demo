import { baziBridge } from './old-bridge.js'
import { luxunQuarter } from './old-luxun.js'

// Controls and meshes use the same survey axes. The historical street slopes
// slightly south as it runs east, while the canal runs east of due south.
function view(angle, name, x, y, z, distance, dir) {
  const turn = ([a,b,c]) => [
    a * Math.cos(angle) + c * Math.sin(angle), b,
    c * Math.cos(angle) - a * Math.sin(angle)
  ]
  return {name,target:turn([x,y,z]),distance,dir:turn(dir)}
}

export const oldViews = {
  luxun:[
    view(-.067,'故里景墙',101,4.2,27,29,[1,.18,.36]),
    view(-.067,'周家新台门',-58,3.2,35.7,11.5,[.37,.14,1]),
    view(-.067,'百草园',-57,2,-82,63,[.36,1,.57]),
    view(-.067,'三味书屋',22,2.9,94,10,[-1,.15,.05])
  ],
  bazi:[
    view(.20,'七梁九柱',0,3.1,0,24,[.04,.20,1]),
    view(.20,'三河交汇',0,1.8,3,59,[.36,1,.35]),
    view(.20,'八字桥直街',-5,3.3,0,25,[-1,.54,.03]),
    view(.20,'稽山河沿',0,2.1,-10,37,[.04,.34,-1])
  ]
}

export function buildOldCity(id) {
  if (id==='bazi') return baziBridge()
  if (id==='luxun') return luxunQuarter()
  throw new RangeError('Unknown old town site ' + id)
}
