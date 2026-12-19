<template>
  <!--
    EventStreamView.vue — 事件流主屏（V3.22 / A3-2 · 用户意见 1.6）
    本作的主轴从「场景驱动」切换为「推演驱动」：玩家首屏看到的是**时间在走、事在发生**，
    场景退化为事件条目的一种详情视图（点条目可前往其事发之地）。
    待决抉择**置顶常驻**——它是"待决事件必有出路"这条防线（V3.6.1）在流内的落点。
  -->
  <div class="stream-view">
    <TimeAxis />

    <!-- 待决抉择区（置顶常驻）：非关键事件在此就地处置，不再抢占全屏模态 -->
    <div v-if="pendingInline" class="stream-pending">
      <div class="sp-head">
        <span class="sp-badge">待你处置</span>
        <span class="sp-title">{{ pendingInline.title }}</span>
      </div>
      <EventCardBody :event="pendingInline" compact @resolve="onResolve" />
    </div>

    <div class="stream-flow">
      <div class="sf-head">
        <span>推演记事</span>
        <span class="sf-count">{{ time.feed.length }} / {{ FEED_MAX }}</span>
        <button v-if="time.feed.length" class="sf-clear" @click="time.clearFeed()">清空</button>
      </div>

      <div v-if="!time.feed.length" class="sf-empty">
        <div>山中无事，岁月静好。</div>
        <div class="sf-empty-hint">推进时序（侧栏「推进一季 / 一年」或顶栏 ⏸/季/年）后，此处会记下所历之事。</div>
      </div>

      <div
        v-for="f in time.feed"
        :key="f.id"
        class="sf-item"
        :class="'sev-' + f.severity"
        @click="open(f)"
      >
        <div class="sf-line">
          <span class="sf-year">第{{ f.year }}年{{ seasonName(f.season) }}季</span>
          <span v-if="f.tag" class="sf-tag">{{ f.tag }}</span>
          <span v-if="f.sticky" class="sf-sticky">待处置</span>
        </div>
        <div class="sf-title">{{ f.title }}</div>
        <div v-if="f.text" class="sf-text">{{ brief(f.text) }}</div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useTimeStore, FEED_MAX, type StreamItem } from '../stores/time';
import { useEventStore, needsModalInterrupt } from '../stores/event';
import TimeAxis from './TimeAxis.vue';
import EventCardBody from './EventCardBody.vue';

const time = useTimeStore();
const event = useEventStore();

const emit = defineEmits<{ (e: 'action', action: any): void }>();

/**
 * 流入流的待决事件：仅「非关键」者（关键事件仍走全屏模态，见 App.vue 的 needsModalInterrupt）。
 * 两者构成互补的出口 —— 任何待决事件都必然落在其一，不存在"点了没反应"的空档。
 */
const pendingInline = computed(() => {
  const e = event.pendingEvent;
  return e && !needsModalInterrupt(e) ? e : null;
});

const SEASON_CN = ['春', '夏', '秋', '冬'];
function seasonName(s: number): string {
  return SEASON_CN[s] ?? '';
}

function brief(text: string): string {
  const first = text.split('\n')[0].trim();
  return first.length > 72 ? first.slice(0, 72) + '…' : first;
}

/** 就地处置：与全屏模态走同一个回调（App.onEventResolve），不另开通道 */
function onResolve(optionId: string) {
  emit('action', { type: 'resolve_pending_event', data: { optionId } });
}

/**
 * 打开条目：**不再跳页**——待处置者留在流内落定，其余直接把全文摊开。
 * V3.23 调整：原先跳「纪事」页，但纪事现已随境界解锁（筑基）
 * ⇒ 胎息期点条目会撞上"未开启"提示。展示全文本就该在原地发生，与页签门槛无关。
 */
function open(f: StreamItem) {
  const app = (window as any).__APP__;
  if (f.sticky) {
    // 待处置：留在流内（待决区置顶常驻，那里才是落点）
    return;
  }
  if (f.tag === '境界' || f.kind === 'breakthrough') {
    emit('action', { type: 'goto_page', data: { page: 'cultivation' } });
    return;
  }
  app?.showModal?.(`${f.title}（第${f.year}年${seasonName(f.season)}季）`, f.text || f.title);
}
</script>

<style scoped>
.stream-view { display: flex; flex-direction: column; }

.stream-pending {
  border: 1px solid var(--red); border-radius: 10px;
  background: color-mix(in srgb, var(--red) 6%, var(--card));
  padding: 10px 12px; margin-bottom: 10px;
}
.sp-head { display: flex; align-items: baseline; gap: 8px; margin-bottom: 4px; }
.sp-badge {
  background: var(--red); color: #fff; font-size: .74em;
  border-radius: 4px; padding: 1px 7px;
}
.sp-title { color: var(--ink); font-weight: 700; font-size: .98em; }

.stream-flow { border: 1px solid var(--border); border-radius: 10px; background: var(--card); padding: 8px 12px; }
.sf-head {
  display: flex; align-items: baseline; gap: 8px;
  border-bottom: 1px solid var(--line); padding-bottom: 5px; margin-bottom: 4px;
  font-size: .9em; color: var(--accent); font-weight: 700;
}
.sf-count { color: var(--ink-dim); font-weight: 400; font-size: .85em; }
.sf-clear {
  margin-left: auto; background: none; border: 1px solid var(--line); color: var(--ink-dim);
  border-radius: 5px; font-size: .85em; cursor: pointer; font-family: inherit; padding: 0 6px;
}

.sf-empty { padding: 20px 0; text-align: center; color: var(--ink-dim); font-size: .9em; line-height: 1.9; }
.sf-empty-hint { font-size: .85em; color: var(--ink-soft); }

.sf-item {
  border-left: 3px solid var(--border);
  padding: 6px 0 6px 9px; margin: 5px 0; cursor: pointer;
  animation: sfIn .2s ease-out;
}
@keyframes sfIn { from { opacity: 0; transform: translateY(-4px); } to { opacity: 1; transform: none; } }
@media (prefers-reduced-motion: reduce) { .sf-item { animation: none; } }
.sf-item:hover { background: color-mix(in srgb, var(--accent) 5%, transparent); }
.sf-item.sev-good { border-left-color: var(--accent2); }
.sf-item.sev-warn { border-left-color: var(--gold); }
.sf-item.sev-danger { border-left-color: var(--red); background: color-mix(in srgb, var(--red) 5%, transparent); }

.sf-line { display: flex; align-items: baseline; gap: 6px; font-size: .72em; color: var(--ink-dim); }
.sf-tag { border: 1px solid var(--border); border-radius: 3px; padding: 0 4px; }
.sf-sticky { color: var(--red); font-weight: 700; }
.sf-title { font-size: .92em; color: var(--ink); font-weight: 700; margin-top: 1px; }
.sf-text { font-size: .8em; color: var(--ink-soft); line-height: 1.6; margin-top: 1px; }
</style>
