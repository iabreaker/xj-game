/**
 * engine/autosave.ts — 自动存档（V3.22 / A0-3）
 *
 * 动机：本作正在从"场景驱动"转向"推演驱动"（挂机为主）。**挂机越省操作，丢档越致命**——
 * 此前唯一持久化是玩家手动复制 13.6KB 文字存档码，长程推演一旦刷新即全失。
 *
 * 三条纪律：
 *   1. **节流**：默认每 5 年写一次（`year % 5 === 0`）。推演期每 2 秒一跳，逐跳写盘会拖慢推演，
 *      按年取模天然把频率压到约 10 秒一次。
 *   2. **不 await**：推演是同步函数，写盘一律 fire-and-forget，失败静默——
 *      存档能力不可成为推演的阻塞点（IndexedDB 不可用时也不能中断推演）。
 *   3. **环境守卫**：Node 门禁环境无 `indexedDB`，直接跳过（否则每次推演都走一遍 rejected promise）。
 */
import { saveSnapshotToSlot } from '@/engine/snapshot';
import { AUTO_SAVE_SLOT } from '@/engine/save';
import { useTimeStore } from '@/stores/time';

/** 自动档写入间隔（年） */
export const AUTOSAVE_EVERY_YEARS = 5;

/**
 * 节流判定（纯函数，便于门禁断言）。
 * 推演期每 2 秒一跳，逐跳写盘会拖慢推演 —— 按年取模把写入频率压到约 10 秒一次。
 */
export function shouldAutoSave(year: number, force = false): boolean {
  if (force) return true;
  return year % AUTOSAVE_EVERY_YEARS === 0;
}

/** 防重入：上一次写盘未完成时不再发起（避免推演中堆积并发事务） */
let inFlight = false;

/**
 * 按节流规则写自动档。
 * @param opts.force 关键节点强制写（大境突破 / 道胎定局 / 身陨），不受年份取模限制
 */
export function maybeAutoSave(opts?: { force?: boolean; reason?: string }): void {
  if (typeof indexedDB === 'undefined') return;   // Node 门禁环境：无本地库，跳过
  const time = useTimeStore();
  if (!shouldAutoSave(time.year, opts?.force)) return;
  if (inFlight) return;
  inFlight = true;
  saveSnapshotToSlot(AUTO_SAVE_SLOT)
    .catch(() => undefined)
    .then(() => { inFlight = false; });
}
