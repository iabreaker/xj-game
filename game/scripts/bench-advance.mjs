// 临时基准：测量一次年度推演耗时（改动前/后对比用，勿长期保留）
import { build } from 'esbuild';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join, resolve } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const tmp = mkdtempSync(join(ROOT, '.e2e-bench-'));
const entry = join(tmp, 'entry.ts');
writeFileSync(entry, `
export { createPinia, setActivePinia } from 'pinia';
export { usePlayerStore } from '${join(ROOT, 'src/stores/player.ts').replace(/\\/g, '/')}';
export { useTimeStore } from '${join(ROOT, 'src/stores/time.ts').replace(/\\/g, '/')}';
export { useEventStore } from '${join(ROOT, 'src/stores/event.ts').replace(/\\/g, '/')}';
export { initNPCRuntime, getNPCRuntimes, batchYearlyAdvance } from '${join(ROOT, 'src/engine/npc_ai.ts').replace(/\\/g, '/')}';
`, 'utf-8');
const outfile = join(tmp, 'bundle.mjs');
await build({
  entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', outfile,
  logLevel: 'silent', absWorkingDir: ROOT, nodePaths: [join(ROOT, 'node_modules')],
  define: { 'import.meta.env': '{}' },
  banner: { js: ['globalThis.window = globalThis.window || {};', 'globalThis.localStorage = globalThis.localStorage || { getItem: () => null, setItem() {}, removeItem() {} };'].join('\n') },
});
const mod = await import(pathToFileURL(outfile).href);
mod.setActivePinia(mod.createPinia());
const player = mod.usePlayerStore();
const time = mod.useTimeStore();
mod.initNPCRuntime();
player.initPlayer('李玄真', 'lijia', 2, 2);
player.openLingQiao(true);
const rts = mod.getNPCRuntimes();
const npcCount = Object.keys(rts || {}).length;

/**
 * V3.11 说明：全量 `advanceYears(1)` 的耗时含**随机事件层**（60%/年世界事件、关键事件中断、
 * 随机生死），同一份代码跨进程可差 2.7ms ↔ 7.2ms（样本中位数），故不宜作为唯一回归指标。
 * 现报表分两栏：① `batchYearlyAdvance`（纯 NPC 年度推进，可复现，主回归信号）
 *              ② `advanceYears`（端到端，含事件层，仅作参考）
 */
function bench(fn, warm = 3, n = 15) {
  for (let i = 0; i < warm; i++) fn();
  const samples = [];
  for (let i = 0; i < n; i++) {
    const t0 = performance.now();
    fn();
    samples.push(performance.now() - t0);
  }
  samples.sort((a, b) => a - b);
  const median = samples[Math.floor(n / 2)];
  const mean = samples.reduce((s, x) => s + x, 0) / n;
  return { median, mean, p90: samples[Math.floor(n * 0.9)], samples };
}

const npcBench = bench(() => mod.batchYearlyAdvance(rts), 5, 25);
const fullBench = bench(() => time.advanceYears(1), 3, 15);

console.log(`NPC 数 = ${npcCount}`);
console.log(`① NPC 年度推进 batchYearlyAdvance：中位数 ${npcBench.median.toFixed(2)} ms ｜ 均值 ${npcBench.mean.toFixed(2)} ｜ p90 ${npcBench.p90.toFixed(2)}`);
console.log(`② 端到端 advanceYears(1)（含随机事件层，参考）：中位数 ${fullBench.median.toFixed(1)} ms ｜ 均值 ${fullBench.mean.toFixed(1)} ｜ p90 ${fullBench.p90.toFixed(1)}`);
/**
 * 清理临时打包目录 —— **必须尽力而为，不能让清理失败污染基准结果**。
 *
 * ⚠ 沙箱的 safe-delete 对「同一轮内累计删除量」有阈值，超阈值时 `rmSync(..., {recursive:true})`
 *   会抛 `SAFE_DELETE_BULK_CONFIRM_REQUIRED`。实测在一条命令里串跑多道门禁时会触发
 *   （临时目录本身已 gitignore：`.e2e-*`），于是**一个本已成功的基准会以非零码退出**，
 *   连带 `npm run verify:full` 整体判红。其余门禁脚本早已 try/catch，此处补齐同款保护。
 */
try { rmSync(tmp, { recursive: true, force: true }); } catch { /* 清理失败不影响基准结果 */ }
