/**
 * data/event_rules.ts — 世界事件规则池（V3.23 · 阶段 B · 用户意见 1.4）
 *
 * 【为什么要有这一层】
 * 旧实现：`if (Math.random() < 0.6) { 从 6 条里纯随机取一条 }` —— 事件**不判势力、不判道途、
 * 不判境界、不判年份**，任何人任何年份看到的都是同一个桶。用户意见 1.4 要求
 * 「事件需要优化根据势力和条件触发」，故把事件改写成**声明式规则**：
 *   条件（势力 / 道途 / 境界 / 年份 / 旗标 / 与某人关系 / 季节）
 *   + 权重（同池内相对概率）+ 冷却（同规则最短间隔年）+ 一次性（once）
 *
 * 【证据分级】本文件的既有条目沿用原著世界事件口径（镗金门/万家/魏朝/月华元府/落霞山，
 * 见 `data/world_events.ts` 的时间线）；**新增的分势力/分道途条目属「游戏性事件」（D 级改写）**，
 * 故一律**不写 `chapterRef`**——原著章号只给有原文依据的条目，不得张冠李戴。
 *
 * 【纪律】每条规则**必须至少有一个条件维度**（否则就退化成旧的纯随机桶）；门禁 [22] 会断言这一点，
 * 并断言「每个开局势力 / 每个开局道途都至少有一条专属规则」。
 */
import type { GameEvent } from '@/stores/event';

/** 事件前置条件（全部字段之间是**与**关系；未填写的维度不参与判定） */
export interface EventCondition {
  /** 出身/所属势力（`player.faction`） */
  faction?: string[];
  /** 道途（`player.dao`）——注意：李家玩家亦可在「功法抉择」改修玉真/阴阳，故道途条件与势力条件不等价 */
  dao?: string[];
  /** 大境下限 / 上限（含端点；沿用非连续境界枚举，比较用数值本身） */
  realmMin?: number;
  realmMax?: number;
  /** 年份窗口（含端点） */
  yearMin?: number;
  yearMax?: number;
  /** 必须为真的世界旗标（`player.worldFlags`） */
  flags?: string[];
  /** 必须**不存在**的世界旗标 */
  flagAbsent?: string[];
  /** 与某人的好感区间（含端点） */
  npcRelation?: { id: string; min?: number; max?: number };
  /** 限定季节（0春 1夏 2秋 3冬） */
  season?: number[];
}

export interface EventRule {
  id: string;
  /** 同池内相对权重（> 0） */
  weight: number;
  /** 同一规则两次触发的最短间隔年（未填 = 不限） */
  cooldownYears?: number;
  /** 只触发一次（写入 `eventRuleLog` 后永不再触发） */
  once?: boolean;
  condition: EventCondition;
  event: GameEvent;
}

export interface EventPool {
  id: string;
  label: string;
  /**
   * V3.29（阶段 D / D5）：该池**在哪些轨道参与抽取**（缺省 'both'）。
   * · 'both' = 两轨都出（既有两个池即此，**不改变任何既有行为**）
   * · 'B'    = 仅推演架空（新增的「江湖事」池、以及由年表派生的「旧闻奇遇」池）
   */
  track?: 'A' | 'B' | 'both';
  /** 每年触发该池事件的概率（保留旧口径：世界池 0.6 / 高境池 0.3） */
  annualChance: number;
  rules: EventRule[];
}

// V3.29（D5）：旧闻奇遇池从**年表数据派生**（单一来源，不另抄文案）
import { WORLD_EVENTS_DECL } from '@/data/world_events';

const W = (id: string, weight: number, condition: EventCondition, event: GameEvent, extra?: Partial<EventRule>): EventRule =>
  ({ id, weight, condition, event, ...extra });

// ============================================================================
// 世界事件池
// ============================================================================
export const WORLD_EVENT_POOL: EventPool = {
  id: 'world',
  label: '天下动态',
  annualChance: 0.6,
  rules: [
    // —— 原著既有条目（有 world_events.ts 时间线依据）——
    W('w_tangjin', 10, { realmMin: 7, yearMin: 3 }, {
      id: 'w_tangjin', type: 'world', title: '镗金门叩边',
      desc: '镗金门汲家修士叩边，与青池宗弟子在古黎道摩擦，商路戒严。',
      severity: 'warn', autoResolve: true, rewards: { reputation: 2 },
    }),
    W('w_tangjin2', 8, { realmMin: 8 }, {
      id: 'w_tangjin2', type: 'world', title: '北方金气冲霄',
      desc: '镗金门山门金气冲霄，传闻汲家老祖闭关炼宝，北方修士议论纷纷。',
      severity: 'info', autoResolve: true,
    }),
    W('w_wanjia', 12, { faction: ['lijia'] }, {
      id: 'w_wanjia', type: 'world', title: '万家商队过境',
      desc: '万天仓遣商队过安黎县互市，与李家互通有无，阵法玉简亦有流通。',
      severity: 'good', autoResolve: true, rewards: { lingshi: 15 },
    }),
    W('w_weichao', 10, { realmMin: 7, yearMin: 3 }, {
      id: 'w_weichao', type: 'world', title: '魏朝政令',
      desc: '魏朝皇帝敕令祭祀明阳灵位，安黎县衙张榜，越国修士各怀心思。',
      severity: 'info', autoResolve: true,
    }),
    W('w_yuehua', 10, { dao: ['taiyin'], yearMin: 8 }, {
      id: 'w_yuehua', type: 'world', title: '月华元府开山门',
      desc: '月华元府百年一度开山门收徒，太阴正脉气象，月华浓郁。',
      severity: 'good', autoResolve: true, rewards: { yuehua: 20 },
    }),
    W('w_luoxia', 6, { realmMin: 8, yearMin: 15 }, {
      id: 'w_luoxia', type: 'world', title: '落霞山异动',
      desc: '落霞山方向霞光冲天又骤然黯淡，老修士称是落霞仙人转世之兆。',
      severity: 'danger', autoResolve: true,
    }),

    // —— 分势力条目（D 级游戏事件：开局三线各有一份"只属于你这条线"的听闻）——
    W('w_lijia_chitang', 12, { faction: ['lijia'], realmMin: 1 }, {
      id: 'w_lijia_chitang', type: 'world', title: '祠堂夜议',
      desc: '族老在祠堂议事至夜半，说的还是古黎道那片水田与山上妖兽的事。你站在檐下，听见有人提了你的名字。',
      severity: 'info', autoResolve: true, rewards: { reputation: 2 },
    }),
    W('w_lijia_ciyao', 10, { faction: ['lijia'], realmMin: 1 },
      {
        id: 'w_lijia_ciyao', type: 'world', title: '族中赐药',
        desc: '族里按进境拨药，管库的族叔把一枚明神散递给你，多看了你一眼：「别辜负了。」',
        severity: 'good', autoResolve: true, rewards: { item: 'mingshen' },
      }, { cooldownYears: 10 }),
    W('w_qingchi_chuanfa', 12, { faction: ['qingchi'], realmMin: 1 }, {
      id: 'w_qingchi_chuanfa', type: 'world', title: '青穗峰传法',
      desc: '青穗峰上讲《元清御雨诀》，讲的是"清浊自分，遇险而守正"。台下弟子昏昏欲睡，倒是你听进去了几句。',
      severity: 'good', autoResolve: true, rewards: { yuehua: 25 },
    }),
    W('w_qingchi_liwu', 9, { faction: ['qingchi'], realmMin: 7 }, {
      id: 'w_qingchi_liwu', type: 'world', title: '宗门例务加派',
      desc: '执事处新派下例务：巡守山道、清点药圃、替长老誊抄经卷。宗门养人，也用人。',
      severity: 'warn', autoResolve: true,
    }),
    W('w_chijiao_chaosheng', 12, { faction: ['chijiao'], realmMin: 1 }, {
      id: 'w_chijiao_chaosheng', type: 'world', title: '礁岛潮生',
      desc: '南海大潮漫过礁盘，退去时滩上留了一层灵贝与寒砂。岛中弟子人人有份。',
      severity: 'good', autoResolve: true, rewards: { lingshi: 20 },
    }),
    W('w_chijiao_jiuchou', 9, { faction: ['chijiao'], realmMin: 1 }, {
      id: 'w_chijiao_jiuchou', type: 'world', title: '明方天石旧怨',
      desc: '岛上老人又提起那桩旧事：明方天石之争，赤礁与望月李家从此结怨。说到恨处，连海风都是咸的。',
      severity: 'warn', autoResolve: true, rewards: { reputation: 1 },
    }),

    // —— 分道途条目（同一势力改修他道者，看到的世界也不同）——
    W('w_dao_taiyin', 11, { dao: ['taiyin'], season: [3] }, {
      id: 'w_dao_taiyin', type: 'world', title: '太阴星象有异',
      desc: '冬夜月轮极清，月华如水，直直灌进你身中。此季修行太阴者，人人有感。',
      severity: 'good', autoResolve: true, rewards: { yuehua: 25 },
    }),
    W('w_dao_lushui', 10, { dao: ['lushui'] }, {
      id: 'w_dao_lushui', type: 'world', title: '渌水浊清',
      desc: '雨后溪水一浊一清，泾渭分处竟如刀裁。修渌水者最知其中分寸：水可载物，亦可没顶。',
      severity: 'info', autoResolve: true,
    }),
    W('w_dao_hanqi', 10, { dao: ['hanqi'] }, {
      id: 'w_dao_hanqi', type: 'world', title: '寒炁并火相激',
      desc: '海上寒炁与岛中并火相冲，礁石间白雾蒸腾，一冷一热竟淬出些极细的灵砂。',
      severity: 'good', autoResolve: true, rewards: { yuehua: 15 },
    }),
    W('w_dao_yuzhen', 9, { dao: ['yuzhen'] }, {
      id: 'w_dao_yuzhen', type: 'world', title: '玉真峰前雪',
      desc: '玉真一路重守正持重，讲究不争先。峰前落雪一夜，同门各自入定，无人说话。',
      severity: 'info', autoResolve: true,
    }),
    // ⚠ 「阴阳」在原著里是**分类**（阴阳六道：太阴/少阴/厥阴/太阳/少阳/明阳），**不是单一果位**，
    //   故本规则不挂 `dao`（那样永远匹配不上，是"配而不用"），改挂「功法抉择」实际写下的旗标。
    W('w_dao_yinyang', 9, { flags: ['dao_yinyang'] }, {
      id: 'w_dao_yinyang', type: 'world', title: '阴阳二气冲和',
      desc: '阴阳同道者功法池最宽，然样样通便样样松。近日二气在丹田里打了个照面，竟意外地平顺下来。',
      severity: 'good', autoResolve: true, rewards: { reputation: 2 },
    }),
  ],
};

// ============================================================================
// 高境事件池（紫府以上）
// ============================================================================
export const HIGH_REALM_EVENT_POOL: EventPool = {
  id: 'high',
  label: '高境风波',
  annualChance: 0.3,
  rules: [
    W('w_dasheng', 10, { realmMin: 9 }, {
      id: 'w_dasheng', type: 'world', title: '妖属大圣化生',
      desc: '有妖属大圣自果位余泽中重新化生，妖威一现，附近诸宗收束外巡弟子，高境修士纷纷留意其行迹。',
      severity: 'danger', autoResolve: true, rewards: { reputation: 5 },
    }),
    // 阴司垂眸：紫府以上凭金性越过肉身大限太久者，命痕终被照见（原著口径；另有 50 年强制中断路径）
    // ===== V3.27（阶段 D / D3）：**架空出身专属事件**（仅轨道 B 可选的两条出身）=====
    // 依据：`check:auto` 的不变量「每个开局势力都有专属事件」——新增出身必须自带事件，
    //   否则就是"可玩但无内容"的空壳（与"配而不用"同类）。内容为【D 项目实现】，只借背景设定。
    W('w_sanxiu_hangshi', 10, { faction: ['sanxiu'], realmMin: 1 }, {
      id: 'w_sanxiu_hangshi', type: 'world', title: '散修行市',
      desc: '安黎县坊市的散修聚会上，有人拿半卷残篇换三块灵石，也有人只想找个敢一起下山的伴。',
      severity: 'info', autoResolve: true, rewards: { lingshi: 5, reputation: 1 },
    }),
    W('w_hanmen_jiuzhang', 10, { faction: ['hanmen'], realmMin: 1 }, {
      id: 'w_hanmen_jiuzhang', type: 'world', title: '山门旧账',
      desc: '眉尺山老宅的匾额又裂了一道缝。族老翻出几十年前的借契，说山下那户人家还欠着一笔旧账。',
      severity: 'warn', autoResolve: true, rewards: { lingshi: 8, reputation: 1 },
    }),
    W('w_yinsi', 8, { realmMin: 9 }, {
      id: 'w_yinsi', type: 'world', title: '阴司垂眸',
      desc: '北天无声开眼，两名阴司循你的旧命数与人间因果追索而来——凭金性越过肉身大限太久，命痕终于被阴司照见。',
      severity: 'danger',
      options: [
        { id: 'hold', text: '以金性与道行硬撑', consequence: '与阴司对垒' },
        { id: 'hide', text: '借玄鉴匿去行迹', consequence: '尝试隐匿' },
      ],
    }, { cooldownYears: 30 }),
    W('w_gaojing_zuoxi', 9, { realmMin: 9, yearMin: 30 }, {
      id: 'w_gaojing_zuoxi', type: 'world', title: '席间有议',
      desc: '近日高境修士聚谈，说起哪几道正位空悬、哪几位真君久未现身。席间有人朝你的方向看了一眼，话头就断了。',
      severity: 'warn', autoResolve: true, rewards: { reputation: 3 },
    }),
    W('w_gaojing_yiwen', 8, { realmMin: 10 }, {
      id: 'w_gaojing_yiwen', type: 'world', title: '道旁见闻',
      desc: '你在路上遇见一位赶路的散修，对方远远便停下让道，垂手称你"前辈"。你才想起，自己已很久没听人直呼其名了。',
      severity: 'info', autoResolve: true, rewards: { reputation: 2 },
    }),
  ],
};

// ============================================================================
// V3.29（阶段 D / D5）：推演架空专有池
// ============================================================================

/**
 * **旧闻奇遇**：原著年表事件在推演轨道下的**降级形态**。
 *
 * 设计依据：设计文档 §4.2 B-4「32 条年表事件在轨道 B 不按 `year` 强制触发，改为**低权重 + 条件触发**」。
 *
 * ⚠ **单一来源**：本池**不另抄一份文案**，而是从 `WORLD_EVENTS_DECL` **派生**——
 *   架空世界里你"听闻"的仍是原著那件大事（title/desc 一字不改），只是它不再被年份钉死：
 *   · `yearMin` = 该decl的原著年份 ⇒ **奇遇最早在其年份之后出现**（先有此事，才谈得上传闻）；
 *   · `weight` 统一压低（{LEGACY_WEIGHT}）⇒ 是"偶闻"，不是主线；
 *   · `once: true` ⇒ 大事只听闻一次。
 *   这样一旦原著年表更新，降级池自动跟随，不会出现两份数据漂移。
 */
export const LEGACY_POOL_WEIGHT = 4;

export function legacyDeclRules(): EventRule[] {
  return WORLD_EVENTS_DECL.map(d => W(
    `legacy_${d.id}`,
    LEGACY_POOL_WEIGHT,
    { yearMin: d.year, realmMin: 1 },
    {
      id: `legacy_${d.id}`,
      type: 'world',
      title: `旧闻·${d.title}`,
      desc: `${d.desc}（此事你未亲历，只在酒肆闲谈与旧纸上听过。）`,
      severity: d.severity === 'danger' ? 'warn' : d.severity,   // 降级：不亲历则不致命
      autoResolve: true,
      rewards: { reputation: 1 },
    },
    { once: true },
  ));
}

/** 推演轨道专有：原著年表事件的**降级奇遇池**（仅在 `isTrackB()` 时参与抽取） */
export const LEGACY_EVENT_POOL: EventPool = {
  id: 'legacy',
  label: '旧闻奇遇（推演）',
  track: 'B',
  annualChance: 0.25,
  rules: legacyDeclRules(),
};

/**
 * **江湖事**（推演轨道专有内容池）——架空世界自身的事件量。
 * 全部为【D 项目实现】：只借背景与规则，不承载原著剧情；条件按 势力/道途/境界/季节 分布，
 * 以保证在玩家画像矩阵中**条条可达**（`check:auto` 的「无孤立规则」不变量对全池生效）。
 */
export const FRONTIER_EVENT_POOL: EventPool = {
  id: 'frontier',
  label: '江湖事（推演）',
  track: 'B',
  annualChance: 0.35,
  rules: [
    W('f_shiye', 10, { realmMin: 1 }, {
      id: 'f_shiye', type: 'world', title: '坊市夜市',
      desc: '安黎县坊市的夜市开得晚。摊上多是些叫不出名目的旧物，也有真东西混在里面。',
      severity: 'info', autoResolve: true, rewards: { lingshi: 4 },
    }),
    W('f_yaoshi', 8, { realmMin: 1, season: [1] }, {
      id: 'f_yaoshi', type: 'world', title: '夏至药市',
      desc: '夏至前后，山南药市开张。背篓的、赶车的、炼丹的都来了，价格随天气起落。',
      severity: 'info', autoResolve: true, rewards: { lingshi: 6, reputation: 1 },
    }),
    W('f_jiedao', 6, { realmMin: 7, season: [3] }, {
      id: 'f_jiedao', type: 'world', title: '冬夜劫道',
      desc: '冬夜的古黎道上有人截道。被劫的是个散修，他没敢还手——他只是想活着到下一个坊市。',
      severity: 'warn',
      options: [
        { id: 'help', text: '出手相助', consequence: '结下一段善缘，也结下一段仇' },
        { id: 'pass', text: '绕道而行', consequence: '无惊无险，只是心里记着那一幕' },
      ],
    }),
    W('f_mudan', 7, { dao: ['lushui', 'taiyin'], realmMin: 1 }, {
      id: 'f_mudan', type: 'world', title: '丹师的请托',
      desc: '游方丹师缺一味药引，愿以三枚凝气丹换你跑一趟后山。你掂了掂那药瓶的分量。',
      severity: 'info', autoResolve: true, rewards: { yuehua: 10 },
    }),
    W('f_guren', 6, { faction: ['sanxiu'], realmMin: 1 }, {
      id: 'f_guren', type: 'world', title: '故人来信',
      desc: '没有族谱的人也有旧识。一封字迹潦草的信从北边辗转而来，只问一句：你还在修行么。',
      severity: 'good', autoResolve: true, rewards: { reputation: 2 },
    }),
    W('f_zuxun', 6, { faction: ['hanmen'], realmMin: 1 }, {
      id: 'f_zuxun', type: 'world', title: '族中训诫',
      desc: '族老把你叫到堂前，把那本翻烂的手抄功法又讲了一遍。他讲得很慢，像是怕讲完就没人再讲。',
      severity: 'good', autoResolve: true, rewards: { yuehua: 12 },
    }),
    W('f_duanmai', 5, { realmMin: 8, flagAbsent: ['frontier_duanmai'] }, {
      id: 'f_duanmai', type: 'world', title: '断脉之患',
      desc: '你察觉到经脉里有一处滞涩，像是多年前留下的一根刺。此患不除，早晚要发作。',
      severity: 'warn',
      options: [
        { id: 'cure', text: '以月华温养', consequence: '月华 −200 · 隐患消弭' },
        { id: 'bear', text: '暂且压下', consequence: '省下月华，但留下一段暗伤' },
      ],
    }),
  ],
};

export const EVENT_POOLS: EventPool[] = [WORLD_EVENT_POOL, HIGH_REALM_EVENT_POOL, LEGACY_EVENT_POOL, FRONTIER_EVENT_POOL];

/** V3.29（D5）：该池是否在当前轨道参与抽取（缺省 'both'） */
export function poolInTrack(pool: EventPool, track: 'A' | 'B'): boolean {
  const t = pool.track || 'both';
  return t === 'both' || t === track;
}

/** 全部规则（跨池展平，供规则级审计） */
export function allEventRules(): EventRule[] {
  return EVENT_POOLS.flatMap(p => p.rules);
}
