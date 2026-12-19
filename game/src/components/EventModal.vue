<template>
  <!--
    EventModal.vue — 待决事件的**全屏打断**形态（V3.22 / A2-2 瘦身）
    改造前：所有待决事件都走本模态（`pushModal('event')`）。
    改造后：只有 `needsModalInterrupt()` 为真者（danger/warn 且带真实分支 ⇒ 不可回头）才全屏打断；
    其余事件在「事件流」主屏内就地抉择（用户意见 1.6）。
    渲染主体已抽到 `EventCardBody`，与流内共用（避免两套渲染漂移）。
  -->
  <div class="modal" @click.self="onDismiss">
    <div class="modal-card ev-card" :class="'severity-' + event.severity">
      <div class="modal-title">
        <span :class="'severity-badge severity-' + event.severity">{{ severityLabel }}</span>
        <span v-if="event.tag" class="ev-tag">{{ event.tag }}</span>
        <span class="ev-name">{{ event.title }}</span>
      </div>

      <EventCardBody :event="event" @resolve="(id: string) => $emit('resolve', id)" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import type { GameEvent } from '../stores/event';
import EventCardBody from './EventCardBody.vue';

const props = defineProps<{ event: GameEvent }>();
defineEmits<{ (e: 'resolve', id: string): void }>();

const severityLabel = computed(() => {
  const labels = { info: '事件', good: '机缘', warn: '警示', danger: '凶险' };
  return labels[props.event.severity];
});

function onDismiss() {
  // 自动解决的事件可关闭（其余须走选项）
  if (props.event.autoResolve) {
    // do nothing, App handles
  }
}
</script>

<style scoped>
.ev-card { max-width: 600px; width: 92vw; }
.severity-info { border-color: var(--blue); }
.severity-good { border-color: var(--green); }
.severity-warn { border-color: var(--gold); }
.severity-danger { border-color: var(--red); }
.severity-badge {
  display: inline-block;
  padding: 2px 8px;
  border-radius: 4px;
  font-size: .8em;
  margin-right: 8px;
}
.severity-info .severity-badge, .severity-badge { background: var(--blue); color: #fff; }
.severity-good .severity-badge { background: var(--green); color: #fff; }
.severity-warn .severity-badge { background: var(--gold); color: #000; }
.severity-danger .severity-badge { background: var(--red); color: #fff; }

.ev-tag {
  font-size: .78em; background: var(--accent); color: #fff;
  border-radius: 4px; padding: 1px 7px; margin-right: 8px;
}
.ev-name { font-size: 1.05em; }
</style>
