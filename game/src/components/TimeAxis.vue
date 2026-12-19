<template>
  <!--
    TimeAxis.vue — 全局时间轴（V3.22 / A4-1 · 用户意见 1.7）
    目的：让「时间流到哪了」可被一眼看见——旧实现只有一个 2 秒重跑的 CSS 进度条，
    它只表达"下一次跳动倒计时"，不表达"时间去了哪里"。
    本组件给出：年份刻度 + 当前季游标 + 逐年事件密度（数据源为推演流，无新增 store 字段）。
  -->
  <div class="time-axis">
    <div class="ta-head">
      <span class="ta-now">第 {{ time.year }} 年 · {{ time.seasonName }}季</span>
      <span class="ta-age">{{ player.age }} 岁 · {{ player.realmDisplay }}</span>
      <span class="ta-speed" :class="{ running: time.speed !== 0 }">
        {{ time.speed !== 0 ? `推演中 · 每${time.speed === 'season' ? '季' : '年'}一跳` : '停驻' }}
      </span>
    </div>

    <div class="ta-scale">
      <div
        v-for="y in years"
        :key="y"
        class="ta-year"
        :class="{ now: y === time.year, past: y < time.year, dense: densityOf(y) > 0 }"
        :title="`第${y}年 · ${densityOf(y)} 件事`"
      >
        <span class="ta-tick"></span>
        <span class="ta-num">{{ y }}</span>
        <span class="ta-dots">
          <i v-for="n in Math.min(4, densityOf(y))" :key="n" class="ta-dot"></i>
        </span>
      </div>
    </div>

    <div class="ta-seasons">
      <span
        v-for="(s, i) in SEASONS"
        :key="s"
        class="ta-season"
        :class="{ on: i === time.season, curr: i === time.season && time.speed !== 0 }"
      >{{ s }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useTimeStore } from '../stores/time';
import { usePlayerStore } from '../stores/player';

const time = useTimeStore();
const player = usePlayerStore();

const SEASONS = ['春', '夏', '秋', '冬'];
/** 时间轴左右各展开的年数（小屏可读性优先） */
const SPAN = 4;

/** 年份刻度：以当前年为中心（不早于第 1 年） */
const years = computed(() => {
  const out: number[] = [];
  for (let y = time.year - SPAN; y <= time.year + SPAN; y++) {
    if (y >= 1) out.push(y);
  }
  return out;
});

/** 逐年事件密度（来自推演流；同年条目计数） */
function densityOf(y: number): number {
  let n = 0;
  for (const f of time.feed) if (f.year === y) n++;
  return n;
}
</script>

<style scoped>
.time-axis {
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--card);
  padding: 8px 12px 6px;
  margin-bottom: 10px;
}
.ta-head { display: flex; align-items: baseline; gap: 10px; flex-wrap: wrap; font-size: .86em; }
.ta-now { color: var(--accent); font-weight: 700; }
.ta-age { color: var(--ink-soft); }
.ta-speed { margin-left: auto; color: var(--ink-dim); }
.ta-speed.running { color: var(--accent2); }

.ta-scale { display: flex; align-items: flex-end; gap: 2px; margin-top: 6px; }
.ta-year {
  flex: 1; display: flex; flex-direction: column; align-items: center;
  gap: 1px; min-width: 0;
}
.ta-tick { width: 1px; height: 7px; background: var(--line); }
.ta-year.past .ta-tick { background: var(--ink-dim); }
.ta-year.now .ta-tick { height: 13px; background: var(--accent); width: 2px; }
.ta-num { font-size: .68em; color: var(--ink-dim); }
.ta-year.now .ta-num { color: var(--accent); font-weight: 700; }
.ta-dots { display: flex; gap: 1px; height: 4px; }
.ta-dot { width: 3px; height: 3px; border-radius: 50%; background: var(--gold); }

.ta-seasons { display: flex; gap: 6px; margin-top: 4px; }
.ta-season {
  font-size: .7em; color: var(--ink-dim);
  border: 1px solid var(--border); border-radius: 3px; padding: 0 5px;
}
.ta-season.on { color: var(--accent); border-color: var(--accent); }
.ta-season.curr { animation: taBreath 1.6s ease-in-out infinite; }
@keyframes taBreath { 0%,100% { opacity: .5; } 50% { opacity: 1; } }
@media (prefers-reduced-motion: reduce) {
  .ta-season.curr { animation: none; }
}
</style>
