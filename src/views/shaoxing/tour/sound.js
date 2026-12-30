// 从地图页点击带扬声器的入口时，在浏览器认可的手势内开启音频。
// 直接访问网址或另开标签时，仍从静音字幕开始，避免自动播放限制。
let primed,expiry
function unclaimed() {
  clearTimeout(expiry)
  primed?.close()
  primed=null
}
export function primeNarration(event) {
  if(event.button!==0 || event.ctrlKey || event.shiftKey || event.altKey || event.metaKey)return
  if(!window.AudioContext||matchMedia('(prefers-reduced-motion: reduce)').matches)return
  unclaimed()
  try {
    const pending=new AudioContext()
    primed=pending
    pending.resume().catch(()=>{if(pending===primed)unclaimed()})
    expiry=setTimeout(unclaimed,25000)
  }catch{unclaimed()}
}

// 轻量原创环境配乐。只在用户主动打开配乐时创建，随镜头脚本暂停。
function waterBed(ctx) {
  const bus=ctx.createGain()
  bus.gain.value=.085
  bus.connect(ctx.destination)
  const reverb=ctx.createDelay(.7),decay=ctx.createGain()
  reverb.delayTime.value=.46
  decay.gain.value=.27
  bus.connect(reverb);reverb.connect(decay);decay.connect(ctx.destination);decay.connect(reverb)
  let next=0
  const tones=[146.832,220,277.183,164.814,246.942,329.628,369.994,440]
  function chord() {
    const t=ctx.currentTime
    if(t<next)return
    const index=Math.floor(t/6)%4
    for(const j of [index%2,index%2+2,4+index]){
      const oscillator=ctx.createOscillator(),gain=ctx.createGain()
      oscillator.frequency.value=tones[j]
      gain.gain.setValueAtTime(0,t)
      gain.gain.linearRampToValueAtTime(.18,t+1.7+j*.1)
      gain.gain.exponentialRampToValueAtTime(.0001,t+9)
      oscillator.connect(gain);gain.connect(bus)
      oscillator.start(t);oscillator.stop(t+9.1)
    }
    next=t+6
  }
  return {tick:chord,dispose(){bus.disconnect();reverb.disconnect();decay.disconnect()}}
}

export function soundtrack(clips,onStatus,playlist=[]) {
  let ctx,source,playing,lastKey,enabled=false,music=false,bed,spoken,disposed=false
  if(primed?.state==='running'){
    ctx=primed;primed=null;enabled=true
  }
  unclaimed()
  const cache=new Map(), abort=new AbortController()
  let keys
  function schedule(nodes){
    keys=nodes.flatMap(node=>node.narration.map((_,i)=>node.id+'-'+i))
  }
  schedule(playlist)
  const stop=()=>{
    if(source){source.onended=null;source.stop();source.disconnect();source=null}
    if(spoken){window.speechSynthesis?.cancel();spoken=null}
    playing=null
  }
  function load(id) {
    if(cache.has(id))return cache.get(id)
    const entry={}
    entry.promise=fetch('/shaoxing/tour/voice/'+encodeURIComponent(clips[id].file),{signal:abort.signal})
      .then(r=>{if(!r.ok)throw new Error('语音不可用');return r.arrayBuffer()})
      .then(bytes=>ctx.decodeAudioData(bytes))
      .then(buffer=>{entry.buffer=buffer;return buffer})
    cache.set(id,entry)
    if(cache.size>5)cache.delete(cache.keys().next().value)
    return entry
  }
  function preload(id) {
    if(!enabled||!ctx||!clips[id]||cache.has(id))return
    const entry=load(id)
    entry.promise.catch(()=>{if(cache.get(id)===entry)cache.delete(id)})
  }
  function speak(text) {
    if(!text||disposed||!enabled)return
    if(!window.speechSynthesis||typeof SpeechSynthesisUtterance==='undefined'){
      onStatus('未找到可用语音，已保留字幕')
      return
    }
    const speech=new SpeechSynthesisUtterance(text)
    speech.lang='zh-CN'
    speech.rate=1.03
    speech.onerror=e=>{if(speech===spoken && !['interrupted','canceled'].includes(e.error))onStatus('语音暂不可用，已保留字幕')}
    spoken=speech
    window.speechSynthesis.speak(speech)
  }
  function play(id,text,offset,clock) {
    stop()
    if(!enabled||!ctx||!text)return
    const clip=clips[id]
    const request={id,clock,progress:0}
    playing=request
    if(!clip||clip.text!==text){speak(text);return}
    if(offset>=clip.duration)return
    const entry=load(id)
    function start(buffer) {
      if(disposed||playing!==request||!enabled)return
      // 仅补偿解码期间画面已经走过的时间。首次绘制阻塞主线程时，时钟没有前进。
      const pos=offset+request.progress
      if(request.holdUntil)request.readyAt=performance.now()
      if(pos>=buffer.duration)return
      source=ctx.createBufferSource()
      source.buffer=buffer;source.connect(ctx.destination)
      const activeSource=source
      source.onended=()=>{activeSource.disconnect();if(source===activeSource)source=null}
      source.start(0,Math.max(0,pos))
    }
    if(entry.buffer)start(entry.buffer)
    else {
      // 首次解码期间保留首帧，超时后放行画面，避免网络异常卡住整场巡游。
      if(clock)request.holdUntil=performance.now()+1200
      entry.promise.then(start).catch(()=>{
        if(playing!==request||disposed)return
        request.holdUntil=0
        cache.delete(id);speak(text)
      })
    }
    if(clock&&keys.length)preload(keys[(keys.indexOf(id)+1)%keys.length])
  }
  function advance(dt) {
    if(!playing?.holdUntil)return dt
    const delta=Math.min(dt,Math.max(0,(performance.now()-(playing.readyAt||playing.holdUntil))/1000))
    if(playing.readyAt)playing.holdUntil=0
    else playing.progress+=delta
    return delta
  }
  function unlock(voice,score) {
    if(disposed)return false
    try {
      if(voice||score) {
        ctx??=new AudioContext()
        if(ctx.state!=='running')ctx.resume().catch(()=>onStatus('浏览器阻止了声音，请再次点击语音开关'))
      }
      if(enabled!==voice)lastKey=null
      enabled=voice;music=score
      if(!voice)stop()
      if(!score){bed?.dispose();bed=null}
      return true
    } catch {
      onStatus('当前环境不支持声音，可继续阅读字幕')
      return false
    }
  }
  function sync(state,running) {
    const key=state.key
    if(!running) {
      if(playing?.clock)stop()
      lastKey=null
    } else if(enabled&&state.cue){
      // 一句只启动一次。慢帧不能当作用户拖动进度，显式跳转时由 pause 清除分句键。
      if(lastKey!==key||!playing?.clock) {
        lastKey=key
        play(key,state.cue.text,state.offset<.1?0:state.offset,true)
      }
    }else if(playing?.clock){stop();lastKey=null}
    const score=music&&running&&state.node.music==='water'
    if(score && ctx) {
      bed??=waterBed(ctx)
      bed.tick()
    }else if(bed){bed.dispose();bed=null}
  }
  return {unlock,sync,advance,preload,schedule,
    get voice(){return enabled},
    explain(id,text){lastKey=null;play(id,text,0,false)},
    pause(){lastKey=null;stop();bed?.dispose();bed=null},
    dispose(){disposed=true;abort.abort();stop();cache.clear();bed?.dispose();ctx?.close()}
  }
}
