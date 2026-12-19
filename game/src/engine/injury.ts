/**
 * injury.ts — 伤势数据化（V3.25 · TASK-11 阶段 C / 用户意见 1.5）
 *
 * 需求原文：「境界变化/寿命/受伤状态**数据化**」。
 * 现状（实施前实证）：**零基建**——`PlayerState` 里只有 `daoScar?: boolean`（破境反噬留下的布尔标记），
 *   战斗 HP 只活在 `CombatState`（战斗结束即丢弃），无伤势等级、无治疗/恢复链路。
 *
 * 本模块给出唯一口径：
 *   · 等级 0..3（无 / 轻伤 / 重伤 / 道伤），**降修炼效率**（`injuredCultFactor`，由 `cultSpeed` 消费）
 *     并**降战斗上限**（`injuredHpCapFactor`，由战斗开场 HP 上限消费）；
 *   · 写入只经 `inflict()`（外伤来源：战斗败北 / 破境反噬 / 阴司追索），**取更重者、不覆盖为更轻**；
 *   · 恢复只经 `heal()`（丹石/月华）与 `yearlyRecover()`（随年自然减轻一级），**道伤不自然痊愈**。
 *
 * 依据：【A】原著「道伤」久治不愈（迟尉、杨判一路皆有）；【C】等级与数值为项目实现。
 * ⚠ 本模块为**纯函数层**，不依赖 store（store 侧的薄封装见 `player.ts`）。
 */

export interface Injury {
  /** 0 无 · 1 轻伤 · 2 重伤 · 3 道伤 */
  level: number;
  /** 受伤年份（历法年；用于 UI 展示"负伤 N 年"与自然恢复节奏） */
  since: number;
  /** 来源文案（"斗法败北"/"破境反噬"/"阴司追索"） */
  cause: string;
}

export interface InjuryTier {
  level: number;
  name: string;
  /** 修炼效率乘数（进 cultSpeed） */
  cultFactor: number;
  /** 战斗 HP 上限乘数（进战斗开场） */
  hpFactor: number;
  desc: string;
}

export const INJURY_TIERS: InjuryTier[] = [
  { level: 0, name: '无伤', cultFactor: 1.00, hpFactor: 1.00, desc: '气机顺畅，无碍修行。' },
  { level: 1, name: '轻伤', cultFactor: 0.85, hpFactor: 0.90, desc: '经脉微损——修炼稍缓，斗法少一分底气。' },
  { level: 2, name: '重伤', cultFactor: 0.60, hpFactor: 0.70, desc: '脏腑受创——修炼大打折扣，再战易伤及根本。' },
  { level: 3, name: '道伤', cultFactor: 0.40, hpFactor: 0.55, desc: '道基有裂——此伤最难缠，非丹药不能移，且不会自行痊愈。' },
];

export const INJURY_MAX_LEVEL = 3;
/** 道伤：不会随年自然减轻（须丹石/机缘） */
export const INJURY_CHRONIC_LEVEL = 3;

export function tierOf(level: number): InjuryTier {
  const lv = Math.max(0, Math.min(INJURY_MAX_LEVEL, Math.floor(level || 0)));
  return INJURY_TIERS[lv];
}

export function injuryName(level: number): string {
  return tierOf(level).name;
}

/** 修炼效率乘数（无伤为 1） */
export function injuredCultFactor(level: number): number {
  return tierOf(level).cultFactor;
}

/** 战斗 HP 上限乘数（无伤为 1） */
export function injuredHpCapFactor(level: number): number {
  return tierOf(level).hpFactor;
}

/**
 * 施加伤势（唯一写入口径）。
 * **取更重者**：已成道伤者不会被"轻伤"稀释；同级别时更新来源与年份（最近一次负伤更贴近玩家认知）。
 */
export function inflict(current: Injury | undefined, level: number, cause: string, year: number): Injury {
  const next = Math.max(0, Math.min(INJURY_MAX_LEVEL, Math.floor(level)));
  if (!current) return { level: next, since: year, cause };
  if (next > current.level) return { level: next, since: year, cause };
  if (next === current.level) return { level: current.level, since: year, cause };
  return { ...current };   // 更轻 → 保持原样（不得被轻伤覆盖）
}

/** 治疗（丹药/月华/机缘）：降 `levels` 级，降到 0 即愈 */
export function heal(current: Injury | undefined, levels: number): Injury | undefined {
  if (!current) return undefined;
  const next = current.level - Math.max(1, Math.floor(levels));
  if (next <= 0) return undefined;   // 痊愈：字段清空
  return { ...current, level: next };
}

/**
 * 年度自然恢复：每年降一级，**道伤（3）不自然痊愈**。
 * @returns 新伤势（undefined = 已愈）
 */
export function yearlyRecover(current: Injury | undefined): Injury | undefined {
  if (!current) return undefined;
  if (current.level >= INJURY_CHRONIC_LEVEL) return { ...current };
  return heal(current, 1);
}

/** 伤情文案（面板/纪事共用，避免两处措辞漂移） */
export function injuryLabel(injury: Injury | undefined, year: number): string {
  if (!injury || injury.level <= 0) return '无伤';
  const t = tierOf(injury.level);
  const years = Math.max(0, year - (injury.since || year));
  return `${t.name}${injury.cause ? `（${injury.cause}）` : ''}${years > 0 ? ` · 已 ${years} 年` : ''}`;
}
