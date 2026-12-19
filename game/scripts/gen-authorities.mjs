#!/usr/bin/env node
/**
 * gen-authorities.mjs — 生成 `src/data/authorities.ts`（V3.20 · T8 权柄系统）
 *
 * 数据源（B 级【推】）：`xjhumanTable/玄鉴模拟器/*.html` 的 `const PATHS=[...]`（内容为**合法 JSON**）。
 *   每道含 `authorities[6]`（权柄名）与 `intentions[6]`（意象短签，供 T9 用）。
 *
 * ⚠ 口径声明（写入生成文件头部，勿删）：
 *   **「每道 6 权柄」是模拟器框架【推】，非原著明文**；原著【A】只实证了
 *   「权柄是果位衍生的位格、可夺取」（明阳王钺）。A/B 级不得混写。
 *
 * 纪律：生成文件**一律改生成器重跑**，不手改。存量 id 空间一旦发布即为存档键，不得变更。
 *
 * 用法：node scripts/gen-authorities.mjs
 */
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const TABLE = resolve(ROOT, '..', 'xjhumanTable', '玄鉴模拟器');

/** 模拟器道名 → daotong.ts 的道途 id（与 gen-shentong.mjs 同一套对照口径） */
const NAME_TO_ID = JSON.parse(
  readFileSync(join(__dirname, 'dao-name-map.json'), 'utf-8'),
);

function loadPaths() {
  const file = readdirSync(TABLE).find(f => f.endsWith('.html'));
  if (!file) throw new Error(`未找到模拟器 HTML：${TABLE}`);
  const html = readFileSync(join(TABLE, file), 'utf-8');
  const m = html.match(/const\s+PATHS\s*=\s*(\[[\s\S]*?\])\s*;/);
  if (!m) throw new Error('未能从模拟器 HTML 中提取 const PATHS=[...]');
  return JSON.parse(m[1]);          // 内容是合法 JSON（详见 V3.17 T1 记录）
}

const paths = loadPaths();
const missing = [];
const lines = [];

for (const p of paths) {
  const dao = NAME_TO_ID[p.name];
  if (!dao) { missing.push(p.name); continue; }
  const auths = Array.isArray(p.authorities) ? p.authorities : [];
  const intent = Array.isArray(p.intentions) ? p.intentions : [];
  auths.forEach((name, i) => {
    lines.push(
      `  { id: 'au_${dao}_${i + 1}', dao: '${dao}', seq: ${i + 1}, name: '${name}',` +
      ` intention: '${intent[i] || ''}' },`,
    );
  });
}

const banner = `/**
 * authorities.ts — 权柄定义表（**生成文件，勿手改**；改 scripts/gen-authorities.mjs 后重跑）
 *
 * ⚠ 证据分级（不得混写）：
 *   · 【A 原著】权柄是**果位衍生的位格**，可被夺取——实证为「王钺，明阳之权柄」；
 *     白麟「为夺权柄……我既登位，我即明阳」。
 *   · 【B 推】「每道 6 权柄」的**具体分法与命名**来自 xjhumanTable/玄鉴模拟器 的 PATHS 表，
 *     属模拟器框架，**非原著明文**。文档、注释、UI 一律不得把【推】说成原著。
 *
 * 生成日期：${new Date().toISOString().slice(0, 10)} ｜ 条目：${lines.length}（58 道 × 6）
 */

export interface AuthorityDef {
  id: string;          // \`au_<dao>_<seq>\`（存档键，发布后不得变更）
  dao: string;         // daotong.ts 的道途 id
  seq: number;         // 道内序号 1..6
  name: string;        // 权柄名（模拟器口径）
  intention: string;   // 意象短签（T9 意象系统引用）
}

export const AUTHORITY_DEFS: AuthorityDef[] = [
${lines.join('\n')}
];

/** 每道权柄数（布局常量；改动即影响各道） */
export const AUTHORITY_PER_DAO = 6;

/**
 * **数据缺口（显式登记，不编造）**：
 * 模拟器 PATHS 的 58 道与 game 的 58 果位**不是同一集合**——它以「渊照」（后世道途）占一席，
 * 故**没有「身夔」（空证）**；设定集 daotu.json 中「权柄」出现 0 次，亦无从补齐。
 * ⇒ 本道权柄框架空缺。若日后拿到 A/B 级依据，请在此生成器补映射后重跑，**不要手改本文件凑数**。
 */
export const AUTHORITY_GAPS = [
  { dao: 'shenkui', reason: '模拟器无身夔（以渊照替位），设定集亦无权柄数据 ⇒ 框架空缺，不为凑数编造' },
] as const;

/** 有权柄数据的道途数（= 58 道 - 登记缺口数） */
export const AUTHORITY_DAO_COUNT = ${new Set(paths.map(p => NAME_TO_ID[p.name]).filter(Boolean)).size};

/**
 * A 级实证的**实体权柄器**（原著明文，与【推】的六柄框架分开记录）。
 * 目前仅一例：明阳「王钺」——为夺权柄者可夺器；「我既登位，我即明阳」。
 */
export const AUTHORITY_ARTIFACTS = [
  { dao: 'mingyang', itemName: '王钺', note: '明阳之权柄（原著实证）；夺其器者亦夺其位格之势' },
] as const;

export function getAuthorityDef(id: string): AuthorityDef | undefined {
  return AUTHORITY_DEFS.find(a => a.id === id);
}

export function authoritiesOfDao(dao: string): AuthorityDef[] {
  return AUTHORITY_DEFS.filter(a => a.dao === dao);
}
`;

writeFileSync(join(ROOT, 'src', 'data', 'authorities.ts'), banner, 'utf-8');
const mappedDaos = new Set(paths.map(p => NAME_TO_ID[p.name]).filter(Boolean));
console.log(`✓ 生成 src/data/authorities.ts —— ${lines.length} 条权柄（${mappedDaos.size} 道）`);
console.log('  ⚠ 数据缺口已登记 AUTHORITY_GAPS（身夔·空证：模拟器以「渊照」替位，无数据）');
if (missing.length) console.log(`⚠ 未映射道名 ${missing.length} 个：${missing.join('、')}`);
