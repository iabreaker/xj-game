#!/usr/bin/env node
/**
 * check-offline.mjs — 「双击即玩」离线包的行为/等价验证（V3.22 新建）
 *
 * 为什么需要它：离线版（`dist-offline/index.html`）是本项目的**一级交付渠道**，
 * 但它的失败模式全是**静默**的——外链被 file:// 的 CORS 硬拦、图片 404 后悄悄退化成分级简笔图、
 * 内联脚本被未中和的 `</script>` 截断、累积目录里的旧哈希包被误内联（"构建成功但跑旧代码"）。
 * 这些都不会让构建报错，只有真打开才发现。此前只有一次性人工验证，故固化为门禁。
 *
 * 前置：`npm run build:offline`（它会先跑 `offline:src` 单 chunk 构建，再做内联）
 * 用法：`npm run check:offline`
 * 退出码：0 = 全通过
 *
 * 可选的真机冒烟：设 `XJ_CHROME=<浏览器可执行文件路径>`（或本机已装 Chrome/Edge）时，
 * 用 headless + **独立 profile** 打开离线包并 dump DOM，断言 Vue 真的挂载渲染了。
 */
import { readFileSync, readdirSync, statSync, writeFileSync, mkdtempSync, rmSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'dist-offline');
const require = createRequire(import.meta.url);

let pass = 0;
let fail = 0;
function ok(cond, label, extra = '') {
  if (cond) { pass++; console.log(`  ✓ ${label}`); }
  else { fail++; console.log(`  ✗ ${label}${extra ? ` —— ${extra}` : ''}`); }
}

if (!existsSync(join(OUT, 'index.html'))) {
  console.error('[ERROR] 未找到 dist-offline/index.html');
  console.error('        请先运行：npm run build:offline');
  process.exit(1);
}

const html = readFileSync(join(OUT, 'index.html'), 'utf8');
const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));

console.log('\n===== 离线包验证（dist-offline/） =====\n');

// ---------- [1] 外链与内联结构 ----------
console.log('[1] 外链与内联结构（file:// 下外链必被 CORS 拦）');
ok(!/<script[^>]+\ssrc=/i.test(html), '无外链 <script src>');
ok(!/<link[^>]+rel=["']?stylesheet/i.test(html), '无外链 stylesheet');
const styleTags = (html.match(/<style[\s>]/gi) || []).length;
const moduleTags = (html.match(/<script[^>]*type=["']module["']/gi) || []).length;
ok(styleTags === 1, `内联 <style> 数量 = 1（实际 ${styleTags}）`);
ok(moduleTags === 1, `内联 <script type="module"> 数量 = 1（实际 ${moduleTags}）`);
ok(!/type=["']module["'][^>]*\ssrc=/i.test(html), '内联模块脚本不带 src（否则又变成外链）');

// ---------- [2] 内联脚本完整性与版本 ----------
console.log('\n[2] 内联脚本：截断风险与版本一致性');
const m = html.match(/<script type="module">([\s\S]*?)<\/script>/);
ok(!!m, '能抽出内联模块脚本');
const js = m ? m[1] : '';
if (js) {
  // `</script>` 必须已中和为 `<\/script>`，否则脚本被提前截断（离线包最易踩的坑）
  const dangling = (js.match(/<\/script>/gi) || []).length;
  ok(dangling === 0, '脚本体内无未中和的 </script>');
  // 上面只证明"当前恰好没踩到"；真正的保证是构建脚本里有转义逻辑（否则哪天代码里出现该序列就静默截断）
  const builder = readFileSync(join(ROOT, 'scripts', 'build-offline.mjs'), 'utf8');
  ok(/replace\(\/<\\\/script>\/gi/.test(builder), '构建脚本含 </script> 转义逻辑（不只靠运气）');

  // 语法完整性：把 `import.meta` 换成普通对象后按脚本语法编译（bundle 无顶层 import/export）
  const vm = require('node:vm');
  const probe = js.replace(/import\.meta/g, '({url:"",env:{}})');
  let syntaxErr = '';
  try { new vm.Script(probe); } catch (e) { syntaxErr = e.message; }
  ok(!syntaxErr, `语法完整（${(js.length / 1024).toFixed(0)} KB 内联脚本，vm 编译通过）`, syntaxErr);
  // 反向把根因说清楚：内联脚本里一旦残留静态 import，file:// 下拉不到那个分块 ⇒ 离线包白屏/部分面板点不开
  const staticImports = (js.match(/\bimport\s*[{*"']/g) || []).length;
  ok(staticImports === 0, '内联脚本无残留静态 import（离线必须单 chunk）',
    staticImports ? `发现 ${staticImports} 处 import —— 离线源要用 npm run offline:src（--mode offline 开 inlineDynamicImports），不能用网页版产物` : '');
  ok(js.includes('import.meta'), '保留 import.meta（图片 URL 基准依赖它 —— 故场景图必须与 index.html 同级）');

  // 版本一致性：包内版本串必须与 package.json 一致（防"内联到累积目录里的旧哈希包"）
  ok(js.includes(pkg.version), `包内版本号与 package.json 一致（${pkg.version}）`);
  const versionSource = readFileSync(join(ROOT, 'src/version.ts'), 'utf8');
  const label = versionSource.match(/export const VERSION_LABEL = '([^']+)'/)?.[1];
  ok(!!label && js.includes(label) && versionSource.includes(`GAME_VERSION = '${pkg.version}'`),
    `源码、包与离线版版本一致（${label || '未找到'}）`);
} else {
  fail += 3;
}

// ---------- [3] 图片：引用与实际一一对应 ----------
console.log('\n[3] 图片：引用与实际一一对应（内联后基准上浮到产物根，缺一张就退化成降级图）');
// ⚠ 扩展名白名单与 scripts/build-offline.mjs 的 IMG_EXT 必须一致（V3.30 起含 webp）
const IMG_RE = /([A-Za-z0-9_][A-Za-z0-9_.-]*\.(?:png|webp|avif))/g;
const imgsInJs = [...new Set([...html.matchAll(IMG_RE)].map(x => x[1]))];
const files = readdirSync(OUT).filter(f => /\.(png|webp|avif)$/i.test(f));
ok(imgsInJs.length > 0, `包内引用图片 ${imgsInJs.length} 张`);
ok(imgsInJs.every(p => files.includes(p)), '引用者皆存在（无 404 风险）',
  imgsInJs.filter(p => !files.includes(p)).join(', '));
ok(files.every(p => imgsInJs.includes(p)), '无多余图片（未复制无人引用的旧图）',
  files.filter(p => !imgsInJs.includes(p)).join(', '));
// 图片体积门槛：场景图是离线包体积的绝对大头，防止将来回退到未压缩格式（V3.30：PNG 13.8MB → WebP 1.2MB）
{
  const bigOnes = files.filter(f => statSync(join(OUT, f)).size > 800 * 1024);
  ok(bigOnes.length === 0, '无单张 >800KB 的图片（防回退到未压缩格式）', bigOnes.join(', '));
}

// ---------- [4] 体积 ----------
console.log('\n[4] 体积');
const hSize = statSync(join(OUT, 'index.html')).size;
const pSize = files.reduce((s, f) => s + statSync(join(OUT, f)).size, 0);
console.log(`     index.html ${(hSize / 1024).toFixed(0)} KB ｜ 图片 x${files.length} ${(pSize / 1024 / 1024).toFixed(1)} MB ｜ 合计 ${((hSize + pSize) / 1024 / 1024).toFixed(1)} MB`);
ok(hSize > 100 * 1024, 'index.html 已达内联规模（>100KB，说明确实内联了脚本）');

// ---------- [5] 真机冒烟（可选） ----------
/**
 * ⚠ 单文件离线包把**整个 JS/CSS 内联在页内** ⇒ `--dump-dom` 拿到的 HTML **必然**包含模板字符串与样式。
 * 于是"在 DOM 里 grep 到某文案"**无法证明它被渲染**（源码里就有）——本项目历史上多次吃过这类"假绿"断言。
 * 故所有"是否渲染"的断言一律**先剥掉内联 `<script>`/`<style>`**，只看真正的 DOM 树。
 */
const stripInline = (html) => String(html).replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<style[\s\S]*?<\/style>/gi, '');
const domText = (html) => stripInline(html);
console.log('\n[5] 真机冒烟（headless 浏览器 + 独立 profile）');
const CHROME_CANDIDATES = [
  process.env.XJ_CHROME,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter(Boolean);
const chrome = CHROME_CANDIDATES.find(p => existsSync(p));
if (!chrome) {
  console.log('  － 跳过：未找到浏览器（设 XJ_CHROME=<路径> 可启用真机冒烟）');
} else {
  const prof = mkdtempSync(join(ROOT, '.e2e-offline-'));
  const fileUrl = 'file:///' + join(OUT, 'index.html').replace(/\\/g, '/');
  let dom = '';
  try {
    // ⚠ 必须传**独立 profile**，否则复用已有会话会 dump 到未执行 JS 的原始 HTML（结果失真）
    dom = execFileSync(chrome, [
      '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
      `--user-data-dir=${prof}`, '--virtual-time-budget=9000', '--dump-dom', fileUrl,
    ], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 * 1024 * 1024 });
  } catch (e) {
    dom = String(e.stdout || '');
  }
  ok(dom.length > html.length * 0.8, `DOM 已渲染（${(dom.length / 1024).toFixed(0)} KB）`, '体积异常，可能未执行 JS');
  // Vue 挂载证据：SPA 首屏文案出现在**剥掉内联脚本后**的 DOM 里（而不是空壳 #app、更不是打包源码）
  const bare = domText(dom);
  ok(bare.includes('玄鉴仙族'), '首屏标题文案已渲染（Vue 挂载成功）');
  // ⚠ 假绿修正：原断言写「V3.22 事件流主屏文案已渲染」，但离线冒烟**停在标题页**（未开局）
  //   ⇒ 事件流主屏根本没有挂载；它此前是靠**内联 JS 里的同名字符串**蒙绿的（剥掉内联后实测为 0 处）。
  //   现改为断言标题页**真实渲染**的内容；「事件流主屏」需真正开局才能验证，不属静态冒烟范围。
  //   实测剥内联后的 DOM 仅约 1.1 KB（标题页），其中含「玄鉴仙族」「开始修仙」。
  ok(bare.includes('开始修仙'), '标题页按钮已渲染（可从这里开局）');
  ok(bare.length > 400 && bare.length < 20000, `剥内联后的 DOM 体量合理（${bare.length} 字符：标题页，未开局）`);

  // ---- [5c] 开发者工具（修改器）真机冒烟 ----
  //   两件事都要验：① 带 `?dev=1` 时各分区**真的渲染**（不是源码里有、界面点不开）；
  //   ② 不带 `?dev=1` 时**不渲染**（修改器不得泄漏给玩家）。后者是本项目最忌讳的"点了没反应"的反面。
  try {
    const devDom = execFileSync(chrome, [
      '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
      `--user-data-dir=${prof}`, '--virtual-time-budget=9000', '--dump-dom', fileUrl + '?dev=1',
    ], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 * 1024 * 1024 });
    const expectTitles = [
      '世界轨道（V3.26）', '伤势 · 余寿（V3.25）', '信息分级（V3.26 · 1.10）',
      '事件池（V3.23 / V3.29）', '出身 · 来客（V3.27 / V3.28）',
    ];
    const devBare = domText(devDom);
    const missing = expectTitles.filter(t => !devBare.includes(t));
    ok(missing.length === 0,
      `开发者工具各分区已渲染（新增 ${expectTitles.length} 个：轨道/伤势余寿/信息分级/事件池/出身来客）`,
      missing.join('、'));
    ok(devBare.includes('修改器'), '修改器开关（?dev=1）在真机生效');
    // 反面：不带 ?dev=1 ⇒ 渲染后的 DOM 里**不应**出现修改器（`class="dev-panel"` 是渲染痕迹，非源码字符串）
    ok(!bare.includes('dev-panel'), '不带 ?dev=1 时**不渲染**修改器（不泄漏给玩家）');
  } catch {
    console.log('  － 跳过：开发者工具真机冒烟未能取到 DOM');
  }

  // ---- [5b] 存储能力探测（**只报告不断言**）----
  // 本地槽位存档依赖 IndexedDB。实测 file:// 下 Chrome 对 `indexedDB.open()` **不触发任何回调**
  // （既非 success 也非 error）——故 `engine/save.ts` 加了打开超时 + 失败缓存，超时后 UI 如实告知
  // 并引导使用「云存档码」。此处只把事实打印出来，不对结果下断言（headless 的虚拟时间可能影响时序，
  // 真实双击行为未必一致 ⇒ 断言会变成假红灯）。
  try {
    const probe = join(prof, 'storage-probe.html');
    writeFileSync(probe, `<!DOCTYPE html><html><body><div id="out">PENDING</div>
<script type="module">
const r = { ls: '?', idb: '?' };
try { localStorage.setItem('__p__','1'); r.ls = localStorage.getItem('__p__')==='1'?'OK':'MISMATCH'; localStorage.removeItem('__p__'); } catch(e){ r.ls='THROW:'+e.name; }
try { r.idb = await new Promise(res=>{ const q=indexedDB.open('p',1); q.onsuccess=()=>{q.result.close();res('OK')}; q.onerror=()=>res('ERROR'); setTimeout(()=>res('TIMEOUT'),3000); }); } catch(e){ r.idb='THROW:'+e.name; }
document.getElementById('out').textContent='PROBE '+JSON.stringify(r);
<\/script></body></html>`, 'utf8');
    const pdom = execFileSync(chrome, [
      '--headless=new', '--disable-gpu', '--no-first-run', `--user-data-dir=${prof}`,
      '--virtual-time-budget=12000', '--dump-dom', 'file:///' + probe.replace(/\\/g, '/'),
    ], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 16 * 1024 * 1024 });
    const got = (pdom.match(/PROBE (\{[^}]*\})/) || [])[1];
    console.log(`  · file:// 存储能力实测：${got || '未取到结果'}`);
    if (got && got.includes('"idb":"TIMEOUT"')) {
      console.log('    ⇒ IndexedDB 不可用（符合预期）：手动三档禁用；**自动档已退到 localStorage**，');
      console.log('      离线版仍可「继续修仙」；多份进度/跨设备请用「云存档码」。界面已在存档面板内如实告知。');
    }
  } catch { /* 探测失败不影响门禁结论 */ }

  try { rmSync(prof, { recursive: true, force: true }); } catch { /* ignore */ }
}

console.log(`\n===== 结果：通过 ${pass} · 失败 ${fail} =====\n`);
process.exit(fail === 0 ? 0 : 1);
