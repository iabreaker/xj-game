/**
 * npc_visibility.ts — NPC 信息分级（V3.26 · 阶段 D / D6 · 用户意见 1.10）
 *
 * 需求原文：「NPC 人物要隐藏，不做全量展示，**紫府才开放**」。
 * 实施前实证：`SceneView` 的在场列表对**所有** NPC 渲染 `功法 / 仙基 / 神通 / 本季活动 / 年度目标 / 关系标签`，
 *   `FactionPanel`「天下人物」列出此世**已入局的所有人** ⇒ 胎息期修士就能读遍在场者的功法与神通，
 *   直接削弱「境界差异感」。
 *
 * ⚠ **三条纪律**（设计文档裁决 3）：
 *   1. 本模块属**渲染层**：只决定"界面上能读到什么"，**不得**参与任何判定。
 *      对话节点树 `hidden`/`hint`、好感门槛 > 冷却门槛、`DIALOGUE_FLAGS` 白名单一律不动（铁律 17）。
 *   2. **白名单**而非黑名单：新增字段默认**不可见**，必须显式登记进 `NPC_DETAIL_TIER` 才会露出
 *      （这是"配而不用"的反向防护：默认关闭、显式打开）。
 *   3. 分级**单调**：境界越高可见集越大（紫府 ⊇ 筑基 ⊇ 胎息/练气）。
 */

/** 可分级字段 id —— **唯一白名单**（未登记字段在**所有**等级下都不可见） */
export const NPC_FIELDS = [
  'name',       // 姓名（低境可能只知道"某姓修士"）
  'appearance', // 一句外貌
  'attitude',   // 大致态度
  'realm',      // 境界
  'dao',        // 道途
  'hostile',    // 是否敌对
  'gongfa',     // 功法
  'xianji',     // 仙基
  'shentong',   // 神通
  'activity',   // 本季活动
  'goal',       // 年度目标
  'relation',   // 关系标签（好感）
] as const;

export type NpcField = (typeof NPC_FIELDS)[number];

export interface NpcDetailTier {
  /** 玩家境界下限（`realmOf().level`） */
  realmMin: number;
  id: string;
  name: string;
  /** 该等级起可见的字段（**跨等级累加**：见 `visibleFieldsOf`） */
  adds: NpcField[];
  /** 一句话说明（面板提示用） */
  note: string;
}

/**
 * 分级表（依需求原文三档：胎息/练气 → 筑基 → 紫府）。
 * ⚠ 顺序即层级，`realmMin` 必须递增。
 */
export const NPC_DETAIL_TIER: NpcDetailTier[] = [
  {
    realmMin: 0, id: 'mortal', name: '凡目',
    adds: ['name', 'appearance', 'attitude'],
    note: '只看得出一个人站在你面前。',
  },
  {
    realmMin: 7, id: 'qi', name: '识气',
    adds: [],
    note: '练气之后仍是凡目所及——境界不到，看不出深浅。',
  },
  {
    realmMin: 8, id: 'zhuji', name: '观相',
    adds: ['realm', 'dao', 'hostile'],
    note: '筑基之后能观其气机相貌：境界、道途、是敌是友。',
  },
  {
    realmMin: 9, id: 'zifu', name: '照心',
    adds: ['gongfa', 'xianji', 'shentong', 'activity', 'goal', 'relation'],
    note: '紫府之后心镜通明：功法、仙基、神通、行止与亲疏，一览无余。',
  },
];

/** 该玩家境界下的**最高可达层级** */
export function tierIndexForRealm(realm: number): number {
  let idx = 0;
  for (let i = 0; i < NPC_DETAIL_TIER.length; i++) {
    if (realm >= NPC_DETAIL_TIER[i].realmMin) idx = i;
  }
  return idx;
}

/** 该玩家境界下可见的字段集合（**累加**，故天然单调） */
export function visibleFieldsOf(realm: number): NpcField[] {
  const idx = tierIndexForRealm(realm);
  const out = new Set<NpcField>();
  for (let i = 0; i <= idx; i++) for (const f of NPC_DETAIL_TIER[i].adds) out.add(f);
  return [...out];
}

/** 单字段可见性（UI 与门禁共用的唯一判据） */
export function canSeeField(realm: number, field: NpcField): boolean {
  return visibleFieldsOf(realm).includes(field);
}

/** 当前层级的名称与说明（面板提示「你现在看得到什么」） */
export function tierLabelOf(realm: number): { name: string; note: string } {
  const t = NPC_DETAIL_TIER[tierIndexForRealm(realm)];
  return { name: t.name, note: t.note };
}

/**
 * 低境看高境的**估测**文案：不给出确定境界差，只给"似乎"的层级描述。
 * 仅在"看不到精确境界"（未达 `zhuji`）且对方境界高于自己时使用。
 */
export function blurRealmText(targetRealm: number, playerRealm: number): string {
  if (targetRealm >= playerRealm + 2) return '气度深不可测，看不真切';
  if (targetRealm > playerRealm) return '似在你之上';
  if (targetRealm === playerRealm) return '与你相若';
  return '似在你之下';
}

/**
 * 「天下人物」是否开放全貌：**紫府起**（`realmMin: 9`）。
 * 紫府之前只公示"你已知的势力与传闻人物"（由调用方决定数据来源）。
 */
export function worldRosterUnlocked(realm: number): boolean {
  return realm >= 9;
}
