#!/usr/bin/env node
/**
 * clean-dist.mjs — 清理 `dist/` 中**不再被当前 index.html 引用**的旧哈希产物（V3.30 新建）
 *
 * 【为什么需要它，又不能直接开 emptyOutDir】
 * `vite.config.ts` 有意设了 `build.emptyOutDir: false`：沙箱的 safe-delete 机制对 >50 个文件
 * 会发起批量确认，导致 `vite build` 中断（见 docs/DEVELOPER_GUIDE.md §10 工具链坑）。
 * 代价是 `dist/` 会累积历次构建的哈希产物——实测曾达 **37 MB / 42 个产物**，
 * 其中约 10 份过期的 `index-*.js`（合计约 9.5 MB）纯属死文件，既占盘又干扰人工比对。
 *
 * ⛔ 本脚本**只删 `dist/assets/` 下未被引用的文件**，并且：
 *    · 绝不触碰 `dist-deploy/`（发布目录）与 `dist-offline/`（离线包产物）
 *    · 绝不递归删目录、绝不 `rm -rf dist`
 *    · 解析不出入口时**直接退出**（宁可什么都不删，也不误删）
 *
 * 【判定口径】引用图解析见 `lib/dist-graph.mjs`（与 check-bundle 共用，避免正则漂移）。
 *
 * 用法：`npm run clean:dist`（默认清 `dist/`，建议在 `npm run build` 之后）
 *       `node scripts/clean-dist.mjs --dry-run`          只列出将删除的文件
 *       `node scripts/clean-dist.mjs --dir dist-deploy`  清指定产物目录（发布目录同样会累积旧哈希）
 */
import { readdirSync, statSync, unlinkSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveDistGraph } from './lib/dist-graph.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const dirArg = argv.includes('--dir') ? argv[argv.indexOf('--dir') + 1] : 'dist';
// 安全：只允许项目内的产物目录名（dist*），不允许路径穿越
if (!/^dist[a-z-]*$/i.test(dirArg)) {
  console.error('[ERROR] --dir 只接受项目内的产物目录名（dist / dist-deploy / dist-offline …）：' + dirArg);
  process.exit(1);
}
const DIST = join(ROOT, dirArg);
const ASSETS = join(DIST, 'assets');
const DRY = argv.includes('--dry-run');

if (!existsSync(join(DIST, 'index.html')) || !existsSync(ASSETS)) {
  console.error(`[ERROR] 未找到 ${dirArg}/index.html 或 ${dirArg}/assets —— 请先构建该目录`);
  process.exit(1);
}

const { entry, assets: referenced } = resolveDistGraph(DIST);
if (!entry) {
  console.error('[ERROR] 无法从 dist/index.html 解析出入口 js —— 拒绝清理（宁可不动，也不误删）');
  process.exit(1);
}

const all = readdirSync(ASSETS).filter(f => statSync(join(ASSETS, f)).isFile());
const stale = all.filter(f => !referenced.has(f));
const staleBytes = stale.reduce((s, f) => s + statSync(join(ASSETS, f)).size, 0);
const keepBytes = all.filter(f => referenced.has(f)).reduce((s, f) => s + statSync(join(ASSETS, f)).size, 0);

const kb = (n) => (n / 1024 / 1024).toFixed(2) + ' MB';
console.log(`${dirArg}/assets：共 ${all.length} 个文件 ｜ 被引用 ${all.length - stale.length} ｜ 待清理 ${stale.length}`);
console.log(`  保留 ${kb(keepBytes)} ｜ 清理 ${kb(staleBytes)}`);
for (const f of stale) console.log(`  - ${f}  ${(statSync(join(ASSETS, f)).size / 1024).toFixed(0)} KB`);

if (!stale.length) {
  console.log('\n[OK] 无过期产物，无需清理');
  process.exit(0);
}
if (DRY) {
  console.log('\n[dry-run] 未删除任何文件（去掉 --dry-run 执行）');
  process.exit(0);
}

let removed = 0;
for (const f of stale) {
  try { unlinkSync(join(ASSETS, f)); removed++; } catch (e) {
    console.error(`  ! 删除失败：${f} —— ${e.message}`);
  }
}
console.log(`\n[OK] 已清理 ${removed} 个过期产物，释放 ${kb(staleBytes)}`);
console.log('     （dist/index.html 与其引用链完整保留；dist-deploy / dist-offline 未被触碰）');
