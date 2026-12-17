<script setup>
import { computed } from 'vue'
const props=defineProps({campus:Object,layer:String})
const entrances=computed(()=>props.campus.buildings.map(b=>{
  const [x,z]=props.campus.nodes[b.id]
  const dx=x-b.x,dz=z-b.center
  const px=Math.abs(dx)>Math.abs(dz)?b.x+Math.sign(dx)*(b.w/2+5):b.x
  const pz=Math.abs(dx)>Math.abs(dz)?b.center:b.center+Math.sign(dz)*(b.d/2+5)
  return {id:b.id,x,z,px,pz}
}))
const lamps=[[958,278],[584,333],[402,443],[551,493],[617,438],[798,630],[536,804],[196,347]]
const benches=[[409,487],[550,491],[594,441],[737,558],[504,672],[704,685]]
</script>
<template>
  <g v-if="layer==='ground'" class="nanshan-ground-detail" pointer-events="none">
    <!-- 教学区的共享草坪和入口广场，用铺装边界把建筑群组织成校园中庭。 -->
    <path d="M484 286Q526 267 573 279L632 307L615 345L560 363L499 340Z" fill="#abc97d" stroke="#8eae68" stroke-width="3"/>
    <path d="M493 300Q533 282 572 294L614 313L605 337L559 351L505 331Z" fill="#b9d38a" stroke="#e4edbd" stroke-width="2"/>
    <path d="M501 318L555 291L611 316L557 345Z" fill="#ddcfaa" stroke="#aa9a75" stroke-width="2"/>
    <path d="M509 318L555 297L602 318L557 339Z" fill="none" stroke="#f4e9c8" stroke-width="2" stroke-dasharray="3 5"/>
    <circle cx="557" cy="318" r="7" fill="#e4ad53" stroke="#fff1cc" stroke-width="3"/>
    <path d="M546 318H568M557 309V327" stroke="#fff7da" stroke-width="2"/>

    <!-- 河岸使用双层岸线与浅滩，湖畔节点附近增加木栈道。 -->
    <path d="M426 468Q440 432 477 422Q515 412 520 374" fill="none" stroke="#d4c69d" stroke-width="16"/>
    <path d="M426 468Q440 432 477 422Q515 412 520 374" fill="none" stroke="#f0e6c8" stroke-width="9"/>
    <path d="M434 466Q448 438 480 430" fill="none" stroke="#a8c884" stroke-width="6" stroke-dasharray="2 7"/>
    <g transform="translate(456 452) rotate(-16)">
      <path d="M-32-8H30V9H-32Z" fill="#9f7448" stroke="#654e3b" stroke-width="2"/>
      <path d="M-27-5V7M-18-5V7M-9-5V7M0-5V7M9-5V7M18-5V7M27-5V7" stroke="#d8b276" stroke-width="2"/>
      <path d="M-36 11H34" stroke="#f1dfb6" stroke-width="3"/>
    </g>
    <g fill="none" stroke="#d7f5dc" stroke-linecap="round" opacity=".9">
      <path d="M451 474q11-5 22 0t22 0" stroke-width="3"/>
      <path d="M474 487q9-4 18 0t18 0" stroke-width="2"/>
      <path d="M490 454q8-4 16 0" stroke-width="2"/>
    </g>
    <g fill="#5f9f69" stroke="#477b55" stroke-width="1.5">
      <path d="M418 467q-5-10 0-18m0 18q7-11 8-17m-8 17q-9-7-10-14" fill="none" stroke-width="2.5"/>
      <path d="M493 421q-3-9 1-16m-1 16q8-9 10-14m-10 14q-7-6-7-12" fill="none" stroke-width="2.5"/>
      <path d="M521 378q-2-8 2-14m-2 14q7-8 9-12" fill="none" stroke-width="2.5"/>
    </g>

    <!-- 坡地等高线让南侧山林具有高差，而不是均匀铺开的绿色纹理。 -->
    <g fill="none" stroke="#668f5b" stroke-width="2" opacity=".56">
      <path d="M82 552Q134 486 220 481T363 520Q409 550 449 600"/>
      <path d="M77 576Q135 514 222 508T363 546Q405 574 433 621"/>
      <path d="M95 604Q157 546 235 540T365 575Q396 596 419 637"/>
      <path d="M128 635Q181 582 247 577T360 606Q388 623 404 654"/>
      <path d="M912 511Q971 456 1031 473T1095 535"/>
      <path d="M911 533Q973 482 1029 497T1080 549"/>
      <path d="M926 554Q974 508 1024 521T1062 560"/>
      <path d="M195 100Q270 74 330 96T421 133"/>
      <path d="M208 117Q271 93 329 112T406 146"/>
    </g>

    <!-- 树阵之间留出草坪、林缘和山径，增加可辨识的景观分区。 -->
    <path d="M92 387Q135 355 198 361T297 408Q276 433 220 435T105 423Z" fill="#91bd71" stroke="#739b5e" stroke-width="2"/>
    <path d="M93 391Q150 372 205 382T281 411" fill="none" stroke="#cfe09b" stroke-width="3" stroke-dasharray="7 9"/>
    <path d="M89 626Q154 656 231 640T365 665L397 735Q301 777 210 727T89 626Z" fill="#c2d98d" stroke="#9bbd73" stroke-width="3"/>
    <path d="M118 659Q206 692 294 665T372 688" fill="none" stroke="#e2eab0" stroke-width="3" stroke-dasharray="5 9"/>
  </g>

  <g v-else-if="layer==='paths'" class="nanshan-footpaths" pointer-events="none">
    <g v-for="p in entrances" :key="p.id">
      <path :d="'M'+p.px+' '+p.pz+'L'+p.x+' '+p.z" stroke="#b6a681" stroke-width="14" fill="none"/>
      <path :d="'M'+p.px+' '+p.pz+'L'+p.x+' '+p.z" stroke="#eee1bd" stroke-width="10" fill="none"/>
      <path :d="'M'+p.px+' '+p.pz+'L'+p.x+' '+p.z" stroke="#d4c69f" stroke-width="1.4" stroke-dasharray="2 7" fill="none"/>
      <ellipse :cx="p.x" :cy="p.z" rx="17" ry="10" fill="#e7d8b4" stroke="#b5a27b" stroke-width="2"/>
      <ellipse :cx="p.x" :cy="p.z" rx="11" ry="6" fill="#c9db9a" stroke="#99b578" stroke-width="1.5"/>
      <circle :cx="p.x-5" :cy="p.z-1" r="2" fill="#e9a19a"/>
      <circle :cx="p.x+4" :cy="p.z+2" r="2" fill="#fff0b0"/>
    </g>
    <!-- 建筑间连接廊和入口节点的地面铺装。 -->
    <path d="M562 315L562 354L623 382M562 354L493 382M672 456L672 433L804 433L804 456M406 315L406 292L651 292L651 315" fill="none" stroke="#e9dfc2" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M562 315L562 354L623 382M562 354L493 382M672 456L672 433L804 433L804 456M406 315L406 292L651 292L651 315" fill="none" stroke="#b9aa86" stroke-width="1.5" stroke-dasharray="2 7"/>
    <g transform="translate(562 315)">
      <path d="M-23 0L0-12L23 0L0 12Z" fill="#d8c79e" stroke="#a3916e" stroke-width="2"/>
      <circle r="5" fill="#6e9e73" stroke="#f6ebc9" stroke-width="2"/>
    </g>
  </g>

  <g v-else class="nanshan-furniture" pointer-events="none">
    <!-- 小尺度设施成组布置在入口、广场、湖边与运动区，不在道路上堆放车辆。 -->
    <g v-for="([x,z],i) in lamps" :key="'lamp'+i" :transform="'translate('+x+' '+z+')'">
      <ellipse cy="3" rx="7" ry="3" fill="#66845a" opacity=".25"/>
      <path d="M0 0V-21" stroke="#5b6350" stroke-width="2.5"/>
      <path d="M-5-20Q0-26 5-20L4-16H-4Z" fill="#fff0b2" stroke="#78684b" stroke-width="1.5"/>
      <circle cy="-18" r="5" fill="#ffe9a0" opacity=".3"/>
    </g>
    <g v-for="([x,z],i) in benches" :key="'bench'+i" :transform="'translate('+x+' '+z+')'">
      <path d="M-11-3H11V2H-11ZM-8 2V8M8 2V8" fill="#9b7048" stroke="#674f3b" stroke-width="1.6"/>
      <path d="M-12-6H12V-3H-12Z" fill="#c89a62" stroke="#674f3b" stroke-width="1.5"/>
    </g>
    <g class="flowerbeds" stroke="#748b58" stroke-width="1.5">
      <g transform="translate(612 392)"><ellipse rx="18" ry="8" fill="#8ab66e"/><circle cx="-8" cy="-1" r="3" fill="#ec9e9a"/><circle r="3" cy="2" fill="#f4ce71"/><circle cx="8" cy="-2" r="3" fill="#f2e9bc"/></g>
      <g transform="translate(723 344)"><ellipse rx="19" ry="8" fill="#8ab66e"/><circle cx="-9" cy="-1" r="3" fill="#f2e9bc"/><circle r="3" cy="2" fill="#ec9e9a"/><circle cx="8" cy="-2" r="3" fill="#f4ce71"/></g>
      <g transform="translate(498 567)"><ellipse rx="17" ry="8" fill="#8ab66e"/><circle cx="-7" cy="-1" r="3" fill="#f4ce71"/><circle r="3" cy="2" fill="#ec9e9a"/><circle cx="8" cy="-2" r="3" fill="#f2e9bc"/></g>
      <g transform="translate(855 591)"><ellipse rx="17" ry="8" fill="#8ab66e"/><circle cx="-7" cy="-1" r="3" fill="#f2e9bc"/><circle r="3" cy="2" fill="#f4ce71"/><circle cx="8" cy="-2" r="3" fill="#ec9e9a"/></g>
    </g>
    <g transform="translate(919 246)" stroke="#705847" stroke-width="2">
      <path d="M-20 0V-27H20V0Z" fill="#ead5a7"/>
      <path d="M-25-27H25L20-34H-20Z" fill="#55786b"/>
      <rect x="-13" y="-21" width="26" height="12" rx="2" fill="#9db9a2"/>
      <path d="M-13-5H13" stroke="#fff0c5"/>
    </g>
  </g>
</template>
