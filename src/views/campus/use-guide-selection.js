import { computed, onMounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { createExplorer } from './spatial.js'

// 只在导览路由中逐层浏览。显式点击顶部的 3D 标签才能跨引擎。
export function useGuideSelection(campus, focus, restore) {
  const route = useRoute(), router = useRouter()
  const explorer = createExplorer(campus, {focus})
  const { selected: object, idOf, getObjectInfo } = explorer
  const parent = computed(() => getObjectInfo(object.value?.parent))
  // 从其他页面带对象直接进入时，也建立一个干净的导览根记录。
  async function initialize() {
    const id = route.query.object
    if (id && getObjectInfo(id) && !currentDepth()) {
      await router.replace(location(undefined, 0))
      if (route.name === 'guide' && !route.query.object) await router.push(location(id, 1))
    } else sync()
  }
  const currentDepth = () => router.options.history.state?.guideDepth || 0
  const location = (id, depth, street) => ({
    name: 'guide', query: {...route.query, object: id, street}, state: {guideDepth: depth}
  })

  function sync() {
    if (route.name !== 'guide') return
    const id = route.query.object
    if (id && explorer.selectObject(id)) return
    if (object.value) {
      explorer.clearSelection()
      restore()
    }
    if (id) router.replace(location(undefined, 0))
  }
  onMounted(initialize)
  watch(() => route.query.object, sync)

  function select(id) {
    const target = getObjectInfo(id) || getObjectInfo(idOf(id))
    if (!target) return
    if (target === object.value) return explorer.focusObject(target.id)
    // 同一楼层列表内的切换只更新当前页，返回仍然指向整栋建筑。
    const sibling = target.parent && target.parent === object.value?.parent
    if (sibling) router.replace(location(target.id, currentDepth()))
    else router.push(location(target.id, currentDepth() + 1))
  }

  // 从地点详情直接查路时建立独立的导览页，避免历史回退覆盖新路名。
  function selectStreet(name) {
    router.push(location(undefined, 0, name))
  }

  function close() {
    if (!object.value) return
    const depth = currentDepth()
    // go 只回退当前导览内压入的记录，跨页直达的对象没有本地历史。
    if (depth) router.go(-depth)
    else router.replace(location(undefined, 0))
  }

  function back() {
    if (!parent.value) return close()
    const depth = currentDepth()
    if (depth && router.options.history.state?.back === router.resolve(location(parent.value.id, 0)).fullPath) {
      router.back()
    } else router.replace(location(parent.value.id, depth))
  }

  return { explorer, object, parent, select, selectStreet, back, close }
}
