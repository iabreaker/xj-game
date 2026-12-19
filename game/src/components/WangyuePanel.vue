<template>
  <div class="scroll" ref="scroll">
    <main v-if="c">
      <header>
        <strong>望月初修</strong>
        <span>{{ p.name }} · {{ p.age }} 岁</span>
        <button @click="emit('slots')">存读档</button>
        <button @click="emit('title')">标题</button>
      </header>
      <article :key="c.node">
        <div class="view" :class="c.node">
          <div class="seal">序<br>章</div>
          <div class="caption">
            <div class="date">第{{ p.year }}年{{ p.year === 8 ? '春' : '' }}　/　{{ page.place }}</div>
            <h1>{{ page.title }}</h1>
          </div>
        </div>
        <ol aria-label="序章进度">
          <li v-for="(label, i) in ['拾镜','白事','送别']" :key="label"
            :class="{ passed: i < count, active: i === count }">{{ i < count ? '✓ ' : '' }}{{ label }}</li>
        </ol>
        <div class="paper">
          <div v-if="recent" class="response">{{ recent }}</div>
          <p>{{ c.recap && page.short || page.story }}</p>
          <blockquote v-if="!c.recap || c.node === 'M04'">{{ page.voice }}</blockquote>
          <div v-if="c.node !== 'M04'" class="options">
            <button v-for="row in page.options" :key="row[0]" @click="choose(row[0])">
              <b>{{ row[1] }}</b><small>{{ row[2] }}</small>
            </button>
          </div>
          <section v-else>
            <h2>正院 · 族中收存</h2>
            <p>玉印、储物袋、《黎夏秘笺》已交族中收好。《青元养轮法》和《天元练气诀》入了族库，你尚未学过。</p>
            <p v-if="c.question === 'seal' || c.askedBoth">简图　黎泾村 · 李宅 ─ 眉尺河 ┄ 古黎道（未至）</p>
            <p v-else>简图　黎泾村 · 李宅 ─ 眉尺河</p>
            <p v-if="c.question === 'bag' || c.askedBoth">回访　凝成玉京轮后，再以灵识探入储物袋。</p>
            <button v-if="!c.askedBoth" class="ask" @click="choose('ask')">
              {{ c.question === 'bag' ? '向通崖补问玉印' : '向项平补问储物袋' }}
            </button>
          </section>
          <details v-if="count" :open="c.node === 'M04'">
            <summary>历练 · 你做过的事</summary>
            <p v-if="c.river">第一年　{{ c.river === 'cover' ? '替项平遮掩，交情 +5，记得回石台问问那夜的光。' : '认出水边小径，往后勘坡可省力。' }}</p>
            <p v-if="c.duty">第三年　{{ c.duty === 'book' ? '收好旧账册，可循账找商户。' : '替通崖点齐人手，备箭时可请村丁相助。' }}</p>
            <p v-if="c.question">第八年　{{ c.question === 'seal' ? '送别时先问了玉印上的村落。' : '送别时先问了袋子的用法。' }}尺泾已离家。</p>
          </details>
          <details v-if="p.year === 8 && news">
            <summary>第八年远闻 · {{ news.title }}</summary>
            <p>{{ news.desc }}</p>
          </details>
          <div v-if="c.node === 'M04'" class="end">
            <span>本次开放至测窍前，可保留进度。</span>
            <button @click="emit('title')">回到标题</button>
          </div>
        </div>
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
import { computed, ref, nextTick } from 'vue';
import { actInPrologue, pages } from '../engine/wangyue';
import { usePlayerStore } from '../stores/player';
import { getWorldEventDeclById } from '../data/world_events';
const props = defineProps<{ saved: boolean }>();
const emit = defineEmits(['slots', 'checkpoint', 'restore', 'title']);
const p = usePlayerStore();
const c = computed(() => p.wangyue!);
const page = computed(() => pages[c.value.node]);
const count = computed(() => c.value.question ? 3 : c.value.duty ? 2 : c.value.river ? 1 : 0);
const scroll = ref<HTMLElement>();
const news = getWorldEventDeclById('we_2');
const recent = computed(() => {
  const s = c.value;
  if (s.node === 'home' || (s.node === 'M02' && s.recap)) return s.river === 'cover'
    ? '项平朝你点了点头。交情 +5' : '水边小径已记在简图上。';
  if (s.node === 'M03') return s.duty === 'book' ? '旧账册已收好，商户的住址还看得清。' : '村丁已点齐，通崖记住了你的名字。';
  if (s.node === 'M04') return s.question === 'seal' ? '古黎道已标在简图上。' : '已记下玉京轮后开袋的提醒。';
  return '';
});
function choose(id: string) {
  if (!actInPrologue(id)) return;
  emit('checkpoint');
  if (id !== 'ask') nextTick(() => { if (scroll.value) scroll.value.scrollTop = 0; });
}
</script>

<style scoped>
.scroll { height:100%; overflow:auto; background:radial-gradient(ellipse at top,#d9e4dc,transparent 70%),var(--bg); color:var(--ink); }
main { max-width:790px; margin:auto; padding:0 clamp(12px,3vw,24px) 2rem; }
header,footer,.end { display:flex; align-items:center; gap:.55rem; flex-wrap:wrap; padding:14px 0; color:var(--ink-soft); font-size:.9rem; }
header strong { color:var(--accent); letter-spacing:.14em; font-size:1.08rem; }
header span,footer span,.end span { flex:1; }
button { font:inherit; cursor:pointer; background:#fff9; border:1px solid var(--border); color:var(--accent); padding:.5rem .75rem; border-radius:6px; }
button:hover,button:focus-visible { background:#e4eee3; border-color:var(--accent); }
article { background:#fffaf0; border:1px solid #ad926355; border-radius:10px; overflow:hidden; box-shadow:0 12px 32px #32493614; }
.view { position:relative; height:clamp(132px,25vh,232px); background:linear-gradient(0deg,#102f2eeb,transparent 85%),url('../assets/scenes/wangyue_home.webp') center 52%/cover; }
.view.M01 { background-position:center,center 78%; }
.view.M02 { filter:grayscale(.8); }
.caption { position:absolute; bottom:12%; left:6%; color:#fff8e4; }
.date { font-size:.9rem; letter-spacing:.08em; }
h1 { font-size:clamp(1.55rem,5vw,2.15rem); margin-top:.35rem; letter-spacing:.15em; }
.seal { position:absolute; top:14%; right:6%; padding:.36rem .42rem; color:#fff7e2; background:#933928; border:3px double #f8e4c2; }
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
