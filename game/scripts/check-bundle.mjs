#!/usr/bin/env node
/**
 * check-bundle.mjs — 首屏产物体积与分包结构门禁（V3.30 新建）
 *
 * 【为什么要单独一道网】
 * `vite build` 的告警只是"提示"，不进退出码；而体积回退全是**静默**的——
 * 谁把 `defineAsyncComponent` 改回静态 import、谁引了一张 3MB 图，构建照样成功。
 * 本脚本把「首屏多大 / 分包还在不在 / 图片有没有回退到未压缩格式」变成机器断言。
 *
 * 【⚠ 一条必须知道的度量事实】
 * Rollup/Vite 报告的 `xxx kB` 是**渲染后字符串的 UTF-16 长度**（`code.length`），
 * **不是真实字节数**。本项目数据表全是中文，一个汉字算 1 个 code unit 却是 3 个 UTF-8 字节，
 * 于是实测差距极大：入口包 Vite 报 559.03 kB，实际 **735,643 字节（718 KiB）**。
 * ⇒ 本脚本一律用 **真实字节 + 真实 gzip**，不看 Vite 那一栏。
 *    凡文档里引用体积，也用这套口径（否则会得出"改了没效果"的错误结论）。
 *
 * 【判据（全部为真实字节）】
 *  ① 首屏（入口 + index.html 里 modulepreload 的 chunk）gzip 不得超阈值；
 *  ② 入口包内不得含「面板懒加载表」的特征串，且**必须**能在可达 chunk 里找到它
 *     —— 双向断言，防止"面板被改回静态 import"这类静默回退；
 *  ③ 可达 JS chunk 数不得少于阈值（懒加载结构还在）；
 *  ④ 图片：不得出现 .png/.jpg（防回退到未压缩格式），且单张不得超阈值。
 *
 * 【阈值纪律】
 * 只抓**数量级回退**，不做微优化竞赛。阈值给当前实测值之上的宽松位；
 * 调整阈值必须在 CHANGELOG 写明理由与新的实测值。
 *
 * 前置：`npm run build`
 * 用法：`npm run check:bundle`
 * 退出码：0 = 全通过
 */
import { readFileSync, statSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { resolveDistGraph } from './lib/dist-graph.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(ROOT, 'dist');

// ===== 阈值（宽松位，只抓数量级回退）=====
const LIMIT_FIRSTPAINT_GZIP_KB = 320;   // 实测 2026-09-25：238 KiB（改动前基线 281 KiB）
const LIMIT_ASSET_KB = 800;             // 单张图片上限（实测最大 326 KiB）
const MIN_LAZY_CHUNKS = 5;              // 懒加载面板 chunk 数（实测 9）
/** 面板懒加载特征：这些串只应出现在**懒 chunk**里，不该在首屏包内。
 *  ⚠ 探测串必须是**该面板独有的界面文案**（曾经误用过「修炼」这种常见词，以及一个
 *     其实不在 SVG 里的词「罗盘」——两个都是假红灯）。改文案时同步更新这里。 */
const LAZY_MARKERS = [
  { key: 'MapView', stem: 'MapView-', probe: '点击势力前往' },
  { key: 'CultivationPanel', stem: 'CultivationPanel-', probe: '未入参紫仙槛' },
];

if (!existsSync(join(DIST, 'index.html'))) {
  console.error('[ERROR] 未找到 dist/index.html，请先运行：npm run build');
  process.exit(1);
}

let pass = 0, fail = 0;
const ok = (cond, label, extra = '') => {
  if (cond) { pass++; console.log(`  ✓ ${label}`); }
  else { fail++; console.log(`  ✗ ${label}${extra ? ` —— ${extra}` : ''}`); }
};

const html = readFileSync(join(DIST, 'index.html'), 'utf8');
const SIZE = (p) => {
  const b = readFileSync(p);
  return { raw: b.length, gz: gzipSync(b, { level: 9 }).length };
};
const KiB = (n) => (n / 1024).toFixed(0) + ' KiB';

/** 入口 / 预加载 / 可达 chunk —— 一律按引用反查（避免累积目录里取到旧包），解析逻辑见 lib/dist-graph.mjs */
const { entry: entryRef, preloads: preloadRefs, reachableJs: reachable } = resolveDistGraph(DIST);
if (!entryRef) {
  console.error('[ERROR] 未能从 dist/index.html 解析出入口 js');
  process.exit(1);
}

console.log('\n===== 产物门禁（dist/ · 真实字节口径） =====\n');
console.log(`  入口：${entryRef} ｜ modulepreload x${preloadRefs.length} ｜ 可达 chunk x${reachable.size}`);

// ---------- [1] 首屏体积 ----------
console.log('\n[1] 首屏体积（入口 + modulepreload；gzip 为真实压缩实测）');
const firstPaint = [entryRef, ...preloadRefs].map(r => r.replace(/^assets\//, ''));
let fpRaw = 0, fpGz = 0;
for (const n of new Set(firstPaint)) {
  const p = join(DIST, 'assets', n);
  if (!existsSync(p)) continue;
  const s = SIZE(p);
  fpRaw += s.raw; fpGz += s.gz;
  console.log(`     ${n.padEnd(28)} ${String(s.raw).padStart(9)} B ｜ gzip ${KiB(s.gz)}`);
}
const fpGzKb = fpGz / 1024;
console.log(`     ${'首屏合计'.padEnd(28)} ${String(fpRaw).padStart(9)} B ｜ gzip ${KiB(fpGz)}`);
ok(fpGzKb <= LIMIT_FIRSTPAINT_GZIP_KB,
  `首屏 gzip ≤ ${LIMIT_FIRSTPAINT_GZIP_KB} KiB（实测 ${fpGzKb.toFixed(0)} KiB）`);

// ---------- [2] 分包结构：双向断言 ----------
console.log('\n[2] 分包结构（懒 chunk 必须真的分离 —— 双向断言）');
const entryText = readFileSync(join(DIST, 'assets', entryRef), 'utf8');
const lazyNames = [...reachable].filter(n => n !== entryRef);
const lazyTexts = lazyNames.map(n => readFileSync(join(DIST, 'assets', n), 'utf8'));
for (const { key, stem, probe } of LAZY_MARKERS) {
  // 双向断言：① 内容不在首屏包；② 确有以该组件命名的懒 chunk 承载它
  ok(!entryText.includes(probe), `${key} 未混入首屏包`,
    '反向：它被打回主包了（检查 App.vue 是否被改回静态 import）');
  const owner = lazyNames.find(n => n.startsWith(stem));
  ok(!!owner, `${key} 存在独立懒 chunk（${stem}*）`, '未生成该组件的独立 chunk');
  ok(!!owner && readFileSync(join(DIST, 'assets', owner), 'utf8').includes(probe),
    `${key} 的代码确实在该懒 chunk 内`);
}
ok(reachable.size >= MIN_LAZY_CHUNKS, `可达 chunk ≥ ${MIN_LAZY_CHUNKS}（实际 ${reachable.size}）`);

// ---------- [3] 图片资产 ----------
console.log('\n[3] 图片资产（防回退到未压缩格式）');
const IMG_RE = /([A-Za-z0-9_][A-Za-z0-9_.-]*\.(?:png|jpg|jpeg|webp|avif))/g;
const imgsInJs = new Set();
for (const t of [entryText, ...lazyTexts]) for (const m of t.matchAll(IMG_RE)) imgsInJs.add(m[1]);
const legacy = [...imgsInJs].filter(n => /\.(png|jpg|jpeg)$/i.test(n));
ok(legacy.length === 0, '包内无 PNG/JPEG 引用（统一 WebP/AVIF）', legacy.join(', '));
let imgTotal = 0, biggest = { name: '', size: 0 };
for (const n of imgsInJs) {
  const p = join(DIST, 'assets', n);
  if (!existsSync(p)) { ok(false, `引用的图片存在：${n}`); continue; }
  const { raw } = SIZE(p);
  imgTotal += raw;
  if (raw > biggest.size) biggest = { name: n, size: raw };
}
ok(imgsInJs.size > 0, `场景图引用 ${imgsInJs.size} 张`);
ok(biggest.size <= LIMIT_ASSET_KB * 1024,
  `单张图片 ≤ ${LIMIT_ASSET_KB} KiB（最大 ${biggest.name} ${KiB(biggest.size)}）`);
console.log(`     图片合计 ${KiB(imgTotal)}（旧版 PNG 为 13.8 MiB）`);

// ---------- [4] 懒加载分块可解析性（直接抓"面板白屏"类故障）----------
console.log('\n[4] 懒加载分块可解析性（入口的 import 必须真的落到已产出的文件上）');
{
  // 入口里所有相对模块标记：静态 import 与动态 import() 都写作 "./X-hash.js"
  const specs = new Set();
  for (const m of entryText.matchAll(/["']\.\/([A-Za-z0-9_-]+-[A-Za-z0-9_-]{8}\.js)["']/g)) specs.add(m[1]);
  const missing = [...specs].filter(n => !existsSync(join(DIST, 'assets', n)));
  ok(missing.length === 0, `入口引用的 ${specs.size} 个分块全部存在`, missing.join(', '));
  // 懒分块（不在首屏集合里的）数量即"面板按需加载"的实际落点
  const firstPaintSet = new Set([entryRef, ...preloadRefs]);
  const lazySpecs = [...specs].filter(n => !firstPaintSet.has(n));
  ok(lazySpecs.length >= 1, `存在按需加载分块 ${lazySpecs.length} 个`);
}

// ---------- [5] 分段产物清单（供版本对照）----------
console.log('\n[5] 分段清单');
const jsChunks = [...reachable].sort((a, b) => SIZE(join(DIST, 'assets', b)).raw - SIZE(join(DIST, 'assets', a)).raw);
for (const n of jsChunks) {
  const s = SIZE(join(DIST, 'assets', n));
  console.log(`     ${n.padEnd(30)} ${String(s.raw).padStart(9)} B ｜ gzip ${KiB(s.gz)}`);
}

console.log(`\n===== 结果：通过 ${pass} · 失败 ${fail} =====\n`);
process.exit(fail === 0 ? 0 : 1);
