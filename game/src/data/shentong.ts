/**
 * shentong.ts — 紫府神通库（V3.1 原著权威版）
 * 数据来源：xjhumanTable/daotu/daotu.json（《玄鉴仙族_道统与神通设定集》，用户手工转JSON权威）
 * 由 scripts/gen-shentong.mjs 生成 shentong-full.ts（290道：137权威 + 153占位，58道统）
 * V3.12（NPC-39a/b）：原仅覆盖 51 道统，补 7 个设定集未收录道统（保木/更木/归土/宣土/谪炁/上仪/下仪）的占位，
 * 使 58 果位**全部**可产出神通（此前这些道统的 NPC 战力与境界脱节）。
 *
 * 需求2（V3.1）：每道神通均具备攻击属性；按「身/术/命」附加不同效果：
 *   术 → 额外攻击（本次伤害提升）
 *   身 → 增加护甲（减伤下次受击）
 *   命 → 恢复灵力与体力（回蓝回血）
 *
 * 仙基规则（原著）：筑基篇功法修之铸仙基，仙基名=对应神通名（如江河一气诀→浩瀚海）。
 */

import { SHENTONG_FULL } from './shentong-full';
import { canIntercalary } from './daotong';

export type ShentongCat = '命' | '身' | '术';

export interface Shentong {
  id: string;            // st_<dao>_<seq>（上位）/ st_<dao>_l<k>（下位）
  name: string;
  dao: string;           // 道统ID
  daoName: string;
  seq: number;           // 第几道神通 1-5
  /** V3.17（T1）：位阶——upper=本道上位（求金之根，5 道⇒正位）；lower=本道下位（可拼「余位」） */
  tier: 'upper' | 'lower';
  cat: ShentongCat;      // 命/身/术（原著分类）
  power: number;         // 威力基准（主攻击）
  wei?: string;          // 位别：仙基/神通
  gongfa?: string;       // 对应功法（原著）
  isPlaceholder?: boolean; // 原著未全载的占位
  desc: string;
}

/** V3.1：cat → 副效果（需求2：术=额外攻击 身=护甲 命=回灵回体；主效果一律为攻击） */
export type ShentongSub = 'strike' | 'shield' | 'recover';

export function shentongSubOf(cat: ShentongCat): ShentongSub {
  if (cat === '身') return 'shield';
  if (cat === '术') return 'strike';
  return 'recover';  // 命
}

/** 兼容旧调用名（combat/CombatView 曾用三态 damage/heal/shield） */
export function battleEffectOf(cat: ShentongCat): ShentongSub {
  return shentongSubOf(cat);
}

/** V3.1：神通战斗数值（需求2：每道神通均攻击；主伤害 30+seq×5；副效果按类型）
 *  术=额外攻击(伤害×1.5) / 身=护甲(18+seq×5) / 命=回血(15+seq×5)+回蓝(8+seq×3)；CD 4-6；灵耗 40-60 */
export function battleParamsOf(st: Shentong): { cost: number; cd: number; value: number; subValue: number } {
  const seq = st.seq || 1;
  const sub = shentongSubOf(st.cat);
  const subValue = sub === 'strike' ? 0 : sub === 'shield' ? 18 + seq * 5 : 15 + seq * 5;
  return {
    cost: 40 + seq * 5,
    cd: 4 + (seq % 3),
    value: 30 + seq * 5,   // 主攻击
    subValue,              // 副效果数值（strike 无固定值，用伤害×1.5）
  };
}

/** 神通全集（上位 58×5=290 + 下位，见 SHENTONG_FULL） */
export const SHENTONGS: Shentong[] = SHENTONG_FULL.map(f => ({
  id: f.id, name: f.name, dao: f.dao, daoName: f.daoName, seq: f.seq, tier: f.tier, cat: f.cat,
  wei: f.wei, gongfa: f.gongfa, isPlaceholder: f.isPlaceholder, desc: f.desc,
  // V3.17（T1）：下位神通威力按 0.8 折算（原著下位是旁支，不作正道之根）
  power: Math.round((30 + f.seq * 5) * (f.tier === 'lower' ? 0.8 : 1)),
}));

/** 神通功法投放渠道（总纲§7.1：进度不可见的搜集没有爽感） */
export const GONGFA_SOURCE_HINT = '神通功法获取：青池宗藏经阁（研读）/ 眉尺山洞府（探索遗蜕）/ 安黎县坊市（寻购玉简）';

/** V3.3：神通功法渠道提示（按道统区分——太阴系列仅李家/月华元府/纯一道可求） */
export function gongfaSourceHintFor(dao?: string): string {
  if (dao === 'taiyin') {
    return '太阴神通功法仅望月李家（族库兑换）/ 月华元府（元府藏珍）/ 纯一道（藏经堂求法）可得';
  }
  return GONGFA_SOURCE_HINT;
}

/** V3.17（T1）：id → 神通 索引（函数在 NPC 年度路径与战斗结算中被频繁调用，避免线性扫描 525 条） */
const byIdIndex = new Map<string, Shentong>(SHENTONGS.map(s => [s.id, s]));

export function getShentong(id: string): Shentong | undefined {
  return byIdIndex.get(id);
}

/**
 * V3.17（T1）：位阶排序权重——**上位恒在下位之前**。
 * 原因：本函数返回值被 `[0]` 取作「铸基仙基 / 紫府第一道」（见 npc_ai/player），
 * 若下位（seq 同为 1..5）混入排序，仙基可能被误取为下位旁支。等价于原著
 * 「前三门严格本道上位；第 4、5 门才可出现本道下位」。
 */
const tierRank = (s: Shentong) => (s.tier === 'lower' ? 1 : 0);

/**
 * V3.17（T1）：按道统查神通 —— **带只读缓存**。
 * 性能理由：本函数在 NPC 年度路径（npc_ai 的铸基/证神通/仙基取名，L113/290/337/344）被反复调用，
 * 而 T1 让神通表从 290 条涨到 525 条，每次 `filter + sort` 的代价随之上升（实测 bench 回退约 0.5ms）。
 * 数据是模块级常量、无运行期变更，故按 dao 缓存一次即可。
 * **纪律：返回数组只读，调用方不得原地 push/sort/splice**（现有调用方均为只读或 `.filter` 派新数组）。
 */
const daoShentongCache = new Map<string, Shentong[]>();

export function getShentongsByDao(dao: string): Shentong[] {
  let cached = daoShentongCache.get(dao);
  if (!cached) {
    cached = SHENTONGS
      .filter(s => s.dao === dao)
      .sort((a, b) => tierRank(a) - tierRank(b) || a.seq - b.seq);
    daoShentongCache.set(dao, cached);
  }
  return cached;
}

/** 按道统 + 位阶取神通（V3.17 T2：求金结构判定用） */
export function getShentongsByDaoTier(dao: string, tier: 'upper' | 'lower'): Shentong[] {
  return SHENTONGS.filter(s => s.dao === dao && s.tier === tier).sort((a, b) => a.seq - b.seq);
}

/**
 * 为玩家挑选一道可修的神通（投放核心函数）
 * @param mode 'seq' 依道统次第传授（藏经阁）；'random' 机缘随机（洞府/坊市）
 * @returns 神通 or null（本道已圆满）
 */
export function pickShentongFor(
  playerDao: string | undefined,
  learnedIds: string[],
  mode: 'seq' | 'random' = 'seq',
): Shentong | null {
  const dao = playerDao || 'taiyin';  // 李家血脉默认太阴本命道
  const daoPool = getShentongsByDao(dao).filter(s => !learnedIds.includes(s.id));
  if (daoPool.length > 0) {
    if (mode === 'seq') return daoPool[0];  // 次第传授
    return daoPool[Math.floor(Math.random() * daoPool.length)];
  }
  // V3.1：本道圆满后，机缘仅遇「可借闰」的他道神通（需求4.6：紫府不能学相冲神通，故不投放相冲之道）
  const others = SHENTONGS.filter(s => !learnedIds.includes(s.id) && (s.dao === dao || canIntercalary(dao, s.dao)));
  if (others.length === 0) return null;
  return others[Math.floor(Math.random() * others.length)];
}

/** 玉简物品ID ↔ 神通ID 映射（约定：gf_<dao>_<seq> ↔ st_<dao>_<seq>） */
export function gongfaItemToShentong(itemId: string): string | null {
  if (!itemId.startsWith('gf_')) return null;
  return 'st_' + itemId.slice(3);
}

/** 玉简物品ID → 神通 */
export function shentongOfGongfaItem(itemId: string): Shentong | undefined {
  const stId = gongfaItemToShentong(itemId);
  return stId ? getShentong(stId) : undefined;
}
