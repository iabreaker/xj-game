<template>
  <!--
    EventCardBody.vue — 事件卡主体（V3.22 / A2-1）
    从 EventModal 抽出，使「全屏模态」与「事件流内就地抉择」**共用同一套渲染**。
    两套渲染必然漂移（本项目已有四次"配而不用"教训），故只留一份。
    `compact` 用于流内嵌：隐藏不可回头脚注、后果预览压成一行。
  -->
  <div class="ev-body" :class="'severity-' + event.severity">
    <div v-if="event.chapterRef" class="ev-ref">
      原著第 {{ event.chapterRef }} 章 · 玄鉴纪年
      <span v-if="isKey" class="ev-key">关键事件 · 须你处置</span>
    </div>

    <div class="modal-message ev-desc">{{ event.desc }}</div>

    <div v-if="event.rewards" class="ev-rewards">
      <div v-if="event.rewards.yuehua"><span style="color:var(--blue);">月华</span> +{{ event.rewards.yuehua }}</div>
      <div v-if="event.rewards.lingshi"><span style="color:var(--gold);">灵石</span> +{{ event.rewards.lingshi }}</div>
      <div v-if="event.rewards.reputation"><span style="color:var(--green);">声望</span> {{ event.rewards.reputation > 0 ? '+' : '' }}{{ event.rewards.reputation }}</div>
      <div v-if="event.rewards.item"><span style="color:var(--accent);">物品</span> {{ event.rewards.item }}</div>
    </div>

    <!-- 关键事件：介入窗口（出席 / 缺席） -->
    <div v-if="event.onAttend || event.onAbsent" class="ev-window">
      <div v-if="event.onAttend"><b class="att">出席</b>{{ event.onAttend }}</div>
      <div v-if="event.onAbsent"><b class="abs">缺席</b>{{ event.onAbsent }}</div>
    </div>

    <div class="ev-options">
      <button v-if="!event.options || event.options.length === 0" class="action-btn primary ev-btn" @click="$emit('resolve', 'auto')">确定</button>
      <button
        v-for="(opt, i) in event.options"
        :key="opt.id"
        class="action-btn ev-btn"
        :class="{ key: isKey }"
        @click="$emit('resolve', opt.id)"
      >
        <span class="ev-opt-head">
          <span class="ev-opt-idx">{{ i + 1 }}</span>
          <span class="ev-opt-text">{{ opt.text }}</span>
        </span>
        <span v-if="opt.consequence" class="ev-opt-cons">{{ opt.consequence }}</span>
      </button>
    </div>

    <div v-if="isKey && !compact" class="ev-footnote">
      此项抉择一经落定，便记入《玄鉴纪事》，不可回头。
    </div>
  </div>
</template>

<script setup lang="ts">
import { needsModalInterrupt, type GameEvent } from '../stores/event';

const props = defineProps<{ event: GameEvent; compact?: boolean }>();
defineEmits<{ (e: 'resolve', id: string): void }>();

/**
 * 关键事件 = 带真实分支的 danger/warn（GDD-09 §4.2 强制交互项）。
 * 与「是否全屏打断」共用 `needsModalInterrupt()` —— 口径只有一份，避免两处判据漂移。
 */
const isKey = needsModalInterrupt(props.event);
</script>

<style scoped>
.ev-desc { color: var(--ink-soft); line-height: 1.9; margin: 12px 0; white-space: pre-wrap; font-size: .98em; }
.ev-ref {
  font-size: .84em; color: var(--ink-dim); margin-top: 6px;
  display: flex; gap: 10px; align-items: baseline; flex-wrap: wrap;
}
.ev-key { color: var(--red); font-weight: 700; }

.ev-rewards { background: var(--bg); padding: 10px; border-radius: 6px; margin: 8px 0; font-size: .9em; }

.ev-window {
  background: var(--paper-dim); border-radius: 8px; padding: 9px 12px;
  font-size: .92em; color: var(--ink-soft); line-height: 1.85; margin-bottom: 10px;
}
.ev-window b { display: inline-block; min-width: 34px; margin-right: 6px; }
.ev-window .att { color: var(--accent); }
.ev-window .abs { color: var(--red); }

.ev-options { display: flex; flex-direction: column; gap: 8px; margin-top: 14px; }
.ev-btn { text-align: left; padding: 10px 14px; display: flex; flex-direction: column; gap: 3px; }
.ev-btn.key { border-color: var(--accent2); }
.ev-btn.key:hover { border-color: var(--accent); background: rgba(30,95,85,.06); }
.ev-opt-head { display: flex; gap: 8px; align-items: baseline; }
.ev-opt-idx {
  flex-shrink: 0; width: 18px; height: 18px; line-height: 18px; text-align: center;
  border-radius: 50%; background: var(--accent); color: #fff; font-size: .78em;
}
.ev-opt-text { font-size: 1em; color: var(--ink); font-weight: 600; }
.ev-opt-cons { font-size: .86em; color: var(--ink-dim); padding-left: 26px; }

.ev-footnote { margin-top: 12px; font-size: .85em; color: var(--red); text-align: center; }
</style>
