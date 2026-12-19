/**
 * engine/cultivation.ts — 修炼引擎
 * 计算修炼速度、突破判定、修炼途径分支
 */
import type { PlayerState } from '@/stores/types';
import { realmOf, CULT_GATES, nextRealm } from '@/data/realms';
import { usePlayerStore } from '@/stores/player';
import { useWorldStore } from '@/stores/world';
// V3.25（1.5）：伤势对修炼效率的影响（唯一口径在 engine/injury.ts）
import { injuredCultFactor } from '@/engine/injury';
import { useTimeStore } from '@/stores/time';
// V3.22（P0-③）：月圆夜望月湖修炼的判定需读场景子场景表
import { getScene } from '@/data/scenes';
import { notifyQuest } from '@/engine/quest_hooks';
import { getGongfa } from '@/data/gongfa';

// 白毫对应的修炼速度
const TALENT_SPEED: Record<number, number> = { 0: 2, 1: 3, 2: 6, 3: 10, 4: 16 };
// 道慧对应的修炼速度
const DAOHUI_SPEED: Record<number, number> = { 0: 1, 1: 1.5, 2: 2, 3: 3, 4: 4 };
// 命数对应的修炼速度
const MINGSHU_SPEED: Record<string, (lv: number) => number> = {
  lue: (lv) => lv < 9 ? 0.25 : 0,
  po: (lv) => lv < 9 ? 0.50 : 0.25,
  man: (lv) => lv < 10 ? 0.50 : 0,
  guo: (lv) => lv < 11 ? 1.00 : 0,
};

// 基础修炼速度（每年修为值）
/**
 * V3.17（T7）：参紫仙槛 —— **软卡关**（用户裁决 2026-09-23）
 *
 * 原著（A 级）：「紫府一旦练就三道神通，升阳府便趋于稳定，第四道神通尤为难炼，
 *   卡个百年都是寻常事，仙道称为参紫仙槛。」「参紫辄度」是被道贺的天赋。
 *
 * 游戏化口径（软卡关，不硬锁）：证第三道后冲第四道起，修炼效率按 PENALTY 折算；
 *   `canziEase` 每集齐一层破槛条件（丹药/灵地参悟/真君指点/机缘）回补 EASE_STEP，
 *   至 MAX_EASE 层时几乎恢复常速（对应原著「参紫辄度」的天才体验）。
 *   数值含义：0 层时第四/五道耗时约 ×2.9。
 */
export const CANZI = {
  PENALTY: 0.35,          // 仙槛期效率基数
  EASE_STEP: 0.20,        // 每层破槛回补
  MAX_EASE: 3,            // 破槛层数上限（0.35 → 0.95）
  FROM_MINOR: 2,          // 小境下标 2 = 已证三道，冲第四道起生效
} as const;

/** 参紫仙槛期效率倍率（供 UI 与门禁复用，避免两处写死） */
export function canziMultiplier(realm: number, minor: number, canziEase = 0): number {
  if (realm !== 9 || minor < CANZI.FROM_MINOR) return 1;
  const ease = Math.max(0, Math.min(CANZI.MAX_EASE, canziEase));
  return Math.min(0.95, CANZI.PENALTY + CANZI.EASE_STEP * ease);
}

export function cultSpeed(player: PlayerState): number {
  if (player.realm === 0) return 0;  // 凡人不可修炼
  let speed = TALENT_SPEED[player.talent] || 2;
  // 符种加成
  if (player.zhong) speed *= 1.6;
  // V3.25（1.5）：**伤势降修炼效率**（无伤 ×1；道伤仅四成）——伤势数据化的消费点之二
  speed *= injuredCultFactor(player.injury?.level || 0);
  // 道慧
  speed *= (DAOHUI_SPEED[player.daohui] || 1);
  // 命数
  if (player.mingshu) {
    speed += MINGSHU_SPEED[player.mingshu]?.(player.realm) || 0;
  }
  // 月华灌顶
  speed *= (1 + Math.min(0.5, player.yuehua / 1000));
  // V2.7：主修功法速度系数（原著：功法品级决定进境——一品1.0至九品1.45）
  const gf = player.gongfa ? getGongfa(player.gongfa) : undefined;
  speed *= (gf ? gf.speed : 1.0);
  // 场景加成
  const world = useWorldStore();
  if (player.dao) {
    const bonus = world.getCultBonus(player.dao);
    speed *= (1 + bonus);
  }
  // 服气养性道特殊
  if (player.daoPath === 'fuqi') {
    speed *= 1.2;
  }
  // V3.17（T7）：参紫仙槛（紫府已证三道、冲第四道起效率陡降，可寻破槛条件回补）
  speed *= canziMultiplier(player.realm, player.minor, player.canziEase ?? 0);
  return Math.floor(speed);
}

// 道行增长速度
export function daoxingGain(player: PlayerState): number {
  if (player.realm < 1) return 0;
  const mul: Record<number, number> = { 1: 1, 7: 1, 8: 1, 9: 2, 10: 4, 11: 8, 12: 16 };
  let g = 1 + 0.25 * (player.talent + player.daohui) + (player.zhong ? 0.25 * player.talent : 0);
  g *= (mul[player.realm] || 1);
  return Math.floor(g);
}

// 突破成功率
export function breakthroughRate(player: PlayerState, targetRealm: number): number {
  const baseRate = 0.6;
  const talentBonus = player.talent * 0.05;
  const daohuiBonus = player.daohui * 0.05;
  // 道行加成
  const std: Record<number, number> = { 7: 100, 8: 500, 9: 1000, 10: 2000, 11: 10000, 12: 20000 };
  let daoxingBonus = 0;
  for (const lv of [7, 8, 9, 10, 11, 12]) {
    if (lv >= targetRealm && player.daoxing >= (std[lv] || 0)) {
      daoxingBonus = Math.min(0.9, 0.1 + 0.2 * (lv - targetRealm));
    }
  }
  // 命数加成
  let mingshuBonus = 0;
  if (player.mingshu) {
    const m: Record<string, Record<number, number>> = {
      lue: { 8: 0.10, 9: 0, 10: 0 },
      po: { 8: 0.30, 9: 0.10, 10: 0 },
      man: { 8: 1.00, 9: 0.30, 10: 0.10 },
      guo: { 8: 1.00, 9: 0.50, 10: 0.30 },
    };
    mingshuBonus = m[player.mingshu]?.[targetRealm] || 0;
  }
  return Math.min(0.95, baseRate + talentBonus + daohuiBonus + daoxingBonus + mingshuBonus);
}

// 执行修炼（一次行动）
export function cultivate(): { xw: number; daoxing: number; breakthrough: boolean } {
  const player = usePlayerStore();
  if (player.realm === 0) {
    player.addLog('凡人不可修炼，需先开窍。', 'system');
    return { xw: 0, daoxing: 0, breakthrough: false };
  }
  if (!player.spendAp(1)) return { xw: 0, daoxing: 0, breakthrough: false };

  const speed = cultSpeed(player as unknown as PlayerState);
  const dxSpeed = daoxingGain(player as unknown as PlayerState);
  // V3.22（A1-1）：小境突破统一走 `player.tryMinorBreak()`（唯一出口）。
  //   此处原有一份**内联**的门槛判定，与 `autoCultivate` 的口径分叉（后者不判）
  //   ⇒ 挂机期修为涨满而小境不动，正是用户意见 1.11 的病灶。现收敛为单一口径。
  player.gainXw(speed, { noBreak: true });
  player.gainDaoxing(dxSpeed);
  const breakthrough = player.tryMinorBreak().length > 0;

  notifyQuest('cultivate');  // V2.6：任务进度钩子
  // V3.22（P0-③）：月圆夜于望月湖修炼 → 可入「陆江仙的梦境」（隐藏支线 h_dream s2 的唯一触发源）。
  //   此前 `enter_dream` 在全项目**无任何写入者** ⇒ 该隐藏支线接取了也永远卡在第二步（配而不用）。
  {
    const w = useWorldStore();
    const inSub = !!w.currentSubScene && !!getScene('wangyue_home')?.subScenes?.some(s => s.id === w.currentSubScene);
    if (useTimeStore().isFullMoon && (w.currentScene === 'wangyue_home' || inSub)) {
      player.addLog('月华满湖，镜中似有旧影浮动……（你可循玄鉴入梦）', 'main');
      notifyQuest('enter_dream', 'luojiangxian');
    }
  }
  return { xw: speed, daoxing: dxSpeed, breakthrough };
}

// 月华灌顶（消耗月华加速）
export function moonBath(): { speed: number; cost: number } {
  const player = usePlayerStore();
  if (player.yuehua < 10) {
    player.addLog('月华不足（需10）', 'system');
    return { speed: 0, cost: 0 };
  }
  if (!player.spendAp(1)) return { speed: 0, cost: 0 };
  player.yuehua -= 10;
  const speed = cultSpeed(player as unknown as PlayerState) * 2;  // 双倍
  player.gainXw(speed);
  player.addLog(`月华灌顶：修为 +${speed}（消耗月华10）`, 'cultivate');
  return { speed, cost: 10 };
}
