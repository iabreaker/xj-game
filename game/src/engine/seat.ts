/**
 * engine/seat.ts — 席位注册表运行时（V3.18 · T4）
 *
 * 定位：**纯函数层**，只对传入的注册表对象做读写，不依赖任何 store。
 * 调用方（world store / player / npc_ai / succession / 门禁脚本）自行取表传入。
 *
 * 纪律：
 *   · 注册表是**世界状态**，进存档 ⇒ 所有写入必须经过本模块（不要在组件里直改）。
 *   · `releaseSeatsOf` 是死亡释放的唯一入口，必须由 `engine/succession.ts` 的死亡出口调用。
 *   · 席位判定必须在**消耗资源之前**给出可见反馈（失败不静默）。
 */

import type { SeatRegistry, SeatType, DaoSeats, SeatSlot } from '@/data/seats';
import { SEAT_CN } from '@/data/seats';

export function seatsOf(reg: SeatRegistry | undefined, dao: string): DaoSeats | undefined {
  return reg?.[dao];
}

/** 取某类席位的槽位数组（正位也归一化为数组，便于统一处理） */
export function slotsOf(seats: DaoSeats | undefined, seat: SeatType): SeatSlot[] {
  if (!seats) return [];
  if (seat === 'positive') return [seats.positive];
  return seat === 'residual' ? seats.residual : seats.intercalary;
}

/** 该席位当前占位者名（空悬返回 null） */
export function holderAt(reg: SeatRegistry | undefined, dao: string, seat: SeatType): string | null {
  const slots = slotsOf(seatsOf(reg, dao), seat);
  return slots.find(s => s.holder)?.holder ?? null;
}

/** 是否有空位可登（正位 1 席 / 余位 3 席 / 闰位 6 席） */
export function seatAvailable(reg: SeatRegistry | undefined, dao: string, seat: SeatType): boolean {
  return slotsOf(seatsOf(reg, dao), seat).some(s => !s.holder);
}

/** 登位：占一个空槽并返回是否成功（失败=席位已满，调用方须给玩家反馈） */
export function claimSeat(
  reg: SeatRegistry | undefined,
  dao: string,
  seat: SeatType,
  holder: string,
  year: number,
  holderId = 'player',
): boolean {
  const seats = seatsOf(reg, dao);
  if (!seats) return false;
  const slots = slotsOf(seats, seat);
  const idx = slots.findIndex(s => !s.holder);
  if (idx < 0) return false;
  const slot: SeatSlot = { holder, holderId, sinceYear: year, note: holderId === 'player' ? '玩家亲证' : undefined };
  if (seat === 'positive') seats.positive = slot;
  else if (seat === 'residual') seats.residual[idx] = slot;
  else seats.intercalary[idx] = slot;
  return true;
}

/**
 * 释放某占位者的全部席位（**死亡出口**，由 succession 调用）。
 * @returns 释放的席位数（0 = 该人未占位）
 */
export function releaseSeatsOf(reg: SeatRegistry | undefined, holderIdOrName: string): number {
  if (!reg || !holderIdOrName) return 0;
  let n = 0;
  const match = (s: SeatSlot) => s.holderId === holderIdOrName || s.holder === holderIdOrName;
  for (const seats of Object.values(reg)) {
    if (seats.positive && match(seats.positive)) { seats.positive = { holder: null, holderId: null }; n++; }
    for (const arr of [seats.residual, seats.intercalary]) {
      for (const s of arr) {
        if (match(s)) { s.holder = null; s.holderId = null; s.sinceYear = undefined; s.note = undefined; n++; }
      }
    }
  }
  return n;
}

/** 席位摘要（UI 用：「正位：被占（太元真君）｜余位：1/3｜闰位：0/6」） */
export function seatSummaryText(reg: SeatRegistry | undefined, dao: string): string {
  const seats = seatsOf(reg, dao);
  if (!seats) return '此道无席位记载';
  const pos = seats.positive.holder ? `被占（${seats.positive.holder}）` : '空悬';
  const resUsed = seats.residual.filter(s => s.holder).length;
  const intUsed = seats.intercalary.filter(s => s.holder).length;
  return `正位：${pos}｜余位：${resUsed}/${seats.residual.length}｜闰位：${intUsed}/${seats.intercalary.length}`;
}

/** 该道是否已有正果之主（决定后来者只能求余/闰） */
export function hasPositiveHolder(reg: SeatRegistry | undefined, dao: string): boolean {
  return !!seatsOf(reg, dao)?.positive.holder;
}

/** 注册表自检（门禁用）：结构与布局不变量 */
export function auditSeatRegistry(reg: SeatRegistry | undefined): string[] {
  const errs: string[] = [];
  if (!reg) return ['注册表为空'];
  for (const [dao, seats] of Object.entries(reg)) {
    if (!seats.positive) errs.push(`${dao}: 缺正位字段`);
    if (seats.residual.length !== 3) errs.push(`${dao}: 余位槽数 ${seats.residual.length} ≠ 3`);
    if (seats.intercalary.length !== 6) errs.push(`${dao}: 闰位槽数 ${seats.intercalary.length} ≠ 6`);
    const over = (arr: SeatSlot[], cap: number, label: SeatType) => {
      const used = arr.filter(s => s.holder).length;
      if (used > cap) errs.push(`${dao}: ${SEAT_CN[label]}占用 ${used} > ${cap}`);
    };
    over([seats.positive], 1, 'positive');
    over(seats.residual, 3, 'residual');
    over(seats.intercalary, 6, 'intercalary');
  }
  return errs;
}
