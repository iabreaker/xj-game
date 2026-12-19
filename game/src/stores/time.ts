/**
 * stores/time.ts — 时间系统（V3.7 季度化重构）
 * 原著依据：第11章夏至突破、第44章新春、第18章三年后
 *
 * V3.7：**推演粒度收敛到「季度 / 年」**——按天、按月、按时辰（早晚）的推进已移除：
 *   · 修士的行动节奏以「季」为最小单位（一季 = 3 个月），一年四结
 *   · 行动力每季度恢复一次（见 player.recoverApQuarterly）
 *   · 昼夜不再轮转（timeOfDay 冻结，仅存活存档字段）；吉日改为「吉季」：夏至 / 冬至
 *   · 月/日仍在内部保留：按时长计的行为（炼丹耗时、闭关）与旧档兼容仍用 month/day
 */
import { defineStore } from 'pinia';
import { usePlayerStore } from './player';
import { useEventStore, collectScheduled, findEventById } from './event';
import { useFactionStore } from './faction';
import { getNPCRuntimes } from '@/engine/npc_ai';
import { rollSeasonalCommissions } from '@/engine/commission';
// V3.22（A0-3）：自动存档（节流 + fire-and-forget）
import { maybeAutoSave } from '@/engine/autosave';
import { getNPC } from '@/data/npcs';
// V3.20（T8）：年度权柄合道 tick 需读世界状态
import { useWorldStore } from './world';
import { realmName } from '@/data/realms';
import {
  advanceYears as runAdvance,
  sortChanges,
  groupChanges,
  type AdvanceResult,
  type WorldChange,
} from '@/engine/time_advance';

/** NPC 快照（生死簿差分用） */
interface NPCSnapshot {
  alive: boolean;
  realm: number;
  name: string;
  role: string;
}

function snapshotNPCs(): Record<string, NPCSnapshot> {
  const rts = getNPCRuntimes();
  const out: Record<string, NPCSnapshot> = {};
  if (!rts) return out;
  for (const id in rts) {
    const npc = getNPC(id);
    out[id] = { alive: rts[id].alive, realm: rts[id].realm, name: npc?.name || id, role: npc?.role || '' };
  }
  return out;
}

export type Season = '春' | '夏' | '秋' | '冬';
export type TimeOfDay = '清晨' | '正午' | '傍晚' | '深夜';

/**
 * V3.9：推演中的事件流条目（右上角弹出展示）
 * 自动推演/闭关推演期间，见闻与事件不再灌进玄鉴纪事（那会每 2 秒重绘整页 = 卡顿），
 * 改为在卡片式中展示；须玩家处置者标 sticky，不许自动消失。
 *
 * V3.22（A3-1）：`feed` **从"临时吐司"升格为"有界历史流"**（用户意见 1.6：事件页作为主页面）。
 *   条目增加 `season`（时间流动可见）、`kind`（分组筛选）、`permanent`（永不清理）；
 *   清理口径也随之上收——只有 `info` 级会因过期消散，`good` 以上一律留存。
 */
export interface StreamItem {
  id: string;
  year: number;
  /** V3.22（A3-1）：季节（流内展示"第 N 年 · 季"，让时间流动看得见） */
  season: number;
  title: string;
  text: string;
  severity: 'info' | 'good' | 'warn' | 'danger';
  tag?: string;
  /** true = 待玩家处置（不自动消失） */
  sticky?: boolean;
  /** V3.22（A3-1）：永不清理（突破 / 身陨 / 主线一类"值得记住"的条目） */
  permanent?: boolean;
  /** V3.22（A3-1）：条目类别，供流内分组与筛选；缺省视为 'event' */
  kind?: 'world' | 'main' | 'npc' | 'player' | 'breakthrough' | 'flavor' | 'event';
  /** 入流时间戳（组件据此清理过期条目；不用 setTimeout，免得测试进程被定时器吊住） */
  pushedAt?: number;
}

/** 兼容旧名（`AutoFeed` 等既有调用点不改） */
export type AutoFeedItem = StreamItem;

/** V3.22（A3-1）：流长度上限——从 6 提到 60（主页面需要可回溯，而非只看最近几条） */
export const FEED_MAX = 60;

/**
 * V3.7 推演档位：'season'=按季（2s/季）·'year'=按年（2s/年）·0=暂停
 * （'day' / 'month' 档已移除——按天按月推进不符合「季为行动单位」的设计）
 */
export type Speed = 0 | 'season' | 'year';

/**
 * 吉季（V3.7）：推演粒度到季，八节中只有**夏至 / 冬至**落在季节节点上——
 * 正好对应原著两处突破吉日（第11章夏至「天气告生，阳明消暗」；冬至「阴极阳生」）。
 */
export const SEASON_FESTIVALS = [
  { season: 1, name: '夏至', desc: '天气告生，阳明消暗——突破吉季' },
  { season: 3, name: '冬至', desc: '阴极阳生，太阴最盛——突破吉季' },
];

/** 兼容旧导出名（原八节表）：季节粒度下仅夏至/冬至可达 */
export const EIGHT_FESTIVALS = SEASON_FESTIVALS;

/** 晦朔：V3.7 起季节粒度不可达（保留函数以兼容旧调用） */
export function isHuiShuo(_month: number, _day: number): boolean {
  return false;
}

/** 该季是否为突破吉季 */
export function isBreakthroughSeason(season: number): { ok: boolean; festival?: string; bonus: number } {
  const f = SEASON_FESTIVALS.find(x => x.season === season);
  if (f) return { ok: true, festival: f.name, bonus: 0.2 };
  return { ok: false, bonus: 0 };
}

/** 兼容旧签名 isBreakthroughDay(month, day) → 按月份反推季节 */
export function isBreakthroughDay(month: number, _day: number): { ok: boolean; festival?: string; bonus: number } {
  return isBreakthroughSeason(Math.floor((Math.max(1, month) - 1) / 3));
}

export const useTimeStore = defineStore('time', {
  state: () => ({
    year: 1,
    season: 0 as number,           // 0春 1夏 2秋 3冬
    month: 1,                      // 1-12（内部：按时长计的行为与旧档兼容）
    day: 1,                        // 1-30（内部，同上）
    timeOfDay: 0 as number,         // V3.7：冻结不再轮转（昼夜已并入季节），仅存旧档字段
    speed: 0 as Speed,
    autoTimer: null as any,        // 自动推演计时器
    log: [] as string[],
    /** V3.5：最近一次推演的结构化结果（供 FastForwardModal 结算页展示） */
    lastAdvance: null as AdvanceResult | null,
    /** V3.7：中断后尚余的推演年数——供结算页「继续推演」 */
    ffRemaining: 0,
    /** V3.9：右上角事件流（自动/闭关推演期间的事件与见闻） */
    feed: [] as AutoFeedItem[],
    /** V3.9：是否处于「非玩家手动驱动」的推演中（自动流动 / 闭关推演）——决定自动修炼是否生效 */
    inAutoFlow: false,
    /**
     * V3.22（A4-2）：推演每跳的间隔毫秒数（慢 2000 / 中 1000 / 快 400）。
     *
     * ⚠ 刻意**不改 `Speed` 联合类型**（`0 | 'season' | 'year'`）——它被 TopBar / SideBar /
     *   门禁多处引用，往里面塞值会连带改一片。档速是正交维度，独立成字段。
     */
    tickMs: 2000,
  }),

  getters: {
    seasonName(): Season {
      return ['春', '夏', '秋', '冬'][this.season] as Season;
    },
    timeOfDayName(): TimeOfDay {
      return ['清晨', '正午', '傍晚', '深夜'][this.timeOfDay] as TimeOfDay;
    },
    /** V3.7：以季节为「天光」（春晨/夏日/秋昏/冬夜）——场景图随季变化 */
    seasonLight(): TimeOfDay {
      return (['清晨', '正午', '傍晚', '深夜'] as TimeOfDay[])[this.season] || '清晨';
    },
    dateStr(): string {
      return `第${this.year}年 · ${this.seasonName}季`;
    },
    /** V3.7：昼夜不再推进（保留 getter 以兼容旧调用，恒为否） */
    isNight(): boolean {
      return false;
    },
    /**
     * V3.22（P0-③）：**月圆之夜**——此前是恒返 `false` 的占位桩（V3.7 昼夜不再推进时留下的），
     * 而隐藏支线 `h_dream`、彩蛋 `e_bainiao`、「对玄鉴说话」等都以月圆为门槛 ⇒ 桩不动就是**死门槛**。
     * 现按历法给出真判定：**冬（season 3）为月至圆满之期**——与既有「冬至·太阴最盛」（突破吉季）同源，
     * 玩家可预期（每四年一轮），也使太阴/月华一路的修行有可等的时令。
     */
    isFullMoon(): boolean {
      return this.season === 3;
    },
    /** 当前季是否为突破吉季（夏至 / 冬至） */
    breakthroughDay(): { ok: boolean; festival?: string; bonus: number } {
      return isBreakthroughSeason(this.season);
    },
    /** V3.7：突破加成 = 吉季（+0.2）；太阴另有冬季相宜（+0.3） */
    taiyinBonus(): number {
      let bonus = 0;
      if (this.season === 3) bonus += 0.3;      // 冬：阴极阳生，太阴最盛
      if (this.breakthroughDay.ok) bonus += this.breakthroughDay.bonus;
      return bonus;
    },
  },

  actions: {
    /**
     * 内部：推进一天（纯历法推进）
     * V3.7：不再恢复行动力、不再轮转昼夜、不再触发日常事件。
     * V3.9：**玩家侧已无按日推进**，此函数仅保留给需要「天」粒度的内部调用（旧档兼容）；
     *       玩家推演与 NPC 年推进一律走 `advanceMonth`（O(1)，不再逐日循环）。
     */
    advanceDay(opts?: { silent?: boolean }) {
      if (usePlayerStore().wangyue) return;
      this.day++;
      if (this.day > 30) {
        this.day = 1;
        this._rollMonth(opts);   // 月翻转走内部函数，禁止回调公共 advanceMonth（递归断点）
      }
    },

    /** 内部：月翻转（day 已归 1） */
    _rollMonth(opts?: { silent?: boolean }) {
      this.month++;
      if (this.month > 12) {
        this.month = 1;
        this.advanceYear({ silent: opts?.silent });
      }
      const newSeason = Math.floor((this.month - 1) / 3);
      if (newSeason !== this.season) {
        this.season = newSeason;
        // V3.7：季节结算对静默推演同样生效（行动力恢复、季度岁入、自动修炼、季节事件）
        this.onSeasonChange(opts);
      }
    },

    /**
     * 内部：推进一个月（**O(1)**，V3.9 性能重构）
     *
     * 旧实现 `while (day < 30) advanceDay()` —— 每次调用都是 30 次遍历，
     * 一次年度推演 = 360 次响应式写入 + 360 次函数调用，是「自动推演卡顿」的两大元凶之一。
     * 月/日粒度对玩法无意义（顶栏只显示 年 + 季），故直接定位到下一月月初。
     */
    advanceMonth(opts?: { silent?: boolean }) {
      if (usePlayerStore().wangyue) return;
      this.day = 1;
      this._rollMonth(opts);
    },

    /** 内部：批量推进 n 个月（逐年/逐季循环的统一入口） */
    advanceMonths(n: number, opts?: { silent?: boolean }) {
      for (let i = 0; i < Math.max(0, Math.floor(n)); i++) this.advanceMonth(opts);
    },

    /**
     * V3.7 玩家推演单位之一：推进一季度（春→夏→秋→冬，即 3 个月）
     * 季度结算：行动力恢复 + 季度岁入 + 自动修炼（推演中）+ 季节事件 + 两次季内见闻。
     */
    advanceSeason(opts?: { silent?: boolean }) {
      if (usePlayerStore().wangyue) return;
      this.advanceMonths(3, opts);
      const events = useEventStore();
      // 自动修炼不在此处做——季度边界必然触发 onSeasonChange，由它统一结算
      // （此前这里另有一份自动修炼调用，会绕过 player.autoCultivateOn 开关）
      // 季内见闻：每季两次（替代原先按天 30% 的高频触发）
      for (let i = 0; i < 2; i++) {
        if (events.pendingEvent) break;   // 已有待决事件：先把这一步交给玩家
        events.triggerDailyEvent();
      }
    },

    /**
     * V3.9：自动流动的「按年」一跳（**轻量路径**）
     *
     * 与 `advanceYears(1)` 的区别：不做结构化结算（不拍 NPC 快照、不装配调度表、不覆盖 lastAdvance），
     * 因为自动流动是连续过程而非一次「闭关」。同时开启 quiet 日志：
     * 推演期间的琐碎记录不再灌进玄鉴纪事（改走右上角事件流），避免每 2 秒重绘整页。
     */
    advanceAutoYear() {
      const player = usePlayerStore();
      const prevAuto = this.inAutoFlow;
      const prevQuiet = player.quiet;
      this.inAutoFlow = true;
      player.quiet = true;
      this.advanceMonths(12, { silent: true });
      this.inAutoFlow = prevAuto;
      player.quiet = prevQuiet;
    },


    // 推进一年
    advanceYear(opts?: { silent?: boolean }) {
      if (usePlayerStore().wangyue) return;
      const player = usePlayerStore();
      this.year++;
      player.year = this.year;
      player.age++;
      // V3.32（批次1）：年度身体账——伤情自然恢复（道伤除外）+ 余寿预警。
      //   此前这两条的唯一调用方 `player.advanceYear()` 全库零调用（死代码，已删除），
      //   真年度钩子在此；`addLog` 在推演静默期（player.quiet）自动降噪，不会刷屏。
      player.yearlyInjuryRecover();
      player.checkLifespanWarning();
      // V3.19（T10）：真君岁贡——金丹及以上者，其位其名自有一份仙功（仙功买「道」，不与灵石混同）。
      // 放在年推进处天然「同周期幂等」（一年一次），无需额外去重。
      if (player.realm >= 10 && !player.dead) {
        player.gainXiangong(20, '真君岁贡');
      }
      // V3.20（T8）：权柄合道 tick——seized → integrated（同道当年 / 跨道十年）。
      // 性能纪律：只处理 seized 项（tickAuthorities 内部 early-continue），故常年近乎零开销。
      {
        const world = useWorldStore();
        world.tickAuthorities(this.year, (holder) =>
          holder === 'player' ? player.dao : getNPC(holder)?.dao);
      }
      // V3.7：行动力不做年度重置——完全由季度结算恢复（见 onSeasonChange）
      // V3.9：岁入改为**按季发放**（见 onSeasonChange → faction.quarterlyIncome），此处不再年结
      const events = useEventStore();
      events.triggerYearlyEvent();
      // silent 模式：未决弹窗自动了结（写入日志，不弹Modal）
      //   V3.5/V3.6：带交互项的事件不得静默丢弃——
      //     · danger 且需抉择 → 顺延，推演结束后交回玩家（不代玩家决定生死）
      //     · 其余（warn/good）→ 循常例处置（取首项），后果照常写回，不打断推演节奏
      if (opts?.silent && events.pendingEvent) {
        const e = events.pendingEvent;
        const realChoices = (e.options || []).filter(o => o.id !== 'ack' && o.id !== 'auto');
        if (e.severity === 'danger' && !e.autoResolve && realChoices.length >= 2) {
          events.defer(e);
          events.dismissPending();
          this.pushFeed({
            title: `顺延待决：${e.title}`, text: e.desc, severity: 'danger', tag: '待你处置', sticky: true,
          });
        } else if (realChoices.length >= 2) {
          events.resolveEvent(e, realChoices[0].id);
        } else {
          events.resolveEvent(e, 'auto');
        }
      }
      this.log.unshift(`第${this.year}年伊始，你${player.age}岁。`);
      if (this.log.length > 40) this.log.pop();   // V3.9：推演日志限长（长程挂机不再无界增长）
      // V3.22（A0-3）：自动存档（每 5 年一次，fire-and-forget）
      //   ⚠ 与 time ↔ snapshot 构成运行期循环引用（snapshot 需要历法），但两者都只在**函数内**
      //     取 store，模块初始化阶段不触碰，故安全（与既有 player ↔ cultivation 同型）。
      maybeAutoSave();
    },

    /**
     * V3.5（GDD-11 §3 / §4.3 / §4.4）：闭关推演批量结算——返回结构化 AdvanceResult。
     *
     * 逐年推进仍走 advanceMonth({silent:true})（AP 恢复 / 日事件 / 年度世界事件照常），
     * 但变化清单改为**结构化采集**，不再按日志文本前缀「【」猜测：
     *   · 世界 / 主线事件 → event.eventLog 新增条目（已结构化，按 type 过滤噪声）
     *   · NPC 生死簿     → 逐年快照差分（讣告 / 破境）
     *   · 玩家己身       → 境界差分
     * 窗口内命中「需玩家抉择的 danger 事件」则停在其前一年（interrupt），并把该事件交回玩家处置；
     * 寿元耗尽则终止推演并标记身陨。
     */
    advanceYears(n: number, opts?: { interruptOnDanger?: boolean }): AdvanceResult {
      const player = usePlayerStore();
      if (player.wangyue) return {
        fromYear: this.year, finalYear: this.year, yearsAdvanced: 0, playerAged: 0,
        lifespanCost: 0, interrupted: true, changes: [], grouped: [], deaths: [],
        breakthroughs: [], summary: '请先完成正院中的家事。',
      };
      const years = Math.max(0, Math.floor(n));
      const fromYear = this.year;

      // V3.7：已触发过的世界大事件不再入调度表——否则处置完「继续推演」会被同一事件无限中断
      const fired = new Set(player.worldDeclsFired || []);
      const scheduled = years > 0
        ? collectScheduled(fromYear, fromYear + years, player.realm).filter(e => !fired.has(e.id))
        : [];

      // V3.9：推演期间① 自动修炼生效（inAutoFlow）② 琐碎记录不入纪事（quiet，改走事件流）
      const prevAuto = this.inAutoFlow;
      const prevQuiet = player.quiet;
      this.inAutoFlow = true;
      player.quiet = true;
      let result: AdvanceResult;
      try {
        result = runAdvance(
          {
            fromYear,
            years,
            playerAge: player.age,
            lifespan: player.realmInfo.life,
            scheduled,
            handledEventIds: [...fired],
            stepYear: (y) => this._advanceOneYearSilently(y),
          },
          { interruptOnDanger: opts?.interruptOnDanger !== false },
        );
      } finally {
        this.inAutoFlow = prevAuto;
        player.quiet = prevQuiet;
      }

      // V3.7：记录剩余年数——中断后结算页可「继续推演（余 N 年）」
      this.ffRemaining = result.interrupted ? Math.max(0, years - result.yearsAdvanced) : 0;

      // 中断：把需要抉择的 danger 事件交回玩家（EventModal 弹窗）；自动推演随之暂停
      if (result.interruptEvent) {
        const ev = useEventStore();
        // V3.6：世界关键事件走声明幂等路径（带 choices 的主线事件）；其余走事件表
        if (!ev.fireDeclById(result.interruptEvent.id)) {
          const evt = findEventById(result.interruptEvent.id);
          if (evt) ev.fireEvent(evt);
        }
        this.pause();
      } else {
        // V3.5：定点无中断，但推演途中可能随机降下需抉择的危险事件（如阴司垂眸）——
        // 这些不代玩家决定生死，顺延后在此交回，并同样计入结算页。
        const pending = useEventStore().popDeferred();
        if (pending) {
          useEventStore().fireEvent(pending);
          this.pause();
          const change: WorldChange = {
            year: this.year, kind: 'event', severity: 'danger', refId: pending.id,
            text: `【推演中断】${pending.title}——${pending.desc}`,
          };
          result.changes = sortChanges([...result.changes, change]);
          result.grouped = groupChanges(result.changes);
          result.interrupted = true;
          result.interruptEvent = {
            id: pending.id, year: this.year, title: pending.title, desc: pending.desc,
            severity: 'danger', source: 'npc', interrupt: true,
          };
          result.summary += ` · 中断于「${pending.title}」`;
        }
      }

      // 寿尽：推演中寿元耗尽即身陨（原实现在快进中不判定寿元）
      if (!player.dead && result.changes.some(c => c.kind === 'player' && c.severity === 'danger')) {
        player.dead = true;
        player.deathReason = '寿元已尽';
      }

      // V3.9：把推演结果里的「大事」推入右上角事件流（推演结束后仍可回看）
      for (const c of result.changes.slice(0, 6)) {
        if (c.severity === 'danger' || c.kind === 'breakthrough' || c.kind === 'player') {
          this.pushFeed({ title: c.text, text: `第${c.year}年`, severity: c.severity === 'danger' ? 'warn' : 'good', tag: '推演' });
        }
      }

      this.lastAdvance = result;
      player.addLog(`【推演】${result.summary}。`, 'system');
      return result;
    },

    /** 内部：静默推进一年，返回该年的结构化世界变化 */
    _advanceOneYearSilently(year: number): WorldChange[] {
      const player = usePlayerStore();
      const events = useEventStore();

      const beforeNpc = snapshotNPCs();
      const beforeRealm = player.realm;
      const beforeLogLen = events.eventLog.length;

      this.advanceMonths(12, { silent: true });

      const changes: WorldChange[] = [];

      // 1) 世界 / 主线事件（eventLog 已结构化；日课/见闻一类噪声不入结算）
      const grew = Math.max(0, events.eventLog.length - beforeLogLen);
      const added = events.eventLog.slice(0, grew);
      for (let i = added.length - 1; i >= 0; i--) {
        const rec = added[i];
        if (rec.event.type !== 'world' && rec.event.type !== 'main') continue;
        changes.push({
          year: rec.year,
          kind: rec.event.type === 'world' ? 'world' : 'event',
          severity: rec.event.severity,
          text: rec.event.title,
          refId: rec.event.id,
        });
      }

      // 2) 生死簿：NPC 离世 / 破境
      const afterNpc = snapshotNPCs();
      for (const id in afterNpc) {
        const b = beforeNpc[id];
        const a = afterNpc[id];
        if (!a) continue;
        if (b?.alive && !a.alive) {
          changes.push({
            year, kind: 'death', severity: 'danger', refId: id,
            text: `${a.name}（${a.role || '故人'}）离世`,
          });
        } else if (b && a.alive && a.realm > b.realm) {
          changes.push({
            year, kind: 'breakthrough', severity: 'good', refId: id,
            text: `${a.name} 破入${realmName(a.realm)}`,
          });
        }
      }

      // 3) 己身破境
      if (player.realm > beforeRealm) {
        changes.push({ year, kind: 'player', severity: 'good', text: `你破入${realmName(player.realm)}` });
      }

      return changes;
    },

    /**
     * V2.7 兼容包装：返回字符串清单（供旧弹窗沿用）。
     * 新代码请直接用 advanceYears() 拿结构化结果。
     */
    fastForwardYears(n: number): string[] {
      const player = usePlayerStore();
      const r = this.advanceYears(n);
      player.addLog(`【闭关】你闭关 ${r.yearsAdvanced} 年，出关时已 ${player.age} 岁。世界照常运转，物是人非。`, 'system');
      return r.changes.map(c => `第${c.year}年 ${c.text}`);
    },

    /**
     * V3.7：季节变更结算（对静默推演同样生效）
     *   · 行动力按季恢复——这是玩家行动力的唯一来源
     *   · V3.9：**季度岁入**（家族俸禄 / 宗门例务按季发放，原为年结一次）
     *   · V3.9：**自动修炼**——非玩家手动驱动（自动流动 / 闭关推演）时，每季自动耗用当季恢复的行动力修炼
     *   · 非静默时：写季节日志 + 触发季节事件
     */
    onSeasonChange(opts?: { silent?: boolean }) {
      if (usePlayerStore().wangyue) return;
      const player = usePlayerStore();
      player.recoverApQuarterly();
      // V3.9：季度岁入（每季进项虽小，但「挂机也在攒钱」）
      useFactionStore().quarterlyIncome();
      // V3.9：自动修炼（可关；默认开）——推演期间角色不会干坐着
      // V3.22（A1-1）：小境精进写入推演流——挂机期的"升级"必须被看见（用户意见 1.1 / 1.11）
      if ((this.speed !== 0 || this.inAutoFlow) && player.autoCultivateOn !== false) {
        const ac = player.autoCultivateQuarter();
        for (const line of ac.breaks) {
          this.pushFeed({
            title: `境界精进 · ${line}`,
            text: `第${this.year}年${this.seasonName}季，你修为已足，水到渠成。`,
            severity: 'good',
            tag: '境界',
          });
        }
      }
      // V3.16（NPC-31）：每季在"有好感基础的角色"里掷 NPC 委托（静默推演下同样发布——
      //   委托的发现方式是与该 NPC 对话，不依赖弹窗，故 silent 分支之前调用）
      rollSeasonalCommissions(this.year, this.season);
      if (opts?.silent) return;
      this.log.unshift(`${this.seasonName}季到来（行动力已按季恢复）。`);
      if (this.log.length > 40) this.log.pop();
      useEventStore().triggerSeasonalEvent(this.seasonName);
    },

    // ===== V3.9：推演事件流（V3.22 升格为事件流主屏的数据源） =====
    pushFeed(item: Omit<StreamItem, 'id' | 'year' | 'season'> & { year?: number; season?: number }) {
      const year = item.year ?? this.year;
      const season = item.season ?? this.season;
      // 同年同题去重（推演多年时同一事件可能反复命中）
      if (this.feed.some(f => f.title === item.title && f.year === year)) return;
      const entry: StreamItem = { ...item, year, season, id: `feed_${year}_${item.title}_${Math.random().toString(36).slice(2, 6)}`, pushedAt: Date.now() };
      this.feed.unshift(entry);
      if (this.feed.length > FEED_MAX) this.feed.pop();   // V3.22：上限 6 → 60
    },

    dismissFeed(id: string) {
      this.feed = this.feed.filter(f => f.id !== id);
    },

    /**
     * 清理过期条目 —— 由 `AutoFeed` 组件定时调用。
     * V3.22（A3-1）：**只有 `info` 级会过期**。流已是主页面而非吐司，把机缘/凶险/突破
     *   一类条目按 9 秒散掉，等于让玩家错过刚发生的大事。
     */
    pruneFeed(maxAge = 9000) {
      const now = Date.now();
      this.feed = this.feed.filter(f =>
        f.sticky || f.permanent || f.severity !== 'info' || !f.pushedAt || now - f.pushedAt < maxAge,
      );
    },

    clearFeed() {
      this.feed = [];
    },

    // 自动推演（V3.7：按季 / 按年两档；V3.9：按年走轻量路径，不再逐步重算结算）
    startAuto(speed: Speed) {
      if (usePlayerStore().wangyue) return;
      this.speed = speed;
      this.inAutoFlow = speed !== 0;
      if (this.autoTimer) clearInterval(this.autoTimer);
      if (speed === 0) return;
      // V3.22（A4-2）：间隔取自 `tickMs`（慢/中/快），不再写死 2 秒
      const interval = Math.max(120, Math.floor(this.tickMs || 2000));
      this.autoTimer = setInterval(() => {
        if (this.autoTimer !== null && this.speed !== speed) return;   // 档位已切换
        if (speed === 'season') this.advanceSeason();
        else if (speed === 'year') this.advanceAutoYear();
      }, interval);
    },

    /**
     * V3.22（A4-2）：设定推演档速。若正在流动，按新间隔重开计时器（否则要等下一跳才生效）。
     * @param ms 120~5000，越界夹逼
     */
    setTickMs(ms: number) {
      this.tickMs = Math.max(120, Math.min(5000, Math.floor(ms)));
      if (this.speed !== 0) this.startAuto(this.speed);
    },

    // 暂停
    pause() {
      this.speed = 0;
      this.inAutoFlow = false;
      if (this.autoTimer) {
        clearInterval(this.autoTimer);
        this.autoTimer = null;
      }
    },


    // 设置速度
    setSpeed(speed: Speed) {
      if (speed === this.speed) {
        this.pause();
      } else {
        this.startAuto(speed);
      }
    },

    /** V3.7：跳到下一个吉季（夏至 / 冬至），最多推 4 季 */
    skipToFestival(): string | null {
      for (let i = 0; i < 4; i++) {
        this.advanceSeason();
        const bd = this.breakthroughDay;
        if (bd.ok) return bd.festival || null;
      }
      return null;
    },
  },
});
