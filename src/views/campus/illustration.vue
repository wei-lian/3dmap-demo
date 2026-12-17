<script setup>
import { buildings, streets } from './campus-data.js'
// 复用绘制好的树和街景符号。固定随机种子，拖动时装饰不跳动。
let seed=1729
function random(){seed=(seed*16807)%2147483647;return seed/2147483647}
const trees=[]
function tree(x,y){
  const i=random()
  trees.push({x,y,scale:.63+random()*.68,kind:i>.91?'blossom':i>.66?'pine':i>.35?'lime':'elm'})
}
for(let i=0;i<580;i++){
  const x=random()*2100-450,y=random()*1170-120
  if((x<73||x>1125||y>850||y<15)&&y>-55)tree(x,y)
}
for(let i=0;i<230;i++) {
  const x=random()*998+101,y=random()*735+38
  if(streets.some(([[a,b],[c,d]])=>x>a-21&&x<c+21&&y>b-10&&y<d+37))continue
  if(buildings.some(b=>Math.abs(x-b.x)<b.w/2+22 && Math.abs(y-b.center)<62))continue
  if(Math.abs(x-235)<123 && Math.abs(y-362)<95 || Math.abs(x-720)<105&&Math.abs(y-590)<90)continue
  tree(x,y)
}
for (const x of [86,338,808,1116]) for(let i=0;i<17;i++){
  const y=103+i*39
  if([245,465,685].every(z=>Math.abs(z-y)>28))tree(x,y)
}
const style={
  dorm:['#d98961','#a4503c',4],lab:['#769fa7','#436777',3],stats:['#567c8a','#334e60',4],
  gym:['#6aa7bc','#356b86',2],class:['#dc8859','#ab5538',3],food:['#e6a557','#ac653a',2],
  history:['#777c81','#434953',2],arts:['#d57654','#93412f',2],library:['#547b86','#354f63',3]
}
</script>
<template>
  <g class="drawing" stroke-linecap="round" stroke-linejoin="round">
    <defs>
      <g id="elm">
        <ellipse cy="2" rx="15" ry="5" fill="#458554" opacity=".34"/>
        <path d="M0 1V-20" stroke="#865537" stroke-width="4"/>
        <path d="M-3-8C-22-8-17-24-11-25C-15-38 8-44 10-29Q20-26 12-18Q16-5-3-8" fill="#67a96b" stroke="#397957" stroke-width="1.6"/>
        <path d="M-12-20Q-10-36 2-34L6-29Q-5-31-6-21Z" fill="#a9d56d"/>
        <path d="M0-5V-17M0-9L7-16M0-13L-5-18" stroke="#49794a" fill="none" stroke-width="1.7"/>
      </g>
      <g id="lime">
        <ellipse rx="16" ry="6" fill="#6d9757" opacity=".28"/>
        <path d="M0 0V-16" stroke="#815940" stroke-width="4"/>
        <path d="M-5-7Q-19-7-13-20Q-13-31-6-29Q-3-42 6-32Q15-31 12-20Q22-11 9-7Z" stroke="#65994d" stroke-width="1.6" fill="#9fc856"/>
        <path d="M-10-20Q-10-27-4-25Q-1-35 5-29" stroke="#e3ee8e" stroke-width="4" fill="none"/>
      </g>
      <g id="pine">
        <ellipse rx="11" ry="4" fill="#53743e" opacity=".32"/>
        <path d="M0 1V-20" stroke="#865537" stroke-width="4"/>
        <path d="M0-50L-10-26L-6-27L-14-8Q-4-3 14-8L7-26L10-24Z" fill="#488965" stroke="#386b53" stroke-width="1.6"/>
        <path d="M0-44L-7-26L-3-29L-10-12L-3-14Z" fill="#8bbd65"/>
      </g>
      <g id="blossom">
        <ellipse rx="16" ry="5" fill="#887348" opacity=".2"/>
        <path d="M0 0V-24M-9-17L0-9L9-18" stroke="#8d5a45" stroke-width="3" fill="none"/>
        <path d="M-13-12Q-24-19-14-25Q-18-36-7-33Q-2-46 7-34Q20-38 15-23Q24-13 7-10Q-6-7-13-12Z" fill="#f0a3a0" stroke="#cb7c77" stroke-width="1.5"/>
        <path d="M-11-24Q-15-33-6-30Q1-40 6-30M6-19L10-22" stroke="#ffdbcc" stroke-width="5" fill="none"/>
      </g>
      <g id="boat" stroke="#735344" stroke-width="2">
        <path d="M-35 0Q0 6 35 0L24 9H-20Z" fill="#945d3e"/>
        <path d="M-20 0Q-10-24 0 0H19Q12-18-1-13Q-17-15-20 0" fill="#554747"/>
        <path d="M-43 14H20M31 10H49" stroke="#e6f9ed"/>
      </g>
      <g id="cloud" fill="#fffef3" stroke="#e0e5c6" stroke-width="2">
        <path d="M-70 0Q-91-23-42-25Q-38-58-5-41Q16-66 38-32Q60-39 58-20Q94-15 69 0Z"/>
        <path d="M-42 9H31M42 9H55"/>
      </g>
      <pattern id="grass" width="84" height="64" patternUnits="userSpaceOnUse">
        <path d="M8 12l3 4 4-8M45 49l4 5 1-6m2 5 4-3M63 24l2-4" stroke="#94b962" stroke-width="2" fill="none"/>
        <circle cx="28" cy="26" r="2" fill="#fffada"/>
      </pattern>
      <pattern id="wave" width="89" height="29" patternUnits="userSpaceOnUse">
        <path d="M0 3H23M32 15H70M44 20H50" fill="none" stroke="#d3f5da" stroke-width="2"/>
      </pattern>
      <pattern id="tile" width="9" height="8" patternUnits="userSpaceOnUse">
        <path d="M3 0L0 8M0 7H9" stroke="#fff6df" opacity=".3" fill="none"/>
      </pattern>
      <g id="window"><rect width="12" height="14" rx="1" fill="#6da7b4" stroke="#555d60" stroke-width="1.5"/><path d="M2 12L10 3V12" fill="#b8d8d7"/><path d="M6 1V14M0 5H12" stroke="#fbf1da"/></g>
      <linearGradient id="meadow" x2=".2" y2="1"><stop stop-color="#b3d77a"/><stop offset="1" stop-color="#e1e99a"/></linearGradient>
      <path id="canal" d="M-1100-16 Q-420 45 22 79C112 240-64 411 14 576Q62 718-83 842Q-580 967-1000 828L-1100 1300H2050V937Q1252 781 760 864Q414 909 70 816C170 649 45 480 82 358Q137 57 63-44L-1100-171Z"/>
    </defs>
    <rect x="-3000" y="-1900" width="7200" height="4800" fill="url(#meadow)"/>
    <rect x="-770" y="-470" width="2900" height="1900" fill="url(#grass)" opacity=".62"/>
    <path d="M-1200-3000H2300V-14L1383-43Q1287 40 1144-4Q1010-69 976-23Q828 60 703-25Q609-123 531-30Q438 33 289-16Q174-75 0-13L-1200 120Z" fill="#c7e5d6"/>
    <path d="M-600 0Q-120-210 110-87Q299-310 430-124Q580-280 831-98Q1060-273 1220-73L1540-19Q1287 40 1144-4Q1010-69 976-23Q828 60 703-25Q609-123 531-30Q438 33 289-16Q174-75 0-13Z" fill="#8cbc83"/>
    <use href="#cloud" x="170" y="-223"/><use href="#cloud" x="680" y="-308"/><use href="#cloud" x="930" y="-188"/>
    <use href="#canal" fill="#7ecaca" stroke="#6baf89" stroke-width="9"/>
    <use href="#canal" fill="url(#wave)"/>
    <use href="#boat" x="42" y="443"/><use href="#boat" x="809" y="894"/>
    <path d="M250 96Q333 33 429 100T618 98T782 135M142 337Q233 256 382 318L514 403M699 308Q865 486 980 328M180 722Q448 810 712 730T1074 712" stroke="#f8edb3" stroke-width="14" fill="none"/>
    <g v-for="(stroke,i) in ['#9fac74','#fcf5ce','#f4ddab']" :key="i" :stroke="stroke" :stroke-width="[30,27,19][i]">
      <path v-for="([[x,z],[u,v]],j) in streets" :key="j" :d="'M'+x+' '+z+'L'+u+' '+v"/>
    </g>
    <g v-for="x in [115,365,835,1085]" :key="x" stroke="#fffcf0" stroke-width="3">
      <path v-for="z in [245,465,685]" :key="z" :transform="'translate('+x+' '+z+')'" d="M-8-23v6M-3-23v6M2-23v6M7-23v6M-8 17v6M-3 17v6M2 17v6M7 17v6"/>
    </g>
    <g transform="translate(235 357) rotate(-6)">
      <rect x="-104" y="-70" width="208" height="140" rx="69" fill="#d87a52" stroke="#9d593d" stroke-width="2"/>
      <rect v-for="n in 5" :key="n" :x="-104+n*4" :y="-70+n*4" :width="208-n*8" :height="140-n*8" :rx="70-n*4" stroke="#ffedca" :fill="n===5?'#8fc964':'none'"/>
      <path stroke="#fffce3" stroke-width="2" fill="none" d="M-57-34H57V34H-57ZM0-34V34M-57-15H-39V15H-57M57-15H39V15H57"/><circle r="14" stroke="#fff" stroke-width="2" fill="none"/>
    </g>
    <g transform="translate(720 583)">
      <path d="M-90 2Q-108-73-32-63Q18-55 45-77Q94-86 88-23Q62 3 95 27Q85 74 11 52Q-23 38-62 55Q-109 55-90 2" fill="#65c4ca" stroke="#519f80" stroke-width="4"/>
      <ellipse rx="76" ry="44" fill="url(#wave)"/>
      <use href="#boat" x="-23"/><use href="#blossom" x="52" y="44"/>
      <path d="M32-76Q-10-51 8-26L29-27Q16-44 49-72Z" fill="#f4d19a" stroke="#ac8056" stroke-width="2"/>
      <g transform="translate(18 -22)" stroke="#68574c" stroke-width="3"><ellipse rx="34" ry="13" fill="#98bb61"/><path d="M-16 0v-26H16V0M-5-26V0M6-26V0" fill="#f3a76d"/><path d="M-27-24Q-12-27 0-47Q12-27 27-24Q0-18-27-24" fill="#526a71"/></g>
    </g>
    <use v-for="(t,i) in trees" :key="i" :href="'#'+t.kind" :transform="'translate('+t.x+' '+t.y+') scale('+t.scale+')'"/>
    <g v-for="b in buildings" :key="b.id" :transform="'translate('+b.x+' '+(b.center+17)+')'" stroke="#624f43" stroke-width="2">
      <ellipse cy="6" :rx="b.w*.61" ry="19" fill="#628d4c" opacity=".45" stroke="none"/>
      <g v-for="[w,h,roof,shade] in [[b.w,style[b.id][2]*19+9,style[b.id][0],style[b.id][1]]]" :key="w">
        <path :d="'M'+(-w/2)+' 0h'+w+'v-'+h+'h-'+w+'Z'" fill="#fff2ca"/>
        <path :d="'M'+(w/2)+' 0l19-13v-'+h+'l-19 13Z'" fill="#daae7a"/>
        <path :d="'M'+(w/2)+' '+(-h)+'l9 3 15-18-20-20-9 8Z'" :fill="shade"/>
        <g v-for="fill in [roof,'url(#tile)']" :key="fill">
          <path :d="'M'+(-w/2-10)+' '+(-h+2)+'q10-7 24-29h'+(w-6)+'q7 22 19 29Q0 '+(-h+10)+' '+(-w/2-10)+' '+(-h+2)" :fill="fill"/>
        </g>
        <g v-for="row in style[b.id][2]" :key="row" :transform="'translate(0 '+(-row*19-1)+')'">
          <use v-for="n in Math.floor(w/21)" :key="n" href="#window" :x="(n-(Math.floor(w/21)+1)/2)*20-6"/>
          <path :d="'M'+(-w/2)+' 16h'+w" stroke="#b9956d" stroke-width="1.5"/>
        </g>
        <g v-if="b.id==='gym'" transform="translate(0 -45)">
          <path d="M-100-4Q-80-78 16-68Q90-66 111-22L96-2Q36-40-100-4" fill="#78bacc"/>
          <path d="M-100-4Q-60-91 23-48Q70-27 96-2L89 3Q3-34-100 1Z" fill="#fff1ca"/>
          <path d="M-100 0Q0-87 92-2Q18-22-100 0Z" fill="#5998af"/>
          <circle r="17" fill="#ef9555" cy="-21"/>
          <path d="M-17-21H17M0-38V-4M-13-32Q0-22-13-10M13-32Q0-22 13-10" fill="none"/>
        </g>
        <g v-if="b.id==='arts'" fill="#be6245">
          <path d="M-31 0V-62L0-94L31-62V0H19V-42Q0-67-19-42V0Z"/>
          <path d="M-42-55L0-102L42-55L0-87Z" fill="#714843"/>
          <circle cy="-67" r="10" fill="#f9d370"/>
        </g>
        <g v-if="b.id==='food'" transform="translate(0 -63)">
          <path d="M-21 0Q0 34 21 0Z" fill="#fff5d4"/>
          <path d="M3 1L18-22M10 1L27-21M-6-5Q-1-11-8-17" fill="none" stroke-width="3"/>
        </g>
        <g v-if="b.id==='library'||b.id==='history'">
          <rect x="-31" :y="-h-15" width="62" :height="h+18" fill="#fce6b7"/>
          <path v-for="x in [-26,-15,15,26]" :key="x" :d="'M'+x+' 0v-'+h" stroke="#bc966b" stroke-width="5"/>
          <path :transform="'translate(0 '+(-h)+')'" d="M-44 0Q-17-8 0-29Q17-8 44 0Q0 8-44 0Z" :fill="shade"/>
        </g>
        <g v-if="b.id==='library'" transform="translate(0 -115)">
          <rect x="-19" y="-20" width="38" height="42" fill="#ffedc4"/>
          <path d="M-27-18Q-8-27 0-46Q8-27 27-18Z" :fill="shade"/><path d="M0-44V-61L19-56L0-50" fill="#e25f40"/>
          <circle r="13" fill="#fffef1"/><path d="M0-9V0L7 3" fill="none"/>
        </g>
        <path d="M-11 1V-15Q0-32 11-15V1Z" fill="#77594a"/>
        <path d="M-17 1H17L23 8H-23Z" fill="#e3c999"/>
        <use href="#elm" :x="-w/2+1" y="7"/><use href="#lime" :x="w/2+7" y="3"/>
      </g>
    </g>
    <g transform="translate(600 754)" stroke="#6b4f41" stroke-width="2.5">
      <path d="M-80 0V-34H-30V0H-42V-21H-68V0ZM80 0V-34H30V0H42V-21H68V0Z" fill="#d09060"/>
      <path d="M-42 0V-55H42V0H28V-32H-28V0Z" fill="#ffedbf"/>
      <path d="M-54-53Q-36-55-32-67H32Q36-55 54-53Q0-47-54-53Z" fill="#496078"/>
      <text y="-37" text-anchor="middle" font-size="15" fill="#7b4937" stroke="none" font-weight="bold">绍兴大学</text>
    </g>
    <use href="#cloud" x="1147" y="225"/><use href="#cloud" x="90" y="38"/><use href="#cloud" x="1003" y="807"/>
  </g>
</template>
