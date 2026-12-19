<template>
  <div class="modal" @click.self="$emit('close')">
    <div class="modal-card slot-card">
      <div class="modal-title">
        存档 · 读档
        <span class="modal-close" @click="$emit('close')">×</span>
      </div>

      <div class="slot-note">
        <span v-if="chapter">望月初修每次行动后独立保存，可从标题继续。以下为共享手动槽和旧版自动档。</span>
        <span v-else>本地槽位（三档手动 + 一档自动，自动档{{ autosaveNote }}）。</span><br />
        跨设备仍走「云存档码」——下方可复制，于任意设备顶栏「恢复」粘贴即可。
      </div>

      <!-- V3.22：file:// 打开的离线版，浏览器禁用 IndexedDB ⇒ 如实告知（自动档已退到 localStorage） -->
      <div v-if="available === false" class="slot-warn">
        ⚠ 当前为离线段（file://），浏览器禁用本地数据库：<b>手动三档不可用</b>。<br />
        <span v-if="!chapter">自动档仍会写入浏览器本地。</span><br />
        需要跨设备或保多份进度，请用下方「复制云存档码」。
      </div>
      <div v-else-if="available === null" class="slot-note">正在检测本地存储…</div>

      <div
        v-for="s in SLOT_IDS"
        :key="s"
        class="slot-row"
        :class="{ empty: !meta[s], auto: s === AUTO_SLOT }"
      >
        <div class="slot-head">
          <span class="slot-name">{{ s === AUTO_SLOT ? '自动档' : `槽位 ${s}` }}</span>
          <span v-if="meta[s]" class="slot-time">{{ timeText(meta[s].savedAt) }}</span>
        </div>
        <div class="slot-meta">{{ meta[s] ? meta[s].label : '（空）' }}</div>
        <div class="slot-actions">
          <button
            v-if="s !== AUTO_SLOT"
            class="action-btn"
            :disabled="busy || available === false"
            @click="doSave(s)"
          >{{ overwrite === s ? '确认覆盖此档' : '保存至此' }}</button>
          <!-- 自动档在离线段走 localStorage，故不受 `available === false` 限制 -->
          <button
            class="action-btn primary"
            :disabled="busy || (s !== AUTO_SLOT && available === false) || !meta[s]"
            @click="doLoad(s)"
          >读取</button>
          <button
            class="action-btn"
            :disabled="busy || (s !== AUTO_SLOT && available === false) || !meta[s]"
            @click="doDelete(s)"
          >删除</button>
        </div>
      </div>

      <div class="slot-status" v-if="status">{{ status }}</div>

      <div class="modal-options">
        <button class="action-btn" @click="copyCode">复制云存档码</button>
        <button v-if="!chapter" class="action-btn" @click="backToTitle">返回标题</button>
        <button class="action-btn" @click="$emit('close')">关闭</button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * SaveSlotModal.vue — 本地槽位存档 / 读档面板（V3.22 / A0-2）
 *
 * 接线的是 `engine/save.ts` 里**此前零引用**的槽位三件套（saveToSlot/loadFromSlot/listSaves/deleteSave），
 * 但走 `engine/snapshot.ts` 的唯一出入口打包与恢复——否则会复现 V3.10 测评的读档三缺陷。
 */
import { usePlayerStore } from '../stores/player';
import { ref, reactive, onMounted } from 'vue';
import { AUTO_SAVE_SLOT, listSaves, deleteSave, exportSaveCode, isSlotStorageAvailable, type SaveSlotMeta } from '../engine/save';
import { saveSnapshotToSlot, continueFromSlot, captureSnapshot } from '../engine/snapshot';
import { AUTOSAVE_EVERY_YEARS } from '../engine/autosave';

defineEmits<{ (e: 'close'): void }>();

const AUTO_SLOT = AUTO_SAVE_SLOT;
const chapter = !!usePlayerStore().wangyue;
const overwrite = ref(-1);
const SLOT_IDS = [AUTO_SAVE_SLOT, 1, 2, 3];
const autosaveNote = `每 ${AUTOSAVE_EVERY_YEARS} 年写入一次`;

const meta = reactive<Record<number, SaveSlotMeta | undefined>>({});
const busy = ref(false);
const status = ref('');
/** null = 正在检测；false = 当前环境不可用（file:// 离线版） */
const available = ref<boolean | null>(null);

const app = () => (window as any).__APP__;

async function refresh() {
  const rows = await listSaves();
  for (const id of SLOT_IDS) meta[id] = rows.find(r => r.id === id);
}

onMounted(async () => {
  available.value = await isSlotStorageAvailable();
  await refresh();
});

function timeText(ts: number): string {
  if (!ts) return '';
  const d = new Date(ts);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

async function doSave(slotId: number) {
  if (meta[slotId] && overwrite.value !== slotId) {
    overwrite.value = slotId;
    status.value = '此槽已有存档，再按一次将覆盖原进度。';
    return;
  }
  overwrite.value = -1;
  busy.value = true;
  status.value = '正在保存…';
  const ok = await saveSnapshotToSlot(slotId);
  busy.value = false;
  status.value = ok ? `已保存至槽位 ${slotId}。` : '保存失败（本地存储不可用：可能处于隐私模式）。';
  await refresh();
}

async function doLoad(slotId: number) {
  busy.value = true;
  status.value = '正在读取…';
  const r = await continueFromSlot(slotId);
  busy.value = false;
  if (!r.ok) {
    status.value = r.msg;
    return;
  }
  // 读档成功：交给 App 收尾（关弹窗、切页、重建任务处理器）
  // V3.32（批次1）：透传读档诊断字段（旧档兜底 / NPC 重建 / 顺延丢弃），由 App 决定展示完整说明
  app()?.onSaveLoaded?.(r.msg, { legacy: r.legacy, npcFromArchive: r.npcFromArchive, deferredDropped: r.deferredDropped });
}

async function doDelete(slotId: number) {
  await deleteSave(slotId);
  status.value = `槽位 ${slotId} 已删除。`;
  await refresh();
}

function backToTitle() {
  app()?.showModal?.('返回标题', '本次退出不会覆盖已有存档。未保存的进度将丢失。', [
    { id: 'stay', text: '先存档' }, { id: 'leave', text: '返回标题' },
  ], (id: string) => { if (id === 'leave') app()?.returnTitle?.(); });
}

function copyCode() {
  const code = exportSaveCode(captureSnapshot());
  if (navigator.clipboard?.writeText) navigator.clipboard.writeText(code).catch(() => undefined);
  app()?.showModal?.(
    '云存档码',
    `存档码已生成（${(code.length / 1024).toFixed(1)}KB${navigator.clipboard ? '，已尝试复制到剪贴板' : ''}）：\n\n${code}\n\n· 跨设备恢复入口：顶栏「恢复」`,
  );
}
</script>

<style scoped>
.slot-card { max-width: 560px; width: 92vw; }
.slot-note { font-size: .95em; color: var(--ink-soft); line-height: 1.85; margin-bottom: 12px; }
/* V3.22：file:// 离线版不支持 IndexedDB 时的如实告知（并指向云存档码） */
.slot-warn {
  font-size: .92em; line-height: 1.85; margin-bottom: 12px;
  color: var(--red); border: 1px solid var(--red); border-radius: 8px;
  padding: 8px 10px; background: color-mix(in srgb, var(--red) 5%, transparent);
}
.slot-row {
  border: 1px solid var(--border); border-radius: 10px;
  padding: 10px 12px; margin-bottom: 8px; background: var(--bg);
}
.slot-row.empty { opacity: .72; }
.slot-row.auto { border-color: var(--accent2); }
.slot-head { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; }
.slot-name { color: var(--accent); font-weight: 700; font-size: 1em; }
.slot-time { color: var(--ink-dim); font-size: .82em; }
.slot-meta { font-size: .92em; color: var(--ink); margin-top: 3px; }
.slot-actions { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 8px; }
.slot-status { margin-top: 6px; font-size: .9em; color: var(--accent2); }
</style>
