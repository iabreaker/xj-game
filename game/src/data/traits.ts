/**
 * traits.ts — 命格词条体系（TASK-3 / 需求4.8）
 * 来源：玄鉴模拟器 00-core.js V36_TRAITS / V36_QUALITIES
 * 词条 11 种 × 品质五档（凡品/良品/上品/奇珍/天命），出生掷 2~3 条
 */

export type TraitQuality = '凡品' | '良品' | '上品' | '奇珍' | '天命';

export interface Trait {
  name: string;
  desc: string;
  daohui?: number;    // 道慧加成
  fortune?: number;   // 福缘（落为声望）
  resource?: number;  // 资粮（落为初始灵石）
  talent?: number;    // 天资（白毫，近道之姿专属）
  rare?: boolean;     // 稀有（品质保底奇珍）
}

/** 已掷得的命格词条（含品质） */
export interface RolledTrait {
  name: string;
  desc: string;
  quality: TraitQuality;
}

// ===== 词条池（11 种，口径同 V36_TRAITS） =====
export const TRAITS: Trait[] = [
  { name: '心性清明', desc: '少时便能静心辨法。', daohui: 3 },
  { name: '福泽绵长', desc: '行路时常能避开最坏的那一步。', fortune: 5 },
  { name: '承祖余荫', desc: '家中旧物、人情与残卷比旁支更完整。', resource: 12 },
  { name: '灵台澄澈', desc: '对神意、法理与异象格外敏锐。', daohui: 4 },
  { name: '骨相清奇', desc: '吐纳行气比常人顺畅。', daohui: 1 },
  { name: '观象入微', desc: '面对相邻道途与权柄变化时更易看出联系。', daohui: 5 },
  { name: '器心相感', desc: '更容易把灵物温养成真正器物。', resource: 5 },
  { name: '异乡遇贵', desc: '游历时更易遇到愿意递出一只手的人。', fortune: 3 },
  { name: '藏书旧脉', desc: '家中偶有来历可考的修行旧卷。', resource: 8 },
  { name: '丹心不移', desc: '越到高境，越能在失败后重新收束心意。', fortune: 3 },
  { name: '近道之姿', desc: '少见的天然亲道，仍须凭一生把它兑现。', talent: 1, daohui: 4, rare: true },
];

// ===== 品质五档 =====
export const TRAIT_QUALITIES: TraitQuality[] = ['凡品', '良品', '上品', '奇珍', '天命'];
/** 品质倍率（凡品→天命，同 V36_QUALITIES scale） */
export const QUALITY_SCALE: Record<TraitQuality, number> = {
  凡品: 0.45, 良品: 0.7, 上品: 1, 奇珍: 1.35, 天命: 1.7,
};

/** 品质掷定（分布：凡品40%/良品28%/上品18%/奇珍10%/天命4%） */
export function rollQuality(rng: () => number = Math.random): TraitQuality {
  const r = rng();
  if (r < 0.04) return '天命';
  if (r < 0.14) return '奇珍';
  if (r < 0.32) return '上品';
  if (r < 0.60) return '良品';
  return '凡品';
}

/** 出生掷命格：掷 2~3 条不重复词条（近道之姿保底奇珍） */
export function rollTraits(rng: () => number = Math.random): RolledTrait[] {
  const count = 2 + (rng() < 0.25 ? 1 : 0);  // 25% 概率掷 3 条
  const seen = new Set<string>();
  const out: RolledTrait[] = [];
  for (let i = 0; i < count; i++) {
    let t: Trait;
    do { t = TRAITS[Math.floor(rng() * TRAITS.length)]; } while (seen.has(t.name));
    seen.add(t.name);
    let q = rollQuality(rng);
    if (t.rare && q !== '天命') q = '奇珍';  // 近道之姿保底奇珍
    out.push({ name: t.name, desc: t.desc, quality: q });
  }
  return out;
}

/** 词条→角色属性效果（应用时按品质倍率放大） */
export function traitEffects(trait: RolledTrait): { daohui: number; fortune: number; resource: number; talent: number } {
  const base = TRAITS.find(t => t.name === trait.name)!;
  const scale = QUALITY_SCALE[trait.quality];
  return {
    daohui: Math.round((base.daohui || 0) * scale),
    fortune: Math.round((base.fortune || 0) * scale),
    resource: Math.round((base.resource || 0) * scale),
    talent: base.talent || 0,
  };
}

/** 命格词条文案（展示用，如「上品·灵台澄澈」） */
export function traitLabel(trait: RolledTrait): string {
  return `${trait.quality}·${trait.name}`;
}
