<template>
  <main class="cover" :style="{ '--moon': moon }">
    <div class="book">
      <div class="art" aria-hidden="true"><span>筑基守关</span></div>
      <section>
        <div class="eyebrow">问 道　·　家 族 修 仙</div>
        <h1>玄鉴仙族</h1>
        <template v-if="!showForm && !library">
          <p>眉尺河畔，鱼篓里透出一线青光。<br>那年，你刚满十三岁。</p>
          <button v-if="recent" class="main-btn" @click="resume">继续修仙 <small>{{ recent.label }}</small></button>
          <button :class="{'main-btn': !recent}" @click="showForm=true">开始修仙</button>
          <button class="link" @click="library=true">存档与恢复</button>
        </template>
        <template v-else-if="library">
          <h2>存档与恢复</h2>
          <small>{{ VERSION_LABEL }} · {{ GAME_VERSION }} · {{ VERSION_TAGLINE }}</small>
          <div class="saves">
            <div class="row" v-for="c in chapters" :key="c.key">
              <button @click="$emit('resume', c.key)">{{ c.label }}<small>{{ new Date(c.savedAt).toLocaleString() }}</small></button>
              <button class="remove" @click="removeEntry(c.key)">{{ removing === c.key ? '确认删除' : '删除' }}</button>
            </div>
            <button v-for="s in slots" :key="s.id" @click="$emit('continue',s.id)">{{ slotLabel(s.id) }} · {{ s.label }}</button>
          </div>
          <button class="main-btn" @click="$emit('restore')">从 XJ1 存档码恢复</button>
          <button class="link" @click="library=false">返回</button>
        </template>
        <form v-else @submit.prevent="start">
          <label>姓名<input v-model="name" maxlength="16" placeholder="李玄真"></label>
          <details>
            <summary>{{ factionOptions.find(f=>f.id===faction)?.name }} · {{ hasFamilyMain(track,faction) ? modes.find(m=>m.id===mode)?.label : '自由历练' }}　更改</summary>
            <label>轨道<select v-model="track"><option v-for="t in TRACK_LIST" :key="t.id" :value="t.id">{{ t.name }}</option></select></label>
            <label>出身<select v-model="faction"><option v-for="fc in factionOptions" :key="fc.id" :value="fc.id">{{ fc.name }}</option></select></label>
            <label v-if="hasFamilyMain(track,faction)">开篇<select v-model="mode"><option v-for="m in modes" :key="m.id" :value="m.id">{{ m.label }}</option></select></label>
            <p>{{ hasFamilyMain(track,faction) ? modes.find(m=>m.id===mode)?.desc : factionOptions.find(f=>f.id===faction)?.desc }}</p>
          </details>
          <p v-if="confirming">{{ pendingTrack.tagline }}。开局后无法更换轨道。</p>
          <button class="main-btn">{{ confirming ? '确认推演' : '踏入仙途' }}</button>
          <button type="button" class="link" @click="showForm=false;confirming=false">返回</button>
        </form>
      </section>
    </div>
  </main>
</template>
<script setup lang="ts">
import { computed, ref, watch, onMounted } from 'vue';
// V3.27（D3）：出身模板池（按轨道过滤）
import { templatesForTrack, type FactionId } from '../data/faction-config';
// V3.26（阶段 D / D1）：世界轨道
import { TRACKS, TRACK_LIST, DEFAULT_TRACK, hasFamilyMain, type Track } from '../engine/track';
import { GAME_VERSION, VERSION_LABEL, VERSION_TAGLINE } from '../version';
const moon = 'url("' + new URL('../assets/scenes/wy_moon.webp', import.meta.url).href + '")';
const library = ref(false);
import { listSaves, AUTO_SAVE_SLOT, type SaveSlotMeta } from '../engine/save';

import { chapterList, forgetChapter, hasReadPrologue } from '../engine/chapter_saves';
import type { Opening } from '../engine/new_game';
const mode = ref<Opening>('wangyue');
const modes = [
  { id: 'wangyue', label: '望月初修', desc: '扮演十三岁的旁支少年，亲历拾镜、白事与送别。凝轮伏蛇，选气筑基，守关至筑基巅峰。' },
  { id: 'recap', label: '快速回顾', desc: '略去过场，三件家事仍由你定夺。' },
  { id: 'classic', label: '旧版 · 家族主线', desc: '从祠堂开窍开始，沿用旧修行路线。' },
].filter(opt => opt.id !== 'recap' || hasReadPrologue());
const chapters = ref(chapterList());
const removing = ref('');
function removeEntry(key: string) {
  if (removing.value !== key) { removing.value = key; return; }
  forgetChapter(key);
  removing.value = '';
  chapters.value = chapterList();
}
const showForm = ref(false);
const name = ref('李玄真');
const faction = ref<FactionId>('lijia');

/** V3.22（A0-2）：本地已有存档 → 标题页给出「继续修仙」入口 */
const slots = ref<SaveSlotMeta[]>([]);

onMounted(async () => {
  const rows = await listSaves();
  // 仅展示有标签（= 有内容）的槽位，按最近保存时间倒序
  slots.value = rows.filter(r => !!r.label).sort((a, b) => b.savedAt - a.savedAt).slice(0, 4);
});

function slotLabel(id: number): string {
  return id === AUTO_SAVE_SLOT ? '自动' : `第${id}档`;
}

const recent = computed(() => {
  const c = chapters.value[0], s = slots.value[0];
  return c && (!s || c.savedAt >= s.savedAt) ? c : s;
});
function resume() {
  const item = recent.value;
  if (item && 'key' in item) emit('resume',item.key);
  else if (item) emit('continue',item.id);
}

const emit = defineEmits<{
  (e: 'start', name: string, faction: FactionId, track: Track, mode: Opening): void;
  (e: 'resume', key: string): void;
  (e: 'restore'): void;
  (e: 'continue', slotId: number): void;
}>();

// V3.26（阶段 D / D1）：世界轨道——默认「剧本」（老玩家熟悉），推演置于其二并标注内容扩充中
const track = ref<Track>(DEFAULT_TRACK);

/**
 * V3.27（D3）：可选出身**随轨道变化**——轨道 A 只出原著三条，轨道 B 另有两条架空出身。
 * ⚠ 切换轨道后必须校正已选项，否则会出现"选了 B 出身却在 A 轨开局"的错配。
 */
const factionOptions = computed(() => templatesForTrack(track.value));
watch(track, () => {
  confirming.value = false;
  if (!factionOptions.value.some(f => f.id === faction.value)) {
    faction.value = factionOptions.value[0]?.id ?? 'lijia';
  }
});
const confirming = ref(false);
const pendingTrack = computed(() => TRACKS[track.value]);

/**
 * 开始：**剧本模式直接进入**（与旧行为一致，不做多余拦截）；
 * 推演模式先弹一次确认——轨道写入存档后不可切换，属"不可回头"告知纪律。
 */
function start() {
  if (track.value === 'B' && !confirming.value) {
    confirming.value = true;
    return;
  }
  emit('start', name.value.trim() || '李玄真', faction.value, track.value, hasFamilyMain(track.value, faction.value) ? mode.value : 'classic');
}
</script>
<style scoped>
.cover{height:100%;overflow:auto;display:flex;padding:4vh 4vw;background:linear-gradient(115deg,#0e302feb,#163734ba),var(--moon) center/cover}
.book{margin:auto;display:grid;grid-template-columns:1.18fr 1fr;width:min(970px,100%);min-height:min(600px,84vh);background:#fcf6e9;box-shadow:0 25px 70px #051d1d80;outline:1px solid #cdad7090;outline-offset:6px}
.art{position:relative;background:var(--moon) 45% center/cover}
.art span{position:absolute;top:8%;right:7%;writing-mode:vertical-rl;letter-spacing:.3em;color:#fff2da;background:#933d2b;padding:12px 6px 8px;border:3px double #f2d5a2}
section{padding:clamp(24px,5vw,64px);align-self:center;text-align:center;min-width:0}
.eyebrow,small{font-size:.8rem;opacity:.85}.eyebrow{color:#82612e;letter-spacing:.15em}
h1{font-size:clamp(2rem,4vw,3.2rem);letter-spacing:.14em;color:#163e36;margin:.25em auto .62em}
p{line-height:2;color:#635d4f;margin:1rem auto}
button,input,select,summary{padding:12px;border:1px solid #bdb59c;border-radius:5px;font:inherit;color:#18473e;background:#fffaf1;cursor:pointer}
button{width:100%;margin-top:10px}.main-btn{color:#fff9ea;background:#195348;border-color:#195348;letter-spacing:.2em}
small{display:block;letter-spacing:0;margin-top:5px}.link,.remove{border:0;background:none}.remove{width:auto;white-space:nowrap}
button:hover,summary:hover{box-shadow:inset 0 0 0 1px #ab8a50}
label,.row{display:flex;gap:10px;align-items:center}label{margin:10px 0}input,select{flex:1;min-width:0}
.saves{max-height:34vh;overflow:auto}summary{font-size:.94rem}details p{font-size:.9rem}
@media(max-width:720px){.book{grid-template-columns:100%;min-height:0}.art{height:clamp(145px,32vh,300px);background-position:center 29%}section{padding:22px}h1{margin-bottom:12px}p{margin:8px 0}.cover{padding:18px}}
</style>
