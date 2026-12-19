<template>
  <aside class="sidebar">
    <h3>当前位置</h3>
    <div style="color: var(--accent); padding: 4px 10px; font-size: .9em;">{{ world.scene?.name || '—' }}</div>
    <div v-if="world.subScene" style="color: var(--ink-dim); padding: 2px 10px; font-size: .8em;">{{ world.subScene.name }}</div>

    <h3 v-if="world.scene?.subScenes?.length">子场景</h3>
    <button v-for="s in world.scene?.subScenes" :key="s.id" @click="world.enterSubScene(s.id)" :class="{active: world.currentSubScene === s.id}">
      {{ s.name }}
    </button>
    <button v-if="world.currentSubScene" @click="world.exitSubScene()" style="color: var(--ink-dim);">↩ 返回主场景</button>

    <h3>可前往</h3>
    <button v-for="exit in world.availableExits" :key="exit.id" class="exit-item" @click="moveTo(exit.id)">
      <span>{{ exit.name }}</span>
      <span class="exit-cost">-{{ exit.actionCost }}AP</span>
    </button>
    <div v-if="!world.availableExits.length" style="color: var(--ink-dim); font-size: .8em; padding: 4px 10px;">无路可走</div>

    <!-- V3.7：推演只保留「按季 / 按年」；行动力按季度恢复；V3.9：岁入亦按季入账 -->
    <h3>时序</h3>
    <div style="padding: 4px 10px; color: var(--ink-soft); font-size: .88em;">{{ time.dateStr }}</div>
    <button @click="advance('season')">推进一季度 → {{ nextSeason }}</button>
    <button @click="advance('year')">推进一年 ⏩</button>
    <button style="color: var(--accent);" @click="openFastForward">闭关推演（择年）</button>
    <div style="color: var(--ink-dim); font-size: .75em; padding: 2px 10px; line-height: 1.6;">
      行动力每季恢复 +{{ quarterRecover }}（上限 {{ player.maxAp }}）<br />
      季度岁入 +{{ quarterlyIncome }} 灵石（俸禄/例务按季发放）
    </div>
    <div v-if="time.speed !== 0" style="color: var(--accent); font-size: .78em; padding: 2px 10px; line-height: 1.6;">
      推演流动中（顶栏 ⏸ 可停）<br />
      自动修炼：{{ player.autoCultivateOn !== false ? '开（每季耗行动力换修为）' : '关' }}
    </div>
    <div v-if="time.breakthroughDay.ok" style="color: var(--gold); font-size: .82em; padding: 2px 10px;">
      {{ time.breakthroughDay.festival }} · 突破吉季
    </div>
    <div v-if="time.feed.length" style="padding: 2px 10px;">
      <button style="font-size:.78em;" @click="time.clearFeed()">清空右上角推演记事（{{ time.feed.length }}）</button>
    </div>
  </aside>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useWorldStore } from '../stores/world';
import { useTimeStore } from '../stores/time';
import { usePlayerStore, actionPointsOf } from '../stores/player';
import { stipendOf } from '../stores/faction';
import { closeAllModalsExcept } from '../engine/modalStack';

const world = useWorldStore();
const time = useTimeStore();
const player = usePlayerStore();

/** V3.7：本境每季恢复的行动力 */
const quarterRecover = computed(() => actionPointsOf(player.realm).quarter);

/** V3.9：每季岁入（与 faction.quarterlyIncome 同口径） */
const quarterlyIncome = computed(() => Math.max(1, Math.round(stipendOf(player.faction || 'lijia') / 4)));

// 下一季节名（春→夏→秋→冬→春）
const nextSeason = computed(() => {
  const seasons = ['春', '夏', '秋', '冬'];
  return seasons[(time.season + 1) % 4];
});

function moveTo(sceneId: string) {
  if (world.moveTo(sceneId)) {
    // 移动成功
  }
}

// V3.6.1：推进时间前清理弹窗，但保留待决事件弹窗——否则事件仍在场却再无入口
// V3.7：只保留「按季 / 按年」两种推进
function advance(unit: 'season' | 'year') {
  closeAllModalsExcept(['event']);
  if (unit === 'season') time.advanceSeason();
  else time.advanceYears(1);
}

// V3.5：打开闭关推演（结构化结算页；GDD-11 §4.3）
function openFastForward() {
  closeAllModalsExcept(['event']);
  (window as any).__APP__?.openFastForward?.();
}
</script>
