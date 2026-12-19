/**
 * engine/npc_ai.ts — NPC自动行为引擎（V2.4 扩展）
 * 原著依据：李尺泾拜师、李玄锋出关、李长湖被刺杀、李长湖娶任家次女、李项平娶田芸、李渊蛟等新一代成长
 * 总纲§9：自动修炼/突破/移动/离世 + 自动交互/结婚/生子/获取资源丹药/服用
 */
// V3.26（阶段 D / D2）：轨道分流判据（'B' = 推演架空）
import { isTrackB } from '@/engine/track';
import { usePlayerStore } from '@/stores/player';
import { useTimeStore } from '@/stores/time';
import { getNPC, NPCS, clearDynamicNPCs, registerDynamicNPC, isCanonNPC, type NPC } from '@/data/npcs';
import { obituaryOf, cardMetaOf, lifespanOwnedByCard, allowsRandomDeath, isNpcActive } from '@/data/npc_cards';
import { SCENES } from '@/data/scenes';
// V3.28（阶段 D / D4）：程序生成人物的出身模板（数据驱动来路；背景可为空）
import {
  pickDynOrigin, rollDynDao, rollDynRealm, rollDynLocation, rollDynDesc, rollDynPersonality, type DynOrigin,
} from '@/data/npc_origins';
import { ALL_DAO } from '@/data/daotong';
import { realmOf, CULT_GATES, nextRealm } from '@/data/realms';
import { genNpcDaoHao } from '@/data/titles';
import { GONGFA } from '@/data/gongfa';
import { getShentongsByDao, getShentong } from '@/data/shentong';
import { LI_GEN_START, liName, inheritTalent, randomName, randomSurname, randomTalent, liGenCn } from '@/data/names';
import { randomMortalText } from '@/data/event-texts';
import { resolveBreakthroughOutcome } from '@/data/death_outcomes';
// V3.18（T4）：NPC 求金须过席位判定，成功后登位（世界状态改动）
import { useWorldStore } from '@/stores/world';
import type { SeatType as SeatKind } from '@/data/seats';
import { recordBondInteraction, driftRelations } from './relationship';
import { handleNpcDeathSuccession, pendingRevengeKin } from './succession';
import { rollGoal, goalMoveChance, goalBreakthroughFactor, goalInteractWeight, type NpcGoal, type GoalContext, GOAL_LABEL } from './npc_goal';

// NPC运行时状态（独立于静态数据，存储在player.npcRelations或单独map）
export interface NPCRuntime {
  id: string;
  realm: number;          // 当前境界（会变化）
  minor: number;
  xw: number;              // 修为值
  age: number;             // 年龄
  alive: boolean;          // 是否在世
  location: string;        // 当前位置
  locationUntil: number;   // 在该位置直到第几年
  breakthroughPending: boolean;  // 即将突破
  lastBreakthrough: number;      // 上次突破年份
  deathReason?: string;     // 死亡原因
  /**
   * V3.28（阶段 D / D4）：程序生成人物的**出身模板 id**（`data/npc_origins.ts`）。
   * 仅动态人物有；用于展示与门禁断言（"这个世界里有哪些来路的人"）。
   */
  dynOrigin?: string;
  spouse?: string;          // 道侣ID（V2.4 婚育系统）
  pills: number;            // 丹药库存（V2.4 自动获取/服用）
  daoHao?: string;          // 道号（V2.4：NPC突破紫府后自动生成）
  /** V3.9：本命境界上限（原著境界 / 资质所许）——达上限者不再掷大境突破 */
  realmCap?: number;
  // ===== V2.11：修为详情（NPC卡显示：道途/功法/仙基/神通） =====
  gongfa?: string;          // 主修功法ID（gongfa.ts）
  gongfaLearned?: string[]; // 已学功法（受符入道后与玩家口径一致）
  xianji?: string;          // 仙基名（筑基铸成）
  xianjiSt?: string;        // 仙基对应神通ID
  shentong?: string[];      // 已证神通（紫府期逐道）
  // ===== TASK-1（4.3）：家族代际 =====
  generation?: number;      // 李家字辈 index（木=0；非李家/凡人 = -1）
  parentId?: string;        // 父辈 NPC id（兼容旧档）
  parentIds?: string[];     // 双亲 NPC id（新档优先，保留 parentId 兼容）
  zhong?: boolean;          // 凡人后裔受符入道后标记
  lastProactiveYear?: number; // NPC 主动对话限频留痕
  /** V3.16（NPC-33）：本年度目标（轻量效用系统）与其所掷年份 */
  goal?: NpcGoal;
  goalYear?: number;
}

// ===== V3.9：NPC 修炼与破境调参（用户需求 7——控难度、减速、原著境界为上限）=====
/**
 * 修炼速度：资质速度 × 30 修为/年。
 * 原口径为 ×0.5/日 ×360 日 = ×180/年，等于中资 NPC 六七年就能攒满胎息→练气；
 * 现减速至 **1/6**：中资（talent 2，60/年）需约 10 年走完胎息六轮（门槛合计 630）。
 */
const NPC_TALENT_SPEED = [0, 1, 2, 3, 5];
const NPC_YEAR_GAIN = 30;
/**
 * 大境突破尝试冷却（年）——较 V2.11 大幅延长：
 * 练气→筑基 8 年一击、筑基→紫府 25 年、紫府→金丹 50 年（原 3/12/20）。
 * 冷却越长，NPC 越可能终老于本境，世界不出一茬一茬的真人。
 */
const NPC_BREAK_COOLDOWN: Record<number, number> = { 1: 3, 7: 8, 8: 25, 9: 50, 10: 80 };
/** 大境基础成功率（原 0.50/0.30/0.10/0.03/0.01；失败仍身陨——原著口径不改，只降尝试频率与胜算） */
const NPC_BASE_RATE: Record<number, number> = { 1: 0.45, 7: 0.18, 8: 0.06, 9: 0.02, 10: 0.005 };
/** 未著录原著境界者（后裔/新生）的资质所许上限：白毫0→胎息 … 4→金丹 */
const TALENT_REALM_CAP = [1, 7, 8, 9, 10];

/**
 * 本命境界上限（realmCap）：
 *   · 妖兽：场景难度锚，永不长进
 *   · **开局静态名录中的原著人物**：其原著境界即上限（用户裁决 V3.9）
 *   · 后裔/剧情新生（名录之外）：按资质所许（白毫所限）
 */
export function realmCapOf(npc: NPC): number {
  if (npc.gen === '妖兽') return npc.realm;
  const raw = npc.realmCap !== undefined
    ? npc.realmCap
    : isCanonNPC(npc.id)
      ? npc.realm                                    // 原著人物（含无生卒的仙人）
      : (TALENT_REALM_CAP[npc.talent] ?? 8);         // 后裔 / 剧情新生 / 动态散修：按资质所许
  /**
   * V3.27 修复（第二处口径分叉）：**本命上限不得低于其现境**。
   * 动态人物（如 `wanderer_*`）可能以高阶入场（25% 概率 7 境），而其**天赋所许**上限可能只有 1
   * ⇒ 注册表构建走 `realmCapOf()` 时会写回 1，造出 `realm 7 > cap 1` 的越界者。
   * 单点在此收口，凡取上限处（第 163 行等）一并免疫；对原著人物与妖兽**无行为变化**（cap 恒等于境界）。
   */
  return Math.max(npc.realm ?? 0, raw);
}


// ===== 模块级运行时注册表（V2.4：接入主循环需要全局可访问） =====
let currentRuntimes: Record<string, NPCRuntime> | null = null;

/**
 * 动态子嗣计数器（id 形如 `child_<year>_<counter>`）。
 * V3.10（NPC-02）：读档时须按档内已有 id 抬高（见 syncChildCounter），否则新子嗣会与旧子嗣撞 id。
 */
let childCounter = 0;

export function getNPCRuntimes(): Record<string, NPCRuntime> | null {
  return currentRuntimes;
}

/** V2.11：按NPC静态道途配初始功法（取该道筑基篇首部；无道统则不配） */
function initialGongfaFor(npc: NPC): string | undefined {
  if (!npc.dao) return undefined;
  const gf = GONGFA.find(g => g.dao === npc.dao && g.part !== '胎息篇');
  return gf?.id;
}

/** V2.11：按NPC道途配初始仙基（取该道第1道神通——与玩家铸基同规则） */
function initialXianjiFor(npc: NPC): { name: string; stId: string } | undefined {
  if (!npc.dao) return undefined;
  const st = getShentongsByDao(npc.dao)[0];
  return st ? { name: st.name, stId: st.id } : undefined;
}

// ===== TASK-1（4.3）：世代解析 =====
const CN_NUM: Record<string, number> = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
/** 从 NPC 的 gen 字段（如"八世""九世""十世"）解析李家字辈 index（木=0）；非李家返回 -1 */
function generationOf(npc: NPC): number {
  const m = npc.gen?.match(/^([一二三四五六七八九十]+)世$/);
  if (!m) return -1;
  const s = m[1];
  let n: number;
  if (s === '十') n = 10;
  else if (s.startsWith('十')) n = 10 + (CN_NUM[s[1]] || 0);
  else if (s.endsWith('十')) n = (CN_NUM[s[0]] || 1) * 10;
  else n = CN_NUM[s] || -1;
  if (n < 0) return -1;
  return n - LI_GEN_START;
}

// 初始化NPC运行时状态
export function initNPCRuntime(fresh = false): Record<string, NPCRuntime> {
  if (fresh) {
    clearDynamicNPCs();
    childCounter = 0;
  }
  const runtime: Record<string, NPCRuntime> = {};
  for (const npc of NPCS) {
    runtime[npc.id] = makeRuntime(npc);
  }
  currentRuntimes = runtime;
  return runtime;
}

/** 单个 NPC 的初始运行时（initNPCRuntime / 读档补齐共用，避免两处口径漂移） */
function makeRuntime(npc: NPC): NPCRuntime {
  return {
    id: npc.id,
    realm: npc.realm,
    minor: npc.minor,
    xw: 0,
    age: initialAgeOf(npc),
    alive: true,
    location: npc.location,
    locationUntil: 0,
    breakthroughPending: false,
    lastBreakthrough: 0,
    spouse: npc.spouse,   // 静态配偶（李项平↔田芸）
    pills: 0,
    realmCap: realmCapOf(npc),   // V3.9：本命境界上限
    // V2.11：初始修为详情——按 NPC 静态道途配功法（筑基以上配仙基/神通）
    gongfa: initialGongfaFor(npc),
    gongfaLearned: initialGongfaFor(npc) ? [initialGongfaFor(npc)!] : [],
    zhong: false,
    xianji: npc.realm >= 8 ? initialXianjiFor(npc)?.name : undefined,
    xianjiSt: npc.realm >= 8 ? initialXianjiFor(npc)?.stId : undefined,
    shentong: npc.realm >= 9 ? [initialXianjiFor(npc)?.stId || ''].filter(Boolean) : [],
    // TASK-1（4.3）：李家字辈 index（木=0）
    generation: generationOf(npc),
  };
}

/**
 * V3.11（NPC-10）：开局年龄以人物卡 `birthYear` 为锚。
 * 旧口径是 `20 + random×30`，使李木田（birthYear=-64）在第 1 年只有 20-49 岁，
 * 其寿元与原著 deathYear 系统性偏离（原著此年 65 岁）。无生卒记录者才回退随机。
 */
function initialAgeOf(npc: NPC): number {
  const by = cardMetaOf(npc.id).birthYear;
  if (by === undefined) return 20 + Math.floor(Math.random() * 30);
  const age = currentYearSafe() - by;
  return Math.max(1, age);
}

/** 取当前纪年（无 pinia 上下文时回退第 1 年——纯函数化，便于测试与引擎复用） */
function currentYearSafe(): number {
  try {
    const y = useTimeStore().year;
    return Number.isFinite(y) && y > 0 ? y : 1;
  } catch {
    return 1;
  }
}

// ===== V3.10（NPC-01/02）：运行时持久化——存档导出与读档重建 =====

/**
 * 导出运行时快照（存档用）。
 * 深拷贝一份：注册表是推演期唯一被写入的对象，直接传引用会被 Pinia 变成响应式代理，
 * 使推演中的每次字段写入都触发渲染失效（V3.9 性能重构的成果会被吃掉）。
 */
export function serializeRuntimes(): Record<string, NPCRuntime> | undefined {
  if (!currentRuntimes) return undefined;
  return JSON.parse(JSON.stringify(currentRuntimes)) as Record<string, NPCRuntime>;
}

/** 动态 NPC 静态定义（婚育新生/剧情生成者）——读档须连同定义一起恢复 */
export function getDynamicNPCs(): NPC[] {
  return NPCS.filter(n => !isCanonNPC(n.id));
}

/**
 * 动态 NPC id 形如 `child_<year>_<counter>`；childCounter 是模块级计数器，
 * 读档后若不按已存在的 id 抬高，新建子嗣会与档内旧子嗣**撞 id**（后者被静默覆盖）。
 */
function syncChildCounter(runtimes: Record<string, NPCRuntime>): void {
  let max = -1;
  for (const id in runtimes) {
    const m = /^child_\d+_(\d+)$/.exec(id);
    if (m) max = Math.max(max, Number(m[1]));
  }
  childCounter = max + 1;
}

/**
 * 读档重建运行时（NPC-02）：先重注册动态 NPC 定义，再整体覆写注册表。
 * @param runtimes  档中快照；缺省（旧档）时按全新开局初始化
 * @param dynamicNPCs 档中动态 NPC 定义
 * @returns 是否使用了档中数据（false = 旧档兜底）
 */
export function restoreNPCRuntime(
  runtimes?: Record<string, NPCRuntime>,
  dynamicNPCs?: NPC[],
): boolean {
  clearDynamicNPCs();
  childCounter = 0;
  if (dynamicNPCs?.length) {
    for (const d of dynamicNPCs) registerDynamicNPC(d);
  }
  if (!runtimes || Object.keys(runtimes).length === 0) {
    initNPCRuntime();
    return false;
  }
  const next: Record<string, NPCRuntime> = { ...runtimes };
  // 版本升级后新增的静态卡：档中没有则补建，保证场景/任务引用不落空
  for (const npc of NPCS) {
    if (!next[npc.id]) next[npc.id] = makeRuntime(npc);
  }
  currentRuntimes = next;
  syncChildCounter(next);
  return true;
}

/** 该 NPC 的道侣（运行时优先，回退静态卡）——婚配后静态卡不会随档保存，故判定必须看运行时 */
export function npcSpouseOf(npcId: string): string | undefined {
  return currentRuntimes?.[npcId]?.spouse ?? getNPC(npcId)?.spouse;
}


/**
 * V3.9：NPC 年度修炼（**性能重构**）
 *
 * 旧实现 `dailyCultivate` × 360 次/NPC/年——26 位 NPC 一年就是 9360 次函数调用，
 * 每次都做 `getNPC` + `useTimeStore()`，实测单年 NPC 推进 63ms（浏览器叠加响应式渲染后即「卡顿」）。
 * 现改为**年度聚合**：修为一次性累加，小境升级用有界循环（每个大境最多 minorCount 次）。
 *
 * 修炼/突破调参见文件上方常量：减速 1/6、冷却延长、成功率下调、达上限不再掷。
 * @returns { broke, died } 该年是否发生破境 / 身陨
 */
export function yearlyCultivate(runtime: NPCRuntime): { broke: boolean; died: boolean } {
  const npc = getNPC(runtime.id);
  if (!npc || !runtime.alive) return { broke: false, died: false };
  // 妖兽不修炼不突破（场景难度锚）
  if (npc.gen === '妖兽') return { broke: false, died: false };
  // 凡人不修炼（寿元由 yearlyAdvance 结算）
  if (runtime.realm === 0) return { broke: false, died: false };

  const speed = NPC_TALENT_SPEED[npc.talent] || 1;
  runtime.xw += speed * NPC_YEAR_GAIN;

  const gates = CULT_GATES[runtime.realm];
  if (!gates) return { broke: false, died: false };
  const r = realmOf(runtime.realm);

  // ---- 小境：一年内可连升（原为逐日判定，效果等价但只循环 gates 长度次）----
  let guard = 0;
  while (runtime.minor < r.minorCount - 1 && runtime.xw >= gates[runtime.minor] && guard++ < 64) {
    runtime.minor++;
    runtime.xw = 0;
    runtime.breakthroughPending = false;
    runtime.lastBreakthrough = useTimeStore().year;
    // V2.11：紫府小境=逐道证神通（第 minor+1 道）
    if (runtime.realm === 9 && npc.dao) {
      const st = getShentongsByDao(npc.dao)[runtime.minor];
      if (st) {
        if (!runtime.shentong) runtime.shentong = [];
        if (!runtime.shentong.includes(st.id)) runtime.shentong.push(st.id);
      }
    }
  }

  // ---- 大境：须小境圆满，且未达本命上限 ----
  const majorGate = gates[gates.length - 1];
  if (runtime.minor < r.minorCount - 1 || runtime.xw < majorGate) return { broke: false, died: false };

  const cap = runtime.realmCap ?? realmCapOf(npc);
  if (runtime.realm >= cap) {
    runtime.xw = majorGate;   // 修为封顶不清零：此身已至本命之极，不再强求
    return { broke: false, died: false };
  }
  // 冷却中：修为攒着不掷
  const time = useTimeStore();
  const cooldown = NPC_BREAK_COOLDOWN[runtime.realm] ?? 10;
  if (time.year - (runtime.lastBreakthrough || 0) < cooldown) return { broke: false, died: false };
  if (!time.breakthroughDay.ok) return { broke: false, died: false };   // 只在吉季（夏至/冬至）掷

  const next = nextRealm(runtime.realm);
  if (!next) return { broke: false, died: false };

  // V3.18（T4）：紫府巅峰 NPC 求金须有可登席位（正位 → 余位 → 闰位，择先有空者）。
  // 轻量口径：只判定席位、不改 NPC 神通结构（NPC 侧不建求金法系统）；席次全满则搁置等空缺。
  let npcSeatKind: SeatKind | null = null;
  if (runtime.realm === 9 && npc.dao) {
    const w = useWorldStore();
    for (const k of ['positive', 'residual', 'intercalary'] as SeatKind[]) {
      if (w.seatAvailable(npc.dao, k)) { npcSeatKind = k; break; }
    }
    if (!npcSeatKind) {
      runtime.xw = majorGate;   // 席次已满：此身只能停在紫府巅峰，等世上腾出位置
      return { broke: false, died: false };
    }
  }

  // V2.4 自动服丹（总纲§9.1）：大境突破前自动服用丹药，突破率+10%
  let pillBonus = 0;
  if (runtime.pills > 0) {
    runtime.pills--;
    pillBonus = 0.1;
    (runtime as any)._pillUsed = true;
  }
  const base = NPC_BASE_RATE[runtime.realm] ?? 0.02;
  // V3.16（NPC-33）：破境意愿随年度目标浮动（专志修炼 ×1.15 / 避世不出 ×0.6）
  const rate = Math.min(0.95, (base + npc.talent * 0.05 + time.breakthroughDay.bonus + pillBonus) * goalBreakthroughFactor(runtime.goal));
  if (Math.random() < rate) {
    runtime.realm = next.level;
    runtime.minor = 0;
    runtime.xw = 0;
    runtime.lastBreakthrough = time.year;
    // V3.18（T4）：NPC 登位——世界有记忆（某某真人登某道余位/闰位）
    if (next.level === 10 && npc.dao && npcSeatKind) {
      const w = useWorldStore();
      const seatCn = npcSeatKind === 'positive' ? '正位' : npcSeatKind === 'residual' ? '余位' : '闰位';
      if (w.claimSeat(npc.dao, npcSeatKind, npc.name, time.year, runtime.id)) {
        usePlayerStore().addLog(`【登位】${npc.name}求得金丹，登${npc.daoName || npc.dao}「${seatCn}」——天下席次为之改动。`, 'event');
      }
    }
    // V2.4 NPC突破紫府自动获得道号（总纲§6.2）
    if (next.level >= 9 && !runtime.daoHao) {
      runtime.daoHao = genNpcDaoHao(npc.name, npc.dao);
    }
    // V2.11：突破同步修为详情——筑基铸仙基 / 紫府证神通（与玩家同规则）
    if (next.level === 8 && npc.dao) {
      const st = getShentongsByDao(npc.dao)[0];
      if (st) {
        runtime.xianji = st.name;
        runtime.xianjiSt = st.id;
      }
    } else if (next.level === 9 && npc.dao) {
      // 仙基化为第一道神通，此后紫府小境逐道证
      const first = getShentongsByDao(npc.dao)[0];
      if (first) {
        if (!runtime.shentong) runtime.shentong = [];
        if (!runtime.shentong.includes(first.id)) runtime.shentong.push(first.id);
      }
    }
    return { broke: true, died: false };
  }
  // V2.10：大境突破失败（原著：掷骜突破不成则亡——与玩家求金同构）
  // V3.12（NPC-35）：改为**分档结算**，依据原著词频——
  //   身死道消 42（主流）/ 反噬 23（借道越阶）/ 走火入魔 2（罕见）；
  //   「兵解」在原著是「六轮兵解铸成一道仙基」的筑基流程，**不作死法**；「尸解」原著 0 次，废弃。
  // 注：NPC 无「道途/席位」建模（`NPC` 接口无 daoPath/goldType），故按主流口径处理——
  // 紫金道求金不成即死；高境另可命中「收线/转世」。分级表在玩家侧才完整生效（那里有 daoPath/goldType）。
  // 若日后为 NPC 补上服气养性道，只需在此处传 npc.daoPath 即可自动分流。
  const outcome = resolveBreakthroughOutcome({
    targetRealm: next.level,
    npcId: runtime.id,
    isQiuJin: next.level >= 10,   // 紫府→金丹（及以上）才是「求金」；此前的大境失败只折修为
  });
  if (outcome.fatal) {
    runtime.alive = false;
    runtime.deathReason = outcome.label;
    return { broke: false, died: true };
  }
  // 不死：按档处理（反噬=大境跌落并留道伤 / 道行受阻=只清修为）
  if (outcome.realmDrop > 0) {
    const fallen = nextRealm(runtime.realm) ? runtime.realm - 1 : runtime.realm;   // 大境跌一级
    runtime.realm = Math.max(1, fallen);
    runtime.minor = 0;
    runtime.xw = 0;
    runtime.alive = true;
    (runtime as any)._daoScar = true;
  } else {
    runtime.minor = 0;
    runtime.xw = 0;
  }
  runtime.lastBreakthrough = time.year;
  (runtime as any)._failedOutcome = outcome.kind;
  return { broke: false, died: false };
}

/**
 * @deprecated V3.9：逐日修炼已由 `yearlyCultivate` 接管（性能）。
 * 保留此函数仅为兼容旧调用：按 1/360 年增益折算，不掷突破。
 */
export function dailyCultivate(runtime: NPCRuntime): { broke: boolean; died: boolean } {
  const npc = getNPC(runtime.id);
  if (!npc || !runtime.alive || npc.gen === '妖兽' || runtime.realm === 0) return { broke: false, died: false };
  runtime.xw += ((NPC_TALENT_SPEED[npc.talent] || 1) * NPC_YEAR_GAIN) / 360;
  return { broke: false, died: false };
}


// 每年自动推进（年龄+寿元检查）
export function yearlyAdvance(runtime: NPCRuntime): { died: boolean; reason?: string } {
  const npc = getNPC(runtime.id);
  if (!npc || !runtime.alive) return { died: false };

  // V2.10：野怪不老死不遇意外（修为随场景固定，只可被玩家斩杀）
  if (npc.gen === '妖兽') return { died: false };

  runtime.age++;

  // V3.11（NPC-08）：人物卡已定死亡年者，寿元与意外一律让位——生死时点归策划，不归随机数。
  // （否则李木田／凡人寿元 70 会在 XJ6 老死，而原著是 XJ20；李尺泾也可能被 0.5% 意外提前带走）
  if (lifespanOwnedByCard(runtime.id)) return { died: false };

  const r = realmOf(runtime.realm);
  const life = r.life === Infinity ? 9999 : r.life;
  if (runtime.age >= life) {
    runtime.alive = false;
    runtime.deathReason = '寿元已尽';
    return { died: true, reason: '寿元已尽' };
  }

  // 随机死亡（战死/意外，原著中李长湖被刺杀）
  // V3.11：rewrite='none' 是红线（不得被随机改写生死），不再参与随机意外
  if (allowsRandomDeath(runtime.id) && Math.random() < 0.005 && runtime.realm < 8) {
    runtime.alive = false;
    runtime.deathReason = '意外身亡';
    return { died: true, reason: '意外身亡' };
  }

  return { died: false };
}

/**
 * V3.11（NPC-08）：原著死亡年引擎强制（GDD-09 年表 / GDD-10 §1.2 红线）。
 *
 * 此前 `isNpcScriptedDead()` 已实现却零调用——`deathYear` 全靠手写事件（m13 等）覆盖，
 * 人物卡的硬口径等于空转。现改为年度推进的**第一步**：到期即身故，走 `obituaryOf()` 讣告。
 *
 * rewrite 分支（GDD-10 §1.2）：
 *   · none    原著主角/硬死亡——**无条件执行**，玩家不可改写（红线）
 *   · process 原著配角——可延后（玩家干预留痕 worldFlags[`delay_death_<id>`] = 延后年数），但不可取消死亡事实
 *   · fate    原著未写死的路人——不强制，交回随机与玩家
 * @returns 本年是否因原著命数身故
 */
export function applyScriptedDeath(runtime: NPCRuntime, year: number): boolean {
  if (!runtime.alive) return false;
  const meta = cardMetaOf(runtime.id);
  if (meta.deathYear === undefined) return false;
  if (meta.rewrite === 'fate') return false;

  const player = usePlayerStore();
  const delay = meta.rewrite === 'process' ? delayedYearsOf(runtime.id) : 0;
  if (year < meta.deathYear + delay) return false;

  runtime.alive = false;
  runtime.deathReason = delay > 0 ? '原著命数（已延后）' : '原著命数已至';
  const npc = getNPC(runtime.id);
  const fallback = `${npc?.name || runtime.id}${runtime.deathReason}`;
  player.addLog(`【生死簿】${obituaryOf(runtime.id, fallback)}`, 'death');
  return true;
}

/** 玩家为某 NPC 争取到的延后年数（关键事件留痕；无则 0） */
function delayedYearsOf(npcId: string): number {
  try {
    const v = usePlayerStore().worldFlags?.[`delay_death_${npcId}`];
    return typeof v === 'number' && v > 0 ? v : 0;
  } catch {
    return 0;
  }
}

/**
 * V3.11（NPC-09）：该 NPC 在此刻是否「在世且已入局」。
 * 供场景列表/对话入口使用——appearWindow 未到者（如第 1 年的司元白、第 40 年前的杨判）不得出现在眼前。
 */
export function isNpcPresent(npcId: string, year?: number): boolean {
  const y = year ?? currentYearSafe();
  if (!isNpcActive(npcId, y)) return false;
  const rt = currentRuntimes?.[npcId];
  return rt ? rt.alive : true;
}

/** 按季取 NPC 的代表活动文本；只展示 schedule，不从文案推断场景。 */
export function activityOf(npcOrId: NPC | string, season = 0): string | undefined {
  const npc = typeof npcOrId === 'string' ? getNPC(npcOrId) : npcOrId;
  if (!npc?.schedule) return undefined;
  const slots: (keyof NonNullable<NPC['schedule']>)[] = ['morning', 'noon', 'evening', 'night'];
  return npc.schedule[slots[((season % slots.length) + slots.length) % slots.length]];
}

/** 位置到期时回到巢穴；任务落位通过 locationUntil 显式授权离巢。 */
function returnToLairIfExpired(runtime: NPCRuntime, year: number): boolean {
  if (runtime.locationUntil <= 0 || year < runtime.locationUntil) return false;
  const npc = getNPC(runtime.id);
  if (npc?.lair) runtime.location = npc.lair;
  runtime.locationUntil = 0;
  return true;
}

// ===== V3.16（NPC-33）：年度目标（轻量效用系统）=====

/**
 * 组装目标上下文——**纯本地判断**（一次 `realmOf` 查表），不解析任何 store。
 * 这是年度循环里的热路径，性能纪律见 `yearlyAutoInteract` 的注释。
 */
function goalContextOf(r: NPCRuntime, npc: NPC): GoalContext {
  const life = realmOf(r.realm).life;
  const cap = r.realmCap ?? realmCapOf(npc);
  return {
    realm: r.realm,
    age: r.age,
    life,
    capped: r.realm >= cap,
    talent: npc.talent,
    personality: npc.personality,
    pills: r.pills,
    hasSpouse: !!r.spouse,
  };
}

/**
 * 掷本年度目标。**同年幂等**：同一年被多次推进（按季推演内部会多次走到年度钩子）时不改主意，
 * 否则 NPC 会在一年之内反复横跳、行为反而更不可解释。
 */
export function rollYearlyGoal(r: NPCRuntime, npc: NPC, year: number): NpcGoal {
  if (r.goalYear === year && r.goal) return r.goal;
  r.goal = rollGoal(goalContextOf(r, npc));
  r.goalYear = year;
  return r.goal;
}

/** 该 NPC 当前目标的古风说法（供纪事/UI 展示，无目标时回退身份） */
export function goalLabelOf(npcOrId: NPC | string): string | undefined {
  const id = typeof npcOrId === 'string' ? npcOrId : npcOrId.id;
  const g = currentRuntimes?.[id]?.goal;
  return g ? GOAL_LABEL[g] : undefined;
}

// NPC场景移动（V2.7：定向游走——只在当前场景的邻接出口间移动，不再全图乱跳）
// 原著依据：李项平坊市打听、顾老山脚搭棚、李尺泾第5年赴青池宗——NPC 活动半径有其地缘
export function npcMove(runtime: NPCRuntime, availableScenes: string[], year = currentYearSafe()) {
  if (!runtime.alive) return;
  returnToLairIfExpired(runtime, year);
  const npc = getNPC(runtime.id);
  // 敌对 NPC/妖兽只有被任务显式落位后才可离巢，平时不得随机游走。
  if (npc && (npc.stance === 'enemy' || npc.gen === '妖兽') && runtime.locationUntil <= 0) return;
  if (runtime.locationUntil > 0) return;
  // 30%概率移动至当前场景的合法邻接出口；无出口或非法 ID 时留在原地。
  // V3.16（NPC-33）：概率由**年度目标**调制（避世者 0、访友者 0.75、闭关者 0.12）。
  const valid = availableScenes.filter(id => SCENES.some(s => s.id === id));
  if (Math.random() < goalMoveChance(runtime.goal) && valid.length > 0) {
    runtime.location = valid[Math.floor(Math.random() * valid.length)];
  }
}

/** V2.7：某NPC当前可去的场景（邻接表：当前场景的exits；留守=不动） */
export function adjacentScenesOf(location: string): string[] {
  const cur = SCENES.find(s => s.id === location);
  if (!cur) return [];
  return [...cur.exits];
}

// ===== V2.4 新增：自动获取资源丹药（总纲§9.1） =====
// 按境界岁入折算：练气2/筑基5/紫府12（灵石级），折算为丹药获取概率
function yearlyGainResources(runtime: NPCRuntime): number {
  if (!runtime.alive || runtime.realm === 0) return 0;
  let chance = runtime.realm >= 9 ? 0.6 : runtime.realm >= 8 ? 0.5 : runtime.realm >= 7 ? 0.3 : 0.2;
  let bonus = 0;
  // V3.16（NPC-33）：本年目标为「四处寻丹」者，更常跑药摊、且一次多得一炉
  if (runtime.goal === 'seek_pill') { chance = Math.min(0.9, chance * 1.5); bonus = 1; }
  else if (runtime.goal === 'seclude') chance *= 0.4;   // 避世者不出门采买
  if (Math.random() < chance) {
    const n = (runtime.realm >= 8 ? 1 + Math.floor(Math.random() * 2) : 1) + bonus;
    runtime.pills += n;
    return n;
  }
  return 0;
}

/**
 * V2.4 自动交互（总纲§9.1，原著：论道/交易/结怨）。
 *
 * **性能纪律（V3.15）**：本函数在年度循环里被调用，年份必须由调用方**显式传入**——
 * 旧写法在交互循环内部调 `useTimeStore()`，等于每年多出 N 次 store 解析。
 * CPU profile 显示年度推演的自耗时大头正是 Pinia 的 `useStore`（而非业务逻辑），
 * 故凡年度路径上的年份/玩家引用一律由 `batchYearlyAdvance` 统一下传。
 */
const INTERACT_TYPES = [
  { kind: '论道', text: (a: string, b: string) => `${a}与${b}坐而论道，互有所得` },
  { kind: '交易', text: (a: string, b: string) => `${a}与${b}互通有无，易得丹药灵材` },
  { kind: '切磋', text: (a: string, b: string) => `${a}与${b}切磋一番，点到即止` },
  { kind: '结怨', text: (a: string, b: string) => `${a}与${b}因灵材归属结怨` },
];

function yearlyAutoInteract(runtimes: Record<string, NPCRuntime>, year: number): string[] {
  const logs: string[] = [];
  const alive = Object.values(runtimes).filter(r => {
    if (!r.alive) return false;
    const n = getNPC(r.id);              // 取一次，避免同一 NPC 重复查表两次
    // 旧式裸档可能只留运行态，缺静态人物卡者不参与交互。
    return !!n && n.stance !== 'enemy' && n.gen !== '妖兽';
  });
  // 按位置分组
  const byLoc: Record<string, NPCRuntime[]> = {};
  for (const r of alive) {
    (byLoc[r.location] = byLoc[r.location] || []).push(r);
  }
  for (const loc in byLoc) {
    const group = byLoc[loc];
    if (group.length < 2) continue;
    // V2.5 世界活性调参（总纲§12 信号C）：每地点40%概率发生交互，至多2轮（原15%×1轮挂机过静）
    const rounds = Math.random() < 0.4 ? (Math.random() < 0.3 ? 2 : 1) : 0;
    for (let i = 0; i < rounds; i++) {
      const a = group[Math.floor(Math.random() * group.length)];
      let b = group[Math.floor(Math.random() * group.length)];
      if (a.id === b.id) b = group[(group.indexOf(a) + 1) % group.length];
      const npcA = getNPC(a.id)!;
      const npcB = getNPC(b.id)!;
      // V3.16（NPC-33）：交互类型由发起者的年度目标加权（访友者多论道切磋、寻丹者多交易、
      // 避世者权重全 0 —— 直接退出社交）。
      const weights = INTERACT_TYPES.map(t => goalInteractWeight(a.goal, t.kind));
      const wTotal = weights.reduce((s, x) => s + x, 0);
      if (wTotal <= 0) continue;
      let wr = Math.random() * wTotal;
      let ti = 0;
      for (let k = 0; k < weights.length; k++) { wr -= weights[k]; if (wr <= 0) { ti = k; break; } }
      const t = INTERACT_TYPES[ti];
      const delta = t.kind === '论道' ? 3 : t.kind === '交易' ? 2 : t.kind === '切磋' ? 1 : -5;
      const bondKind = t.kind === '结怨' ? '仇敌' : t.kind === '切磋' ? '同门' : '同盟';
      if (!recordBondInteraction(a.id, b.id, bondKind, year, delta)) continue;
      logs.push(`【NPC交互】${t.text(npcA.name, npcB.name)}`);
      if (t.kind === '交易' && Math.random() < 0.5) a.pills++;
    }
  }
  return logs;
}

// ===== V2.5 新增：凡人NPC年度动态（世界活性来源，总纲§12 信号C） =====
const MORTAL_DYNAMICS: Record<string, string[]> = {
  '族长': ['李木田率族人演练越兵战法，喊杀声震后山。', '李木田巡视田产，佃户交租井然。'],
  '村中先生': ['韩文许在祠堂开蒙授课，讲越国风土人情。', '韩文许翻晒藏书，又与人说起十二岁那年见过的仙人。'],
};
// V3.12（NPC-37）：原 `default` 池只有 5 条，长程推演重复率极高。
// 通用生活质感已下沉到 event-texts.ts 的 `mortal` 池（42+ 条，原著语感），此处只留角色专属。

function yearlyMortalDynamics(runtimes: Record<string, NPCRuntime>): string[] {
  const logs: string[] = [];
  for (const id in runtimes) {
    const r = runtimes[id];
    if (!r.alive || r.realm !== 0) continue;
    const npc = getNPC(id);
    if (!npc || npc.stance === 'enemy' || npc.gen === '妖兽') continue;
    if (Math.random() < 0.35) {
      const pool = MORTAL_DYNAMICS[npc.role];
      logs.push(`【村中动态】${pool ? pool[Math.floor(Math.random() * pool.length)] : randomMortalText()}`);
    }
  }
  return logs;
}

// ===== V2.4 新增：自动结婚生子（总纲§9.1） =====
// TASK-1（4.3）：字辈谱系改为 data/names.ts 的 LI_GENERATIONS（木→长→通→项→尺→玄→渊→曦…）
const MAX_DYNAMIC_CHILDREN = 60;
const MAX_CHILDREN_PER_GENERATION = 6;
const MAX_DYNAMIC_WANDERERS = 24;
const PROACTIVE_COOLDOWN_YEARS = 3;

/**
 * V3.14（策划裁决 2026-09-22）：婚配年龄下限 **14**。
 * 原著依据：「黎泾村男女十三五结婚」（十三至十五成婚，A 级），故 14 落在原著区间内。
 * 注意与「育龄」区分：`yearlyChildBirth` 仍从 16 岁起算（婚配与生育分开建模）。
 */
export const MARRY_MIN_AGE = 14;

function canMarry(r: NPCRuntime): boolean {
  const npc = getNPC(r.id);
  if (!npc || !r.alive || r.spouse) return false;
  if (!npc.gender || npc.gen === '妖兽' || npc.stance === 'enemy') return false;
  return r.age >= MARRY_MIN_AGE;
}

function yearlyMarriage(runtimes: Record<string, NPCRuntime>): string[] {
  const logs: string[] = [];
  const singles = Object.values(runtimes).filter(canMarry);
  for (const a of singles) {
    if (a.spouse) continue;  // 可能本轮刚成婚
    const npcA = getNPC(a.id)!;
    const candidates = singles.filter(b => {
      if (b.id === a.id || b.spouse) return false;
      const npcB = getNPC(b.id)!;
      return npcB.gender !== npcA.gender && b.location === a.location;
    });
    if (candidates.length === 0) continue;
    if (Math.random() < 0.05) {  // 5%/年
      const b = candidates[Math.floor(Math.random() * candidates.length)];
      const npcB = getNPC(b.id)!;
      a.spouse = b.id;
      b.spouse = a.id;
      logs.push(`【NPC结姻】${npcA.name}与${npcB.name}结为道侣！`);
    }
  }
  return logs;
}

function yearlyChildBirth(runtimes: Record<string, NPCRuntime>, year: number): string[] {
  const logs: string[] = [];
  const dynamicCount = Object.keys(runtimes).filter(id => id.startsWith('child_')).length;
  if (dynamicCount >= MAX_DYNAMIC_CHILDREN) return logs;

  const generationCounts: Record<number, number> = {};
  for (const r of Object.values(runtimes)) {
    if (!r.id.startsWith('child_') || r.generation === undefined || r.generation < 0) continue;
    generationCounts[r.generation] = (generationCounts[r.generation] || 0) + 1;
  }
  const couples = Object.values(runtimes).filter(r => {
    const npc = getNPC(r.id);
    return r.alive && r.spouse && npc?.gender === '女' && r.age >= 16 && r.age <= 45;
  });
  for (const wife of couples) {
    if (Object.keys(runtimes).filter(id => id.startsWith('child_')).length >= MAX_DYNAMIC_CHILDREN) break;
    const husband = runtimes[wife.spouse!];
    if (!husband || !husband.alive) continue;
    const npcH = getNPC(husband.id);
    if (!npcH) continue;
    const npcW = getNPC(wife.id)!;
    const isLi = npcH.name[0] === '李' && husband.generation !== undefined && husband.generation >= 0;
    const genIndex = isLi ? husband.generation! + 1 : -1;
    if (isLi && (generationCounts[genIndex] || 0) >= MAX_CHILDREN_PER_GENERATION) continue;
    if (Math.random() >= 0.08) continue;
    const gender: '男' | '女' = Math.random() < 0.5 ? '男' : '女';
    // V3.26（阶段 D / D2 分流点 #5）：轨道 B **禁用李家字辈**——架空世界用通用姓库随机名
    const useLiGen = isLi && !isTrackB();
    const childName = useLiGen ? liName(genIndex) : randomName(npcH.name[0]);
    const childGen = isLi ? liGenCn(genIndex) : '新一代';
    const talent = isLi ? inheritTalent(npcH.talent, npcW.talent) : Math.max(0, randomTalent());
    const childId = `child_${year}_${childCounter++}`;
    const childNPC: NPC = {
      id: childId, name: childName, gen: childGen,
      role: `${npcH.name}之${gender === '男' ? '子' : '女'}`, gender,
      realm: 0, minor: 0, dao: npcH.dao, daoName: npcH.daoName, talent,
      daohui: Math.max(1, Math.round((npcH.daohui + npcW.daohui) / 2)),
      personality: '温和', likes: [], dislikes: [], relationship: 60,
      stance: npcH.stance === 'enemy' ? 'neutral' : 'ally', location: wife.location,
      desc: `${npcH.name}与${npcW.name}之${gender === '男' ? '子' : '女'}，${isLi ? `${childGen}${childName.slice(2)}名` : '新生代'}。`, events: [],
    };
    registerDynamicNPC(childNPC);
    runtimes[childId] = {
      id: childId, realm: 0, minor: 0, xw: 0, age: 0, alive: true,
      location: wife.location, locationUntil: 0, breakthroughPending: false, lastBreakthrough: 0, pills: 0,
      generation: genIndex, parentId: husband.id, parentIds: [husband.id, wife.id], realmCap: TALENT_REALM_CAP[talent] ?? 8,
      gongfaLearned: [], zhong: false,
    };
    // V3.16（NPC-33）：当年新生亦有其年度目标（不变量：在世者必有本年目标）
    rollYearlyGoal(runtimes[childId], childNPC, year);
    if (isLi) generationCounts[genIndex] = (generationCounts[genIndex] || 0) + 1;
    const zi = isLi ? `「${childName.slice(1, 2)}」字辈` : '';
    logs.push(`【NPC添丁】${npcH.name}与${npcW.name}诞下一${gender === '男' ? '子' : '女'}，取名${childName}${zi ? `（${zi}）` : ''}！`);
  }
  return logs;
}

/** NPC-30：凡人后裔在 6-12 岁且白毫达标时受符入道；功法/存档均写入运行时。 */
function yearlyMortalAwakening(runtimes: Record<string, NPCRuntime>): string[] {
  const logs: string[] = [];
  for (const r of Object.values(runtimes)) {
    if (!r.alive || r.realm !== 0 || r.age < 6 || r.age > 12 || (r.zhong ?? false)) continue;
    const npc = getNPC(r.id);
    if (!npc || npc.talent < 1 || !r.id.startsWith('child_')) continue;
    if (Math.random() >= 0.35) continue;
    r.realm = 1; r.minor = 0; r.xw = 0; r.zhong = true;
    const gf = initialGongfaFor(npc);
    if (gf) { r.gongfa = gf; r.gongfaLearned = [gf]; }
    logs.push(`【NPC受符】${npc.name}年方${r.age}，白毫初显，玄珠入窍，踏入胎息修行。`);
  }
  return logs;
}

/** NPC-29：年度低概率引入散修，人口有界且使用同一运行时/存档路径。 */
/**
 * V3.28（阶段 D / D4）：**按出身模板生成一名动态人物**（可被门禁直接调用以便批量特性断言）。
 * 与既有 `yearlyWandererArrival` 的唯一区别：来路（道途/落脚/背景/性格）由 `data/npc_origins.ts` 数据驱动，
 *   且**背景允许为空**——"无背景"是用户意见 1.9 的正面要求，不是数据缺失。
 * @param rng 可注入随机源（门禁确定性复现）
 * @returns 生成的 NPC（已登记进动态名录）与运行时条目
 */
export function spawnDynamicWanderer(
  runtimes: Record<string, NPCRuntime>,
  year: number,
  rng: () => number = Math.random,
): { npc: NPC; runtime: NPCRuntime } {
  const origin = pickDynOrigin(rng);
  const surname = randomSurname(rng);
  const id = `wanderer_${year}_${childCounter++}`;
  const realm = rollDynRealm(origin, rng);
  const dao = rollDynDao(origin, rng);
  const loc = rollDynLocation(origin, rng);
  const npc: NPC = {
    id, name: randomName(surname, rng), gen: origin.gen, role: origin.role, gender: rng() < 0.5 ? '男' : '女',
    realm, minor: Math.floor(rng() * (realm === 1 ? 6 : 4)), dao, daoName: (ALL_DAO.find(d => d.id === dao)?.name) || dao,
    talent: randomTalent(rng), daohui: 1 + Math.floor(rng() * 3), personality: rollDynPersonality(origin, rng),
    likes: ['清静'], dislikes: ['强买强卖'],
    relationship: 50, stance: 'neutral', location: loc,
    desc: rollDynDesc(origin, rng),     // ⚠ 可为空串（无背景）
    events: [],
  };
  registerDynamicNPC(npc);
  const runtime: NPCRuntime = {
    id, realm, minor: npc.minor, xw: 0, age: 20 + Math.floor(rng() * 30), alive: true,
    location: loc, locationUntil: year + 2, breakthroughPending: false, lastBreakthrough: 0, pills: 0,
    // V3.22 修复：上限原写作 `realm`（出生境界即上限），但卡片侧 `realmCapOf()` 按**天赋**给上限
    //   （天赋 0 ⇒ 1）——两处口径不一致，任何一次「以卡片重建运行时」都会造出
    //   `realm 7 > realmCap 1` 的越界者（实测出现 `wanderer_4_0(realm 7 > cap 1)`）。
    //   取两者的较大值：散修既已修到此境，其本命上限不得低于此境。
    realmCap: Math.max(realm, TALENT_REALM_CAP[npc.talent] ?? 8),
    gongfa: initialGongfaFor(npc), gongfaLearned: initialGongfaFor(npc) ? [initialGongfaFor(npc)!] : [], zhong: false,
    dynOrigin: origin.id,
  };
  runtimes[id] = runtime;
  return { npc, runtime };
}

function yearlyWandererArrival(runtimes: Record<string, NPCRuntime>, year: number): string[] {
  const logs: string[] = [];
  const count = Object.keys(runtimes).filter(id => id.startsWith('wanderer_')).length;
  if (count >= MAX_DYNAMIC_WANDERERS || Math.random() >= 0.04) return logs;
  // V3.28（D4）：生成逻辑收敛到 `spawnDynamicWanderer`（数据驱动来路，背景可为空）
  const { npc, runtime } = spawnDynamicWanderer(runtimes, year);
  rollYearlyGoal(runtime, npc, year);        // V3.16（NPC-33）：新入局者亦有本年目标
  logs.push(`【来客】${npc.role}${npc.name}来到${npc.location === 'anli_county' ? '安黎县坊市' : '大黎山脚'}落脚。`);
  return logs;
}

/** NPC-28：满足条件时主动投递话题；以年份限频，避免每季重复骚扰。 */
function yearlyProactiveDialogues(runtimes: Record<string, NPCRuntime>, year: number): string[] {
  const player = usePlayerStore();
  const logs: string[] = [];
  // V3.16（NPC-32）：「此事未了」的仇怨 → 亲族映射。**一次构建、循环内纯查表**
  //（性能纪律：不得在年度循环里对每个 NPC 重复解析世界旗标与亲缘表）
  const revengeKin = pendingRevengeKin();
  // V3.15 性能纪律：`player.getNPCRelation` / 记忆查询都是 Pinia 访问，
  // 放在纯本地判断之后按需取值（旧写法对**每个** NPC 每年都取一次好感度）。
  for (const r of Object.values(runtimes)) {
    if (!r.alive || r.lastProactiveYear !== undefined && year - r.lastProactiveYear < PROACTIVE_COOLDOWN_YEARS) continue;
    const npc = getNPC(r.id);
    if (!npc || npc.gen === '妖兽') continue;
    // 敌对 NPC 平时不主动搭话；**唯一例外**是"仇家上门质问"（下一条 else if）——
    // 那是本项目的既定语义（P2-1 结怨要有后果），而非把敌人放进社交层。
    const enemy = npc.stance === 'enemy';
    const life = realmOf(r.realm).life;
    let text: string | undefined;
    if (!enemy && life !== Infinity && life - r.age <= 3) {
      text = `${npc.name}将你请到近前，托付身后之事：「我年岁已高，若有不测，还望照看${npc.role}。」`;
    } else if (player.npcMemory?.[r.id]?.flags?.includes('killed_kin')) {
      // 你亲手所杀之人的亲族（写入者：relationship.propagateNpcDeath）
      text = `${npc.name}拦住你的去路，眼中含怒：「亲族之仇，今日当有个说法。」`;
    } else if (revengeKin[r.id]) {
      // V3.16（NPC-32）：死者亲族/同门上门质问（消费者：succession 写下的 revenge_<id> 世界旗标）
      const victim = getNPC(revengeKin[r.id]);
      text = `${npc.name}拦住你的去路，眼中含怒：「${victim?.name || '亲人'}之死，今日当有个说法。」`;
    } else if (!enemy && r.location === player.location && player.getNPCRelation(r.id) >= 81) {
      text = `${npc.name}主动邀你论道：「道友可愿同坐片刻，印证彼此所得？」`;
    }
    if (!text) continue;
    r.lastProactiveYear = year;
    logs.push(`【NPC主动】${text}`);
  }
  return logs;
}

// 批量执行年度NPC推进
export function batchYearlyAdvance(runtimes: Record<string, NPCRuntime>): { breakthroughs: string[]; deaths: { id: string; name: string; reason: string }[] } {
  const player = usePlayerStore();
  const time = useTimeStore();
  const breakthroughs: string[] = [];
  const deaths: { id: string; name: string; reason: string }[] = [];

  for (const id in runtimes) {
    const r = runtimes[id];
    if (!r.alive) continue;
    const npc = getNPC(id);
    if (!npc) continue;

    // V3.11（NPC-08）：原著死亡年硬约束——先于寿元/意外结算（GDD-09 年表）
    // V3.26（阶段 D / D2 分流点 #2）：**轨道 B 不调用**——架空世界没有"原著命数"这回事。
    //   函数本体保留（轨道 A 与既有断言继续依赖它，一行不改）。
    if (!isTrackB() && applyScriptedDeath(r, time.year)) {
      deaths.push({ id, name: npc.name, reason: r.deathReason || '原著命数已至' });
      handleNpcDeathSuccession(id, time.year);   // V3.16（NPC-32）：承继 / 势衰 / 结怨
      continue;
    }

    // 年度推进
    const result = yearlyAdvance(r);
    if (result.died) {
      deaths.push({ id, name: npc.name, reason: result.reason || '未知' });
      // V3.6（GDD-10 §5）：优先用人物卡讣告（一句话，不独白）
      const obit = obituaryOf(id, `${npc.name}（${npc.role}）${result.reason}`);
      player.addLog(`【生死簿】${obit}`, 'death');
      handleNpcDeathSuccession(id, time.year);   // V3.16（NPC-32）
    } else {
      // V2.4 自动获取资源丹药
      rollYearlyGoal(r, npc, time.year);   // V3.16（NPC-33）：先定本年度目标，再据此行动
      yearlyGainResources(r);
      // V3.9：年度修炼一次算清（原为 360 次逐日调用——年度推演的主要卡顿源）
      const r2 = yearlyCultivate(r);
      if (r2.broke) {
        breakthroughs.push(id);
        const pillNote = (r as any)._pillUsed ? '（服丹助破）' : '';
        (r as any)._pillUsed = false;
        const titleNote = r.daoHao && r.realm >= 9 ? `，道号「${r.daoHao}真人」` : '';
        player.addLog(`【破境】${npc.name} 突破至 ${realmOf(r.realm).name}${pillNote}${titleNote}！`, 'breakthrough');
      } else if (r2.died) {
        deaths.push({ id, name: npc.name, reason: r.deathReason || '未知' });
        const obit = obituaryOf(id, `${npc.name}（${npc.role}）${r.deathReason}`);
        player.addLog(`【生死簿】${obit}`, 'death');
        handleNpcDeathSuccession(id, time.year);   // V3.16（NPC-32）
      }
      // V2.7 自动移动接入主循环：邻接定向游走（原地/邻接场景，互斥存在）
      // V3.15：年份显式下传——不再让 npcMove 走 default 参数里的 currentYearSafe()，
      // 否则每 NPC 每年都要重新解析一次 Pinia store（见 yearlyAutoInteract 处的性能纪律）。
      npcMove(r, adjacentScenesOf(r.location), time.year);
    }
  }

  // V2.5 社交层：交互/结姻/添丁/凡人动态（每年上限6条，防日志刷屏；密度按总纲§12信号C校准）
  // V3.16：**主动投递（托孤/寻仇/论道）置于最前**——它是限频的、玩家必须看见的"有人找你"，
  //   此前排在第七位，长年被 `.slice(0, 6)` 挤掉（等于白做）。
  const socialLogs = [
    ...yearlyProactiveDialogues(runtimes, time.year),
    ...yearlyAutoInteract(runtimes, time.year),
    ...yearlyMarriage(runtimes),
    ...yearlyChildBirth(runtimes, time.year),
    ...yearlyMortalAwakening(runtimes),
    ...yearlyWandererArrival(runtimes, time.year),
    ...driftRelations(time.year),          // V3.16（NPC-18a）：长期不往来 → 好感逐年回落
    ...yearlyMortalDynamics(runtimes),
  ].slice(0, 6);
  for (const text of socialLogs) {
    player.addLog(text, 'social');
  }

  return { breakthroughs, deaths };
}
