/**
 * npc_cards.ts — NPC 人物卡元数据（V3.6，落地 GDD-10 §1.1 字段规范）
 *
 * 为什么不直接改 npcs.ts 的 26 张卡：既有卡是**运行时对象**（可被 NPC AI 改写境界/位置/生死），
 * 而人物卡元数据是**策划锁定的静态口径**（生卒年 / P5 轨道 / 可改写等级 / 死亡处置）。
 * 两者分离后：改口径不必碰运行态数据，存档兼容面也最小（读时并入，不写入存档）。
 *
 * 使用：main 加载 npcs.ts 时由 `applyCardMeta()` 并入每张卡（见 npcs.ts 末尾）。
 * 纪律（GDD-10 §1.2）：`rewrite` 判定权归策划——改值需走文档变更。
 *   none    原著主角 / 硬死亡：可改其对玩家的态度与玩家参与度，禁止抢成就、改生死
 *   process 原著配角：可改死法/延后/遗言遗物，禁止复活与取消死亡事实
 *   fate    原著未写死的路人：可任意改写
 */

export interface NPCCardMeta {
  /** 玄鉴纪年出生年（负值表示在 XJ1 之前出生） */
  birthYear?: number;
  /** 玄鉴纪年死亡年（原著硬数据，见 GDD-09 附录 B） */
  deathYear?: number;
  /** 原著章号（P1 可回查） */
  deathChapter?: string;
  /** 可交互年份窗口 */
  appearWindow?: { from: number; to?: number };
  /** P5 轨道：A 原著主角（不可取代）/ B 可改写配角 / C 代价承担者 */
  track?: 'A' | 'B' | 'C';
  /** 可改写等级（GDD-10 §1.2 红线） */
  rewrite?: 'none' | 'process' | 'fate';
  /** 所属势力 ID（对应 factions.ts / map.ts） */
  faction?: string;
  /** 关联任务 ID（quests.ts） */
  quests?: string[];
  /** 对话关键词 → 触发支线（GDD-10 §4.5） */
  keywords?: string[];
  /** 赠礼偏好（覆盖 likes/dislikes） */
  giftTaste?: { like: string[]; hate: string[] };
  /** 死亡处置（GDD-10 §5 矩阵：任务转移 / 关系连锁 / 讣告） */
  deathHandling?: {
    inheritTo?: string;
    fallback: 'inherit' | 'decay' | 'revenge';
    obituary: string;
  };
}

/**
 * 人物卡元数据（key = npcs.ts 的 NPC.id）
 * 生卒年一律玄鉴纪年（GDD-09 §2.1 已验证锚点；[插值] 标注者由速率推算）
 */
export const NPC_CARD_META: Record<string, NPCCardMeta> = {
  // ===== 李家 · 祖辈 / 一代 / 二代（GDD-10 §2.1-2.2）=====
  // 原著第 7 章仅明确其为李木田之父、曾收留并租田救济陈二牛；生卒与可交互年份均未载，故不填 birth/death/window。
  li_genshui: {
    track: 'C', rewrite: 'none', faction: 'lijia',
    keywords: ['陈二牛', '租田', '羊肉粉'],
  },
  li_mutian: {
    birthYear: -64, deathYear: 20, deathChapter: '82',
    appearWindow: { from: 1, to: 20 }, track: 'B', rewrite: 'none', faction: 'lijia',
    quests: ['q1_1'], keywords: ['越兵战法', '羊肉粉', '族长'],
    giftTaste: { like: ['烈酒', '兵刃'], hate: ['甜食', '虚言'] },
    deathHandling: {
      fallback: 'decay',
      obituary: '八世李木田食羊肉粉而逝。从军二十年归来的人，最后没死在刀下。',
    },
  },
  li_changhu: {
    deathYear: 3, deathChapter: '82前',
    appearWindow: { from: 1, to: 3 }, track: 'B', rewrite: 'none', faction: 'lijia',
    quests: ['q1_5'], keywords: ['坊市', '遗腹子'],
    deathHandling: {
      inheritTo: 'li_xiangping',
      fallback: 'decay',
      obituary: '新妇入门才三日。门口那挂红绸，还没来得及取下。',
    },
  },
  li_tongya: {
    deathYear: 58, deathChapter: '321',
    appearWindow: { from: 1, to: 58 }, track: 'B', rewrite: 'process', faction: 'lijia',
    quests: ['q3_1', 'q4_1'], keywords: ['浩瀚海', '长鲸', '家主'],
    giftTaste: { like: ['剑', '海图'], hate: ['空谈'] },
    deathHandling: {
      inheritTo: 'li_chijing',
      fallback: 'inherit',
      obituary: '长鲸月落。李通崖耗尽而亡——那把举了二十年的刀，最后插在望月湖的石上。',
    },
  },
  li_xiangping: {
    appearWindow: { from: 1, to: 60 }, track: 'B', rewrite: 'process', faction: 'lijia',
    quests: ['h_pickmirror'], keywords: ['捞镜', '眉尺河', '符箓'],
    giftTaste: { like: ['奇物', '旧闻'], hate: ['欺凌'] },
    deathHandling: {
      fallback: 'decay',
      obituary: '捞回那面铜镜的人走了。眉尺河的水照旧往前流。',
    },
  },
  li_chijing: {
    deathYear: 25,
    appearWindow: { from: 1, to: 25 }, track: 'B', rewrite: 'process', faction: 'lijia',
    quests: ['q1_2', 'q2_1'], keywords: ['道统', '青穗', '剑仙'],
    giftTaste: { like: ['剑谱', '清茶'], hate: ['阿谀'] },
    deathHandling: {
      inheritTo: 'li_xiangping',
      fallback: 'inherit',
      obituary: '青穗剑仙把剑留在了青池宗，人没有回来。',
    },
  },

  // ===== 李家 · 凡人 / 支脉（GDD-10 §2.9）=====
  han_wenxu: { track: 'C', rewrite: 'fate', faction: 'lijia', keywords: ['仙缘', '讲古'], deathHandling: { fallback: 'decay', obituary: '村中先生韩文许寿终。他讲过的那半部仙缘，没人再讲得那样好听。' } },
  tian_yun: { track: 'C', rewrite: 'fate', faction: 'lijia', keywords: ['李项平', '田家'] },
  gu_lao: { track: 'C', rewrite: 'fate', keywords: ['搭棚', '老修士'], deathHandling: { fallback: 'decay', obituary: '山脚搭棚的老人走了，棚子还立着。' } },
  xue_zhanggui: { track: 'C', rewrite: 'fate', faction: 'none', quests: ['sq_trade', 'q1_5'], keywords: ['坊市', '行情'], giftTaste: { like: ['灵石'], hate: ['赊账'] } },

  // ===== 外部势力（GDD-10 §3）=====
  si_yuanbai: {
    appearWindow: { from: 8 }, track: 'B', rewrite: 'process', faction: 'qingchi',
    quests: ['q2_1', 'sq_st2'], keywords: ['青穗峰', '拜师', '元清御雨诀'],
    giftTaste: { like: ['雨前茶', '道论'], hate: ['倨傲'] },
    deathHandling: { inheritTo: 'chi_wei', fallback: 'inherit', obituary: '青穗峰主司元白坐化。青池宗的雨，还是照旧下。' },
  },
  chi_wei: {
    appearWindow: { from: 1, to: 30 }, track: 'B', rewrite: 'process', faction: 'qingchi',
    keywords: ['血食', '岁贡'], deathHandling: { fallback: 'decay', obituary: '迟尉失势离宗。视李家为血食的那只手，终于收回去了。' },
  },
  zhang_yuanyu: {
    appearWindow: { from: 1 }, track: 'A', rewrite: 'none', faction: 'jinyu',
    keywords: ['尊执上青宫', '金一太元上青性', '越国'], deathHandling: { fallback: 'decay', obituary: '太元真君张元禹，越国霸主，掌仙器尊执上青宫——此人不是望月李家能动的。' },
  },
  luoxia_xianren: {
    appearWindow: { from: 1 }, track: 'A', rewrite: 'none', faction: 'luoxiashan',
    keywords: ['十九次转世', '仙旨诛李'], deathHandling: { fallback: 'decay', obituary: '落霞仙人反复转世十九次。这一世死去的那具躯壳，只是下一次转世的柴。' },
  },
  luoxia_dizi: { track: 'C', rewrite: 'fate', faction: 'luoxiashan', keywords: ['落霞山', '仙旨'], deathHandling: { fallback: 'revenge', obituary: '落霞山弟子毙于望月湖畔。霞光收了三分。' } },
  yang_pan: {
    appearWindow: { from: 40 }, track: 'A', rewrite: 'none', faction: 'yinsi',
    keywords: ['帝与神', '九罗得性布', '阴司'], deathHandling: { fallback: 'decay', obituary: '阴司判官杨判。他不死，他只是把名字从簿上划掉。' },
  },
  chang_xiao: {
    appearWindow: { from: 60 }, track: 'B', rewrite: 'process', faction: 'changxiao',
    keywords: ['兜玄遗脉', '追杀'], deathHandling: { fallback: 'decay', obituary: '长霄真人追了半生的那点东西，最后没追上。' },
  },
  du_qing: {
    appearWindow: { from: 1 }, track: 'A', rewrite: 'none', faction: 'lushui',
    keywords: ['天下覆', '渌水'], deathHandling: { fallback: 'decay', obituary: '渌水真君杜青坐镇正果。渌水有「天下覆」之损，故其性偏阴。' },
  },
  ting_lan: {
    appearWindow: { from: 10 }, track: 'C', rewrite: 'fate', faction: 'ziyan',
    quests: ['sq_st4'], keywords: ['布阵', '紫炁', '阵师'],
    giftTaste: { like: ['阵图', '紫竹'], hate: ['脏乱'] },
  },
  xiao_chuting: {
    appearWindow: { from: 8 }, track: 'B', rewrite: 'process', faction: 'xiaoshi',
    keywords: ['炼丹', '坎水', '登名石'], giftTaste: { like: ['丹方', '水玉'], hate: ['神雷'] },
    deathHandling: { inheritTo: 'xiao_chuting', fallback: 'inherit', obituary: '萧初庭求金遭神雷玄音鼓所伤，金性被削去一层又一层，真灵藏匿登名石。' },
  },
  chijiao_daozhu: {
    appearWindow: { from: 30 }, track: 'B', rewrite: 'fate', faction: 'chijiao',
    keywords: ['明方天石', '寒炁', '宿仇'], deathHandling: { fallback: 'decay', obituary: '赤礁岛主殁于南海。明方天石那笔账，赤礁岛记了三代。' },
  },
  ziyan_zhangmen: {
    appearWindow: { from: 10 }, track: 'C', rewrite: 'fate', faction: 'ziyan',
    keywords: ['紫气东来', '善百艺'], deathHandling: { fallback: 'decay', obituary: '紫烟门掌门羽化。门中百艺的谱，又厚了一册。' },
  },
  tai_zhu: {
    // V3.18（T4 补全 · 用户裁决「只补越国本地两位」，其中太栩真君原著已陨落 ⇒ 实补太祝一位）
    // 原著：「一门六真君……其中三位至今在位……太栩太昱陨落，余下最不起眼的就是这位太祝真君」；
    //   「只有这一位太祝真君从头到尾毫无声息，似乎从来没有出手」。
    // 原著未载其死、亦未裁其结局 ⇒ track 'B' + rewrite 'fate'（可改写），不设硬死亡年限。
    appearWindow: { from: 1 }, track: 'B', rewrite: 'fate', faction: 'hengzhu',
    keywords: ['量灾衡祸', '火术', '祝术'],
    giftTaste: { like: ['祝器', '祭文'], hate: ['纷争', '金羽宗'] },
    deathHandling: { fallback: 'decay', obituary: '衡祝道主太祝真君默坐而化。祝祭坛的香火，一时无人接得上。' },
  },
  wan_tiancang: {
    appearWindow: { from: 5 }, track: 'C', rewrite: 'fate', faction: 'wanjia',
    quests: ['sq_wanjia'], keywords: ['阵法玉简', '互市'], giftTaste: { like: ['玉简', '茶'], hate: ['空手'] },
    deathHandling: { fallback: 'decay', obituary: '万家坞堡之主万天仓殁。坞堡后来被汲家与郁家分了。' },
  },
  ji_xiushi: { track: 'C', rewrite: 'fate', faction: 'tangjin', quests: ['sq_st3'], keywords: ['镗金门', '金气'], deathHandling: { fallback: 'decay', obituary: '镗金门巡山修士毙于大黎山脚。北方的金气，短了一线。' } },

  // ===== 妖兽 / 散修（GDD-10 §3.9）=====
  snake_demon: { track: 'C', rewrite: 'fate', keywords: ['后山', '蛇蟒'], deathHandling: { fallback: 'decay', obituary: '后山蛇蟒已除。密林里安静了一个秋天。' } },
  tiger_demon: { track: 'C', rewrite: 'fate', keywords: ['大黎山', '虎妖'], deathHandling: { fallback: 'decay', obituary: '大黎山虎妖伏诛。山中妖兽各归其洞。' } },
  bandit: { track: 'C', rewrite: 'fate', keywords: ['古黎道', '劫修'], deathHandling: { fallback: 'decay', obituary: '古黎道劫修授首。商路的车马当夜就恢复了。' } },
};

/** 取人物卡元数据（无则返回空对象） */
export function cardMetaOf(id: string): NPCCardMeta {
  return NPC_CARD_META[id] || {};
}

/** 该 NPC 是否在给定年份可交互（GDD-10 appearWindow） */
export function isNpcActive(id: string, year: number): boolean {
  const w = NPC_CARD_META[id]?.appearWindow;
  if (!w) return true;
  return year >= w.from && (w.to === undefined || year <= w.to);
}

/** 已过世（原著硬死亡已到年份） */
export function isNpcScriptedDead(id: string, year: number): boolean {
  const d = NPC_CARD_META[id]?.deathYear;
  return d !== undefined && year > d;
}

/**
 * V3.11（NPC-08）：该 NPC 的生死是否由人物卡接管。
 * 为真时引擎**不得**用寿元/意外提前结束其性命——否则李木田（凡人寿元 70）会在 XJ6 老死，
 * 而人物卡的硬数据是 XJ20（GDD-09 年表）。原著人物的生死时点归策划，不归随机数。
 */
export function lifespanOwnedByCard(id: string): boolean {
  return NPC_CARD_META[id]?.deathYear !== undefined;
}

/** 该 NPC 是否受随机意外死亡影响（rewrite='none' 是红线：不得被随机改写生死） */
export function allowsRandomDeath(id: string): boolean {
  const rw = NPC_CARD_META[id]?.rewrite;
  if (rw === 'none') return false;
  return !lifespanOwnedByCard(id);
}

/** 讣告文案（GDD-10 §5：一句话，不独白） */
export function obituaryOf(id: string, fallback = ''): string {
  return NPC_CARD_META[id]?.deathHandling?.obituary || fallback;
}
