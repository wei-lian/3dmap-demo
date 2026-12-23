<script setup>
import { computed, defineAsyncComponent } from 'vue'
import { useRoute } from 'vue-router'
import campuses from './campuses.json'
import CampusGallery from './campus-gallery.vue'

// 入口只加载轻量立体沙盘，选择校区后才启动整校场景和业务图层。
const Park = defineAsyncComponent(() => import('./park.vue'))
const route = useRoute()
const hasCampus = computed(() => typeof route.query.campus === 'string' && Object.hasOwn(campuses,route.query.campus))
</script>
<template>
  <Park v-if="hasCampus"/>
  <CampusGallery v-else/>
</template>
