<template>
  <div class="road" v-if="c.journey">
    <header>
      <strong>{{ volume }}</strong>
      <span>{{ p.name }} · {{ p.age }} 岁</span>
      <button @click="emit('slots')">存读档</button>
      <button @click="emit('title')">标题</button>
    </header>
    <div class="land" :style="{backgroundImage:'linear-gradient(90deg,#0e2726ed,#0e27262c),url('+scene+')'}">
      <small>第{{ p.year }}年{{ '春夏秋冬'[j.turns%4] }}　/　{{ view.place }}</small>
      <h1>{{ view.title }}</h1>
      <span>{{ realm }}　·　行动力 {{ p.ap }}/{{ p.maxAp }}　·　{{ p.lingshi }} 灵石</span>
    </div>
    <section aria-live="polite">
      <div v-if="j.task" class="ledger">
        <template v-if="p.realm!==8">
          修为 {{ p.xw }}/{{ gate(p) }}　·　{{ j.path ? books[j.path].name : '青元养轮法' }}
          <progress :max="gate(p)" :value="p.xw" />
        </template>
        <small v-if="j.dawn && !j.path">江中清气　{{ Math.floor((j.collected||0)/2) }}/10 缕 · 已采 {{ j.collected||0 }}/20 季</small>
        <small v-if="p.year===17 && j.turns%4===3">下季黎泾山有事，行程将暂停。</small>
        <details><summary>包裹与山院</summary>
          <p>储物袋 · {{ j.opened?'已开':p.minor>=4?'可开':'玉京后可开' }}　账签 · {{ j.account?'已销':'未交' }}</p>
          <p>蛇元丹 · {{ j.pill==='gift'?(j.favor?'人情已还':'已让丹，尚有人情'):j.pill==='used'?'已服':j.pill==='kept'?'一枚':'未分' }}</p>
          <p>小清灵气 {{ j.sky?1:0 }}　江中清气 {{ j.river?1:0 }}　{{ j.array?'阵旗已立':'' }}</p>
          <p>{{ j.second?'第二批果已交':j.first===undefined?'尚未首摘':'距成熟 '+Math.max(0,j.first+20-j.turns)+' 季' }}</p>
        </details>
      </div>
      <div v-if="j.fight" class="ledger">
        <b>长虫 {{ j.fight.snake }}/60</b>
        <progress :value="j.fight.snake" max="60" class="enemy"/>
        生机 {{ j.fight.hp }}/80　法力 {{ j.fight.mana }}/50　金光{{ j.fight.cd?'冷却一回合':'可用' }}
        <progress :value="j.fight.hp" max="80"/>
        村丁{{ j.fight.hurt?'负伤':'平安' }}
      </div>
      <div v-if="j.stage==='hill'||j.fight" class="kit">
        {{ j.arrows?'✓ 附箭':'未备箭' }}　{{ j.stone?'✓ 青石':'未松石' }}　{{ j.armor?'✓ 护具':'无护具' }}
      </div>
      <p v-if="j.report" class="result">{{ j.report }}</p>
      <p>{{ view.story }}</p>
      <div class="choices">
        <button v-for="a in view.actions" :key="a.id" :disabled="a.disabled" :data-action="a.id" @click="emit('choose',a.id)">
          <b>{{ a.label }}</b><small>{{ a.hint }}</small>
        </button>
      </div>
      <details>
        <summary>家事留痕 · {{ j.history.length }} 则</summary>
        <p v-for="(line,i) in j.history" :key="i">{{ line }}</p>
      </details>
      <small>{{ saved?'进度已自动保存':'本机未能自动保存，请导出存档码' }}</small>
    </section>
  </div>
</template>
<script setup lang="ts">
import { computed } from 'vue';
import { usePlayerStore } from '../stores/player';
import { gate, books } from '../engine/seasons';
import { journeyView } from '../engine/journey';
defineProps<{saved:boolean}>();
const emit=defineEmits(['slots','title','choose']);
const p=usePlayerStore();
const c=computed(()=>p.wangyue!);
const j=computed(()=>c.value.journey!);
const view=computed(()=>journeyView(p,c.value,j.value));
const volume=computed(()=>p.realm===8?'仙基初成':p.realm===7?'练气行舟':'望月初修');
const realm=computed(()=>p.realm===8?'筑基 · '+p.xianji:p.realm===7?'练气 '+(p.minor+1)+' 层':'胎息 · '+['玄景','承明','周行','青元','玉京','灵初'][p.minor]);
const home=new URL('../assets/scenes/wangyue_home.webp',import.meta.url).href;
const river=new URL('../assets/scenes/wy_river.webp',import.meta.url).href;
const study=new URL('../assets/scenes/wy_study.webp',import.meta.url).href;
const scene=computed(()=>/河|江|后山|水/.test(view.value.place)?river:/静室|族库/.test(view.value.place)?study:home);
</script>
<style scoped>
.road{background:#fcf8ee;color:#2d382f;max-width:760px;margin:auto;min-height:100%;font-size:16px}
header,.kit{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:12px 5%;background:#efe8d5}
header span{flex:1;font-size:.85em}
button{font:inherit;color:inherit;background:#fffdf7;border:1px solid #c9bb9d;border-radius:7px;padding:9px;cursor:pointer;white-space:normal;height:auto;min-height:42px}
.land{background-size:cover;background-position:center;padding:26px 5%;color:white;text-shadow:0 1px 3px #172720}
h1{font-size:1.75em;margin:9px 0 18px;color:inherit}
section{padding:16px 5% 90px;line-height:1.75}
.result,.ledger{padding:10px 14px;border-left:3px solid #467c6f;background:#e6eee6}
progress{accent-color:#286551;width:100%;display:block;margin:6px 0}
.enemy{accent-color:#a94c30}
.choices{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,245px),1fr));gap:10px}
.choices button{text-align:left;padding:13px 15px;line-height:1.5}
.choices button:first-child:enabled,.choices button:hover:enabled{background:#174f46;color:white}
button:disabled{opacity:.6;cursor:default}
small{display:block;font-size:.86em;opacity:.87;overflow-wrap:anywhere}
details{margin:18px 0;border-block:1px solid #ddd0b6;padding:12px 0}
summary{cursor:pointer;color:#19574d}
</style>
