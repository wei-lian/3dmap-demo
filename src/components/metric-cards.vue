<script setup>
import { computed, inject } from 'vue'
import { UsersRound, GraduationCap, UserRound, Trophy, BriefcaseBusiness } from 'lucide-vue-next'
import { useCount } from '../composables/use-motion'
const props = defineProps({ metrics: Array })
const motion = inject('motion'), replay = inject('replay')
const { progress } = useCount(computed(() => 1), motion.enabled, motion.active, replay)
const icons = { users: UsersRound, graduation: GraduationCap, graduate: UserRound, trophy: Trophy, briefcase: BriefcaseBusiness }
</script>

<template>
  <div class="metric-cards"><article v-for="metric in metrics" :key="metric.id" class="metric-card" :class="`metric-card--${metric.icon}`"><div class="metric-card__visual"><component :is="icons[metric.icon]" :size="53" :stroke-width="1.7"/><span class="metric-card__orbit"></span></div><div class="metric-card__info"><h2>{{ metric.label }}</h2><p><strong>{{ (metric.value * progress).toLocaleString('en-US', { minimumFractionDigits: metric.precision || 0, maximumFractionDigits: metric.precision || 0 }) }}</strong><span>{{ metric.unit }}</span></p></div><small class="metric-card__change">▲ {{ metric.change }}%<span>较上学年</span></small></article></div>
</template>
