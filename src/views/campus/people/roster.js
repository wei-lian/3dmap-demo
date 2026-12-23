// 陆游沿用提供的持书造型和独立动作。身高为戴帽后的校园展示尺寸。
export const scholar={id:'luyou',name:'陆游',group:'南宋诗人',guest:true,height:155,outfit:'robe',accessory:'book'}
export const isScholar=id=>id===scholar.id
export const scholarClips=['Walk','WalkForward','Idle','Nod']
export const campusClips=['Idle','Walk','Wave','Run','Bow']
export const people = [
  {id:'yan', name:'许言', gender:'男', group:'读书会', height:179, hair:'侧梳短发', outfit:'knit', accessory:'glasses'},
  {id:'he', name:'苏禾', gender:'女', group:'读书会', height:166, hair:'侧分短发', outfit:'knit', accessory:'glasses'},
  {id:'chuan', name:'林川', gender:'男', group:'跑步社', height:184, hair:'后梳短发', outfit:'tee', accessory:'audio'},
  {id:'qing', name:'陆晴', gender:'女', group:'跑步社', height:171, hair:'高马尾', outfit:'tee', accessory:'audio'},
  {id:'chen', name:'顾辰', gender:'男', group:'摄影社', height:176, hair:'蓬松短发', outfit:'coat', accessory:'none'},
  {id:'yue', name:'沈月', gender:'女', group:'摄影社', height:169, hair:'披肩长发', outfit:'coat', accessory:'none'},
  scholar,
  {id:'whale', name:'小蓝鲸', group:'品牌吉祥物', form:'儿童', hair:'海浪长发', height:142, outfit:'sailor', accessory:'none'}
]
export const adults = people.filter(p=>p.gender)
export const whales = [
  people.at(-1),
  {id:'whale-student',name:'小蓝鲸',group:'校园向导',form:'学生',hair:'双束长发',height:167,outfit:'sailor',accessory:'star'},
  {id:'whale-adult',name:'小蓝鲸',group:'校园讲师',form:'成人',hair:'侧低马尾',height:177,outfit:'sailor',accessory:'none'}
]
export const characters = [...adults,...whales,scholar]
export const isWhale = id=>whales.some(p=>p.id===id)
export const uniforms = {knit:'长袖衬衫',tee:'校园短袖',coat:'工装外套'}
export const mascotUniforms = {ribbon:'领巾裙装',sailor:'蓝色背带裙',sport:'运动套装'}
export const accessories = {none:'无配饰',glasses:'眼镜',audio:'耳机',badge:'挂绳证'}
const studentClothes={ribbon:'彩虹百褶裙',sailor:'学院领结',sport:'活力校服'}
const adultClothes={ribbon:'领巾导览服',sailor:'讲师套裙',sport:'蓝白风衣'}
const trims={none:'无配饰',star:'海星徽章',bow:'珊瑚结'}
export const outfitsFor = id => isScholar(id)?{robe:'交领长衫'}:id==='whale-student'?studentClothes:id==='whale-adult'?adultClothes:id==='whale'?mascotUniforms:uniforms
export const accessoriesFor = id => isScholar(id)?{book:'竹笠与书卷'}:isWhale(id)?trims:accessories
export const personFor = id => characters.find(p=>p.id===id) || people[0]

// 先按人分组，同一人的三套衣物可复用同一份母版。
export function exportChoices(mode,state){
  const person=id=>normalizeLook({...state.looks[id],id})
  const outfits=id=>Object.keys(outfitsFor(id)).map(outfit=>({...person(id),outfit}))
  if(mode==='whales')return whales.flatMap(p=>outfits(p.id))
  if(mode==='collection')return characters.flatMap(p=>outfits(p.id))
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
    accessory:Object.hasOwn(accessoriesFor(person.id),value?.accessory)?value.accessory:person.accessory
  }
}
export function wardrobe(){
  let state=saved
  try{state??=JSON.parse(localStorage.getItem(storageKey))}catch{/* 关闭存储时沿用页面内的选择。 */}
  const active=personFor(state?.active).id
  const whale=isWhale(active)?active:isWhale(state?.whale)?state.whale:'whale'
  return {active,whale,looks:Object.fromEntries(characters.map(p=>[p.id,normalizeLook({...state?.looks?.[p.id],id:p.id})]))}
}
export function selectedLook(){
  const {active,looks}=wardrobe()
  return looks[active]
}
export function remember(state){
  saved=JSON.parse(JSON.stringify(state))
  try{localStorage.setItem(storageKey,JSON.stringify(saved))}catch{/* 不阻止本次漫游。 */}
}
