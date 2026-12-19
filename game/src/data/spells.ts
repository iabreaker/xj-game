/**
 * spells.ts — 术法/神通数据
 * 来源：原著小说（金光术、净衣术、避水法、驱邪术、心络术、神行术等）
 */

export type SpellType = 'attack' | 'defense' | 'support' | 'shentong' | 'gufa';

export interface Spell {
  id: string;
  name: string;
  type: SpellType;
  realm: number;        // 所需境界
  cd: number;           // 冷却回合数
  cost: number;         // 灵力消耗
  power: number;        // 威力系数
  dao?: string;         // 所属道统
  desc: string;
  effect?: {
    type: 'damage' | 'heal' | 'shield' | 'buff' | 'debuff' | 'special';
    value: number;
    duration?: number;
    desc: string;
  };
}

// 胎息小术
export const TAIXI_SPELLS: Spell[] = [
  {
    id: 'jinguang', name: '金光术', type: 'attack', realm: 1, cd: 2, cost: 15, power: 4,
    dao: 'taiyin', desc: '凝金光为刃，攻伐小术。',
    effect: { type: 'damage', value: 4, desc: '基础伤害4' }
  },
  {
    id: 'jieyin', name: '接引法', type: 'support', realm: 1, cd: 2, cost: 15, power: 3,
    dao: 'taiyin', desc: '牵引灵气辅助修炼。',
    effect: { type: 'buff', value: 3, duration: 3, desc: '修炼速度+3' }
  },
  {
    id: 'jingyi', name: '净衣术', type: 'support', realm: 1, cd: 2, cost: 15, power: 3,
    desc: '清洁衣物，辅助小术。',
    effect: { type: 'special', value: 0, desc: '净身去秽' }
  },
  {
    id: 'bishui', name: '避水法', type: 'support', realm: 1, cd: 2, cost: 15, power: 3,
    desc: '水中行动自如，探索水域必备。',
    effect: { type: 'special', value: 0, desc: '水域通行' }
  },
  {
    id: 'quxie', name: '驱邪术', type: 'attack', realm: 1, cd: 2, cost: 15, power: 4,
    desc: '驱邪避凶，对魔修/煞炁有额外效果。',
    effect: { type: 'damage', value: 4, desc: '基础伤害4，对魔修+50%' }
  },
  {
    id: 'xinluo', name: '心络术', type: 'support', realm: 1, cd: 2, cost: 15, power: 4,
    dao: 'taiyin', desc: '感知他人心理活动，情报获取。',
    effect: { type: 'special', value: 0, desc: '心识感知' }
  },
  {
    id: 'shenxing', name: '神行术', type: 'support', realm: 1, cd: 2, cost: 15, power: 3,
    desc: '足下生风，移动速度倍增。',
    effect: { type: 'buff', value: 2, duration: 2, desc: '移动+2' }
  },
];

// 中阶术法（练气~筑基）
export const MID_SPELLS: Spell[] = [
  {
    id: 'yuehua_jian', name: '月华剑气', type: 'attack', realm: 7, cd: 3, cost: 30, power: 12,
    dao: 'taiyin', desc: '以月华凝剑气，太阴修士攻伐中术。',
    effect: { type: 'damage', value: 12, desc: '中等伤害12' }
  },
  {
    id: 'taiyin_shield', name: '太阴玄光盾', type: 'defense', realm: 7, cd: 4, cost: 40, power: 15,
    dao: 'taiyin', desc: '玄光护身，减免伤害。',
    effect: { type: 'shield', value: 30, duration: 2, desc: '减伤30' }
  },
  {
    id: 'taiyang_lie', name: '太阳烈光', type: 'attack', realm: 7, cd: 3, cost: 30, power: 14,
    dao: 'taiyang', desc: '凝日光为烈光焚敌，克制太阴/隐匿。',
    effect: { type: 'damage', value: 14, desc: '中等伤害14，对太阴+40%' }
  },
];

// 神通（紫府）
export const SHENTONG_SPELLS: Spell[] = [
  {
    id: 'moonfall', name: '月落星沉', type: 'shentong', realm: 9, cd: 6, cost: 80, power: 50,
    dao: 'taiyin', desc: '太阴一道神通，月光倾泻，万物寂灭。',
    effect: { type: 'damage', value: 50, desc: '神通伤害50，附加道伤' }
  },
  {
    id: 'sunrise', name: '旭日东升', type: 'shentong', realm: 9, cd: 6, cost: 80, power: 50,
    dao: 'taiyang', desc: '太阳一道神通，烈日焚天，破隐匿/魔。',
    effect: { type: 'damage', value: 50, desc: '神通伤害50，对魔修/太阴+40%' }
  },
];

// 古法（洞天遗迹）
export const GUFA_SPELLS: Spell[] = [
  {
    id: 'ancient_yin', name: '太阴古法·玄鉴映照', type: 'gufa', realm: 9, cd: 5, cost: 60, power: 40,
    dao: 'taiyin', desc: '玄鉴深处浮现的古法，映照前事，可窥他人记忆。',
    effect: { type: 'special', value: 0, desc: '窥探记忆/玄鉴相关' }
  },
];

// 全部术法
export const ALL_SPELLS: Spell[] = [...TAIXI_SPELLS, ...MID_SPELLS, ...SHENTONG_SPELLS, ...GUFA_SPELLS];

// 术法查找
export function getSpell(id: string): Spell | undefined {
  return ALL_SPELLS.find(s => s.id === id);
}

// 按境界获取可学术法
export function getSpellsByRealm(realm: number): Spell[] {
  return ALL_SPELLS.filter(s => s.realm <= realm);
}

// 术法位限制
export function spellSlots(realm: number): number {
  if (realm >= 10) return Infinity; // 金丹以上不限
  if (realm >= 9) return 4;          // 紫府4
  if (realm >= 8) return 3;          // 筑基3
  if (realm >= 7) return 2;          // 练气2
  if (realm >= 1) return 1;          // 胎息1
  return 0;
}
