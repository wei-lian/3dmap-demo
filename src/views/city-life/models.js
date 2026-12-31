import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// All models are in metres, with +X forward and Y up. Bake the small coloured
// pieces into one geometry per model so every moving object can be instanced.
const ink = 0x27343b, rubber = 0x283036, metal = 0x9eaeb1, glass = 0x496979
// Separate clothing geometry keeps skin and hair colours unchanged in each batch.
export const PERSON_VARIANTS = [
  { body: 'person', arm: 'arm', shirt: 0x527d91 },
  { body: 'personWarm', arm: 'armWarm', shirt: 0x986259 },
  { body: 'personLight', arm: 'armLight', shirt: 0xb4a583 },
  { body: 'personGreen', arm: 'armGreen', shirt: 0x697d59 }
]
function rider({box,tube,ball}, seated) {
  const hip=seated, shoulder=[hip[0]+.16,hip[1]+.42,0]
  tube(hip,shoulder,.17,0x507c91,.19)
  ball(shoulder[0]+.05,shoulder[1]+.2,0,.12,.15,.12,0xc99e80)
  ball(shoulder[0]+.025,shoulder[1]+.29,0,.15,.082,.14,0xddd8ba)
  for (const side of [-1,1]) {
    tube([shoulder[0],shoulder[1]-.05,side*.15],[shoulder[0]+.23,shoulder[1]-.2,side*.19],.06,0x507c91)
    tube([shoulder[0]+.23,shoulder[1]-.2,side*.19],[shoulder[0]+.45,shoulder[1]-.16,side*.23],.044,0xc99e80)
    tube([hip[0],hip[1],side*.10],[hip[0]+.29,hip[1]-.31,side*.13],.095,0x394655)
    tube([hip[0]+.29,hip[1]-.31,side*.13],[hip[0]+.13,hip[1]-.62,side*.15],.067,0x394655)
    box(hip[0]+.2,hip[1]-.64,side*.15,.23,.09,.11,ink)
  }
}
function workshop(build) {
  const pieces = []
  const up = new T.Vector3(0, 1, 0)
  function add(geometry, color, position, rotation = null) {
    if (geometry.index) geometry = geometry.toNonIndexed()
    if (rotation?.isQuaternion) geometry.applyQuaternion(rotation)
    else if (rotation) geometry.applyQuaternion(new T.Quaternion().setFromEuler(new T.Euler(...rotation)))
    geometry.translate(...position)
    const c = new T.Color(color), n = geometry.getAttribute('position').count
    const colors = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) { colors[3*i] = c.r; colors[3*i+1] = c.g; colors[3*i+2] = c.b }
    geometry.setAttribute('color', new T.BufferAttribute(colors, 3))
    // Box and cylinder geometries have different UV conventions. They are not
    // needed by the vertex-colour material.
    geometry.deleteAttribute('uv')
    pieces.push(geometry)
  }
  const box = (x,y,z,a,b,c,color,rotation) => add(new T.BoxGeometry(a,b,c),color,[x,y,z],rotation)
  const ball = (x,y,z,a,b,c,color) => {
    const g = new T.SphereGeometry(1, 8, 6); g.scale(a,b,c); add(g,color,[x,y,z])
  }
  const tube = (a,b,r,color,r2 = r) => {
    const from = new T.Vector3(...a), to = new T.Vector3(...b), d = to.clone().sub(from), len = d.length()
    if (!len) return
    const q = new T.Quaternion().setFromUnitVectors(up,d.normalize())
    add(new T.CylinderGeometry(r2,r,len,7),color,from.add(to).multiplyScalar(.5).toArray(),q)
  }
  const wheel = (x,y,z,r,width,color = metal) => {
    tube([x,y,z-width/2],[x,y,z+width/2],r,rubber)
    tube([x,y,z-width*.53],[x,y,z+width*.53],r*.65,color)
    tube([x,y,z-width*.55],[x,y,z+width*.55],r*.22,ink)
  }
  const ring = (x,y,z,r) => {
    add(new T.TorusGeometry(r,.025,5,14),rubber,[x,y,z])
    add(new T.TorusGeometry(r-.038,.012,4,14),metal,[x,y,z])
    for (let i=0;i<4;i++) {
      const a=i*Math.PI/4, dx=Math.cos(a)*r*.92, dy=Math.sin(a)*r*.92
      tube([x-dx,y-dy,z],[x+dx,y+dy,z],.007,metal)
    }
  }
  build({box,ball,tube,wheel,ring})
  const result = mergeGeometries(pieces, false)
  for (const p of pieces) p.dispose()
  result.computeBoundingSphere()
  return result
}

export function makeLifeModels() {
  const car = color => workshop(({box,ball,tube,wheel}) => {
    box(0,.46,0,4.15,.28,1.69,ink)
    box(0,.72,0,4.23,.42,1.78,color)
    box(1.56,.94,0,1.12,.16,1.71,color)
    box(-1.67,.93,0,.87,.16,1.71,color)
    // Sloped windscreen and rear glass, with a painted roof and pillars.
    box(-.2,1.16,0,2.22,.52,1.53,glass)
    box(-.22,1.48,0,1.86,.13,1.49,color)
    for (const s of [-1,1]) {
      tube([.98,.94,s*.82],[.56,1.48,s*.72],.056,color)
      tube([-1.37,.94,s*.82],[-1.12,1.48,s*.72],.065,color)
      box(-.30,1.19,s*.79,.07,.5,.06,ink)
      box(.72,1.03,s*.94,.24,.12,.2,color)
      box(2.13,.82,s*.59,.045,.16,.35,0xf0ecd2)
      box(-2.13,.82,s*.59,.045,.16,.34,0xb64532)
      for (const x of [-1.32,1.29]) wheel(x,.32,s*.81,.32,.19)
    }
    box(2.14,.51,0,.05,.13,1.26,ink)
  })
  const bicycle = workshop(({box,tube,ring,ball}) => {
    const rear=[-.63,.34,0], front=[.67,.34,0], crank=[-.08,.38,0], seat=[-.26,.9,0], neck=[.43,.9,0]
    ring(...rear,.325); ring(...front,.325)
    for (const [a,b] of [[rear,seat],[seat,crank],[crank,rear],[seat,neck],[neck,crank],[neck,front]]) tube(a,b,.026,0x3b929a)
    tube(seat,[-.3,1.01,0],.025,metal); box(-.3,1.02,0,.27,.065,.17,ink)
    tube(neck,[.43,1.04,0],.024,metal); tube([.43,1.04,-.26],[.43,1.04,.26],.022,ink)
    tube([-.08,.38,-.12],[-.08,.38,.12],.03,metal)
    box(-.08,.38,.16,.15,.04,.08,ink)
    rider({box,tube,ball},[-.28,1.03,0])
  })
  const scooter = workshop(({box,tube,wheel,ball}) => {
    wheel(-.62,.24,0,.23,.14); wheel(.67,.24,0,.23,.14)
    box(-.33,.46,0,.82,.27,.39,0x689b8a); box(-.36,.72,0,.63,.13,.39,ink)
    box(.04,.32,0,.76,.09,.4,0x446f6b)
    tube([.67,.24,0],[.45,.92,0],.045,metal)
    box(.45,.7,0,.18,.43,.37,0x689b8a)
    tube([.44,.94,-.27],[.44,.94,.27],.027,ink)
    for (const s of [-1,1]) {
      tube([.44,.96,s*.23],[.5,1.12,s*.32],.013,metal)
      ball(.5,1.13,s*.32,.056,.045,.052,ink)
    }
    box(.56,.84,0,.07,.13,.22,0xf0ecd2)
    rider({box,tube,ball},[-.31,.78,0])
  })
  function person(shirt, style) {
    return workshop(({box,tube,ball}) => {
      const depth = [.25,.22,.28,.26][style], width = [.38,.35,.405,.39][style]
      box(0,1.16,0,depth,.48,width,shirt)
      if (style === 1 || style === 2) box(0,.955,0,depth+.025,.10,width+.025,shirt)
      // A narrow collar sits below the neck on each of the shirt shapes.
      box(0,1.38,0,depth*.73,.035,.17,shirt)
      box(0,.91,0,.22,.16,.34,0x394655)
      tube([0,1.38,0],[0,1.47,0],.065,0xc09276)
      const head = [1,.96,1.025,.99][style]
      ball(.015,1.58,0,.125*head,.16*head,.12*head,0xc99e80)
      const hair = [0x3e3934,0x342e2a,0x51443a,0x34312e][style]
      ball(-.015,1.68,0,.13,.086,.125,hair)
      if (style === 1) {
        ball(-.105,1.57,0,.075,.14,.115,hair)
        ball(-.15,1.48,0,.064,.09,.07,hair)
      } else if (style === 2) {
        // A small sun hat and brim distinguish one of the silhouettes.
        box(.025,1.68,0,.33,.025,.31,0xb7ab86)
        ball(0,1.72,0,.125,.075,.12,0xb7ab86)
      } else if (style === 3) {
        box(-.15,1.17,0,.09,.3,.25,0x76634e)
        ball(.078,1.665,0,.07,.044,.112,hair)
      }
    })
  }
  // Limb geometry is centred at the joint and swings in the walking plane.
  const leg = workshop(({box,tube}) => {
    tube([0,0,0],[0,-.42,0],.082,0x394655,.061)
    tube([0,-.42,0],[0,-.79,0],.061,0x394655,.05)
    box(.065,-.80,0,.25,.10,.12,ink)
  })
  const arm = shirt => workshop(({tube,ball}) => {
    tube([0,0,0],[0,-.27,0],.062,shirt,.048)
    tube([0,-.27,0],[0,-.48,0],.048,0xc99e80,.037)
    ball(0,-.5,0,.047,.065,.046,0xc99e80)
  })
  const lamp = workshop(({box,tube,ball}) => {
    box(0,.09,0,.46,.18,.46,0x8e9690)
    tube([0,.16,0],[0,6.1,0],.095,0x57686b,.062)
    tube([0,6.05,0],[.7,6.45,0],.055,0x57686b)
    tube([.7,6.45,0],[1.25,6.45,0],.055,0x57686b)
    box(1.2,6.4,0,.65,.16,.3,0x647579)
    box(1.2,6.31,0,.52,.035,.24,0xf0e7c5)
  })
  const bench = workshop(({box,tube}) => {
    for (const x of [-.62,.62]) {
      tube([x,.02,-.19],[x,.45,-.19],.043,ink)
      tube([x,.02,.19],[x,.45,.19],.043,ink)
      tube([x,.42,-.19],[x,.9,-.24],.034,ink)
    }
    for (let i=0;i<4;i++) box(0,.46,-.19+i*.125,1.75,.075,.105,0x98714f)
    for (let i=0;i<3;i++) box(0,.64+i*.12,-.24,1.75,.09,.065,0x98714f)
  })
  const bin = workshop(({box,tube}) => {
    tube([0,.04,0],[0,.79,0],.24,0x537d71,.26)
    tube([0,.79,0],[0,.86,0],.29,ink)
    box(0,.84,0,.27,.055,.19,0x26353b)
  })
  const people = {}
  PERSON_VARIANTS.forEach(({body,arm: armName,shirt}, style) => {
    people[body] = person(shirt,style)
    people[armName] = arm(shirt)
  })
  return { car: car(0xb8c7c5), blueCar: car(0x427584), bicycle, scooter, ...people, leg, lamp, bench, bin }
}
