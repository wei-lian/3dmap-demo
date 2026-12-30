import { computed, inject, onBeforeUnmount, onMounted, provide, ref, shallowRef, watch } from 'vue'
import { useRoute } from 'vue-router'
import { loadTour, answerQuestion, districtFact } from '../../../services/shaoxing-tour.js'
import { itinerary } from './itinerary.js'
import { createStage } from './stage.js'
import { soundtrack } from './sound.js'

const cameraNames={aerial:'航拍',drive:'行车',walk:'步行',detail:'特写',data:'俯瞰'}
export function useTour(host,pins) {
  const route=useRoute()
  const motion=inject('motion')
  const city=shallowRef(),script=shallowRef(),tour=shallowRef(),state=shallowRef()
  const reports=shallowRef([]),briefing=ref(false),chosenTopic=shallowRef()
  let standard,extended
  const telemetry=shallowRef({}),elapsed=ref(0)
  const themeId=ref('overview'),layers=ref([]),area=ref(''),selection=shallowRef()
  const drawer=ref(''),compactOverride=ref(null),visited=ref([])
  const playing=ref(false),auto=ref(true),manual=ref(false),dragging=ref(false),opening=ref(false)
  const busy=ref('正在加载绍兴市域'),fatal=ref(''),notice=ref(''),answer=ref('')
  const voice=ref(false),music=ref(false),fullscreen=ref(false),hidden=ref(document.hidden)
  const node=computed(()=>state.value?.node)
  const panel=computed(()=>city.value?.themes.find(t=>t.id===themeId.value))
  const districtInfo=computed(()=>area.value&&city.value?districtFact(city.value,panel.value,area.value):null)
  const stop=computed(()=>city.value?.stops.find(s=>s.id===(selection.value?.site||selection.value?.id)) ||
    city.value?.stops.find(s=>node.value?.highlight.includes(s.id)))
  const isCity=computed(()=>node.value?.frame==='city')
  const compact=computed(()=>compactOverride.value ?? !isCity.value)
  const running=computed(()=>playing.value&&!dragging.value&&!busy.value&&!fatal.value&&!hidden.value)
  const animated=computed(()=>motion.active.value&&running.value)
  const mode=computed(()=>{
    if(manual.value)return '自由观察'
    if(node.value?.spotlight&&panel.value?.counts.length)
      return '区县'+city.value.metrics.find(m=>m.id===panel.value.rank).title
    return cameraNames[node.value?.cameraType]
  })
  const summary=computed(()=>area.value?null:chosenTopic.value||(node.value?.spotlight?node.value:null))
  const subtitle=computed(()=>selection.value?.description || chosenTopic.value?.narration[0]?.subtitle || state.value?.cue?.subtitle)
  provide('motion',{enabled:motion.enabled,active:animated})
  let stage,sound,controller,frame,last,queuedFocus,generation=0,promptTimer,replyClip
  let seconds=0,lastUI=0,loading=null,resetCamera=false
  const request=()=>{
    if(!frame&&!hidden.value&&!fatal.value&&stage)frame=requestAnimationFrame(tick)
  }
  function notify(message){
    clearTimeout(promptTimer)
    notice.value=message
    promptTimer=setTimeout(()=>{notice.value=''},3700)
  }
  function fail(error){
    if(error?.name==='AbortError')return
    playing.value=false;busy.value=''
    fatal.value=error.message||'三维场景暂时无法加载'
    sound?.pause()
  }
  function halt(){
    opening.value=false;playing.value=false
    sound?.pause()
    request()
  }
  function takeover(){
    halt()
    manual.value=true
    if(drawer.value==='layers')drawer.value=''
  }
  function prepare(n) {
    if(loading?.id===n.id)return
    const task={id:n.id}
    loading=task
    busy.value='正在准备'+n.name
    sound?.sync(state.value,false)
    stage.prepare(n).then(()=>{
      if(loading!==task)return
      loading=null;busy.value='';last=0;request()
    }).catch(e=>{if(loading===task)fail(e)})
  }
  function enter(n){
    chosenTopic.value=null
    themeId.value=n.dataPanel
    if(n.layers)layers.value=[...n.layers]
  }
  function tick(now) {
    frame=0
    if(!stage||hidden.value||fatal.value)return
    try {
      const firstFrame=!last
      const dt=firstFrame?0:Math.max(0,(now-last)/1000)
      last=now
      if(running.value) {
        seconds=tour.value.advance(seconds,sound.advance(dt),voice.value)
        const end=auto.value?tour.value.total:node.value.end
        if(seconds>=end) {
          if(auto.value&&script.value.loop) {seconds=0;visited.value=[]}
          else {seconds=end-.001;playing.value=false}
        }
      }
      const next=tour.value.locate(seconds)
      const changed=next.node.id!==node.value?.id
      if(changed) {
        enter(next.node)
        selection.value=null;area.value='';manual.value=false
        if(drawer.value==='detail')drawer.value=''
      }
      if(!stage.ready(next.node)){
        state.value=next;elapsed.value=seconds
        prepare(next.node)
        return
      }
      if(loading) {stage.cancelPreparation();loading=null;busy.value='';last=0}
      const check=next.node.checkIn
      if(check && !dragging.value && !visited.value.includes(check))visited.value=[...visited.value,check]
      const opts={time:seconds,motion:motion.enabled.value,running:running.value,
        compact:compactOverride.value??next.node.frame!=='city',area:area.value,layers:layers.value,
        report:next.node.spotlight&&!manual.value&&!selection.value?panel.value:null,
        highlight:selection.value?[selection.value.id]:next.cue?.highlight}
      if(resetCamera){stage.reset(resetCamera==='blend');resetCamera=false}
      const info=stage.render(next,opts,dt)
      if(firstFrame||changed)last=performance.now()
      sound.sync(next,running.value)
      if(queuedFocus&&info) {
        const item=queuedFocus
        queuedFocus=null;stage.focus(item,motion.enabled.value);request()
      }
      if(changed||now-lastUI>65||!running.value||next.key!==state.value?.key) {
        lastUI=now;elapsed.value=seconds;state.value=next
        if(info)telemetry.value=info
      }
      if(running.value || stage.moving)request()
      else last=0
    } catch(e){fail(e)}
  }
  function clearSelection(){
    selection.value=null;area.value=''
    queuedFocus=null;answer.value=''
    drawer.value=''
    sound?.pause()
  }
  function setTime(value) {
    if(!tour.value)return
    opening.value=false
    clearSelection()
    seconds=Math.max(0,Math.min(tour.value.total-.001,Number(value)))
    const next=tour.value.locate(seconds)
    if(loading && loading.id!==next.node.id){
      stage.cancelPreparation();loading=null;busy.value=''
    }
    enter(next.node)
    elapsed.value=seconds;state.value=next;manual.value=false
    resetCamera=true;last=0
    request()
  }
  function play(value=!playing.value){
    if(!value){halt();return}
    opening.value=false
    motion.enabled.value=true
    const wasManual=manual.value
    if(chosenTopic.value||area.value)enter(node.value)
    clearSelection();manual.value=false
    if(seconds>tour.value.total-.02)setTime(0)
    else if(!auto.value&&node.value.end-seconds<.02)setTime(tour.value.nodes[(node.value.index+1)%tour.value.nodes.length].start)
    resetCamera=wasManual?'blend':true
    last=0;playing.value=true;request()
  }
  function jump(id,start=playing.value) {
    const n=tour.value.find(id)
    if(!n)return
    if(start)motion.enabled.value=true
    setTime(n.start)
    playing.value=start
    request()
  }
  function relative(delta) {
    const list=tour.value.nodes
    jump(list[(node.value.index+delta+list.length)%list.length].id)
  }
  function nextStop(delta) {
    const list=city.value.stops
    const i=list.findIndex(s=>s.id===stop.value?.id)
    compactOverride.value=null
    jump(list[(Math.max(0,i)+delta+list.length)%list.length].scene,true)
  }
  function view(type) {
    const id=type==='drive'?'road':type==='walk'?(stop.value?.scene||city.value.stops[0].scene):'sky'
    compactOverride.value=null
    jump(id,type==='aerial'?false:true)
  }
  function toggleAuto(){
    auto.value=!auto.value
    play(auto.value)
  }
  function beginSeek(){dragging.value=true;sound?.pause()}
  function endSeek(){dragging.value=false;last=0;request()}
  function resetView(){
    if(area.value)chosenTopic.value=reports.value.find(n=>n.dataPanel===themeId.value)
    clearSelection();manual.value=false;resetCamera='blend';last=0;request()
  }
  function overview(){
    halt()
    if(!isCity.value||node.value.id!=='sky')jump('sky',false)
    compactOverride.value=null
  }
  function showTheme(id,keepArea=true,read=true) {
    const selected=keepArea?area.value:''
    overview();clearSelection();resetCamera=!selected
    themeId.value=id
    const layer=panel.value.layer
    layers.value=[layer]
    if(selected)district(selected)
    else {
      chosenTopic.value=reports.value.find(n=>n.dataPanel===id)
      if(read&&chosenTopic.value)explain(chosenTopic.value.id+'-0',chosenTopic.value.narration[0].text)
    }
    request()
  }
  function layer(id){
    if(!isCity.value) {overview();drawer.value='layers'}
    layers.value=layers.value.includes(id)?layers.value.filter(k=>k!==id):[...layers.value,id]
    if(selection.value?.layer===id)clearSelection()
    request()
  }
  function explain(id,text){
    if(voice.value)sound.explain(id,text)
  }
  function feature(item,site=stop.value?.id) {
    if(!site)return
    const dest=city.value.stops.find(s=>s.id===site)
    halt()
    if(node.value.frame!==site)jump(dest.scene,false)
    selection.value={...item,layer:'feature',site}
    queuedFocus=selection.value;manual.value=true
    drawer.value='detail';request()
    explain(site+'-'+item.id,item.description)
  }
  function select(item) {
    if(!item)return
    if(item.layer==='feature'){feature(item,item.site);return}
    if(item.layer==='district'){
      const selectedTheme=themeId.value
      const keepLayers=layers.value
      overview();clearSelection()
      themeId.value=selectedTheme
      layers.value=keepLayers
      area.value=item.name
      queuedFocus=item;manual.value=true
      if(districtInfo.value)explain(districtInfo.value.clip,districtInfo.value.answer)
      request();return
    }
    const site=city.value.stops.find(s=>s.id===(item.place||item.id))
    if(site) {
      compactOverride.value=null
      jump(site.scene,false)
      selection.value={...site,site:site.id,layer:'scenic'}
      drawer.value='detail'
      explain('site-'+site.id,site.description)
    }else{
      halt()
      selection.value=item;drawer.value='detail';manual.value=true
      if(item.point)queuedFocus=item
      explain(null,item.description)
    }
    request()
  }
  function district(name){select(stage.find(name))}
  function openDrawer(key) {
    if(drawer.value===key || !key){
      drawer.value='';sound?.pause();answer.value=''
      if(selection.value)selection.value=null
    }else{
      if(key==='layers'&&!isCity.value) overview()
      halt()
      if(key!=='detail')selection.value=null
      drawer.value=key
      if(key==='detail'&&stop.value)explain('site-'+stop.value.id,stop.value.description)
    }
    request()
  }
  function ask(text) {
    if(!text.trim())return
    halt()
    const reply=answerQuestion(text,city.value,stop.value,area.value)
    if(reply.scene)jump(reply.scene,false)
    if(reply.theme)showTheme(reply.theme,false,false)
    if(reply.area)district(reply.area)
    if(reply.feature)feature(reply.feature,reply.feature.site)
    answer.value=reply.answer
    replyClip=reply.clip
    drawer.value='guide'
    if(!reply.area&&!reply.feature)explain(reply.clip,reply.answer)
    request()
  }
  function toggleSound(track) {
    const voiceOn=track==='voice'?!voice.value:voice.value
    const musicOn=track==='music'?!music.value:music.value
    if(!sound.unlock(voiceOn,musicOn))return
    voice.value=voiceOn;music.value=musicOn
    if(track==='voice'&&voiceOn&&running.value) {
      // 在播放中第一次开声时从本句开头听起，已暂停的画面与手动观察不移动。
      const cursor=tour.value.locate(seconds)
      if(cursor.cue) {
        if(cursor.offset>.35&&motion.enabled.value)stage.freeze()
        seconds=cursor.node.start+cursor.cue.at+1e-6
        last=0
      }
    }else if(track==='voice'&&voiceOn) {
      if(drawer.value==='guide'){
        if(answer.value)explain(replyClip,answer.value)
      }else if(drawer.value==='detail') {
        const s=selection.value
        explain(s?.layer==='feature'?s.site+'-'+s.id:'site-'+stop.value?.id,s?.description||stop.value?.description)
      }else if(districtInfo.value)explain(districtInfo.value.clip,districtInfo.value.answer)
      else if(chosenTopic.value)explain(chosenTopic.value.id+'-0',chosenTopic.value.narration[0].text)
      else explain(state.value.key,state.value.cue?.text)
    }
    request()
  }
  function toggleMotion(){
    motion.enabled.value=!motion.enabled.value
    if(!motion.enabled.value)halt()
  }
  function togglePanels(){
    compactOverride.value=!compact.value
    drawer.value='';request()
  }
  function onFullscreen(){fullscreen.value=!!document.fullscreenElement}
  async function full(){
    try{
      if(document.fullscreenElement)await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    }catch {notify('当前窗口不支持全屏，请在浏览器中打开')}
  }
  function present(expand){
    if(!opening.value||busy.value||fatal.value)return
    if(sound.unlock(true,music.value)){
      voice.value=true
      sound.preload(state.value.key)
    }
    // 在同一次点击里调用两项需要用户手势的浏览器功能。
    if(expand&&!document.fullscreenElement)full()
    auto.value=true
    play(true)
    host.value?.focus({preventScroll:true})
  }
  function visibility(){
    hidden.value=document.hidden;last=0
    if(hidden.value){cancelAnimationFrame(frame);frame=0;sound?.pause()}
    else request()
  }
  function shortcut(event){
    if(!tour.value||fatal.value||event.ctrlKey||event.metaKey||event.altKey||event.isComposing)return
    if(event.key==='Escape'&&drawer.value){openDrawer('');return}
    if(event.target.closest?.('button,input,a,select,textarea,[contenteditable]'))return
    if(event.code==='Space')opening.value?present(true):play()
    else if(event.key==='ArrowLeft')relative(-1)
    else if(event.key==='ArrowRight')relative(1)
    else return
    event.preventDefault()
  }
  function destroy(){
    generation++;controller?.abort()
    cancelAnimationFrame(frame);clearTimeout(promptTimer)
    frame=0;last=0;loading=null;queuedFocus=null
    stage?.destroy();stage=null
    sound?.dispose();sound=null
  }
  function setProgram(enabled){
    briefing.value=!!enabled&&!!reports.value.length
    tour.value=briefing.value?extended:standard
    sound.schedule(tour.value.nodes)
  }
  function switchProgram(){
    if(!stage||busy.value||!reports.value.length)return
    const standby=opening.value
    setProgram(!briefing.value)
    auto.value=true;compactOverride.value=null;visited.value=[]
    jump(tour.value.nodes[0].id,!standby)
    opening.value=standby
    if(standby)host.value?.focus({preventScroll:true})
    sound.preload(state.value.key)
  }
  function readEntry(){
    if(!stage||route.name!=='shaoxing-show')return
    setProgram(route.query.briefing==='1')
    const entry=tour.value.find(route.query.scene)||tour.value.nodes[0]
    auto.value=true;compactOverride.value=null;dragging.value=false;visited.value=[]
    setTime(entry.start)
    opening.value=route.query.present==='1'
    playing.value=!opening.value&&route.query.paused!=='1'&&motion.enabled.value
    request()
  }
  async function init() {
    destroy()
    const token=generation
    controller=new AbortController()
    const {signal}=controller
    state.value=null;telemetry.value={};visited.value=[]
    fatal.value='';busy.value='正在加载绍兴市域'
    try {
      const config=await loadTour(signal)
      if(token!==generation)return
      reports.value=config.briefing
      standard=itinerary(config.script)
      extended=reports.value.length?itinerary({...config.script,playlist:[...reports.value,...config.script.playlist]}):standard
      const plan=route.query.briefing==='1'?extended:standard
      const entry=plan.find(route.query.scene)||plan.nodes[0]
      sound=soundtrack(config.clips,notify,plan.nodes)
      sound.preload(entry.id+'-0')
      // 舞台按稳定的镜头 ID 查找资源，切换两套时序时无需重新加载城市或景区。
      const next=await createStage(host.value,pins.value,{...config,tour:standard,first:entry.frame},
        {select,refresh:request,error:fail,takeOver:takeover},signal)
      if(token!==generation){next.destroy();return}
      stage=next
      city.value=config.city;script.value=config.script;tour.value=plan
      layers.value=city.value.layers.filter(l=>l.visible).map(l=>l.id)
      voice.value=sound.voice;music.value=false
      busy.value=''
      readEntry()
    }catch(e){if(token===generation)fail(e)}
  }
  watch(motion.enabled,v=>{if(!v)halt();request()})
  watch([()=>route.query.scene,()=>route.query.present,()=>route.query.paused,()=>route.query.briefing],readEntry)
  onMounted(()=>{
    document.addEventListener('visibilitychange',visibility)
    document.addEventListener('fullscreenchange',onFullscreen)
    window.addEventListener('keydown',shortcut)
    window.addEventListener('pointerup',endSeekIfDragging)
    window.addEventListener('pointercancel',endSeekIfDragging)
    onFullscreen();init()
  })
  function endSeekIfDragging(){if(dragging.value)endSeek()}
  onBeforeUnmount(()=>{
    destroy()
    document.removeEventListener('visibilitychange',visibility)
    document.removeEventListener('fullscreenchange',onFullscreen)
    window.removeEventListener('keydown',shortcut)
    window.removeEventListener('pointerup',endSeekIfDragging)
    window.removeEventListener('pointercancel',endSeekIfDragging)
  })
  return {city,script,tour,state,telemetry,elapsed,themeId,layers,area,selection,drawer,visited,playing,opening,present,
    reports,briefing,summary,switchProgram,
    auto,manual,busy,fatal,notice,answer,voice,music,fullscreen,node,panel,stop,isCity,compact,running,
    animated,mode,subtitle,motion:motion.enabled,init,play,jump,relative,nextStop,view,toggleAuto,beginSeek,endSeek,
    setTime,resetView,showTheme,layer,feature,select,district,districtInfo,openDrawer,ask,toggleSound,toggleMotion,
    togglePanels,full,zoom:k=>stage?.zoom(k)}
}
