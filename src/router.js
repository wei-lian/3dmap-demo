import { createRouter, createWebHashHistory } from 'vue-router'

export const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: '/', redirect: '/shaoxing' },
    { path: '/shaoxing', name: 'shaoxing', component: () => import('./views/shaoxing/atlas.vue'), meta: { title: '绍兴三维地图', map: true } },
    { path: '/shaoxing/show', name: 'shaoxing-show', component: () => import('./views/shaoxing/tour/city-tour.vue'), meta: { title: '水城绍兴 · 三维城市漫游', map: true } },
    { path: '/nanchang', name: 'nanchang', component: () => import('./views/nanchang/atlas.vue'), meta: { title: '南昌三维地图', map: true } },
    { path: '/campus', name: 'campus', component: () => import('./views/campus/campus-entry.vue'), meta: { title: '3D 智慧园区', map: true } },
    { path: '/guide', name: 'guide', component: () => import('./views/campus/guide.vue'), meta: { title: '手绘导览', map: true } },
    { path: '/overview', name: 'overview', component: () => import('./views/overview.vue'), meta: { title: '学生概况', eyebrow: 'STUDENT OVERVIEW' } },
    { path: '/academic', name: 'academic', component: () => import('./views/academic.vue'), meta: { title: '学业分析', eyebrow: 'ACADEMIC PERFORMANCE' } },
    { path: '/research', name: 'research', component: () => import('./views/research.vue'), meta: { title: '科研竞赛', eyebrow: 'RESEARCH & COMPETITION' } },
    { path: '/career', name: 'career', component: () => import('./views/career.vue'), meta: { title: '就业发展', eyebrow: 'CAREER DEVELOPMENT' } },
    { path: '/evaluation', name: 'evaluation', component: () => import('./views/evaluation.vue'), meta: { title: '综合评价', eyebrow: 'STUDENT GROWTH EVALUATION' } },
    { path: '/:pathMatch(.*)*', redirect: '/overview' }
  ]
})

// 对可直达URL的学年口径统一校验，避免显示未支持的周期。
router.beforeEach(to => {
  const year = Number(to.query.year)
  if (![2024, 2025, 2026].includes(year)) return { ...to, query: { ...to.query, year: 2026 }, replace: true }
})
