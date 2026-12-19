/**
 * quests.ts — 任务/主线数据
 * 六大篇章对应修仙六境
 * V3.6：主线关键节点带 `choices`（前端交互项，GDD-09 §5「玩家行动/分支·失败态」列落地）
 */
import type { EventEffect } from './world_events';

export type QuestType = 'main' | 'side' | 'hidden' | 'easter_egg';

/** 主线关键节点的抉择项（前端渲染为选项按钮，后果结构化写回） */
export interface QuestChoice {
  id: string;
  text: string;
  consequence: string;
  effect?: EventEffect;
  years?: number; // 选定的铸基耗时
  equip?: string; // 抉择承诺的实际主修功法
  scenes?: string[]; // 采气地点（主场景，含下属子场景）
  requiresFlag?: string;
}

export interface Quest {
  id: string;
  name: string;
  type: QuestType;
  chapter: number;         // 篇章（1-6）
  desc: string;
  steps: QuestStep[];
  rewards: { item?: string; lingshi?: number; yuehua?: number; reputation?: number; spell?: string; gongfa?: string };
  prereq?: string[];       // 前置任务
  /**
   * V3.22（P0-②）：接取触发条件——**隐藏支线 / 彩蛋专用**。
   * 此前 `availableList()` 只放 `type==='side'` ⇒ 隐藏类虽在 `ALL_QUESTS` 里却**永不可接**（配而不用）。
   * 现改为：非 side 类必须在 `trigger` 满足时才出现（白给不算隐藏）。
   */
  trigger?: {
    fullmoon?: boolean;                        // 须在月圆之夜
    scene?: string;                            // 须身处（或身处其子场景）某场景
    flag?: string;                             // 须已达成某世界旗标
    relation?: { npc: string; min: number };   // 须与某 NPC 好感达标
  };
  realmReq?: number;       // 境界要求
  /**
   * V3.16（NPC-31）：任务发布者（NPC id）。
   * 委托类任务（id 前缀 `cm_`）完成时据此记人情账本，并给发布者加好感——
   * 静态任务不填此字段（它们没有"发布的 NPC"）。
   */
  issuer?: string;
}

export interface QuestStep {
  id: string;
  desc: string;
  action: string;          // 完成动作
  target?: string;         // 目标NPC/物品
  /** V3.6：关键节点的抉择提示（如「胎息期决断，过则不可逆」） */
  prompt?: string;
  /** V3.6：关键节点的交互项——玩家必须择一，方可推进 */
  choices?: QuestChoice[];
}

// 主线任务
export const MAIN_QUESTS: Quest[] = [
  // 第一篇：镜照初途
  {
    id: 'q1_1', name: '灵窍开启', type: 'main', chapter: 1,
    desc: '玄珠符种降入丹田，灵窍初开，体验接引法修炼。',
    steps: [
      { id: 's1', desc: '前往祠堂密室', action: 'enter_scene', target: 'citang_wangyue' },
      { id: 's2', desc: '与玄鉴交互', action: 'interact_mirror', target: 'xuanjian' },
      { id: 's3', desc: '完成接引法修炼', action: 'cultivate', target: 'taiyin_jue' },
    ],
    rewards: { yuehua: 20, reputation: 5 },
    realmReq: 0,
  },
  {
    id: 'q1_2', name: '功法抉择', type: 'main', chapter: 1,
    desc: '向李尺泾请教功法，决定接下来以哪一门为主修。',
    steps: [
      { id: 's1', desc: '与李尺泾讨论道统', action: 'talk', target: 'li_chijing' },
      {
        id: 's2', desc: '选择主修或继续请教', action: 'choose_dao',
        prompt: '这次决定当前的主修功法。筑基前可在修炼页改修，已采气时请先完成破境。',
        choices: [
          { id: 'taiyin', equip: 'gfa_taiyin_y3', text: '主修太阴吐纳养轮经', consequence: '转为太阴道 · 道行 +5', effect: { daoxing: 5, flag: 'dao_taiyin', note: '你以太阴吐纳养轮经为主修。' } },
          { id: 'yuzhen', equip: 'gfa_yuzhen_y1', text: '主修叩庭宿卫诀所附养轮法', consequence: '转为玉真道 · 道行 +3', effect: { daoxing: 3, flag: 'dao_yuzhen', note: '你以叩庭宿卫诀所附养轮法为主修。' } },
          { id: 'yinyang', text: '打听阴阳同修之理', consequence: '保留当前主修 · 道行 +2', effect: { daoxing: 2, flag: 'dao_yinyang', note: '你向李尺泾请教阴阳之理，眼下仍按原法修行。' } },
        ],
      },
    ],
    rewards: {},
    prereq: ['q1_1'],
  },
  {
    id: 'q1_3', name: '首战试锋', type: 'main', chapter: 1,
    desc: '大黎山妖兽侵扰黎泾村，蛇蟒盘踞后山密林——你的第一次战斗。',
    steps: [
      { id: 's1', desc: '前往后山密林', action: 'enter_scene', target: 'houshan' },
      { id: 's2', desc: '击退蛇蟒', action: 'combat', target: 'snake_demon' },
    ],
    rewards: { lingshi: 80, reputation: 5 },
    prereq: ['q1_2'],
  },
  {
    id: 'q1_5', name: '出山初行', type: 'main', chapter: 1,
    desc: '沿古黎道前往安黎县，接触外部世界。',
    steps: [
      { id: 's1', desc: '到达大黎山脚', action: 'enter_scene', target: 'dali_shan_foot' },
      { id: 's2', desc: '到达安黎县', action: 'enter_scene', target: 'anli_county' },
      { id: 's3', desc: '与薛掌柜交谈', action: 'talk', target: 'xue_zhanggui' },
    ],
    rewards: { lingshi: 100, reputation: 10 },
    prereq: ['q1_3'],
  },
  // 第二篇：宗门问道
  {
    id: 'q2_1', name: '拜入宗门', type: 'main', chapter: 2,
    desc: '前往青池宗山门，拜师入门。',
    steps: [
      { id: 's1', desc: '到达青池宗山门', action: 'enter_scene', target: 'xiuyue_zong' },
      {
        id: 's2', desc: '拜师入门', action: 'join_sect', target: 'xiuyue_zong',
        prompt: '青穗峰主司元白在阶前等你。拜与不拜，日后路数不同。',
        choices: [
          { id: 'join', text: '拜入青穗峰，师从司元白', consequence: '藏经阁开放 · 宗门义务缠身', effect: { reputation: 5, factionGoodwill: { faction: '青池宗', delta: 5 }, flag: 'joined_qingchi', note: '你在青穗峰行了拜师礼。司元白只问了一句：「可读过《元清御雨诀》？」' } },
          { id: 'affiliate', text: '只挂单问学，不入门墙', consequence: '保留自由 · 无藏经阁', effect: { flag: 'qingchi_affiliate', note: '你只挂了单。司元白不置可否：「挂着也好，省得替门派卖命。」' } },
          { id: 'refuse', text: '婉拒，回望月湖守家', consequence: '声望−3 · 李家好感+', effect: { reputation: -3, npcGoodwill: [{ npc: 'li_tongya', delta: 6 }], flag: 'stayed_lijia', note: '你回了望月湖。李通崖听说后，让人给你送了一坛酒。' } },
        ],
      },
    ],
    rewards: { yuehua: 50, reputation: 20, lingshi: 80 },
    realmReq: 1,
    prereq: ['q1_5'],
  },
  // 第三篇：仙基铸道
  {
    id: 'q3_1', name: '六轮兵解', type: 'main', chapter: 3,
    desc: '从采气定基到六轮兵解铸成仙基——突破筑基的完整前路。',
    steps: [
      { id: 's1', desc: '胎息六轮圆满', action: 'cultivate', target: 'taixi_full' },
      {
        id: 's2', desc: '采气定基（需非仅止胎息的功法）', action: 'caiqi', target: 'done',
        prompt: '先到采气地点，在此选定，再去修炼页确认花费。采气成功后才结算，动身前可改选。',
        choices: [
          { id: 'in_sect', scenes: ['xiuyue_zong'], requiresFlag: 'joined_qingchi', text: '在青池宗静室采气', consequence: '道行 +4 · 青池宗好感 +2', effect: { daoxing: 4, factionGoodwill: { faction: '青池宗', delta: 2 }, flag: 'caiqi_sect', note: '你在青池宗的静室里采气。窗外雨落了三个时辰。' } },
          { id: 'at_home', scenes: ['wangyue_home'], text: '回望月湖旧宅采气', consequence: '道行 +4 · 月华 +20 · 李通崖好感 +2', effect: { daoxing: 4, yuehua: 20, npcGoodwill: [{ npc: 'li_tongya', delta: 2 }], flag: 'caiqi_home', note: '你在旧宅的檐下采气。母亲替你守着门，一直到天亮。' } },
          { id: 'wild', scenes: ['dali_shan_foot', 'dali_shan_deep'], text: '在大黎山脚或深山采气', consequence: '道行 +8 · 声望 −1', effect: { daoxing: 8, reputation: -1, flag: 'caiqi_wild', note: '你在山野里采气，被两拨妖兽嗅到了气息。气是采成了，衣服也撕了。' } },
        ],
      },
      { id: 's3', desc: '闭关破入练气', action: 'breakthrough', target: 'lianqi' },
      { id: 's4', desc: '练气九层圆满', action: 'cultivate', target: 'lianqi_full' },
      { id: 's5', desc: '服遂元丹', action: 'suiyuan', target: 'done' },
      {
        id: 's6', desc: '兵解铸仙基（须筑基篇主修功法）', action: 'breakthrough', target: 'zhuji',
        prompt: '在此选择闭关方式，再到修炼页实际铸基。铸成后才结算。',
        choices: [
          { id: 'steady', years: 3, text: '稳铸三年', consequence: '仙基稳固 · 耗时最久', effect: { daoxing: 6, flag: 'zhuji_steady', note: '你在静室里坐了三年。出关那日，仙基自成气象。' } },
          { id: 'quick', years: 1, text: '急铸一年', consequence: '省两年光阴 · 铸基失败风险高', effect: { reputation: 2, flag: 'zhuji_quick', note: '你只坐了一年。仙基成了，但总觉得缺了一块。' } },
          { id: 'guard', years: 2, text: '请长辈护法（耗寿元）', consequence: '闭关两年 · 成功后寿元 −2、道行 +4', effect: { lifespan: 2, daoxing: 4, flag: 'zhuji_guard', note: '族中长辈在外替你挡了三日。他说：「我这把年纪，替你挡这一回不算什么。」' } },
        ],
      },
    ],
    rewards: { yuehua: 100, reputation: 30, lingshi: 100 },
    realmReq: 1,
    prereq: ['q2_1'],
  },
  // 第四篇：神通证道
  {
    id: 'q4_1', name: '升阳之路', type: 'main', chapter: 4,
    desc: '推仙基入升阳，紫府第一关。',
    steps: [
      { id: 's1', desc: '筑基巅峰', action: 'cultivate', target: 'zhuji_peak' },
      {
        id: 's2', desc: '推仙基入升阳', action: 'breakthrough', target: 'zifu_1',
        prompt: '紫府一道，讲的是气象。推举的时机与助力，决定你这一关是过还是栽。',
        choices: [
          { id: 'night', text: '夜半推举（太阴最盛）', consequence: '太阴修士最佳 · 道行+5', effect: { daoxing: 5, flag: 'zifu_night', note: '你在夜半推举。望月湖上月白如练，仙基一寸寸化开。' } },
          { id: 'huishuo', text: '晦朔吉日推举（八节之际）', consequence: '稳妥 · 声望+3', effect: { reputation: 3, flag: 'zifu_huishuo', note: '你挑了晦朔之日。族中长辈都在观礼台上站着。' } },
          { id: 'chundao', text: '赴纯一道求指点', consequence: '灵石−50 · 道行+8', effect: { lingshi: -50, daoxing: 8, flag: 'zifu_chundao', note: '解逡真人只说了八个字：「不要求快，要先求真。」你记下了。' } },
        ],
      },
    ],
    rewards: { yuehua: 200, reputation: 50 },
    realmReq: 8,
    prereq: ['q3_1'],
  },
  // 第五篇：求金证果
  {
    id: 'q5_1', name: '金性煅成', type: 'main', chapter: 5,
    desc: '煅出那一点不坏的金性。',
    steps: [
      { id: 's1', desc: '紫府五道神通', action: 'cultivate', target: 'zifu_5' },
      {
        id: 's2', desc: '煅金性', action: 'breakthrough', target: 'jindan',
        prompt: '求金即赌命——正位需五道本道神通，闰位可借一道外道，无门则必遭反噬。原著铁律：求金不成，身死道消。',
        choices: [
          { id: 'zhengwei', text: '登正位（五道本道神通）', consequence: '正统果位 · 门槛最高', effect: { daoxing: 10, flag: 'gold_zhengwei', note: '你选了正位。五道本道神通俱在，金性一煅，果位在望。' } },
          { id: 'runwei', text: '登闰位（借一道外道显闰）', consequence: '门槛稍低 · 需可借之外道', effect: { daoxing: 6, flag: 'gold_runwei', note: '你选了闰位。借来的那道外道之力，日后要还得清楚。' } },
          { id: 'wumen', text: '无门硬闯（原著铁律：反噬而死）', consequence: '⚠ 反噬必死 · 仅作体验', effect: { reputation: -5, flag: 'gold_wumen', note: '你明知无门，还是走上去了。登名石上雷音滚滚——这一步，本不该走。' } },
        ],
      },
    ],
    rewards: { yuehua: 500, reputation: 100 },
    realmReq: 9,
    prereq: ['q4_1'],
  },
  // 第六篇：一纪有竭
  {
    id: 'q6_1', name: '天道之问', type: 'main', chapter: 6,
    desc: '面对落霞仙人的最终考验。',
    steps: [
      {
        // V3.21 前置修复：此步既已由条件表 `breakthrough:daotai`（realm≥11）把守，
        //   又带 choices（`stepDone` 对带抉择的步骤直接返回 false，必须玩家择一），二者相安。
        id: 's1', desc: '道胎证道', action: 'breakthrough', target: 'daotai',
        prompt: '一纪有竭。道胎之前，须答一个问题：你以何物代天心？',
        choices: [
          {
            id: 'own', text: '己心代天心', consequence: '道行+15 · 独行无依',
            effect: { daoxing: 15, flag: 'daotai_own', note: '你以己心代天心。天地没有回应，但你的影子在月下站得很直。' },
          },
          // 「借玄鉴为凭」原只写了后果却没写效应（承诺未兑现），此处补齐两项：
          //   ① 裂痕口径（types.ts：`mirrorCracks` = **已修复**数）⇒「裂痕 −1」= 已修复 +1；
          //   ② 「陆江仙欠你一情」落成可读旗标 `lujiangxian_favor`（由 T11 与终局文案消费）。
          {
            id: 'mirror', text: '借玄鉴为凭', consequence: '玄鉴裂痕−1 · 陆江仙欠你一情',
            effect: {
              flag: 'daotai_mirror', mirrorCracks: 1, extraFlags: ['lujiangxian_favor'],
              note: '你借玄鉴为凭。镜中那位器灵沉默了很久，说：「你比李江群像样。」——它替你补上了一道裂痕。',
            },
          },
          {
            id: 'ancient', text: '循李江群旧路', consequence: '声望+10 · 承望月李氏道统',
            effect: { reputation: 10, flag: 'daotai_ancient', note: '你循李江群的旧路而行。祠堂里那盏长明灯，忽然亮了一分。' },
          },
        ],
      },
      { id: 's2', desc: '与落霞仙人决战', action: 'combat', target: 'luoxia_xianren' },
      // V3.21 语义校正：条件表按 `mirror_restore:full → mirrorCracks >= 7` 判定，
      //   与字段口径（已修复数）方向一致；本步**不需要** target 匹配（notifyQuest 调用不带 target，
      //   若要求 target 匹配则永远 false ⇒ 死步骤）。
      { id: 's3', desc: '玄鉴重光', action: 'mirror_restore', target: 'full' },
    ],
    rewards: { yuehua: 1000, reputation: 500 },
    // V3.21 前置修复「门槛倒置」：原为 11（道胎）——而本任务第一步就是**证道胎**（10→11），
    //   要求先成道胎才能接「如何道胎」的主线，逻辑倒置且使该主线**永不可接取**。
    //   改为 10（金丹）：金丹即可承接此问，能否证道由 T11 硬门槛与成算决定。
    realmReq: 10,
    prereq: ['q5_1'],
  },
];

// 支线任务（V2.6：族长正院/宗门领取，任务系统闭环）
export const SIDE_QUESTS: Quest[] = [
  {
    id: 'sq_gather', name: '湖畔采集令', type: 'side', chapter: 1,
    desc: '族中需一批湖畔灵材。前往望月湖畔完成一次采集。',
    steps: [
      { id: 's1', desc: '湖畔采集一次', action: 'gather', target: 'gather_lake' },
    ],
    rewards: { lingshi: 20, reputation: 3 },
    realmReq: 0,
  },
  {
    id: 'sq_hunt', name: '后山除患', type: 'side', chapter: 1,
    desc: '后山密林蛇蟒屡伤采药人，族长悬令除患。',
    steps: [
      { id: 's1', desc: '前往后山密林', action: 'enter_scene', target: 'houshan' },
      { id: 's2', desc: '击退蛇蟒', action: 'combat', target: 'snake_demon' },
    ],
    rewards: { lingshi: 30, reputation: 10 },
    realmReq: 1,
  },
  {
    id: 'sq_trade', name: '坊市见闻', type: 'side', chapter: 1,
    desc: '去安黎县坊市走一遭，与薛掌柜搭上话，摸摸修士物资的行情。',
    steps: [
      { id: 's1', desc: '到达安黎县', action: 'enter_scene', target: 'anli_county' },
      { id: 's2', desc: '进入坊市', action: 'enter_scene', target: 'fangshi' },
      { id: 's3', desc: '与薛掌柜交谈', action: 'talk', target: 'xue_zhanggui' },
    ],
    rewards: { lingshi: 15, reputation: 5 },
    realmReq: 0,
  },
  {
    id: 'sq_sect_duty', name: '宗门义务', type: 'side', chapter: 2,
    desc: '青池宗外门例务：为宗门采集一份低级灵草。',
    steps: [
      { id: 's1', desc: '山脚采药一次', action: 'gather', target: 'gather_foothill' },
    ],
    rewards: { lingshi: 25, yuehua: 10, reputation: 5 },
    realmReq: 1,
    prereq: ['q2_1'],
  },
  {
    id: 'sq_wanjia', name: '万家之谊', type: 'side', chapter: 2,
    desc: '万天仓遣人致意，邀李家后辈过坞堡一叙。',
    steps: [
      { id: 's1', desc: '前往万家坞堡', action: 'enter_scene', target: 'wan_jia' },
      { id: 's2', desc: '拜会万天仓', action: 'talk', target: 'wan_tiancang' },
    ],
    rewards: { lingshi: 30, reputation: 8 },
    realmReq: 1,
  },
  // ===== V2.10 紫府后神通寻访任务（功法获取：接任务渠道） =====
  {
    id: 'sq_st2', name: '问道第二神通', type: 'side', chapter: 4,
    desc: '紫府既开，仙基化通——余下四道神通功法散落各方。先向司元白峰主请法。',
    steps: [
      { id: 's1', desc: '请教司元白', action: 'talk', target: 'si_yuanbai' },
      { id: 's2', desc: '于藏经阁研读', action: 'gather', target: 'gongfa:1' },
    ],
    rewards: { gongfa: 'gfa_taiyin_z2', yuehua: 30, reputation: 10 },
    realmReq: 9,
  },
  {
    id: 'sq_st3', name: '胜者得传承', type: 'side', chapter: 4,
    desc: '与汲家修士一战——兑金一脉功法，胜者得之（对战掉落渠道）。',
    steps: [
      { id: 's1', desc: '前往大黎山山脚', action: 'enter_scene', target: 'dali_shan_foot' },
      { id: 's2', desc: '击败汲家修士', action: 'combat', target: 'ji_xiushi' },
    ],
    rewards: { lingshi: 100, reputation: 15 },
    realmReq: 9,
  },
  {
    id: 'sq_st4', name: '月华正脉', type: 'side', chapter: 4,
    desc: '月华元府乃太阴正脉——元君亲授太阴余下神通功法。',
    steps: [
      { id: 's1', desc: '前往月华元府', action: 'enter_scene', target: 'yuehua_yuanfu' },
      { id: 's2', desc: '府中兑换求法', action: 'gather', target: 'gongfa:1' },
    ],
    rewards: { gongfa: 'gfa_taiyin_z4', yuehua: 50 },
    realmReq: 9,
  },
];

// 隐藏支线
export const HIDDEN_QUESTS: Quest[] = [
  {
    id: 'h_pickmirror', name: '拾镜者的秘密', type: 'hidden', chapter: 0,
    desc: '与李项平好感≥80，临终前透露当初捞镜时的异象。',
    // 触发：老李肯与你说旧事（好感 60 起）——先出现在列表里，才谈得上做到 80
    trigger: { relation: { npc: 'li_xiangping', min: 60 } },
    steps: [
      { id: 's1', desc: '与李项平好感达80', action: 'relationship', target: 'li_xiangping:80' },
      { id: 's2', desc: '听闻捞镜异象', action: 'talk', target: 'li_xiangping' },
    ],
    rewards: { item: 'xuanjian_frag' },
  },
  {
    id: 'h_dream', name: '陆江仙的梦境', type: 'hidden', chapter: 0,
    desc: '月圆夜在望月湖修炼，进入陆江仙残存的记忆碎片。',
    // 触发：月圆之夜身处望月湖（本宅或祠堂密室）
    trigger: { fullmoon: true, scene: 'wangyue_home' },
    steps: [
      // 条件型（quest.ts `checkConditionalStep` 按「月圆 + 身处望月湖」判定），非动作型
      { id: 's1', desc: '月圆夜望月湖修炼', action: 'cultivate', target: 'wangyue_fullmoon' },
      { id: 's2', desc: '进入梦境', action: 'enter_dream', target: 'luojiangxian' },
    ],
    rewards: { yuehua: 100 },
  },
];

// 彩蛋
export const EASTER_EGGS: Quest[] = [
  {
    id: 'e_bainiao', name: '白鸟鉴中立', type: 'easter_egg', chapter: 0,
    desc: '月圆夜对玄鉴说出"白鸟鉴中立"，玄鉴浮现完整铭文。',
    // 触发：月圆之夜身处望月湖（含祠堂密室）
    trigger: { fullmoon: true, scene: 'wangyue_home' },
    steps: [
      { id: 's1', desc: '月圆夜祠堂', action: 'enter_scene', target: 'citang_wangyue' },
      // 触发源：望月湖·祠堂密室新增动作「对玄鉴说话」（SceneView）——此前无任何写入者 ⇒ 接取了也卡死
      { id: 's2', desc: '对玄鉴说"白鸟鉴中立"', action: 'speak', target: 'xuanjian:bainiao' },
    ],
    rewards: { yuehua: 50 },
  },
  {
    id: 'e_hexie', name: '眉尺河蟹', type: 'easter_egg', chapter: 0,
    desc: '在眉尺河捉螃蟹超过100只，那只河蟹成精了。',
    // 触发：身处眉尺山（眉尺河在其山脚，河蟹出没处）
    trigger: { scene: 'meichishan_dongfu' },
    steps: [
      { id: 's1', desc: '捉螃蟹100只', action: 'gather', target: 'crab:100' },
      { id: 's2', desc: '与蟹精战斗', action: 'combat', target: 'crab_demon' },
    ],
    rewards: { lingshi: 50, item: 'sheyuanmu' },
  },
];

export const ALL_QUESTS: Quest[] = [...MAIN_QUESTS, ...SIDE_QUESTS, ...HIDDEN_QUESTS, ...EASTER_EGGS];

/**
 * V3.16（NPC-31）：**动态任务注册表**——NPC 委托的落点。
 *
 * 为什么单开一张表而不塞进 `ALL_QUESTS`：
 *   · `ALL_QUESTS` 是**静态内容表**（`availableList` / 篇章统计 / 图鉴都按它算），
 *     把运行时生成的委托混进去会让"本作有多少任务"这类口径随存档漂移；
 *   · 委托的生命周期是"发布 → 接取 → 完成"，完成后就该从表里消失。
 * 但**查询口径只有一处**：`getQuest()` 先查动态表再查静态表，其余调用点无需知道差别。
 */
const DYNAMIC_QUESTS = new Map<string, Quest>();

export function registerDynamicQuest(quest: Quest): void {
  DYNAMIC_QUESTS.set(quest.id, quest);
}

export function getDynamicQuest(id: string): Quest | undefined {
  return DYNAMIC_QUESTS.get(id);
}

/** 动态任务 id 清单（调试/断言用） */
export function dynamicQuestIds(): string[] {
  return [...DYNAMIC_QUESTS.keys()];
}

/** 清空动态任务（读档重放 / 测例隔离用） */
export function clearDynamicQuests(): void {
  DYNAMIC_QUESTS.clear();
}

export function getQuest(id: string): Quest | undefined {
  return DYNAMIC_QUESTS.get(id) ?? ALL_QUESTS.find(q => q.id === id);
}

export function getQuestsByChapter(chapter: number): Quest[] {
  return ALL_QUESTS.filter(q => q.chapter === chapter);
}
