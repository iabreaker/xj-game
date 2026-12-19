/**
 * engine/npc_memory.ts — NPC 记忆账本（V3.13 · NPC-26）
 *
 * 问题：此前 NPC 不记得任何交互历史——刚送过礼、刚切磋过、刚替人办过事，
 * 下次对话与第一次一模一样（分析报告维度四「记忆系统：缺失」）。唯一"记忆"是好感度单值。
 *
 * 设计：一层轻量账本，只记**可被消费的事实**，不做"智能"。
 *   · `flags`  —— 事件旗标（gifted / sparred / talked / consulted / quested / killed…）
 *   · `lastYear` —— 最近一次交互年份（供"多年未见"文案与衰减判定）
 *   · `counts`  —— 各类交互次数（供"老主顾""你送的东西快堆不下了"等文案与限次）
 *
 * 纪律（防止再造"配而不用"的死数据）：
 *   ① **每个 flag 必须有写入者与消费者**，二者都要在回归脚本里被断言（见 check:npc 第 [18] 段）；
 *   ② 账本随云存档携带（`PlayerState.npcMemory`），读档后记忆不丢；
 *   ③ 记忆只影响**文案与门槛**，不直接改好感（好感仍由 relationship.ts 专管，避免双写）。
 */
import { usePlayerStore } from '@/stores/player';
import { useTimeStore } from '@/stores/time';
import type { NpcMemoryEntry } from '@/stores/types';
import { DIALOGUE_FLAGS } from '@/data/dialogues';

/** 已实现写入者的旗标（新增旗标必须同时补写入点与消费点，并登记在此） */
// V3.19（T5）：新增 'taught_relation'（真君曾为你指点道途关系）——写入端 = player.guideDaoRelationByZhiren，
//   消费端 = 同一位真君不再重复指点（幂等门），二者成对，非孤立旗标。
export const MEMORY_FLAGS = ['gifted', 'sparred', 'talked', 'consulted', 'quested', 'killed', 'killed_kin', 'taught_relation'] as const;
export type MemoryFlag = typeof MEMORY_FLAGS[number];

/** 计数键（用于限次与"老主顾"类文案） */
export const MEMORY_COUNTS = ['gift', 'spar', 'talk', 'consult', 'quest', 'trade'] as const;
export type MemoryCount = typeof MEMORY_COUNTS[number];

/**
 * 取当前纪年。
 * 口径与 `npc_ai` 一致用**历法年**（time store）——`player.year` 只在年度结算时同步，
 * 交互发生在季中时两者可能不同步，用历法年才不会出现"记忆时间倒流"。
 */
function currentYear(): number {
  try {
    const y = useTimeStore().year;
    if (Number.isFinite(y) && y > 0) return y;
  } catch { /* 无 pinia 上下文时回落 */ }
  try {
    const py = usePlayerStore().year;
    return Number.isFinite(py) && py > 0 ? py : 1;
  } catch {
    return 1;
  }
}

/** 取（必要时创建）某 NPC 的记忆条目 */
function entryOf(npcId: string, create = false): NpcMemoryEntry | undefined {
  const player = usePlayerStore();
  if (!player.npcMemory) {
    if (!create) return undefined;
    player.npcMemory = {};
  }
  let e = player.npcMemory[npcId];
  if (!e) {
    if (!create) return undefined;
    e = { flags: [], lastYear: 0, counts: {} };
    player.npcMemory[npcId] = e;
  }
  return e;
}

/** 记下一条交互事实（旗标去重 + 更新时间戳） */
export function remember(npcId: string, flag: MemoryFlag, year?: number): void {
  const e = entryOf(npcId, true)!;
  if (!e.flags.includes(flag)) e.flags.push(flag);
  e.lastYear = year ?? currentYear();
}

/** 该 NPC 是否记得某事 */
export function hasMemory(npcId: string, flag: MemoryFlag): boolean {
  return !!entryOf(npcId)?.flags.includes(flag);
}

/** 计数 +1 并返回累计次数（memory+count 一并落账，省得两处写） */
export function bumpCount(npcId: string, kind: MemoryCount, year?: number): number {
  const e = entryOf(npcId, true)!;
  if (!e.counts) e.counts = {};
  e.counts[kind] = (e.counts[kind] || 0) + 1;
  e.lastYear = year ?? currentYear();
  return e.counts[kind];
}

/** 取计数（无记录为 0） */
export function countOf(npcId: string, kind: MemoryCount): number {
  return entryOf(npcId)?.counts?.[kind] || 0;
}

/** 距上次交互过了多少年（无记录返回 -1） */
export function yearsSinceContact(npcId: string, year?: number): number {
  const e = entryOf(npcId);
  if (!e || !e.lastYear) return -1;
  return Math.max(0, (year ?? currentYear()) - e.lastYear);
}

/**
 * 记忆语气（供问候语选择，返回 null 表示"无记忆，走原有性格问候"）。
 * 优先级：被杀亲（敌对）> 受过礼（亲近）> 交过手（熟络）
 */
export function memoryToneOf(npcId: string): 'hostile' | 'warm' | 'familiar' | null {
  if (hasMemory(npcId, 'killed')) return null;          // 死者不再对话（保留分支语义，供亲族复用）
  if (hasMemory(npcId, 'gifted')) return 'warm';
  if (hasMemory(npcId, 'sparred')) return 'familiar';
  return null;
}

/**
 * 记忆化问候语（有记忆时替换性格问候，形成"他记得你"的最小闭环）。
 * @returns null = 无记忆，调用方回落原逻辑
 */
export function memoryGreetingOf(npcId: string, year?: number): string | null {
  const tone = memoryToneOf(npcId);
  if (!tone) return null;
  const gap = yearsSinceContact(npcId, year);
  const longTime = gap >= 10;
  if (tone === 'warm') {
    return longTime ? '「多年不见了。上回你带来的那件东西，我还留着。」'
      : '「上回你带来的东西，多谢了。」';
  }
  return longTime ? '「多年不见，你还记得怎么出剑么？」'
    : '「上回那半招，你还欠着。」';
}

/** 赠礼送多了的说法（避免"送同一件东西"的重复感） */
export function giftOverloadLine(npcId: string): string | null {
  return countOf(npcId, 'gift') >= 5 ? '你送来的东西，我屋里快堆不下了。' : null;
}

/** 切磋次数多了的说法 */
export function sparVeteranLine(npcId: string): string | null {
  const n = countOf(npcId, 'spar');
  if (n >= 5) return '「与你交手，回回都能逼出些新东西来。」';
  if (n >= 3) return '「又是你。来吧，这次别留手。」';
  return null;
}

/** 清档/调试：抹去某 NPC 的记忆 */
export function forgetAll(npcId: string): void {
  const player = usePlayerStore();
  if (player.npcMemory) delete player.npcMemory[npcId];
}

// ===== V3.14（NPC-27）：关键词揭示记忆（键是动态的 `kw_<词>`，故不走 MemoryFlag 联合类型）=====

/** 记下"某关键词已揭示"（幂等的依据，防止重复刷好感） */
export function rememberKeyword(npcId: string, keyword: string): void {
  const e = entryOf(npcId, true)!;
  const flag = `kw_${keyword}`;
  if (!e.flags.includes(flag)) e.flags.push(flag);
  e.lastYear = e.lastYear || currentYear();
}

/** 该关键词是否已揭示过 */
export function hasKeywordMemory(npcId: string, keyword: string): boolean {
  return !!entryOf(npcId)?.flags.includes(`kw_${keyword}`);
}

/** 已揭示的关键词列表 */
export function revealedKeywords(npcId: string): string[] {
  return (entryOf(npcId)?.flags || [])
    .filter(f => f.startsWith('kw_'))
    .map(f => f.slice(3));
}

// ===== V3.16（NPC-25）：对话树进度旗标（dh_*）=====

/**
 * 写入对话树进度旗标。
 *
 * **只接受 `data/dialogues.ts` 的 `DIALOGUE_FLAGS` 已登记的值**——否则会出现
 * 无人审计的野旗标（本项目已四次踩过"配而不用"）。读写成对由 `auditDialogueTrees()` 断言。
 * @returns 是否被接受（未登记者静默拒绝并返回 false，调用方无需处理）
 */
export function rememberDialogueFlag(npcId: string, flag: string): boolean {
  if (!(DIALOGUE_FLAGS as readonly string[]).includes(flag)) return false;
  const e = entryOf(npcId, true)!;
  if (!e.flags.includes(flag)) e.flags.push(flag);
  e.lastYear = e.lastYear || currentYear();
  return true;
}

/** 该 NPC 处是否已达成某对话树旗标 */
export function hasDialogueFlag(npcId: string, flag: string): boolean {
  return !!entryOf(npcId)?.flags.includes(flag);
}

// ===== V3.14（NPC-18b）：交互冷却（按季限次）=====

/**
 * 交互冷却上限（**每季**次数）。
 *
 * 折算口径（重要）：GDD-10 §4.4 原定「赠礼每日 1 次 / 切磋每旬 1 次 / 请教每月 1 次」，
 * 但本项目推演粒度已是**按季**（V3.7：只有按季/按年），"每日 1 次"在季粒度下等于一季 90 次，
 * 失去防刷意义。故统一折算为 **每季 3 次（≈ 每月一次）**：
 *   · 请教与 GDD 的"每月 1 次"**完全一致**；
 *   · 赠礼/切磋在原口径下更宽松，收紧到 3 次/季是为了防止"一季把好感刷满"。
 * 交谈不设限（信息类交互，限次只会让玩家烦躁）；交易不设限（有灵石成本）。
 */
export const SEASON_LIMITS: Record<string, number> = {
  gift: 3,
  spar: 3,
  consult: 3,
};

/** 当前季的戳（年 × 4 + 季），用于"跨季自动清零" */
export function seasonStamp(): number {
  try {
    const t = useTimeStore();
    const y = Number.isFinite(t.year) ? t.year : 1;
    const s = Number.isFinite(t.season) ? t.season : 0;
    return y * 4 + s;
  } catch {
    return 4;
  }
}

/** 本季该 NPC 已完成某类交互多少次 */
export function seasonUsesOf(npcId: string, kind: MemoryCount): number {
  const e = entryOf(npcId);
  const rec = e?.seasonUses?.[kind];
  if (!rec || rec.stamp !== seasonStamp()) return 0;
  return rec.n;
}

/** 本季还能否进行某类交互（无限次类返回 ok=true） */
export function canInteractThisSeason(npcId: string, kind: MemoryCount): { ok: boolean; used: number; limit: number } {
  const limit = SEASON_LIMITS[kind];
  if (limit === undefined) return { ok: true, used: 0, limit: Infinity };
  const used = seasonUsesOf(npcId, kind);
  return { ok: used < limit, used, limit };
}

/** 记一次本季交互（跨季自动重置计数） */
export function recordSeasonUse(npcId: string, kind: MemoryCount): void {
  const e = entryOf(npcId, true)!;
  if (!e.seasonUses) e.seasonUses = {};
  const stamp = seasonStamp();
  const rec = e.seasonUses[kind];
  e.seasonUses[kind] = rec && rec.stamp === stamp ? { stamp, n: rec.n + 1 } : { stamp, n: 1 };
}

/** 冷却提示文案（用于灰显 hint，措辞按交互类型） */
export function cooldownHint(kind: MemoryCount, limit: number): string {
  const labels: Record<string, string> = { gift: '赠礼', spar: '切磋', consult: '请教' };
  return `${labels[kind] || kind}本季已 ${limit} 次，下季再谈`;
}
