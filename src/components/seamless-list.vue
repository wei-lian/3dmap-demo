<script setup>
import LoopViewport from './loop-viewport.vue'
defineProps({ items: Array })
defineEmits(['select'])
</script>

<template>
  <LoopViewport :reset-key="items.map(item => item.id).join(',')" label="学生成长动态，悬停或聚焦暂停滚动">
    <template #default="{ duplicate }"><button v-for="item in items" :key="item.id" class="activity-row" :tabindex="duplicate ? -1 : 0" @click="$emit('select', item)"><i></i><time>{{ item.date }}</time><span>{{ item.name }}</span><small>{{ item.status }}</small></button></template>
  </LoopViewport>
</template>
