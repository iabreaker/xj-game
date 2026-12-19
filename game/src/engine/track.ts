/**
 * track.ts — 世界轨道（V3.26 · 阶段 D / D1）
 *
 * 设计依据：`RRdoc/阶段D-双轨架空与信息分级-设计文档-V1.md`（三条裁决）
 *   裁决 1：**双轨共存**——轨道 A（原著剧本）原样保留，轨道 B（推演架空）新建，不做替换。
 *   裁决 2：轨道是**世界口径**而非 UI 滤镜——写入存档、不可中途切换。
 *   裁决 3：信息分级属渲染层，不得触碰门槛语义（见 `data/npc_visibility.ts`）。
 *
 * 本模块只提供**判据与文案**（纯函数，不依赖 store）：store 侧的薄封装见 `stores/world.ts::track`。
 * ⚠ 模块内**不得** import store —— 否则会与 `world.ts` 形成循环引用（本项目既有纪律，见 `data/relation_rules.ts`）。
 */

export type Track = 'A' | 'B';

export interface TrackMeta {
  id: Track;
  name: string;
  /** 一句话主张（开局选择时展示，玩家据此决策） */
  tagline: string;
  /** 权威说明（二次确认弹窗正文） */
  detail: string;
  /** 是否受原著命数硬约束（`applyScriptedDeath`） */
  fateBound: boolean;
  /** 轨道是否支持家族主线，具体出身由 hasFamilyMain 判断。 */
  hasMainLine: boolean;
  /** 是否使用李家字辈命名 */
  liGenerations: boolean;
  /** 世界事件是否按原著年表逐年强制 */
  yearTableForced: boolean;
}

export const TRACKS: Record<Track, TrackMeta> = {
  A: {
    id: 'A',
    name: '剧本 · 原著年表',
    tagline: '望月李氏可走家族主线，其他出身按原著年表自由历练',
    detail:
      '**剧本模式**：以原著年表为骨。\n'
      + '· 载有生卒年的人物按原著命数身故（其中 2 位为不可改写的红线）；\n'
      + '· 望月李氏自动接取玄鉴主线，其他出身自由历练。\n'
      + '· 世界大事件按原著纪年依次发生；\n'
      + '· 族中后辈沿用李家字辈命名。\n\n'
      + '初次游玩，推荐从望月李氏起步。',
    fateBound: true,
    hasMainLine: true,
    liGenerations: true,
    yearTableForced: true,
  },
  B: {
    id: 'B',
    name: '推演 · 架空世界',
    tagline: '只借这方天地：人物自生自灭，奇遇取代年表',
    detail:
      '**推演模式**：只借小说的**背景与规则**（六境、道统、果位、月华），不背剧情。\n'
      + '· 原著人物降级为**奇遇人物**——你也许仍会遇见他们，但他们的生卒不再被命数钉死；\n'
      + '· **无家族主线**：你的路要自己走出来（推演流会持续给出事由）；\n'
      + '· 世界大事件不再按年强制，改为**条件触发的奇遇**；\n'
      + '· 修士用通用姓库与随机名登场，**不用李家字辈**。\n\n'
      + '⚠ 轨道一经选定**不可中途切换**（与「不可回头」同一纪律）；内容仍在扩充中。',
    fateBound: false,
    hasMainLine: false,
    liGenerations: false,
    yearTableForced: false,
  },
};

export const TRACK_LIST: TrackMeta[] = [TRACKS.A, TRACKS.B];
export const DEFAULT_TRACK: Track = 'A';

/** 只有原著剧本的望月李氏提供家族主线。 */
export function hasFamilyMain(track: Track, faction: string): boolean {
  return TRACKS[track].hasMainLine && faction === 'lijia';
}

/**
 * **模块级运行时轨道**（唯一同步点）。
 *
 * 为什么不直接读 `useWorldStore().track`：`world.ts` 已 import 本模块（`normalizeTrack`），
 * 若本模块再 import store 即形成循环（本项目既有纪律：纯判据模块零依赖）。
 * 故采用与 `engine/npc_ai.currentRuntimes` 同款范式——**模块级可变状态 + 显式同步**：
 *   · 写入端：`world.setTrack()` / `world.hydrate()`（以及读档后的归一化）；
 *   · 读取端：各消费点用 `isTrackB()`。
 * ⚠ 存档只是快照，运行时以本变量为准；读档路径必须调用 `setTrackRuntime()`（见 `engine/snapshot.ts`）。
 */
let CURRENT_TRACK: Track = DEFAULT_TRACK;

/** 同步运行时轨道（由 world store 的写入端调用；非法值一律归一化为 'A'） */
export function setTrackRuntime(track: unknown): void {
  CURRENT_TRACK = normalizeTrack(track);
}
/** 当前运行时轨道 */
export function currentTrack(): Track {
  return CURRENT_TRACK;
}
/** 是否**推演架空**轨道（'B'）——所有分流点统一走此判据 */
export function isTrackB(): boolean {
  return CURRENT_TRACK === 'B';
}

/** 轨道元数据（未知识别符一律按 A 处理，保证旧档行为不变） */
export function trackMetaOf(track: Track | undefined): TrackMeta {
  return TRACKS[track === 'B' ? 'B' : 'A'];
}

/**
 * 旧档兼容：无 `track` 字段的存档一律视为轨道 A（原著剧本）——
 * 这是"存档行为不得因新功能而改变"的硬要求（阶段 D 门禁之一）。
 */
export function normalizeTrack(raw: unknown): Track {
  return raw === 'B' ? 'B' : 'A';
}
