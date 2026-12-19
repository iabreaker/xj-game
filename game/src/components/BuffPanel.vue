<script setup lang="ts">
/**
 * BuffPanel.vue — 加成台（V3.25 · TASK-11 阶段 C / 用户意见 1.5 · C2）
 *
 * 需求原文：「**手动加成**分散六处，玩家要在 4 个面板间找」。
 * 本组件**只做汇聚**——一处列清六类加成的当前值、来源与是否生效，**不新增任何机制**：
 *   ① 月华灌顶（`moonBath`）② 破境丹（背包中 `effect.type==='breakthrough'`）
 *   ③ 吉季（夏至/冬至，`time.breakthroughDay`）④ 灵地（`world.getCultBonus`）
 *   ⑤ 地利（T9 `player.diliAt` / `diliLabel`）⑥ 参紫破槛（T7 `canziMultiplier`）
 *
 * 顶部另设「身有余数」四栏（修为 / 境界 / 寿元 / 伤势）——这是 1.5 要求的**数据化可见**，
 * 与 `TopBar` 的余寿条同源（都取 `player.lifespanRatio()`），不另立口径。
 */
import { computed } from 'vue';
import { usePlayerStore } from '../stores/player';
import { useWorldStore } from '../stores/world';
import { useTimeStore } from '../stores/time';
import { getItem } from '../data/items';
import { realmOf } from '../data/realms';
import { getScene } from '../data/scenes';
import { canziMultiplier, CANZI } from '../engine/cultivation';

const player = usePlayerStore();
const world = useWorldStore();
const time = useTimeStore();

/** ① 月华灌顶：消耗月华换取修为（口径见 engine/cultivation.moonBath） */
const moonBathCost = 10;
const moonBathOk = computed(() => player.yuehua >= moonBathCost);

/** ② 破境丹：背包中可用的破境丹枚数（每枚 +7%，见 player._consumeBreakthroughDans） */
const breakDans = computed(() =>
  player.inventory
    .filter(it => getItem(it.itemId)?.effect?.type === 'breakthrough')
    .reduce((n, it) => n + (it.count || 0), 0));

/** ③ 吉季 */
const festival = computed(() => time.breakthroughDay);

/** ④ 灵地（当前场景对本道的修炼加成） */
const landBonus = computed(() => world.getCultBonus(player.dao || ''));

/** ⑤ 地利（意象契合，T9） */
const dili = computed(() => player.diliAt());

/** ⑥ 参紫破槛（T7；仅紫府后期起生效） */
const canzi = computed(() => canziMultiplier(player.realm, player.minor, player.canziEase || 0));
const canziActive = computed(() => player.realm >= 9 && canzi.value < 1);

/** 身有余数：四栏 */
const realmText = computed(() => `${realmOf(player.realm).name}${player.realm >= 9 && player.realm <= 10 ? `·${player.minor + 1}境` : ''}`);
const lifeText = computed(() => {
  const left = player.lifespanLeft();
  return isFinite(left) ? `${Math.floor(left)} 年` : '寿与天齐';
});
const lifeWarn = computed(() => isFinite(player.lifespanLeft()) && player.lifespanRatio() < 0.2);

/** 疗伤代价（月华）：湖中之月养伤——玩家侧唯一主动恢复入口（T9 地利/月华体系同源） */
const healCost = 200;
function doHeal() {
  if (player.yuehua < healCost) return;
  player.yuehua -= healCost;          // 月华无 spend 封装（既有各处以 `this.yuehua -= n` 扣除）
  if (!player.healInjury(1)) {
    // 已无伤（并发点击等）→ 退回代价，不给玩家白亏
    player.gainYuehua(healCost);
  }
}

const rows = computed(() => [
  {
    id: 'moonbath', name: '月华灌顶', ok: moonBathOk.value,
    effect: '修炼速度大幅提升（消耗月华）',
    src: moonBathOk.value ? `月华 ${player.yuehua} ≥ ${moonBathCost}，可用` : `月华不足（需 ${moonBathCost}，现 ${player.yuehua}）`,
  },
  {
    id: 'dans', name: '破境丹', ok: breakDans.value > 0,
    effect: `小境突破成算 +${breakDans.value * 7}%`,
    src: breakDans.value > 0 ? `背包 ${breakDans.value} 枚` : '无存丹',
  },
  {
    id: 'festival', name: '吉季', ok: !!festival.value.ok,
    effect: `突破成算 +${Math.round((festival.value.bonus || 0) * 100)}%`,
    src: festival.value.ok ? `${festival.value.festival}（本季相宜）` : '非吉季（夏至/冬至为宜）',
  },
  {
    id: 'land', name: '灵地', ok: landBonus.value > 0,
    effect: `修炼速度 +${Math.round(landBonus.value * 100)}%`,
    src: landBonus.value > 0 ? `${getScene(world.currentScene)?.name || '此地'}与本道相宜` : '此地于本道无宜',
  },
  {
    id: 'dili', name: '地利（意象）', ok: dili.value.bonus > 0,
    effect: `求金成算 +${Math.round(dili.value.bonus * 100)}%`,
    src: player.diliLabel(),
  },
  {
    id: 'canzi', name: '参紫破槛', ok: !canziActive.value,
    effect: canziActive.value ? `修炼效率 ×${canzi.value.toFixed(2)}` : '未入参紫仙槛',
    src: canziActive.value
      ? `破槛 ${player.canziEase || 0}/${CANZI.MAX_EASE}（每层 +20%，至 95%）`
      : '三道神通以下不受此限',
  },
]);
</script>

<template>
  <div class="buff-panel">
    <h3>身有余数</h3>
    <div class="four">
      <div class="cell"><span class="k">修为</span><span class="v">{{ Math.floor(player.xw) }}</span></div>
      <div class="cell"><span class="k">境界</span><span class="v">{{ realmText }}</span></div>
      <div class="cell" :class="{ warn: lifeWarn }"><span class="k">余寿</span><span class="v">{{ lifeText }}</span></div>
      <div class="cell" :class="{ warn: player.injuryLevel() >= 2 }">
        <span class="k">伤势</span><span class="v">{{ player.injuryLabel() }}</span>
      </div>
    </div>

    <h3>加成台<span class="hint">—— 六类加成一处置清，无需逐面板翻找</span></h3>
    <div class="rows">
      <div v-for="r in rows" :key="r.id" class="row" :class="{ on: r.ok }">
        <span class="dot">{{ r.ok ? '✓' : '○' }}</span>
        <span class="name">{{ r.name }}</span>
        <span class="eff">{{ r.effect }}</span>
        <span class="src">{{ r.src }}</span>
      </div>
    </div>
    <div v-if="player.injuryLevel() > 0" class="tip">
      伤中修行：效率 ×{{ player.injuryCultFactor().toFixed(2) }}，战斗上限 ×{{ player.injuryHpCapFactor().toFixed(2) }}
      —— 轻伤/重伤逐年自愈，<b>道伤须丹药</b>。
      <button class="heal-btn" :disabled="player.yuehua < healCost" @click="doHeal">
        以月华养伤（耗月华 {{ healCost }} ⇒ 伤势降一级）
      </button>
    </div>
  </div>
</template>

<style scoped>
.buff-panel { margin-bottom: 10px; }
.buff-panel h3 { margin: 8px 0 6px; font-size: .95em; color: var(--gold); }
.buff-panel h3 .hint { margin-left: 6px; font-size: .78em; font-weight: 400; color: var(--ink-dim); }
.four { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; }
.cell { background: var(--panel); border: 1px solid var(--border); border-radius: 8px; padding: 6px 8px; display: flex; flex-direction: column; gap: 2px; }
.cell .k { font-size: .75em; color: var(--ink-dim); }
.cell .v { font-size: .95em; color: var(--ink); }
.cell.warn { border-color: var(--danger, #a33); }
.cell.warn .v { color: var(--danger, #a33); }
.rows { display: flex; flex-direction: column; gap: 4px; }
.row { display: grid; grid-template-columns: 18px 92px 1fr 1.2fr; align-items: baseline; gap: 6px; font-size: .84em; line-height: 1.6; padding: 3px 6px; border-radius: 6px; background: var(--panel); }
.row.on { border-left: 2px solid var(--accent2); }
.row .dot { color: var(--ink-dim); }
.row.on .dot { color: var(--accent2); }
.row .name { color: var(--ink); }
.row .eff { color: var(--accent2); }
.row .src { color: var(--ink-dim); font-size: .95em; }
.tip { margin-top: 6px; font-size: .8em; color: var(--ink-dim); line-height: 1.6; }
.heal-btn { display: block; margin-top: 4px; font-size: .95em; }
@media (max-width: 640px) {
  .four { grid-template-columns: repeat(2, 1fr); }
  .row { grid-template-columns: 18px 80px 1fr; }
  .row .src { grid-column: 2 / -1; }
}
</style>
