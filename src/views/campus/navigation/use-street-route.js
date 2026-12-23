import { watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

// 只传递南山路名，不把全路的高亮当作某个可点击的业务路段或楼层。
export function useStreetRoute(roads,street,locate){
  const route=useRoute(),router=useRouter(),name=route.name,campus=route.query.campus
  const here=()=>route.name===name&&route.query.campus===campus&&!route.query.object
  let ready=false
  function sync(){
    if(!ready||!here())return
    const road=roads.find(r=>r.name===route.query.street)
    if((road?.name||'')!==street.value)locate(road)
  }
  // 等详情面板收起、原取景恢复后再把道路移到可视区域中心。
  watch(()=>[route.query.street,route.query.object],sync,{flush:'post'})
  watch(street,value=>{
    if(!ready||!here()||(value||undefined)===route.query.street)return
    router.replace({query:{...route.query,street:value||undefined}})
  })
  // 2.5D 需要等待容器量好尺寸，3D 需要等待相机创建完成。
  return ()=>{ready=true;sync()}
}
