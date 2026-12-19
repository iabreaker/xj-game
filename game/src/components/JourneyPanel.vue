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
        <template v-if="p.realm!==8 || j.pass">
          <div class="pair"><b>{{ j.path ? books[j.path].name : '青元养轮法' }}</b><span>修为 {{ p.xw }}/{{ gate(p) }}</span></div>
          <progress :max="gate(p)" :value="p.xw" />
        </template>
        <small v-if="j.dawn && !j.path">江中清气　{{ Math.floor((j.collected||0)/2) }}/10 缕 · 已采 {{ j.collected||0 }}/20 季</small>
        <small v-if="p.year===17 && j.turns%4===3">下季黎泾山有事，行程将暂停。</small>
        <small v-if="j.plan">行程 · {{ jobs[j.plan.job] }}　剩 {{ j.plan.left }} 季</small>
      </div>
      <div v-if="j.pass" class="steps" aria-label="筑基进度">
        <span v-for="(name,i) in ['安阵','救援','守关','传承']" :key="name" :class="{current:i===p.minor,complete:i<p.minor||j.stage==='summit'}">
          {{ i<p.minor||j.stage==='summit'?'✓ ':'' }}{{ name }}
        </span>
      </div>
      <div v-if="battle" class="ledger">
        <div class="pair"><b>守关 · 第 {{ battle.round+1 }} 回合</b>蓄势 {{ battle.focus }}/2</div>
        <div class="pair">自身 {{ battle.hp }}/100　敌方 {{ battle.enemy }}/90</div>
        <progress :value="battle.enemy" max="90" class="enemy"/>
        <progress :value="battle.hp" max="100"/>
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
      <p v-if="j.report" class="result" role="status">{{ j.report }}</p>
      <p class="story">{{ direction ? direction[1] : view.story }}</p>
      <nav v-if="direction" aria-label="山院行动">
        <button v-for="area in areas" :key="area" :aria-pressed="active===area" :data-area="area"
          :data-offers="view.actions.filter(a=>actionArea(a.id)===area).map(a=>a.id).join(' ')"
          @click="tab=area">{{ area }}<i v-if="area===direction[0]" aria-label="建议前往"></i></button>
      </nav>
      <div class="routes" v-if="active==='采气'">
        <div><b>天元 · 清元风</b><small>{{ j.sky?'气已入袋':'小清灵气 · 30 灵石' }}</small></div>
        <div><b>江河 · 浩瀚海</b><small>{{ j.river?'气已入袋':j.riverBook?'50 灵石或自采 20 季':'第 20 年传法' }}</small></div>
      </div>
      <div class="choices">
        <button v-for="a in visible" :key="a.id" :disabled="a.disabled" :data-action="a.id" @click="select(a)">
          <b>{{ a.label }}</b><small>{{ a.hint }}</small>
        </button>
      </div>
      <details v-if="battle?.log.length||j.pass?.record?.length">
        <summary>守关战报 · 最近八回合</summary>
        <p v-for="line in battle?.log ?? j.pass?.record" :key="line">{{ line }}</p>
      </details>
      <details v-if="j.rounds?.length">
        <summary>长虫战报 · {{ j.rounds.length }} 回合</summary>
        <p v-for="line in j.rounds" :key="line">{{ line }}</p>
      </details>
      <details v-if="j.task">
        <summary>包裹与山院　·　{{ p.lingshi }} 灵石</summary>
        <p>储物袋 · {{ j.opened?'已开':p.minor>=4?'可开':'玉京后可开' }}　账签 · {{ j.account?'已销':'未交' }}</p>
        <p>蛇元丹 · {{ j.pill==='gift'?(j.favor?'人情已还':'已让丹，尚有人情'):j.pill==='used'?'已服':j.pill==='kept'?'一枚':'未分' }}</p>
        <p>小清灵气 {{ j.sky?1:0 }}　江中清气 {{ j.river?1:0 }}　{{ j.array?'阵旗已立':'' }}</p>
        <p>{{ j.second?'第二批果已交':j.first===undefined?'尚未首摘':j.turns>=j.first+20?'第二批果已熟':'距成熟 '+(j.first+20-j.turns)+' 季' }}</p>
        <p v-if="j.made">遂元丹 · {{ p.suiyuanUsed||p.realm===8?'已服':'一枚' }}</p>
      </details>
      <dialog ref="modal" aria-labelledby="decision" @cancel="pending=undefined">
        <template v-if="pending">
          <small>此项会影响后续选择</small>
          <h2 id="decision">{{ pending.label }}</h2>
          <p>{{ confirmText[pending.id] }}</p>
          <div class="routes">
            <button data-back autofocus @click="dismiss">先等等</button>
            <button class="primary" data-confirm @click="commit">确认</button>
          </div>
        </template>
      </dialog>
      <details>
        <summary>家书与收支 · {{ j.history.length }} 则</summary>
        <p v-for="(line,i) in [...j.history].reverse()" :key="i">{{ line }}</p>
      </details>
      <small>{{ saved?'进度已自动保存':'本机未能自动保存，请导出存档码' }}</small>
    </section>
  </div>
</template>
<script setup lang="ts">
import { ranks } from '../engine/guard_pass';
import { actionArea, guide, confirmText } from '../engine/journey_guide';
import { computed, ref, nextTick } from 'vue';
import { usePlayerStore } from '../stores/player';
import { gate, books, jobs } from '../engine/seasons';
import { journeyView } from '../engine/journey';
defineProps<{saved:boolean}>();
const emit=defineEmits(['slots','title','choose']);
const p=usePlayerStore();
const c=computed(()=>p.wangyue!);
const j=computed(()=>c.value.journey!);
const view=computed(()=>journeyView(p,c.value,j.value));
type Choice=ReturnType<typeof journeyView>['actions'][number];
const modal=ref<HTMLDialogElement>();
const pending=ref<Choice>();
const tab=ref('');
const direction=computed(()=>guide(p,j.value));
const areas=computed(()=>['修行','山院','采气','探访','当前'].filter(key=>view.value.actions.some(a=>actionArea(a.id)===key)));
const active=computed(()=>direction.value ? (areas.value.includes(tab.value)?tab.value:
  areas.value.includes(direction.value[0])?direction.value[0]:areas.value[0]) : '');
const visible=computed(()=>view.value.actions.filter(a=>!direction.value||actionArea(a.id)===active.value));
function dismiss(){
  modal.value?.close();
  pending.value=undefined;
}
function commit(){
  const a=pending.value;
  dismiss();
  if(a) choose(a.id);
}
function choose(id:string){
  const before=direction.value?.[0];
  emit('choose',id);
  if(direction.value?.[0]!==before || !direction.value)tab.value='';
}
function select(a:Choice){
  if(!confirmText[a.id])return choose(a.id);
  pending.value=a;
  nextTick(()=>modal.value?.showModal());
}
const battle=computed(()=>j.value.pass?.battle);
const volume=computed(()=>j.value.pass?'筑基守关':p.realm===8?'仙基初成':p.realm===7?'练气行舟':'望月初修');
const realm=computed(()=>p.realm===8?'筑基'+ranks[p.minor]+' · '+p.xianji:p.realm===7?'练气 '+(p.minor+1)+' 层':'胎息 · '+['玄景','承明','周行','青元','玉京','灵初'][p.minor]);
const home=new URL('../assets/scenes/wangyue_home.webp',import.meta.url).href;
const river=new URL('../assets/scenes/wy_river.webp',import.meta.url).href;
const study=new URL('../assets/scenes/wy_study.webp',import.meta.url).href;
const mountain=new URL('../assets/scenes/dali_shan.webp',import.meta.url).href;
const scene=computed(()=>/山脊|后山/.test(view.value.place)?mountain:/河|江|水/.test(view.value.place)?river:/静室|族库/.test(view.value.place)?study:home);
</script>
<style scoped>
.steps{display:flex;margin:10px 0;color:#706851;font-size:.88rem;text-align:center}
.steps span{flex:1;padding:6px 0;border-bottom:2px solid #d6c8aa}.steps .current{background:#f4e7c8;color:#854821;border-color:#b7864a}.steps .complete{color:#21574c;border-color:#387765}
.road{background:#fcf8ee;color:#2d382f;max-width:760px;margin:auto;min-height:100%;font-size:16px}
header,.kit{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:12px 5%;background:#efe8d5}
header span{flex:1;font-size:.85em}
button{font:inherit;color:inherit;background:#fffdf7;border:1px solid #c9bb9d;border-radius:7px;padding:9px;cursor:pointer;white-space:normal;height:auto;min-height:42px}
.land{background-size:cover;background-position:center;padding:26px 5%;color:white;text-shadow:0 1px 3px #172720}
h1{font-size:1.75em;margin:9px 0 18px;color:inherit}
section{padding:16px 5% 74px;line-height:1.65}
.pair,nav{display:flex;align-items:center;justify-content:space-between;gap:6px}
.pair{flex-wrap:wrap;font-size:.9em}
nav{background:#ebe6d8;border-radius:8px;padding:4px;margin:0 0 14px}
nav button{flex:1;padding:5px 0;background:transparent;border:0;font-size:.92em}
nav button[aria-pressed=true]{background:#fffdf4;color:#174f46;box-shadow:0 1px 5px #45382624;font-weight:bold}
i{display:inline-block;background:#b66b30;border-radius:50%;width:6px;height:6px;margin:0 0 3px 4px}
.routes{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:12px 0;font-size:.92em}
.routes div{padding:9px;border:1px solid #d2c4a6;border-radius:6px;background:#f6efdd}
.story,.result{margin:10px 0 13px}
dialog{margin:auto;max-width:min(380px,90vw);padding:24px;border:1px solid #b6a782;border-radius:12px;background:#fffaf0;color:#273c35;line-height:1.7}
dialog::backdrop{background:#0c211dd1}
dialog h2{font-size:1.3em;margin:4px 0 10px}
dialog .primary{background:#174f46;color:#fff}
@media(max-width:520px){.road .land{padding:14px 5%}.road h1{margin:4px 0 9px}.road header{padding:8px 4%}.road .result{font-size:.88rem}.road section{padding-top:10px}.road .choices button{padding:10px 14px}}
.result,.ledger{padding:10px 14px;border-left:3px solid #467c6f;background:#e6eee6}
progress{accent-color:#286551;width:100%;display:block;margin:6px 0}
.enemy{accent-color:#a94c30}
.choices{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,245px),1fr));gap:10px}
.choices button{text-align:left;padding:13px 15px;line-height:1.5}
.choices button:first-child:enabled,.choices button:hover:enabled{background:#174f46;color:white}
button:disabled{opacity:.6;cursor:default}
small{display:block;font-size:.86em;opacity:.87;overflow-wrap:anywhere}
details{margin:10px 0;border-top:1px solid #ddd0b6;padding:10px 0} details p{font-size:.92em;margin:9px 0}
summary{cursor:pointer;color:#19574d}
</style>
