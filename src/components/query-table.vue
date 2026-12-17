<script setup>
import { computed, ref, watch } from 'vue'
import { Search, RotateCcw, ChevronLeft, ChevronRight } from 'lucide-vue-next'
import ElEmpty from 'element-plus/es/components/empty/index'
import 'element-plus/es/components/empty/style/css'
const props = defineProps({ columns: Array, rows: Array, searchLabel: { type: String, default: '搜索名称' }, filters: Array, pageSize: { type: Number, default: 4 }, detail: Boolean })
defineEmits(['detail'])
const keyword = ref(''), category = ref('全部'), page = ref(1)
const filtered = computed(() => props.rows.filter(row => (category.value === '全部' || row.category === category.value) && row.cells.some(cell => String(cell).includes(keyword.value.trim()))))
const totalPages = computed(() => Math.max(1, Math.ceil(filtered.value.length / props.pageSize)))
const visible = computed(() => filtered.value.slice((page.value - 1) * props.pageSize, page.value * props.pageSize))
watch([keyword, category, () => props.rows], () => { page.value = 1 })
// 本地筛选不发送请求，不添加虚假的加载锁。
function reset() { keyword.value = ''; category.value = '全部'; page.value = 1 }
</script>

<template>
  <div class="query-table">
    <div class="query-table__filters"><label><Search :size="16"/><input v-model="keyword" :aria-label="searchLabel" :placeholder="searchLabel"/></label><select v-if="filters?.length" v-model="category" aria-label="明细分类"><option>全部</option><option v-for="filter in filters" :key="filter">{{ filter }}</option></select><button class="query-table__reset" @click="reset"><RotateCcw :size="14"/>重置</button><span>共 {{ filtered.length }} 条</span></div>
    <div class="query-table__body"><table><thead><tr><th v-for="column in columns" :key="column">{{ column }}</th><th v-if="detail">操作</th></tr></thead><tbody><tr v-for="row in visible" :key="row.id"><td v-for="(cell, index) in row.cells" :key="index">{{ cell }}</td><td v-if="detail"><button class="text-button" @click="$emit('detail', row)">查看 →</button></td></tr></tbody></table><el-empty v-if="!filtered.length" :image-size="45" description="当前条件下暂无数据"><button class="text-button" @click="reset">清空筛选</button></el-empty></div>
    <footer class="query-table__pager"><small>手动翻页 · 查询明细不自动滚动</small><div><button aria-label="上一页" :disabled="page <= 1" @click="page--"><ChevronLeft :size="15"/></button><span>{{ page }} / {{ totalPages }}</span><button aria-label="下一页" :disabled="page >= totalPages" @click="page++"><ChevronRight :size="15"/></button></div></footer>
  </div>
</template>
