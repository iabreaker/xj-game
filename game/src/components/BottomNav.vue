<template>
  <nav class="bottom-nav">
    <!--
      V3.23（阶段 B · 1.8）：页签由 `data/ui_unlock.ts` 驱动 —— 未解锁者**显示为灰态 + 提示解锁条件**，
      而不是隐藏（隐藏会让玩家不知道"后面还有内容"）。点击一律 emit，由 App 统一守门并给反馈，
      避免"两处各判一遍"的口径分叉。
    -->
    <button
      v-for="t in tabs"
      :key="t.tab"
      :class="{ active: page === t.tab, locked: t.locked }"
      :title="t.locked ? t.hint : ''"
      @click="$emit('page', t.tab)"
    >
      <span>{{ t.locked ? '🔒' : t.icon }}</span><span>{{ t.label }}</span>
      <i v-if="t.tab === 'stream' && pending" class="nav-dot" title="有事件待你处置"></i>
    </button>
  </nav>
</template>

<script setup lang="ts">
/**
 * BottomNav.vue — 底栏页签（V3.0 建立；V3.22 首项改「事件」；V3.23 接入解锁表）
 *
 * V3.23 变更：不再硬编页签清单，改由 `TAB_UNLOCKS` 渲染 —— 新增页签只需登记一处，
 * 且"随境界开启"的口径与本表绑定（门禁 [23] 断言二者一致）。
 * 待决事件角标仍挂在「事件」项上（与事件流内的待决区、关键事件的全屏模态构成三重出口）。
 */
import { computed } from 'vue';
import { useEventStore } from '../stores/event';
import { usePlayerStore } from '../stores/player';
import { TAB_UNLOCKS, isTabUnlocked } from '../data/ui_unlock';

defineProps<{ page: string }>();
defineEmits<{ (e: 'page', p: string): void }>();

const event = useEventStore();
const player = usePlayerStore();

/** 有待决事件时在「事件」项挂角标（防止玩家在别的页错过抉择） */
const pending = computed(() => !!event.pendingEvent);

const tabs = computed(() =>
  TAB_UNLOCKS.map(t => ({ ...t, locked: !isTabUnlocked(t.tab, player.realm) })),
);
</script>

<style scoped>
.bottom-nav { position: relative; }
.nav-dot {
  position: absolute; top: 5px; margin-left: -14px;
  width: 7px; height: 7px; border-radius: 50%; background: var(--red);
}
/* 未解锁：明显弱化，但仍占位可见（"看得见的门"） */
.bottom-nav button.locked { opacity: .4; }
.bottom-nav button.locked span:last-of-type { text-decoration: line-through; text-decoration-thickness: 1px; }
</style>
