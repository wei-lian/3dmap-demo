import { createTopic } from '../mock/topics.js'

// 各专题的独立数据入口；真实接口在这里适配为对应页面模型。
export async function loadTopic(name, filters, { signal } = {}) {
  if (signal?.aborted) throw new DOMException('请求已取消', 'AbortError')
  await new Promise((resolve, reject) => {
    const onAbort = () => { clearTimeout(timer); reject(new DOMException('请求已取消', 'AbortError')) }
    const timer = setTimeout(() => { signal?.removeEventListener('abort', onAbort); resolve() }, 240)
    signal?.addEventListener('abort', onAbort, { once: true })
  })
  return createTopic(name, Number(filters.year))
}
