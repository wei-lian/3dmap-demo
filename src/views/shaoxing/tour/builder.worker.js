import { bakeSite } from './site-builder.js'
import { warmAtlas } from './cartography.js'

self.onmessage=({data:{order,input}})=>{
  for (const id of order) {
    try{
      const {groups,buffers}=bakeSite(id,input)
      self.postMessage({id,groups},buffers)
    }catch(error){
      self.postMessage({id,error:error.message})
    }
  }
  try {
    warmAtlas(input.data,input.street.origin,(span,bitmap)=>self.postMessage({span,bitmap},[bitmap]))
  }catch{
    // 部分浏览器只支持离屏 WebGL。主线程绘制同一套线形作为后备。
  }
  self.postMessage({done:true})
  self.close()
}
