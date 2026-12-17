import { createDashboard } from '../mock/dashboard.js'

// 后端接入边界：替换此函数的请求实现，页面无需感知原始接口字段。
export async function loadDashboard(filters, { signal } = {}) {
  await new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, 380)
    signal?.addEventListener('abort', () => { clearTimeout(timer); reject(new DOMException('请求已取消', 'AbortError')) }, { once: true })
  })
  if (signal?.aborted) throw new DOMException('请求已取消', 'AbortError')
  return createDashboard(Number(filters.year))
}
