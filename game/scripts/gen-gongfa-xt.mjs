/**
 * gen-gongfa-xt.mjs — 从原著权威源 xiantong.js 生成全量功法数据
 * 用法：node scripts/gen-gongfa-xt.mjs
 * 输出：src/data/gongfa-xt.ts（GONGFA_XT 数组，与手写 gongfa.ts 按名称去重后合并）
 * 权威源：《玄鉴仙族-果位神通设定集-0913版》结构化数据（XT_DAO/XT_GONGS/XT_SHENTONG）
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.resolve(ROOT, '../玄鉴仙族 · 家族修仙_files/xiantong.js.下载');
const OUT = path.resolve(ROOT, 'src/data/gongfa-xt.ts');

const raw = fs.readFileSync(SRC, 'utf8');

function extractBlock(name) {
  const start = raw.indexOf(`const ${name} = `);
  if (start < 0) throw new Error(`找不到 ${name}`);
  const open = raw.slice(start).search(/[[{]/);
  const openIdx = start + open;
  const openChar = raw[openIdx];
  const closeChar = openChar === '{' ? '}' : ']';
  let depth = 0;
  for (let i = openIdx; i < raw.length; i++) {
    const c = raw[i];
    if (c === openChar) depth++;
    else if (c === closeChar) { depth--; if (depth === 0) return raw.slice(openIdx, i + 1); }
  }
  throw new Error(`${name} 块未闭合`);
}

const XT_DAO = eval('(' + extractBlock('XT_DAO') + ')');
const XT_GONGS = eval('(' + extractBlock('XT_GONGS') + ')');
const XT_SHENTONG = eval('(' + extractBlock('XT_SHENTONG') + ')');

// cn → en 映射
const cn2en = {};
for (const [cn, v] of Object.entries(XT_DAO)) cn2en[cn] = v.en;

// gongfa id → st id 反查（神通的 gongfa[] 数组）
const gf2st = {};
for (const [stId, st] of Object.entries(XT_SHENTONG)) {
  for (const g of (st.gongfa || [])) gf2st[g] = stId;
}

// 现有手写功法名单（按名称去重）
const gongfaTs = fs.readFileSync(path.resolve(ROOT, 'src/data/gongfa.ts'), 'utf8');
const existingNames = new Set([...gongfaTs.matchAll(/name:\s*'([^']+)'/g)].map(m => m[1]));

// 品级→价格（GONG_COST 口径）
const GONG_COST = { 1: 10, 2: 25, 3: 45, 4: 85, 5: 160, 6: 300, 7: 570, 8: 1080, 9: 2050 };

const lines = [];
let skipped = 0, generated = 0;
for (const g of XT_GONGS) {
  if (existingNames.has(g.name)) { skipped++; continue; }
  const daoEn = cn2en[g.daoCn];
  if (!daoEn) { console.warn(`跳过（无道统映射）: ${g.name} daoCn=${g.daoCn}`); continue; }
  const targetSt = gf2st[g.id] || undefined;
  const price = GONG_COST[g.tier] ?? 300;
  const part = g.part === '紫府篇' ? '紫府篇' : '筑基篇';
  lines.push(`  {
    id: 'gfa_xt_${g.id}', name: '${g.name.replace(/'/g, "\\'")}', tier: ${g.tier}, gradeName: '${g.grade}',
    dao: '${daoEn}', daoCn: '${g.daoCn}', part: '${part}',${g.target ? ` target: '${g.target.replace(/'/g, "\\'")}',` : ''}${targetSt ? ` targetSt: '${targetSt}',` : ''}
    speed: ${g.speed}, brk: ${g.brk}, power: ${g.power}, price: ${price},
    desc: '${g.desc.replace(/'/g, "\\'")}',
  },`);
  generated++;
}

const out = `/**
 * gongfa-xt.ts — 原著全量功法（生成文件，勿手改）
 * 由 scripts/gen-gongfa-xt.mjs 从权威源《玄鉴仙族-果位神通设定集-0913版》生成
 * 共 ${generated} 部（与 gongfa.ts 手写 ${existingNames.size} 部按名称去重，跳过 ${skipped} 部重名）
 */
import type { Gongfa } from './gongfa';

export const GONGFA_XT: Gongfa[] = [
${lines.join('\n')}
];
`;

fs.writeFileSync(OUT, out);
console.log(`✅ 生成 ${generated} 部（跳过重名 ${skipped} 部）→ ${path.relative(ROOT, OUT)}`);
