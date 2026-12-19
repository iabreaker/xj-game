/**
 * npc_origins.ts — 程序生成 NPC 的**出身模板**（V3.28 · 阶段 D / D4 · 用户意见 1.9）
 *
 * 需求原文：「基于小说背景**架空**，人物最好**无背景**」。
 * 实施前实证：世界里的动态人物只有一种（`engine/npc_ai.ts::yearlyWandererArrival` 硬编码的"过路散修"），
 *   道途两选一、背景一律同一句话 ⇒ "自生自灭的世界"实际只有一张脸。
 *
 * 本表把生成**数据化**，并遵守三条纪律：
 *   1. **不编造 id**：`daos` 取自 `data/daotong.ts::ALL_DAO`，`locations` 取自 `data/scenes.ts`；
 *      `check:track` [7] 段会逐条校验（悬空 id 当场抓出）。
 *   2. **背景可为空**：`descMode: 'none'` 是**默认且正当**的取值——"无背景"正是需求本身，
 *      不是数据缺失（这些人物由年度目标驱动，而非剧本）。
 *   3. **不用李家字辈**：姓名一律 `randomSurname()` + `randomName()`；李家字辈属轨道 A 的命名法。
 *
 * ⚠ 本模块为**纯数据 + 纯函数**，零 store 依赖（与 `engine/track.ts` 同纪律）。
 */

/**
 * ⚠ 性格池**必须**取自 `Personality` 联合类型——用类型而非运行时断言来挡非法值：
 * 初版手写 `'爽直'/'多疑'/'沉默'` 这类"看着合理"的词，实际不在合法枚举里，
 * 直到 `vue-tsc` 报 `Type 'string' is not assignable to type 'Personality'` 才暴露。
 */
import type { Personality } from '@/data/npcs';

export interface DynOrigin {
  id: string;
  /** 显示名（日志/图鉴用） */
  name: string;
  /** `NPC.gen`（族别/身份大类，UI 角标） */
  gen: string;
  /** `NPC.role`（一句话身份） */
  role: string;
  /** 家世（展示层："家世：游方"之类） */
  house: string;
  /** 可选道途（**必须是 `ALL_DAO` 中的真实 id**） */
  daos: string[];
  /** 境界分布（权重）——沿用既有口径：低境为主、少量高境入局 */
  realmWeights: { realm: number; weight: number }[];
  /** 落脚处（**必须是真实场景 id**） */
  locations: string[];
  /** 背景模式：'none' = 无背景（正当取值）；'brief' = 一句话 */
  descMode: 'none' | 'brief';
  descBrief?: string[];
  personalityPool: Personality[];
}

export const DYN_ORIGINS: DynOrigin[] = [
  {
    id: 'dyn_wanderer',
    name: '游方散修',
    gen: '散修', role: '过路散修', house: '游方',
    daos: ['taiyin', 'lushui'],
    realmWeights: [{ realm: 1, weight: 3 }, { realm: 7, weight: 1 }],
    locations: ['dali_shan_foot', 'anli_county'],
    descMode: 'none',                       // 无背景——"自远方来"已在其身份里
    personalityPool: ['温和', '忠厚', '刚直', '狡黠'],
  },
  {
    id: 'dyn_alchemist',
    name: '游方丹师',
    gen: '散修', role: '背药篓的丹师', house: '游方',
    daos: ['lushui', 'taiyin'],
    realmWeights: [{ realm: 1, weight: 3 }, { realm: 7, weight: 1 }],
    locations: ['anli_county', 'xiuyue_zong'],
    descMode: 'brief',
    descBrief: ['背篓里是晒干的药，身上一股子苦味。'],
    personalityPool: ['温和', '狡黠', '忠厚'],
  },
  {
    id: 'dyn_blade',
    name: '江湖游侠',
    gen: '散修', role: '佩刀的散修', house: '游方',
    daos: ['duijin', 'taiyin'],
    realmWeights: [{ realm: 1, weight: 3 }, { realm: 7, weight: 1 }],
    locations: ['dali_shan_foot', 'tangjin_men'],
    descMode: 'none',
    personalityPool: ['刚直', '孤傲', '果决'],
  },
  {
    id: 'dyn_declined',
    name: '破落族裔',
    gen: '散修', role: '旧族旁支', house: '寒门',
    daos: ['lushui', 'hanqi'],
    realmWeights: [{ realm: 1, weight: 4 }, { realm: 7, weight: 1 }],
    locations: ['meichishan_dongfu', 'anli_county'],
    descMode: 'brief',
    descBrief: ['衣料是好料子，只是洗得发白了。'],
    personalityPool: ['忠厚', '温和', '狡黠'],
  },
];

/** 按权重取一档（rng 可注入以便门禁确定性复现） */
function pickWeighted<T>(items: T[], weightOf: (t: T) => number, rng: () => number): T {
  const total = items.reduce((s, t) => s + weightOf(t), 0);
  let r = rng() * total;
  for (const t of items) {
    r -= weightOf(t);
    if (r <= 0) return t;
  }
  return items[items.length - 1];
}

export function pickDynOrigin(rng: () => number = Math.random): DynOrigin {
  return DYN_ORIGINS[Math.min(DYN_ORIGINS.length - 1, Math.floor(rng() * DYN_ORIGINS.length))];
}

/** 该模板的境界掷点（按 `realmWeights`） */
export function rollDynRealm(o: DynOrigin, rng: () => number = Math.random): number {
  return pickWeighted(o.realmWeights, w => w.weight, rng).realm;
}

/** 该模板的道途掷点 */
export function rollDynDao(o: DynOrigin, rng: () => number = Math.random): string {
  return o.daos[Math.min(o.daos.length - 1, Math.floor(rng() * o.daos.length))];
}

/** 该模板的落脚处掷点 */
export function rollDynLocation(o: DynOrigin, rng: () => number = Math.random): string {
  return o.locations[Math.min(o.locations.length - 1, Math.floor(rng() * o.locations.length))];
}

/**
 * 该模板的背景文案：**允许为空串**。
 * 「无背景」是需求的正面要求（人物由目标驱动、由玩家相处定义），故此处不做兜底填充。
 */
export function rollDynDesc(o: DynOrigin, rng: () => number = Math.random): string {
  if (o.descMode === 'none' || !o.descBrief?.length) return '';
  return o.descBrief[Math.min(o.descBrief.length - 1, Math.floor(rng() * o.descBrief.length))];
}

/** 该模板的性格 */
export function rollDynPersonality(o: DynOrigin, rng: () => number = Math.random): Personality {
  const pool = o.personalityPool;
  return pool[Math.min(pool.length - 1, Math.floor(rng() * pool.length))];
}
