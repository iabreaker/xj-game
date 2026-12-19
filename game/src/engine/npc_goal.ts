/**
 * npc_goal.ts — NPC 年度目标（轻量效用系统）（V3.16 · NPC-33）
 *
 * 问题（分析报告 P2-4）：NPC 的行为是**无目的的随机**——每年掷移动、掷突破、掷交互，
 * 谁也看不出"这个人今年想干什么"。孤傲者与忠厚者的行为分布几乎一样。
 *
 * 设计：**不做行为树/状态机框架**（与项目规模不匹配，见任务清单 §十），只做一次轻量的
 * 年度效用选择——每个 NPC 每年挑一个目标，目标再去调制既有的三件事：
 *   · **移动倾向**（`npcMove` 的移动概率）
 *   · **突破意愿**（`yearlyCultivate` 的破境率）
 *   · **交互偏好**（`yearlyAutoInteract` 的交互类型权重）
 *
 * 权重口径 = f(境界差（离本命上限多远）, 年龄/寿元比, 性格, 丹药储备, 有无道侣)——
 * 全部为**纯函数**，便于用固定随机源复现与断言（"孤傲者访友权重显著低于忠厚者"）。
 */
import type { Personality } from '@/data/npcs';

export type NpcGoal = 'cultivate' | 'marry' | 'seek_pill' | 'visit' | 'seclude';

export const NPC_GOALS: NpcGoal[] = ['cultivate', 'marry', 'seek_pill', 'visit', 'seclude'];

/** 目标的人话说法（纪事/调试展示用） */
export const GOAL_LABEL: Record<NpcGoal, string> = {
  cultivate: '潜心修炼',
  marry: '谋求婚配',
  seek_pill: '四处寻丹',
  visit: '访友论道',
  seclude: '避世不出',
};

export interface GoalContext {
  /** 当前大境 */
  realm: number;
  /** 年龄 */
  age: number;
  /** 寿元（Infinity 表示长生） */
  life: number;
  /** 是否已至本命上限（`realmCap`） */
  capped: boolean;
  talent: number;
  personality: Personality | string;
  /** 丹药储备 */
  pills: number;
  hasSpouse: boolean;
}

/** 性格 → 目标权重（唯一需要评审的一张表：改这里等于改"人物的性子"） */
export const PERSONALITY_GOALS: Record<string, Partial<Record<NpcGoal, number>>> = {
  '刚直': { cultivate: 1.4, seek_pill: 0.8, visit: 0.9, seclude: 0.6 },
  '温和': { cultivate: 1.0, marry: 1.2, visit: 1.3, seclude: 0.9 },
  '果决': { cultivate: 1.4, seek_pill: 1.2, visit: 0.7, seclude: 0.7 },
  '狡黠': { cultivate: 0.9, seek_pill: 1.6, visit: 1.0, seclude: 0.8 },
  // 孤傲：极少访友、常避世（本任务验收的锚点）
  '孤傲': { cultivate: 1.5, marry: 0.5, seek_pill: 0.8, visit: 0.35, seclude: 1.9 },
  // 忠厚：最爱串门、肯成家（与孤傲形成可测差异）
  '忠厚': { cultivate: 1.0, marry: 1.3, seek_pill: 0.9, visit: 1.8, seclude: 0.5 },
};

/** 目标 → 移动倾向（`npcMove` 里的移动概率） */
export const GOAL_MOVE_CHANCE: Record<NpcGoal, number> = {
  cultivate: 0.12,   // 闭关在即，懒得动
  marry: 0.45,       // 四处相看
  seek_pill: 0.35,   // 跑药摊
  visit: 0.75,       // 串门子
  seclude: 0,        // 避世不出——这一年哪儿也不去
};

/** 目标 → 破境意愿系数（`yearlyCultivate` 的成算乘区） */
export const GOAL_BREAKTHROUGH_FACTOR: Record<NpcGoal, number> = {
  cultivate: 1.15,   // 专志成事
  marry: 1.0,
  seek_pill: 0.95,
  visit: 0.9,
  seclude: 0.6,      // 心不在此，不争这一关
};

/** 目标 → 自动交互类型权重（`yearlyAutoInteract`；0 表示退出社交） */
export const GOAL_INTERACT_WEIGHTS: Record<NpcGoal, Record<string, number>> = {
  cultivate: { 论道: 1.4, 交易: 0.8, 切磋: 0.8, 结怨: 0.7 },
  marry: { 论道: 1.0, 交易: 1.0, 切磋: 1.2, 结怨: 0.3 },
  seek_pill: { 论道: 0.9, 交易: 2.0, 切磋: 0.8, 结怨: 0.7 },
  visit: { 论道: 2.0, 交易: 1.0, 切磋: 1.8, 结怨: 0.5 },
  seclude: { 论道: 0, 交易: 0, 切磋: 0, 结怨: 0 },
};

/** 计算年度目标权重（纯函数，便于断言与调参） */
export function goalWeights(c: GoalContext): Record<NpcGoal, number> {
  const w: Record<NpcGoal, number> = { cultivate: 1, marry: 1, seek_pill: 1, visit: 1, seclude: 0.5 };

  // ① 境界差：还差得远则专心修炼；已至本命之极则修无可修，转向避世/访友
  if (c.capped) { w.cultivate *= 0.3; w.seclude *= 1.6; w.visit *= 1.3; }
  else { w.cultivate *= 1.8; }

  // ② 年龄 / 寿元比：暮年避世，少年访友成家
  const life = Number.isFinite(c.life) && c.life > 0 ? c.life : 0;
  const ratio = life > 0 ? c.age / life : 0;
  if (ratio > 0.7) { w.seclude *= 2.2; w.visit *= 1.5; w.cultivate *= 0.5; w.seek_pill *= 0.6; }
  else if (ratio > 0 && ratio < 0.3) { w.visit *= 1.4; w.marry *= 1.4; }

  // ③ 性格（差异的主来源）
  const p = PERSONALITY_GOALS[c.personality] || {};
  for (const g of NPC_GOALS) if (p[g] !== undefined) w[g] *= p[g]!;

  // ④ 资源：丹药见底才急着寻丹
  if (c.pills < 2) w.seek_pill *= 2.2; else w.seek_pill *= 0.5;

  // ⑤ 已有道侣者不会再"谋求婚配"
  if (c.hasSpouse) w.marry = 0;

  return w;
}

/** 按权重掷一个年度目标（`rnd` 可注入，便于可复现测试） */
export function rollGoal(c: GoalContext, rnd: () => number = Math.random): NpcGoal {
  const w = goalWeights(c);
  const total = NPC_GOALS.reduce((s, g) => s + Math.max(0, w[g]), 0);
  if (total <= 0) return 'cultivate';
  let r = rnd() * total;
  for (const g of NPC_GOALS) {
    r -= Math.max(0, w[g]);
    if (r <= 0) return g;
  }
  return NPC_GOALS[NPC_GOALS.length - 1];
}

/** 该目标下的移动概率 */
export function goalMoveChance(goal: NpcGoal | undefined): number {
  return goal ? GOAL_MOVE_CHANCE[goal] : 0.3;   // 无目标（旧档/未掷）回落原口径 30%
}

/** 该目标下的破境意愿系数 */
export function goalBreakthroughFactor(goal: NpcGoal | undefined): number {
  return goal ? GOAL_BREAKTHROUGH_FACTOR[goal] : 1;
}

/** 该目标下的某类交互权重 */
export function goalInteractWeight(goal: NpcGoal | undefined, kind: string): number {
  if (!goal) return 1;
  return GOAL_INTERACT_WEIGHTS[goal][kind] ?? 1;
}

/**
 * 行为分布统计（供 check:autoflow / 调试面板输出）。
 * 验收口径靠它落地：不同性格的分布必须可测出差异。
 */
export function goalDistribution(entries: { personality: string; goal: NpcGoal }[]): Record<string, Record<string, number>> {
  const out: Record<string, Record<string, number>> = {};
  for (const e of entries) {
    const row = (out[e.personality] = out[e.personality] || {});
    row[e.goal] = (row[e.goal] || 0) + 1;
    row.__total = (row.__total || 0) + 1;
  }
  return out;
}
