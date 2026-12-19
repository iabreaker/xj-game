/**
 * titles.ts — 道号与称谓体系（V2.4 新增）
 * 依据：游戏总纲 §6（道号段位表 + NPC称谓矩阵）
 * 原著口径：紫府称真人、金丹称真君（太元真君）、道胎称仙人（落霞仙人）、仙君即金仙
 */
// V3.20（T9）：道法意象称号派生自语象数据（首标签 → 意象名）
import { daoImageryOf } from './dao_imagery';

export interface TitleTier {
  realm: number;      // 所需大境
  minMinor: number;   // 该大境内所需最小境
  suffix: string;     // 称谓后缀：真人/大真人/真君/仙人/仙君
  epithet?: string;   // 额外修饰（神通圆满·紫府巅峰）
  desc: string;
}

// 段位表（总纲§6.1，用户定案）
export const TITLE_TIERS: TitleTier[] = [
  { realm: 9,  minMinor: 0, suffix: '真人',   desc: '紫府真人' },
  { realm: 9,  minMinor: 3, suffix: '大真人', desc: '四道神通·大真人' },
  { realm: 9,  minMinor: 4, suffix: '大真人', epithet: '神通圆满·紫府巅峰', desc: '五道神通圆满·紫府巅峰大真人' },
  { realm: 10, minMinor: 0, suffix: '真君',   desc: '金丹真君' },
  { realm: 11, minMinor: 0, suffix: '仙人',   desc: '道胎仙人' },
  { realm: 12, minMinor: 0, suffix: '仙君',   desc: '仙君（金仙）' },
];

// 境界level的顺序表（level不连续，比较大小须按顺序索引）
const REALM_ORDER = [0, 1, 7, 8, 9, 10, 11, 12, 13, 14];

function realmIdx(level: number): number {
  const i = REALM_ORDER.indexOf(level);
  return i >= 0 ? i : 0;
}

/** 当前段位（无段位返回null，凡人~筑基无号） */
export function titleTierOf(realm: number, minor: number): TitleTier | null {
  let best: TitleTier | null = null;
  for (const t of TITLE_TIERS) {
    if (realm > t.realm || (realm === t.realm && minor >= t.minMinor)) best = t;
  }
  return best;
}

/** 段位层级（0=无号，用于晋升比较） */
export function titleRankOf(realm: number, minor: number): number {
  const t = titleTierOf(realm, minor);
  if (!t) return 0;
  return TITLE_TIERS.indexOf(t) + 1;
}

/** 道号生成：取姓名后两字（李玄真→玄真） */
export function genDaoHao(name: string): string {
  const trimmed = (name || '').trim();
  if (trimmed.length >= 2) return trimmed.slice(-2);
  return trimmed || '无名';
}

/**
 * V3.20（T9）：道法意象称号——金丹及以上者，其号后缀一副意象（原著「道法意象」之说）。
 * 取值**派生自 `dao_imagery.ts` 的偏好意象**（首标签 → 意象名），不另建第二张对照表：
 * 意象数据一改，称号随之改，避免口径漂移。
 */
const TAG_EPITHET: Record<string, string> = {
  月华: '月华', 云霞: '云霞', 冰雪: '冰雪', 水泽: '泽渊', 海: '溟海', 山林: '山林',
  松木: '松雪', 竹: '翠竹', 灵田: '丰壤', 金铁: '太白', 火: '赤炎', 雷: '雷霆',
  山巅: '孤峰', 石土: '厚土', 洞天: '洞天', 庙祝: '庙祝', 符箓: '符箓', 杀气: '煞气',
  星空: '星河', 城池: '人间',
};

export function daoEpithetOf(dao: string | undefined | null): string {
  const tag = daoImageryOf(dao)[0];
  return tag ? (TAG_EPITHET[tag] || tag) : '';
}

/** 完整称谓（含道号与修饰） */
export function fullTitle(realm: number, minor: number, daoHao: string | undefined, name: string, dao?: string): string {
  const t = titleTierOf(realm, minor);
  if (!t) return name;
  const hao = daoHao || genDaoHao(name);
  // V3.20（T9）：金丹起缀道法意象（如「玄真真君·月华」）——纯文案层，不改任何判定
  const epithet = realm >= 10 ? daoEpithetOf(dao) : '';
  const base = t.epithet ? `${hao}${t.suffix}（${t.epithet}）` : `${hao}${t.suffix}`;
  return epithet ? `${base}·${epithet}` : base;
}

/**
 * NPC对玩家的称呼（总纲§6.3 称谓/态度矩阵）
 * @returns 称呼语与态度标签
 */
export function npcAddressToPlayer(
  npcRealm: number,
  playerRealm: number,
  playerMinor: number,
  playerName: string,
  daoHao?: string,
  stance?: string,
): { address: string; attitude: '敬畏' | '恭敬' | '道友' | '提携' | '俯视' | '无名' } {
  const t = titleTierOf(playerRealm, playerMinor);
  const hao = daoHao || genDaoHao(playerName);
  const gap = realmIdx(npcRealm) - realmIdx(playerRealm);

  // 玩家尚无段位（凡人~筑基）
  if (!t) {
    if (gap >= 2) return { address: '李家后辈', attitude: '俯视' };
    if (gap === 1) return { address: '李小友', attitude: '提携' };
    return { address: playerName, attitude: '无名' };
  }

  // 敌对立场：随玩家境界升而忌惮
  if (stance === 'enemy') {
    return { address: `${hao}${t.suffix}`, attitude: gap <= -1 ? '敬畏' : '道友' };
  }

  if (gap <= -2) return { address: `${hao}${t.suffix}`, attitude: '敬畏' };
  if (gap === -1) return { address: `${hao}${t.suffix}`, attitude: '恭敬' };
  if (gap === 0) return { address: `${hao}道友`, attitude: '道友' };
  if (gap === 1) return { address: '李小友', attitude: '提携' };
  return { address: '李家后辈', attitude: '俯视' };
}

/** NPC道号字库（按道统意象；V3.3 扩展为玩家突破可选候选，覆盖五势力本命道与常见道统） */
const DAO_HAO_POOL: Record<string, string[]> = {
  taiyin: ['寒蟾', '幽月', '玄霜', '素晖', '结璘', '望舒'],
  taiyang: ['烈阳', '曦和', '曜灵', '郁仪', '景元'],
  duijin: ['肃锋', '铄金', '寒铗', '断岳', '金窍'],
  kanshui: ['沧澜', '浩渺', '听涛', '泛舟', '泾龙'],
  lushui: ['清浊', '幽澜', '澄澈', '深流', '伏波'],
  hanqi: ['凝霜', '凌寒', '朔风', '冰魄', '寒鉴'],
  ziqi: ['紫气', '东来', '烟霞', '清玄', '湛卢'],
  yuzhen: ['守中', '玉衡', '宿卫', '含章', '青崖'],
  jiandao: ['青锋', '断岳', '剑胆', '霜刃'],
  hengzhu: ['衡祝', '量灾', '殿阳', '斛量'],
  default: ['云崖', '临渊', '抱朴', '守拙', '怀真'],
};

/** 基于道统/功法风格随机生成道号（无则取默认字库） */
export function genDaoHaoByDao(dao?: string): string {
  const pool = (dao && DAO_HAO_POOL[dao]) || DAO_HAO_POOL.default;
  return pool[Math.floor(Math.random() * pool.length)];
}

/** 生成多个候选道号（供突破时选择；打乱去重，字库不足补默认字） */
export function genDaoHaoCandidates(dao?: string, count = 3): string[] {
  const pool = (dao && DAO_HAO_POOL[dao]) || DAO_HAO_POOL.default;
  const shuffled = [...pool].sort(() => Math.random() - 0.5);
  const out: string[] = [];
  const seen = new Set<string>();
  for (const c of shuffled) {
    if (out.length >= count) break;
    if (seen.has(c)) continue;
    seen.add(c);
    out.push(c);
  }
  let i = 0;
  while (out.length < count) {
    const fallback = DAO_HAO_POOL.default[i % DAO_HAO_POOL.default.length];
    if (!seen.has(fallback)) { seen.add(fallback); out.push(fallback); }
    i++;
  }
  return out;
}

/** NPC突破紫府时自动生成道号 */
export function genNpcDaoHao(npcName: string, dao?: string): string {
  return genDaoHaoByDao(dao);
}
