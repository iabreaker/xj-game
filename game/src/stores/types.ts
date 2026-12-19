/**
 * types.ts — 共享类型定义
 */
import type { FactionId, LegacyFactionId } from '@/data/faction-config';
import type { NPCRuntime } from '@/engine/npc_ai';
import type { NPC } from '@/data/npcs';
import type { CombatPreview } from '@/engine/npc_combat';

/**
 * V3.13（NPC-26）：单个 NPC 的记忆条目。
 * 只记"可被消费的事实"——不记流水账。写入者与消费者须成对存在（见 engine/npc_memory.ts）。
 */
export interface NpcMemoryEntry {
  /** 交互旗标：gifted / sparred / talked / consulted / quested / killed … */
  flags: string[];
  /** 最近一次交互年份（0 = 从未交互） */
  lastYear: number;
  /** 各交互累计次数（gift / spar / talk / consult / quest / trade） */
  counts?: Record<string, number>;
  /**
   * V3.14（NPC-18b）：本季交互计数 `{ [kind]: { stamp, n } }`。
   * `stamp = 年×4+季`，跨季自然失效（不需要定时清零）。
   */
  seasonUses?: Record<string, { stamp: number; n: number }>;
}

export interface PlayerState {
  wangyue?: import('../engine/wangyue').Prologue;
  id: string;
  name: string;
  birth: string;           // 出身（嫡系/旁系/拾镜人后裔）
  faction?: FactionId | LegacyFactionId;  // 势力线（V3.5：望月李氏/清池宗/赤礁岛三选一；紫烟门·萧氏为已下线旧档值）
  daoHao?: string;         // 道号（V2.4：紫府授号后获得，总纲§6）
  dead?: boolean;          // 身陨（V2.4：求金失败等，总纲§7.3）
  deathReason?: string;    // 身陨原因
  realm: number;            // 大境level
  minor: number;            // 小境
  xw: number;               // 当前大境修为值
  daoxing: number;          // 道行
  dao?: string;             // 道统ID
  daoPath: 'zijin' | 'fuqi'; // 道途
  talent: number;           // 白毫 0-4
  daohui: number;           // 道慧 1-4
  traits?: { name: string; desc: string; quality: string }[];  // V3.1（4.8）：出生命格词条
  mingshu?: string;         // 命数
  zhong?: boolean;          // 是否受符种
  spells: string[];         // 已学术法ID
  shentong: string[];       // 已修神通ID
  gongfa?: string;          // 主修功法ID（V2.7 功法体系）
  gongfaLearned: string[];  // 已学功法（V2.7）
  retreatProgress?: { key: string; remaining: number }; // 被事件打断的采气或闭关
  zhujiPlan?: string;
  caiqiPlan?: string;       // 已选采气地点，尚未扣费或结算
  caiqi?: boolean;          // 已采气定基（胎息→练气前置，V2.7）
  mingshuDao?: string;      // 命数所属道途（采气时掷定）
  suiyuanUsed?: boolean;    // 已服遂元丹（练气→筑基前置，V2.7）
  xianji?: string;          // 仙基名（筑基铸成，如「浩瀚海」，V2.7）
  xianjiSt?: string;        // 仙基对应神通ID（紫府时化为第一道神通）
  goldType?: '正位' | '余位' | '闰位';  // V3.1：求金所登席位（果位/余位/闰位，需求4.6）
  goldAnchorDao?: string;   // V3.1：闰位锚定外道（借道显闰）
  /**
   * V3.17（T7）：参紫破槛进度（0..3）。
   * 紫府证第三道神通后冲第四道起，修炼效率按 `engine/cultivation.ts CANZI.PENALTY` 折算；
   * 每集齐一层破槛条件（丹药/灵地参悟/真君指点/机缘）+1，至 3 层近乎恢复常速。
   */
  canziEase?: number;
  /**
   * V3.18（T3）：所持求金法（紫府→金丹的「法」）。
   * `identified=false` 时成功率按半值计且面板红字警示——用户裁决「均给鉴别手段」，
   * 但**未鉴别不等于必死**：玩家仍可赌（代价可见）。
   */
  qiujinMethod?: { id: string; identified: boolean };
  /**
   * V3.19（T10）：仙功——紫府后期~金丹期的高层货币。
   * 分层口径：灵石买物 / 月华养修 / **仙功买「道」**（知识、求金法、指点、情报）。
   * 产出：祀妖献祭、金丹岁贡、大事件军功。
   */
  xiangong?: number;
  /**
   * V3.19（T5）：已探明的道途关系，元素为有序对 `'本道::外道'`（如 `'lushui::pinshui'`）。
   * 未知关系在 UI 与判定辅助中**一律不可见**（引擎判定照常工作，防"不明不白被毒死"）。
   */
  daoKnowledge?: string[];
  /**
   * V3.19（T6）：果位交涉结果（按道途记账）。
   * `befriend` = 果主允诺不干涉（求余/闰时 +0.05，且不再触发压制）；
   * `pressure` = 借势压人（可求，但果主结怨——年度压制事件随之而来）。
   */
  seatPact?: Record<string, 'befriend' | 'pressure' | 'leverage'>;
  /**
   * V3.21（T11）：道胎「此生唯一」与「终身止步」。
   * 旧档无此字段 ⇒ 视为未发起（可 `?`，铁律 1 的旧档兼容）。
   */
  daotaiAttempted?: boolean;
  /** 道胎失败（金性崩）后为 true：面板永驻灰字「道胎之门已闭」，不可再试 */
  daotaiFailed?: boolean;
  zifuLingwu?: boolean;     // 已备紫府引（灵物/宝丹，筑基→紫府第一步，V2.7）
  tuiju?: boolean;          // 已推举仙基（第二步）
  kanpo?: boolean;          // 已勘破蒙昧（第三步）
  equipment: { weapon?: string; armor?: string };
  inventory: InventoryItem[];
  location: string;          // 当前场景ID
  age: number;               // 年龄
  year: number;              // 游戏年
  ap: number;                // 行动力
  maxAp: number;             // 行动力上限（V2.5：时间演进定量恢复，每日+1）
  yuehua: number;            // 月华
  lingshi: number;           // 灵石
  taiyinXuanGuang: number;   // 太阴玄光
  reputation: number;        // 声望
  completedQuests: string[];
  activeQuest: string | null;
  questProgress: Record<string, number>;  // V2.6：进行中任务→当前步骤索引（任务系统闭环，随存档序列化）
  npcRelations: Record<string, number>;  // NPC好感度
  mirrorFrags: number;       // 仙鉴碎片
  mirrorCracks: number;      // 已修复裂痕数
  log: LogEntry[];           // 玄鉴纪事（事件记录）
  factionRuntimes?: Record<string, { goodwill: number; alliance: boolean; tradeRoute: boolean; marriage: boolean; treasureCount: number }>;  // V3.0：势力外交运行时（云存档携带）
  /** V3.6：已触发的世界大事件 ID（幂等，防中断路径与年度路径重复触发） */
  worldDeclsFired?: string[];
  /** V3.6：世界旗标（关键事件交互后果，供后续事件/支线作前置） */
  worldFlags?: Record<string, boolean | number>;
  /**
   * V3.23（阶段 B / 1.4）：事件规则留痕 `ruleId → { year, count }`。
   *
   * 这是条件化事件池**冷却（`cooldownYears`）与一次性（`once`）的唯一依据**——
   * 不写留痕，冷却与一次性就永不生效（典型"配而不用"）。**必须在 `INITIAL_PLAYER` 显式声明**（铁律 1），
   * 否则不进 `$state`、被存档打包静默丢弃，读档后冷却全部复位。
   */
  eventRuleLog?: Record<string, { year: number; count: number }>;
  /** V3.7：世界大事件的**处置记录**（当世大势「已至」事件的操作留痕） */
  worldDeclChoices?: Record<string, { year: number; optionId: string; text: string; result: string }>;
  /** V3.9：推演期静默日志——琐碎记录不入玄鉴纪事（改走右上角事件流），避免长程推演刷屏与重绘 */
  quiet?: boolean;
  /** V3.9：推演期间自动修炼（默认开，可在顶栏关闭） */
  autoCultivateOn?: boolean;
  /**
   * V3.12（NPC-35）：道伤——反噬/走火入魔后留下，可作后续事件与丹药的前置。
   * 新字段一律可选，兼容 XJ1. 旧档。
   */
  daoScar?: boolean;
  /**
   * V3.25（TASK-11 阶段 C / 1.5）：**伤势数据化**。
   * 此前「受伤」只有 `daoScar` 一个布尔标记、战斗 HP 出战斗即丢 ⇒ 无等级、无恢复链路。
   * 等级 0..3（无/轻伤/重伤/道伤）；`since` 为受伤历法年（用于展示与自然恢复）。
   * 旧档无此字段 ⇒ 视为无伤（`?` + `importSaveCode` 兜底）。
   */
  injury?: { level: number; since: number; cause: string };
  /** V3.25：**剩余寿元预警**已提示到的年龄（防同一年反复刷屏；`life` 由境界派生不可写） */
  lifeWarnedAt?: number;
  /**
   * V3.10（NPC-01）：NPC 运行时快照——随云存档携带。
   * 此前 NPC 运行时只存在于 `engine/npc_ai.ts` 的模块级注册表，导出/恢复存档会让整个 NPC 世界
   * （境界/年龄/生死/婚育/道号/本命上限）清零或与新年份错位。
   * **纪律**：此字段只在「存档导出/恢复」两个时点读写，运行期不参与推演，避免与注册表双写冲突。
   */
  npcRuntimes?: Record<string, NPCRuntime>;
  /** V3.10（NPC-01）：动态 NPC 静态定义（婚育新生等）——不随之入档则读档后 getNPC('child_*') 为 undefined */
  dynamicNPCs?: NPC[];
  /**
   * V3.13（NPC-26）：NPC 记忆账本——"他记得你做过什么"。
   * 交互入口写旗标/计数，对话问候与选项门槛消费之；随云存档携带。
   */
  npcMemory?: Record<string, NpcMemoryEntry>;
  /** V3.15（NPC-15）：NPC↔NPC 非对称关系矩阵；a::b 与 b::a 分开记录。 */
  npcBonds?: Record<string, { value: number; kind: '师徒' | '仇敌' | '道侣' | '同盟' | '同门'; year: number }>;
  /**
   * V3.16（NPC-18a）：生死之交（≥96）名录的入选顺序（`npcId → 递增序号`）。
   * 超出 5 人时裁掉序号最小者（最先达到该档位者）至 95。**须在 INITIAL_PLAYER 声明**。
   */
  intimateOrder?: Record<string, number>;
  /** V3.16（NPC-18a）：名录序号发号器（单调递增，随档携带） */
  intimateSeq?: number;
  /** V3.16（NPC-18a）：上次年度好感漂移的年份（同年幂等，防重复衰减） */
  relationDriftYear?: number;
  /**
   * V3.16（NPC-32）：死亡继承重定向表（`死者 id → 继任者 id`）。
   * 任务目标 / 场景落位一律经 `engine/succession.ts` 的 `resolveNpcTarget()` 解析此表，
   * 否则原著人物一死，指向他的任务步骤就永久卡死（死链任务）。**须在 INITIAL_PLAYER 声明**。
   */
  npcSuccessor?: Record<string, string>;
  /**
   * V3.16（NPC-31）：NPC 委托的**未接清单**（`npcId → 委托内容`）。
   * 每季发布、接取即摘除；对话里的「【委托】…」选项据此出现。
   */
  commissionOffers?: Record<string, {
    npcId: string; kind: 'T1' | 'T3' | 'T5';
    target: string; count?: number; name: string; desc: string;
    year: number; season: number;
  }>;
  /** V3.16（NPC-31）：发布冷却留痕（`npcId → 最近发布年`） */
  commissionLog?: Record<string, number>;
  /**
   * V3.16（NPC-31）：**人情账本**（T5）——`npcId → { 记下年份, 是否已兑现 }`。
   * 亲密者（好感 81+）才认账；兑现过即作废，不可反复讨要。
   */
  favorTokens?: Record<string, { year: number; used: boolean }>;
}

export interface InventoryItem {
  itemId: string;
  count: number;
}

export interface LogEntry {
  year: number;
  text: string;
  /** V3.6：玄鉴纪事按 type 着色（main 主线抉择 / world 世界大势 / death 生死簿 / breakthrough 破境） */
  type: 'cultivate' | 'combat' | 'quest' | 'event' | 'system' | 'social'
      | 'main' | 'world' | 'death' | 'breakthrough';
}

export interface CombatState {
  inCombat: boolean;
  enemyId?: string;
  enemyName?: string;
  enemyRealm?: number;
  enemyDao?: string;
  enemyHp: number;
  enemyMaxHp: number;
  enemySpells: string[];
  /** V3.11（NPC-20）：敌方辅助技（护盾/治疗）——仅收录**已实现真实效果**者，不再白扔一回合 */
  enemySupports?: string[];
  /** V3.11（NPC-20）：敌方护盾池（玩家伤害先扣此池） */
  enemyShield?: number;
  /** V3.11（NPC-21）：敌方随身法器加成快照（开局固定，供 UI/结算展示） */
  enemyFaqi?: { attack: number; defense: number; spell: number; name?: string };
  playerHp: number;
  playerMaxHp: number;
  playerMp: number;
  playerMaxMp: number;
  turn: number;
  spellCooldowns: Record<string, number>;
  log: string[];
  /** V3.10（NPC-23）：切磋的收束态 `spar_win`/`spar_lose` 与致死战的 `win`/`lose` 区分——切磋永不致死、不掉传承 */
  result?: 'win' | 'lose' | 'flee' | 'spar_win' | 'spar_lose';
  firstBattle?: boolean;  // V3.4（T-014）：首战标记（强制手动教学）
  /** V3.10（NPC-23）：战斗模式——hostile 致死战（默认）/ spar 点到即止的切磋 */
  mode?: 'hostile' | 'spar';
  /** V3.10（NPC-23）：切磋回合上限（超出按未败者收束，避免高境双方久拖不决） */
  sparLimit?: number;
  /** V3.15（NPC-22）：战斗开始时生成的境界压制与 TTK 预览快照 */
  preview?: CombatPreview;
}

export interface DialogueState {
  active: boolean;
  npcId?: string;
  npcName?: string;
  npcPortrait?: string;
  lines: DialogueLine[];
  options: DialogueOption[];
  context?: string;
}

export interface DialogueLine {
  speaker: 'npc' | 'player' | 'system';
  text: string;
}

export interface DialogueOption {
  id: string;
  text: string;
  action?: string;
  next?: string;
  /**
   * V3.10（NPC-07）：选项门槛——不满足时前端灰显并给出 hint（GDD-10 §4.1「不满足的选项显示为灰色 + hint」）。
   * 判定口径由 engine/dialogue.ts 的 `resolveOptionGate()` 统一给出，避免各调用点各写一套。
   */
  requires?: { rel?: number; realm?: number; flags?: string[] };
  /** 门槛提示文案（如「需好感 81（当前 62）」） */
  hint?: string;
  /** 是否已达门槛（false 表示灰显；点击仍返回 hint，不得静默） */
  disabled?: boolean;
}
