/**
 * seats.ts — 果位席位注册表（V3.18 · T4）
 *
 * 结构（B 级口径，标【推】；结构本身在模拟器 `seatRegistry` 中已固化）：
 *   每道途一组席位：**正位 ×1 / 余位 ×3 / 闰位 ×6**。
 *   · 正位 = 本道纯正五上位登果（天下唯一）
 *   · 余位 = 本道 ≥3 上位 + ≥1 下位（果位有主时的次第之选）
 *   · 闰位 = 借关联道途「四根一显」登位（外道须可借闰）
 *   A 级依据（原著）：席位有主则后来者受制（渌水真君压制迟步梓，「连余位都不希望你证」）；
 *   席位空悬 + 金性遗留可登（天武真炁果位空悬，可登余位）。
 *
 * ⚠ 初始占用纪律（用户裁决 2026-09-23：按 GDD-09 §2.2 年表重排）：
 *   1. 只落**证据确凿**的席位（原著/世界人物表 + GDD-03 §3.3 双重坐实）；
 *   2. 世界人物表里的「道金 / 北水 / 虹火 / 阴阳」等称谓**不是** daotong.ts 的 58 道 id，
 *      **严禁机械映射**（两套互不相通的 id 口径不得硬做映射）——一律记入 `UNMAPPED_SEAT_NOTES`
 *      并保留原文，待人工裁决；
 *   3. 原著已明载「果位空悬」者（天武真君之真炁）只写 `VACANT_SEAT_NOTES`，**不占位**；
 *   4. 占位者三级分类见 `HOLDER_KIND`（M2）：interactive=进 npcs.ts 可交互 / nominal=挂名不可交互 /
 *      deceased=原著已殁（不得作为占位者）。
 */

import { ALL_DAO } from './daotong';

export type SeatType = 'positive' | 'residual' | 'intercalary';

export interface SeatSlot {
  /** 占位者显示名（null=空悬） */
  holder: string | null;
  /** 占位者实体 id（world_figures 名 / npcs.ts 的 id / 'player'）；挂名者为 null */
  holderId?: string | null;
  /** 占位起始年（玄鉴纪年 XJ；用于「开局时刻该席位是否已有主」） */
  sinceYear?: number;
  note?: string;
}

export interface DaoSeats {
  positive: SeatSlot;
  residual: SeatSlot[];
  intercalary: SeatSlot[];
}

export type SeatRegistry = Record<string, DaoSeats>;

/** 席位布局（每道）——改动即影响所有道的容纳上限 */
export const SEAT_LAYOUT = { positive: 1, residual: 3, intercalary: 6 } as const;

export const SEAT_CN: Record<SeatType, string> = {
  positive: '正位',
  residual: '余位',
  intercalary: '闰位',
};

/** M2 占位者三级分类（缺省按 nominal 处理） */
export type HolderKind = 'interactive' | 'nominal' | 'deceased';
export const HOLDER_KIND: Record<string, HolderKind> = {
  // interactive = 在 `npcs.ts` 有可交互实体（必须带 holderId，否则死亡不会释放席位）
  '太元真君': 'interactive',   // 张元禹，金羽宗；越国霸主（NPC: zhang_yuanyu）
  '太青真君': 'interactive',   // 杜青，青池宗渌水真君（NPC: du_qing）
  '太祝真君': 'interactive',   // 太祝，衡祝道主（NPC: tai_zhu；原著「毫无声息」的深居者）
  '御世帝君': 'nominal',   // 李乾元，魏太祖（明阳）
  '上元真君': 'nominal',   // 合真道（玉真）
  '太栩真君': 'nominal',   // 紫烟门（紫炁）
  '太越真君': 'nominal',   // 修越宗（执孛）
  '须相真君': 'nominal',   // 通玄宫（宝土）
  '赵昭武帝': 'nominal',   // 父戚延（身夔）
  '少阳魔君': 'nominal',   // 剡离，紫台玄榭宗
  '真螭': 'nominal',       // 东海蛟宫（合水）
  '听鸣尊者': 'nominal',   // 雷云寺（玄雷余位）
};

export interface SeatSeed {
  dao: string;
  seat: SeatType;
  holder: string;
  sinceYear: number;
  /**
   * 占位者的**实体 id**（`npcs.ts` 的 id 或 'player'）。
   * ⚠ 只要该占位者在 `npcs.ts` 里有实体，就**必须填写**——否则此人身故时
   * `releaseSeatsOf(npcId)` 匹配不到，席位永远占着（世界腐烂）。门禁有断言把守。
   */
  holderId?: string;
  /** 证据出处（原著 / 世界人物表 / GDD-03） */
  src: string;
}

/**
 * 初始占用种子表（curated，非生成）。
 * 每条都需可追溯到「原著载明」或「世界人物表 + GDD-03 双重坐实」。
 */
export const SEAT_SEED: SeatSeed[] = [
  // ===== 五德·金 =====
  { dao: 'duijin', seat: 'positive', holder: '太元真君', holderId: 'zhang_yuanyu', sinceYear: 0, src: 'GDD-03 §3.3（兑金·太元真君被占）+ 世界人物表' },
  // ===== 五德·水 =====
  { dao: 'lushui', seat: 'positive', holder: '太青真君', holderId: 'du_qing', sinceYear: 0, src: '原著（渌水果位有主，迟步梓被迫求牝水闰位）+ 世界人物表' },
  { dao: 'heshui', seat: 'positive', holder: '真螭', sinceYear: 0, src: '世界人物表（道胎巅峰·合水+渌水果位，原著「渌解合水」）' },
  // ===== 阴阳 =====
  { dao: 'mingyang', seat: 'positive', holder: '御世帝君', sinceYear: 0, src: 'GDD-03 §3.3（明阳·李乾元被占）' },
  { dao: 'shaoyang', seat: 'positive', holder: '少阳魔君', sinceYear: 0, src: '世界人物表（剡离·三分少阳）' },
  // ===== 并古 =====
  { dao: 'yuzhen', seat: 'positive', holder: '上元真君', sinceYear: 0, src: '世界人物表（合真道）' },
  { dao: 'hengzhu', seat: 'positive', holder: '太祝真君', holderId: 'tai_zhu', sinceYear: 0, src: '原著「一门六真君……三位至今在位，太栩太昱陨落，余下最不起眼的就是这位太祝真君」+ 世界人物表' },
  { dao: 'zhibo', seat: 'positive', holder: '太越真君', sinceYear: 0, src: '世界人物表（修越宗；修越=执孛别称）' },
  { dao: 'shenkui', seat: 'positive', holder: '赵昭武帝', sinceYear: 0, src: '世界人物表（空证·身夔）' },
  // ===== 五德·土 =====
  { dao: 'baotu', seat: 'positive', holder: '须相真君', sinceYear: 0, src: '世界人物表（通玄宫）' },
  // ===== 三雷（余位） =====
  { dao: 'xuanlei', seat: 'residual', holder: '听鸣尊者', sinceYear: 0, src: '世界人物表（玄雷·听鸣余位，雷云寺）' },
];

/** 原著明载「果位空悬」者——不占位，作为可登余位/闰位的剧情钩子 */
export const VACANT_SEAT_NOTES: { dao: string; seat: SeatType; note: string; src: string }[] = [
  {
    dao: 'zhenqi', seat: 'positive',
    note: '天武真君已殁，真炁果位空悬，仅遗金性在世间流转——原著明写「此果位空悬……再不济也登个余位」。',
    src: '原著（真炁·天武真炁神煞性遗留之金性）',
  },
  {
    // V3.18 纠偏：初版曾把紫炁正位记作被「太栩真君」所占，经原著核查**太栩已陨落**，故改为空悬。
    dao: 'ziqi', seat: 'positive',
    note: '太栩真君已陨落（原著「太栩太昱陨落」「若非两位前后身谢天地，恐怕青松道统还能再成事」），紫炁正位空悬。',
    src: '原著（重明六子/青松道统条）',
  },
];

/**
 * 世界人物表中**无法映射到 58 道 id** 的席位称谓。
 * ⚠ 按项目红线：两套互不相通的 id 口径不得硬做映射（映射表一定会腐烂），故只记录不落位。
 * 待人工裁决（或原著考据确认）后再补进 SEAT_SEED。
 */
export const UNMAPPED_SEAT_NOTES: { holder: string; detail: string; reason: string }[] = [
  { holder: '道金真君', detail: '【道金】果位（颜华王氏，「三金之首」）', reason: '「道金」不在 58 道 id 内（五德·金为兑/逍/齐/库/庚），疑为果位异称，待考' },
  { holder: '妙道化生真君', detail: '【北水】果位（东海诸道）', reason: '「北水」不在 58 道 id 内（水德为坎/府/合/牝/渌），待考' },
  { holder: '天一真君', detail: '【北水】果位（东海诸道）', reason: '同上；且与上一条同称北水果位，本身即冲突，须考订' },
  { holder: '虹鸾', detail: '【虹火】果位（太室山·同心樗，「虹火为尊」）', reason: '58 道中有「虹霞」，但「虹火」是否为同一道无据，待考' },
  { holder: '崔彦 上曜真君', detail: '【阴阳】上曜余位（昭元仙府）', reason: '「阴阳」是分组名、非具体道途 id，无法定位到某一道的余位' },
];

/** 空席位工厂 */
function emptySlot(): SeatSlot {
  return { holder: null, holderId: null };
}

/** 构造全空注册表（每次调用返回**深拷贝**，避免存档间共享对象） */
export function buildEmptySeats(): SeatRegistry {
  const reg: SeatRegistry = {};
  for (const d of ALL_DAO) {
    reg[d.id] = {
      positive: emptySlot(),
      residual: Array.from({ length: SEAT_LAYOUT.residual }, emptySlot),
      intercalary: Array.from({ length: SEAT_LAYOUT.intercalary }, emptySlot),
    };
  }
  return reg;
}

/**
 * 构造初始注册表（开局占用快照）。
 * @param startYear 开局年（玄鉴纪年，游戏 = XJ1）；只落 `sinceYear <= startYear` 的种子
 */
export function buildInitialSeats(startYear = 1): SeatRegistry {
  const reg = buildEmptySeats();
  for (const s of SEAT_SEED) {
    if (s.sinceYear > startYear) continue;
    const seats = reg[s.dao];
    if (!seats) continue;                    // 道途 id 不存在 ⇒ 跳过（由门禁断言兜住）
    const slot: SeatSlot = {
      holder: s.holder,
      holderId: s.holderId ?? null,
      sinceYear: s.sinceYear,
      note: s.src,
    };
    if (s.seat === 'positive') {
      seats.positive = slot;
    } else {
      const list = s.seat === 'residual' ? seats.residual : seats.intercalary;
      const idx = list.findIndex(x => x.holder === null);
      if (idx >= 0) list[idx] = slot;
    }
  }
  return reg;
}

/** 深浅拷贝（存档读入/写出边界用；Pinia state 不得直接引用常量表） */
export function cloneSeats(reg: SeatRegistry): SeatRegistry {
  const out: SeatRegistry = {};
  for (const [dao, s] of Object.entries(reg || {})) {
    out[dao] = {
      positive: { ...s.positive },
      residual: s.residual.map(x => ({ ...x })),
      intercalary: s.intercalary.map(x => ({ ...x })),
    };
  }
  return out;
}
