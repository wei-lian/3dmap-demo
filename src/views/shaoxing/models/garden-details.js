import { wood, trim, stoneGray } from './garden-buildings.js'

const gold=0xc89853,dark=0x47332c
// Small-scale fittings are authored in local coordinates, separate from the
// primary geometry. The reader renders the plaques using the user's CJK font.
export function finishSite(m,id) {
  const {local,box,rod,stone,carving,layer,sign,lantern} = m
  function plaque(text,x,y,z,w,angle=0) {
    const h=w*.29
    local(x,y,z,angle,()=>{
      box(0,-h/2,0,w,h,.14,gold)
      box(0,-h/2+.055,.07,w-.11,h-.11,.082,0x243535)
      sign(text,0,0,.115,w-.21,h-.13)
      for(const s of [-1,1]) {
        box(s*(w/2-.18),-.08,.136,.17,.16,.052,gold)
        box(s*w*.37,.3*h,-.13,.12,.55,.3,dark)
      }
    })
  }
  function ledge(x,z,l,y=.85) {
    for(let j=0;j<l;j++) {
      box(x+j,y,z,.989,.123,.56,j%3?stoneGray:0xaaa596)
      if(j%3===0) {
        box(x+j,y,z,.18,.78,.22,trim)
        stone(x+j,y+.84,z,.18,.21,.18,trim)
      }
      box(x+j,y+.49,z,1,.1,.14,trim)
    }
  }
  function incense(x,z) {
    rod([x,.85,z],[x,1.07,z],.93,stoneGray,.93,8)
    for(const s of [-1,1]) for(const t of [-1,1]) rod([x+s*.5,1.07,z+t*.5],[x+s*.38,1.64,z+t*.38],.107,0x486052)
    carving(x,1.74,z,.84,.38,.78,0x536454)
    rod([x,1.96,z],[x,2.03,z],.84,gold,.83,16)
    rod([x,2.03,z],[x,2.04,z],.75,0x8d8273,.75,16)
    for(let j=0;j<17;j++) {
      const a=j*2.47
      rod([x+.36*Math.cos(a),2.04,z+.34*Math.sin(a)],[x+.4*Math.cos(a),2.63+.14*Math.sin(a),z+.4*Math.sin(a)],.014,0x95331f,.013,4)
    }
  }
  function flowers(x,z,j) {
    for(let i=0;i<12;i++) {
      const a=i*2.43,X=x+.61*Math.sin(a),Z=z+.57*Math.cos(a)
      stone(X,1.21,Z,.64,.62,.6,i%2?0x537642:0x769443)
      stone(X,1.73,Z,.16,.16,.16,j?0xe58b72:0xffcf80)
    }
  }
  layer('题刻与陈设',()=>{
    if(id==='shenyuan') {
      const poem1='紅酥手 黃縢酒\n滿城春色宮牆柳\n東風惡 歡情薄\n一懷愁緒 幾年離索\n錯 錯 錯\n春如舊 人空瘦\n淚痕紅浥鮫綃透\n桃花落 閒池閣\n山盟雖在 錦書難託\n莫 莫 莫\n陸游'
      const poem2='世情薄 人情惡\n雨送黃昏花易落\n曉風乾 淚痕殘\n欲箋心事 獨語斜闌\n難 難 難\n人成各 今非昨\n病魂常似鞦韆索\n角聲寒 夜闌珊\n怕人尋問 咽淚裝歡\n瞞 瞞 瞞\n唐琬'
      sign(poem1,-3,2.55,-22.52,6.7,1.89,'#ede4c9',true)
      sign(poem2,-11,2.55,-22.52,6.7,1.89,'#ede4c9',true)
      for(let j=0;j<52;j++) box(-18.8+j*.46,.85,-22.52,.445,.3,.7,stoneGray)
      for(const x of [-16,-7,2]) flowers(x,-20,1)
      plaque('軒鶴孤',-34,5.22,-23.62,3.18)
    }
    if(id==='lanting') {
      sign('鵝池',28,2.52,10.288,.73,1.11,'#ede0c4',true)
      plaque('亭觴流',-5,5.27,-6.19,3.24)
      for(let i=0;i<7;i++){
        const x=-26+(6+i*7)*.78,z=5+6*Math.sin((6+i*7)*.34)
        rod([x,.77,z],[x,.96,z],.082,0xa9542f,.185,10)
        rod([x,.96,z],[x,.973,z],.145,0x6d372a,.145,10)
      }
      for(const x of [-31,-19]) flowers(x,-17,0)
    }
    if(id==='donghu') {
      for(const x of [-24.8,29.45]) {
        const z=x<0?-7.73:-6.84
        box(x,2.65,z,1.24,5.8,.31,0x8a7e6b)
        sign(x<0?'陶公洞':'仙桃洞',x,5.54,z+.155,1,4.69,'#ffe0a5',true)
      }
      ledge(-24,36,19)
      for(let i=0;i<5;i++) box(3,-.03,31+i*.34,3.47,.18+i*.18,.36,stoneGray,trim)
    }
    if(id==='dayu') {
      plaque('殿享',-17,7.65,0,4.94,-Math.PI/2)
      for(const s of [-1,1]){
        incense(-9,s*5)
        for(let j=0;j<12;j++) {
          box(-12+j*2.2,.903,s*5.56,.95,.013,.97,0xaba792)
          rod([-12+j*2.2,.915,s*5.56],[-12+j*2.2,.926,s*5.56],.347,trim,.347,8)
        }
      }
    }
    if(id==='xishi') {
      plaque('殿施西',-9,7.8,-14.1,4.28)
      ledge(-19,16.51,16)
      for(const x of [-20,2])flowers(x,-2,1)
      for(let j=0;j<3;j++){
        box(7+j*2,.85,19.64,.26,.59,.27,stoneGray)
        rod([7+j*2,1.45,19.64],[7+j*2,1.6,19.64],.19,trim,.17)
      }
    }
    if(id==='shusheng') {
      // Fan stand with split-bamboo ribs.
      for(let i=0;i<5;i++)for(let j=-3;j<=3;j++){
        const x=3.78+i*.58
        rod([x,1.84,-4.03],[x+.072*j,2.3-.016*j*j,-4.03],.011,0x926838,.007,4)
      }
      for(const s of [-1,1]) local(s*1.73,3.09,5,-s*Math.PI/2,()=>{
        box(0,0,0,1.95,.49,.09,stoneGray)
        sign('橋扇題',0,.24,.045,1.78,.39,'#292e28')
      })
      for(let i=0;i<35;i++) box(-1.5,.85,-39+i,2.78,.055,.965,stoneGray)
    }
    if(id==='caoe') {
      plaque('廟娥曹',-13.54,7.41,0,4.73,-Math.PI/2)
      for(const s of [-1,1]) {
        incense(-8,s*4.5)
        for(let j=0;j<8;j++)lantern(-8+4.67*j,4.49,s*18.37)
      }
      ledge(37,31,13)
    }
    if(id==='yueju') {
      plaque('臺戲',-4,6.78,-3.05,3.55)
      for(const s of [-1,1])for(let i=0;i<6;i++){
        const x=-4+s*(4.02+i*.56)
        carving(x,6.74,-3.48,.34,.38,.33,0xcd2f15)
        rod([x,6.68,-3.46],[x,6.01,-3.46],.039,gold)
      }
      for(let i=0;i<15;i++) box(-12+i*1.41,.85,9.45,1.39,.1,.68,stoneGray)
    }
    if(id==='yangshan'){
      for(let i=0;i<38;i++){
        const t=i*.73,x=13.5+1.42*Math.sin((t-5)*.19),z=11-t
        for(let k=0;k<3;k++)stone(x+.63*k,1.03+k*.3,z,.86,.36,.55,k%2?0x968572:0xb0a18a)
      }
      for(let j=0;j<22;j++)flowers(-40+1.57*j,29+.67*Math.sin(j),j%3)
    }
    if(id==='qian'){
      for(let j=0;j<88;j++) {
        const x=j*1.31-57
        if(x>10 && x<30 || x>-24 && x< -15)continue
        for(const s of [-1,1]) stone(x,.6,.812*s,.44,.081,.077,j%2?0x607a4b:0x787742)
      }
      for(let i=0;i<140;i++) {
        const z=-29.2+.75*Math.sin(i*.82),x=-56+i*.79
        rod([x,0,z],[x+.16,1.13,z+.19],.021,0x76893c,.011,4)
        stone(x+.17,1.23,z+.2,.063,.24,.082,0xc9a852)
      }
    }
    if(id==='keyan'){
      incense(10,-1)
      incense(22,-1)
      for(let i=0;i<28;i++){
        const a=2*Math.PI*i/28
        carving(5.71*Math.cos(a),1.125,9+5.71*Math.sin(a),.31,.095,.31,0xb08b4a)
      }
      for(const x of [-27,-17])flowers(x,2,0)
    }
  })
}
