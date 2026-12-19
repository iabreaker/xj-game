/**
 * realms.ts — 境界体系数据（严格遵循《玄鉴仙族》原著）
 * 来源：原著小说 + 玄鉴仙族Wiki修为体系
 *
 * 修仙六境：胎息 → 练气 → 筑基 → 紫府 → 金丹(真君) → 道胎(仙人)
 * 之上：仙君(金仙) → 正始 → 正始之上
 */

export interface Realm {
  level: number;        // 大境等级（0=凡人, 1=胎息, 7=练气, 8=筑基, 9=紫府, 10=金丹, 11=道胎, 12=仙君, 13=正始, 14=正始之上）
  name: string;        // 境界名
  alias?: string;      // 别称（如金丹=真君）
  realm: string;       // 简称
  life: number;        // 寿元上限（Infinity=寿与天齐）
  vitality: number;    // 战斗生机（HP基准）
  power: number;       // 战力基准
  minorCount: number;  // 小境数（胎息6轮/练气9层等）
  minorNames: string[];// 小境名称
  breakthroughKey: string; // 突破关键描述
}

export const REALMS: Realm[] = [
  {
    level: 0, name: '凡人', realm: '凡', life: 70, vitality: 60, power: 0,
    minorCount: 1, minorNames: ['凡人'],
    breakthroughKey: '玄珠符种开窍 / 天生灵窍'
  },
  {
    // V2.8 bugfix：大境名只作「胎息」，玄景是六小境之首——realmDisplay 渲染为「胎息 · 玄景」
    level: 1, name: '胎息', realm: '胎息', life: 100, vitality: 80, power: 2,
    minorCount: 6, minorNames: ['玄景', '承明', '周行', '青元', '玉京', '灵初'],
    breakthroughKey: '聚81缕灵气凝轮（六轮逐层凝成）'
  },
  {
    level: 7, name: '练气', realm: '练气', life: 200, vitality: 130, power: 12,
    minorCount: 9, minorNames: ['一层','二层','三层','四层','五层','六层','七层','八层','九层'],
    breakthroughKey: '配合功法采吞相应天地灵气'
  },
  {
    level: 8, name: '筑基', realm: '筑基', life: 300, vitality: 220, power: 35,
    minorCount: 4, minorNames: ['初期','中期','后期','巅峰'],
    breakthroughKey: '六轮兵解铸成一道仙基（不可逆）'
  },
  {
    level: 9, name: '紫府', realm: '紫府', life: 500, vitality: 400, power: 100,
    minorCount: 5, minorNames: ['一道神通','二道神通','三道神通','四道神通','五道神通'],
    breakthroughKey: '推仙基入升阳 → 度蒙昧 → 过幻想'
  },
  {
    level: 10, name: '金丹', alias: '真君', realm: '真君', life: Infinity, vitality: 800, power: 280,
    minorCount: 4, minorNames: ['初期','中期','后期','巅峰'],
    breakthroughKey: '煅出金性，催化神通，证果位'
  },
  {
    level: 11, name: '道胎', alias: '仙人', realm: '仙人', life: Infinity, vitality: 1800, power: 700,
    minorCount: 4, minorNames: ['初期','中期','后期','巅峰'],
    // V3.17（T12 勘误）：「以己心代天心」原著仅 1 次、且属**金丹**（孔玉语：「修士证得金丹，即得果位，
    // 以己心代天心，往上就是道胎」）——原先误挂在道胎行；「五气朝元」原著 0 次，属杜撰，已废弃。
    // 道胎口径改用原著词「青冥」（《混一金丹妙法》「修立青冥」），其突破机制原著未详载，故只写意象不写流程。
    breakthroughKey: '青冥立道（此生唯一）'
  },
  {
    level: 12, name: '仙君', alias: '金仙', realm: '仙君', life: Infinity, vitality: 5000, power: 2000,
    minorCount: 1, minorNames: ['仙君'],
    breakthroughKey: '金仙=仙君，同一境界两名'
  },
  {
    level: 13, name: '正始', realm: '正始', life: Infinity, vitality: 12000, power: 5000,
    minorCount: 1, minorNames: ['正始'],
    breakthroughKey: '正始之上'
  },
  {
    level: 14, name: '正始之上', realm: '正始之上', life: Infinity, vitality: 30000, power: 12000,
    minorCount: 1, minorNames: ['正始之上'],
    breakthroughKey: '天道之巅'
  }
];

// 每个大境的修为值门槛（硬性卡关）
export const CULT_GATES: Record<number, number[]> = {
  1: [30, 60, 90, 120, 150, 180],                    // 胎息六轮
  7: [40, 80, 120, 160, 200, 240, 280, 320, 360],    // 练气九层
  8: [180, 360, 540, 720],                            // 筑基四阶
  9: [720, 1440, 2160, 2880, 3600],                   // 紫府五道神通
  10: [2880, 5760, 8640, 11520],                      // 金丹四阶
  11: [5760, 11520, 17280, 23040],                    // 道胎四阶
  12: [46080],                                         // 仙君
  13: [92160],                                         // 正始
  14: [184320]                                         // 正始之上
};

// 紫府求金所需道数
export const QIUJIN_NEED = 5;

// 境界取值工具（防越界）
export function realmOf(level: number): Realm {
  const n = Math.floor(Number(level));
  if (!isFinite(n) || n <= 0) return REALMS[0];
  // 找到对应level的境界
  for (let i = REALMS.length - 1; i >= 0; i--) {
    if (REALMS[i].level <= n) return REALMS[i];
  }
  return REALMS[0];
}

// 境界名（含别称）
export function realmName(level: number, withAlias = false): string {
  const r = realmOf(level);
  return withAlias && r.alias ? `${r.name}（${r.alias}）` : r.name;
}

// 当前小境名称
export function minorName(level: number, minor: number): string {
  const r = realmOf(level);
  if (minor < 0 || minor >= r.minorNames.length) return r.minorNames[0] || '';
  return r.minorNames[minor];
}

// 突破到下一大境
export function nextRealm(level: number): Realm | null {
  const order = [0, 1, 7, 8, 9, 10, 11, 12, 13, 14];
  const idx = order.indexOf(level);
  if (idx < 0 || idx >= order.length - 1) return null;
  return realmOf(order[idx + 1]);
}
