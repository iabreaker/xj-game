/**
 * qiujin_methods.ts — 求金法目录（V3.18 · T3）
 *
 * 原著依据（A 级）：
 *   · 「甭管什么五行求金、虚实求金，**古代的正法统统无用**，是要实实在在地量身定做一篇」
 *     —— 求金法必须匹配本人五门结构，且随时代演进（旧法失效）。
 *   · **假求金法是政治武器**：渌水真君传迟瑞、迟尉「五行求金法」，"分明是不想两人突破成功"。
 *   · 求金法来源：真君/仙人代撰（迟步梓以 641 道仙功换指点 + 改更贴合道途的功法）、古传承
 *     （三鼓壁『通真妙诀』、『混一金丹妙法』）、自行推得。
 *
 * 用户裁决（2026-09-23）：**求金法均给鉴别手段**——任何法都可被鉴定；未鉴定只给风险警示，
 * 不得让玩家在毫不知情的情况下被坑死（E3「失败不冤枉」）。
 *
 * 纪律：`lore`（古风描述）对伪法**要写得一样堂皇**——骗局成立的前提是它看起来像真法。
 */

import type { SeatType } from './seats';

export type MethodAuth = 'genuine' | 'flawed' | 'fake';

export interface QiuJinMethod {
  id: string;
  name: string;
  /** 结构匹配度 0..1（真法 0.7~0.95 / 瑕疵 0.3~0.5 / 伪法 0） */
  fit: number;
  authenticity: MethodAuth;
  /** 适配的求金结构（'any' = 通吃） */
  forStructure: SeatType | 'any';
  /** 来源：真君代撰 / 古传承 / 仙功兑换 / 自撰 / 赠予（赠予=他人所与，可能是陷阱） */
  source: 'zhiren' | 'guchuan' | 'merit' | 'self' | 'gift';
  lore: string;
}

export const SOURCE_CN: Record<QiuJinMethod['source'], string> = {
  zhiren: '真君代撰',
  guchuan: '古传承',
  merit: '仙功兑换',
  self: '自行推得',
  gift: '他人所与',
};

export const AUTH_CN: Record<MethodAuth, string> = {
  genuine: '法意相合',
  flawed: '法意有阙',
  fake: '法意不通',
};

export const QIUJIN_METHODS: QiuJinMethod[] = [
  {
    id: 'wuxing',
    name: '五行求金法',
    fit: 0,
    authenticity: 'fake',
    forStructure: 'any',
    source: 'gift',
    lore: '以金木水火土五色神通汇作一道彩光，上应五星、下合五方，古之名法也。此法流传极广，坊间玉简多有，然则……「分明是不想两人突破成功」。',
  },
  {
    id: 'xushi',
    name: '虚实求金法残篇',
    fit: 0.35,
    authenticity: 'flawed',
    forStructure: 'any',
    source: 'guchuan',
    lore: '以虚证实、以实证虚，取「一实一虚」之数相激成金。残篇阙了后半卷，用者往往在最后一步功亏一篑。',
  },
  {
    id: 'weiyi',
    name: '魏裔求金法',
    fit: 0.70,
    authenticity: 'genuine',
    forStructure: 'any',
    source: 'zhiren',
    lore: '魏地旧族秘传，按求金者本人的五门结构逐条改定，字字落到实处——「要实实在在地量身定做一篇」。',
  },
  {
    id: 'hunyi',
    name: '混一金丹妙法',
    fit: 0.90,
    authenticity: 'genuine',
    forStructure: 'any',
    source: 'guchuan',
    lore: '古仙人避走灾劫、修立青冥之法，「持果而兼余，存位而得闰」，洋洋洒洒近千万字，依不同变化而详解。',
  },
  {
    id: 'zizhuan',
    name: '自撰求金法',
    fit: 0.65,
    authenticity: 'genuine',
    forStructure: 'any',
    source: 'self',
    lore: '闭关五载，你把自己五门神通的来路一一摊开，逐条推演它们该往哪里归一。写成的这一篇不好看，但每一句都是你自己的。',
  },
];

export function getQiuJinMethod(id: string | undefined): QiuJinMethod | undefined {
  return id ? QIUJIN_METHODS.find(m => m.id === id) : undefined;
}

/** 已持求金法的存档形态 */
export interface HeldQiuJinMethod {
  id: string;
  identified: boolean;
}

/**
 * 鉴别参数（用户裁决：均给鉴别手段；四渠道中本版落地两条，真君掌眼/仙功鉴定归 V3.19 与 T5/T6/T10 批次）
 */
export const APPRAISAL = {
  /** 道行自鉴：达到该值可完全鉴定 */
  DAOXING_FULL: 1500,
  /** 道行模糊读数区间下限：只给「隐约觉得不合」的暗示，不揭示真伪 */
  DAOXING_VAGUE: 800,
  /** 玄鉴照验：耗月华（必中） */
  MIRROR_YUEHUA: 50,
  /** 玄鉴照验要求的已修复裂痕数（镜面越完整，照得越清） */
  MIRROR_MIN_CRACKS: 3,
  /** V3.19（T10）：仙功鉴定——消耗仙功，必中（比道行自鉴贵，但不受道行限制） */
  MERIT_XIANGONG: 50,
} as const;

/** 求金法对成功率的加成（已鉴定按真实 fit；未鉴定按半值——玩家仍可赌，但代价可见） */
export function methodFitBonus(held: HeldQiuJinMethod | undefined): number {
  const m = getQiuJinMethod(held?.id);
  if (!m) return 0;
  const eff = held?.identified ? m.fit : m.fit * 0.5;
  return eff * 0.25;
}
