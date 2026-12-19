/**
 * engine/time_advance.ts — 时间推演引擎（V3.5 重构，落地 GDD-11）
 *
 * 设计要点（对应 docs/gdd/GDD-11-时间推演引擎.md）：
 *   §3 核心抽象：advanceYears() 返回结构化 AdvanceResult（不再靠日志文本前缀猜变化）
 *   §4.2 事件调度器：定点大事件 / 主线节点 / NPC 生死簿 / 势力演化 四类事件源统一为 ScheduledEvent
 *   §4.3 快速推演：按年批量结算，产出 WorldChange[] 供结算页展示（按关系网排序）
 *   §4.4 推演中断：窗口内存在 danger 定点事件时，只推进到其前一年并中断，交由玩家处置
 *   §4.5 NPC 生死簿：讣告/遗物/关系连锁以 WorldChange(kind='death') 结构化输出
 *
 * 本模块为**纯逻辑**（零 store 依赖），逐年推进由调用方以 stepYear 回调注入——
 * 便于单测镜像，也避免 time ↔ event ↔ npc 的循环依赖。
 */

export type ChangeKind = 'event' | 'death' | 'breakthrough' | 'faction' | 'world' | 'player' | 'quest';
export type Severity = 'info' | 'good' | 'warn' | 'danger';

/** 事件源（四类 + 支线） */
export type EventSource = 'world' | 'main' | 'npc' | 'faction' | 'side';

/** 已排期事件（调度器输出） */
export interface ScheduledEvent {
  id: string;
  year: number;
  title: string;
  desc: string;
  severity: Severity;
  source: EventSource;
  impacts?: string[];
  /** 是否在推演中强行中断（danger 默认 true） */
  interrupt?: boolean;
}

/** 世界变化条目（结算页最小单元） */
export interface WorldChange {
  year: number;
  kind: ChangeKind;
  text: string;
  severity: Severity;
  refId?: string;
}

/** 推演结果（GDD-11 §3） */
export interface AdvanceResult {
  fromYear: number;
  finalYear: number;
  yearsAdvanced: number;
  playerAged: number;
  lifespanCost: number;
  interrupted: boolean;
  interruptEvent?: ScheduledEvent;
  changes: WorldChange[];
  /** 按类聚合（结算页分区展示） */
  grouped: { kind: ChangeKind; label: string; items: WorldChange[] }[];
  deaths: WorldChange[];
  breakthroughs: WorldChange[];
  summary: string;
}

export interface AdvanceInput {
  fromYear: number;
  years: number;
  playerAge: number;
  /** 寿元上限（Infinity=寿与天齐） */
  lifespan: number;
  scheduled: ScheduledEvent[];
  /**
   * V3.7：已处置过的事件 ID（如已触发过的世界大事件）——不得再次中断推演。
   * 缺失时会导致「处置 → 继续推演 → 同一事件再中断」的死循环，玩家永远过不去该年份。
   */
  handledEventIds?: string[];
  /** 逐年静默推进一年，返回当年世界变化（由 store 注入） */
  stepYear: (year: number) => WorldChange[];
}

export interface AdvanceOptions {
  /** 窗口内遇到 danger 事件是否中断（默认 true，GDD-11 §4.4） */
  interruptOnDanger?: boolean;
  /** 是否允许寿尽中断（默认 true） */
  stopOnLifespanEnd?: boolean;
}

/** 是否为中断性事件（danger 且未被显式豁免） */
export function isInterruptive(e: ScheduledEvent): boolean {
  return e.interrupt ?? e.severity === 'danger';
}

/** 某一年的到期事件（调度器查询） */
export function dueEvents(scheduled: ScheduledEvent[], year: number): ScheduledEvent[] {
  return scheduled.filter(e => e.year === year);
}

/** 窗口 (fromYear, toYear] 内最早的中断性事件（推演边界） */
export function firstInterrupt(
  scheduled: ScheduledEvent[],
  fromYear: number,
  toYear: number,
  handled: Set<string> = new Set(),
): ScheduledEvent | undefined {
  return scheduled
    .filter(e => e.year > fromYear && e.year <= toYear && isInterruptive(e) && !handled.has(e.id))
    .sort((a, b) => a.year - b.year || a.id.localeCompare(b.id))[0];
}

/** ScheduledEvent → WorldChange */
export function toChange(e: ScheduledEvent, year: number): WorldChange {
  return {
    year,
    kind: e.source === 'faction' ? 'faction' : e.source === 'world' ? 'world' : 'event',
    text: `${e.title}${e.desc ? `——${e.desc}` : ''}`,
    severity: e.severity,
    refId: e.id,
  };
}

const KIND_ORDER: { kind: ChangeKind; label: string }[] = [
  { kind: 'death', label: '生死簿' },
  { kind: 'breakthrough', label: '破境' },
  { kind: 'event', label: '大势' },
  { kind: 'world', label: '天下' },
  { kind: 'faction', label: '势力' },
  { kind: 'quest', label: '任务' },
  { kind: 'player', label: '己身' },
];

const KIND_RANK: Record<ChangeKind, number> = KIND_ORDER.reduce(
  (acc, k, i) => ({ ...acc, [k.kind]: i }),
  {} as Record<ChangeKind, number>,
);

/** 结算排序：按类（生死簿→破境→大势→天下→势力→任务→己身），同类按年份 */
export function sortChanges(changes: WorldChange[]): WorldChange[] {
  return [...changes].sort(
    (a, b) => (KIND_RANK[a.kind] ?? 99) - (KIND_RANK[b.kind] ?? 99) || a.year - b.year,
  );
}

/** 按类聚合（结算页分区） */
export function groupChanges(changes: WorldChange[]): AdvanceResult['grouped'] {
  const sorted = sortChanges(changes);
  const out: AdvanceResult['grouped'] = [];
  for (const { kind, label } of KIND_ORDER) {
    const items = sorted.filter(c => c.kind === kind);
    if (items.length) out.push({ kind, label, items });
  }
  return out;
}

/**
 * 核心：批量推演 n 年
 * 返回结构化变化清单；若窗口内命中中断性事件，则推进至其前一年并回报 interruptEvent。
 */
export function advanceYears(input: AdvanceInput, opts: AdvanceOptions = {}): AdvanceResult {
  const interruptOnDanger = opts.interruptOnDanger !== false;
  const stopOnLifespanEnd = opts.stopOnLifespanEnd !== false;

  const changes: WorldChange[] = [];
  let curYear = input.fromYear;
  let aged = 0;
  let interrupted = false;
  let interruptEvent: ScheduledEvent | undefined;

  const target = input.fromYear + Math.max(0, Math.floor(input.years));
  const handled = new Set(input.handledEventIds || []);
  const danger = interruptOnDanger ? firstInterrupt(input.scheduled, input.fromYear, target, handled) : undefined;
  // 中断点：danger 事件当年不推进（留给玩家处置）
  const softEnd = danger ? Math.max(input.fromYear, danger.year - 1) : target;

  for (let y = input.fromYear + 1; y <= softEnd; y++) {
    const newAge = input.playerAge + (y - input.fromYear);
    // 寿元判定（GDD-06/GDD-11：寿尽即终）
    if (stopOnLifespanEnd && Number.isFinite(input.lifespan) && newAge > input.lifespan) {
      changes.push({
        year: y, kind: 'player', severity: 'danger',
        text: `寿元已尽，享年 ${newAge - 1} 岁`,
      });
      curYear = y - 1;
      aged = y - 1 - input.fromYear;
      interrupted = true;
      return finish(input, curYear, aged, changes, interrupted, interruptEvent);
    }

    // 1. 调度器：定点大事件 / 主线节点 / 势力演化
    for (const e of dueEvents(input.scheduled, y)) changes.push(toChange(e, y));
    // 2. 逐年世界推进（NPC 生死簿 / 破境 / 势力关系由 store 注入）
    const yearChanges = input.stepYear(y) || [];
    for (const c of yearChanges) changes.push(c);

    curYear = y;
    aged = y - input.fromYear;
  }

  if (danger) {
    interrupted = true;
    interruptEvent = danger;
    changes.push({
      year: danger.year, kind: 'event', severity: 'danger', refId: danger.id,
      text: `【推演中断】${danger.title}——${danger.desc}`,
    });
  }

  return finish(input, curYear, aged, changes, interrupted, interruptEvent);
}

function finish(
  input: AdvanceInput,
  finalYear: number,
  aged: number,
  changes: WorldChange[],
  interrupted: boolean,
  interruptEvent?: ScheduledEvent,
): AdvanceResult {
  const sorted = sortChanges(changes);
  const deaths = sorted.filter(c => c.kind === 'death');
  const breakthroughs = sorted.filter(c => c.kind === 'breakthrough');
  const parts = [`第${input.fromYear}年 → 第${finalYear}年（历 ${aged} 年）`];
  if (deaths.length) parts.push(`殁 ${deaths.length}`);
  if (breakthroughs.length) parts.push(`破境 ${breakthroughs.length}`);
  if (interrupted) parts.push(interruptEvent ? `中断于「${interruptEvent.title}」` : '中断');
  return {
    fromYear: input.fromYear,
    finalYear,
    yearsAdvanced: aged,
    playerAged: aged,
    lifespanCost: aged,
    interrupted,
    interruptEvent,
    changes: sorted,
    grouped: groupChanges(changes),
    deaths,
    breakthroughs,
    summary: parts.join(' · '),
  };
}

/** 空结果（无推进时） */
export function emptyResult(year: number): AdvanceResult {
  return finish({ fromYear: year, years: 0, playerAge: 0, lifespan: Infinity, scheduled: [], stepYear: () => [] }, year, 0, [], false);
}
