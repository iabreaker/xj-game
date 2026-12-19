/**
 * engine/qiujin.ts — 求金结构判定（V3.17 · T2）
 *
 * 定位：紫府→金丹「求金」的**纯函数层**——不依赖任何 store，可被玩家侧（player store）、
 * NPC 侧（npc_ai）与测试/门禁脚本共同调用。求金逻辑从 `stores/player.ts` 抽离到此处，
 * 避免继续在 1100+ 行的 store 里膨胀。
 *
 * 原著口径（A 级）：
 *   · 求金须五门神通成结构，结构决定登哪一类席位。
 *   · 正位=五道全为本道上位（本道纯正之果，天下唯一）。
 *   · 余位=本道内混入下位（「再不济也登个余位」——天武真炁果位空悬、金性遗留语境）。
 *   · 闰位=四根本道上位 + 一门**有关系的外道上位**（「渌水与牝水有闰」；外道须可借闰，相冲不得）。
 *   · 无门=结构断裂 → 金性反噬（求金不成即死，紫金道红线）。
 *
 * 资料库口径（B 级，标【推】）：模拟器 `pickDivineTarget` 明确
 *   「前三门严格锁定本道上位；第 4、5 门才允许同道下位与有法理关系的外道上位」，
 *   且「三上以上混本道下位→余位；完全无道论关系的外道不会凭空拼成金位」。
 */

import type { Shentong } from '@/data/shentong';
import { canIntercalary } from '@/data/daotong';

export type SeatType = '正位' | '余位' | '闰位';

export interface QiuJinStructure {
  type: SeatType | '无门';
  /** 闰位锚定的外道 id / 名（仅闰位有） */
  anchorDao?: string;
  anchorDaoName?: string;
  /** 结构计数（UI 诊断与门禁断言用） */
  upper: number;      // 本道上位
  lower: number;      // 本道下位
  external: number;   // 外道神通数（不分位阶）
  /** 无门原因（E3「失败不冤枉」：必须能告诉玩家缺什么） */
  reason?: string;
}

/** 席位成功率修正：正位最高、余位中性、闰位借道显闰更难 */
export const SEAT_RATE_MOD: Record<SeatType, number> = {
  '正位': 0.05,
  '余位': 0,
  '闰位': -0.05,
};

export const SEAT_LABEL: Record<SeatType, string> = {
  '正位': '本道正果（天下唯一）',
  '余位': '本道余位（果位有主时的次第之选）',
  '闰位': '借外道显闰',
};

/** 求金所需门数（原著：五门神通成结构） */
export const QIUJIN_NEED = 5;

/** 本道上位至少几门才可能成「余位」（资料库口径：三上以上混本道下位） */
export const RESIDUAL_MIN_UPPER = 3;

/**
 * 五门神通 → 求金结构。**纯函数**：不读 store、不掷随机。
 * @param dao 玩家/NPC 本道 id
 * @param sts 已修成的五门神通（可为任意顺序）
 */
export function qiuJinStructureOf(dao: string | undefined, sts: Shentong[]): QiuJinStructure {
  const own = dao ? sts.filter(s => s.dao === dao) : [];
  const upper = own.filter(s => s.tier === 'upper').length;
  const lower = own.filter(s => s.tier === 'lower').length;
  const external = dao ? sts.filter(s => s.dao !== dao) : sts;
  const base = { upper, lower, external: external.length };

  if (!dao) return { type: '无门', ...base, reason: '尚未定道（未采气择道）' };
  if (sts.length < QIUJIN_NEED) {
    return { type: '无门', ...base, reason: `五门未满（${sts.length}/${QIUJIN_NEED}）` };
  }

  // ① 纯本道
  if (external.length === 0) {
    if (upper === QIUJIN_NEED && lower === 0) return { type: '正位', ...base };
    if (upper >= RESIDUAL_MIN_UPPER && lower >= 1) {
      // 余位：本道内混下位（上位 3~4 + 下位 1~2）
      return { type: '余位', ...base };
    }
    return {
      type: '无门', ...base,
      reason: `本道上位不足 ${RESIDUAL_MIN_UPPER} 门（现 ${upper} 门）——下位神通不能独撑位序`,
    };
  }

  // ② 一门外道 → 闰位候选（须为上位，且与本道有闰、不相冲）
  if (external.length === 1) {
    const ext = external[0];
    if (upper !== 4 || lower !== 0) {
      return {
        type: '无门', ...base,
        reason: `借闰须「四根本道上位 + 一门外道」（现本道上位 ${upper} / 本道下位 ${lower}）`,
      };
    }
    if (ext.tier === 'lower') {
      return { type: '无门', ...base, reason: '外道须为**上位**神通——下位法意不足以引闰' };
    }
    if (!canIntercalary(dao, ext.dao)) {
      return { type: '无门', ...base, reason: `${ext.daoName}与本道无闰可借（相冲或无道论关系）` };
    }
    return { type: '闰位', ...base, anchorDao: ext.dao, anchorDaoName: ext.daoName };
  }

  // ③ 多门外道：结构必然断裂
  return {
    type: '无门', ...base,
    reason: `外道 ${external.length} 门——至多一门可借闰，多则位序断裂`,
  };
}

/** 结构 → 面板用一句话（含计数与诊断，E1「玩家能背出自己还差什么」） */
export function structureHint(s: QiuJinStructure): string {
  if (s.type === '无门') return `无门（本道上位 ${s.upper} / 本道下位 ${s.lower} / 外道 ${s.external}）——${s.reason || '结构不合'}`;
  const tail = s.type === '闰位' && s.anchorDaoName ? `（借${s.anchorDaoName}显闰）` : '';
  return `${s.type}${tail}——本道上位 ${s.upper} / 本道下位 ${s.lower} / 外道 ${s.external}`;
}
