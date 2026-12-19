<template>
  <div class="scroll" ref="scroll">
    <JourneyPanel v-if="c?.journey" :saved="props.saved" @choose="choose" @slots="emit('slots')" @title="emit('title')" />
    <main v-else-if="c">
      <header>
        <strong>望月初修</strong>
        <span>{{ p.name }} · {{ p.age }} 岁</span>
        <button @click="emit('slots')">存读档</button>
        <button @click="emit('title')">标题</button>
      </header>
      <article :key="c.node">
        <div class="view" :class="c.node" :style="{ '--scene': scene }">
          <div class="seal">{{ c.question ? '入道' : '序章' }}</div>
          <div class="caption">
            <div class="date">第{{ p.year }}年{{ p.year === 8 ? '春' : '' }}　/　{{ page.place }}</div>
            <h1>{{ page.title }}</h1>
          </div>
        </div>
        <ol aria-label="本卷进度">
          <li v-for="(label,i) in milestones" :key="label"
            :class="{ passed:i<count, active:i===count }">{{ i<count ? '✓ ' : '' }}{{ label }}</li>
        </ol>
        <div v-if="c.question" class="stats">
          <span>{{ p.realm ? '胎息 · 玄景　'+p.xw+'/30' : c.breath !== undefined ? '已得法 · 未凝轮' : '凡人' }}</span>
          <span>行动力 {{ p.ap }}/8</span>
          <button v-if="c.breath !== undefined" @click="tab='包裹'">包裹 · {{ p.lingshi }} 灵石</button>
        </div>
        <div class="paper">
          <template v-if="tab==='所在' || (tab==='修行' && c.node==='M05')">
            <div v-if="recent" class="response">{{ recent }}</div>
            <div v-if="c.demo" class="result">
              <b>{{ c.demo==='arrow' ? '附箭 · 你试过这一招' : '直射 · 正中木靶' }}</b>
              <p>{{ effect(c.demo) }}</p>
              <p>通崖把箭递还给你。「你数数，几个人能掐诀，几个人能拉弓？」</p>
              <button v-if="!c.bothDemos" @click="choose('review')">看通崖示范{{ c.demo==='arrow' ? '直射' : '附箭' }} · 不耗行动力</button>
              <p v-else>通崖示范　{{ effect(c.demo==='arrow' ? 'target' : 'arrow') }}</p>
            </div>
            <p>{{ c.recap && page.short || page.story }}</p>
            <blockquote v-if="!c.recap || c.question">{{ page.voice }}</blockquote>
            <details v-if="c.node==='oath'">
              <summary>先问清族规</summary><p>法门只可自己修习，不能私抄外传。族库的物件由当值长辈保管。若有不解，先回正院请教。</p>
            </details>
            <div v-if="c.node==='M05'" class="practice">
              <strong>青元养轮法　{{ c.breath }}/81 缕</strong>
              <progress max="81" :value="c.breath"></progress>
              再修 {{ remaining }} 次凝轮 · 可随时存档离开
            </div>
            <div v-if="c.node!=='M07'" class="options">
              <template v-for="row in page.options" :key="row[0]">
                <button :data-action="row[0]" v-if="row[0]!=='finish' || c.breath" @click="choose(row[0])">
                  <b>{{ row[0]==='breathe' && c.breath ? '自行再试' : row[1] }}</b>
                  <small>{{ row[0]==='finish' ? '行动力 −'+remaining : row[2] }}</small>
                </button>
              </template>
            </div>
            <div v-else class="options">
              <button data-action="fruit" @click="choose('fruit')">追问秋阳 · 上山后吃过什么？</button>
              <button @click="choose('tree')">还记得是哪棵树吗？</button>
              <button @click="choose('tracks')">请项平问路，带队上山</button>
            </div>
          </template>
          <template v-else-if="tab==='包裹'">
            <h2>随身包裹</h2><p>路资　{{ p.lingshi }} 灵石</p><p>《青元养轮法》已登记为主修。族中储物袋仍留在正院。</p>
          </template>
          <template v-else-if="tab==='修行'">
            <h2>青元养轮法 · 玄景轮</h2><p>初凝清气 81/81 缕　·　当前修为 {{ p.xw }}/30</p>
            <p>{{ p.spells.includes('jinguang') ? '已学术法　金光术' : '下一步　去演武场学金光术' }}</p>
          </template>
          <template v-else-if="tab==='人物'">
            <h2>{{ p.name }} · 望月李氏旁支</h2>
            <p>李项平　外务掌事 · 交情 {{ p.getNPCRelation('li_xiangping') }}</p>
            <p>李通崖　{{ c.duty==='men' ? '记得你帮他点齐村丁。' : '在演武场掌管器械。' }}</p>
            <p>李长湖　第三年故去，外务已移交。</p><p>李尺泾　随司元白离家，往后凭家书往来。</p>
          </template>
          <template v-else-if="tab==='历练'">
            <h2>家事留痕</h2>
            <p>第一年　{{ c.river==='cover' ? '替项平遮掩，交情 +5。' : '认出水边小径。' }}</p>
            <p>第三年　{{ c.duty==='book' ? '接过长湖的旧账册。' : '点齐村丁，备箭时可请村丁相助。' }}</p>
            <p>第八年　送别时先问了{{ c.question==='seal' ? '玉印上的村落。' : '袋子的用法。' }}</p>
            <p v-if="c.breath!==undefined">已测窍，领法入门。{{ p.realm ? '玄景轮已成。' : '' }}</p>
            <p v-if="c.demo">金光术初试　{{ c.demo==='arrow' ? '附箭' : '打木靶' }}</p>
          </template>
          <section v-if="tab==='历练' || (tab==='所在' && c.node==='M04')">
            <h2>正院 · 族中收存</h2>
            <p>玉印、储物袋、《黎夏秘笺》与两部法门已入族库。</p>
            <p>黎泾村 · 李宅 ─ 眉尺河{{ c.question==='seal'||c.askedBoth ? ' ┄ 古黎道（未至）' : '' }}</p>
            <p v-if="c.question==='bag'||c.askedBoth">回访　凝成玉京轮后，再以灵识探入储物袋。</p>
            <button v-if="!c.askedBoth" class="ask" @click="choose('ask')">{{ c.question==='bag' ? '向通崖补问玉印' : '向项平补问储物袋' }}</button>
          </section>
          <details v-if="p.year===8 && news && (tab==='历练'||c.node==='M03')">
            <summary>第八年远闻 · {{ news.title }}</summary><p>{{ news.desc }}</p>
          </details>
          <button v-if="tab!=='所在' && !(tab==='修行' && c.node==='M05')" class="ask" @click="tab='所在'">返回{{ page.place }}</button>
        </div>
        <nav v-if="c.question">
          <button v-for="item in tabs" :key="item" :class="{selected:tab===item}" @click="tab=item">{{ item }}</button>
        </nav>
      </article>
      <footer>
        <span role="status">{{ props.saved ? '本局已独立保存' : '未独立保存，请存档或导出存档码' }}</span>
        <button v-if="!props.saved" @click="emit('checkpoint')">另存本局</button>
        <button @click="emit('restore')">恢复存档码</button>
      </footer>
    </main>
  </div>
</template>

<script setup lang="ts">
import JourneyPanel from './JourneyPanel.vue';
import { computed, ref, nextTick } from 'vue';
import { actInPrologue, pages } from '../engine/wangyue';
import { usePlayerStore } from '../stores/player';
import { getWorldEventDeclById } from '../data/world_events';
const props = defineProps<{ saved: boolean }>();
const emit = defineEmits(['slots', 'checkpoint', 'restore', 'title']);
const p = usePlayerStore();
const c = computed(() => p.wangyue!);
const page = computed(() => pages[c.value.node]);
const illustrations = {
  river: new URL('../assets/scenes/wy_river.webp', import.meta.url).href,
  study: new URL('../assets/scenes/wy_study.webp', import.meta.url).href,
  range: new URL('../assets/scenes/wy_range.webp', import.meta.url).href,
  home: new URL('../assets/scenes/wangyue_home.webp', import.meta.url).href,
};
const scene = computed(() => 'url("' + illustrations[c.value.node === 'M01' ? 'river' :
  page.value.place.includes('静室') ? 'study' : page.value.place.includes('演武场') ? 'range' : 'home'] + '")');
const tab = ref('所在');
const tabs = computed(() => c.value.breath === undefined ? ['所在','人物','历练'] : ['所在','修行','人物','历练']);
const milestones = computed(() => c.value.question ? ['测窍','凝轮','试术','回院'] : ['拾镜','白事','送别']);
const count = computed(() => {
  const s = c.value;
  if (!s.question) return s.duty ? 2 : s.river ? 1 : 0;
  return s.demo ? 3 : p.realm ? 2 : s.breath !== undefined ? 1 : 0;
});
const remaining = computed(() => 3 - (c.value.breath || 0) / 27);
function effect(kind: string) {
  return kind === 'arrow' ? '金光顺着箭杆游到箭镞。你松开手，锋尖上仍留着一点光。' : '一线金光穿过院子，木靶正中溅起一蓬碎屑，留下一道焦痕。';
}
const scroll = ref<HTMLElement>();
const news = getWorldEventDeclById('we_2');
const recent = computed(() => {
  const s = c.value;
  if (s.node === 'home' || (s.node === 'M02' && s.recap)) return s.river === 'cover'
    ? '项平朝你点了点头。交情 +5' : '水边小径已记在简图上。';
  if (s.node === 'M03') return s.duty === 'book' ? '旧账册已收好，商户的住址还看得清。' : '村丁已点齐，通崖记住了你的名字。';
  if (s.node === 'oath') return s.river==='cover' ? '项平为你担保。「当年河边的事，他守得住。」' : '族中已将你的名字登在旁支名册上。';
  if (s.node === 'M05' && !s.breath) return '已领《青元养轮法》与 4 灵石。修行和包裹已开放。';
  if (s.node === 'practice') return '已学会金光术。试术不消耗下一战的法力。';
  if (s.node === 'M04') return s.question === 'seal' ? '古黎道已标在简图上。' : '已记下玉京轮后开袋的提醒。';
  return '';
});
function choose(id: string) {
  if (!actInPrologue(id)) return;
  if (id !== 'ask') tab.value = '所在';
  emit('checkpoint');
  if (id !== 'ask') nextTick(() => { if (scroll.value) scroll.value.scrollTop = 0; });
}
</script>

<style scoped>
.stats,nav { display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;background:#f4edde;padding:10px 5%;font-size:.9rem; }
nav button { flex:1; min-height:44px; }
nav button.selected { background:#184f45;color:#fff; }
.practice,.result { padding:15px;background:#eaf0e5;border-radius:6px;margin:14px 0;color:#194f44;line-height:1.8; }
progress { display:block; width:100%;accent-color:#236455;margin:8px auto; }
.result button { margin:10px 0; }
.scroll { height:100%; overflow:auto; background:radial-gradient(ellipse at top,#d9e4dc,transparent 70%),var(--bg); color:var(--ink); }
main { max-width:790px; margin:auto; padding:0 clamp(12px,3vw,24px) 2rem; }
header,footer,.end { display:flex; align-items:center; gap:.55rem; flex-wrap:wrap; padding:14px 0; color:var(--ink-soft); font-size:.9rem; }
header strong { color:var(--accent); letter-spacing:.14em; font-size:1.08rem; }
header span,footer span,.end span { flex:1; }
button { font:inherit; cursor:pointer; background:#fff9; border:1px solid var(--border); color:var(--accent); padding:.5rem .75rem; border-radius:6px; }
button:hover,button:focus-visible { background:#e4eee3; border-color:var(--accent); }
article { background:#fffaf0; border:1px solid #ad926355; border-radius:10px; overflow:hidden; box-shadow:0 12px 32px #32493614; }
.view { position:relative; height:clamp(132px,25vh,232px); background:linear-gradient(0deg,#102f2eeb,transparent 85%),var(--scene) center 52%/cover; }
.view.M01 { background-position:center,center 66%; }
.view.M02 { filter:grayscale(.8); }
.caption { position:absolute; bottom:12%; left:6%; color:#fff8e4; }
.date { font-size:.9rem; letter-spacing:.08em; }
h1 { font-size:clamp(1.55rem,5vw,2.15rem); margin-top:.35rem; letter-spacing:.15em; }
.seal { writing-mode:vertical-rl; letter-spacing:.2em; position:absolute; top:14%; right:6%; padding:.36rem .42rem; color:#fff7e2; background:#933928; border:3px double #f8e4c2; }
ol { display:flex; list-style:none; background:#eee8d8; font-size:.9rem; }
li { flex:1; text-align:center; padding:.65rem; color:#746a5c; border-bottom:2px solid transparent; }
li.passed { color:var(--accent); }
li.active { font-weight:bold; border-color:var(--accent); background:#dde8de; color:#154a40; }
.paper { padding:clamp(16px,4vw,30px) 6%; }
p,blockquote { line-height:1.95; font-size:1.06rem; }
blockquote,.response { color:var(--accent); margin:.75rem 0; }
.response { border-left:3px solid var(--gold); padding-left:.7rem; margin-top:0; }
.options { display:grid; gap:10px; margin:1.25rem 0 .3rem; grid-template-columns:repeat(auto-fit,minmax(min(100%,222px),1fr)); }
.options button,.ask,.end button { text-align:left; padding:14px; background:#20574e; color:#fffaf0; }
.options button:hover,.ask:hover,.end button:hover { background:#14463c; }
small { display:block; margin-top:5px; color:#e0eadc; font-size:.85rem; line-height:1.45; }
h2 { font-size:1rem; color:var(--gold3); }
details,section { border-top:1px solid var(--border); margin-top:1rem; padding-top:.85rem; }
summary { cursor:pointer; color:var(--accent); }
details p,section p { font-size:.94rem; margin-top:.5rem; }
.ask { margin-top:.75rem; }
@media(max-width:440px) { header span { font-size:.82rem; } header button { padding:.45rem; } }
</style>
