/**
 * dist-graph.mjs — 构建产物引用图解析（供 check-bundle / clean-dist 共用，避免两处正则漂移）
 *
 * 【为什么必须要"按引用反查"】
 * `vite.config.ts` 设了 `build.emptyOutDir:false`（规避沙箱 safe-delete 批量确认中断构建），
 * 于是 `dist/` 会**累积历次构建的哈希产物**。任何"取 assets 下第一个/最大的 .js"的做法，
 * 都可能拿到**上一版的包**——本项目已在 `build-offline.mjs` 踩过这个坑并写下注释。
 * 唯一可靠的做法：从 `dist/index.html` 的引用出发，沿 import 图递归解析。
 *
 * 【解析口径】
 * - 入口：index.html 的 `<script type="module" src>`
 * - 首屏预加载：index.html 的 `<link rel="modulepreload" href>`
 * - 可达 chunk：从入口出发，递归收集 chunk 文本里出现的 `<name>-<hash>.js`（Vite 的静态与动态 import 都写成这个形状）
 * - 资源：从入口与可达 chunk 文本里出现的 `<name>-<hash>.<ext>`
 */
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const CHUNK_RE = /([A-Za-z0-9_-]+-[A-Za-z0-9_-]{8}\.js)/g;
export const IMG_RE = /([A-Za-z0-9_][A-Za-z0-9_.-]*\.(?:png|jpg|jpeg|webp|avif))/g;
/** 形如 assets/index-XXXXXXXX.js（Vite 的 --base=./ 与非 ./ 两种前缀都认） */
const SRC_RE = /src="(?:\.\/|\/)?(assets\/[^"]+\.js)"/i;
const PRELOAD_RE = /rel="modulepreload"[^>]*href="(?:\.\/|\/)?(assets\/[^"]+\.js)"/gi;

/**
 * @param {string} distDir 绝对路径，如 <root>/dist
 * @returns {{ entry: string|null, preloads: string[], reachableJs: Set<string>, assets: Set<string> }}
 *          返回的文件名均为 basename（如 `index-abc12345.js`）；解析失败时 entry 为 null。
 */
export function resolveDistGraph(distDir) {
  const htmlPath = join(distDir, 'index.html');
  if (!existsSync(htmlPath)) return { entry: null, preloads: [], reachableJs: new Set(), assets: new Set() };

  const html = readFileSync(htmlPath, 'utf8');
  const entry = (html.match(SRC_RE) || [])[1]?.replace(/^assets\//, '') ?? null;
  const preloads = [...html.matchAll(PRELOAD_RE)].map(m => m[1].replace(/^assets\//, ''));
  const reachableJs = new Set();
  const assets = new Set();

  const collectFrom = (text) => {
    for (const m of text.matchAll(CHUNK_RE)) assets.add(m[1]);
    for (const m of text.matchAll(IMG_RE)) assets.add(m[1]);
    // CSS 也一并纳入（哈希形状不同：<name>-<hash>.css）
    for (const m of text.matchAll(/([A-Za-z0-9_-]+-[A-Za-z0-9_-]{8}\.css)/g)) assets.add(m[1]);
  };
  collectFrom(html);

  if (entry) {
    const queue = [entry];
    while (queue.length) {
      const name = queue.shift();
      if (reachableJs.has(name)) continue;
      const p = join(distDir, 'assets', name);
      if (!existsSync(p)) continue;
      reachableJs.add(name);
      const text = readFileSync(p, 'utf8');
      collectFrom(text);
      for (const m of text.matchAll(CHUNK_RE)) if (!reachableJs.has(m[1])) queue.push(m[1]);
    }
  }
  // 入口与预加载包本身也算"被引用"
  if (entry) assets.add(entry);
  for (const p of preloads) assets.add(p);
  return { entry, preloads, reachableJs, assets };
}
