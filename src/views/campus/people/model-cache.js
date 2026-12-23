// 只缓存 GLB 字节。每次创建独立骨骼、材质和动画，释放实例时互不影响。
// 相同 URL 的选角、路人、玩家和导出共享一次请求，调用方分别取消。
export function modelCache(load,limit=32*1024*1024,ttl=90000){
  const recent=new Map(),pending=new Map()
  let total=0
  function evict(url){
    const entry=recent.get(url)
    if(!entry)return
    clearTimeout(entry.timer)
    recent.delete(url)
    total-=entry.data.byteLength
  }
  function keep(url,data){
    evict(url)
    if(data.byteLength>limit)return
    while(total+data.byteLength>limit)evict(recent.keys().next().value)
    const timer=setTimeout(()=>evict(url),ttl)
    timer.unref?.()
    recent.set(url,{data,timer})
    total+=data.byteLength
  }
  return async function get(url,signal){
    signal.throwIfAborted()
    const entry=recent.get(url)
    if(entry){
      keep(url,entry.data)
      return entry.data
    }
    let job=pending.get(url)
    if(!job){
      const controller=new AbortController()
      job={controller,readers:0}
      pending.set(url,job)
      job.result=Promise.resolve().then(()=>load(url,controller.signal)).then(data=>{
        if(!controller.signal.aborted)keep(url,data)
        return data
      }).finally(()=>{if(pending.get(url)===job)pending.delete(url)})
    }
    job.readers++
    let abort
    return new Promise((resolve,reject)=>{
      abort=()=>reject(signal.reason)
      signal.addEventListener('abort',abort,{once:true})
      job.result.then(resolve,reject)
    }).finally(()=>{
      signal.removeEventListener('abort',abort)
      job.readers--
      if(job.readers===0&&pending.get(url)===job){
        pending.delete(url)
        job.controller.abort()
      }
    })
  }
}
