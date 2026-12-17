<script setup>
defineProps({ title: String, subtitle: String, compact: Boolean })
</script>

<template>
  <section class="screen-panel" :class="{ 'screen-panel--compact': compact }">
    <svg class="screen-panel__frame" viewBox="0 0 1000 500" preserveAspectRatio="none" aria-hidden="true"><path d="M15 1H984L999 16V483L984 499H16L1 484V16Z"/><path class="screen-panel__frame-light" d="M1 100V16L15 1H180M820 499H984L999 483V400"/></svg>
    <header class="screen-panel__header"><h2><i></i>{{ title }}<small v-if="subtitle">{{ subtitle }}</small></h2><div class="screen-panel__actions"><slot name="actions" /></div></header>
    <div class="screen-panel__body"><slot /></div>
    <span class="screen-panel__corner"></span>
  </section>
</template>
