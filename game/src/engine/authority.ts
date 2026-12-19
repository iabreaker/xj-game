/**
 * engine/authority.ts — 权柄流转（V3.20 · T8）
 *
 * 口径（详见 `data/authorities.ts` 头部与设计文档 T8）：
 *   · 【A 原著】权柄是**果位衍生的位格**，可夺取（明阳王钺；白麟「我既登位，我即明阳」）。
 *   · 【B 推】「每道 6 权柄」「十年合道」「道势 60~140」是**模拟器框架，非原著明文**。
 *
 * 状态机：`free → seized → integrated`
 *   · **夺取**：致死战击杀持有者（**切磋绝不触发**——铁律 11 同纪律）；谋略线归后续。
 *   · **合道**：同道持有 → 当年即 integrated；**跨道 → 满 10 年**。
 *   · **释放**：持有者死亡且无人夺取 → 全部 free（与席位 vacate 同事务，由 succession 调用）。
 *   · **道势**：`100 + Σ(integrated?+5:seized?−5:0) + (果位有主?+10:−10)`，clamp 60..140。
 *
 * 性能纪律（设计明确要求）：年度 tick **只处理 seized 项**——返回 `touched` 供门禁断言
 * 「58 道全 free 时 tick 的处理量为 0」。
 *
 * 本模块为**纯函数层**，不依赖 store。
 */

import { AUTHORITY_DEFS, authoritiesOfDao, AUTHORITY_PER_DAO } from '@/data/authorities';

export type AuthStatus = 'free' | 'seized' | 'integrated';

export interface AuthorityState {
  holder: string | null;      // npc id / 'player'
  status: AuthStatus;
  seizedYear?: number;        // 夺取年份（跨道合道 10 年倒计时之锚）
}

export type AuthorityRegistry = Record<string, AuthorityState>;

export const CROSS_DAO_YEARS = 10;   // 【推】跨道合道所需年数
export const VITALITY_MIN = 60;
export const VITALITY_MAX = 140;

/** 空表：全部 free */
export function buildEmptyAuthorities(): AuthorityRegistry {
  const reg: AuthorityRegistry = {};
  for (const d of AUTHORITY_DEFS) reg[d.id] = { holder: null, status: 'free' };
  return reg;
}

/**
 * 初始表：**果位有主 → 该道 6 柄皆 integrated 且持有人即果主**；其余 free。
 * @param positiveHolderOf dao → 占位者（npc id / 'player' / null）
 */
export function buildInitialAuthorities(positiveHolderOf: (dao: string) => string | null): AuthorityRegistry {
  const reg = buildEmptyAuthorities();
  const seen = new Set<string>();
  for (const d of AUTHORITY_DEFS) {
    if (seen.has(d.dao)) continue;
    seen.add(d.dao);
    const holder = positiveHolderOf(d.dao);
    if (!holder) continue;
    for (const a of authoritiesOfDao(d.dao)) {
      reg[a.id] = { holder, status: 'integrated' };
    }
  }
  return reg;
}

export function cloneAuthorities(reg: AuthorityRegistry): AuthorityRegistry {
  const out: AuthorityRegistry = {};
  for (const [k, v] of Object.entries(reg || {})) out[k] = { ...v };
  return out;
}

/** 某人/玩家持有的权柄 id 列表 */
export function claimsOf(reg: AuthorityRegistry | undefined, holder: string): string[] {
  if (!reg || !holder) return [];
  return Object.keys(reg).filter(id => reg[id].holder === holder);
}

/** 某道权柄状态摘要（UI） */
export function authoritySummaryOf(reg: AuthorityRegistry | undefined, dao: string): string {
  const defs = authoritiesOfDao(dao);
  if (!defs.length) return '此道无权柄记载';
  const st = defs.map(d => reg?.[d.id]?.status || 'free');
  const n = (s: AuthStatus) => st.filter(x => x === s).length;
  return `自由 ${n('free')} ｜ 已夺 ${n('seized')} ｜ 合道 ${n('integrated')}`;
}

/**
 * 夺取：把**败者原持有的全部权柄**划归胜者（status → seized，记 seizedYear）。
 * ⚠ 只夺取"他确实持有的"——若该道权柄本就 free，杀了他也夺不到东西（不是无主认领）。
 * ⚠ **只应由致死战调用**（切磋绝不夺取，铁律 11 同纪律）。
 * @returns 实际夺取条数（0 = 败者本就无权柄）
 */
export function seizeFromLoser(
  reg: AuthorityRegistry | undefined,
  loserId: string,
  winnerId: string,
  year: number,
): number {
  if (!reg || !loserId || !winnerId || loserId === winnerId) return 0;
  let n = 0;
  for (const id of Object.keys(reg)) {
    const cur = reg[id];
    if (cur.holder !== loserId || cur.status === 'free') continue;
    reg[id] = { holder: winnerId, status: 'seized', seizedYear: year };
    n++;
  }
  return n;
}

/**
 * 释放：持有者身故且无人夺取 → 其全部权柄复归 free。
 * 与席位释放同事务（succession 第五出口）。
 * @returns 释放条数
 */
export function releaseAuthoritiesOf(reg: AuthorityRegistry | undefined, holderIdOrName: string): number {
  if (!reg || !holderIdOrName) return 0;
  let n = 0;
  for (const id of Object.keys(reg)) {
    if (reg[id].holder === holderIdOrName) {
      reg[id] = { holder: null, status: 'free' };
      n++;
    }
  }
  return n;
}

/**
 * 年度合道 tick。
 * **性能纪律**：只处理 `seized` 项（free / integrated 直接跳过），`touched` 为实际处理量。
 * @param daoOf 由 holder 反查其本道（用于判断同道/跨道）；查不到按跨道处理（保守）
 */
export function tickAuthorities(
  reg: AuthorityRegistry | undefined,
  year: number,
  daoOf: (holder: string) => string | undefined,
): { integrated: number; touched: number } {
  if (!reg) return { integrated: 0, touched: 0 };
  let integrated = 0;
  let touched = 0;
  for (const id of Object.keys(reg)) {
    const st = reg[id];
    if (st.status !== 'seized') continue;        // ← 只处理 seized（年度路径性能纪律）
    touched++;
    const dao = id.replace(/^au_/, '').replace(/_\d+$/, '');
    const holderDao = st.holder ? daoOf(st.holder) : undefined;
    const sameDao = !!holderDao && holderDao === dao;
    const years = sameDao ? 0 : CROSS_DAO_YEARS;
    if (year - (st.seizedYear ?? year) >= years) {
      st.status = 'integrated';
      integrated++;
    }
  }
  return { integrated, touched };
}

/**
 * 道势【推】：`100 + Σ(integrated?+5 : seized?−5 : 0) + (果位有主?+10 : −10)`，clamp 60..140。
 * 消费点：修炼加成源之一 / 求金率 ±0.05 / 同道 NPC 破境意愿微调。
 */
export function daoVitality(reg: AuthorityRegistry | undefined, dao: string, positiveHolder: boolean): number {
  let v = 100;
  for (const a of authoritiesOfDao(dao)) {
    const s = reg?.[a.id]?.status;
    if (s === 'integrated') v += 5;
    else if (s === 'seized') v -= 5;
  }
  v += positiveHolder ? 10 : -10;
  return Math.max(VITALITY_MIN, Math.min(VITALITY_MAX, v));
}

/** 道势对求金率的修正（±0.05，按偏离 100 的比例给） */
export function vitalityRateMod(vitality: number): number {
  const dev = (vitality - 100) / 100;              // −0.4 .. +0.4
  return Math.max(-0.05, Math.min(0.05, dev * 0.125));
}

/** 注册表自检（门禁用） */
export function auditAuthorityRegistry(reg: AuthorityRegistry | undefined): string[] {
  const errs: string[] = [];
  if (!reg) return ['权柄表为空'];
  for (const d of AUTHORITY_DEFS) {
    const st = reg[d.id];
    if (!st) { errs.push(`${d.id} 缺失`); continue; }
    if (!['free', 'seized', 'integrated'].includes(st.status)) errs.push(`${d.id} 状态非法：${st.status}`);
    if (st.status === 'free' && st.holder) errs.push(`${d.id} free 却有持有者`);
    if (st.status !== 'free' && !st.holder) errs.push(`${d.id} ${st.status} 却无持有者`);
  }
  const extra = Object.keys(reg).filter(k => !AUTHORITY_DEFS.some(d => d.id === k));
  if (extra.length) errs.push(`多余键 ${extra.length} 个（如 ${extra[0]}）`);
  return errs;
}

/** 每道权柄数（布局不变量，供门禁断言） */
export const PER_DAO = AUTHORITY_PER_DAO;
