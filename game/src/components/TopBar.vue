<template>
  <header class="topbar" :class="{ flowing: time.speed !== 0 }" :style="flowStyle">
    <!-- 时间显示（V3.7：季度粒度——年 + 季，昼夜已并入季节） -->
    <div class="time-section">
      <span class="era" :title="eraDesc">{{ eraName }}</span>
      <span class="year">第{{ time.year }}年</span>
      <span class="season">{{ time.seasonName }}季</span>
      <span v-if="time.breakthroughDay.ok" class="festival-badge" :title="time.breakthroughDay.festival + '为突破吉季'">
        {{ time.breakthroughDay.festival }}
      </span>
      <!-- V3.9：推演状态可见——流动中一眼看得出，不再是「按下去没反应」 -->
      <span v-if="time.speed !== 0" class="running-badge">推演中 · 每{{ time.speed === 'season' ? '季' : '年' }}一跳</span>
      <!-- V3.25（1.5 · C1）：余寿条——此前剩余寿元**任何地方都看不到**；寿与天齐者只显示文字 -->
      <span class="lifespan" :class="{ warn: lifeWarn }"
            :title="lifeFinite ? `余寿 ${lifeLeftText}（上限 ${player.lifespanMax()} 岁）` : '寿与天齐'">
        <span class="ls-bar" v-if="lifeFinite"><i :style="{ width: (player.lifespanRatio() * 100).toFixed(0) + '%' }"></i></span>
        <span class="ls-text">余寿 {{ lifeLeftText }}</span>
      </span>
    </div>

    <!-- 速度控制（V3.9：加跳动进度条——让「还在跑」看得见；自动修炼可开关）
         V3.22（A4-2/A4-3）：档速三档（慢/中/快）+ 顶栏泛本季色，让时间流动更明确 -->
    <div class="speed-controls">
      <button :class="{active: time.speed===0}" @click="time.setSpeed(0)" title="暂停推演">⏸</button>
      <button :class="{active: time.speed==='season'}" @click="time.setSpeed('season')" title="按季推演">季</button>
      <button :class="{active: time.speed==='year'}" @click="time.setSpeed('year')" title="按年推演">年</button>
      <button class="tier" @click="cycleTier" :title="`推演档速：${tierLabel}（点击切换 慢/中/快）`">{{ tierShort }}</button>
      <button class="auto-cult" :class="{ on: player.autoCultivateOn !== false }" @click="toggleAutoCultivate"
              :title="autoCultHint">🧘</button>
      <div v-if="time.speed !== 0" class="tick-track" title="下一跳倒计时">
        <div class="tick-fill" :key="tickKey"></div>
      </div>
    </div>

    <!-- 资源（紧凑） -->
    <div class="res-row">
      <div class="res"><span class="dot yue"></span>{{ player.yuehua }}</div>
      <div class="res"><span class="dot ling"></span>{{ player.lingshi }}</div>
      <div class="res"><span class="dot sheng"></span>{{ player.reputation }}</div>
      <div class="ap" :title="apHint">行动力 {{ player.ap }}/{{ player.maxAp }}</div>
    </div>

    <!-- V3.4（T-004）：当前主线目标常驻提示条 -->
    <div v-if="mainHint" class="main-hint" :title="mainHint.title" @click="$emit('page', 'quest')">
      <span class="main-hint-label">主线</span>
      <span class="main-hint-text">{{ mainHint.text }}</span>
    </div>

    <!-- 操作按钮（V3.6：日志/历史并入底栏「纪事」，此处让出「玄鉴」铜镜入口） -->
    <div class="ctrl">
      <button @click="$emit('page', 'mirror')" title="玄鉴铜镜：请法 / 修裂痕 / 凝符种">玄鉴</button>
      <button @click="$emit('page', 'log')" title="玄鉴纪事：所历之事，按类着色">纪事</button>
      <!-- V3.22（A0-2）：本地槽位存档面板（此前只有手动复制存档码一条路） -->
      <button @click="openSavePanel" title="本地存档：三档手动 + 自动档；亦在此复制云存档码">存档</button>
      <button @click="restore" title="输入云存档码跨设备恢复">恢复</button>
    </div>
  </header>
</template>

<script setup lang="ts">
import { usePlayerStore, actionPointsOf } from '../stores/player';
import { useTimeStore } from '../stores/time';
import { useQuestStore } from '../stores/quest';
import { importSaveCode } from '../engine/save';
// V3.22（A0）：存档快照唯一出入口——恢复不再在本组件里手写 $patch 流程
import { applySnapshot } from '../engine/snapshot';
import { eraOf, ERAS } from '../data/world_events';

const player = usePlayerStore();

// V3.25（1.5 · C1）：余寿条——剩余寿元由境界派生；金丹以上为 Infinity（寿与天齐）⇒ 只显示文字
const lifeFinite = computed(() => isFinite(player.lifespanLeft()));
const lifeLeftText = computed(() => (lifeFinite.value ? `${Math.floor(player.lifespanLeft())} 年` : '寿与天齐'));
const lifeWarn = computed(() => lifeFinite.value && player.lifespanRatio() < 0.2);
const time = useTimeStore();
const quest = useQuestStore();

// V3.1（需求4.4）：时代纪年显示
import { computed } from 'vue';
const eraName = computed(() => eraOf(time.year).name);
const eraDesc = computed(() => {
  const e = eraOf(time.year);
  return `${e.era}·${e.span}：${e.desc}`;
});

/** V3.7：行动力提示——每季度恢复一次 */
const apHint = computed(() =>
  `行动力每季度恢复一次（本境每季 +${actionPointsOf(player.realm).quarter}，上限 ${player.maxAp}）。${time.breakthroughDay.ok ? `${time.breakthroughDay.festival}为突破吉季。` : ''}`);

// ===== V3.9：推演状态与自动修炼开关 =====
/** 跳动进度条的重启键：每推进一步（季/年）换 key，CSS 动画即重新走一遍 */
const tickKey = computed(() => `${time.speed}-${time.year}-${time.season}`);

// ===== V3.22（A4-2/A4-3）：档速三档 + 季色呼吸 =====
/** 档速档位（毫秒/跳）：慢 2s / 中 1s / 快 0.4s */
const TIERS = [2000, 1000, 400];
const TIER_CN: Record<number, string> = { 2000: '慢', 1000: '中', 400: '快' };

const tierLabel = computed(() => TIER_CN[time.tickMs] || `${time.tickMs}ms`);
const tierShort = computed(() => TIER_CN[time.tickMs] || '速');

function cycleTier() {
  const i = TIERS.indexOf(time.tickMs);
  const next = TIERS[(i + 1) % TIERS.length];
  time.setTickMs(next);
}

/** 四季色调（与 styles.css 的 --season-* 同源）：推演中顶栏泛本季色，让"时间在走"看得见 */
const SEASON_TONES = ['var(--season-spring)', 'var(--season-summer)', 'var(--season-autumn)', 'var(--season-winter)'];
const flowStyle = computed(() => ({
  '--tick-ms': `${time.tickMs}ms`,
  '--season-tone': SEASON_TONES[time.season] || SEASON_TONES[0],
}));

const autoCultHint = computed(() => {
  const on = player.autoCultivateOn !== false;
  return `推演期间自动修炼：${on ? '开' : '关'}（每季耗用当季恢复的 ${actionPointsOf(player.realm).quarter} 点行动力换取修为）`;
});

function toggleAutoCultivate() {
  player.autoCultivateOn = player.autoCultivateOn === false;
  (window as any).__APP__?.showToast?.(
    `推演期自动修炼已${player.autoCultivateOn ? '开启' : '关闭'}（${player.autoCultivateOn ? `每季自动耗行动力修炼` : '行动力将留存待你亲自使用'}）`);
}

// V3.4（T-004）：当前主线目标（任务名 + 当前步骤）
const mainHint = computed(() => {
  const line = quest.mainLine;
  if (!line) return null;
  const step = line.quest.steps[line.stepIdx];
  const stepDesc = step ? step.desc : '';
  return {
    text: stepDesc ? `${line.quest.name} · ${stepDesc}` : line.quest.name,
    title: `${line.quest.name}\n${stepDesc || ''}`,
  };
});

defineEmits<{ (e: 'page', p: string): void }>();

/** V3.22（A0-2）：打开本地槽位存档面板（由 App 统一挂载与入模态栈） */
function openSavePanel() {
  (window as any).__APP__?.openSaveSlots?.();
}

/**
 * V3.0 云存档码：导入恢复。
 * V3.22（A0）：恢复逻辑收敛到 `applySnapshot()`——它负责逐键替换（不再 `$patch`）、
 *   历法同步、NPC 世界重建、世界状态与顺延队列恢复，并如实告知旧档兜底口径。
 *   （导出侧同理：`captureSnapshot()` 是唯一打包点，入口在存档面板的「复制云存档码」。）
 */
function restore() {
  const app = (window as any).__APP__;
  app?.showPrompt?.('恢复存档', '输入云存档码（XJ1.开头，跨设备通用）：', (code: string) => {
    if (!code || !code.trim()) return;
    const snap = importSaveCode(code);
    if (!snap) {
      app?.showModal?.('恢复失败', '存档码无效（校验失败或格式错误）。请确认完整复制。');
      return;
    }
    const r = applySnapshot(snap);
    if (!r.ok) {
      app?.showModal?.('恢复失败', r.msg);
      return;
    }
    player.addLog(`云存档恢复：${player.name}（第${time.year}年，${player.realmDisplay}）`, 'system');
    app?.showModal?.('恢复成功', `${r.msg}\n跨设备云存档完成。`);
  }, 'XJ1.……', '恢复');
}
</script>
