// Share the exact same geometry, transforms and pigments with Blender.
import { mkdirSync, writeFileSync, copyFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { Box3, Vector3 } from 'three'
import { places, modelFor } from '../../../src/views/shaoxing/places.js'

const out=fileURLToPath(new URL('../../caches/shaoxing/',import.meta.url))
mkdirSync(out,{recursive:true})
const selection=process.argv[2]
const chosen=selection?places.filter(p=>p.id===selection):places
if(!chosen.length) throw new Error('Missing site')
const data=[]
for (const {id,name,lon,lat,precision,yaw} of chosen) {
  const {root}=await modelFor(id)
  root.updateMatrixWorld(true)
  const size=new Box3().setFromObject(root).getSize(new Vector3()).toArray()
  const pieces=[]
  root.traverse(obj=>{
    if(!obj.isMesh) return
    const geom=obj.geometry.index?obj.geometry.toNonIndexed():obj.geometry.clone()
    geom.applyMatrix4(obj.matrixWorld)
    const {position,color}=geom.attributes
    const pigment=color?.array || new Float32Array(position.array.length).fill(1)
    if (!position.count || position.count%3 || !position.array.every(Number.isFinite)) throw new Error(name+' invalid geometry')
    const file=id+'-'+pieces.length+'.bin'
    writeFileSync(out+file,Buffer.concat([Buffer.from(position.array.buffer),Buffer.from(pigment.buffer)]))
    pieces.push({name:obj.name||name,file,count:position.count})
    geom.dispose()
  })
  data.push({id,name,lon,lat,precision,size,pieces,yaw})
  console.log(name,pieces.length,'meshes',pieces.reduce((n,p)=>n+p.count/3,0),'triangles')
}
copyFileSync(new URL('../../../artifacts/shaoxing/print.png',import.meta.url),out+'print.png')
writeFileSync(out+'plan.json',JSON.stringify(data))
