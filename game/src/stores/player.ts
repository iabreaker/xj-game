/**
 * player.ts — 玩家状态管理
 */
import { defineStore } from 'pinia';
import type { PlayerState, LogEntry } from './types';
import { REALMS, realmOf, CULT_GATES, nextRealm } from '@/data/realms';
import { genDaoHao, genDaoHaoByDao, fullTitle } from '@/data/titles';
import { getShentong as getShentongName, gongfaSourceHintFor, shentongOfGongfaItem } from '@/data/shentong';
import { getGongfa, caiqiCost, type Gongfa } from '@/data/gongfa';
import { faqiBonusOf, getFaqiFull } from '@/data/faqi-full';
import { getItem, getItemName } from '@/data/items';
import { relationKind, canLearnShentong, canIntercalary, getDaoTong } from '@/data/daotong';
import { getFactionConfig, normalizeFactionId, type FactionId } from '@/data/faction-config';
import { rollTraits, traitEffects, traitLabel } from '@/data/traits';
import { resolveBreakthroughOutcome } from '@/data/death_outcomes';
import { INTIMATE_MIN, INTIMATE_MAX, INTIMATE_DEMOTE_TO } from '@/data/relation_rules';
import { getNPC } from '@/data/npcs';
import { notifyQuest } from '@/engine/quest_hooks';
import { hasFamilyMain } from '@/engine/track';
import { caiqiBlock } from '@/engine/quest_actions';
import { cultSpeed, daoxingGain } from '@/engine/cultivation';
// V3.17（T2）：求金结构判定抽离为纯函数引擎（玩家侧与 NPC 侧共用）
import { qiuJinStructureOf, SEAT_RATE_MOD, QIUJIN_NEED, type SeatType, type QiuJinStructure } from '@/engine/qiujin';
// V3.18（T4）：席位注册表（世界状态）——求金须过席位判定并在成功后登位
import { useWorldStore } from '@/stores/world';
// 取年份一律用历法年 `time.year`（铁律 9：player.year 只在年度结算同步，季中会算错）
import { useTimeStore } from '@/stores/time';
import type { SeatType as SeatKind } from '@/data/seats';
// V3.18（T3）：求金法（鉴别渠道 / 匹配度加成）
import { getQiuJinMethod, SOURCE_CN, AUTH_CN, APPRAISAL, methodFitBonus } from '@/data/qiujin_methods';
// V3.19（T5）：道途关系图谱（知识迷雾）
import { isRelationKnown, parseRelKey, pickUnknownRelation, relationLabel, KNOWLEDGE_CHANNELS } from '@/data/dao_knowledge';
// V3.19（T5）：真君指点旗标（登记于 MEMORY_FLAGS，写入与消费成对）
import { remember, hasMemory } from '@/engine/npc_memory';
// V3.21（T11）：晋道胎后向高境同道致贺
import { getNPCRuntimes } from '@/engine/npc_ai';
// V3.20（T8）：道势对求金率的修正
import { vitalityRateMod } from '@/engine/authority';
// V3.21（T11）：道胎晋升（纯函数层）
import { checkDaotaiGates, daotaiRate, daotaiRateParts, daotaiRateLabel, type DaotaiGateResult, type DaotaiInput } from '@/engine/daotai';
// V3.25（1.5）：伤势数据化（等级/效果/写入与恢复的唯一口径）
import * as INJURY_API from '@/engine/injury';
import { injuryName } from '@/engine/injury';
// V3.21（T11）：结局表（道胎证道等终局条目）
import { resolveEnding, type Ending } from '@/data/endings';
// V3.20（T9）：地利（意象契合）——标签映射与加成口径
import { daoImageryOf, diliBonusOf, imageryHitCount } from '@/data/dao_imagery';
import { getScene } from '@/data/scenes';

const INITIAL_PLAYER: PlayerState = {
  id: 'player',
  wangyue: undefined,
  // 跨档时由 $reset 清空，且确保实修信息随 Pinia 快照保存。
  dao: undefined, gongfa: undefined, zhong: undefined, traits: undefined,
  dead: false, deathReason: undefined, daoHao: undefined,
  mingshu: undefined, mingshuDao: undefined, xianji: undefined, xianjiSt: undefined,
  goldType: undefined, goldAnchorDao: undefined, zifuLingwu: false, tuiju: false, kanpo: false,
  name: '李玄真',
  birth: '李家后辈',
  faction: 'lijia',
  realm: 0,
  minor: 0,
  xw: 0,
  daoxing: 0,
  daoPath: 'zijin',
  talent: 2,
  daohui: 2,
  spells: [],
  shentong: [],
  gongfaLearned: [],
  equipment: {},
  inventory: [],
  location: 'wangyue_home',
  age: 13,
  year: 1,
  ap: 8,
  maxAp: 8,
  yuehua: 100,
  lingshi: 50,
  taiyinXuanGuang: 0,
  reputation: 10,
  completedQuests: [],
  activeQuest: null,
  questProgress: {},
  caiqi: false,
  caiqiPlan: undefined,
  zhujiPlan: undefined,
  retreatProgress: undefined,
  suiyuanUsed: false,
  npcRelations: {},
  mirrorFrags: 0,
  mirrorCracks: 0,
  // V3.17（T7）：参紫破槛进度——**必须在此声明**，否则运行期赋值不进 `$state`、存档静默丢字段
  canziEase: 0,
  // V3.18（T3）：所持求金法（同为存档字段，须显式声明）
  qiujinMethod: undefined as { id: string; identified: boolean } | undefined,
  // V3.19（T10/T5）：仙功 + 已探明的道途关系（皆为存档字段，须显式声明否则静默丢失）
  xiangong: 0,
  daoKnowledge: [] as string[],
  // V3.19（T6）：果位交涉结果（按道途记账）
  seatPact: {} as Record<string, 'befriend' | 'pressure' | 'leverage'>,
  // V3.21（T11）：道胎「此生唯一」与「终身止步」——**必须在此声明**，否则存档静默丢（铁律 1）
  daotaiAttempted: false,
  daotaiFailed: false,
  /**
   * V3.22（A0-1）：**补声明此前遗漏的存档字段**（铁律 1 的又一次违反，已由门禁 [20] 抓出）。
   *
   * 这六个字段此前只在运行期被赋值、未在 INITIAL_PLAYER 声明 ⇒ 不进 `$state`，
   * 于是 `{...player.$state}` 式打包**静默丢掉**它们：
   *   · worldDeclsFired  —— 已触发的世界大事件；丢了就**重复触发**（正是 V3.10 测评归档的 BUG-03）
   *   · worldFlags       —— 世界旗标（任务 / 对话前置依赖），丢了任务链就断
   *   · worldDeclChoices —— 当世大势的处置留痕（玩家选了什么都不记得）
   *   · autoCultivateOn  —— 推演期自动修炼开关（玩家关掉，读档后自己又开了）
   *   · daoScar          —— 道伤（反噬 / 走火入魔后留下的状态）
   *   · quiet            —— 推演期静默日志开关（瞬时态，但入档可保持口径一致）
   */
  worldDeclsFired: [] as string[],
  worldFlags: {} as Record<string, boolean | number>,
  // V3.23（阶段 B / 1.4）：事件规则留痕——条件化事件池的冷却/一次性唯一依据
  eventRuleLog: {} as Record<string, { year: number; count: number }>,
  worldDeclChoices: {} as Record<string, { year: number; optionId: string; text: string; result: string }>,
  autoCultivateOn: true,
  daoScar: false,
  // V3.25（1.5）：伤势与寿元预警——**必须在此显式声明**，否则运行期赋值不进存档（铁律 1）
  injury: undefined as { level: number; since: number; cause: string } | undefined,
  lifeWarnedAt: undefined as number | undefined,
  quiet: false,
  log: [],
  /**
   * V3.13（NPC-26）：NPC 记忆账本。
   * **必须在此声明**：Pinia 的 `$state` 只含初始化时存在的键——若只在运行期 `store.npcMemory = {}`，
   * 该键不会进入 `$state`，于是存档（TopBar 走 `{...player.$state}`）会**静默丢掉全部记忆**。
   */
  npcMemory: {},
  /** V3.15（NPC-15）：NPC↔NPC 非对称关系矩阵；a::b 与 b::a 分开记录。 */
  npcBonds: {},
  /**
   * V3.16（NPC-18a）：生死之交（≥96）名录的**入选顺序**（`npcId → 递增序号`）。
   * 超出 `INTIMATE_MAX` 人时裁掉序号最小者（= 最先达到该档位者，即"最旧者"）。
   * 不记年份而记序号：写入侧（`setNPCRelation`）无需依赖 time store，避免 store 循环引用。
   * 同样必须在 INITIAL_PLAYER 声明，否则存档静默丢字段。
   */
  intimateOrder: {},
  /** 序号发号器（单调递增，随档携带，保证"最旧者"跨档可比） */
  intimateSeq: 0,
  /** V3.16（NPC-18a）：上次执行年度好感漂移的年份（同年幂等，防重复衰减） */
  relationDriftYear: 0,
  /**
   * V3.16（NPC-32）：死亡继承重定向表（死者 → 继任者）。
   * 人物卡里的 `deathHandling.inheritTo` 在死亡时写入此处，任务/场景目标解析据此穿透继承链。
   */
  npcSuccessor: {},
  /**
   * V3.16（NPC-31）：NPC 委托相关状态——未接清单 / 发布冷却 / 人情账本。
   * 三者都必须在 INITIAL_PLAYER 声明（Pinia `$state` 只含初始化时的键）。
   */
  commissionOffers: {},
  commissionLog: {},
  favorTokens: {},
};

/**
 * V3.7 行动力体系（原 AP）——**按季度恢复**的行动资源
 *
 * 测算依据（各境界推进所需的「行动次数」，每次修炼 1 行动力）：
 *   胎息六小境合计 180 修为，中资修士（白毫2/道慧2/受符种/月华>0）单次约 +20 修为 ⇒ 约 9 次修炼
 *   练气九层 360 ⇒ 约 15 次；筑基四阶 720 ⇒ 约 29 次；紫府五道 3600 ⇒ 约 144 次；
 *   金丹四阶 11520 ⇒ 约 460 次；道胎四阶 23040 ⇒ 约 920 次
 * 设计口径：
 *   · max  = 单季行动力池（一季内可完成的动作上限）
 *   · quarter = 每季恢复量 = max 的一半 ⇒ 从空到满需两季，一年四次结算 ⇒ 年度预算 ≈ 2×max
 *   · 每年可用次数须显著高于「当年必要动作数」（修炼+探索+任务），使行动力成为**节奏器**而非长周期瓶颈；
 *     真正的长周期瓶颈仍是寿元与突破率（GDD-06）
 * 参考：胎息 24/年（必要 ~9+探索）；紫府 192/年（必要 ~2.4/年·后期闭关为主）
 */
/**
 * 行动力（AP）——V3.9 重定档：**初始（胎息）上线 8，每进阶一大境 +8**（用户裁决）
 *
 * | 大境 | 上限 | 每季恢复 |
 * |---|---|---|
 * | 凡/胎息 | 8 | 4 |
 * | 练气 | 16 | 8 |
 * | 筑基 | 24 | 12 |
 * | 紫府 | 32 | 16 |
 * | 金丹 | 40 | 20 |
 * | 道胎 | 48 | 24 |
 *
 * 与 V3.7 的 12/24/48/96/192/384（指数翻倍）相比：
 *   · 胎息从 12 收紧到 8——开局一步一斟酌，行动力重新成为「节奏器」；
 *   · 高阶由指数改**线性**：金丹上限 48 而非 192，避免高境行动力多到失去约束（点什么都免费）。
 *   代价：紫府以上的修为进境会显著依赖丹药 / 月华 / 闭关推演（推演期自动修炼已按季耗用行动力）。
 * 每季恢复 = 上限一半 ⇒ 两季自空至满。
 */
const ACTION_POINTS: Record<number, { max: number; quarter: number }> = {
  0: { max: 8, quarter: 4 },      // 凡人（未开窍）
  1: { max: 8, quarter: 4 },      // 胎息
  7: { max: 16, quarter: 8 },     // 练气
  8: { max: 24, quarter: 12 },    // 筑基
  9: { max: 32, quarter: 16 },    // 紫府
  10: { max: 40, quarter: 20 },   // 金丹
  11: { max: 48, quarter: 24 },   // 道胎
  12: { max: 56, quarter: 28 },   // 仙君（每进阶 +8 的延续）
};

/** 某大境的行动力参数（未列出的取最近一档） */
export function actionPointsOf(realm: number): { max: number; quarter: number } {
  if (ACTION_POINTS[realm]) return ACTION_POINTS[realm];
  const keys = Object.keys(ACTION_POINTS).map(Number).sort((a, b) => a - b);
  let pick = keys[0];
  for (const k of keys) if (k <= realm) pick = k;
  return ACTION_POINTS[pick];
}

export const usePlayerStore = defineStore('player', {
  /**
   * state 工厂：**所有可变（数组/对象）字段都必须在此重新给出字面量**。
   * 只靠 `...INITIAL_PLAYER` 展开会让多个 store 实例共享同一个引用 ——
   * 那正是「新开一局复用上一局世界记忆」的成因（见开发者指引）。
   */
  state: (): PlayerState => ({
    ...INITIAL_PLAYER,
    equipment: {}, seatPact: {}, daoKnowledge: [],
    inventory: [], spells: [], shentong: [], gongfaLearned: [], log: [], npcRelations: {},
    completedQuests: [], questProgress: {}, npcMemory: {}, npcBonds: {}, intimateOrder: {}, npcSuccessor: {},
    commissionOffers: {}, commissionLog: {}, favorTokens: {},
    // V3.22（A0-1）：新声明的三个可变字段同样要重新给字面量
    worldDeclsFired: [], worldFlags: {}, worldDeclChoices: {},
    // V3.23（阶段 B）：事件规则留痕（可变对象，须重给字面量）
    eventRuleLog: {},
  }),

  getters: {
    factionName: (s) => getFactionConfig(normalizeFactionId(s.faction))?.name || '散修',
    /** 授号/晋位地点：家族→祠堂，宗门→山门 */
    factionWhere: (s) => {
      const cfg = getFactionConfig(normalizeFactionId(s.faction));
      if (!cfg) return '山门';
      return cfg.type === 'family' ? `${cfg.name}祠堂` : `${cfg.name}山门`;
    },
    realmInfo: (s) => realmOf(s.realm),
    realmName: (s) => {
      const r = realmOf(s.realm);
      return r.alias ? `${r.name}（${r.alias}）` : r.name;
    },
    minorName: (s) => {
      const r = realmOf(s.realm);
      return r.minorNames[s.minor] || r.minorNames[0];
    },
    realmDisplay: (s) => {
      const r = realmOf(s.realm);
      // V2.10：紫府期小境显示当前已证神通名（按次序第 minor+1 道，如「紫府 · 仪对影」）
      if (s.realm === 9) {
        const sorted = [...s.shentong]
          .map(id => getShentongName(id))
          .filter((x): x is NonNullable<typeof x> => !!x)
          .sort((a, b) => a.seq - b.seq);
        const cur = sorted[s.minor];
        const m = cur?.name || r.minorNames[s.minor] || r.minorNames[0];
        return `${r.name} · ${m}`;
      }
      const m = r.minorNames[s.minor] || r.minorNames[0];
      return `${r.name}${r.minorCount > 1 ? ` · ${m}` : ''}`;
    },
    // V2.4 道号称谓（总纲§6）：紫府授号后显示「xx真人/大真人/真君/仙人」
    titleDisplay: (s) => fullTitle(s.realm, s.minor, s.daoHao, s.name, s.dao),
    nextGate: (s) => {
      const gates = CULT_GATES[s.realm];
      if (!gates) return Infinity;
      return gates[s.minor] || Infinity;
    },
    canBreakthroughMinor: (s) => {
      const gates = CULT_GATES[s.realm];
      if (!gates) return false;
      const target = gates[s.minor];
      if (target === undefined || s.xw < target) return false;
      // V2.5：紫府证神通门控（总纲§7.1）——证第n道神通须先修成n道神通功法
      if (s.realm === 9 && s.shentong.length < s.minor + 1) return false;
      return true;
    },
    canBreakthroughMajor: (s) => {
      const gates = CULT_GATES[s.realm];
      if (!gates) return false;
      // 必须所有小境圆满
      return s.minor >= gates.length - 1 && s.xw >= gates[gates.length - 1];
    },
    power: (s) => {
      const r = realmOf(s.realm);
      const gf = s.gongfa ? getGongfa(s.gongfa) : undefined;
      // V3.0：装备法器攻击加成（六阶法器按威力×0.35，替代旧固定+10）
      const faqiAtk = s.equipment.weapon ? faqiBonusOf(s.equipment.weapon).attack : 0;
      return r.power + faqiAtk + (gf ? Math.floor(gf.power / 2) : 0);
    },
    maxHp: (s) => {
      const r = realmOf(s.realm);
      return r.vitality + (s.zhong ? 20 : 0);
    },
    maxMp: (s) => {
      const r = realmOf(s.realm);
      return Math.floor(r.vitality * 0.5) + 10;
    },
  },

  actions: {
    initPlayer(name: string, faction: FactionId = 'lijia', talent = 2, daohui = 2) {
      const cfg = getFactionConfig(faction) || getFactionConfig('lijia')!;
      this.name = name;
      this.faction = faction;
      this.birth = cfg.birth;
      this.talent = talent;
      this.daohui = daohui;
      this.log = [];
      this.location = cfg.location;
      this.lingshi = cfg.lingshi;
      this.reputation = cfg.reputation;
      this.dao = cfg.dao;   // V3.1：出身即定道统（五势力各有本命道）
      const intro = faction === 'lijia' && !hasFamilyMain(useWorldStore().track, faction)
        ? ['你在望月湖畔开始自由历练。'] : cfg.intro;
      for (const line of intro) this.addLog(line.replace(/\n/g, ''), 'system');
      this.addLog(`出身${cfg.name}（${cfg.daoCn}道），${cfg.bonus}。`, 'system');
      // V3.1（4.8）：出生掷命格词条（2~3 条，按品质放大属性）
      this.rollBirthTraits();
    },

    /** V3.1（4.8）：出生掷命格——道慧/声望/灵石/天资按品质累加 */
    rollBirthTraits() {
      const traits = rollTraits();
      this.traits = traits;
      let dH = 0, fortune = 0, resource = 0, talentGain = 0;
      for (const t of traits) {
        const eff = traitEffects(t);
        dH += eff.daohui;
        fortune += eff.fortune;
        resource += eff.resource;
        talentGain += eff.talent;
      }
      this.daohui = Math.max(1, Math.min(6, this.daohui + dH));
      this.lingshi += resource;
      this.reputation += fortune;
      if (talentGain > 0) this.talent = Math.min(4, this.talent + talentGain);
      if (traits.length) {
        this.addLog(`命中自有${traits.map(traitLabel).join('、')}。这些禀赋只在往后的际遇中慢慢显出分量。`, 'system');
      }
    },

    /**
     * 灵窍开启（V2.2修复：原著第8章——玄珠符种降入丹田，凡人开灵窍可修《接引法》）
     * 修复BUG：开场事件只有文案无属性变更，导致realm=0凡人永远cultSpeed=0无法修炼
     */
    openLingQiao(withZhong = true) {
      if (this.wangyue) return;
      if (this.realm >= 1) return;  // 已开窍
      this.realm = 1;               // 胎息·玄景（入门）
      this.minor = 0;
      // V3.1：受符种仅李家血脉；其余势力不受符种
      const cfg = getFactionConfig(normalizeFactionId(this.faction));
      this.zhong = withZhong && (!cfg || cfg.id === 'lijia');
      if (!this.dao) this.dao = cfg?.dao || 'taiyin';
      // 学会入门术法（原著：接引法+金光术）
      if (!this.spells.includes('jieyin')) this.spells.push('jieyin');
      if (!this.spells.includes('jinguang')) this.spells.push('jinguang');
      // V3.1：开局功法按势力配置（李家四部养轮 / 其余势力各自道统功法）
      const gids = cfg?.gongfa || ['gfa_taiyin_y1', 'gfa_taiyin_y2', 'gfa_taiyin_y3', 'gfa_yuzhen_y1'];
      for (const gid of gids) {
        if (!this.gongfaLearned.includes(gid)) this.gongfaLearned.push(gid);
      }
      if (!this.gongfa) this.gongfa = cfg?.mainGongfa || 'gfa_taiyin_y3';
      // 初始物品（李家赐明神散；其余势力按出身略有差异）
      this.addItem('mingshen', 1);
      this.addLog(`灵窍开启！你现为 胎息·玄景，习得《接引法》《金光术》，得${cfg?.name || '李家'}入门功法，主修${this.gongfa ? `《${getGongfa(this.gongfa)?.name || ''}》` : ''}。`, 'cultivate');
    },

    // ===== V2.7 功法体系 =====

    /** 学功法（购买/传承/奇遇获得） */
    learnGongfa(gongfaId: string): boolean {
      if (this.wangyue) return false;
      const g = getGongfa(gongfaId);
      if (!g) return false;
      if (this.gongfaLearned.includes(gongfaId)) {
        this.addLog(`《${g.name}》已在你囊中。`, 'system');
        return false;
      }
      // 筑基后道统锁定：异道功法不可学（原著：仙基既定，道统不可更易）
      if (this.realm >= 8 && this.dao && g.dao !== this.dao) {
        this.addLog(`仙基已铸（${this.dao ? '' : ''}${this.xianji || ''}），道统锁定——异道功法《${g.name}》不可修。`, 'system');
        return false;
      }
      this.gongfaLearned.push(gongfaId);
      this.addLog(`得功法《${g.name}》（${g.gradeName}·${g.daoCn}道·${g.part}）${g.target ? `，修之可铸仙基「${g.target}」` : ''}。`, 'event');
      return true;
    },

    /** 改换主修功法（筑基前可自由改换；筑基后限同道）
     *  V2.11 bugfix：改换后同步道途——筑基前道统随主修功法走（采气/铸基前改道是合法操作），
     *  面板「道途」与「五道神通」列表随 dao 即时刷新（此前 dao 不更新 → 面板显示旧道）。
     */
    equipGongfa(gongfaId: string): boolean {
      if (!this.gongfaLearned.includes(gongfaId)) return false;
      if (this.caiqi && this.realm === 1 && this.gongfa && this.gongfa !== gongfaId) {
        this.addLog('已采气定基，请先完成练气突破。', 'system');
        return false;
      }
      const g = getGongfa(gongfaId);
      if (!g) return false;
      if (this.realm >= 8 && this.dao && g.dao !== this.dao) {
        this.addLog(`仙基已铸，道统锁定——不可改修异道功法《${g.name}》。`, 'system');
        return false;
      }
      // A1 及更早版本可能只保存已学列表。补选主修仍须遵守已有的定气记录。
      if (this.caiqi && this.realm === 1 && (g.taixiOnly || (this.dao && this.dao !== g.dao))) {
        this.addLog('已定气，请核对可采气且与原道统一致的功法。', 'system');
        return false;
      }
      this.gongfa = gongfaId;
      if (!this.dao) this.dao = g.dao;
      // 筑基前：道统随功法同步（筑基后仙基已锁，dao 不会变——同道功法 dao 相同）
      if (this.realm < 8 && g.dao !== this.dao) {
        this.dao = g.dao;
        this.addLog(`道途随功法更易——现修${g.daoCn}之道。`, 'cultivate');
      }
      this.addLog(`改以《${g.name}》（${g.gradeName}·${g.daoCn}道）为主修功法。`, 'cultivate');
      return true;
    },

    /** 采气定基（胎息圆满→练气前置；原著：前往灵地采炼本道之气，两年功成，命数于此刻掷定） */
    doCaiqi(): boolean {
      if (this.realm !== 1 || !this.canBreakthroughMajor) {
        this.addLog('采气定基须胎息六轮圆满。', 'system');
        return false;
      }
      if (this.caiqi) {
        this.addLog('已采气定基，待闭关破境。', 'system');
        return false;
      }
      const blocked = caiqiBlock(this, useWorldStore().currentScene);
      if (blocked) {
        this.addLog(blocked, 'system');
        return false;
      }
      const g = this.gongfa ? getGongfa(this.gongfa) : undefined;
      if (!g) return false;
      const cost = caiqiCost(g);
      if (!this.spendLingshi(cost)) {
        this.addLog(`采气定基需 ${cost} 灵石，灵石不足。`, 'system');
        return false;
      }
      this.caiqi = true;
      this.dao = g.dao;  // 采气定道统
      // 命数掷定（原著口径：略50%/颇10%/圆满1%/所钟0.1%）
      if (!this.mingshu) {
        const r = Math.random();
        const tier = r < 0.001 ? 'guo' : r < 0.011 ? 'man' : r < 0.111 ? 'po' : r < 0.611 ? 'lue' : null;
        if (tier) {
          this.mingshu = tier;
          this.mingshuDao = g.dao;
          const nm: Record<string, string> = { lue: '略有命数', po: '颇有命数', man: '命数圆满', guo: '果位所钟' };
          this.addLog(`采${g.daoCn}之气定基（耗灵石 ${cost}）。身负「${nm[tier]}」（${g.daoCn}道）！`, 'cultivate');
        } else {
          this.addLog(`采${g.daoCn}之气定基（耗灵石 ${cost}）。`, 'cultivate');
        }
      }
      notifyQuest('caiqi');  // V3.4：采气定基入任务钩子（T-009 步骤化）
      return true;
    },

    /** 闭关破入练气（胎息→练气；前置：已采气；原著：闭关一年，修为不增） */
    biguanLianqi(): boolean {
      if (this.realm !== 1) return false;
      if (!this.caiqi) {
        this.addLog('须先「采气」定基，方可闭关破境。', 'system');
        return false;
      }
      const g = this.gongfa ? getGongfa(this.gongfa) : undefined;
      const rate = Math.min(0.95, 0.5 + (g ? g.tier : 1) * 0.05 + this.talent * 0.05);
      if (Math.random() < rate) {
        this.realm = 7; this.minor = 0; this.xw = 0; this.caiqi = false;
        if (this.zhong) this.taiyinXuanGuang += 18;  // 符种反哺（原著口径）
        this.updateMaxAp();  // V2.8：练气16
        this.addLog(`闭关一年，破入练气！${this.zhong ? '符种反哺，太阴玄光 +18。' : ''}`, 'cultivate');
        notifyQuest('breakthrough', 'lianqi');
        return true;
      }
      this.addLog(`闭关功亏（成功率 ${(rate * 100).toFixed(0)}%），未能破入练气（可再闭关）。`, 'cultivate');
      return false;
    },

    /** 服遂元丹（练气→筑基前置；原著：练气九层圆满者铸基备料） */
    fuSuiyuan(): boolean {
      if (this.realm !== 7 || !this.canBreakthroughMajor) {
        this.addLog('服遂元丹仅限练气九层圆满者（铸基之用）。', 'system');
        return false;
      }
      if (this.suiyuanUsed) {
        this.addLog('已服遂元丹，可闭关铸基。', 'system');
        return false;
      }
      if (!this.removeItem('suiyuan', 1)) {
        this.addLog('无遂元丹——可于坊市求购，或丹鼎阁购得。', 'system');
        return false;
      }
      this.suiyuanUsed = true;
      this.addLog('服下遂元丹，仙基将铸。', 'cultivate');
      notifyQuest('suiyuan');  // V3.4：服遂元丹入任务钩子（T-009 步骤化）
      return true;
    },

    /** 闭关铸仙基（练气→筑基；前置：遂元丹+筑基篇功法；闭关1~3年，愈久愈稳） */
    biguanZhuji(years = 1): boolean {
      if (this.realm !== 7) return false;
      if (!this.suiyuanUsed) {
        this.addLog('须先服遂元丹，方可闭关铸基。', 'system');
        return false;
      }
      const g = this.gongfa ? getGongfa(this.gongfa) : undefined;
      if (!g || (!g.targetSt && g.taixiOnly) || g.part === '胎息篇' || g.part === '练气篇') {
        this.addLog('铸基须以筑基篇功法为主修（如《江河一气诀》《垣下结璾道经》）——先改修筑基篇功法。', 'system');
        return false;
      }
      // 成功率：基础+遂元丹+品级+闭关年数（愈久愈稳，逾三反损）
      const yrs = Math.max(1, Math.min(3, years));
      const yearBonus = yrs === 1 ? 0 : yrs === 2 ? 0.10 : 0.15;
      const rate = Math.min(0.95, 0.45 + 0.10 + g.tier * 0.04 + yearBonus + this.talent * 0.03);
      if (Math.random() < rate) {
        this.realm = 8; this.minor = 0; this.xw = 0; this.suiyuanUsed = false;
        this.updateMaxAp();  // V2.8：筑基32
        // 铸仙基：仙基名=功法target（原著：江河一气诀→浩瀚海）
        if (g.targetSt) {
          this.xianji = g.target;
          this.xianjiSt = g.targetSt;
          const st = getShentongName(g.targetSt);
          this.dao = g.dao;  // 道统锁定
          this.addLog(`闭关 ${yrs} 年，六轮兵解——铸就仙基「${g.target}」（${g.daoCn}道统）！道统自此不可更易。`, 'cultivate');
          if (st) this.addLog(`（仙基「${g.target}」即${g.daoCn}果位第${st.seq}道神通，紫府时将化为你的第一道神通。）`, 'system');
        } else {
          this.addLog(`闭关 ${yrs} 年，筑基功成！`, 'cultivate');
        }
        notifyQuest('breakthrough', 'zhuji');
        return true;
      }
      // 失败：遂元丹已化；原著：筑基失败有身陨之险（30%）
      this.suiyuanUsed = false;
      if (Math.random() < 0.3) {
        this.dead = true;
        this.deathReason = '铸基失败，道基崩毁';
        this.addLog('【身陨】铸基失败，道基崩毁，身死道消……', 'cultivate');
      } else {
        this.addLog(`铸基功亏（成功率 ${(rate * 100).toFixed(0)}%），遂元丹已化（可再服丹闭关）。`, 'cultivate');
        this.xw = Math.floor(this.xw * 0.5);
      }
      return false;
    },

    /** 备紫府引（筑基→紫府第一步：以灵物/宝丹为引） */
    zifuBeiLingwu(): boolean {
      if (this.realm !== 8 || !this.canBreakthroughMajor) {
        this.addLog('证神通仅限筑基巅峰者。', 'system');
        return false;
      }
      if (this.zifuLingwu) {
        this.addLog('已备紫府引。', 'system');
        return false;
      }
      // 紫府引：金篾果（紫府丹）优先，其次高阶灵药
      if (this.removeItem('jinmie', 1)) {
        this.zifuLingwu = true;
        this.addLog('以金篾果为引，推神通在望。', 'cultivate');
        return true;
      }
      if (this.removeItem('gaojilingyao', 1)) {
        this.zifuLingwu = true;
        this.addLog('以高阶灵药为引，推神通在望。', 'cultivate');
        return true;
      }
      this.addLog('需紫府级宝丹（金篾果）或高阶灵药为引——可于坊市/丹鼎阁求购，或大黎山深山采药。', 'system');
      return false;
    },

    /** 推举仙基（第二步；原著：丹药唯一生效处，基础0.70+每枚破境丹+0.07，封顶0.95） */
    doTuiJu(dansTaken = 0): boolean {
      if (this.realm !== 8 || !this.canBreakthroughMajor) return false;
      if (!this.zifuLingwu) {
        this.addLog('须先「备紫府引」（灵物/宝丹）。', 'system');
        return false;
      }
      if (this.tuiju) {
        this.addLog('已推举仙基。', 'system');
        return false;
      }
      const rate = Math.min(0.95, 0.70 + Math.min(3, dansTaken) * 0.07);
      // V3.8 bugfix：破境丹随推举同化——成与不成，丹皆已化。
      // 此前只把丹药枚数计入成功率却从不扣除 ⇒ 一枚丹可无限白嫖 +7%（源无汇）。
      const dansUsed = this._consumeBreakthroughDans(Math.min(3, dansTaken));
      const danText = dansUsed > 0 ? `（破境丹 ${dansUsed} 枚已化）` : '';
      if (Math.random() < rate) {
        this.tuiju = true;
        this.addLog(`推举仙基功成（成功率 ${(rate * 100).toFixed(0)}%）${danText}。`, 'cultivate');
        return true;
      }
      this.addLog(`推举仙基未成（成功率 ${(rate * 100).toFixed(0)}%）${danText}——根基未稳，可再推举。`, 'cultivate');
      return false;
    },

    /**
     * 消耗背包中的破境丹（effect.type === 'breakthrough'），至多 max 枚。
     * 逐种取用，返回实际消耗枚数（供推举仙基等「丹药唯一生效处」结算）。
     */
    _consumeBreakthroughDans(max: number): number {
      let used = 0;
      for (const inv of [...this.inventory]) {
        if (used >= max) break;
        const it = getItem(inv.itemId);
        if (it?.effect?.type !== 'breakthrough') continue;
        const take = Math.min(max - used, inv.count);
        if (take > 0 && this.removeItem(inv.itemId, take)) used += take;
      }
      return used;
    },

    /** 勘破蒙昧（第三步；原著：丹药无用，只看天赋；有符种者必过） */
    doKanPo(): boolean {
      if (this.realm !== 8 || !this.canBreakthroughMajor) return false;
      if (!this.tuiju) {
        this.addLog('须先「推举仙基」。', 'system');
        return false;
      }
      if (this.kanpo) {
        this.addLog('已勘破蒙昧。', 'system');
        return false;
      }
      const rate = this.zhong ? 1.0 : Math.min(0.9, Math.max(0.2, 0.70 * [0.4, 0.75, 1.0, 1.15, 1.3][this.talent]));
      if (Math.random() < rate) {
        this.kanpo = true;
        this.addLog(`勘破蒙昧${this.zhong ? '（符种在身，一念即破）' : '（全凭天赋）'}。`, 'cultivate');
        return true;
      }
      this.addLog(`蒙昧未破（成功率 ${(rate * 100).toFixed(0)}%）——此关丹药无用，唯待再试。`, 'cultivate');
      return false;
    },

    /**
     * 度过幻想（筑基→紫府终关；原著：只看功法品级——四品30%…九品80%，四品以下无缘紫府）
     * 成功后仙基化为第一道神通，晋入紫府（闭关10-15年由UI层调 time.fastForwardYears 演出）
     */
    doDuGuo(daoHao?: string): boolean {
      if (this.realm !== 8 || !this.canBreakthroughMajor) return false;
      if (!(this.zifuLingwu && this.tuiju && this.kanpo)) {
        this.addLog('须依次完成：备紫府引 → 推举仙基 → 勘破蒙昧。', 'system');
        return false;
      }
      const g = this.gongfa ? getGongfa(this.gongfa) : undefined;
      const tier = g ? g.tier : 0;
      const rate = tier >= 4 ? 0.30 + (tier - 4) * 0.10 : 0;  // 四品30%…九品80%（原著BT_PROB口径）
      if (rate === 0) {
        this.addLog(`功法品级不足——《${g?.name}》为${g?.gradeName}，四品以下无缘紫府（须改修四品以上功法）。`, 'system');
        return false;
      }
      if (Math.random() < rate) {
        this.realm = 9; this.minor = 0; this.xw = 0;
        this.zifuLingwu = this.tuiju = this.kanpo = false;
        this.updateMaxAp();  // V2.8：紫府64
        // 仙基化为第一道神通（原著：突破紫府，仙基化为神通）
        if (this.xianjiSt && !this.shentong.includes(this.xianjiSt)) {
          this.shentong.push(this.xianjiSt);
          const st = getShentongName(this.xianjiSt);
          this.addLog(`度过幻想，证入紫府！仙基「${this.xianji}」化为神通「${this.xianji}」（${st?.daoName}道统）——${st?.daoName}第1道神通，余下四道可续修。`, 'cultivate');
        } else {
          this.addLog('度过幻想，证入紫府！', 'cultivate');
        }
        // V3.3：道号支持自定义，或基于功法/道统风格随机生成
        this.daoHao = daoHao || this.daoHao || genDaoHaoByDao(this.dao) || genDaoHao(this.name);
        const where = this.factionWhere;
        this.addLog(`【授号】${where}授予道号——「${this.daoHao}」。自此世人称你「${this.daoHao}真人」！`, 'cultivate');
        this.gainReputation(20);
        notifyQuest('breakthrough', 'zifu');
        return true;
      }
      this.tuiju = this.kanpo = false;  // 幻想未成，前功尽弃可再举
      this.addLog(`度过幻想未成（成功率 ${(rate * 100).toFixed(0)}%，功法${g?.gradeName}），推举蒙昧俱废，可再备灵物重试。`, 'cultivate');
      return false;
    },

    addLog(text: string, type: LogEntry['type'] = 'event') {
      // V3.9：推演期（自动流动 / 闭关推演）只记大事——琐碎记录改由右上角事件流承载。
      //   否则每 2 秒一次的 tick 都会往 300 条纪事里塞数据，纪事面板每跳重绘 = 卡顿。
      if (this.quiet && (type === 'event' || type === 'social' || type === 'system' || type === 'cultivate')) return;
      this.log.unshift({ year: this.year, text, type });
      // V3.6：玄鉴纪事容量——100 → 300（百年之历事不可只留百条）；云存档码导出仍裁至 50 条
      if (this.log.length > 300) this.log.pop();
    },

    gainYuehua(n: number) {
      this.yuehua += n;
      this.addLog(`月华 +${n}（当前 ${this.yuehua}）`, 'cultivate');
    },
    gainLingshi(n: number) {
      this.lingshi += n;
      this.addLog(`灵石 +${n}（当前 ${this.lingshi}）`, 'event');
    },

    /**
     * V3.19（T10）：仙功收支。
     * 仙功是"买道"的货币——灵石买物、月华养修、**仙功买知识与法**。
     */
    gainXiangong(n: number, why = '所获') {
      if (n <= 0) return;
      this.xiangong = (this.xiangong ?? 0) + n;
      this.addLog(`仙功 +${n}（${why}，当前 ${this.xiangong}）`, 'event');
    },
    /** 余额校验——所有仙功支出前调用（与 spendLingshi 同规：永不为负） */
    canAffordXiangong(cost: number): boolean {
      return (this.xiangong ?? 0) >= cost;
    },
    spendXiangong(cost: number): boolean {
      if (!this.canAffordXiangong(cost)) return false;
      this.xiangong = (this.xiangong ?? 0) - cost;
      return true;
    },
    /** V3.4（T-003）：余额校验——所有灵石支出前调用 */
    canAfford(cost: number): boolean {
      return this.lingshi >= cost;
    },
    /**
     * V3.4（T-003）：统一灵石支出入口。余额不足时拒绝并记录日志，灵石永不为负。
     * @returns 是否成功扣款
     */
    spendLingshi(cost: number): boolean {
      if (cost <= 0) return true;
      if (this.lingshi < cost) {
        this.addLog(`灵石不足（需 ${cost}，当前 ${this.lingshi}，还差 ${cost - this.lingshi}）。`, 'system');
        return false;
      }
      this.lingshi -= cost;
      return true;
    },
    gainReputation(n: number) {
      this.reputation += n;
      this.addLog(`声望 +${n}（当前 ${this.reputation}）`, 'event');
    },
    /**
     * 修为增长（唯一入口）。
     * V3.22（A1-1）：**小境突破在此自动推进**——所有给修为的路径（手动修炼 / 月华灌顶 /
     *   场景动作 / 服丹 / 推演期自动修炼）都经此处，故不会再出现「修为已满、界面停在旧小境」的空转。
     * @param opts.noBreak 仅给「调试注入」类调用方使用（隔离改数值时的连锁突破）
     */
    gainXw(n: number, opts?: { noBreak?: boolean }) {
      this.xw += n;
      this.addLog(`修为 +${n}（当前 ${this.xw}）`, 'cultivate');
      if (!opts?.noBreak) this.tryMinorBreak();
    },
    gainDaoxing(n: number) {
      this.daoxing += n;
      this.addLog(`道行 +${n}（当前 ${this.daoxing}）`, 'cultivate');
    },

    spendAp(n: number): boolean {
      if (this.ap < n) {
        this.addLog(`行动力不足（需要 ${n}，当前 ${this.ap}）`, 'system');
        return false;
      }
      this.ap -= n;
      return true;
    },

    /** 临时性恢复（客栈歇息等小额来源，上限 maxAp） */
    recoverAp(n = 1) {
      if (this.ap < this.maxAp) {
        this.ap = Math.min(this.maxAp, this.ap + n);
      }
    },

    /**
     * V3.7：季度结算——恢复行动力 = 该境界季度恢复量（上限 maxAp 的一半）
     * 由 time.onSeasonChange 每季调用一次（含静默推演），是行动力的唯一主要来源。
     */
    recoverApQuarterly() {
      const q = actionPointsOf(this.realm).quarter;
      if (this.ap < this.maxAp) {
        this.ap = Math.min(this.maxAp, this.ap + q);
      }
    },

    /** V3.7：大境突破后行动力上限累进（只在升高时生效，兼容旧档） */
    updateMaxAp() {
      const target = actionPointsOf(this.realm).max;
      if (target > this.maxAp) {
        this.maxAp = target;
        // 突破当刻按新境界的季度恢复量补一次（象征气脉陡然开阔）
        this.ap = Math.max(this.ap, Math.min(target, this.ap + actionPointsOf(this.realm).quarter));
        this.addLog(`【境界精进】气脉开阔，行动力上限提升至 ${target}（每季恢复 ${actionPointsOf(this.realm).quarter}）。`, 'system');
      }
    },

    /**
     * V2.7：自动演算时主角自动修炼（V3.7：每季一次）。
     * V3.22（A1-1）：**不再写「不掷突破」**——小境经 `tryMinorBreak()` 自动推进（用户意见 1.11：
     *   小境界的突破不需要玩家点击）。旧实现在此处明写"玩家介入"，导致挂机一年修为涨满、
     *   小境永不推进，玩家回到修炼页只能看到一个「修为已足，请点一下」的按钮。
     * @returns `ok` = 本次修炼是否真正发生；`breaks` = 引发的小境推进（新境界显示名）
     */
    autoCultivate(): { ok: boolean; breaks: string[] } {
      if (this.realm === 0 || this.ap < 1) return { ok: false, breaks: [] };
      this.ap -= 1;
      const speed = cultSpeed(this as unknown as PlayerState);
      const dx = daoxingGain(this as unknown as PlayerState);
      this.xw += speed;      // 不调用 gainXw（避免刷日志），但突破判定照走
      this.daoxing += dx;
      const breaks = this.tryMinorBreak();
      notifyQuest('cultivate');
      return { ok: true, breaks };
    },

    /**
     * V3.22（A1-1）：**小境突破的唯一出口**（已并入原 `breakthroughMinor` 的全部结算）。
     *
     * 为什么合并成一个函数：小境自动化之后，原 `breakthroughMinor` 已无任何外部调用者
     * （手动按钮已随用户意见 1.11 删除），再留作"隔壁函数"只会变成接线审计里的死成员。
     *
     * 设计口径：
     *   · 门槛照常生效——`canBreakthroughMinor` 里紫府「须先修成第 minor+1 道神通」的判定**不变**，
     *     自动 ≠ 免门槛（否则小境自动化会把紫府证神通的前置搜集整段绕过去）。
     *   · 一次获得大额修为可能跨多小境，故用循环；`guard` 上限防数据异常导致的死循环。
     *   · 大境圆满（minor 已到顶）时**不越界**，只留一句提示等玩家自行攻大境。
     * @returns 每级推进后的 `realmDisplay`（如「紫府 · 仪对影」），供调用方推入推演流，
     *          使「自动发生的事」同样有仪式感（呼应用户意见 1.1：推演的核心动力是升级）。
     */
    tryMinorBreak(): string[] {
      const lines: string[] = [];
      let guard = 0;
      while (guard++ < 10 && this.canBreakthroughMinor) {
        const r = realmOf(this.realm);
        if (this.minor >= r.minorCount - 1) {
          this.addLog('已是大境圆满，需突破大境。', 'system');
          break;
        }
        this.minor++;
        this.xw = 0;
        if (this.realm === 9) {
          // V2.10 bugfix：按神通次序（seq 升序）取第 minor 道，而非数组下标——
          // shentong 修成顺序≠次序（如先机缘修成第3道再证第二境，旧实现取错甚至 undefined）
          const sorted = [...this.shentong]
            .map(id => getShentongName(id))
            .filter((s): s is NonNullable<typeof s> => !!s)
            .sort((a, b) => a.seq - b.seq);
          const st = sorted[this.minor] || null;   // minor 已 ++，证第 minor+1 道
          this.addLog(`证神通成功！${st ? `「${st.name}」证入仙基（${st.daoName}第${st.seq}道），` : ''}现为 紫府 · ${r.minorNames[this.minor]}`, 'cultivate');
        } else {
          this.addLog(`突破成功！现为 ${r.name} · ${r.minorNames[this.minor]}`, 'cultivate');
        }
        // V2.4 紫府晋位（总纲§6.1）：四神通为大真人，五神通圆满为紫府巅峰大真人
        if (this.realm === 9) {
          const hao = this.daoHao || genDaoHao(this.name);
          if (this.minor === 3) {
            this.addLog(`【晋位】四道神通证就，世人尊称「${hao}大真人」！`, 'cultivate');
            this.gainReputation(10);
          } else if (this.minor === 4) {
            this.addLog(`【晋位】五道神通圆满，紫府巅峰！「${hao}大真人」之名震动四方，可启求金证道。`, 'cultivate');
            this.gainReputation(15);
          }
        }
        notifyQuest('breakthrough');
        lines.push(this.realmDisplay);
      }
      return lines;
    },

    /**
     * V3.9：推演期的季度自动修炼——**耗用当季恢复的行动力**（最多 quarter 点）。
     * 设计意图：挂机不等于白拿。自动修炼与手动一次一修炼**等价**（同样耗行动力、同样得修为），
     * 因此不预支、不囤积，也不因挂机而超出正常进境。
     * V3.22（A1-1）：返回值改为 `{ count, breaks }`——`breaks` 由调用方（time.onSeasonChange）
     *   推入推演流，让「挂机期的小境精进」在事件流里看得见（`count` 语义与旧的 number 一致）。
     */
    autoCultivateQuarter(): { count: number; breaks: string[] } {
      const q = actionPointsOf(this.realm).quarter;
      let count = 0;
      const breaks: string[] = [];
      while (count < q && this.ap >= 1 && this.realm !== 0) {
        const r = this.autoCultivate();
        if (!r.ok) break;
        breaks.push(...r.breaks);
        count++;
      }
      return { count, breaks };
    },


    breakthroughMajor(opts?: { qixiangOk?: boolean; daoHao?: string }): boolean {
      if (!this.canBreakthroughMajor) {
        this.addLog('大境未圆满，无法突破。', 'system');
        return false;
      }
      const next = nextRealm(this.realm);
      if (!next) {
        this.addLog('已至天道之巅。', 'system');
        return false;
      }

      // V2.7 功法体系分境界突破：胎息→练气 / 练气→筑基 / 筑基→紫府 走专项流程（见上方动作）
      if (this.realm === 1) {
        this.addLog('胎息破境须「采气定基→闭关」——见修炼面板·功法突破区。', 'system');
        return false;
      }
      if (this.realm === 7) {
        this.addLog('铸基须「服遂元丹→闭关铸仙基」——见修炼面板·功法突破区。', 'system');
        return false;
      }
      if (this.realm === 8) {
        this.addLog('证神通须「备紫府引→推举仙基→勘破蒙昧→度过幻想」三步——见修炼面板·功法突破区。', 'system');
        return false;
      }

      // V3.1 求金证道（需求4.6）：紫府→金丹须按道途关系登果位/余位/闰位
      const isQiuJin = this.realm === 9;
      if (isQiuJin) {
        if (this.shentong.length < QIUJIN_NEED) {
          this.addLog(`求金须五道神通圆满（当前 ${this.shentong.length}/${QIUJIN_NEED}）。`, 'system');
          return false;
        }
        if (this.yuehua < 40 || !this.canAfford(70)) {
          this.addLog('求金资粮不足（需月华40/灵石70）。', 'system');
          return false;
        }
        if (opts?.qixiangOk === false) {
          this.addLog('气象未至，不可求金。须待本道途气象（天时/灵地）引动方可。', 'system');
          return false;
        }
        // 五门结构判定 → 席位（V3.17 T2：走 engine/qiujin.ts，含余位路径与无门诊断）
        const struct = this.qiuJinStructure();
        if (struct.type === '无门') {
          this.dead = true;
          this.deathReason = '求金结构断裂，金性反噬';
          this.addLog(`【身陨】五门神通未能组成合法位序，金性无从归一，反噬而死……（${struct.reason || '结构不合'}）`, 'cultivate');
          return false;
        }
        // V3.18（T4）：席位占用判定——**先于资源扣除**，且必须给可见反馈（原著：席位有主则后来者受制）
        {
          const world = useWorldStore();
          const seatOfStruct: SeatKind = struct.type === '正位' ? 'positive' : struct.type === '余位' ? 'residual' : 'intercalary';
          const targetDao: string = (struct.type === '闰位' && struct.anchorDao ? struct.anchorDao : this.dao) || '';
          if (!targetDao) {
            this.addLog('【席位未明】尚未定道，无从登位。', 'system');
            return false;
          }
          if (!world.seatAvailable(targetDao, seatOfStruct)) {
            const daoName = getDaoTong(targetDao)?.name || targetDao;
            if (struct.type === '正位') {
              this.addLog(`【席位已满】${daoName}正位已有其主，天下唯一之果不可强争——须另寻余位/闰位，或与其人交涉。`, 'system');
            } else if (struct.type === '余位') {
              this.addLog(`【席位已满】${daoName}余位三席皆满，须待空缺。`, 'system');
            } else {
              this.addLog(`【席位已满】${daoName}闰位六席已满（借道显闰亦有定数）。`, 'system');
            }
            return false;
          }
        }
        this.yuehua -= 40;
        this.spendLingshi(70);
      }

      // V3.17（T2）：求金席位修正走引擎常量表
      let qiuJinStruct: QiuJinStructure | null = null;
      if (isQiuJin) {
        const s = this.qiuJinStructure();
        if (s.type === '无门') return false;  // 已在上面处理，这里兜底
        qiuJinStruct = s;
      }

      // 概率判定（简化，详细口径见 engine/cultivation.breakthroughRate）
      // V3.20（T9）：率式统一走 `qiuJinRatePreview()`（含席位/求金法/果主允诺/道势/地利五项修正）
      const ratePreview = this.qiuJinRatePreview();
      let rate = qiuJinStruct ? ratePreview.total : ratePreview.base;
      // V3.18（T3）：未鉴别的求金法整体折半——玩家可赌，但面板必须已红字告知（E3 失败不冤枉）
      if (isQiuJin && this.qiujinMethod && !this.qiujinMethod.identified) {
        rate = Math.max(0.05, rate * 0.5);
      }
      // V3.18（T3）：**已鉴别**的伪法仍有真正的杀伤（原著迟尉以假五行求金法身死）——
      // 但这是「知情后仍要用」的自选：面板已明示「法意不通」，故只降率、不给额外惊喜。
      const heldMethod = getQiuJinMethod(this.qiujinMethod?.id);
      if (isQiuJin && heldMethod?.authenticity === 'fake' && this.qiujinMethod?.identified) {
        this.addLog('【法意不通】你明知此法与你道基不合，仍以之求金——成败只看天意。', 'system');
        rate = Math.max(0.05, rate * 0.3);
      }
      if (Math.random() < rate) {
        this.realm = next.level;
        this.minor = 0;
        this.xw = 0;
        this.updateMaxAp();  // V2.8：金丹128/道胎256 累进
        if (qiuJinStruct && qiuJinStruct.type !== '无门') {
          this.goldType = qiuJinStruct.type;
          this.goldAnchorDao = qiuJinStruct.anchorDao;
          // V3.18（T4）：登位——成功的求金在此刻改动**世界状态**（席位注册表），并留纪事
          const world = useWorldStore();
          const seatKind: SeatKind = qiuJinStruct.type === '正位' ? 'positive' : qiuJinStruct.type === '余位' ? 'residual' : 'intercalary';
          const seatDao = qiuJinStruct.type === '闰位' && qiuJinStruct.anchorDao ? qiuJinStruct.anchorDao : this.dao;
          const claimed = seatDao ? world.claimSeat(seatDao, seatKind, this.name, useTimeStore().year, 'player') : false;
          const seatDaoName = seatDao ? (getDaoTong(seatDao)?.name || seatDao) : '本道';
          this.addLog(
            claimed
              ? `【登位】你于${seatDaoName}登「${qiuJinStruct.type}」——此位自此有你一位，天下席次随之改动。`
              : `【登位存疑】${seatDaoName}${qiuJinStruct.type}席次未能写入（席位已满或数据缺失），请上报。`,
            'cultivate',
          );
        }
        this.addLog(`突破成功！现为 ${next.name}${next.alias ? `（${next.alias}）` : ''}！`, 'cultivate');
        // V2.4/V3.3 授号/晋位事件：紫府授道号，金丹可再定道号，道胎晋仙人
        if (next.level >= 9) {
          this.daoHao = opts?.daoHao || this.daoHao || genDaoHaoByDao(this.dao) || genDaoHao(this.name);
        }
        if (next.level === 9) {
          const where = this.factionWhere;
          this.addLog(`【授号】${where}授予道号——「${this.daoHao}」。自此世人称你「${this.daoHao}真人」！`, 'cultivate');
          this.gainReputation(20);
        } else if (next.level === 10) {
          const seat = qiuJinStruct
            ? `，登「${qiuJinStruct.type}」${qiuJinStruct.anchorDao ? `（借${getDaoTong(qiuJinStruct.anchorDao)?.name || qiuJinStruct.anchorDao}显闰）` : ''}`
            : '';
          this.addLog(`【晋位】金丹大成，以己心代天心${seat}！世人尊称「${this.daoHao}真君」！`, 'cultivate');
          this.gainReputation(50);
        } else if (next.level === 11) {
          // V3.17（T12 勘误）：原「道胎五气朝元」——「五气朝元」原著 0 次（杜撰），已废弃。
          // 「以己心代天心」属金丹口径，不得上移；道胎用原著「青冥」意象。
          this.addLog(`【晋位】道胎一成，青冥之上自此有你一位！世人尊称「${this.daoHao}仙人」！`, 'cultivate');
          this.gainReputation(100);
        }
        notifyQuest('breakthrough');
        return true;
      } else {
        // V3.12（NPC-35）：失败分档结算——与 NPC 侧同源（data/death_outcomes.ts），
        // 依据原著词频：身死道消 42（紫金道红线）/ 反噬 23（借闰位越阶）/ 走火入魔 2（闭关被打断）。
        // 「兵解」原著是筑基流程（六轮兵解铸成一道仙基），**不作死法**；「尸解」原著 0 次，废弃。
        const outcome = resolveBreakthroughOutcome({
          daoPath: this.daoPath,
          goldType: isQiuJin ? (qiuJinStruct?.type as any) : undefined,
          targetRealm: next.level,
          isQiuJin,
        });
        if (outcome.fatal) {
          this.dead = true;
          this.deathReason = isQiuJin ? `求金不成，${outcome.label}` : outcome.label;
          this.addLog(`【身陨】${outcome.text}`, 'cultivate');
          return false;
        }
        // 不死档：反噬跌境 + 道伤；道行受阻只折修为
        if (outcome.realmDrop > 0) {
          this.realm = Math.max(1, this.realm - 1);
          this.minor = 0;
          this.xw = 0;
          this.daoScar = true;
          // V3.25（1.5）：反噬落**道伤**——原只有 daoScar 布尔标记，现落成可显示的伤势等级
          this.inflictInjury(3, '破境反噬');
          this.updateMaxAp();
          this.addLog(`【${outcome.label}】${outcome.text}`, 'cultivate');
        } else {
          this.xw = Math.floor(this.xw * 0.5);
          this.addLog(`【${outcome.label}】${outcome.text}`, 'cultivate');
        }
        return false;
      }
    },

    learnSpell(spellId: string): boolean {
      if (this.spells.includes(spellId)) {
        this.addLog('已习得此术法。', 'system');
        return false;
      }
      this.spells.push(spellId);
      this.addLog(`习得新术法！`, 'event');
      return true;
    },

    /** V3.1：研读神通功法玉简，修成神通（需求4.6：紫府不能学习相互冲道途的神通） */
    learnShentong(shentongId: string): boolean {
      if (this.shentong.includes(shentongId)) {
        this.addLog('此道神通已修成。', 'system');
        return false;
      }
      const st = getShentongName(shentongId);
      if (!st) return false;
      // 需求4.6：紫府修神通受道途约束——他道神通须「可借闰」（近邻/对炁/同根远亲/五德映照且不冲）
      if (this.realm >= 9 && this.dao && st.dao !== this.dao) {
        if (!canLearnShentong(this.dao, st.dao)) {
          const rel = relationKind(this.dao, st.dao);
          const ownName = getDaoTong(this.dao)?.name || this.dao;
          // 相冲/无关系属常识，直说（不设迷雾——迷雾只盖"可借闰"这类值钱情报）
          this.addLog(`【道途相冲】${st.daoName}与你的本道${ownName}相冲（关系：${rel}），紫府不可修此神通。`, 'system');
          return false;
        }
        // V3.19（T5）：**提示分级**——已知关系说「✓ 可借闰」，未探明则说「？ 道途关系未明（可尝试，成败自付）」
        const ownName = getDaoTong(this.dao)?.name || this.dao;
        const known = this.daoRelationKnown(this.dao, st.dao);
        this.addLog(
          known
            ? `【可借闰】${st.daoName}与${ownName}关系已明（${relationKind(this.dao, st.dao)}）——此神通修入可拼闰位。`
            : `【道途关系未明】${st.daoName}与${ownName}是否有闰，你尚无凭据——可尝试，成败自付。`,
          'system',
        );
      }
      // V3.17（T2）：位阶次序——下位神通是「余位之根」，不可作前三门正道之根。
      // 资料库口径（B 级，标【推】）：前三门严格锁定本道上位；第 4、5 门才允许同道下位。
      if (st.tier === 'lower' && this.shentong.length < 3) {
        this.addLog(`【位阶次序】「${st.name}」为本道下位神通，须待前三道本道上位证就后方可修入（现 ${this.shentong.length}/3）。`, 'system');
        return false;
      }
      this.shentong.push(shentongId);
      this.addLog(st
        ? `【修成神通】《${st.name}》修成（${st.daoName}·${st.tier === 'lower' ? '下位' : '上位'}第${st.seq}道，${st.cat}类）！紫府神通 ${this.shentong.length}/5。`
        : `修成神通！紫府神通 ${this.shentong.length}/5。`, 'cultivate');
      return true;
    },

    /**
     * V3.17（T2）：求金结构判定——逻辑已抽至 `engine/qiujin.ts`（纯函数），此处只做状态装配。
     *   正位：5 本道上位 / 余位：本道 ≥3 上位 + ≥1 下位（无外道）/ 闰位：4 本道上位 + 1 可借闰外道上位
     *   无门：结构断裂 → 求金反噬（紫金道红线）
     */
    qiuJinStructure(): QiuJinStructure {
      const sts = this.shentong
        .map(id => getShentongName(id))
        .filter((s): s is NonNullable<typeof s> => !!s);
      return qiuJinStructureOf(this.dao, sts);
    },

    moveTo(sceneId: string): boolean {
      this.location = sceneId;
      this.addLog(`抵达 ${sceneId}`, 'event');
      return true;
    },

    addItem(itemId: string, count = 1) {
      const existing = this.inventory.find(i => i.itemId === itemId);
      if (existing) {
        existing.count += count;
      } else {
        this.inventory.push({ itemId, count });
      }
      this.addLog(`获得物品 ${getItemName(itemId)} ×${count}`, 'event');
    },

    removeItem(itemId: string, count = 1): boolean {
      const existing = this.inventory.find(i => i.itemId === itemId);
      if (!existing || existing.count < count) return false;
      existing.count -= count;
      if (existing.count <= 0) {
        this.inventory = this.inventory.filter(i => i.itemId !== itemId);
      }
      return true;
    },

    // ================== V3.8 背包使用链路（唯一入口，勿在组件内直改 inventory/equipment） ==================
    /**
     * 使用背包物品（统一出口）：返回 { ok, msg }，ok=false 一律表示**未消耗**且必须给玩家反馈。
     * 语义表（每种物品只有唯一合法作用点，避免「点了有提示却什么都没发生」的假按钮）：
     *   dan·cult_speed  → 当场服用，修为 +50×系数（任何时刻合法）
     *   dan·heal        → 唯一作用点是战斗生机槽 ⇒ 战斗中服用（见 combat.useDanInCombat），背包内只作说明
     *   dan·breakthrough→ 破境用丹，只在「突破那一刻」消耗（遂元丹走 fuSuiyuan；破境丹走推举仙基）⇒ 背包内不可服
     *   faqi            → 装备为武器（须满足 realmReq 佩戴境界）
     *   gongfa（玉简）  → 研读修成神通
     *   special 仙鉴碎片→ 修复玄鉴裂痕
     *   其余            → 只作炼丹/炼器材料，仅展示用途
     */
    useBagItem(itemId: string): { ok: boolean; msg: string } {
      const it = getItem(itemId);
      if (!it) return { ok: false, msg: '此物不存于天地间。' };
      if (!this.inventory.some(i => i.itemId === itemId)) return { ok: false, msg: `囊中并无${it.name}。` };
      if (it.category === 'dan') return this.useDan(itemId);
      if (it.category === 'faqi') return this.equipFaqi(itemId);
      if (it.category === 'gongfa') return this.readShentongJade(itemId);
      if (itemId === 'xuanjian_frag') return this.repairMirror();
      // V3.18（T3）：求金法玉简（id 约定 qiujin_<methodId>）——研读即得法，但**未鉴别**
      if (itemId.startsWith('qiujin_')) {
        const methodId = itemId.slice('qiujin_'.length);
        const m = getQiuJinMethod(methodId);
        if (!m) return { ok: false, msg: `${it.name}：此法已散佚。` };
        if (this.qiujinMethod?.id === methodId) return { ok: false, msg: `已持《${m.name}》。` };
        if (!this.removeItem(itemId, 1)) return { ok: false, msg: `囊中并无${it.name}。` };
        const r = this.learnQiuJinMethod(methodId, '研读');
        return { ok: r.ok, msg: r.msg + '（未鉴别：求金成功率按半值计，可先鉴别）' };
      }
      // V3.19（T5）：道途关系残卷——研读探明一条本道可借闰关系（**失败不耗卷**：无新关系可学时原物退回）
      if (itemId === 'dao_rel_juan') {
        const r = this.revealDaoRelation('研读残卷');
        if (!r.ok) return { ok: false, msg: `${it.name}：${r.msg}` };
        this.removeItem(itemId, 1);
        return { ok: true, msg: r.msg };
      }
      return { ok: false, msg: `${it.name}：${it.desc}` };
    },

    /** 服用丹药（背包 / 角色面板 / 战斗中统一口径） */
    useDan(itemId: string): { ok: boolean; msg: string } {
      const it = getItem(itemId);
      if (!it || it.category !== 'dan') return { ok: false, msg: '此物并非丹药。' };
      if (!this.inventory.some(i => i.itemId === itemId)) return { ok: false, msg: `囊中并无${it.name}。` };
      const ef = it.effect;
      if (!ef) return { ok: false, msg: `${it.name}：${it.desc}` };
      if (ef.type === 'cult_speed') {
        const gain = Math.floor(50 * ef.value);
        if (!this.removeItem(itemId, 1)) return { ok: false, msg: `囊中并无${it.name}。` };
        this.gainXw(gain);
        this.addLog(`服下${it.name}，修为 +${gain}。`, 'cultivate');
        return { ok: true, msg: `服下${it.name}，修为 +${gain}。` };
      }
      if (ef.type === 'breakthrough') {
        return { ok: false, msg: `${it.name}是破境用丹——须于「修炼」页突破时消耗（遂元丹于闭关前服，破境丹随推举仙基同化），此处服下无用。` };
      }
      if (ef.type === 'heal') {
        return { ok: false, msg: `${it.name}伤时回生——须于战斗中服用（战斗界面·丹药栏）。` };
      }
      // V3.17（T7）：参紫破槛丹——仅紫府仙槛期（已证三道、未证第五道）有效
      if (ef.type === 'canzi') {
        if (this.realm !== 9 || this.minor < 2) {
          return { ok: false, msg: `${it.name}：须于紫府「参紫仙槛」期（已证三道、冲第四道起）服用。` };
        }
        if ((this.canziEase ?? 0) >= 3) {
          return { ok: false, msg: `${it.name}：仙槛已松动三层（0.35 → 0.95），再服无益。` };
        }
        if (!this.removeItem(itemId, 1)) return { ok: false, msg: `囊中并无${it.name}。` };
        const ok = this.gainCanziEase('破槛丹');
        return { ok, msg: `服下${it.name}，升阳府中仙槛微微松动（破槛 ${this.canziEase ?? 0}/3）。` };
      }
      return { ok: false, msg: `${it.name}：${ef.desc}` };
    },

    /**
     * V3.18（T3）：获得求金法（未鉴定状态）。
     * 来源：真君代撰 / 古传承玉简 / 仙功兑换 / 他人所与（后者可能是陷阱——见原著渌水传假法案）。
     */
    learnQiuJinMethod(id: string, via = '所得'): { ok: boolean; msg: string } {
      const m = getQiuJinMethod(id);
      if (!m) return { ok: false, msg: '世间并无此法。' };
      if (this.qiujinMethod?.id === id) return { ok: false, msg: `已持《${m.name}》。` };
      this.qiujinMethod = { id, identified: false };
      this.addLog(`【得法】${via}《${m.name}》一卷（${SOURCE_CN[m.source]}）——未加鉴别，真伪难料。`, 'cultivate');
      return { ok: true, msg: `获得《${m.name}》（未鉴别）。` };
    },

    /**
     * V3.18（T3）：鉴别所持求金法（用户裁决：**均给鉴别手段**）。
     * 本版落地三条渠道：
     *   · `daoxing` 道行自鉴——≥1500 完全鉴定；800~1500 只给模糊读数（不揭示）；<800 无从判断
     *   · `mirror`   玄鉴照验——耗月华 50（须已修复裂痕 ≥3），**必中**
     *   · `merit`    仙功鉴定（V3.19 T10）——耗仙功 50，**必中且不受道行限制**
     * 真君掌眼（对话树）随 T6 接入；`guideDaoRelationByZhiren` 已备真君指点渠道。
     */
    appraiseQiuJinMethod(channel: 'daoxing' | 'mirror' | 'merit'): { ok: boolean; msg: string; revealed?: boolean } {
      const held = this.qiujinMethod;
      if (!held) return { ok: false, msg: '你手中并无求金法。' };
      const m = getQiuJinMethod(held.id);
      if (!m) return { ok: false, msg: '此法已散佚。' };
      if (held.identified) return { ok: false, msg: `《${m.name}》已经鉴别过了（${AUTH_CN[m.authenticity]}）。` };

      if (channel === 'daoxing') {
        if (this.daoxing >= APPRAISAL.DAOXING_FULL) {
          this.qiujinMethod = { id: held.id, identified: true };
          this.addLog(`【鉴别】以道行勘之，《${m.name}》${AUTH_CN[m.authenticity]}（匹配度 ${Math.round(m.fit * 100)}%）。`, 'cultivate');
          return { ok: true, msg: `道行自鉴：《${m.name}》${AUTH_CN[m.authenticity]}。`, revealed: true };
        }
        if (this.daoxing >= APPRAISAL.DAOXING_VAGUE) {
          // 模糊读数：不揭示真伪，只给方向性暗示——玩家可据此决定要不要再花代价
          const hint = m.authenticity === 'genuine' ? '字句间似有呼应你道基之处' : '隐约觉得此法与你道基有些隔膜';
          return { ok: true, msg: `你反复研读，${hint}——但道行未足，终究不敢定论。`, revealed: false };
        }
        return { ok: false, msg: `道行不足（需 ${APPRAISAL.DAOXING_VAGUE} 方有模糊判断，${APPRAISAL.DAOXING_FULL} 方可定论）。` };
      }

      // 仙功鉴定（V3.19 T10）：必中、不受道行限制，但耗仙功
      if (channel === 'merit') {
        if (!this.canAffordXiangong(APPRAISAL.MERIT_XIANGONG)) {
          return { ok: false, msg: `仙功不足（需 ${APPRAISAL.MERIT_XIANGONG}，现 ${this.xiangong ?? 0}）。` };
        }
        this.spendXiangong(APPRAISAL.MERIT_XIANGONG);
        this.qiujinMethod = { id: held.id, identified: true };
        this.addLog(`【鉴别】仙功司代鉴，《${m.name}》${AUTH_CN[m.authenticity]}（匹配度 ${Math.round(m.fit * 100)}%）。`, 'cultivate');
        return { ok: true, msg: `仙功鉴定：《${m.name}》${AUTH_CN[m.authenticity]}（匹配度 ${Math.round(m.fit * 100)}%）。`, revealed: true };
      }

      // 玄鉴照验
      if (this.mirrorCracks < APPRAISAL.MIRROR_MIN_CRACKS) {
        return { ok: false, msg: `玄鉴裂痕未复（需已修复 ${APPRAISAL.MIRROR_MIN_CRACKS} 道，现 ${this.mirrorCracks} 道），镜面照不清法意。` };
      }
      if (this.yuehua < APPRAISAL.MIRROR_YUEHUA) {
        return { ok: false, msg: `月华不足（需 ${APPRAISAL.MIRROR_YUEHUA}）。` };
      }
      this.yuehua -= APPRAISAL.MIRROR_YUEHUA;
      this.qiujinMethod = { id: held.id, identified: true };
      this.addLog(`【鉴别】玄鉴映照，《${m.name}》${AUTH_CN[m.authenticity]}（匹配度 ${Math.round(m.fit * 100)}%）。`, 'cultivate');
      return { ok: true, msg: `玄鉴照验：《${m.name}》${AUTH_CN[m.authenticity]}（匹配度 ${Math.round(m.fit * 100)}%）。`, revealed: true };
    },

    /**
     * V3.19（T6）：果位交涉——玩家求金撞上**有主之位**时的三条路（原著：渌水压制迟瑞迟尉的假法案）。
     *   · `befriend` 交好求让：须与该果主好感 ≥81 + 厚礼（灵石 500）⇒ 允诺不干涉（求余/闰 +0.05，不再压制）
     *   · `pressure` 借势压人：须声望 ≥200 ⇒ 可求，但果主结怨（rel −30，年度压制事件随之而来）
     *   · `withdraw` 退求余闰：不交涉，回 T2 路径
     * 交涉对象 = 该道正位占位者的实体（无实体者不可交涉——远在他方）。
     */
    negotiateSeat(approach: 'befriend' | 'pressure' | 'withdraw'): { ok: boolean; msg: string } {
      const dao = this.dao;
      if (!dao) return { ok: false, msg: '尚未定道，无从交涉。' };
      const world = useWorldStore();
      const holderId = (world.seats?.[dao]?.positive as { holderId?: string | null } | undefined)?.holderId || '';
      const holderName = (world.seats?.[dao]?.positive as { holder?: string | null } | undefined)?.holder || '本道果主';
      if (!holderId) {
        return { ok: false, msg: `${holderName}远在他方，音信难通——无从交涉。` };
      }
      if (approach === 'withdraw') {
        this.addLog('你按下心思，转去谋余位与闰位——「再不济也登个余位」。', 'system');
        return { ok: true, msg: '退求余闰：依 T2 路径另择结构。' };
      }
      const rel = this.npcRelations[holderId] ?? 0;
      if (approach === 'befriend') {
        if (rel < 81) return { ok: false, msg: `与${holderName}交情未到（需好感 81，现 ${rel}）。` };
        if (!this.spendLingshi(500)) return { ok: false, msg: '厚礼须灵石 500。' };
        this.seatPact = { ...(this.seatPact || {}), [dao]: 'befriend' };
        this.addLog(`【果位交涉】你备厚礼谒见${holderName}，他收下礼、许你一句「不干涉」——求余求闰皆可自便。`, 'event');
        return { ok: true, msg: `${holderName}允诺不干涉（求余/闰 +0.05）。` };
      }
      // pressure
      if (this.reputation < 200) return { ok: false, msg: `声望不足以压人（需 200，现 ${this.reputation}）。` };
      this.seatPact = { ...(this.seatPact || {}), [dao]: 'pressure' };
      this.setNPCRelation(holderId, (this.npcRelations[holderId] ?? 0) - 30);
      this.addLog(`【果位交涉】你以势压人，${holderName}面上不显，眼底却已记下这笔——你此后求金，他未必肯让你安稳。`, 'event');
      return { ok: true, msg: `${holderName}暂退一步，但结下怨隙（rel −30，年度压制事件由此而来）。` };
    },

    /** V3.19（T6）：该道是否已结怨（供年度压制事件判定） */
    seatGrudgeOf(dao: string | undefined): boolean {
      return !!dao && this.seatPact?.[dao] === 'pressure';
    },


    /**
     * V3.20（T9）：**地利**——当前场景的意象是否与本道相合（原著「玉庭山有松有雪，意象甚合」）。
     * 口径：契合 1 个标签 +0.05；契合 ≥2 个 +0.08（见 `dao_imagery.ts DILI_BONUS_*`）。
     * 生效意象 = 灵氛转象（未过期）优先于场景固有 imagery。
     */
    diliAt(sceneId?: string): { hits: string[]; bonus: number; tags: string[] } {
      const w = useWorldStore();
      const sid = sceneId || w.currentScene;
      const tags = w.effectiveImageryOf(sid);
      const want = daoImageryOf(this.dao) as string[];
      const hits = tags.filter(t => want.includes(t));
      // V3.32（批次1）：加成口径统一走 `dao_imagery.imageryHitCount`（此前此处内联复刻交集公式）
      return { hits, bonus: diliBonusOf(imageryHitCount(tags, this.dao)), tags };
    },
    /** 地利文案（面板与日志共用，避免两处口径） */
    diliLabel(sceneId?: string): string {
      const w = useWorldStore();
      const sid = sceneId || w.currentScene;
      const name = getScene(sid)?.name || sid;
      const d = this.diliAt(sid);
      if (!this.dao) return `地利：${name}（尚未定道）`;
      if (!d.hits.length) return `地利：${name}（意象不合）`;
      return `地利：${name}（${d.hits.join('、')}·意象甚合${d.hits.length >= 2 ? '·大合' : ''} +${Math.round(d.bonus * 100)}%）`;
    },

    /**
     * V3.20（T9）：求金率**预览**（唯一来源，`breakthroughMajor` 亦走此处）。
     * 只算到「结构修正后、求金法真伪折算前」——即玩家在面板上看到的那个数。
     * 拆出此方法的原因：门禁要能断言「换个场景（地利不同）成功率差多少」，
     * 若公式只在 `breakthroughMajor` 内联，就只能靠随机重跑抽样来近似，既不精确也不稳定。
     */
    qiuJinRatePreview(): { base: number; seat: number; method: number; pact: number; vitality: number; dili: number; total: number } {
      const struct = this.qiuJinStructure();
      const seat = SEAT_RATE_MOD[struct.type as SeatType] || 0;
      const method = methodFitBonus(this.qiujinMethod);
      const pact = (this.dao && this.seatPact?.[this.dao] === 'befriend') ? 0.05 : 0;
      const vitality = this.dao ? vitalityRateMod(useWorldStore().daoVitality(this.dao)) : 0;
      const dili = this.diliAt().bonus;
      const base = Math.min(0.95, 0.6 + this.talent * 0.05 + this.daohui * 0.05 + Math.min(0.3, this.daoxing / 1000));
      const total = struct.type === '无门'
        ? base
        : Math.min(0.95, Math.max(0.1, base + seat + method + pact + vitality + dili));
      return { base, seat, method, pact, vitality, dili, total };
    },

    /**
     * V3.21（T11）：**道胎晋升**——现阶段终局目标，此生唯一。
     *
     * 硬门槛（缺一不可，逐条回报）：金丹巅峰（realm 10 · minor 3）／道行 ≥20000／
     *   **未修复**裂痕 ≤2（口径见 `engine/daotai.ts`）／此生未发起过。
     * 成算：基线 10% ＋兼持余闰席×4% ＋本道已合道权柄×2% ＋道行≥3万 +5% ＋混一金丹妙法 +5%，夹逼 5%~40%。
     *
     * ⚠ **红线**：`daotaiAttempted` 一经写入即不可回退（与求金不允许存档回退同属全作最硬承诺）；
     *   失败**不死**（GDD-09 §7.5「金性崩，跌落金丹，终身止步」），走 `isDaotai` 专属档。
     */
    attemptDaotai(): { ok: boolean; msg: string; rate?: number } {
      const world = useWorldStore();
      const input: DaotaiInput = {
        realm: this.realm,
        minor: this.minor,
        daoxing: this.daoxing,
        mirrorCracks: this.mirrorCracks,
        attempted: !!this.daotaiAttempted,
        extraSeats: world.playerExtraSeatCount(),
        integratedAuthorities: world.integratedAuthorityCountOf('player'),
        hanyuanMethod: this.qiujinMethod?.id === 'hunyi',
      };
      const gate = checkDaotaiGates(input);
      if (!gate.ok) {
        this.addLog(`【道胎之门未开】${gate.missing.join('；')}。`, 'system');
        return { ok: false, msg: `条件未足：\n· ${gate.missing.join('\n· ')}` };
      }

      const rate = daotaiRate(input);
      // ⚠ 红线：先销掉「此生一次」的资格，再掷骰——中途任何异常都不得让它退回
      this.daotaiAttempted = true;

      const success = Math.random() < rate;
      if (!success) {
        const outcome = resolveBreakthroughOutcome(
          { daoPath: this.daoPath, targetRealm: 11, isQiuJin: true, isDaotai: true },
          Math.random(),
        );
        this.minor = 0;
        this.xw = 0;
        this.daotaiFailed = true;
        this.addLog(`【金性崩】道胎不成——${outcome.text}（成算 ${Math.round(rate * 100)}%）`, 'cultivate');
        this.addLog('【道胎之门已闭】此生已无法再试。金丹犹在，路已止于此处。', 'system');
        return {
          ok: false,
          rate,
          msg: `金性崩。\n\n${outcome.text}\n\n道胎之门自此对你关死——此生唯一一次的机会，已用尽。`,
        };
      }

      // 成功：晋道胎 + 世界广播四件套（纪事/称谓/声望/NPC 道贺）+ 结局条目
      this.realm = 11;
      this.minor = 0;
      this.xw = 0;
      this.updateMaxAp();
      const path = this.daotaiPathLabel();
      this.addLog(`【道胎证道】${path.text}你踏过了道胎之门——一纪有竭，而你的路还在。`, 'breakthrough');
      this.gainReputation(500);
      this.worldFlags = this.worldFlags || {};
      this.worldFlags['ending_daotai'] = true;      // 结局表：道胎证道（唯一入口）
      // 世界广播四件套的最后一件：同道高境者遣人致贺（纪事/称谓/声望已由上面三项覆盖）
      this.acknowledgeDaotaiAscension();
      return {
        ok: true,
        rate,
        msg: `道胎已成。\n\n${path.text}\n\n来人噤声，天上仿佛有谁看了你一眼，又移开了。`,
      };
    },

    /**
     * V3.21（T11）：晋道胎后的**NPC 道贺**（世界广播四件套之四）。
     * 取在世且紫府以上的同道/近邻最多 3 人——原著里道胎现世是天下侧目之事，不该悄无声息。
     */
    acknowledgeDaotaiAscension(): void {
      const runtimes = getNPCRuntimes() as Record<string, { id: string; alive: boolean; realm: number }> | undefined;
      if (!runtimes) return;
      const greeters = Object.values(runtimes)
        .filter(r => r.alive && r.realm >= 9)
        .sort((a, b) => b.realm - a.realm)
        .slice(0, 3);
      if (!greeters.length) {
        this.addLog('【道贺】无人来贺——你所立之处，已无人够得着。', 'world');
        return;
      }
      for (const g of greeters) {
        const name = getNPC(g.id)?.name || g.id;
        this.addLog(`【道贺】${name}闻讯遣人致贺，礼单上只写了四个字：「仙道可期」。`, 'world');
      }
    },

    /**
     * V3.21（T11）：当前结局（结局表唯一判定口径，UI 与门禁共用）。
     */
    endingNow(): Ending {
      return resolveEnding({
        flags: this.worldFlags as Record<string, boolean> | undefined,
        dead: !!this.dead,
        daotaiFailed: !!this.daotaiFailed,
      });
    },

    // ===== V3.25（TASK-11 阶段 C / 1.5）：伤势与寿元（数据化）=====

    /**
     * 施加伤势（**唯一写入口径**，只经 `engine/injury.inflict`：取更重者、不被轻伤稀释）。
     * 三处来源：斗法败北 / 破境反噬 / 阴司追索。
     */
    inflictInjury(level: number, cause: string): void {
      const before = this.injuryLevel();
      this.injury = INJURY_API.inflict(this.injury, level, cause, useTimeStore().year);
      if (this.injuryLevel() > before) {
        this.addLog(`【负伤】${this.injuryLevel() >= 3 ? '道基有裂' : '身负创伤'}——${cause}（${injuryName(this.injuryLevel())}）。`, 'combat');
      }
    },
    /** 疗伤（丹药/月华）：降 `levels` 级；降到 0 即愈并清空字段 */
    healInjury(levels = 1): boolean {
      const before = this.injuryLevel();
      if (before <= 0) return false;
      this.injury = INJURY_API.heal(this.injury, levels);
      const after = this.injuryLevel();
      this.addLog(after === 0
        ? `【伤愈】气机归位，${injuryName(before)}已复。`
        : `【疗伤】${injuryName(before)} → ${injuryName(after)}。`, 'system');
      return true;
    },
    /** 伤势等级（0..3）与效果（供 UI/门禁/战斗取用） */
    injuryLevel(): number { return this.injury?.level || 0; },
    injuryCultFactor(): number { return INJURY_API.injuredCultFactor(this.injuryLevel()); },
    injuryHpCapFactor(): number { return INJURY_API.injuredHpCapFactor(this.injuryLevel()); },
    injuryLabel(): string { return INJURY_API.injuryLabel(this.injury, useTimeStore().year); },
    /** 年度自然恢复：每年降一级；**道伤不自然痊愈**（须丹药） */
    yearlyInjuryRecover(): void {
      if (this.injuryLevel() <= 0 || this.injuryLevel() >= 3) return;
      this.injury = INJURY_API.yearlyRecover(this.injury);
      this.addLog(`【养伤】一年将息，伤情渐轻（${this.injuryLabel()}）。`, 'system');
    },

    /** 寿元上限（由境界派生；Infinity = 寿与天齐，如金丹以上） */
    lifespanMax(): number { return realmOf(this.realm).life; },
    /** 剩余寿元（Infinity 表示寿与天齐） */
    lifespanLeft(): number { return this.lifespanMax() - this.age; },
    /** 余寿条比例（0..1；无限寿元返回 1） */
    lifespanRatio(): number {
      const max = this.lifespanMax();
      if (!isFinite(max)) return 1;
      return Math.max(0, Math.min(1, this.lifespanLeft() / max));
    },
    /**
     * 余寿预警（年度推进调用）：剩余不足两成时提示一次，**同一年不重复刷屏**（`lifeWarnedAt`）。
     * 寿与天齐者不提示。
     */
    checkLifespanWarning(): void {
      const left = this.lifespanLeft();
      if (!isFinite(left)) return;
      if (left > this.lifespanMax() * 0.2) return;
      const year = useTimeStore().year;
      if (this.lifeWarnedAt === year) return;
      this.lifeWarnedAt = year;
      this.addLog(`【寿元将尽】余寿不足两成（尚余 ${Math.max(0, Math.floor(left))} 年）——须速求破境或续命之法。`, 'system');
    },

    /** V3.21（T11）：道胎区数据（面板用：门槛清单 + 成算分项 + 是否已用掉此生一次） */
    daotaiPanel(): {
      gates: DaotaiGateResult;
      parts: ReturnType<typeof daotaiRateParts>;
      /** 成算文案（与 engine/daotai.daotaiRateLabel 单一口径，面板与确认弹窗共用） */
      rateLabel: string;
      attempted: boolean;
      failed: boolean;
      realm: number;
    } {
      const world = useWorldStore();
      const input: DaotaiInput = {
        realm: this.realm,
        minor: this.minor,
        daoxing: this.daoxing,
        mirrorCracks: this.mirrorCracks,
        attempted: !!this.daotaiAttempted,
        extraSeats: world.playerExtraSeatCount(),
        integratedAuthorities: world.integratedAuthorityCountOf('player'),
        hanyuanMethod: this.qiujinMethod?.id === 'hunyi',
      };
      return {
        gates: checkDaotaiGates(input),
        parts: daotaiRateParts(input),
        rateLabel: daotaiRateLabel(input),
        attempted: !!this.daotaiAttempted,
        failed: !!this.daotaiFailed,
        realm: this.realm,
      };
    },

    /**
     * V3.21（T11）：三条「以何物代天心」的出路文案（q6_1 s1 抉择旗标的**读取点**）。
     * 在这之前三旗标只写不读（断链），此处使其真正影响结局呈现。
     */
    daotaiPathLabel(): { id: string; text: string } {
      const f = this.worldFlags || {};
      if (f['daotai_mirror']) {
        return {
          id: 'mirror',
          text: f['lujiangxian_favor']
            ? '你借玄鉴为凭。镜面映出一线真意，那位器灵替你挡下半步——它终究是还了你这一情。'
            : '你借玄鉴为凭。镜中那位器灵沉默着，镜光却比往日更亮了一分。',
        };
      }
      if (f['daotai_ancient']) {
        return { id: 'ancient', text: '你循李江群的旧路而行。祠堂那盏长明灯亮到了天明——望月李氏的道统，终于有人走到了这一步。' };
      }
      if (f['daotai_own']) {
        return { id: 'own', text: '你以己心代天心。天地没有回应，你也不曾指望过回应——独行至此，本就无人可依。' };
      }
      return { id: 'none', text: '你未曾答过那个问题，却还是走进了门里。' };
    },

    /**
     * V3.19（T5）：道途关系图谱——本道 → 外道 的「可借闰」关系是否已探明。
     * 迷雾只影响**可见性**：`canIntercalary` 的引擎判定照常（避免玩家不明不白被无门毒死）。
     */
    daoRelationKnown(own: string, other: string): boolean {
      return isRelationKnown(this.daoKnowledge, own, other);
    },

    /**
     * V3.19（T5）：**唯一写入入口**——记下一条可借闰关系。
     * 渠道（`dao_knowledge.ts KNOWLEDGE_CHANNELS`）：古籍残卷 / 真君指点 / 仙功兑换 / 机缘亲历。
     * 渠道所得必为**真关系**（关系是客观事实）——与「求金法可能是假的」（T3）不同。
     */
    learnDaoRelation(key: string, via: string): { ok: boolean; msg: string } {
      const p = parseRelKey(key);
      if (!p) return { ok: false, msg: '此关系无法辨认。' };
      if (!canIntercalary(p.own, p.other)) {
        return { ok: false, msg: '这两道并无闰可借——若录入图谱，反倒误了后人。' };
      }
      if (!this.daoKnowledge) this.daoKnowledge = [];
      if (this.daoKnowledge.includes(key)) return { ok: false, msg: '此关系你已探明。' };
      this.daoKnowledge.push(key);
      this.addLog(`【图谱】探明一桩道途关系：${relationLabel(key)}（${via}）。`, 'event');
      return { ok: true, msg: `探明：${relationLabel(key)}` };
    },

    /** 由渠道揭示一条**未知**关系（古籍/仙功/指点通用入口） */
    revealDaoRelation(via: string): { ok: boolean; msg: string } {
      if (!this.dao) return { ok: false, msg: '尚未定道，图谱无从落笔。' };
      const key = pickUnknownRelation(this.dao, this.daoKnowledge);
      if (!key) return { ok: false, msg: '你本道的可借闰关系已尽数探明。' };
      return this.learnDaoRelation(key, via);
    },

    /**
     * V3.19（T5）：真君指点渠道（须关系门槛；人情消耗由调用方结算）。
     * 铁律 10：写入 `MEMORY_FLAGS.taught_relation`，并以「同一位真君不再重复指点」作为**消费端**
     * （登记 → 写入 → 消费 三者成对，不留孤立旗标）。
     */
    guideDaoRelationByZhiren(npcId: string, npcName: string, rel: number): { ok: boolean; msg: string } {
      if (rel < KNOWLEDGE_CHANNELS.zhiren.relReq) {
        return { ok: false, msg: `${npcName}与你还不到说这个的交情（需好感 ${KNOWLEDGE_CHANNELS.zhiren.relReq}）。` };
      }
      if (npcId && hasMemory(npcId, 'taught_relation')) {
        return { ok: false, msg: `${npcName}已与你说过道途关系之事，再问他也只是笑而不答。` };
      }
      const r = this.revealDaoRelation(`${npcName}指点`);
      if (r.ok && npcId) remember(npcId, 'taught_relation');
      return r;
    },

    /**
     * V3.18（T3）：自行推撰求金法（原著「量身定做」的玩家复现）。
     * 门槛：道行 ≥2000 + 道慧 ≥3；产出 `zizhuan`（真法，fit 0.65，已鉴定）。
     */
    selfWriteQiuJinMethod(): { ok: boolean; msg: string } {
      if (this.daoxing < 2000 || this.daohui < 3) {
        return { ok: false, msg: `推撰求金法须道行 ≥2000 且道慧 ≥3（现道行 ${this.daoxing} / 道慧 ${this.daohui}）。` };
      }
      if (this.qiujinMethod?.id === 'zizhuan') return { ok: false, msg: '你已撰成一篇。' };
      this.qiujinMethod = { id: 'zizhuan', identified: true };
      this.addLog('【得法】闭关五载，你把五门神通的来路逐条推演归一，撰成一篇只合自己的求金法。', 'cultivate');
      return { ok: true, msg: '自撰求金法已成（匹配度 65%）。' };
    },

    /**
     * V3.17（T7）：参紫破槛 +1 层（**软卡关**，用户裁决 2026-09-23）。
     * 渠道：破槛丹 / 灵地参悟（场景动作）/ 后续真君指点与机缘事件。
     * 幂等由调用方保证（丹药消耗、场景 action 有 AP 成本）；此处只做上限截断。
     */
    gainCanziEase(source: string): boolean {
      if (this.realm !== 9 || this.minor < 2) return false;
      const cur = this.canziEase ?? 0;
      if (cur >= 3) return false;
      this.canziEase = cur + 1;
      this.addLog(`【参紫仙槛】升阳府复稳一分（${source}）——破槛 ${this.canziEase}/3，修炼效率回升。`, 'cultivate');
      return true;
    },

    /** 装备法器（背包路径：校验境界 → 扣背包 → 上槽 → 旧器回囊） */
    equipFaqi(itemId: string, opts?: { ignoreRealm?: boolean }): { ok: boolean; msg: string } {
      const it = getItem(itemId);
      if (!it || it.category !== 'faqi') return { ok: false, msg: '此物不可佩为法器。' };
      if (!this.inventory.some(i => i.itemId === itemId)) return { ok: false, msg: `囊中并无${it.name}。` };
      const f = getFaqiFull(itemId);
      const req = f?.realmReq ?? it.realm ?? 0;
      if (!opts?.ignoreRealm && req > this.realm) {
        return { ok: false, msg: `${it.name}需${realmOf(req).name}境方可佩用（你当前${realmOf(this.realm).name}）——强行驱使恐遭反噬。` };
      }
      const old = this.equipment.weapon;
      if (old === itemId) return { ok: false, msg: `${it.name}已在手。` };
      if (!this.removeItem(itemId, 1)) return { ok: false, msg: `囊中并无${it.name}。` };
      if (old) this.addItem(old, 1);
      this.equipment.weapon = itemId;
      const fb = faqiBonusOf(itemId);
      const msg = old
        ? `换下${getItemName(old)}，${it.name}在手（攻 ${fb.attack}／术 ${Math.round(fb.spell * 100)}%）。`
        : `${it.name}在手（攻 ${fb.attack}／术 ${Math.round(fb.spell * 100)}%）。`;
      this.addLog(msg, 'system');
      return { ok: true, msg };
    },

    /** 卸下装备（武器/护甲通用），回到背包 */
    unequipFaqi(slot: 'weapon' | 'armor' = 'weapon'): { ok: boolean; msg: string } {
      const id = this.equipment[slot];
      if (!id) return { ok: false, msg: slot === 'weapon' ? '手中并无兵器。' : '身上并无护甲。' };
      this.equipment[slot] = undefined;
      this.addItem(id, 1);
      return { ok: true, msg: `已卸下${getItemName(id)}，收入囊中。` };
    },

    /** 研读神通玉简（消耗一枚，修成对应神通） */
    readShentongJade(itemId: string): { ok: boolean; msg: string } {
      const it = getItem(itemId);
      if (!it || it.category !== 'gongfa') return { ok: false, msg: '此物并非神通玉简。' };
      const st = shentongOfGongfaItem(itemId);
      if (!st) return { ok: false, msg: `${it.name}：${it.desc}` };
      if (this.shentong.includes(st.id)) return { ok: false, msg: `《${st.name}》已修成，无需再读。` };
      if (!this.removeItem(itemId, 1)) return { ok: false, msg: `囊中并无${it.name}。` };
      const learned = this.learnShentong(st.id);
      if (!learned) {
        // 道途相冲等：玉简不该白白折损，退还原物
        this.addItem(itemId, 1);
        return { ok: false, msg: this.log[0]?.text || `《${st.name}》与你本道相冲，玉简未损。` };
      }
      return { ok: true, msg: `研读《${st.name}》玉简，${st.desc}\n\n紫府神通 ${this.shentong.length}/5。` };
    },

    /**
     * 以仙鉴碎片修复裂痕。
     * V3.8 bugfix：碎片此前有**两套表示**——`inventory` 里的 xuanjian_frag（任务奖励/场景产出发到这里）
     * 与 `mirrorFrags` 计数（修复唯一读取处）互不相通 ⇒ 靠任务与探索攒碎片永远修不了玄鉴。
     * 现统一：优先消耗囊中碎片，其次消耗旧档/修改器设置的 mirrorFrags 计数。
     */
    repairMirror(): { ok: boolean; msg: string } {
      if (this.mirrorCracks >= 7) return { ok: false, msg: '玄鉴已重光，无需再补。' };
      if (this.inventory.some(i => i.itemId === 'xuanjian_frag')) {
        if (!this.removeItem('xuanjian_frag', 1)) return { ok: false, msg: '囊中并无仙鉴碎片。' };
        this._repairCrack();
        return { ok: true, msg: `以仙鉴碎片补上一道裂痕（${this.mirrorCracks}/7）。` };
      }
      if (this.mirrorFrags >= 1) {
        this.mirrorFrags--;
        this._repairCrack();
        return { ok: true, msg: `以镜中残片补上一道裂痕（${this.mirrorCracks}/7）。` };
      }
      return { ok: false, msg: '囊中并无仙鉴碎片——须寻得镜身残片方可补全。' };
    },

    setNPCRelation(npcId: string, value: number) {
      this.npcRelations[npcId] = Math.max(0, Math.min(100, value));
      // V3.16（NPC-18a）：生死之交名录 ≤5 —— 写入侧统一裁剪，避免"名单无限长"
      this.enforceIntimateCap();
    },
    /**
     * V3.16（NPC-18a）：生死之交（≥96）名录上限（GDD-10 §4.2）。
     *
     * 超出时裁掉**最先达到该档位者**（`intimateOrder` 序号最小者）至 95——
     * "最旧者回落"而非"最低者回落"：一起出生入死过的交情，不该因为数值差 1 点就被取消。
     * @returns 被裁者的 npcId 清单（供调用方反馈）
     */
    enforceIntimateCap(): string[] {
      const order: Record<string, number> = this.intimateOrder || (this.intimateOrder = {});
      let seq = this.intimateSeq ?? 0;
      const rel = this.npcRelations;
      // ① 新晋者登记（先到先得）
      for (const id in rel) {
        if (rel[id] >= INTIMATE_MIN && order[id] === undefined) {
          order[id] = ++seq;
        }
      }
      this.intimateSeq = seq;
      // ② 已跌出档位者除名（名额释放）
      for (const id in order) {
        if ((rel[id] || 0) < INTIMATE_MIN) delete order[id];
      }
      const ids = Object.keys(order);
      if (ids.length <= INTIMATE_MAX) return [];
      ids.sort((a, b) => order[a] - order[b]);
      const demoted = ids.slice(0, ids.length - INTIMATE_MAX);
      for (const id of demoted) {
        rel[id] = INTIMATE_DEMOTE_TO;
        delete order[id];
      }
      const names = demoted.map(id => getNPC(id)?.name || id).join('、');
      this.addLog(`【交情有限】朱砂之谊不可滥许——${names}退居亲密。`, 'social');
      return demoted;
    },
    adjustNPCRelation(npcId: string, delta: number) {
      const cur = this.npcRelations[npcId] || 50;
      this.setNPCRelation(npcId, cur + delta);
    },
    getNPCRelation(npcId: string): number {
      return this.npcRelations[npcId] || 50;
    },

    /** 修成一道裂痕（不处理碎片来源，供 restoreMirrorCrack / 背包 repairMirror 复用） */
    _repairCrack(): boolean {
      if (this.mirrorCracks >= 7) return false;
      this.mirrorCracks++;
      this.addLog(`修复玄鉴裂痕！已修复 ${this.mirrorCracks}/7 道。`, 'event');
      notifyQuest('mirror_restore');
      return true;
    },

    restoreMirrorCrack(): boolean {
      if (this.mirrorFrags < 1) {
        this.addLog('仙鉴碎片不足。', 'system');
        return false;
      }
      if (this.mirrorCracks >= 7) {
        this.addLog('玄鉴已重光。', 'system');
        return false;
      }
      this.mirrorFrags--;
      this._repairCrack();
      return true;
    },

    completeQuest(questId: string) {
      if (!this.completedQuests.includes(questId)) {
        this.completedQuests.push(questId);
      }
      this.activeQuest = null;
    },
  },
});
