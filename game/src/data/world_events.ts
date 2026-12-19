/**
 * world_events.ts — 世界事件声明体系（V3.6，按 GDD-09 §2.2 / §4.2 / §9.1 落地）
 * 来源：xjhumanTable/history/history.json（世界观历史时间线15条）
 *      + 玄鉴模拟器「原著大事」（落霞为山/龙属肇生/渊照空证/阴司索命等）
 *      + human.json 世系表（玄鉴纪年 XJ 锚点）
 *
 * 三类：
 *   1. 历史图鉴（HISTORY_TIMELINE）：太虚/古时/太元 三大时代背景 —— 见「玄鉴纪事·太古前尘」
 *   2. 大事件声明（WORLD_EVENTS_DECL）：按 XJ 年一次性触发，写入纪事并影响世界
 *   3. 关键事件交互项（choices）：danger/warn 事件给玩家 2-3 个选项；
 *      playerWindow 到期强制结算——玩家缺席走 onAbsent，家族永久损失（GDD-09 §4.2）
 */

export type Severity = 'info' | 'good' | 'warn' | 'danger';

export interface HistoryEra {
  era: string;           // 时代：太虚/古时/太元/当代
  name: string;          // 时代名
  span: string;          // 时间跨度（相对游戏纪年）
  desc: string;
}

export interface HistoryEvent {
  era: string;
  title: string;
  desc: string;
  chapter?: string;      // 原著章节
}

/** 选项后果（结构化写回，GDD-09 §4.2 impacts） */
export interface EventEffect {
  reputation?: number;
  lingshi?: number;
  yuehua?: number;
  daoxing?: number;
  /** 消耗寿元（P2「命是货币」） */
  lifespan?: number;
  npcGoodwill?: { npc: string; delta: number }[];
  factionGoodwill?: { faction: string; delta: number };
  /** 世界旗标（后续事件/支线前置） */
  flag?: string;
  /** V3.21：一次写入多个世界旗标（用于既给主旗标又给附属旗标，如「陆江仙欠你一情」） */
  extraFlags?: string[];
  /**
   * V3.21：玄鉴**已修复**裂痕 +N（口径见 `types.ts`：`mirrorCracks` = 已修复数 0..7）。
   * 用于兑现「玄鉴裂痕 −1」这类承诺——注意方向：**修好一道 = 已修复 +1**。
   */
  mirrorCracks?: number;
  /**
   * V3.22（P0-④）：为某 NPC 争得**延后年数**（原著 `process` 档配角：可延后、不可取消）。
   * 写入数值旗标 `delay_death_<npcId>`——消费端 `npc_ai.applyScriptedDeath()` 按
   * `year < deathYear + delay` 放行，并把死因标为「原著命数（已延后）」。
   * ⚠ 必须是**数值**（读取端 `typeof v === 'number'` 才认）；此处取**只增不减**（不得取消命数）。
   */
  delayDeath?: { npcId: string; years: number };
  /**
   * V3.25（TASK-11 阶段 C / 1.5）：施加**伤势**（0..3：无/轻伤/重伤/道伤）。
   * 第三处伤势来源（前两处：斗法败北 / 破境反噬）——如阴司追索、因果反噬。
   * 取更重者、不被轻伤稀释；等级表与效果见 `engine/injury.ts`。
   */
  injury?: number;
  /** 该选项导致的 NPC 死亡（原著硬死亡不可改，见 GDD-09 附录 B） */
  npcDeath?: string[];
  /** 家族人口永久损失 */
  clanLoss?: number;
  /** 结果文案（写入纪事） */
  note?: string;
  /**
   * V3.20（T9）·灵氛转象：改写某场景的意象（原著「石塘一年半载转【甲乙形】」）。
   * `tags` 必须取自 `dao_imagery.ts IMAGERY_TAGS`；`untilYear` 到期后自动回落固有意象。
   */
  sceneImagery?: { sceneId: string; tags: string[]; untilYear: number };
}

/** 前端交互项：关键事件必须给玩家的选择 */
export interface EventChoice {
  id: string;
  text: string;
  consequence: string;   // 后果预告（选项副标题）
  effect?: EventEffect;
}

/** 玩家介入窗口（GDD-09 §4.2：到期强制结算，缺席更惨） */
export interface PlayerWindow {
  openYear: number;
  closeYear: number;
  onAttend: string;      // 玩家在场分支文案
  onAbsent: string;      // 玩家缺席分支文案（更差）
  cost?: { lifespan?: number; action?: string };
}

export interface WorldEventDecl {
  id: string;
  year: number;          // 触发年份（玄鉴纪年）
  chapter?: string;      // 原著章号（P1 可回查）
  title: string;         // 事件声明标题
  desc: string;          // 声明文案（古风）
  severity: Severity;
  tag?: '主线' | '世界' | '家族' | '江湖';
  impacts: string[];     // 影响声明（条目化，展示用）
  /** 关键事件：前端交互项（有则强制弹窗，不 autoResolve） */
  choices?: EventChoice[];
  playerWindow?: PlayerWindow;
  factionChange?: { name: string; goodwill: number };  // 势力关系变化（描述用）
}

/** 时代纪年（游戏 year1 ≈ 太元之后·李家早期） */
export const ERAS: HistoryEra[] = [
  { era: '太虚', name: '太虚', span: '上古', desc: '青玄道主遍历诸道设坛讲法，传道天下，创立青玄道统。陆江仙赠仙鉴碎片，望月李氏由此肇始。' },
  { era: '古时', name: '古时', span: '近古之前', desc: '青玄道主消失后诸道争夺，五帝治世；群仙并起，青松观、紫烟门等宗门建立。' },
  { era: '太元', name: '太元', span: '近古', desc: '太元真君崛起统一天下道统，飞升后道统再度分裂，诸道并起争夺气运。' },
  { era: '当代', name: '当代', span: '第1年起', desc: '望月李家八世李木田当政，黎泾村一隅，你于第1年踏入仙途。' },
];

/** 世界观历史图鉴（history.json 15条，太虚/古时/太元） */
export const HISTORY_TIMELINE: HistoryEvent[] = [
  { era: '太虚', title: '太古开天', desc: '太古之时天地初开，万物初始。有古神、异兽、神兽、凶兽，天地蒙昧，古神繁衍，盘古开天。', chapter: '431' },
  { era: '太虚', title: '青玄传道', desc: '青玄道主遍历诸道，设坛讲法，当世仙人渐多，被尊为诸道之祖。天下大势，分久必合。', chapter: '637' },
  { era: '太虚', title: '陆江仙传道', desc: '陆江仙游历天下，见生灵涂炭，乃传道天下。青玄道主创立青玄道统。', chapter: '451' },
  { era: '太虚', title: '青玄立道', desc: '青玄道主立下大道，收徒立五脉，以身合道化为天地。青玄道统由五脉共同执掌。', chapter: '412' },
  { era: '太虚', title: '三玄之乱', desc: '三玄（太玄、太清、太素）之乱致天地大乱，青玄道主平息三玄之乱，重修天道。', chapter: '421' },
  { era: '太虚', title: '仙鉴赐李', desc: '青玄道主发现仙鉴碎片，赐予李江群。李江群创立望月李氏。青玄道主遗言：仙鉴合一，天地清明。', chapter: '477' },
  { era: '太虚', title: '青玄圣女', desc: '青玄道主之女青玄圣女降世，与李江群结为道侣。青玄道主赐下仙鉴碎片镇压天下气运。', chapter: '699' },
  { era: '太虚', title: '道主更迭', desc: '青玄道主更迭：第二代姜述、第三代太元、第四代木易、第五代太一。', chapter: '815' },
  { era: '太虚', title: '青玄消失', desc: '青玄道主消失，青玄道统分裂，三玄各自为政，天下大乱。望月李氏隐世不出。', chapter: '601' },
  { era: '古时', title: '五帝治世', desc: '青玄道主消失后诸道争夺天下，五帝治世：青帝、赤帝、黄帝、白帝、黑帝。', chapter: '645' },
  { era: '古时', title: '群仙并起', desc: '古时群仙并起，有大神通者移山填海。青松观、望月李氏、紫烟门等仙道宗门相继建立。', chapter: '458' },
  { era: '太元', title: '太元崛起', desc: '太元真君崛起，建立太元道统，与诸道争锋，统一天下道统，成为天下正统。', chapter: '619' },
  { era: '太元', title: '太元飞升', desc: '太元真君飞升，太元道统分裂，天下再次陷入混乱，诸道并起争夺气运。', chapter: '456' },
];

/**
 * 大事件声明（按 XJ 年一次性触发）
 * 触发顺序对应原著时间线（原点：XJ1 眉尺河捞镜）。
 * severity 即调度参数（GDD-09 §2.3）：danger = 强制弹窗 + 缺席自动结算。
 */
export const WORLD_EVENTS_DECL: WorldEventDecl[] = [
  // ===== 早期：青池宗血食 → 李家入越国仙宗体系 =====
  {
    id: 'we_1', year: 3, chapter: '82前', tag: '家族', title: '青池宗血食之压', severity: 'danger',
    desc: '青池宗掌权真人迟尉坐镇，视望月李家为血食，岁贡盘剥日重。黎泾村灵田所出，大半入了青池宗府库。',
    impacts: ['李家与青池宗关系紧张（迟尉掌权，敌意）', '岁贡灵石压力上升'],
    factionChange: { name: '青池宗', goodwill: -10 },
    playerWindow: {
      openYear: 3, closeYear: 4,
      onAttend: '你随族老赴青池宗辩理，替李家争回三成岁贡',
      onAbsent: '你不在村中，岁贡如数上缴，族中米粮见了底',
    },
    choices: [
      { id: 'argue', text: '随族老赴青池宗辩理', consequence: '声望+3 · 青池宗好感+2', effect: { reputation: 3, factionGoodwill: { faction: '青池宗', delta: 2 }, flag: 'we1_argue', note: '你站在青池宗山门前据理力争。虽未全免，族中米粮总算缓了一口气。' } },
      { id: 'endure', text: '忍下这一季岁贡', consequence: '灵石−20 · 家族安稳', effect: { lingshi: -20, note: '岁贡如数上缴。你把这口气咽下去，记在账上。' } },
      { id: 'fold', text: '以月华折抵岁贡', consequence: '月华−30 · 青池宗好感+3', effect: { yuehua: -30, factionGoodwill: { faction: '青池宗', delta: 3 }, flag: 'we1_folded', note: '你以月华折抵。青池宗收下这份「诚意」，一时相安。' } },
    ],
  },
  {
    id: 'we_2', year: 8, chapter: '20', tag: '世界', title: '龙属肇生', severity: 'warn',
    desc: '昔有真螭吞羽蛇，继而以合水夺渌，水德与异血相激，爆出九子散衍鳞脉。今沧溟龙气复动，三支龙脉（真螭/羽蛇/玄蛟）同时显踪。',
    impacts: ['龙属单列入高位格局', '东海蛟宫势力抬头', '水德修士或受龙属血脉牵动'],
    choices: [
      { id: 'record', text: '记下此事，静观其变', consequence: '无变化', effect: { flag: 'dragon_seen', note: '你把这三支龙脉记在心里——水德之局，日后必有一场大乱。' } },
      { id: 'seek', text: '托散修打听龙属下落', consequence: '灵石−15 · 得情报', effect: { lingshi: -15, note: '散修带回一卷残图：真螭旧宫在东海之下。' } },
    ],
  },
  {
    id: 'we_3', year: 12, chapter: '82后', tag: '世界', title: '青池宗权柄更迭', severity: 'good',
    desc: '青池宗内部生变，司元礼一脉渐起，迟尉之权动摇。望月湖与青池宗的关系由血食压迫转向分化缓和。',
    impacts: ['迟尉失势，司元礼掌权', '李家与青池宗关系缓和', '血食岁贡得以喘息'],
    factionChange: { name: '青池宗', goodwill: 15 },
    choices: [
      { id: 'greet', text: '备礼贺司元礼一脉', consequence: '灵石−30 · 青池宗好感+4', effect: { lingshi: -30, factionGoodwill: { faction: '青池宗', delta: 4 }, flag: 'siyuanli_friendly', note: '礼单递进青穗峰。青池宗的新贵记住了望月李家的名字。' } },
      { id: 'quiet', text: '不涉宗门内斗', consequence: '无变化', effect: { note: '你按下心思。宗门换谁掌权，李家终究要自己立住。' } },
    ],
  },
  // ===== 第三篇：征讨山越（GDD-09 §5）=====
  {
    id: 'we_18', year: 18, chapter: '81-90', tag: '家族', title: '伽泥奚东进·黎泾山危机', severity: 'danger',
    desc: '北麓山越霸主伽泥奚东进，黎泾山外围村落接连被焚。李玄岭、李景恬带着幼子逃入山中，火光映红了半片天。',
    impacts: ['黎泾山外围村落失守', '家族人口损失（缺席则更重）', '李玄岭、李景恬记入生死簿'],
    factionChange: { name: '望月湖·李家', goodwill: 0 },
    playerWindow: {
      openYear: 18, closeYear: 19,
      onAttend: '你断后掩护族人退入祠堂，李家只失了外围田产',
      onAbsent: '你不在山中，李玄岭带着妇孺硬闯火线，族人折损甚众',
      cost: { lifespan: 2, action: '中断闭关' },
    },
    choices: [
      { id: 'rear', text: '断后掩护族人', consequence: '寿元−2 · 声望+5 · 损失最轻', effect: { lifespan: 2, reputation: 5, flag: 'we18_rear', note: '你在山道口挡住追兵，血染衣襟。族人一个没少地退进了祠堂。' } },
      { id: 'escort', text: '护送妇孺入祠堂', consequence: '声望+3 · 家族损失中等', effect: { reputation: 3, clanLoss: 4, npcGoodwill: [{ npc: 'li_mutian', delta: 6 }], note: '你护着妇孺先走。外围田产与几户人家没来得及撤出。' } },
      { id: 'absent', text: '闭关中不问外事', consequence: '家族损失惨重 · 声望−5', effect: { clanLoss: 12, reputation: -5, note: '出关那日，黎泾山的方向还在冒烟。' } },
    ],
  },
  {
    id: 'we_18b', year: 19, chapter: '91-120', tag: '家族', title: '伽泥奚身死·大黎山矿脉', severity: 'good',
    desc: '伽泥奚授首，白狐求依附；同年得大黎山矿脉，夺得玄鉴镜面一枚。',
    impacts: ['玄鉴裂痕 −1', '大黎山矿脉岁入+', '山越线收束'],
    factionChange: { name: '望月湖·李家', goodwill: 8 },
  },
  {
    id: 'we_20', year: 20, chapter: '82', tag: '家族', title: '大厦柱折——李木田之死', severity: 'danger',
    desc: '食羊肉粉而逝。八世李木田，从军二十年归来，一刀砍死吃里扒外的管家——撑起李家四十年的那根柱子，倒了。',
    impacts: ['一代谢幕，族务转李通崖', '情感锚点【羊肉粉】', '李家声望短期下挫'],
    playerWindow: {
      openYear: 20, closeYear: 21,
      onAttend: '你守在榻前，接了族长最后一句交代',
      onAbsent: '你没能赶回，只赶上头七的纸钱',
    },
    choices: [
      { id: 'bedside', text: '守在榻前，接族长遗命', consequence: '声望+5 · 李通崖好感+8', effect: { reputation: 5, npcGoodwill: [{ npc: 'li_tongya', delta: 8 }], flag: 'mutian_lastword', note: '族长握住你的手，只说了一句：「李家的刀，不能钝。」' } },
      { id: 'probe', text: '去查那碗羊肉粉的来路', consequence: '道行+5 · 留下一桩悬案', effect: { daoxing: 5, flag: 'mutton_noodle_case', note: '你翻遍了厨房与后山的羊圈，只找到半截被踩碎的碗沿。' } },
      { id: 'absent', text: '赶不回去（缺席）', consequence: '声望−3 · 仅有讣告', effect: { reputation: -3, note: '讣告贴上门楣。那碗羊肉粉，成了李家谁也不愿再提的东西。' } },
    ],
  },
  {
    id: 'we_25', year: 25, chapter: '121-140', tag: '世界', title: '镜面自成一界', severity: 'info',
    desc: '玄鉴镜面自成一界。青穗剑仙、刘长迭、大衍天玄相继现身——你终于意识到，镜中那位器灵并非寻常之物。',
    impacts: ['揭示陆江仙非普通器灵', '镜中世界可探索'],
  },
  {
    id: 'we_30', year: 30, chapter: '180', tag: '家族', title: '李家主动攻打山越', severity: 'warn',
    desc: '守了十六年，李家终于拔刀。李通崖点族中修士直取北麓山越诸部——从守转攻。',
    impacts: ['山越线由守转攻', '家族进入扩张期'],
    choices: [
      { id: 'join', text: '随军北上', consequence: '声望+5 · 道行+3', effect: { reputation: 5, daoxing: 3, flag: 'we30_join', note: '你随军踏过北麓的第一道山脊，看见三座越寨同时起火。' } },
      { id: 'advise', text: '留守献策（粮道与地形）', consequence: '灵石+40 · 声望+2', effect: { lingshi: 40, reputation: 2, note: '你画出的粮道图省下了族中三个月的转运。' } },
      { id: 'stay', text: '留在黎泾村守家', consequence: '无变化', effect: { note: '你留下看家。捷报传来时，村口的石狮子被人擦了三遍。' } },
    ],
  },
  // ===== 第四篇：仙基铸道（GDD-09 §5）=====
  {
    id: 'we_38', year: 38, chapter: '220', tag: '家族', title: '李通崖筑成仙基', severity: 'good',
    desc: '六轮兵解功成，李通崖（62 岁）铸就仙基「浩瀚海」——李家第一个筑基修士，地位自此质变。',
    impacts: ['李家首个筑基', '望月李氏跻身修仙家族'],
    factionChange: { name: '望月湖·李家', goodwill: 10 },
  },
  {
    id: 'we_44', year: 44, chapter: '243', tag: '家族', title: '攻入骅中·郁家覆灭', severity: 'danger',
    desc: '杀郁玉封，破骅中。望月湖东岸的宿敌郁家，在李家二代手里成了地名。',
    impacts: ['望月湖东岸格局重排', '郁家线收束'],
    factionChange: { name: '望月湖·李家', goodwill: 12 },
    playerWindow: {
      openYear: 44, closeYear: 45,
      onAttend: '你随军入骅中，亲眼看着郁家的匾额被取下',
      onAbsent: '你未在场，郁家残余逃入密林，日后仍有余波',
      cost: { action: '中断闭关' },
    },
    choices: [
      { id: 'vanguard', text: '为前锋', consequence: '声望+8 · 郁家残余尽灭', effect: { reputation: 8, flag: 'yu_crushed', note: '你第一个踩上骅中的石阶。郁家的血，从台阶一直淌到井口。' } },
      { id: 'guard', text: '守后路、清点战利', consequence: '灵石+60 · 有余党逃脱', effect: { lingshi: 60, flag: 'yu_leftover', note: '你清点出三箱灵材，也放走了两个钻入地道的郁家子弟。' } },
      { id: 'absent', text: '不入此役', consequence: '声望−3 · 余党成群', effect: { reputation: -3, flag: 'yu_leftover', note: '战报说郁家已灭。三年后，密林郡又冒出一批自称郁氏的人。' } },
    ],
  },
  // ===== 第五篇：神通证道（GDD-09 §5）=====
  {
    id: 'we_51', year: 51, chapter: '302-303', tag: '世界', title: '堇莲摩诃被李通崖阵斩', severity: 'danger',
    desc: '忿怒摩诃显身，九位紫府合围而来。李通崖以阵斩堇莲摩诃——望月李家名震越国，高层棋局自此现形。',
    impacts: ['李家名震越国', '释修体系正式现身', '越国高层棋局拉开'],
    factionChange: { name: '北释·七相', goodwill: -20 },
    playerWindow: {
      openYear: 51, closeYear: 52,
      onAttend: '你在阵中替李通崖挡了一记摩诃神通',
      onAbsent: '你不在阵中，李通崖独力支撑，伤及根本',
      cost: { lifespan: 3 },
    },
    choices: [
      { id: 'shield', text: '入阵，替家主挡神通', consequence: '寿元−3 · 声望+10 · 李通崖好感+12', effect: { lifespan: 3, reputation: 10, npcGoodwill: [{ npc: 'li_tongya', delta: 12 }], flag: 'we51_shield', note: '摩诃光华落下的一瞬，你横身挡在李通崖面前。他看了你一眼：够种。' } },
      { id: 'formation', text: '在阵外补全阵眼', consequence: '道行+8 · 声望+5', effect: { daoxing: 8, reputation: 5, note: '你补上的那三处阵眼，恰好封死了摩诃的退路。' } },
      { id: 'absent', text: '不赴此局', consequence: '声望−5', effect: { reputation: -5, note: '你听说李通崖阵斩摩诃时吐了血。越国的棋局，你连边都没摸到。' } },
    ],
  },
  {
    id: 'we_58', year: 58, chapter: '321', tag: '家族', title: '长鲸月落——李通崖耗尽而亡', severity: 'danger',
    desc: '二代李通崖耗尽而亡，卷一终。越国名存实亡，李家失去了那个把刀举了二十年的人。',
    impacts: ['二代谢幕', '越国名存实亡', '李家进入曦辈时代'],
    playerWindow: {
      openYear: 58, closeYear: 59,
      onAttend: '你扶灵回望月湖，读了他留下的遗书',
      onAbsent: '你只赶上灵柩入土',
    },
    choices: [
      { id: 'coffin', text: '扶灵归望月湖', consequence: '声望+6 · 得遗书线索', effect: { reputation: 6, flag: 'tongya_will', note: '遗书只两行：李家不可再只出一个筑基。你把纸收进怀里。' } },
      { id: 'trace', text: '追查他耗尽的原因', consequence: '道行+10 · 得一桩线索', effect: { daoxing: 10, flag: 'tongya_clue', note: '你查到他最后三年一直在验证一件事——果位，是可以被「占」的。' } },
      { id: 'absent', text: '未曾赴丧', consequence: '声望−5', effect: { reputation: -5, note: '灵柩入土那日，你在两百里之外。' } },
    ],
  },
  {
    id: 'we_83', year: 83, chapter: '492', tag: '家族', title: '李曦峻筑基·李周巍受符', severity: 'info',
    desc: '李曦峻筑基功成；同年，七岁的李周巍受符，白麟登场。第四代开始接棒。',
    impacts: ['曦辈筑基', '李周巍受符（白麟）', '第四代接棒'],
  },
  {
    id: 'we_112', year: 112, chapter: '661-700', tag: '家族', title: '李曦明登临紫府', severity: 'good',
    desc: '符种驱散蒙昧，李曦明登临紫府，称制望月湖仙族。李家自此有了自己的紫府真人。',
    impacts: ['李曦明晋紫府', '李家称制望月湖仙族', 'P5 轨道 A：玩家可在此事上助力'],
    factionChange: { name: '望月湖·李家', goodwill: 20 },
    choices: [
      { id: 'guard', text: '守关护法（助其度过幻想）', consequence: '声望+10 · 曦明一系好感+', effect: { reputation: 10, flag: 'ximing_guard', note: '蒙昧散尽那一刻，李曦明睁眼第一句问的是：「可有人伤在关外？」' } },
      { id: 'watch', text: '只在关外看着', consequence: '声望+3', effect: { reputation: 3, note: '你站在关外，看着望月湖上一夜之间月白如昼。' } },
    ],
  },
  {
    id: 'we_178', year: 178, chapter: '1034', tag: '家族', title: '宋封李周巍魏王', severity: 'good',
    desc: '宋室敕封李周巍为魏王。望月李家从黎泾村一隅的乡族，走进了王族时代。',
    impacts: ['李家入王族时代', '魏王一系开启'],
    factionChange: { name: '望月湖·李家', goodwill: 15 },
  },
  {
    id: 'we_183', year: 183, chapter: '1081-1120', tag: '世界', title: '元商求金', severity: 'danger',
    desc: '寿元将尽的元商真人做最后一搏——登名石上，雷音轰鸣。求金机制的残酷第一次摆在望月李家面前。',
    impacts: ['求金机制现身教学', '李周巍重创', '坎水果位空悬'],
    factionChange: { name: '萧初庭·衔忧萧氏', goodwill: -10 },
    playerWindow: {
      openYear: 183, closeYear: 184,
      onAttend: '你赶上登名石前的最后一场雷，看清了求金究竟是什么',
      onAbsent: '你不在场，只从越国人的茶余饭后里拼出这桩事的轮廓',
      cost: { lifespan: 5 },
    },
    choices: [
      { id: 'attend', text: '亲赴观礼（学求金之法）', consequence: '道行+15 · 明白求金即赌命', effect: { daoxing: 15, flag: 'qiujin_lesson', note: '雷音落下时你才明白：所谓求金，是把自己的名字写上生死簿。' } },
      { id: 'aid', text: '出手相护元商', consequence: '寿元−5 · 萧氏好感+8', effect: { lifespan: 5, factionGoodwill: { faction: '萧初庭·衔忧萧氏', delta: 8 }, note: '你替他挡下一道雷音。元商只来得及说半句：「莫学我。」' } },
      { id: 'avoid', text: '不进雷区', consequence: '无变化', effect: { note: '雷声传了三百里。你在雷区之外，什么也没看见。' } },
    ],
  },
  // ===== V3.20（T9）：灵氛转象（原著「石塘一年半载转【甲乙形】」）=====
  // 说明：转象是**事件写入**的时限意象（world.sceneImageryShift），到期自动回落到场景固有意象。
  {
    id: 'we_imagery_23', year: 23, chapter: '—（依原著灵氛转象设定；事件本身为项目实现）', tag: '世界',
    title: '望月湖灵氛转象', severity: 'info',
    desc: '望月湖上灵氛浮动，一两年间气象渐变：水泽之上凝出月华般的白雾，岸头松影也比往年清冷。族中老修士说，这是「转象」——地也有性子，性子会变。',
    impacts: ['望月湖本宅意象转【月华·水泽】（至第 45 年）', '太阴一脉在此处修行、突破、求金皆更占地利'],
    choices: [
      {
        id: 'observe', text: '记下这场转象', consequence: '道行 +5 · 望月湖转象',
        effect: {
          daoxing: 5,
          sceneImagery: { sceneId: 'wangyue_home', tags: ['月华', '水泽'], untilYear: 45 },
          note: '你把灵氛流转的次序记在纸上。原来地也会变性子，只是慢得让人看不见。',
        },
      },
      {
        id: 'ignore', text: '不理会', consequence: '无变化（转象自有其数）',
        effect: {
          sceneImagery: { sceneId: 'wangyue_home', tags: ['月华', '水泽'], untilYear: 45 },
          note: '转象不由人。你理不理它，它都在转。',
        },
      },
    ],
  },
  // ===== V3.22（P0-④）：为「process」档配角争得延后年数（可延不可撤）=====
  {
    id: 'we_delay_li_tongya', year: 55, chapter: '—（原著李通崖卒于第 58 年；延后分支为项目实现）',
    tag: '家族', title: '长鲸将落', severity: 'warn',
    desc: '李通崖举了二十年的刀，近来握不住了。有老修士说：这不是伤，是「命数」——他的岁月被人写薄了。你或许能做点什么，但改不了那件事本身。',
    impacts: ['李通崖卒于原著第 58 年（rewrite=process，可延后）', '延后须付出代价，且**不可取消**'],
    choices: [
      {
        id: 'delay', text: '以月华续其命', consequence: '月华 −800 · 李通崖命数延后 5 年',
        effect: {
          yuehua: -800, delayDeath: { npcId: 'li_tongya', years: 5 },
          note: '你把湖中之月一缕缕渡给他。他握刀的手稳了些，却看着你笑：「你也不过是让这天黑得晚一点。」',
        },
      },
      {
        id: 'accept', text: '顺其命数', consequence: '无变化（他仍按原著卒于第 58 年）',
        effect: { note: '你没有出手。命数如河，你站在岸上看着——这也是修行的一部分。' },
      },
    ],
  },
  // ===== V3.25（1.5）：阴司追索——第三处伤势来源（紫府以上凭金性越限者）=====
  {
    id: 'we_yinsi_chase', year: 60, chapter: '—（依原著「阴司索命」意象；事件为项目实现）',
    tag: '世界', title: '阴司追索', severity: 'danger',
    desc: '北天无声开眼。两名阴司循你的旧命数与人间因果追索而来——凭金性越过肉身大限太久，命痕终究被照见。',
    impacts: ['硬撑则伤及道基（重伤）', '借玄鉴匿形耗月华，但可全身而退'],
    choices: [
      {
        id: 'hold', text: '以金性与道行硬撑', consequence: '道行 +20 · **重伤**（伤及道基）',
        effect: {
          daoxing: 20, injury: 2,
          note: '你以金性硬接那两道目光。阴司退了，你的经脉里却留下了一段再压不下去的凉意。',
        },
      },
      {
        id: 'hide', text: '借玄鉴匿去行迹', consequence: '月华 −300 · 不落伤',
        effect: {
          yuehua: -300, mirrorCracks: 0,
          note: '镜光一敛，你的命痕自人间簿上淡去三分。阴司在原地站了很久，终究转身向北。',
        },
      },
    ],
  },
  // ===== 终局前夜 =====
  {
    id: 'we_243', year: 243, chapter: '1441-1485', tag: '世界', title: '空位悬念·天上权柄成形', severity: 'info',
    desc: '陆江仙天上权柄成形，玄谙、道玉、月仪相继现身。青玄道主留下的那个「空位」，终于被摆到了台面上。',
    impacts: ['终局前夜', '「空位」悬念揭盅', '玄鉴权柄大幅复苏'],
  },
];

export function getWorldEventDecl(year: number): WorldEventDecl | undefined {
  return WORLD_EVENTS_DECL.find(e => e.year === year);
}

export function getWorldEventDeclById(id: string): WorldEventDecl | undefined {
  return WORLD_EVENTS_DECL.find(e => e.id === id);
}

export function eraOf(year: number): HistoryEra {
  return year >= 1 ? ERAS[3] : ERAS[0];
}

/** 严重度 → 纪事配色键（「玄鉴纪事」不同事件不同颜色，见 LogPanel.vue） */
export const SEVERITY_COLOR: Record<Severity, string> = {
  info: 'c-info',
  good: 'c-good',
  warn: 'c-warn',
  danger: 'c-danger',
};
