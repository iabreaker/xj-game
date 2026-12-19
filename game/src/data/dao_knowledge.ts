/**
 * dao_knowledge.ts — 道途关系图谱（知识迷雾）· V3.19（T5）
 *
 * 原著依据【A】：「渌水与牝水有闰」是**价值连城的情报**；
 *   「三宗七门堂堂金丹道统，也没有一本功法、典籍能明确求取余位与闰位」。
 * ⇒ 可借闰的对应关系在天下间是**稀缺知识**，玩家默认不知道哪些道可以互相借闰。
 *
 * 设计口径（用户裁决 2 的延伸）：
 *   · 引擎判定（`canIntercalary`）**照常工作**——避免玩家"不明不白被无门毒死"；
 *     迷雾只作用于**信息可见性与提示分级**，不改变物理规则。
 *   · 已知关系 → 「✓ 可借闰（对炁/同根远亲/五德映照）」；未知但实际可闰 → 「？ 道途关系未明（可尝试，成败自付）」；
 *     相冲（禁配）→ 照旧红字直说（这类关系是常识，不设迷雾）。
 *   · 未知时求金面板的结构预判降级为「结构疑似闰位，未经证实」。
 *
 * 本模块**零 store 依赖**（只依赖 daotong 数据层），可被 UI / 引擎 / 门禁共用。
 */

import { ALL_DAO, relationKind, canIntercalary, getDaoTong, type DaoRelation } from './daotong';

/** 有序对键：`本道::外道`（设计明确"有序对"，方向即玩家视角） */
export function relKey(own: string, other: string): string {
  return `${own}::${other}`;
}

export function parseRelKey(key: string): { own: string; other: string } | null {
  const [own, other] = String(key || '').split('::');
  return own && other ? { own, other } : null;
}

/** 是否已知「本道 → 外道」可借闰的关系 */
export function isRelationKnown(known: string[] | undefined, own: string, other: string): boolean {
  if (!own || !other) return false;
  return (known || []).includes(relKey(own, other));
}

/** 关系的中文类型（复用 daotong 判定；'无'/'禁配' 表示不可借闰） */
export function relationKindOf(own: string, other: string): DaoRelation {
  return relationKind(own, other);
}

/** 某道的全部**可借闰**外道（引擎口径，不受迷雾影响） */
export function intercalaryCandidatesOf(own: string): string[] {
  if (!own) return [];
  return ALL_DAO.map(d => d.id).filter(id => id !== own && canIntercalary(own, id));
}

/** 尚未探明的可借闰关系 Keys（迷雾里的那些） */
export function unknownRelationKeys(own: string, known: string[] | undefined): string[] {
  return intercalaryCandidatesOf(own)
    .map(other => relKey(own, other))
    .filter(k => !(known || []).includes(k));
}

/** 已探明关系的中文描述（图谱/提示用） */
export function relationLabel(key: string): string {
  const p = parseRelKey(key);
  if (!p) return key;
  const nameOf = (id: string) => getDaoTong(id)?.name || id;
  const kind = relationKindOf(p.own, p.other);
  const text = kind === '对炁' ? '对炁' : kind === '同根远亲' ? '同根远亲' : kind === '五德映照' ? '五德映照' : kind;
  return `${nameOf(p.own)} → ${nameOf(p.other)}（${text}）`;
}

/**
 * 知识解锁渠道目录（四条，原著皆有依据）。
 * ⚠ 定价与门槛集中在此，UI 与门禁不得各写一份。
 */
export const KNOWLEDGE_CHANNELS = {
  /** ① 古籍残卷：坊市/藏经阁可购，价格见 items.ts `dao_rel_juan` */
  guji: { id: 'guji', name: '古籍残卷', via: '研读《道途关系残卷》', costText: '灵石' },
  /** ② 真君指点：须关系门槛 + 消耗人情（走对话树/现有交互） */
  zhiren: { id: 'zhiren', name: '真君指点', via: '真君指点', costText: '人情', relReq: 60 },
  /** ③ 仙功兑换（T10）：单条关系 80 仙功 */
  xiangong: { id: 'xiangong', name: '仙功兑换', via: '仙功兑换', costText: '80 仙功', price: 80 },
  /** ④ 机缘亲历：剧情事件白送（S17 谛琰之闰范式） */
  plot: { id: 'plot', name: '机缘亲历', via: '亲历所见', costText: '—' },
} as const;

export type KnowledgeChannel = keyof typeof KNOWLEDGE_CHANNELS;

/** 仙功兑换单条关系的定价（T10 消费表引用此处，避免两处口径） */
export const RELATION_XIANGONG_PRICE = KNOWLEDGE_CHANNELS.xiangong.price;

/**
 * 从「未探明」里挑一条揭示（渠道所得皆为**真实**关系——古籍/真君/仙功不会骗人，
 * 这与求金法可以是假的（T3）不同：关系是客观事实，法是有意为之的陷阱）。
 * @param rnd 可注入随机数（门禁固定种子用）
 */
export function pickUnknownRelation(own: string, known: string[] | undefined, rnd: () => number = Math.random): string | null {
  const pool = unknownRelationKeys(own, known);
  if (!pool.length) return null;
  return pool[Math.floor(rnd() * pool.length)] ?? pool[0];
}
