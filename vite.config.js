import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue()],
  server: { port: 5173 },
  build: { rollupOptions: { output: {
    // 仅拆分实际引用模块，避免入口级分包把整套组件库打进产物。
    manualChunks(id) {
      if (id.includes('/node_modules/echarts/') || id.includes('/node_modules/zrender/')) return 'charts'
      if (id.includes('/node_modules/@vue/') || id.includes('/node_modules/vue/')) return 'vue'
    }
  } } }
})
