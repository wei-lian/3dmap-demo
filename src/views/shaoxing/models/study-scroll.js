import { CanvasTexture, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace } from 'three'
import { ground } from './old-quarter.js'

// 根据书屋陈设中的松鹿题材绘制原创水墨小景，贴在书桌后固定的画轴上。
export function studyScroll(){
  const sheet=document.createElement('canvas')
  sheet.width=1024;sheet.height=1120
  const c=sheet.getContext('2d')
  c.scale(2,2)
  let seed=1129
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
  function path(d,fill,stroke,width=1){
    const shape=new Path2D(d)
    if(fill){c.fillStyle=fill;c.fill(shape)}
    if(stroke){c.lineWidth=width;c.strokeStyle=stroke;c.stroke(shape)}
  }
  function oval(x,y,a,b,r,color){
    c.beginPath();c.ellipse(x,y,a,b,r,0,Math.PI*2)
    c.fillStyle=color;c.fill()
  }
  c.lineJoin=c.lineCap='round'
  const wash=c.createLinearGradient(0,0,411,549)
  for(const [n,tint] of [[0,'#b8a680'],[.43,'#e6d4ad'],[1,'#c6b38b']])wash.addColorStop(n,tint)
  c.fillStyle=wash;c.fillRect(0,0,512,560)
  c.fillStyle='#fff3cf3d';c.fillRect(9,8,494,544)
  c.strokeStyle='#80694c82';c.strokeRect(15,14,482,532)
  c.save();c.beginPath();c.rect(20,19,472,520);c.clip()
  for(let k=0;k<4;k++){
    let mountain='M0 488'
    for(let x=0;x<530;x+=7) {
      const y=177+k*56+44*Math.sin(x*.02+k*.63)+19*Math.sin(.044*x+k*.7)+rand()*21
      mountain+=' L'+x+' '+y
    }
    path(mountain+' L534 492Z','#4e66531b')
  }
  for(let i=0;i<46;i++){
    const x=rand()*527,y=245+rand()*193
    oval(x,y,62+rand()*176,rand()*5,0,'#f2e3bd39')
  }
  path('M-5 466 Q68 405 146 415 L213 451 L346 437 Q445 431 525 380 L530 571 H0Z','#9d925f')
  for(let i=0;i<88;i++){
    const x=rand()*515,y=446+rand()*106
    oval(x,y,rand()*72,rand()*5,rand()*.22-.13,'#47553741')
  }
  const trunk='M32 482 Q102 419 97 336 Q84 260 144 220 L180 177 L181 124 L137 71 L147 43 L158 76 L206 123 L210 189 Q206 215 152 255 Q113 287 142 320 Q166 407 123 445 L164 472 L97 453 L48 498Z'
  path(trunk,'#64503d','#302e25',4)
  for(let i=0;i<15;i++){
    const u=rand()*34
    path('M'+(55+u)+' 462 Q'+(115+u)+' 384 '+(95+u)+' 315 Q'+(85+u)+' 287 '+(118+u)+' 249',null,i%2?'#a18a606f':'#1c231f63',rand()*3)
  }
  const branches=[
    [117,301,46,263,11],[127,276,251,242,12],[173,218,277,182,14],
    [176,205,91,155,15],[90,154,27,135,8],[195,166,325,97,14],
    [272,127,382,131,7],[188,120,210,46,9],[146,89,61,56,11]
  ]
  for(const [x,y,u,v,w] of branches){
    const mid=(x+u)*.5
    path('M'+x+' '+y+' Q'+mid+' '+(y+8)+' '+u+' '+v,null,'#423b2d',w)
    for(let j=0;j<6;j++){
      const b=u+rand()*108-54,d=v-rand()*38
      path('M'+u+' '+v+' L'+b+' '+d,null,'#292e25',2.6)
      for(let i=0;i<66;i++){
        const a=rand()*Math.PI*2,r=Math.sqrt(rand())
        oval(b+r*32*Math.cos(a),d+r*16*Math.sin(a),rand()*7+2,rand()*3+2,a,i%3?'#20332887':'#6170468c')
      }
    }
  }
  // 梅花鹿的四肢、背线、颈肩、双耳和分叉鹿角。
  c.save()
  c.translate(28,-29)
  const ink='#47301f'
  path('M316 395 L299 428 L293 467 L282 469 L288 461 L288 424 L299 392 M408 387 L420 415 L420 465 L411 466 L414 457 L408 428 L382 391','#795133',ink,2)
  const coat=c.createLinearGradient(300,330,300,421)
  coat.addColorStop(0,'#935125');coat.addColorStop(1,'#d9ae70')
  path('M267 306 Q292 317 318 349 C339 365 397 338 422 369 L443 363 L426 383 Q414 401 421 416 L448 456 L443 462 L434 456 L416 431 L397 417 Q379 417 380 399 Q350 408 323 404 L324 458 L310 465 L314 455 L312 407 Q290 404 284 371 L272 329 L247 321 L236 308 L260 307 L270 296 L290 294 L280 305Z',coat,ink,2.9)
  path('M258 307 Q244 279 264 301 M269 303 Q293 275 284 300Z','#b07545',ink,2.4)
  path('M263 300 Q247 274 262 246 M254 282 L238 270 L235 254 M255 271 L247 255 M272 300 Q295 271 278 241 M284 278 L303 254 L300 238 M286 262 L292 247',null,ink,3.2)
  oval(259,309,3.2,3.4,0,'#191917');oval(238,309,4,3,0,ink)
  for(let j=0;j<3;j++)for(let i=0;i<9;i++)oval(322+i*10+rand()*6,367+j*9+rand()*6,3,2,0,'#f8deb2d9')
  c.restore()
  path('M32 544 L46 491 L105 448 L146 434 L191 459 L221 497 L244 538Z','#68705a','#383a2b',3)
  path('M45 505 L113 468 L141 450 L125 486 L166 474 L183 511 L227 528 L147 506 L95 524Z','#343a3188')
  for(let i=0;i<136;i++){
    const x=rand()*520,y=473+rand()*88
    path('M'+x+' '+y+' l'+(rand()*21-11)+' '+(-rand()*24),null,'#3546379a',1.7)
  }
  c.restore()
  c.fillStyle='#8f3524';c.fillRect(447,65,14,21)
  c.strokeStyle='#edba87';c.strokeRect(449,67,10,17);c.strokeRect(451,70,4,7)
  for(let i=0;i<12500;i++){
    c.fillStyle=i%2?'#33251b0f':'#fcf6c713'
    c.fillRect(rand()*512,rand()*560,rand()*2+.3,rand()*2+.4)
  }
  const map=new CanvasTexture(sheet)
  map.colorSpace=SRGBColorSpace
  const panel=new Mesh(new PlaneGeometry(1.94,2.065),new MeshBasicMaterial({map,color:0xe7dfcf}))
  panel.name='松鹿图 · 水墨示意'
  panel.position.set(25.102,ground+1.641,94)
  panel.rotation.y=-Math.PI/2
  return panel
}
