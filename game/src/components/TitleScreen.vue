<template>
  <div class="title-screen">
    <div class="title-inner">
      <div class="title-main">玄鉴仙族</div>
      <div class="title-sub">问道 · 第一人称修仙模拟</div>
      <div class="title-version">{{ VERSION_LABEL }} · {{ VERSION_TAGLINE }}</div>

      <div class="intro">
        你，<b class="hl">李家后辈</b>，被族中长辈唤入祠堂密室。<br />
        月光之下，那面青灰色铜镜泛起幽光——<br />
        <b class="hl2">玄珠符种降入丹田，灵窍开启，你踏上了修仙之路。</b><br /><br />
        玄鉴为镜，你为镜中人。镜照天地，你行天下。
      </div>

      <template v-if="!showForm">
        <!-- V3.22（A0-2）：回归玩家不再被迫先开新局（旧流程必须先"开始修仙"再进游戏里恢复，
             新局的新手事件会污染任务状态——V3.10 测评 BUG-02 的诱因）。 -->
        <button v-if="slots.length" class="start-btn continue-btn" @click="continueLatest">
          继续修仙
        </button>
        <div v-if="slots.length" class="slot-mini">
          <button
            v-for="s in slots"
            :key="s.id"
            class="slot-mini-btn"
            @click="$emit('continue', s.id)"
          >{{ slotLabel(s.id) }}：{{ s.label }}</button>
        </div>
        <button class="start-btn" :class="{ secondary: slots.length }" @click="showForm = true">开始修仙</button>
        <div class="tip">小窗可上下滚动查看；进入游戏后随时可在「角色」页查看出身。</div>
      </template>

      <div v-else class="form">
        <h3 class="form-title">创建角色</h3>

        <label class="field-label" for="xj-name">姓名</label>
        <input id="xj-name" v-model="name" class="field-input" placeholder="李玄真" />

        <div class="field-label" style="margin-top:14px;">
          世界轨道（选定后不可中途切换）
        </div>
        <!-- V3.26（阶段 D / D1）：轨道选择——剧本（原著年表）／推演（架空世界） -->
        <div class="route-list">
          <label
            v-for="t in TRACK_LIST"
            :key="t.id"
            class="route"
            :class="{ picked: track === t.id }"
          >
            <input type="radio" v-model="track" :value="t.id" class="route-radio" />
            <span class="route-body">
              <span class="route-head">
                <b class="route-name">{{ t.name }}</b>
                <span class="route-tag">{{ t.id === 'A' ? '初次推荐' : '内容扩充中' }}</span>
              </span>
              <span class="route-desc">{{ t.tagline }}</span>
            </span>
          </label>
        </div>

        <div class="field-label" style="margin-top:14px;">
          出身（共 {{ factionOptions.length }} 种，各有起点与功法）
        </div>
        <div class="route-list">
          <label
            v-for="fc in factionOptions"
            :key="fc.id"
            class="route"
            :class="{ picked: faction === fc.id }"
          >
            <input type="radio" v-model="faction" :value="fc.id" class="route-radio" />
            <span class="route-body">
              <span class="route-head">
                <b class="route-name">{{ fc.name }}</b>
                <span class="route-tag">{{ hasFamilyMain(track, fc.id) ? '家族主线' : '自由历练' }}</span>
                <!-- V3.27（D3）：剧本出身在推演轨道下仍可选，但明确标注（不背主线义务） -->
                <span v-if="track === 'B' && fc.crossTrackNote" class="route-tag cross">{{ fc.crossTrackNote }}</span>
              </span>
              <span class="route-desc">{{ fc.desc }}</span>
              <!-- V3.27（D3）：出身三要素（籍贯 / 家世 / 灵根） -->
              <span class="route-origin">
                籍贯：{{ fc.origin.homeland }} ｜ 家世：{{ fc.origin.house }} ｜ 灵根：{{ fc.origin.root }}
              </span>
              <span class="route-bonus">{{ fc.bonus }}</span>
            </span>
          </label>
        </div>

        <div class="form-actions">
          <!-- V3.26（D1）：二次确认——与「道胎此生一次」同一条告知纪律 -->
          <button v-if="!confirming" class="start-btn" style="flex:1;" @click="start">踏入仙途</button>
          <div v-if="confirming" class="track-confirm">
            <div class="track-confirm-title">{{ pendingTrack?.name }}</div>
            <pre class="track-confirm-body">{{ pendingTrack?.detail }}</pre>
            <div class="track-confirm-actions">
              <button class="start-btn" style="flex:1;" @click="confirmStart">确认，踏入{{ track === 'A' ? '剧本' : '推演' }}</button>
              <button class="slot-mini-btn" @click="confirming = false">再想想</button>
            </div>
          </div>
          <button class="back-btn" @click="showForm = false">返回</button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch, onMounted } from 'vue';
// V3.27（D3）：出身模板池（按轨道过滤）
import { templatesForTrack, type FactionId } from '../data/faction-config';
// V3.26（阶段 D / D1）：世界轨道
import { TRACKS, TRACK_LIST, DEFAULT_TRACK, hasFamilyMain, type Track } from '../engine/track';
import { VERSION_LABEL, VERSION_TAGLINE } from '../version';
import { listSaves, AUTO_SAVE_SLOT, type SaveSlotMeta } from '../engine/save';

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

function continueLatest() {
  const first = slots.value[0];
  if (first) emit('continue', first.id);
}

const emit = defineEmits<{
  (e: 'start', name: string, faction: FactionId, track: Track): void;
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
  emit('start', name.value.trim() || '李玄真', faction.value, track.value);
}
function confirmStart() {
  confirming.value = false;
  emit('start', name.value.trim() || '李玄真', faction.value, track.value);
}
</script>

<style scoped>
/* V3.5：进入页重做——内容可滚动、字号放大、按视窗自适应（小窗压缩不裁切） */
/* V3.26（D1）：轨道二次确认面板 */
.track-confirm { width: 100%; margin: 10px 0; padding: 10px 12px; border: 1px solid var(--border); border-radius: 8px; background: var(--panel); }
.track-confirm-title { color: var(--gold); font-weight: 700; margin-bottom: 6px; }
.track-confirm-body { white-space: pre-wrap; font-family: inherit; font-size: .84em; line-height: 1.65; color: var(--ink-soft); margin: 0 0 8px; }
.track-confirm-actions { display: flex; gap: 8px; flex-wrap: wrap; }

.title-screen {
  position: absolute;
  inset: 0;
  background: var(--bg);
  overflow-y: auto;
  overflow-x: hidden;
  -webkit-overflow-scrolling: touch;
  overscroll-behavior: contain;
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 24px 16px 40px;
}

.title-inner {
  width: 100%;
  max-width: 720px;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  margin: auto 0;               /* 空间足够时垂直居中；不足时随滚动 */
}

.title-main {
  font-size: clamp(2.4rem, 8.5vw, 4.4rem);
  color: var(--accent);
  letter-spacing: .18em;
  line-height: 1.25;
  text-indent: .18em;           /* 抵消末字字距，视觉居中 */
  margin-bottom: 6px;
}
.title-sub {
  font-size: clamp(1rem, 2.6vw, 1.3rem);
  color: var(--ink-soft);
  letter-spacing: .12em;
  margin-bottom: 14px;
}
.title-version {
  font-size: clamp(.82rem, 1.9vw, .95rem);
  color: var(--gold3);
  letter-spacing: .18em;
  border: 1px solid var(--line);
  border-radius: 14px;
  padding: 4px 16px;
  margin-bottom: 22px;
  white-space: nowrap;
}
.intro {
  font-size: clamp(1rem, 2.5vw, 1.18rem);
  color: var(--ink-soft);
  line-height: 2.05;
  margin-bottom: 26px;
}
.intro .hl { color: var(--accent); }
.intro .hl2 { color: var(--accent2); }

.start-btn {
  background: var(--accent);
  border: 1px solid var(--accent);
  color: #fff;
  font-family: inherit;
  font-size: clamp(1.05rem, 2.4vw, 1.2rem);
  font-weight: 700;
  letter-spacing: .14em;
  padding: 13px 44px;
  border-radius: 10px;
  cursor: pointer;
  transition: background .15s;
}
.start-btn:hover { background: var(--jade3); }
/* V3.22（A0-2）：有档时的层级——「继续修仙」为主、「开始修仙」降为次要 */
.continue-btn { margin-bottom: 10px; }
.start-btn.secondary {
  background: var(--paper3);
  border-color: var(--line);
  color: var(--ink-soft);
}
.start-btn.secondary:hover { background: var(--paper-dim); }
.slot-mini { display: flex; flex-direction: column; gap: 5px; margin-bottom: 14px; width: 100%; max-width: 420px; }
.slot-mini-btn {
  background: transparent; border: 1px dashed var(--line); color: var(--ink-soft);
  border-radius: 8px; padding: 7px 12px; cursor: pointer; font-family: inherit; font-size: .92rem;
}
.slot-mini-btn:hover { border-color: var(--accent); color: var(--accent); }
.back-btn {
  background: var(--paper3);
  border: 1px solid var(--line);
  color: var(--ink-soft);
  font-family: inherit;
  font-size: 1.02rem;
  padding: 13px 20px;
  border-radius: 10px;
  cursor: pointer;
}
.tip { margin-top: 14px; font-size: .88rem; color: var(--ink-dim); }

.form {
  width: 100%;
  max-width: 560px;
  background: var(--card);
  border: 1px solid var(--border);
  border-radius: 14px;
  padding: 22px 20px;
  text-align: left;
}
.form-title { color: var(--accent); font-size: 1.25rem; margin: 0 0 14px; letter-spacing: .08em; }
.field-label { font-size: .98rem; color: var(--ink-soft); margin-bottom: 6px; display: block; }
.field-input {
  width: 100%;
  background: var(--bg);
  border: 1px solid var(--border);
  color: var(--ink);
  font-family: inherit;
  font-size: 1.05rem;
  padding: 10px 12px;
  border-radius: 8px;
  user-select: text;
}

.route-list { display: flex; flex-direction: column; gap: 10px; margin-top: 8px; }
.route {
  display: flex;
  gap: 10px;
  align-items: flex-start;
  background: var(--bg);
  border: 1px solid var(--border);
  border-radius: 10px;
  padding: 12px;
  cursor: pointer;
  transition: border-color .15s, background .15s;
}
.route:hover { border-color: var(--accent2); }
.route.picked { border-color: var(--accent); background: rgba(30,95,85,.07); }
.route-radio { margin-top: 5px; flex-shrink: 0; }
.route-body { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
.route-head { display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap; }
.route-tag.cross { background: var(--gold); color: var(--bg, #1a1a1a); opacity: .9; }
.route-origin { font-size: .84rem; color: var(--ink-dim); line-height: 1.6; }
.route-name { font-size: 1.12rem; color: var(--ink); }
.route-tag {
  font-size: .82rem; color: var(--accent2);
  border: 1px solid var(--accent2); border-radius: 6px; padding: 0 6px;
}
.route-desc { font-size: .95rem; color: var(--ink-soft); line-height: 1.75; }
.route-bonus { font-size: .86rem; color: var(--gold3); }

.form-actions { display: flex; gap: 10px; margin-top: 18px; }

/* 视窗偏矮/偏窄：压缩留白，保证完整可见（不足则由外层滚动） */
@media (max-height: 820px) {
  .title-screen { padding: 16px 14px 28px; }
  .title-main { margin-bottom: 2px; }
  .title-sub { margin-bottom: 10px; }
  .title-version { margin-bottom: 14px; }
  .intro { line-height: 1.95; margin-bottom: 18px; }
}
@media (max-height: 620px) {
  .title-inner { margin: 0; }
  .title-screen { justify-content: flex-start; }
  .intro b.hl2 { display: inline; }
}
@media (max-width: 420px) {
  .title-main { letter-spacing: .1em; text-indent: .1em; }
  .form { padding: 16px 14px; }
  .route { padding: 10px; }
}
</style>
