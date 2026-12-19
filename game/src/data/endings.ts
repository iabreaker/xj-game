/**
 * endings.ts — 结局表（V3.21 · T11 新建）
 *
 * 本作此前**没有结局表**：死亡只走 `death_outcomes.ts` 的分档文案，而「道胎证道」这类
 * **荣耀型结局**无处落账。T11 的验收要求「结局表新增『道胎证道』终局条目」，故补此表。
 *
 * ⚠ 判定顺序即优先级（由上而下取第一个命中者）：
 *   ① 道胎证道（`worldFlags.ending_daotai`，由 `player.attemptDaotai()` 成功时写入）
 *   ② 道胎之门已闭（`daotaiFailed`：金性崩，金丹犹在、路止于此——**不是死亡结局**）
 *   ③ 身死道消（通用死亡）
 *   ④ 未竟（默认：仍在路上）
 */

export type EndingKind = 'glory' | 'closed' | 'death' | 'ongoing';

export interface Ending {
  id: string;
  name: string;
  kind: EndingKind;
  /** 结局正文（一句定调） */
  text: string;
  /** 依据（A 原著 / B 推 / C 项目实现） */
  src: string;
}

export const ENDINGS: Ending[] = [
  {
    id: 'daotai',
    name: '道胎证道',
    kind: 'glory',
    text: '一纪有竭，而你的路没有。道胎已成——从今往后，天上那几位再看向望月湖时，看的不只是一族。',
    src: '【A】混一金丹妙法「持果而兼余，存位而得闰」；【C】GDD-09 §7.5 终局条件',
  },
  {
    id: 'daotai_closed',
    name: '道胎之门已闭',
    kind: 'closed',
    text: '金性崩于最后一步。你仍是金丹，仍能镇一族、据一地，只是那道门不会再开了。',
    src: '【C/GDD-09 §7.5】失败「金性崩，跌落金丹，终身止步」（不死）',
  },
  {
    id: 'death',
    name: '身死道消',
    kind: 'death',
    text: '修道一世，终究要还。你的名字留在族谱上，余下的交给后来人。',
    src: '【A】原著求金铁律：求金不成即死',
  },
  {
    id: 'ongoing',
    name: '未竟',
    kind: 'ongoing',
    text: '路还长。',
    src: '【C】默认态：既未证道、亦未身死',
  },
];

export interface EndingInput {
  /** 世界旗标（含 ending_daotai） */
  flags?: Record<string, boolean>;
  dead?: boolean;
  daotaiFailed?: boolean;
}

/** 唯一判定口径（UI 与门禁共用） */
export function resolveEnding(input: EndingInput): Ending {
  const { flags, dead, daotaiFailed } = input;
  if (flags?.['ending_daotai']) return ENDINGS[0];
  if (daotaiFailed) return ENDINGS[1];
  if (dead) return ENDINGS[2];
  return ENDINGS[3];
}
