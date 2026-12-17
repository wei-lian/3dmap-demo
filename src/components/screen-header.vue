<script setup>
import { Box, Map, Clock3, Home, GraduationCap, Trophy, BriefcaseBusiness, ChartNoAxesCombined, Pause, Play, Maximize, Minimize, RefreshCw, ChevronDown } from 'lucide-vue-next'
defineProps({ year: Number, date: String, enabled: Boolean, loading: Boolean, fullscreen: Boolean, active: String })
defineEmits(['update:year', 'toggle-motion', 'fullscreen', 'refresh', 'navigate'])
const nav = [{ id: 'overview', label: '学生概况', icon: Home }, { id: 'academic', label: '学业分析', icon: GraduationCap }, { id: 'research', label: '科研竞赛', icon: Trophy }, { id: 'career', label: '就业发展', icon: BriefcaseBusiness }, { id: 'evaluation', label: '综合评价', icon: ChartNoAxesCombined }, { id: 'campus', label: '3D 智慧园区', icon: Box }, { id: 'guide', label: '手绘导览', icon: Map }]
</script>

<template>
  <header class="screen-header">
    <div class="screen-header__landscape"></div>
    <div class="school-brand">
      <svg class="school-brand__seal" viewBox="0 0 80 80" aria-label="绍兴大学示意校徽"><circle cx="40" cy="40" r="36"/><circle cx="40" cy="40" r="31"/><circle cx="40" cy="40" r="22"/><path d="M22 44h36M25 49h30M29 54h22M29 39V29l11-7 11 7v10M35 39V29h10v10M19 60Q40 72 61 60"/><text x="40" y="17">SHAOXING UNIVERSITY</text><text x="40" y="66">绍 兴 大 学</text></svg>
      <div class="school-brand__name"><strong>绍兴大学</strong><small>SHAOXING UNIVERSITY</small></div>
      <span class="school-brand__divider"></span>
      <div class="school-brand__college"><b>统计学院</b><small>School of Statistics</small></div>
    </div>
    <div class="screen-header__title"><span class="screen-header__eyebrow">STUDENT DEVELOPMENT DATA CENTER</span><h1>绍兴大学<span> · </span>统计学院学生发展数据驾驶舱</h1><p>数据驱动成长 · 洞察统计未来</p></div>
    <div class="screen-header__meta"><div class="screen-header__clock"><Clock3 :size="19"/><time>{{ date }}</time></div><div class="screen-header__term"><label class="year-select"><select :value="year" :disabled="loading" aria-label="统计学年" @change="$emit('update:year', Number($event.target.value))"><option :value="2026">2026–2027学年</option><option :value="2025">2025–2026学年</option><option :value="2024">2024–2025学年</option></select><ChevronDown :size="13"/></label><span>第1学期</span></div></div>
    <nav class="screen-header__nav" aria-label="数据分析导航"><button v-for="item in nav" :key="item.id" :class="{ 'is-active': active === item.id }" :aria-current="active === item.id ? 'page' : undefined" @click="$emit('navigate', item.id)"><component :is="item.icon" :size="22"/><span>{{ item.label }}</span></button></nav>
    <div class="screen-header__tools"><span class="demo-tag"><i></i>示例数据</span><span class="tool-divider"></span><button :title="enabled ? '关闭动效' : '开启动效'" :aria-label="enabled ? '关闭动效' : '开启动效'" :aria-pressed="enabled" @click="$emit('toggle-motion')"><Pause v-if="enabled" :size="15"/><Play v-else :size="15"/></button><button title="刷新数据" aria-label="刷新数据" :disabled="loading" :aria-busy="loading" @click="$emit('refresh')"><RefreshCw :size="15" :class="{ 'is-spinning': loading }"/></button><button :title="fullscreen ? '退出全屏' : '全屏展示'" :aria-label="fullscreen ? '退出全屏' : '全屏展示'" @click="$emit('fullscreen')"><Minimize v-if="fullscreen" :size="16"/><Maximize v-else :size="16"/></button></div>
  </header>
</template>
