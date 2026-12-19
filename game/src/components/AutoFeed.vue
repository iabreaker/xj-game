<template>
  <!--
    AutoFeed.vue — 待决事件提醒浮标（V3.22 / A3-4 降级）
    改造前：它是"推演记事"的唯一出路，把最近 6 条事件以 9 秒吐司形式弹出。
    改造后：事件流已升格为主页面（EventStreamView），流内即所见 ⇒ 本组件**只留"待处置"提醒**，
    避免同一事件在主屏与右上角同时出现两次。
  -->
  <div v-if="stickyItems.length" class="auto-feed">
    <div class="af-title">
      <span class="af-dot" :class="{ running: time.speed !== 0 }"></span>
      待你处置 <span class="af-sub">共 {{ stickyItems.length }} 件</span>
    </div>
    <div v-for="f in stickyItems" :key="f.id" class="af-card sev-danger" @click="open(f)">
      <div class="af-head">
        <span class="af-year">第{{ f.year }}年</span>
        <span v-if="f.tag" class="af-tag">{{ f.tag }}</span>
        <span class="af-sticky">待处置</span>
        <button class="af-close" title="收起此条" @click.stop="time.dismissFeed(f.id)">✕</button>
      </div>
      <div class="af-body">{{ f.title }}</div>
      <div v-if="f.text" class="af-text">{{ brief(f.text) }}</div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted } from 'vue';
import { useTimeStore, type StreamItem } from '../stores/time';

const time = useTimeStore();
let timer: any = null;

/** 只显示待决条目（其余已在主屏事件流内） */
const stickyItems = computed(() => time.feed.filter(f => f.sticky));

// 过期清理仍在此驱动（非 sticky 且 info 级满 9 秒即散）；
// 用 setInterval 而非 setTimeout —— 后者会吊住 Node 门禁进程。
onMounted(() => {
  timer = setInterval(() => time.pruneFeed(9000), 3000);
});
onUnmounted(() => {
  if (timer) clearInterval(timer);
});

/** 事件正文通常很长（关键事件含影响预告），提醒里只取首句，细看请去事件流 / 纪事 */
function brief(text: string): string {
  const first = text.split('\n')[0].trim();
  return first.length > 60 ? first.slice(0, 60) + '…' : first;
}

function open(f: StreamItem) {
  const app = (window as any).__APP__;
  // 跳主屏事件流：待决区置顶常驻，那里才是处置落点（关键事件仍会自动弹全屏模态）
  app?.goPage?.('stream');
  void f;
}
</script>

<style scoped>
.auto-feed {
  position: fixed; top: 64px; right: 14px; z-index: 300;
  width: 260px; max-height: 62vh; overflow: hidden;
  display: flex; flex-direction: column; gap: 6px;
  pointer-events: none;   /* 容器不挡操作，卡片自身可点 */
}
.af-title {
  display: flex; align-items: center; gap: 6px;
  font-size: .75em; color: var(--ink-dim);
  background: color-mix(in srgb, var(--bg) 85%, transparent);
  border: 1px solid var(--border); border-radius: 12px; padding: 2px 10px;
  align-self: flex-end; pointer-events: auto;
}
.af-dot { width: 7px; height: 7px; border-radius: 50%; background: var(--red); }
.af-dot.running { animation: afPulse 1.6s ease-in-out infinite; }
@keyframes afPulse { 0%,100% { opacity: .35; } 50% { opacity: 1; } }
@media (prefers-reduced-motion: reduce) { .af-dot.running { animation: none; } }
.af-sub { color: var(--ink-soft); }

.af-card {
  pointer-events: auto; cursor: pointer;
  background: var(--card); border: 1px solid var(--border); border-left-width: 3px;
  border-radius: 8px; padding: 6px 9px;
  animation: afIn .22s ease-out;
}
@keyframes afIn { from { opacity: 0; transform: translateX(14px); } to { opacity: 1; transform: none; } }
@media (prefers-reduced-motion: reduce) { .af-card { animation: none; } }
.af-card:hover { border-color: var(--accent); }
.sev-danger { border-left-color: var(--red); background: color-mix(in srgb, var(--red) 6%, var(--card)); }

.af-head { display: flex; align-items: center; gap: 5px; font-size: .7em; color: var(--ink-dim); }
.af-year { color: var(--ink-soft); }
.af-tag { border: 1px solid var(--border); border-radius: 3px; padding: 0 4px; }
.af-sticky { color: var(--red); font-weight: 700; }
.af-close {
  margin-left: auto; background: none; border: none; color: var(--ink-dim);
  cursor: pointer; font-size: 1em; line-height: 1; padding: 0 2px;
}
.af-close:hover { color: var(--red); }
.af-body { font-size: .84em; color: var(--ink); font-weight: 700; margin-top: 2px; }
.af-text { font-size: .72em; color: var(--ink-soft); line-height: 1.5; margin-top: 2px; }
</style>
