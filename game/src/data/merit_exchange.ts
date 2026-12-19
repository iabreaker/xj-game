/**
 * merit_exchange.ts — 仙功司兑换目录 · V3.19（T10）
 *
 * 原著依据【A】：迟步梓以 **641 道仙功**换真君指点与更贴合道途的功法；「仙功初具」方可上天求道。
 *
 * 经济分层（本版确立，写入 SUP-01 口径）：
 *   · 灵石 → 买物（法器/丹药/材料）
 *   · 月华 → 养修（吐纳、闭关、突破）
 *   · **仙功 → 买「道」（知识、法、指点、情报）**
 *
 * ⚠ 本目录经 `shops.ts` 复用既有商店框架（`ShopEntry.kind='merit'`），**不新造商店系统**；
 *   条目实现在 `ShopModal.vue` 的 `buyMerit()` 按 id 分派。
 *   「权柄情报」（60）依赖 T8，待 V3.20 接入后加入本表——此处不预先占位（防「配而不用」）。
 */

export interface MeritEntry {
  id: string;
  name: string;
  xiangong: number;
  realmReq: number;
  /** 一句话说明（UI 与门禁共用同一文案来源） */
  desc: string;
}

export const MERIT_EXCHANGE: MeritEntry[] = [
  {
    id: 'qiu_jin_zhidian',
    name: '求金指点',
    xiangong: 80,
    realmReq: 8,
    desc: '司中长老为你点破一桩道途关系（探明 1 条本道可借闰外道，T5 图谱）',
  },
  {
    id: 'xiangong_jianding',
    name: '仙功鉴定',
    xiangong: 50,
    realmReq: 9,
    desc: '代鉴所持求金法真伪与匹配度（必中，不受道行限制）',
  },
  {
    id: 'qiu_jin_fa_zhiren',
    name: '求金法·真君代撰',
    xiangong: 300,
    realmReq: 9,
    desc: '请真君按你的五门结构代撰一篇求金法（《魏裔求金法》，匹配度 70%）',
  },
  {
    id: 'ben_dao_gongfa',
    name: '本道功法玉简',
    xiangong: 150,
    realmReq: 8,
    desc: '本道五品以上功法玉简（仙功渠道；与灵石/月华渠道并行）',
  },
];

export function getMeritEntry(id: string): MeritEntry | undefined {
  return MERIT_EXCHANGE.find(m => m.id === id);
}
