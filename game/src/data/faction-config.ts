/**
 * faction-config.ts — 三势力主角路线配置（V3.5，需求 4.3）
 * 望月李氏（家族·太阴）/ 清池宗（宗门·渌水）/ 赤礁岛（宗门·寒炁）
 * V3.5 变更：**删除紫烟门（紫炁）与萧氏（坎水）两条开局路线**——
 *   此二门在舆图中仍是地点（可前往、可拜会），但不再作为玩家出身的可选起点。
 * 势力、人物、地点均对齐原著设定（shili.json/human.json/势力数据）
 */

/**
 * V3.27（阶段 D / D3）：**出身模板池**。
 * 原为「三势力主角路线」，现扩展为「出身模板」并携带 籍贯 / 家世 / 灵根 / 初始资源，
 * 且标注**可用轨道**（`availableIn`）——见 `engine/track.ts` 与
 * `RRdoc/阶段D-双轨架空与信息分级-设计文档-V1.md` §4.2 B-1。
 * ⚠ 原有三条（望月李氏 / 清池宗 / 赤礁岛）**一字不改**（字段只增不改），
 *   且 `availableIn: ['A', 'B']`——在轨道 B 中作为「**剧本出身**」仍可选（设计文档 §4.2 行 6）。
 */
export type FactionId = 'lijia' | 'qingchi' | 'chijiao' | 'sanxiu' | 'hanmen';

/** V3.27（D3）：虚拟出身（仅轨道 B 可选，无原著势力依托） */
export type OriginFactionId = 'sanxiu' | 'hanmen';

/** 已下线的旧开局路线（V3.5）：仅用于旧存档解析（getFactionConfig 会返回 undefined） */
export type LegacyFactionId = 'ziyan' | 'xiaoshi';

export interface FactionConfig {
  id: FactionId;
  name: string;            // 势力名
  type: 'family' | 'sect';
  tag: string;             // 路线标签（家族线/宗门线）
  dao: string;             // 道统ID
  daoCn: string;
  location: string;        // 初始场景
  birth: string;           // 出身标签
  gongfa: string[];        // 开局已学功法（gid）
  mainGongfa: string;      // 主修功法
  lingshi: number;
  reputation: number;
  intro: string[];         // 开场日志文案（2条）
  desc: string;            // 选择界面描述
  bonus: string;           // 势力特色加成说明
  /**
   * V3.27（D3）：该模板可用轨道。
   * 'A' = 原著剧本；'B' = 推演架空。剧本出身在 B 轨仍可选（标注「剧本出身」，但不背主线义务）。
   */
  availableIn: ('A' | 'B')[];
  /**
   * V3.27（D3）：出身三要素 + 灵根。
   * · `homeland` 籍贯（场景 id，取 `data/scenes.ts`）
   * · `house`    家世：旧族 / 小族 / 宗门 / **散修** / **寒门**
   * · `root`     灵根名（文案层，实际影响见 `talentRoll`）
   * · `talentRoll` 初始天赋掷点区间（`engine` 侧按 `TALENT_REALM_CAP` 合法域 0..4）
   */
  origin: {
    homeland: string;
    house: string;
    root: string;
    talentRoll: [number, number];
  };
  /** V3.27（D3）：在非原生轨道下的标注（如「剧本出身」） */
  crossTrackNote?: string;
}

export const FACTION_CONFIGS: Record<FactionId, FactionConfig> = {
  lijia: {
    id: 'lijia', name: '望月李氏', type: 'family', tag: '家族线',
    dao: 'taiyin', daoCn: '太阴', location: 'wangyue_home', birth: '李家后辈',
    gongfa: ['gfa_taiyin_y1', 'gfa_taiyin_y2', 'gfa_taiyin_y3', 'gfa_yuzhen_y1'],
    mainGongfa: 'gfa_taiyin_y3',
    lingshi: 10, reputation: 10,
    intro: [
      '你，黎泾村李家后辈，被族中长辈唤入祠堂密室……',
      '玄珠符种降入丹田，灵窍开启，你踏上了修仙之路。',
    ],
    desc: '留守望月湖：玄鉴加持（请法/修裂痕/凝符种），李家四部养轮功法免费，本命太阴道。',
    bonus: '玄鉴加持 · 太阴本命道 · 李家四部养轮功法',
    availableIn: ['A', 'B'],
    origin: { homeland: 'wangyue_home', house: '旧族', root: '太阴灵根（本命道相合）', talentRoll: [2, 4] },
    crossTrackNote: '剧本出身',
  },
  qingchi: {
    id: 'qingchi', name: '清池宗', type: 'sect', tag: '宗门线',
    dao: 'lushui', daoCn: '渌水', location: 'xiuyue_zong', birth: '青池宗弟子',
    gongfa: ['gfa_xt_g54', 'gfa_xt_g55'],
    mainGongfa: 'gfa_xt_g54',
    lingshi: 30, reputation: 15,
    intro: [
      '你拜入青池宗青穗峰，师从峰主司元白。',
      '宗门藏经阁向你敞开，渌水一脉清浊沉浮，善遁变、隔绝灵识。',
    ],
    desc: '拜入青穗峰：师从司元白，藏经阁功法渠道，渌水道统；宗门义务缠身。',
    bonus: '藏经阁功法渠道 · 渌水道统 · 师承司元白',
    availableIn: ['A', 'B'],
    origin: { homeland: 'xiuyue_zong', house: '宗门', root: '渌水灵根（善遁变）', talentRoll: [2, 4] },
    crossTrackNote: '剧本出身',
  },
  chijiao: {
    id: 'chijiao', name: '赤礁岛', type: 'sect', tag: '宗门线',
    dao: 'hanqi', daoCn: '寒炁', location: 'chijiao_dao', birth: '赤礁岛弟子',
    gongfa: ['gfa_xt_g91', 'gfa_xt_g92'],
    mainGongfa: 'gfa_xt_g91',
    lingshi: 25, reputation: 8,
    intro: [
      '你出身南海赤礁岛，寒炁一脉，岛中并火与寒炁相激。',
      '岛主视你为亲传，传下寒炁功法；然此岛与李家有明方天石之仇。',
    ],
    desc: '南海赤礁岛：寒炁/并火道统，海礁灵产富足；与望月李家有宿仇。',
    bonus: '海礁灵产 · 寒炁道统 · 与李家有宿仇',
    availableIn: ['A', 'B'],
    origin: { homeland: 'chijiao_dao', house: '宗门', root: '寒炁灵根（耐极寒）', talentRoll: [2, 4] },
    crossTrackNote: '剧本出身',
  },
  // ===== V3.27（D3）：**架空出身模板**（仅轨道 B） =====
  // 依据：设计文档 §4.2 B-1「籍贯 / 家世 / 灵根 / 初始道途 / 初始资源 / 开场文案」，
  //   以及用户裁决 ②「保留李家旁支模板但不用字辈、不背主线」（望月李氏已在 B 轨以此身份可选）。
  sanxiu: {
    id: 'sanxiu', name: '游方散修', type: 'sect', tag: '散修线',
    dao: 'duijin', daoCn: '兑金', location: 'anli_county', birth: '游方散修',
    gongfa: ['gfa_duijin_z1', 'gfa_duijin_z2'],
    mainGongfa: 'gfa_duijin_z1',
    lingshi: 40, reputation: 0,
    intro: [
      '你没有族谱，也没有师门。包袱里一卷兑金残篇、几块灵石，就是全部家当。',
      '安黎县坊市人来人往——这一世的道，得你自己走出来。',
    ],
    desc: '游方散修：无族无门，起始灵石略丰而无人照拂；兑金一脉，锋芒自砺。',
    bonus: '无门无派（无所依亦无所拘） · 兑金道统 · 起始灵石 40',
    availableIn: ['B'],
    origin: { homeland: 'anli_county', house: '散修', root: '杂灵根（金气偏盛）', talentRoll: [1, 4] },
  },
  hanmen: {
    id: 'hanmen', name: '眉尺寒门', type: 'family', tag: '寒门线',
    dao: 'lushui', daoCn: '渌水', location: 'meichishan_dongfu', birth: '眉尺山寒门子弟',
    gongfa: ['gfa_xt_g56', 'gfa_xt_g57'],
    mainGongfa: 'gfa_xt_g56',
    lingshi: 12, reputation: 3,
    intro: [
      '眉尺山下的小族，姓在册上，人丁却只剩十来口。老宅的匾额还是几十年前的字。',
      '族中长辈把最后一枚聚气丹塞进你手里：「去吧，别像我们一样，困在这山里。」',
    ],
    desc: '眉尺寒门：小族破落，家底薄而人情厚；渌水一脉，善守而能遁。',
    bonus: '族亲傍身（小幅声望） · 渌水道统 · 起始灵石 12',
    availableIn: ['B'],
    origin: { homeland: 'meichishan_dongfu', house: '小族', root: '渌水灵根（清浊自分）', talentRoll: [1, 3] },
  },
};

export const FACTION_LIST: FactionConfig[] = Object.values(FACTION_CONFIGS);

/**
 * V3.27（D3）：按**轨道**过滤可选出身模板（选择界面唯一数据源）。
 * 轨道 A：只出 `availableIn` 含 'A' 者（即原著三条）；
 * 轨道 B：全部（其中原著三条带 `crossTrackNote='剧本出身'`，玩家可辨）。
 */
export function templatesForTrack(track: 'A' | 'B'): FactionConfig[] {
  return FACTION_LIST.filter(f => f.availableIn.includes(track));
}

/** V3.27（D3）：灵根掷点（在模板区间内取整数；区间已保证落在 `TALENT_REALM_CAP` 合法域 0..4） */
export function rollTalentOf(f: FactionConfig, rng: () => number = Math.random): number {
  const [lo, hi] = f.origin?.talentRoll ?? [2, 2];
  const a = Math.max(0, Math.min(4, lo));
  const b = Math.max(a, Math.min(4, hi));
  return a + Math.floor(rng() * (b - a + 1));
}

/** V3.5：兼容解析（含已下线的紫烟门/萧氏旧档），返回 undefined 表示该路线已移除 */
export function getFactionConfig(id: string): FactionConfig | undefined {
  return FACTION_CONFIGS[id as FactionId];
}

/** 旧档路线归一：紫烟门/萧氏 → 望月李氏（保证旧存档可继续） */
export function normalizeFactionId(id?: string): FactionId {
  if (id === 'lijia' || id === 'qingchi' || id === 'chijiao') return id;
  // V3.27（D3）：架空出身原样保留（旧档不会出现这两个值，故不影响旧档兼容）
  if (id === 'sanxiu' || id === 'hanmen') return id;
  return 'lijia';
}
