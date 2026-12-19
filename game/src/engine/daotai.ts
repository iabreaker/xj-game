/**
 * engine/daotai.ts — 道胎晋升（V3.21 · T11，现阶段终局目标）
 *
 * 证据分级：
 *   · 【A 原著】『混一金丹妙法』「持果而兼余，存位而得闰」——**持果位为本、兼余位/存闰位加码**；
 *     「道胎之境，太久未有人修成」——稀缺性（本作世界仅 2 位道胎，故 **NPC 道胎本版本不做**）。
 *   · 【B 推】金丹百余年后再求、成算 10~30%、**此生唯一**——模拟器/设定框架，非原著明文。
 *   · 【C/GDD-09 §7.5】门槛「金丹巅峰 + 道行达标 + 玄鉴裂痕 ≤2」；失败「金性崩，跌落金丹，终身止步」。
 *
 * ⚠ **裂痕语义方向（本版校正）**：`PlayerState.mirrorCracks` 是「**已修复**数（0..7）」，
 *   故 GDD 所说「玄鉴裂痕 ≤ 2」= **未修复的裂痕 ≤ 2** ⇔ `mirrorCracks >= 5`。
 *   凡涉及裂痕的判定一律用 `unresolvedCracks()` 换算，禁止直接比较 `mirrorCracks <= 2`（方向会反）。
 *
 * 本模块为**纯函数层**，不依赖 store。
 */

export const DAOTAI = {
  /** 硬门槛：道行 */
  daoxingMin: 20000,
  /** 道行加成阈值（≥ 此值 +0.05） */
  daoxingBonusAt: 30000,
  /** 玄鉴**未修复**裂痕上限（≤2，即已修复 ≥5） */
  cracksUnresolvedMax: 2,
  /** 兼持席位（余位/闰位）每席 +0.04，至多 4 席 */
  seatBonus: 0.04,
  seatMax: 4,
  /** 本道权柄**合道**每柄 +0.02，至多 6 柄 */
  authorityBonus: 0.02,
  authorityMax: 6,
  /** 道行达标加成 / 混一金丹妙法加成 */
  daoxingTierBonus: 0.05,
  hunyuanBonus: 0.05,
  /** 成算基线（B 级下限）与夹逼区间（GDD 口径 10~30%，上限放宽到 40%） */
  base: 0.10,
  min: 0.05,
  max: 0.40,
} as const;

/** 玄鉴总裂痕数（`mirrorCracks` 是已修复数，满值即重光） */
export const MIRROR_TOTAL_CRACKS = 7;

/** 未修复裂痕数（唯一换算口径） */
export function unresolvedCracks(mirrorCracks: number): number {
  return Math.max(0, MIRROR_TOTAL_CRACKS - (mirrorCracks || 0));
}

export interface DaotaiInput {
  realm: number;
  minor: number;
  daoxing: number;
  /** 已修复裂痕数（0..7） */
  mirrorCracks: number;
  /** 此生是否已发起过（无论成败） */
  attempted?: boolean;
  /** 兼持的余位/闰位席数 */
  extraSeats?: number;
  /** 本道已**合道**的权柄数 */
  integratedAuthorities?: number;
  /** 是否持有混一金丹妙法（T3 古传承线的终局回报） */
  hanyuanMethod?: boolean;
}

export interface DaotaiGateResult {
  ok: boolean;
  /** 未满足的条件（逐条给玩家看，五连拒的可读来源） */
  missing: string[];
}

/** 硬门槛判定（发起条件）：不满足则连赌的资格都没有 */
export function checkDaotaiGates(input: DaotaiInput): DaotaiGateResult {
  const missing: string[] = [];
  if (input.realm !== 10) missing.push('须金丹之境（金丹方能求道胎）');
  else if (input.minor < 3) missing.push('金丹须至巅峰（三境圆满）');
  if (input.daoxing < DAOTAI.daoxingMin) {
    missing.push(`道行不足（需 ${DAOTAI.daoxingMin}，现 ${Math.floor(input.daoxing)}）`);
  }
  const un = unresolvedCracks(input.mirrorCracks);
  if (un > DAOTAI.cracksUnresolvedMax) {
    missing.push(`玄鉴裂痕未复（需未修复 ≤${DAOTAI.cracksUnresolvedMax}，现未修复 ${un} 道 ⇒ 已修复 ${input.mirrorCracks}/7）`);
  }
  if (input.attempted) missing.push('此生已发起过一次——道胎之门只开一次');
  return { ok: missing.length === 0, missing };
}

/** 成算各分项（供面板展示与门禁断言，避免公式两处漂移） */
export function daotaiRateParts(input: DaotaiInput): {
  base: number; seats: number; authorities: number; daoxingTier: number; hunyuan: number; rate: number;
} {
  const base = DAOTAI.base;
  const seats = Math.min(DAOTAI.seatMax, Math.max(0, input.extraSeats || 0)) * DAOTAI.seatBonus;
  const authorities = Math.min(DAOTAI.authorityMax, Math.max(0, input.integratedAuthorities || 0)) * DAOTAI.authorityBonus;
  const daoxingTier = input.daoxing >= DAOTAI.daoxingBonusAt ? DAOTAI.daoxingTierBonus : 0;
  const hunyuan = input.hanyuanMethod ? DAOTAI.hunyuanBonus : 0;
  const raw = base + seats + authorities + daoxingTier + hunyuan;
  const rate = Math.max(DAOTAI.min, Math.min(DAOTAI.max, raw));
  return { base, seats, authorities, daoxingTier, hunyuan, rate };
}

/** 成算（夹逼 5%~40%） */
export function daotaiRate(input: DaotaiInput): number {
  return daotaiRateParts(input).rate;
}

/** 成算文案（面板与日志共用一句话） */
export function daotaiRateLabel(input: DaotaiInput): string {
  const p = daotaiRateParts(input);
  return `${Math.round(p.rate * 100)}%（基线 ${Math.round(p.base * 100)}%`
    + ` ＋席 ${Math.round(p.seats * 100)}% ＋柄 ${Math.round(p.authorities * 100)}%`
    + `${p.daoxingTier ? ` ＋道行 ${Math.round(p.daoxingTier * 100)}%` : ''}`
    + `${p.hunyuan ? ` ＋混一金丹 ${Math.round(p.hunyuan * 100)}%` : ''}）`;
}
