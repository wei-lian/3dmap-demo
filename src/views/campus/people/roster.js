// 三组青年角色共用一套动作。每个角色独立记忆最后应用的服装和配件。
export const people = [
  {id:'yan', name:'许言', gender:'男', group:'读书会', height:179, hair:'侧梳短发', outfit:'knit', accessory:'glasses'},
  {id:'he', name:'苏禾', gender:'女', group:'读书会', height:166, hair:'侧分短发', outfit:'knit', accessory:'glasses'},
  {id:'chuan', name:'林川', gender:'男', group:'跑步社', height:184, hair:'后梳短发', outfit:'tee', accessory:'audio'},
  {id:'qing', name:'陆晴', gender:'女', group:'跑步社', height:171, hair:'高马尾', outfit:'tee', accessory:'audio'},
  {id:'chen', name:'顾辰', gender:'男', group:'摄影社', height:176, hair:'蓬松短发', outfit:'coat', accessory:'none'},
  {id:'yue', name:'沈月', gender:'女', group:'摄影社', height:169, hair:'披肩长发', outfit:'coat', accessory:'none'},
  {id:'whale', name:'小蓝鲸', group:'品牌吉祥物', outfit:'ribbon', accessory:'none'}
]
export const adults = people.filter(p=>p.gender)
export const uniforms = {knit:'长袖衬衫',tee:'校园短袖',coat:'工装外套'}
export const mascotUniforms = {ribbon:'领巾裙装',sailor:'海军背带裙',sport:'运动套装'}
export const accessories = {none:'无配饰',glasses:'眼镜',audio:'耳机'}
export const outfitsFor = id => id==='whale' ? mascotUniforms : uniforms
export const personFor = id => people.find(p=>p.id===id) || people[0]

// 先按人分组，同一人的三套衣物可复用同一份母版。
export function exportChoices(mode,state){
  const person=id=>normalizeLook({...state.looks[id],id})
  const outfits=id=>Object.keys(outfitsFor(id)).map(outfit=>({...person(id),outfit}))
  if(mode==='wardrobes')return adults.flatMap(p=>outfits(p.id))
  if(mode==='all')return adults.map(p=>person(p.id))
  if(mode==='outfits')return outfits(state.active)
  return [person(state.active)]
}

const storageKey='usx.campus.avatar.v1'
let saved

// 缓存升级、隐私浏览或损坏的数据均回退到可用造型。
export function normalizeLook(value){
  const person=personFor(value?.id)
  return {
    id:person.id,
    outfit:Object.hasOwn(outfitsFor(person.id),value?.outfit)?value.outfit:person.outfit,
    accessory:person.gender&&Object.hasOwn(accessories,value?.accessory)?value.accessory:person.accessory
  }
}
export function wardrobe(){
  let state=saved
  try{state??=JSON.parse(localStorage.getItem(storageKey))}catch{/* 关闭存储时沿用页面内的选择。 */}
  const active=personFor(state?.active).id
  return {active,looks:Object.fromEntries(people.map(p=>[p.id,normalizeLook({...state?.looks?.[p.id],id:p.id})]))}
}
export function selectedLook(){
  const {active,looks}=wardrobe()
  return looks[active]
}
export function remember(state){
  saved=JSON.parse(JSON.stringify(state))
  try{localStorage.setItem(storageKey,JSON.stringify(saved))}catch{/* 不阻止本次漫游。 */}
}
