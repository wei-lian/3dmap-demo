// 书屋的进深朝局部 -Z。沿用原房间、八仙桌和学生桌的位置，补作案头陈设。
// 木构、书册和文房用具为示意，未作为文物实测数据。
const elm=0x744328,chestnut=0x532e1e,edge=0x996c44,brass=0xb79557,ebony=0x252424
const paper=0xe9d9b1

function volume(m,x,y,z,w,d,cover) {
  const {box}=m
  box(x,y,z,w,.038,d,paper)
  box(x,y+.038,z,w+.008,.008,d+.008,cover)
  box(x-w*.47,y,z,.026,.048,d+.008,cover)
  for(const k of [-.4,-.13,.14,.39])box(x-w*.44,y+.047,z+k*d,.059,.004,.008,paper)
  box(x+w*.26,y+.047,z-d*.19,.046,.004,d*.45,paper)
}

function writingTable(m) {
  const {box,turn,beam}=m
  const z=-1.55
  for(const s of [-1,1]) {
    // 牙板、横枨和桌角包边。
    box(0,.58,z+s*.45,1.72,.056,.057,chestnut)
    box(.84*s,.54,z,.052,.083,.95,chestnut)
    box(.84*s,.38,z+.45,.11,.068,.11,elm)
    box(.84*s,.98,z+.45,.107,.056,.115,brass)
    beam([s*.52,.925,z+.45],[s*.84,.67,z+.45],.044,.04,elm)
  }
  box(0,1.126,z+.557,1.92,.023,.016,edge)
  for(const [x,dz,c] of [[.61,-.11,0x283c49],[.62,.15,0x73614a]]) {
    const dz1=z+dz
    volume(m,x,1.16,dz1,.39,.23,c)
    volume(m,x+.009,1.21,dz1,.36,.208,0x46586b)
    if(dz<0)volume(m,x-.008,1.26,dz1,.36,.2,0x624634)
  }
  box(-.35,1.16,z+.22,.23,.028,.138,ebony)
  turn(-.39,1.184,z+.22,[[0,.055],[.009,.047]],16,0x0e1720)
  for(let j=0;j<7;j++){
    const a=j*Math.PI*2/7,x=-.68+Math.cos(a)*.052,u=-1.48+Math.sin(a)*.05
    const tip=[x+Math.cos(a)*.067,1.57+.055*Math.cos(j*4),u+Math.sin(a)*.067]
    beam([x,1.31,u],tip,.016,.016,j%2?0xb8874c:0x2c1e17)
    beam(tip,[tip[0],tip[1]+.045,tip[2]],.02,.02,brass)
  }
  turn(-.68,1.336,-1.48,[[0,.103],[.02,.103]],14,brass)
  turn(-.62,1.16,z+.275,[[0,.06],[.022,.092],[.11,.084],[.15,.05],[.168,.063]],16,0xe7e7dc)
  turn(-.62,1.199,z+.275,[[0,.094],[.02,.093]],16,0x2c587c)
  turn(-.62,1.319,z+.275,[[0,.06],[.012,.065]],16,0x284969)
  box(.23,1.16,z+.25,.056,.073,.053,0xaa331f)
}

export function studyDetail(m){
  const {box,beam,inscribe,place}=m
  // 题字使用与现有店铺相同的独立贴面。正对书桌时上联在右。
  function calligraphy(text,x,y,z,w,h,color,vertical=false) {
    inscribe(text,x,y,z,w,h)
    Object.assign(m.root.userData.inscriptions.at(-1),{color,vertical})
  }
  box(0,2.789,-2.999,2.868,.81,.042,0x282322)
  calligraphy('三味書屋',0,3.18,-2.966,2.46,.628,'#f7d795')
  box(-1.326,2.861,-2.959,.057,.145,.017,0xbc5136)
  for(const s of [-1,1]) {
    box(0,3.184+s*.373,-2.97,2.781,.012,.013,brass)
    box(s*1.38,2.81,-2.97,.013,.756,.013,brass)
    box(s*1.55,.762,-3.149,.379,2.58,.051,0x291e19)
    box(s*1.55,.797,-3.116,.322,2.51,.015,0x68432a)
    calligraphy(s>0?'至樂無聲惟孝悌':'太羹有味是讀書',s*1.55,2.05,-3.097,.281,2.29,'#f4dcab',true)
    box(s*.999,.586,-3.118,.056,2.142,.045,0x433022)
    box(s*2.15,.35,-3.18,.145,3.45,.19,elm)
    for(let i=0;i<5;i++) {
      const x=s*(2.68+i*.69)
      box(x,.36,-3.32,.67,.93,.102,chestnut)
      box(x,.456,-3.263,.54,.709,.052,elm)
      box(x,1.26,-3.25,.717,.065,.16,edge)
      box(x+.344,.38,-3.26,.064,3.44,.156,chestnut)
      for (const h of [1.4,3.51])box(x,h,-3.312,.69,.045,.098,elm)
    }
    // 门楣内侧的斜撑、雀替和格扇边线。
    for(const k of [-1,1]){
      const col=s*(k<0?2.02:5.75)
      box(col,.356,3.405,.31,.196,.31,0x79716b)
      box(col,3.58,3.395,.353,.123,.435,edge)
    }
    for(let i=0;i<5;i++) {
      const length=.24+i*.124
      box(s*(1.963-length/2),3.28+i*.095,3.43,length,.097,.212,i%2?elm:chestnut)
    }
    beam([s*1.943,3.146,3.55],[s*1.169,3.71,3.55],.049,.048,edge)
    for(const h of [1.187,1.58,3.14,3.597])box(s*3.926,h,3.489,3.714,.022,.016,edge)
    for(const x of [2.67,4.71])for(const z of [-2.24,-.1,1.85]){
      box(s*x,.591,z+.212,1.08,.053,.046,elm)
      box(s*x,.577,z-.21,1.08,.05,.046,elm)
      place(s*x,0,z,.052*s,()=>volume(m,.369,1.16,-.03,.224,.263,z>0?0x545568:0x30475c))
    }
  }
  for(const h of [.54,2.698])box(0,h,-3.118,2.079,.044,.054,0x59432b)
  box(0,3.725,3.521,11.52,.045,.063,edge)
  for(const z of [2.82,.875,-1.97]){
    box(0,3.695,z,11.87,.15,.252,chestnut)
    box(0,3.686,z,11.85,.035,.217,elm)
  }
  writingTable(m)
}
