#!/usr/bin/env node
/**
 * audit-wiring.mjs — 接线审计：找「配而不用」与「未接线」（静态符号级分析，非行为门禁）
 *
 * 背景：本项目反复出现两类债，它们**不报错、不挂测试、只静默空转**，故单列审计——
 *   ① 配而不用：字段/数据写好了，引擎与 UI 从不读取；
 *   ② 未接线：函数/API/数据表实现了，却没有任何调用链可达（玩家侧等于不存在）。
 *
 * 五段判定口径：
 *   A1 完全死符号   定义之外零出现（连 scripts/tests 都没用）
 *   A2 仅同文件自用 未跨模块导出（多数是正常内部辅助，非缺口）
 *   A3 仅测试消费   游戏运行时未接线（只由门禁脚本/测试驱动）
 *   B  零访问字段   类型声明的字段从未被 `.field` 访问、也未解构（配而不用）
 *   C  store 死成员 state/getters/actions 在声明文件外零访问
 *
 * 基线回归：与 `scripts/wiring-baseline.json`（入库，记录已登记的历史缺口）对比——
 *   NEW（基线外新增缺口）⇒ 退出码 1；FIXED（基线中已消失）⇒ 提示可清理。
 *   确认新增项无碍后吸收：npm run audit:wiring -- --update-baseline
 *
 * 三条防自污染红线（改动本脚本必读）：
 *   1. 消费范围须含 scripts/ 与 tests/，否则门禁消费的数据表会被整片误判为死码；
 *   2. .vue 的 **template** 访问必须补入，否则 store getter/state 大面积误报（组件里 `time.x` 只写在模板）；
 *   3. **必须排除本脚本自身**，否则脚本内的标识符与 `.get/.set` 调用会污染统计（改几行代码结果就变）。
 *
 * 用法：npm run audit:wiring   （退出码 1 = 存在新增缺口）
 */
import ts from 'typescript';
import fs from 'node:fs';
import path from 'node:path';

const SRC = path.resolve('src');
const CONSUMER_ROOTS = ['src', 'scripts', 'tests'];
const OUT = path.resolve('_audit-wiring-report.txt');
const BASELINE = path.resolve('scripts/wiring-baseline.json');
const TYPE_KINDS = new Set(['interface', 'type']);

// 排除本脚本自身——它位于 scripts/ 下，否则脚本内的标识符与 .get/.set 调用会污染统计
const SELF_FILE = path.basename(new URL(import.meta.url).pathname);

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.(ts|mjs|js|vue)$/.test(e.name) && e.name !== SELF_FILE) out.push(p);
  }
  return out;
}

const allFiles = [];
for (const r of CONSUMER_ROOTS) allFiles.push(...walk(path.resolve(r)).sort());

const parsed = [];
const vueTemplateMembers = new Map(); // file -> [memberName]
for (const f of allFiles) {
  const raw = fs.readFileSync(f, 'utf8');
  let code = raw;
  const rel = path.relative(process.cwd(), f).replace(/\\/g, '/');
  if (f.endsWith('.vue')) {
    const m = [...raw.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/gi)];
    code = m.map((x) => x[1]).join('\n');
    // template 中的 `.member` 访问（正则粗粒度，只用于「是否被消费」的判定）
    vueTemplateMembers.set(rel, [...raw.matchAll(/\.([A-Za-z_$][\w$]*)/g)].map((x) => x[1]));
  }
  parsed.push({ file: rel, sf: ts.createSourceFile(f, code, ts.ScriptTarget.ESNext, true, ts.ScriptKind.TS) });
}

const exportDefs = [];
const identUse = new Map(); // name -> Map(file -> count)
const memberUseAll = new Map(); // name -> count (whole src)
const memberUseByFile = new Map(); // name -> Map(file -> count)
const destructured = new Set();
const fieldDecls = [];
const storeMembers = []; // {name, file, section}

const unwrapParen = (n) => {
  while (n && ts.isParenthesizedExpression(n)) n = n.expression;
  return n;
};
const bindingNames = (name, out) => {
  if (ts.isIdentifier(name)) out.push(name.text);
  else if (ts.isObjectBindingPattern(name) || ts.isArrayBindingPattern(name))
    for (const el of name.elements) if (ts.isBindingElement(el)) bindingNames(el.name, out);
};

for (const { file, sf } of parsed) {
  const inSrc = file.startsWith('src/');
  const visit = (node) => {
    const hasExport = node.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword);
    if (hasExport && inSrc) {
      if (ts.isVariableStatement(node)) {
        for (const d of node.declarationList.declarations) {
          const names = [];
          bindingNames(d.name, names);
          for (const n of names) exportDefs.push({ name: n, file, kind: 'const' });
        }
      } else if (ts.isFunctionDeclaration(node) && node.name) exportDefs.push({ name: node.name.text, file, kind: 'function' });
      else if (ts.isClassDeclaration(node) && node.name) exportDefs.push({ name: node.name.text, file, kind: 'class' });
      else if (ts.isInterfaceDeclaration(node)) exportDefs.push({ name: node.name.text, file, kind: 'interface' });
      else if (ts.isTypeAliasDeclaration(node)) exportDefs.push({ name: node.name.text, file, kind: 'type' });
      else if (ts.isEnumDeclaration(node)) exportDefs.push({ name: node.name.text, file, kind: 'enum' });
    }
    if (ts.isIdentifier(node)) {
      let m = identUse.get(node.text);
      if (!m) identUse.set(node.text, (m = new Map()));
      m.set(file, (m.get(file) || 0) + 1);
    }
    if (ts.isPropertyAccessExpression(node)) {
      const n = node.name.text;
      memberUseAll.set(n, (memberUseAll.get(n) || 0) + 1);
      let bm = memberUseByFile.get(n);
      if (!bm) memberUseByFile.set(n, (bm = new Map()));
      bm.set(file, (bm.get(file) || 0) + 1);
    }
    if (ts.isBindingElement(node)) {
      const names = [];
      bindingNames(node.name, names);
      for (const n of names) destructured.add(n);
    }
    if (inSrc) {
      if (ts.isPropertySignature(node) && node.name && ts.isIdentifier(node.name))
        fieldDecls.push({ name: node.name.text, file, owner: 'iface' });
      if (ts.isPropertyDeclaration(node) && ts.isIdentifier(node.name))
        fieldDecls.push({ name: node.name.text, file, owner: 'class' });
      // store 成员
      if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 'defineStore') {
        const arg = node.arguments[1];
        if (arg && ts.isObjectLiteralExpression(arg)) {
          for (const prop of arg.properties) {
            if (!ts.isPropertyAssignment(prop) || !ts.isIdentifier(prop.name)) continue;
            const section = prop.name.text;
            if (section === 'state') {
              let v = prop.initializer;
              if (ts.isArrowFunction(v) || ts.isFunctionExpression(v)) v = v.body;
              v = unwrapParen(v);
              if (ts.isObjectLiteralExpression(v))
                for (const p2 of v.properties) if (p2.name && ts.isIdentifier(p2.name)) storeMembers.push({ name: p2.name.text, file, section: 'state' });
            } else if (section === 'actions' || section === 'getters') {
              const v = unwrapParen(prop.initializer);
              if (ts.isObjectLiteralExpression(v))
                for (const p2 of v.properties) if (p2.name && ts.isIdentifier(p2.name)) storeMembers.push({ name: p2.name.text, file, section });
            }
          }
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
}

// ---------- 合并 .vue template 的成员访问（template 里 store.x / item.y 只出现在文本中） ----------
for (const [f, names] of vueTemplateMembers) {
  for (const n of names) {
    memberUseAll.set(n, (memberUseAll.get(n) || 0) + 1);
    let bm = memberUseByFile.get(n);
    if (!bm) memberUseByFile.set(n, (bm = new Map()));
    bm.set(f, (bm.get(f) || 0) + 1);
  }
}

// ---------- A ----------
const A1 = [], A2 = [], A3 = [];
for (const d of exportDefs) {
  const m = identUse.get(d.name);
  let otherSrc = 0, scriptsTests = 0, self = 0;
  if (m) for (const [f, c] of m) {
    if (f === d.file) self += c;
    else if (f.startsWith('src/')) otherSrc += c;
    else scriptsTests += c;
  }
  const rec = { ...d, self, otherSrc, scriptsTests };
  if (otherSrc === 0 && scriptsTests === 0) (self <= 1 ? A1 : A2).push(rec);
  else if (otherSrc === 0 && scriptsTests > 0) A3.push(rec);
}

// ---------- B：类型字段零访问 ----------
const seen = new Set();
const zeroFields = [];
for (const fd of fieldDecls) {
  if (memberUseAll.get(fd.name) || destructured.has(fd.name)) continue;
  const k = fd.name + '@' + fd.file;
  if (seen.has(k)) continue;
  seen.add(k);
  zeroFields.push(fd);
}

// ---------- C：store 成员未在声明文件外被访问 ----------
const zeroStoreMembers = [];
const seenSm = new Set();
for (const sm of storeMembers) {
  if (seenSm.has(sm.name)) continue;
  // 该名字在任何非声明文件里被 `.` 访问过？
  let outside = 0;
  const m = memberUseByFile.get(sm.name);
  if (m) for (const [f, c] of m) if (f !== sm.file) outside += c;
  // 名字出现在别处解构里也算被消费
  if (outside === 0 && !destructured.has(sm.name)) {
    const selfM = memberUseByFile.get(sm.name)?.get(sm.file) || 0;
    zeroStoreMembers.push({ ...sm, selfUses: selfM });
  }
  seenSm.add(sm.name);
}

// ---------- 输出 ----------
const lines = [];
const P = (s = '') => lines.push(s);
const groupBy = (arr, kf) => {
  const g = new Map();
  for (const x of arr) {
    const k = kf(x);
    if (!g.has(k)) g.set(k, []);
    g.get(k).push(x);
  }
  return g;
};
const splitKind = (arr) => ({ value: arr.filter((x) => !TYPE_KINDS.has(x.kind)), type: arr.filter((x) => TYPE_KINDS.has(x.kind)) });
const topDir = (f) => f.split('/').slice(0, 2).join('/');

P(`导出符号 ${exportDefs.length} 个 | 类型字段声明 ${fieldDecls.length} 处 | store 成员 ${storeMembers.length} 个`);
P('');

function dump(tag, arr) {
  if (!arr.length) return;
  P(`================ ${tag} ================`);
  const { value, type } = splitKind(arr);
  if (value.length) {
    P(`  >> 值符号（function/const/class/enum）：${value.length} 个`);
    for (const [dir, list] of groupBy(value, (x) => topDir(x.file)))
      for (const x of list.sort((a, b) => a.file.localeCompare(b.file))) P(`    [${x.kind}] ${x.name}  <- ${x.file}  (自用${x.self}/跨文件${x.otherSrc}/测试${x.scriptsTests})`);
  }
  if (type.length) {
    P(`  >> 类型符号（interface/type，仅供他处标注）：${type.length} 个`);
    P('    ' + type.map((x) => `${x.name}@${x.file}`).join('  '));
  }
  P('');
}

dump(`A1. 完全死符号（定义之外零出现）`, A1);
dump(`A2. 仅同文件自用（未跨模块导出）`, A2);
dump(`A3. 仅被 scripts/tests 消费（游戏运行时未接线）`, A3);

P(`================ B. 零成员访问的类型字段: ${zeroFields.length} ================`);
for (const [file, list] of [...groupBy(zeroFields, (x) => x.file).entries()].sort((a, b) => b[1].length - a[1].length))
  P(`${file} (${list.length}): ${list.map((x) => x.name).join(', ')}`);
P('');

P(`================ C. store 成员：声明文件外零访问: ${zeroStoreMembers.length} ================`);
for (const [file, list] of [...groupBy(zeroStoreMembers, (x) => x.file).entries()].sort((a, b) => b[1].length - a[1].length)) {
  P(`--- ${file} ---`);
  for (const x of list) P(`  [${x.section}] ${x.name}  (同文件自用 ${x.selfUses} 次)`);
}

fs.writeFileSync(OUT, lines.join('\n'), 'utf8');

// ---------- 基线回归对比 ----------
// 纳入基线的范围：A1/A3 的**值符号** + B 字段 + C store 成员。
// 不含 A2（多为正常内部辅助）与 interface/type（零引用不构成缺口）。
const keySet = new Set();
for (const x of A1) if (!TYPE_KINDS.has(x.kind)) keySet.add(`A1|${x.name}|${x.file}`);
for (const x of A3) if (!TYPE_KINDS.has(x.kind)) keySet.add(`A3|${x.name}|${x.file}`);
for (const x of zeroFields) keySet.add(`B|${x.name}|${x.file}`);
for (const x of zeroStoreMembers) keySet.add(`C|${x.file}|${x.section}|${x.name}`);

const UPDATE = process.argv.slice(2).includes('--update-baseline');

function writeBaseline() {
  const payload = {
    _comment:
      '接线审计基线 —— 记录「已登记的历史缺口」。新增缺口会报 NEW 且退出码为 1；' +
      '确认新增项无碍后执行：npm run audit:wiring -- --update-baseline',
    generatedAt: new Date().toISOString(),
    counts: {
      A1: A1.length, A3: A3.length, B: zeroFields.length, C: zeroStoreMembers.length,
      tracked: keySet.size,
    },
    entries: [...keySet].sort(),
  };
  fs.writeFileSync(BASELINE, JSON.stringify(payload, null, 2) + '\n', 'utf8');
}

let baseline = null;
if (fs.existsSync(BASELINE) && !UPDATE) {
  try {
    baseline = new Set(JSON.parse(fs.readFileSync(BASELINE, 'utf8')).entries || []);
  } catch (e) {
    console.log(`! 基线文件损坏，按无基线处理：${e.message}`);
  }
}

console.log('接线审计（audit-wiring）—— 配而不用 / 未接线');
console.log('');

if (UPDATE || !baseline) {
  writeBaseline();
  console.log(UPDATE ? '已更新基线。' : '未找到基线 —— 已按当前状态建立基线（首跑不报错）。');
  console.log(`基线：scripts/wiring-baseline.json（${keySet.size} 条已登记缺口）`);
  console.log(`分项：A1 ${A1.length} / A3 ${A3.length} / B ${zeroFields.length} / C ${zeroStoreMembers.length}`);
  console.log(`完整明细：${path.basename(OUT)}`);
  process.exit(0);
}

const NEWS = [...keySet].filter((k) => !baseline.has(k)).sort();
const FIXED = [...baseline].filter((k) => !keySet.has(k)).sort();

if (NEWS.length) {
  console.log(`! NEW —— 新增缺口 ${NEWS.length} 条（不在基线内；处理或确认后用 --update-baseline 吸收）：`);
  for (const k of NEWS) console.log(`    ! ${k}`);
  console.log('');
}
if (FIXED.length) {
  console.log(`- FIXED —— 基线中已消失 ${FIXED.length} 条（用 --update-baseline 清理，或直接享受改善）：`);
  for (const k of FIXED) console.log(`    - ${k}`);
  console.log('');
}
console.log(`汇总：NEW ${NEWS.length} / FIXED ${FIXED.length} / KNOWN ${keySet.size - NEWS.length}`);
console.log(`完整明细：${path.basename(OUT)}（A1 死符号 / A2 仅自用 / A3 仅测试 / B 零访问字段 / C store 死成员）`);

process.exit(NEWS.length ? 1 : 0);
