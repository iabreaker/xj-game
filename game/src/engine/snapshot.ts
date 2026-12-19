/**
 * engine/snapshot.ts — 存档快照的**唯一出入口**（V3.22 / A0）
 *
 * 为什么要有这一层（而不是让各处自己拼）：
 *   此前「云存档码」的打包逻辑散在 `TopBar.vue` 里（`{...player.$state, factionRuntimes,
 *   npcRuntimes, dynamicNPCs}`），而本地槽位 API 又是另一套（只存 PlayerState）且零引用。
 *   两条路径不一致 ⇒ 直接接线槽位就会复现 V3.10 测评的三条 P1 缺陷（时间/任务/世界状态不随档）。
 *   现在**存档码、槽位存档、自动存档三者共用本文件的两个函数**，口径只有一份。
 *
 * 纪律（改动本文件前必读）：
 *   1. 恢复**不得**用 `$patch` —— Pinia 的 `$patch` 对嵌套对象是**合并**而非替换，
 *      新局的残留键会与档中数据叠加（V3.10 测评 BUG-02 的成因）。此处逐键深拷贝赋值。
 *   2. `time` 是独立 store，必须显式恢复；只恢复 player 会出现"时空撕裂"（BUG-01）。
 *   3. 玩家运行时字段（npcRuntimes / dynamicNPCs）**只在快照顶层**，不写回 player 状态，
 *      避免与 `npc_ai` 模块级注册表双写（铁律 2）。
 */
import type { PlayerState } from '@/stores/types';
import type { GameSnapshot } from '@/engine/save';
import { saveToSlot, loadFromSlot } from '@/engine/save';
import { usePlayerStore } from '@/stores/player';
import { useFactionStore } from '@/stores/faction';
import { useTimeStore } from '@/stores/time';
import { useEventStore, findEventById, type GameEvent } from '@/stores/event';
import { useWorldStore } from '@/stores/world';
import { serializeRuntimes, getDynamicNPCs, restoreNPCRuntime } from '@/engine/npc_ai';
import { validProgress } from './seasons';
import { validPrologue } from './wangyue';
import { useCombatStore } from '../stores/combat';
import { GAME_VERSION } from '@/version';

/** 当前快照格式版本 */
export const SNAPSHOT_V = 1;

/** 深拷贝（快照只含 JSON 安全数据；存档码本身即 JSON 往返） */
function deep<T>(v: T): T {
  return v === undefined || v === null ? v : (JSON.parse(JSON.stringify(v)) as T);
}

/**
 * 归一化：旧格式（V3.21 及以前，顶层即 PlayerState 字段）→ 新快照。
 * 旧档兼容的关键——`XJ1.` 前缀的旧存档码导入后走这里。
 */
export function normalizeSnapshot(raw: unknown): GameSnapshot {
  const anyRaw = (raw || {}) as Record<string, any>;
  if (anyRaw.player && typeof anyRaw.player === 'object') {
    return {
      v: anyRaw.v ?? SNAPSHOT_V,
      savedAt: anyRaw.savedAt ?? 0,
      saveVersion: anyRaw.saveVersion ?? '未知',
      ...anyRaw,
    } as GameSnapshot;
  }
  // 旧格式：顶层就是玩家状态；势力/NPC 运行时同样在顶层
  const { factionRuntimes, npcRuntimes, dynamicNPCs, ...playerPart } = anyRaw;
  return {
    v: 0,
    savedAt: 0,
    saveVersion: '≤0.3.21 · 旧格式',
    player: playerPart as PlayerState,
    factionRuntimes,
    npcRuntimes,
    dynamicNPCs,
  } as GameSnapshot;
}

/** 快照标签（槽位列表直接渲染，无须解包 data） */
export function slotLabelOf(): string {
  const player = usePlayerStore();
  const time = useTimeStore();
  if (player.wangyue) {
    const stage=player.wangyue.journey?.stage;
    const label=stage==='summit'?'筑基巅峰':stage==='pass'?'筑基守关':player.realm===8?'仙基初成':player.realm===7?'练气行舟':'望月初修';
    return `${label} · ${player.name} · 第${time.year}年`;
  }
  return `${player.name} · 第${time.year}年 · ${player.realmDisplay}`;
}

/**
 * 打包当前世界为快照（**唯一打包点**）。
 * 注意：`player` 内剔除运行时字段——它们放在快照顶层，避免与 `npc_ai` 注册表双写。
 */
export function captureSnapshot(): GameSnapshot {
  const player = usePlayerStore();
  const faction = useFactionStore();
  const time = useTimeStore();
  const world = useWorldStore();
  const event = useEventStore();

  const p = { ...(player.$state as unknown as Record<string, unknown>) };
  delete p.npcRuntimes;
  delete p.dynamicNPCs;
  delete p.factionRuntimes;

  return {
    v: SNAPSHOT_V,
    savedAt: Date.now(),
    saveVersion: GAME_VERSION,
    player: deep(p) as unknown as PlayerState,
    factionRuntimes: deep(faction.persist()) as Record<string, unknown>,
    npcRuntimes: deep(serializeRuntimes()) as Record<string, unknown> | undefined,
    dynamicNPCs: deep(getDynamicNPCs()) as unknown[] | undefined,
    world: {
      track: world.track,
      currentScene: world.currentScene,
      currentSubScene: world.currentSubScene,
      seats: deep(world.seats),
      authorities: deep(world.authorities),
      sceneImageryShift: deep(world.sceneImageryShift),
    },
    time: { year: time.year, season: time.season, month: time.month, day: time.day },
    deferredEventIds: (event.deferred || []).map(e => e.id),
  };
}

export interface ApplyResult {
  ok: boolean;
  /** 面向玩家的说明（成功/失败都给） */
  msg: string;
  /** 是否为旧格式存档（无历法/无世界状态，已按兜底口径恢复） */
  legacy: boolean;
  /** NPC 世界是否来自档中记录（false = 按全新开局重建） */
  npcFromArchive: boolean;
  /** 顺延队列中回填失败、被丢弃的事件 id */
  deferredDropped: string[];
}

const FAIL = (msg: string): ApplyResult => ({
  ok: false, msg, legacy: false, npcFromArchive: false, deferredDropped: [],
});

/**
 * 应用快照（**唯一恢复点**）。顺序即语义，不要调换：
 *   ① 玩家状态（逐键替换） → ② 势力运行时 → ③ NPC 世界 → ④ 历法 → ⑤ 世界状态 → ⑥ 顺延队列
 */
export function applySnapshot(rawIn: unknown): ApplyResult {
  if (!rawIn || typeof rawIn !== 'object') return FAIL('存档内容为空或格式不正确。');
  const snap = normalizeSnapshot(rawIn);
  if (!snap.player || typeof (snap.player as PlayerState).name !== 'string') {
    return FAIL('存档缺少玩家状态，无法恢复。');
  }

  const player = usePlayerStore();
  const faction = useFactionStore();
  const time = useTimeStore();
  const world = useWorldStore();
  const event = useEventStore();

  const legacy = snap.v === 0;
  const c = snap.player.wangyue;
  if (c != null && (!validPrologue(c, snap.player.year) || snap.world?.track !== 'A'
    || snap.player.faction !== 'lijia' || snap.time?.year !== snap.player.year
    || snap.time.season !== (c.journey ? c.journey.turns%4 : 0) || snap.time.month !== 1 || snap.time.day !== 1
    || (c.breath !== undefined && ((!c.journey && snap.player.gongfa !== 'gfa_taiyin_y1')
      || !snap.player.gongfaLearned?.includes('gfa_taiyin_y1') || snap.player.zhong))
    || (c.journey ? !validProgress(snap.player,c.journey) : snap.player.realm !== (c.breath === 81 ? 1 : 0))
    || !!snap.player.spells?.includes('jinguang') !== (c.node === 'practice' || c.node === 'M07')
    || snap.player.age !== snap.player.year + 12 || !snap.npcRuntimes?.li_changhu
    || !snap.npcRuntimes.li_chijing || !snap.npcRuntimes.si_yuanbai
    || Object.keys(snap.player.questProgress ?? {}).length)) {
    return FAIL('望月初修的版本或进度不匹配，已保留当前游戏。');
  }
  time.pause();
  time.$reset();
  player.$reset();
  useCombatStore().$reset();

  // ① 玩家状态：逐键**深拷贝替换**（不用 $patch —— 它对嵌套对象是合并，会留下新局残留）
  const p = deep(snap.player) as unknown as Record<string, unknown>;
  delete p.npcRuntimes;
  delete p.dynamicNPCs;
  delete p.factionRuntimes;
  // 旧档或 JSON 省略的可选字段不能沿用当前角色的采气计划或消耗品状态。
  p.caiqiPlan ??= undefined;
  p.zhujiPlan ??= undefined;
  p.retreatProgress ??= undefined;
  p.caiqi ??= false;
  p.suiyuanUsed ??= false;
  for (const k of Object.keys(p)) (player as unknown as Record<string, unknown>)[k] = p[k];

  // ② 势力运行时
  faction.hydrate(
    (snap.factionRuntimes as Record<string, never>) ||
    (snap.player as unknown as Record<string, never>).factionRuntimes,
  );

  time.year = snap.time?.year ?? snap.player.year ?? 1;
  // ③ NPC 世界：档中有则整体覆写；旧档按全新开局并如实告知
  const npcFromArchive = restoreNPCRuntime(
    snap.npcRuntimes as never,
    snap.dynamicNPCs as never,
  );

  // ④ 历法（独立 store，必须显式恢复）
  time.pause();
  if (snap.time) {
    time.year = snap.time.year;
    time.season = snap.time.season;
    time.month = snap.time.month ?? 1;
    time.day = snap.time.day ?? 1;
  } else {
    // 旧档无历法：以玩家状态里的 year 兜底，季节归春（如实告知，不假装精确）
    time.year = Number((p.year as number) || 1);
    time.season = 0;
    time.month = 1;
    time.day = 1;
  }
  time.lastAdvance = null;
  time.ffRemaining = 0;
  time.clearFeed();

  // ⑤ 世界状态（轨道 / 席位 / 权柄 / 灵氛转象 / 当前场景）——此前完全不入档
  world.hydrate(snap.world, String(p.location || 'wangyue_home'));

  // ⑥ 顺延队列回填（存 id，回填失败者如实丢弃，不留空壳）
  const deferredDropped: string[] = [];
  const rebuilt: GameEvent[] = [];
  for (const id of c ? [] : snap.deferredEventIds || []) {
    const evt = findEventById(id);
    if (evt) rebuilt.push(evt);
    else deferredDropped.push(id);
  }
  event.hydrateRuntime(rebuilt);

  const lines = [`已恢复「${player.name}」第${time.year}年（${player.realmDisplay}）存档。`];
  lines.push(npcFromArchive
    ? 'NPC 世界状态（境界/生死/婚育）已一并恢复。'
    : '此档早于 NPC 世界记录，诸人境界与生死已按开局重建。');
  if (legacy) lines.push('此档为旧格式：历法按玩家纪年兜底、世界席位与权柄按开局重建。');
  if (deferredDropped.length) {
    lines.push(`有 ${deferredDropped.length} 条顺延事件已失效，未予恢复。`);
  }

  return {
    ok: true,
    msg: lines.join('\n'),
    legacy,
    npcFromArchive,
    deferredDropped,
  };
}

/** 保存到指定槽位（槽位存档的**唯一入口**） */
export async function saveSnapshotToSlot(slotId: number): Promise<boolean> {
  const snap = captureSnapshot();
  return saveToSlot(slotId, slotLabelOf(), snap);
}

export interface ContinueResult extends ApplyResult {
  /** 槽位为空 / 读取失败（与"档损坏"区分，供 UI 选文案） */
  empty: boolean;
}

/** 从槽位继续游戏（标题页「继续修仙」与存档面板共用） */
export async function continueFromSlot(slotId: number): Promise<ContinueResult> {
  const snap = await loadFromSlot(slotId);
  if (!snap) {
    return { ...FAIL('该槽位为空，或本地存档读取失败。'), empty: true };
  }
  return { ...applySnapshot(snap), empty: false };
}
