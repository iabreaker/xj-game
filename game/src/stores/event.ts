/**
 * stores/event.ts — 事件系统（V2新建）
 * 原著依据：第13章杀人、第15章难民、第40章妖物、第82章刺杀
 */
import { defineStore } from 'pinia';
import { usePlayerStore } from './player';
import { useTimeStore } from './time';
import { useCombatStore } from './combat';
import { batchYearlyAdvance, getNPCRuntimes } from '@/engine/npc_ai';
// V3.26（阶段 D / D2）：轨道分流判据
import { currentTrack, isTrackB } from '@/engine/track';
import { registerDynamicNPC, getNPC, type NPC } from '@/data/npcs';
import { getItem, ALL_ITEMS } from '@/data/items';
import { FAQI_FULL } from '@/data/faqi-full';
import { getScene } from '@/data/scenes';
import { getWorldEventDecl, getWorldEventDeclById, WORLD_EVENTS_DECL, type WorldEventDecl, type EventEffect } from '@/data/world_events';
import { useFactionStore } from './faction';
// V3.19（T6）：果位压制事件需读席位占位者（世界状态）
import { useWorldStore } from './world';
import { FACTIONS } from '@/data/factions';
import { randomEventText } from '@/data/event-texts';
import type { ScheduledEvent, Severity } from '@/engine/time_advance';
import type { LogEntry } from './types';
// V3.23（阶段 B · 1.4）：世界动态改为**声明式规则池**（条件 + 权重 + 冷却），判定在纯函数层
import {
  EVENT_POOLS, poolInTrack,
  allEventRules, type EventPool,
} from '@/data/event_rules';
import { pickRule, markFired, type EventContext } from '@/engine/event_gate';

export type EventType = 'explore' | 'combat' | 'cultivate' | 'fortune' | 'world' | 'main' | 'social';
export type EventSeverity = 'info' | 'good' | 'warn' | 'danger';

/**
 * V3.6.1：事件 action 中的敌人简名 → NPC id
 * （此前的 `combat:snake` 找不到 NPC「snake」，战斗永远开不起来；实际 id 是 snake_demon）
 */
const ENEMY_ALIAS: Record<string, string> = {
  snake: 'snake_demon',
  she: 'snake_demon',
  tiger: 'tiger_demon',
  hu: 'tiger_demon',
  bandit: 'bandit',
  jiexiu: 'bandit',
  gu_lao: 'gu_lao',
};


export interface GameEvent {
  id: string;
  type: EventType;
  title: string;
  desc: string;
  severity: EventSeverity;
  options?: EventOption[];
  autoResolve?: boolean;
  rewards?: { yuehua?: number; lingshi?: number; reputation?: number; item?: string };
  /** V3.6：关键事件标记（前端 EventModal 据此显示原著章号 / 影响预告 / 不可回头提示） */
  chapterRef?: string;
  impacts?: string[];
  tag?: '主线' | '世界' | '家族' | '江湖';
  /** V3.6：来源声明 ID（中断后交回玩家时据此回查） */
  declId?: string;
  /** V3.6：玩家介入窗口文案（出席/缺席） */
  onAttend?: string;
  onAbsent?: string;
}

export interface EventOption {
  id: string;
  text: string;
  consequence: string;
  action?: string;
  /** V3.6：结构化后果写回（关键主线事件交互项） */
  effect?: EventEffect;
}

/** 按 id 取 NPC 显示名（用于日志/后果文案） */
function getNPCName(id: string): string {
  return getNPC(id)?.name || id;
}

/**
 * V3.23（阶段 B · 1.4）：按 id 从**规则池**取事件定义。
 * 用途：阴司垂眸等"池内事件"在推演中断后需要交回玩家处置（`collectScheduled` / `findEventById`）。
 * 池是唯一事实源——不要再在本地挂第二份事件数组（那就是"双份口径必腐烂"）。
 */
export function findRuleEvent(id: string): GameEvent | undefined {
  return allEventRules().find(r => r.id === id)?.event;
}

/**
 * V3.6（GDD-09 §9.1）：世界事件声明 → 前端可交互 GameEvent。
 * 有 choices 的关键事件：选项直接来自声明（不再给单一「知晓」按钮），
 * 且带 tag / 原著章号 / 影响预告，供 EventModal 渲染「关键事件」版式。
 */
export function declToEvent(decl: WorldEventDecl): GameEvent {
  const lines = [`${decl.desc}`, '', '影响：', ...decl.impacts.map(i => '· ' + i)];
  if (decl.playerWindow) {
    lines.push('', `介入窗口：第${decl.playerWindow.openYear}-${decl.playerWindow.closeYear}年`,
      `· 出席：${decl.playerWindow.onAttend}`,
      `· 缺席：${decl.playerWindow.onAbsent}`);
    if (decl.playerWindow.cost) {
      const c = decl.playerWindow.cost;
      const parts: string[] = [];
      if (c.lifespan) parts.push(`寿元 −${c.lifespan}`);
      if (c.action) parts.push(c.action);
      if (parts.length) lines.push(`· 代价：${parts.join(' / ')}`);
    }
  }
  const options: EventOption[] = decl.choices?.length
    ? decl.choices.map(c => ({ id: c.id, text: c.text, consequence: c.consequence, effect: c.effect }))
    : [{ id: 'ack', text: '知晓', consequence: '' }];
  return {
    id: decl.id,
    type: decl.tag === '家族' ? 'main' : 'world',
    title: `${decl.tag ? `【${decl.tag}】` : ''}${decl.title}`,
    desc: lines.join('\n'),
    severity: decl.severity,
    options,
    autoResolve: false,
    chapterRef: decl.chapter,
    impacts: decl.impacts,
    tag: decl.tag,
    declId: decl.id,
    onAttend: decl.playerWindow?.onAttend,
    onAbsent: decl.playerWindow?.onAbsent,
  };
}


// 原著事件库
const DAILY_EVENTS: GameEvent[] = [
  { id: 'd1', type: 'cultivate', title: '修炼感悟', desc: '静坐吐纳，灵气流转。', severity: 'good', autoResolve: true, rewards: { yuehua: 5 } },
  { id: 'd2', type: 'explore', title: '望月湖畔', desc: '湖面波光粼粼，鸥鹭栖息。发现一枚月玉石。', severity: 'good', autoResolve: true, rewards: { item: 'yueyushi' } },
  { id: 'd3', type: 'explore', title: '后山采药', desc: '后山密林中寻得蛇元木。', severity: 'good', autoResolve: true, rewards: { item: 'sheyuanmu' } },
  {
    id: 'd4', type: 'combat', title: '妖兽犯境',
    desc: '大黎山妖兽下山侵扰黎泾村！牲口已被拖走两头，村口的篱笆塌了半面。',
    severity: 'danger',
    options: [
      { id: 'fight', text: '迎战妖兽', consequence: '进入战斗（可获妖兽材料）', action: 'combat:snake_demon' },
      { id: 'flee', text: '退守村中', consequence: '声望 −5 · 村中受损', action: 'flee' },
    ],
  },
];

/**
 * V3.9（需求 4）：行商担中之物——**每次路遇，摊货轮换**
 *
 * 旧版行商只有一枚蛇元丹（写死 trade:sheyuan），买过就再无新鲜。
 * 现从「丹药 + 法器」池中现抽 3 件：丹药取可流通者（价 20~420），法器取前四阶（胎息~灵胚，价 ≤1200）。
 * 选项契约沿用 V3.6.1：`trade:<id>` 走八折熟客价；`trade:<id>:<n>` 为主动压价（原价六折，声望 −1）。
 */
let merchantSeq = 0;
export function makeMerchantEvent(): GameEvent {
  const danPool = ALL_ITEMS.filter(i => i.category === 'dan' && (i.price ?? 0) >= 20 && (i.price ?? 0) <= 420);
  const faqiPool = FAQI_FULL.filter(f => f.tier <= 4 && (f.price ?? 0) > 0 && (f.price ?? 0) <= 1200);
  const pick = <T,>(arr: T[], n: number): T[] => {
    const copy = [...arr];
    const out: T[] = [];
    while (out.length < n && copy.length) out.push(...copy.splice(Math.floor(Math.random() * copy.length), 1));
    return out;
  };
  const year = useTimeStore().year;
  const goods = [...pick(danPool, 2), ...pick(faqiPool, 1)];
  if (!goods.length) return DAILY_EVENTS[0];

  const options: EventOption[] = goods.map((g, idx) => {
    const price = g.price ?? 20;
    const cost = Math.max(1, Math.floor(price * 0.8));
    return {
      id: `buy_${idx}`,
      text: `买下${g.name}（${cost} 灵石）`,
      consequence: `灵石 −${cost} · 得${g.name}${g.category === 'faqi' ? '（法器）' : ''}`,
      action: `trade:${g.id}`,
    };
  });
  const first = goods[0];
  const haggleCost = Math.max(1, Math.floor((first.price ?? 20) * 0.6));
  options.push({
    id: 'haggle',
    text: `为${first.name}压价再谈`,
    consequence: `灵石 −${haggleCost} · 行商不悦（声望 −1）`,
    action: `trade:${first.id}:${haggleCost}`,
  });
  options.push({ id: 'ignore', text: '婉拒', consequence: '无变化', action: 'ignore' });

  return {
    id: `d5_${year}_${merchantSeq++}`,
    type: 'fortune',
    title: '路遇行商',
    desc: `行商路过黎泾村，担中摆着几件稀罕物事：${goods.map(g => g.name).join('、')}。可议价。`,
    severity: 'info',
    options,
  };
}


const SEASONAL_EVENTS: Record<string, GameEvent[]> = {
  '春': [
    { id: 's1', type: 'world', title: '春耕开始', desc: '黎泾村开始春耕，李家田产丰茂。', severity: 'info', autoResolve: true, rewards: { lingshi: 10 } },
    { id: 's2', type: 'cultivate', title: '春分吉日', desc: '春分昼夜平分，阴阳均衡，修炼效率提升。', severity: 'good', autoResolve: true, rewards: { yuehua: 20 } },
  ],
  '夏': [
    { id: 's3', type: 'cultivate', title: '夏至突破吉日', desc: '夏至日天气告生，阳明消暗，正是突破好时机！', severity: 'good', autoResolve: true, rewards: { yuehua: 30 } },
    { id: 's4', type: 'combat', title: '夏日妖兽活跃', desc: '大黎山妖兽在夏季异常活跃，须当心。', severity: 'warn', autoResolve: true },
  ],
  '秋': [
    { id: 's5', type: 'world', title: '秋收时节', desc: '金黄稻田起伏，李家秋收丰硕。', severity: 'good', autoResolve: true, rewards: { lingshi: 20 } },
    { id: 's6', type: 'explore', title: '秋高气爽', desc: '秋日适合外出探索，灵材易得。', severity: 'good', autoResolve: true, rewards: { item: 'yueyushi' } },
  ],
  '冬': [
    { id: 's7', type: 'cultivate', title: '冬至太阴最盛', desc: '冬至阴极阳生，太阴月华最盛，修炼加成！', severity: 'good', autoResolve: true, rewards: { yuehua: 40 } },
    { id: 's8', type: 'world', title: '寒冬腊月', desc: '寒冬难熬，族人需多加照料。', severity: 'info', autoResolve: true },
  ],
};

// 主线事件（按年份触发）
const MAIN_EVENTS: Record<number, GameEvent> = {
  1: { id: 'm1', type: 'main', title: '灵窍开启', desc: '玄珠符种降入丹田，灵窍开启，你踏上了修仙之路。', severity: 'good', autoResolve: true },
  5: { id: 'm5', type: 'main', title: '青池宗来人', desc: '青池宗青穗峰主司元白现身大黎山，欲收李家子弟为徒。', severity: 'info', options: [
    { id: 'accept', text: '同意拜师', consequence: '族人入青池宗', action: 'join_sect' },
    { id: 'refuse', text: '婉拒', consequence: '保持独立', action: 'refuse_sect' },
  ]},
  3: { id: 'm13', type: 'main', title: '李长湖遇刺', desc: '长子李长湖在坊市遭刺杀身亡！遗腹子李玄宣尚未出世。', severity: 'danger', autoResolve: true, rewards: { reputation: -10 } },
};

// V3.4（T-012）：中期剧情事件——拜师后到筑基之间的第2章空窗填充
//   同门竞争 / 司元白传功线 / 宗门例务，让筑基不再是纯数值堆叠
const MID_STORY_EVENTS: Record<number, GameEvent> = {
  6: { id: 'mid_tongmen', type: 'social', title: '同门较技', desc: '宗门/族中同辈较技论高下，有人不服你的进境，欲与你比试一场。', severity: 'info', options: [
    { id: 'fight', text: '下场比试', consequence: '胜之，同辈服膺', action: 'spar_win' },
    { id: 'yield', text: '谦让一二', consequence: '不争朝夕，人望渐起' },
  ]},
  8: { id: 'mid_siyuanbai', type: 'cultivate', title: '司元白传功', desc: '青穗峰主司元白讲《元清御雨诀》，你于座下听讲，如饮醍醐。', severity: 'good', autoResolve: true, rewards: { yuehua: 40, reputation: 5 } },
  10: { id: 'mid_liehai', type: 'social', title: '宗门例务', desc: '宗门派下例务：前往山脚巡守三日，或入坊市采买灵材。', severity: 'info', options: [
    { id: 'patrol', text: '领命巡守', consequence: '尽忠职守', action: 'sect_duty' },
    { id: 'decline', text: '借故推辞', consequence: '同门颇有微词' },
  ]},
};

// V3.23（阶段 B · 1.4）：原「60% 概率随机取一条」的两个事件池数组**已迁出**本文件，
//   改为声明式规则池 data/event_rules.ts（条件 + 权重 + 冷却），由 engine/event_gate.ts 判定。
//   本文件只负责装配上下文与写留痕。

/**
 * V3.19（T6）：果位压制事件——本道果主察觉你在他位上求金，遣人送来一卷「求金法」。
 * 原著依据【A】：渌水真君传迟瑞、迟尉「五行求金法」，分明是不想两人突破成功。
 *
 * 三条出路（**不新造事件通道**，走既有 `fireEvent` + `handleAction`）：
 *   · 收下（`seat:accept`）——拿到的是 **fake 法**（T3 鉴别机制兜底：鉴定后可反将一军）
 *   · 婉拒（`seat:refuse`）——不接这份"好意"
 *   · 揭穿（`seat:expose`）——仅当**你已鉴定出手中伪法**时可选：得把柄，但结怨更深
 */
export function makeSeatSuppressionEvent(dao: string, holderName: string): GameEvent {
  const year = useTimeStore().year;
  const player = usePlayerStore();
  const heldFake = (() => {
    const m = player.qiujinMethod;
    return !!m?.identified && m.id === 'wuxing';
  })();
  const options: EventOption[] = [
    {
      id: 'accept', text: '收下这份「好意」', action: 'seat:accept',
      consequence: '得《五行求金法》（未鉴别）· 关系 +5',
    },
    { id: 'refuse', text: '婉拒，说自己另有打算', action: 'seat:refuse', consequence: '关系 −5' },
  ];
  if (heldFake) {
    options.push({
      id: 'expose', text: '取出鉴过的法卷，当面揭穿', action: 'seat:expose',
      consequence: '关系 −20 · 得其把柄（他日可挟）',
    });
  }
  return {
    id: `seatpress_${dao}_${year}`,
    type: 'world',
    title: '一封荐法之信',
    desc: `${holderName}遣人送来一卷法帖，说是「念你求道不易，特赠一法」。法帖上的字漂亮极了，条条都像正理——可你分明听说，本道果位如今还坐在他屁股底下。`,
    severity: 'warn',
    options,
  };
}

export const useEventStore = defineStore('event', {
  state: () => ({
    pendingEvent: null as GameEvent | null,
    eventLog: [] as { year: number; event: GameEvent; resolved?: string }[],
    activeEvents: [] as GameEvent[],
    /** V3.5：静默推演期间被顺延的「危险抉择」事件（不替玩家代劳，推演结束后交回） */
    deferred: [] as GameEvent[],
    /** V3.7：最近一次事件处置（供推演结算页显示「已处置」） */
    lastChoice: null as { declId: string; title: string; year: number; optionId: string; text: string; result: string } | null,
  }),

  actions: {
    // 每日事件
    triggerDailyEvent() {
      if (Math.random() < 0.3) {  // 30%概率触发
        const evt = DAILY_EVENTS[Math.floor(Math.random() * DAILY_EVENTS.length)];
        this.fireEvent(evt);
      }
      // V3.9（需求 4）：行商摊货轮换（丹药 2 + 法器 1，每次不同）
      if (Math.random() < 0.2) this.fireEvent(makeMerchantEvent());
      // V3.1（需求4.1）：古风见闻（40%概率，纯叙事，半文半白）
      if (Math.random() < 0.4) this.fireFlavorEvent();
    },

    // 每月事件
    triggerMonthlyEvent() {
      if (Math.random() < 0.5) {
        const evt = DAILY_EVENTS[Math.floor(Math.random() * DAILY_EVENTS.length)];
        this.fireEvent(evt);
      }
    },

    /** V3.1（需求4.1）：古风见闻事件——取自玄鉴模拟器 EVENT_TEXTS 文案库 */
    fireFlavorEvent() {
      const player = usePlayerStore();
      const { title, text } = randomEventText(player.realm);
      this.fireEvent({
        id: `flavor_${Date.now()}_${Math.floor(Math.random() * 10000)}`,
        type: 'explore',
        title,
        desc: text,
        severity: 'info',
        autoResolve: true,
      });
    },

    // 季节事件
    triggerSeasonalEvent(season: string) {
      const events = SEASONAL_EVENTS[season] || [];
      if (events.length > 0) {
        const evt = events[Math.floor(Math.random() * events.length)];
        this.fireEvent(evt);
      }
    },

    /**
     * V3.23（阶段 B · 1.4）：从**规则池**触发一条事件（条件 → 冷缺 → 权重）。
     *
     * 留痕写入 `player.eventRuleLog`（ruleId → { year, count }），这是冷却与一次性的**唯一依据**
     * （随档携带；不写留痕则冷却永不生效，是典型的"配而不用"）。
     * @returns 实际触发的事件（未触发为 null）——返回值便于门禁直接断言，不必靠日志反推
     */
    fireRuleFromPool(pool: EventPool): GameEvent | null {
      if (usePlayerStore().wangyue) return null;
      const player = usePlayerStore();
      const time = useTimeStore();
      const ctx: EventContext = {
        year: time.year,          // 铁律 9：取历法年（`player.year` 季中不同步）
        season: time.season,
        faction: player.faction as string | undefined,
        dao: player.dao,
        realm: player.realm,
        flags: player.worldFlags,
        relations: player.npcRelations,
        log: player.eventRuleLog,
      };
      // 随机源在调用处传入（`pickRule` 内部最多消费两次：池级年度概率 + 池内权重抽取）
      const rule = pickRule(pool, ctx, Math.random);
      if (!rule) return null;
      this.fireEvent(rule.event);
      player.eventRuleLog = markFired(player.eventRuleLog, rule.id, time.year);
      return rule.event;
    },

    // 年度世界事件（NPC自动修炼/突破/离世 + 主线事件 + 势力动态 + 大事件声明）
    triggerYearlyEvent() {
      if (usePlayerStore().wangyue) return;
      const player = usePlayerStore();
      // 与闭关排期保持一致，自由推演不触发固定年表。
      if (!isTrackB()) {
        // V3.1（需求4.4）：世界大事件声明（原著关键事件时间线，一次性）
        const decl = getWorldEventDecl(player.year);
        if (decl) {
          this.fireWorldDecl(decl);
        }
        // 主线事件检查
        if (MAIN_EVENTS[player.year]) {
          this.fireEvent(MAIN_EVENTS[player.year]);
        }
        // V3.4（T-012）：中期剧情事件（胎息~练气阶段，打破拜师到筑基的单调循环）
        const mid = MID_STORY_EVENTS[player.year];
        if (mid && player.realm >= 1 && player.realm <= 8) {
          this.fireEvent(mid);
        }
      }
      // V3.23（阶段 B · 1.4）：世界动态改为**条件化规则池**——
      //   旧实现是「60% 概率 + 6 条里纯随机」，不判势力/道途/境界/年份，人人所见相同。
      //   现按「先筛条件与冷却 → 池级年度概率 → 池内按权重抽」三步，并写规则留痕（冷却/一次性）。
      // V3.29（阶段 D / D5）：**分池改为数据驱动**——`EventPool.track` 是唯一声明，
      //   由 `poolInTrack` 过滤、按 `EVENT_POOLS` 声明顺序依次抽取（world→high→legacy→frontier，
      //   与旧实现逐池等价）；新增 B 轨池只需写 `track: 'B'`，不再需要改这里的手写分支。
      const track = currentTrack();
      for (const pool of EVENT_POOLS) {
        if (poolInTrack(pool, track)) this.fireRuleFromPool(pool);
      }
      // V3.19（T6）：果位压制——与本道果主结怨、关系已冷（<41）时，其遣人送来「求金法」
      //   （fake 法，T3 鉴别机制兜底）。约四成年份一次；无实体占位者（远在他方）不压制。
      if (player.realm === 9 && player.seatGrudgeOf(player.dao) && Math.random() < 0.4) {
        const dao = player.dao || '';
        const pos = useWorldStore().seats?.[dao]?.positive as { holderId?: string | null; holder?: string | null } | undefined;
        const holderId = pos?.holderId || '';
        if (holderId && (player.npcRelations[holderId] ?? 0) < 41) {
          this.fireEvent(makeSeatSuppressionEvent(dao, pos?.holder || '本道果主'));
        }
      }
      // V2.4 修复断点：NPC AI 年度推进接入主循环（总纲§9.2）
      const runtimes = getNPCRuntimes();
      if (runtimes) {
        batchYearlyAdvance(runtimes);
      }
    },

    /**
     * V3.6（GDD-09 §2.2 / §4.2）：世界大事件声明——弹窗公告 + 纪事 + 势力关系联动。
     * 关键事件（带 choices）改为**强制交互**：不 autoResolve，玩家必须在选项里做出决定。
     * 已触发过的事件不再重复（worldDeclsFired 随存档携带）。
     */
    fireWorldDecl(decl: WorldEventDecl) {
      const player = usePlayerStore();
      const fired = player.worldDeclsFired || (player.worldDeclsFired = []);
      if (fired.includes(decl.id)) return;      // 幂等：中断路径与年度路径不重复触发
      fired.push(decl.id);

      // 势力关系联动（按名称匹配势力）
      if (decl.factionChange) {
        const f = FACTIONS.find(x => x.name === decl.factionChange!.name);
        if (f) {
          useFactionStore().rtOf(f.id).goodwill += decl.factionChange.goodwill;
        }
      }
      player.addLog(`【${decl.tag || '世界'}】${decl.title}`, 'world');
      this.fireEvent(declToEvent(decl));
    },

    /**
     * V3.6：按声明 ID 触发（推演中断时把窗口内命中的关键事件交回玩家）。
     * @returns 是否确实触发了（已触发过则返回 false）
     */
    fireDeclById(id: string): boolean {
      const decl = getWorldEventDeclById(id);
      if (!decl) return false;
      const player = usePlayerStore();
      const fired = player.worldDeclsFired || (player.worldDeclsFired = []);
      if (fired.includes(decl.id)) return false;
      this.fireWorldDecl(decl);
      return true;
    },

    /**
     * V3.6（GDD-09 §4.2）：把选项的结构化后果写回世界。
     * 关键主线事件的交互项由此生效——数值/好感/旗标/NPC 生死/家族损失。
     */
    applyEffect(effect: EventEffect | undefined, optText = '') {
      if (!effect) return;
      const player = usePlayerStore();
      const lines: string[] = [];

      if (effect.lingshi) { player.gainLingshi(effect.lingshi); lines.push(`灵石 ${effect.lingshi > 0 ? '+' : ''}${effect.lingshi}`); }
      if (effect.yuehua) { player.gainYuehua(effect.yuehua); lines.push(`月华 ${effect.yuehua > 0 ? '+' : ''}${effect.yuehua}`); }
      if (effect.reputation) { player.gainReputation(effect.reputation); lines.push(`声望 ${effect.reputation > 0 ? '+' : ''}${effect.reputation}`); }
      if (effect.daoxing) { player.gainDaoxing(effect.daoxing); lines.push(`道行 +${effect.daoxing}`); }
      // V3.20（T9）：灵氛转象——事件改写某场景意象（原著「石塘一年半载转【甲乙形】」）
      if (effect.sceneImagery) {
        const si = effect.sceneImagery;
        useWorldStore().shiftSceneImagery(si.sceneId, si.tags, si.untilYear);
        const nm = getScene(si.sceneId)?.name || si.sceneId;
        lines.push(`${nm} 灵氛转象（${si.tags.join('、')}，至第 ${si.untilYear} 年）`);
      }
      // 寿元消耗（P2「命是货币」）：直接推进玩家年龄，不额外走时间
      if (effect.lifespan) { player.age += effect.lifespan; lines.push(`寿元 −${effect.lifespan}`); }

      if (effect.factionGoodwill) {
        const f = FACTIONS.find(x => x.name === effect.factionGoodwill!.faction);
        if (f) {
          useFactionStore().rtOf(f.id).goodwill += effect.factionGoodwill.delta;
          lines.push(`${f.name} 好感 ${effect.factionGoodwill.delta > 0 ? '+' : ''}${effect.factionGoodwill.delta}`);
        }
      }
      if (effect.npcGoodwill?.length) {
        for (const g of effect.npcGoodwill) {
          player.adjustNPCRelation(g.npc, g.delta);
          lines.push(`${getNPCName(g.npc)} 好感 ${g.delta > 0 ? '+' : ''}${g.delta}`);
        }
      }
      if (effect.npcDeath?.length) {
        const runtimes = getNPCRuntimes();
        for (const id of effect.npcDeath) {
          if (runtimes?.[id]) {
            runtimes[id].alive = false;
            runtimes[id].deathReason = '原著既定之死（不可改写）';
          }
          lines.push(`${getNPCName(id)} 殁`);
        }
      }
      if (effect.clanLoss) lines.push(`家族折损 ${effect.clanLoss} 口`);
      if (effect.flag) {
        const flags = player.worldFlags || (player.worldFlags = {});
        flags[effect.flag] = true;
        lines.push(`【${effect.flag}】`);
      }
      // V3.21：附属旗标与「玄鉴裂痕 −1」承诺的兑现（已修复 +1，clamp 0..7）
      if (effect.extraFlags?.length) {
        const flags = player.worldFlags || (player.worldFlags = {});
        for (const f of effect.extraFlags) flags[f] = true;
        lines.push(`【${effect.extraFlags.join('】【')}】`);
      }
      if (effect.mirrorCracks) {
        const before = player.mirrorCracks;
        player.mirrorCracks = Math.max(0, Math.min(7, before + effect.mirrorCracks));
        if (player.mirrorCracks !== before) lines.push(`玄鉴已修复 ${player.mirrorCracks}/7`);
      }
      // V3.25（1.5）：事件落伤（阴司追索等）——走玩家侧唯一入口 `inflictInjury`（取更重者）
      if (effect.injury) {
        const before = player.injuryLevel();
        player.inflictInjury(effect.injury, '阴司追索');
        if (player.injuryLevel() > before) lines.push(`伤势：${player.injuryLabel()}`);
      }
      // V3.22（P0-④）：为原著 `process` 档配角争得延后年数（**只增不减**——命数可延不可撤）
      if (effect.delayDeath) {
        const { npcId, years } = effect.delayDeath;
        const flags = player.worldFlags || (player.worldFlags = {});
        const key = `delay_death_${npcId}`;
        const prev = typeof flags[key] === 'number' ? (flags[key] as number) : 0;
        const next = Math.max(prev, years);          // 只增不减：不得把已争得的年数改少
        flags[key] = next;
        const nm = getNPCName(npcId);
        lines.push(`命数延后：${nm} +${next} 年`);
        // 玩家可见反馈：延后即写入纪事（消费端会把它标为「原著命数（已延后）」）
        player.addLog(`【续命】你为${nm}争得 ${next} 年之数。命数可延，不可撤——他终究要走，只是晚些。`, 'main');
      }

      const tail = effect.note ? effect.note : `${optText}。`;
      player.addLog(effect.note ? `【抉择】${tail}` : `【抉择】${optText}。（${lines.join('，')}）`, 'main');
    },

    // 触发事件
    fireEvent(event: GameEvent) {
      if (usePlayerStore().wangyue) return;
      const time = useTimeStore();
      this.eventLog.unshift({ year: time.year, event });
      // V3.5：事件日志上限——长程推演（百年闭关）下避免无界增长（GDD-11 §7 性能约束）
      if (this.eventLog.length > 300) this.eventLog.length = 300;

      // V3.9：推演中（自动流动 / 闭关推演）事件走右上角事件流，不再打断视野
      if (time.speed !== 0 || time.inAutoFlow) {
        const tag = event.tag || (event.type === 'main' ? '主线' : event.type === 'world' ? '世界' : '见闻');
        time.pushFeed({
          title: event.title,
          text: event.desc,
          severity: event.severity,
          tag,
          sticky: !event.autoResolve,   // 须玩家处置者不自动消失
        });
      }

      if (event.autoResolve) {
        this.resolveEvent(event, 'auto');
      } else {
        this.pendingEvent = event;
        // V3.6.1：交互事件须等玩家处置——自动推演立即暂停，
        //   否则下一个 tick（2s）就会推进时间并覆盖待决事件，玩家点了等于没点（GDD-11 §4.4）
        time.pause();
      }
    },

    // 解决事件
    resolveEvent(event: GameEvent, optionId: string): string | null {
      const player = usePlayerStore();
      const time = useTimeStore();

      if (event.rewards) {
        if (event.rewards.yuehua) player.gainYuehua(event.rewards.yuehua);
        if (event.rewards.lingshi) player.gainLingshi(event.rewards.lingshi);
        if (event.rewards.reputation) player.gainReputation(event.rewards.reputation);
        if (event.rewards.item) player.addItem(event.rewards.item);
      }

      // V2.2修复：开场事件m1——灵窍开启，执行开窍（修复无法修炼BUG）
      if (event.id === 'm1') {
        player.openLingQiao(true);
      }

      // V2.4 原著校准：m13李长湖遇刺（原著第82章）——李长湖身死，遗腹子李玄宣诞生入世界
      // V3.11（NPC-11）口径裁决：GDD-09 §2 年表定为 **XJ3**（「3 | 82 前 | 李长湖遇刺（20岁）」），
      //   与人物卡 deathYear=3 一致；此前事件挂在第 13 年，两处硬数据自相矛盾，现校正为第 3 年。
      if (event.id === 'm13') {
        settleChanghu();
      }

      // V3.1（需求4.8）：阴司索命——生存判定（正位金性/道行/玄鉴匿迹加成）
      if (event.id === 'w_yinsi') {
        const hidOk = optionId === 'hide' && player.mirrorFrags >= 1;
        const hideBonus = hidOk ? 0.3 : 0;
        const survive = 0.40 + (player.goldType === '正位' ? 0.18 : 0) + player.daohui / 100 + hideBonus;
        if (Math.random() < Math.min(0.88, survive)) {
          player.addLog(`【阴司退去】你${hidOk ? '借玄鉴匿去行迹，' : ''}以金性与道行撑过阴司合围，幽冥气息最终退去。`, 'event');
        } else {
          player.dead = true;
          player.deathReason = '阴司循旧命数追索，金性在幽冥法下断去';
          player.addLog('【身陨】阴司循旧命数追索，金性在幽冥法下断去……', 'event');
        }
      }

      // 处理选项（V3.6.1：动作反馈回传前端，避免「点了没反应」）
      const opt = event.options?.find(o => o.id === optionId);
      const feedback = opt?.action ? this.handleAction(opt.action) : null;

      // V3.6：关键主线事件的交互后果写回（GDD-09 §4.2）
      if (opt && optionId !== 'auto') {
        this.applyEffect(opt.effect, opt.text);
      }

      // 纪事条目：关键事件走「主线」配色，其余按事件类型
      const logType: LogEntry['type'] =
        optionId === 'auto' ? 'event'
          : event.type === 'main' ? 'main'
            : event.type === 'world' ? 'world'
              : 'event';
      player.addLog(`【${event.title}】${feedback || opt?.consequence || event.desc}`, logType);

      // V3.7：留痕——① 当世大势「已至」事件的操作记录；② 推演结算页的「已处置」展示
      if (optionId !== 'auto' && opt) {
        const rec = { year: time.year, optionId, text: opt.text, result: feedback || opt.consequence || '' };
        this.lastChoice = { declId: event.declId || event.id, title: event.title, ...rec };
        if (event.declId) {
          const store = player.worldDeclChoices || (player.worldDeclChoices = {});
          store[event.declId] = rec;
        }
      }
      this.pendingEvent = null;
      return feedback;
    },

    /**
     * 处理事件选项的动作（V3.6.1 补全）
     * 原则：交互必须产生**真实且可见**的后果——原先 combat 只写一行日志（战斗不开始）、
     *      trade 灵石不足时静默无操作，玩家点完什么也没发生。
     * @returns 反馈文案（App 以 Toast 提示；null = 无需提示）
     */
    handleAction(action: string): string | null {
      const player = usePlayerStore();
      const [type, target, arg] = action.split(':');
      switch (type) {
        case 'combat': {
          // 真正进入战斗（敌人可用简名，见 ENEMY_ALIAS）
          const enemyId = ENEMY_ALIAS[target] || target;
          const enemy = getNPC(enemyId);
          if (!enemy) {
            player.addLog(`【作罢】${target} 未曾露面，此事不了了之。`, 'system');
            return '对手未至，此事作罢。';
          }
          const rt = getNPCRuntimes()?.[enemyId];
          if (rt && !rt.alive) {
            player.addLog(`【作罢】${enemy.name} 已死，无人应战。`, 'system');
            return `${enemy.name}已死，不必再战。`;
          }
          useCombatStore().startCombat(enemyId);
          player.addLog(`【交锋】你迎上${enemy.name}，战斗开始！`, 'combat');
          return `遭遇${enemy.name}，已入战局！`;
        }
        case 'flee':
          player.gainReputation(-5);
          player.addLog('【退守】你退回村中，妖兽拖走了牲口。', 'combat');
          return '你退守村中。声望 −5。';
        // V3.19（T6）：果位压制的三条出路
        case 'seat': {
          const dao = player.dao || '';
          const holderId = (useWorldStore().seats?.[dao]?.positive as { holderId?: string | null } | undefined)?.holderId || '';
          const bump = (d: number) => {
            if (holderId) player.setNPCRelation(holderId, (player.npcRelations[holderId] ?? 0) + d);
          };
          if (target === 'accept') {
            player.addItem('qiujin_wuxing', 1);
            bump(5);
            player.addLog('【收下】你收下那卷法帖——尚未鉴别，真伪难料。', 'event');
            return '得《五行求金法》一卷（未鉴别）。';
          }
          if (target === 'refuse') {
            bump(-5);
            player.addLog('【婉拒】你推说法帖太贵重，不敢当。来人笑意僵了一瞬。', 'event');
            return '你婉拒了这份好意。';
          }
          // expose：须已鉴定出手中的伪法（T3 前置）
          const m = player.qiujinMethod;
          if (!m?.identified || m.id !== 'wuxing') {
            player.addLog('【无从揭穿】你手中并无鉴过的伪法凭据。', 'system');
            return '你没有可拿来对质的凭据。';
          }
          player.seatPact = { ...(player.seatPact || {}), [dao]: 'leverage' };
          bump(-20);
          player.addLog('【揭穿】你当面点破那卷法帖的破绽——来人脸色变了。此事此后可由你要挟。', 'event');
          return '你揭穿了他，也拿到了把柄。';
        }
        case 'trade': {
          // 行商交易：议价与余额校验（原先仅硬编码 sheyuan 且不足时静默）
          const item = getItem(target);
          if (!item) {
            player.addLog(`【交易未成】行商担中并无「${target}」。`, 'system');
            return '行商担中并无此物。';
          }
          const price = item.price ?? 20;
          const cost = arg !== undefined ? Math.max(1, Math.floor(Number(arg) || price)) : Math.max(1, Math.floor(price * 0.8));
          if (!player.canAfford(cost)) {
            player.addLog(`【交易未成】灵石不足（需 ${cost}，当前 ${player.lingshi}）。`, 'system');
            return `灵石不足：需 ${cost}，你只有 ${player.lingshi}。`;
          }
          player.spendLingshi(cost);
          player.addItem(target, 1);
          // 只有**主动压价**（显式议价且低于物品原价）才惹行商不快；默认八折是熟客价
          if (arg !== undefined && cost < price) player.gainReputation(-1);
          player.addLog(`【交易】以 ${cost} 灵石购得${item.name}。`, 'event');
          return `以 ${cost} 灵石购得${item.name}。`;
        }
        case 'join_sect':
          // V2.4 原著校准（第22-23章）：李尺泾拜入青池宗青穗峰，师从司元白
          {
            const runtimes = getNPCRuntimes();
            if (runtimes?.li_chijing?.alive) {
              runtimes.li_chijing.location = 'xiuyue_zong';
            }
            if (player.faction === 'qingchi') {
              player.addLog('你已在青池宗门下，族弟李尺泾亦拜入青穗峰，与你同门。', 'event');
            } else {
              player.addLog('李尺泾拜入青池宗青穗峰，师从司元白。', 'event');
            }
          }
          return '李尺泾入了青穗峰。';
        case 'spar_win':
          // V3.4（T-012）：同门较技获胜——修为+3，声望+2
          player.gainXw(3);
          player.gainReputation(2);
          player.addLog('同门较技获胜，同辈服膺。', 'social');
          return '较技获胜：修为 +3，声望 +2。';
        case 'sect_duty':
          // V3.4（T-012）：宗门例务——灵石+30，声望+1
          player.gainLingshi(30);
          player.gainReputation(1);
          player.addLog('领命巡守三日，宗门例务了结，得灵石30。', 'social');
          return '例务了结：灵石 +30，声望 +1。';
        case 'ignore':
        case 'refuse_sect':
          return null;
      }
      return null;
    },

    // 关闭待处理事件
    dismissPending() {
      this.pendingEvent = null;
    },

    /** V3.5：顺延一个危险抉择事件（静默推演中不代玩家决定生死） */
    defer(event: GameEvent) {
      if (!this.deferred.some(e => e.id === event.id)) this.deferred.push(event);
    },

    /** V3.5：取出最早顺延的事件（推演结束后逐个交回玩家） */
    popDeferred(): GameEvent | null {
      return this.deferred.shift() || null;
    },

    /**
     * V3.22（A0-1）：从存档恢复事件运行态——**只恢复顺延队列**。
     *
     * `pendingEvent` / `activeEvents` / `lastChoice` 是**前台瞬时态**，跨档携带只会造成
     * "读档即弹一个不知从哪来的事件"；`eventLog` 是推演结算的差分缓冲，读档后重开计数。
     * 顺延队列存的是事件 id（由 `captureSnapshot` 记录），恢复时经 `findEventById` 回填，
     * 找不到的由调用方如实告知，**不留空壳**。
     */
    hydrateRuntime(deferred: GameEvent[] = []) {
      this.pendingEvent = null;
      this.activeEvents = [];
      this.lastChoice = null;
      this.eventLog = [];
      this.deferred = [...deferred];
    },
  },
});

// ============================================================================
// V3.5：推演调度器（GDD-11 §4.2）
//   把四类事件源装配为 (fromYear, toYear] 窗口内的 ScheduledEvent 列表：
//     · 定点大事件   WORLD_EVENTS_DECL（原著世界时间线）
//     · 主线节点     MAIN_EVENTS / MID_STORY_EVENTS
//     · NPC 生死簿   定点原著死亡（m13 李长湖遇刺等，走结算页讣告，不中断）
//     · 势力演化     势力好感变动随世界声明一并入列
//   中断规则：severity='danger' 且非 autoResolve（即需要玩家抉择）才中断推演；
//   另：紫府以上每 50 年阴司垂眸一次（凭金性越过肉身大限太久，命痕被照见）——强制中断。
// ============================================================================

/** 紫府以上阴司索命周期（年） */
export const YINSI_PERIOD = 50;

/** 需要玩家抉择的 danger 事件才中断推演 */
function interruptive(severity: Severity, autoResolve?: boolean): boolean {
  return severity === 'danger' && !autoResolve;
}

/**
 * V3.22（A2-2）：待决事件是否需要**全屏模态打断**（用户意见 1.6：事件页作为主页面）。
 *
 * 口径与「关键事件」完全同源（`EventCardBody.isKey` / GDD-09 §4.2）：
 *   danger/warn **且** 至少两个真实分支 —— 即"不可回头"的抉择才值得抢占整个屏幕；
 *   其余（info/good、单一确认项、自动结算）一律在事件流内就地处置，不再打断视野。
 *
 * ⚠ 但**「待决事件必有出路」这条防线不能破**（V3.6.1 事故：事件还挂在 pendingEvent 上，
 *   模态却被清出栈 ⇒ 玩家点任何选项都"没反应"）。因此本函数为假时，事件流主屏
 *   （`EventStreamView` 的待决区）与底栏「事件」角标必须提供入口，两处一起构成出口。
 */
export function needsModalInterrupt(e: GameEvent | null | undefined): boolean {
  if (!e) return false;
  const realChoices = (e.options || []).filter(o => o.id !== 'ack' && o.id !== 'auto');
  return realChoices.length >= 2 && (e.severity === 'danger' || e.severity === 'warn');
}

/** 装配 (fromYear, toYear] 窗口内的已排期事件（按年升序） */
export function collectScheduled(fromYear: number, toYear: number, playerRealm = 0): ScheduledEvent[] {
  const out: ScheduledEvent[] = [];

  // V3.26（阶段 D / D2 分流点 #3）：轨道 B **不按原著年表强制**——32 条年表事件降级为奇遇
  //   （由条件化事件池 `data/event_rules.ts` + `engine/event_gate.ts` 承接）。
  //   数据一行不改；轨道 A 的排期行为完全不变（既有断言零改动）。
  if (isTrackB()) return out;
  for (const d of WORLD_EVENTS_DECL) {
    if (d.year > fromYear && d.year <= toYear) {
      out.push({
        id: d.id, year: d.year, title: d.title, desc: d.desc,
        severity: d.severity, source: 'world', impacts: d.impacts,
        // V3.6：带 choices + 介入窗口的关键事件必须中断推演，交玩家决断（GDD-09 §4.2）
        interrupt: !!d.choices?.length && d.severity === 'danger' && !!d.playerWindow,
      });
    }
  }

  for (const key of Object.keys(MAIN_EVENTS)) {
    const yr = Number(key);
    if (yr > fromYear && yr <= toYear) {
      const e = MAIN_EVENTS[yr];
      out.push({
        id: e.id, year: yr, title: e.title, desc: e.desc, severity: e.severity,
        source: 'main', interrupt: interruptive(e.severity, e.autoResolve),
      });
    }
  }

  for (const key of Object.keys(MID_STORY_EVENTS)) {
    const yr = Number(key);
    if (yr > fromYear && yr <= toYear) {
      const e = MID_STORY_EVENTS[yr];
      out.push({
        id: e.id, year: yr, title: e.title, desc: e.desc, severity: e.severity,
        source: 'main', interrupt: interruptive(e.severity, e.autoResolve),
      });
    }
  }

  // 阴司垂眸（紫府以上）：周期性强中断——静默推演中不可替玩家承受生死判定
  if (playerRealm >= 9) {
    const yinsi = findRuleEvent('w_yinsi');
    if (yinsi) {
      for (let y = fromYear + 1; y <= toYear; y++) {
        if (y % YINSI_PERIOD === 0) {
          out.push({
            id: `w_yinsi_${y}`, year: y, title: yinsi.title, desc: yinsi.desc,
            severity: 'danger', source: 'npc', interrupt: true,
          });
        }
      }
    }
  }

  return out.sort((a, b) => a.year - b.year || a.id.localeCompare(b.id));
}

/** 按 id 取回可触发的事件定义（中断后交回玩家处置时使用） */
export function findEventById(id: string): GameEvent | undefined {
  if (id.startsWith('w_yinsi')) return findRuleEvent('w_yinsi');
  const mid = Object.values(MID_STORY_EVENTS).find(e => e.id === id);
  if (mid) return mid;
  const main = Object.values(MAIN_EVENTS).find(e => e.id === id);
  if (main) return main;
  // V3.6：关键世界事件（带 choices）也可作为推演中断的交回目标
  const decl = getWorldEventDeclById(id);
  if (decl) return declToEvent(decl);
  return undefined;
}

/** 交接与新生只处理一次。新章不附带旧 m13 的声望结算。 */
export function settleChanghu() {
  const player = usePlayerStore();
  const runtimes = getNPCRuntimes();
  if (runtimes?.li_changhu?.alive) {
    runtimes.li_changhu.alive = false;
    runtimes.li_changhu.deathReason = '遇刺身亡';
  }
  if (runtimes && !runtimes['li_xuanxuan']) {
    const xuanxuan: NPC = {
      id: 'li_xuanxuan', name: '李玄宣', gen: '十世', role: '李长湖遗腹子', gender: '男',
      realm: 0, minor: 0, dao: 'taiyin', daoName: '太阴', talent: 2, daohui: 3,
      personality: '温和', likes: ['读书', '族务'], dislikes: ['争斗'],
      relationship: 70, stance: 'ally', location: 'wangyue_home',
      desc: '李长湖遗腹子，玄字辈。原著中13岁掌事的嫡系传承。',
      events: [],
    };
    registerDynamicNPC(xuanxuan);
    runtimes['li_xuanxuan'] = {
      id: 'li_xuanxuan', realm: 0, minor: 0, xw: 0, age: 0,
      alive: true, location: 'wangyue_home', locationUntil: 0,
      breakthroughPending: false, lastBreakthrough: 0, pills: 0,
      realmCap: 8,   // V3.9：无原著境界记录，按资质（白毫二寸）所许为上限
    };
    player.addLog('【新生命】李长湖遗腹子李玄宣诞生，李家嫡系有后。', 'social');
  }
}
