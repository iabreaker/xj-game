#!/usr/bin/env node
/**
 * gen-world-figures.mjs — 从 xjhumanTable/human/human.json 生成 src/data/world_figures.ts
 *
 * 数据源结构：human.json = { image_1..image_13: { 势力|妖属: [ { 名称, 区域, 领地,
 *   道胎:[{姓名,境界,神通,备注}], 金丹:[...], 紫府:[...], 筑基:[...] } ] } }
 *
 * 产出：天下人物（紫府级 / 真君级）图鉴——供「天下态势·天下人物」计数与展开详情使用。
 * 分级口径（原著）：
 *   紫府 → 紫府级（真人）
 *   金丹 / 道胎 → 真君级（真君 / 仙人）
 *
 * 运行：node scripts/gen-world-figures.mjs
 * 生成文件勿手改（勿手动编辑 world_figures.ts）。
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..', '..');
const SRC = join(ROOT, 'xjhumanTable', 'human', 'human.json');
const OUT = join(__dirname, '..', 'src', 'data', 'world_figures.ts');

/** 原始境界键 → 图鉴分级 */
const TIER_OF = {
  道胎: { tier: 'daotai', tierCn: '道胎级' },
  金丹: { tier: 'jindan', tierCn: '真君级' },
  紫府: { tier: 'zifu', tierCn: '紫府级' },
};
/** 参与抽取的容器键（势力图谱 / 妖属图谱） */
const CONTAINERS = ['势力', '妖属'];

const raw = JSON.parse(readFileSync(SRC, 'utf-8'));

/** name|tier → record（同一人多次出现时合并领地） */
const map = new Map();
let skipped = 0;

/** 原名未具（'?'、'? ? 真人' 之类占位）——不计入人物计数 */
function isAnonymous(name) {
  return !name || /^[?\s]/.test(name);
}

function push(entry, realmKey, person) {
  const cfg = TIER_OF[realmKey];
  if (!cfg) return;
  const name = String(person['姓名'] ?? '').trim();
  if (isAnonymous(name)) { skipped++; return; }
  const detail = String(person['神通'] ?? person['境界'] ?? '').trim();
  const note = String(person['备注'] ?? '').trim();
  const place = String(entry['领地'] ?? entry['名称'] ?? '').trim();
  const region = String(entry['区域'] ?? '').trim();

  const key = `${name}|${cfg.tier}`;
  const exist = map.get(key);
  if (exist) {
    if (place && !exist.places.includes(place)) exist.places.push(place);
    if (region && !exist.regions.includes(region)) exist.regions.push(region);
    if (detail && !exist.detail) exist.detail = detail;
    if (note && !exist.note) exist.note = note;
    return;
  }
  map.set(key, {
    name,
    tier: cfg.tier,
    tierCn: cfg.tierCn,
    realmCn: realmKey,
    detail,
    note,
    places: place ? [place] : [],
    regions: region ? [region] : [],
  });
}

for (const imageKey of Object.keys(raw)) {
  const image = raw[imageKey];
  if (!image || typeof image !== 'object') continue;
  for (const ckey of CONTAINERS) {
    const groups = image[ckey];
    if (!Array.isArray(groups)) continue;
    for (const entry of groups) {
      if (!entry || typeof entry !== 'object') continue;
      for (const realmKey of Object.keys(TIER_OF)) {
        const list = entry[realmKey];
        if (!Array.isArray(list)) continue;
        for (const person of list) {
          if (person && typeof person === 'object') push(entry, realmKey, person);
        }
      }
    }
  }
}

const figures = [...map.values()].sort((a, b) => {
  const order = { zifu: 0, jindan: 1, daotai: 2 };
  if (order[a.tier] !== order[b.tier]) return order[a.tier] - order[b.tier];
  return a.name.localeCompare(b.name, 'zh-Hans-CN');
});

const counts = { zifu: 0, jindan: 0, daotai: 0 };
for (const f of figures) counts[f.tier]++;

const esc = (s) => String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
const arr = (xs) => (xs.length ? `[${xs.map(x => `'${esc(x)}'`).join(', ')}]` : '[]');

const lines = [];
lines.push('/**');
lines.push(' * world_figures.ts — 天下人物图鉴（生成文件，勿手改）');
lines.push(' * 由 scripts/gen-world-figures.mjs 从 xjhumanTable/human/human.json 生成');
lines.push(` * 共 ${figures.length} 位：紫府级 ${counts.zifu} · 金丹真君 ${counts.jindan} · 道胎 ${counts.daotai}`);
lines.push(` * 另有 ${skipped} 条原著未具名记录（'?' 占位）未计入`);
lines.push(' * 分级：紫府→紫府级；金丹/道胎→真君级（原著：紫府称真人，金丹称真君）');
lines.push(' */');
lines.push('');
lines.push("export type FigureTier = 'zifu' | 'jindan' | 'daotai';");
lines.push('');
lines.push('export interface WorldFigure {');
lines.push('  name: string;            // 姓名（含道号，如「李曦明 昭景真人」）');
lines.push('  tier: FigureTier;        // 分级');
lines.push('  tierCn: string;          // 分级中文（紫府级/真君级/道胎级）');
lines.push('  realmCn: string;         // 原著境界键（紫府/金丹/道胎）');
lines.push('  detail: string;          // 神通或境界描述');
lines.push('  note: string;            // 原著备注');
lines.push('  places: string[];        // 所属领地/势力（可能多处）');
lines.push('  regions: string[];       // 活动区域');
lines.push('}');
lines.push('');
lines.push('export const WORLD_FIGURES: WorldFigure[] = [');
for (const f of figures) {
  lines.push('  {');
  lines.push(`    name: '${esc(f.name)}', tier: '${f.tier}', tierCn: '${f.tierCn}', realmCn: '${f.realmCn}',`);
  lines.push(`    detail: '${esc(f.detail)}', note: '${esc(f.note)}',`);
  lines.push(`    places: ${arr(f.places)}, regions: ${arr(f.regions)},`);
  lines.push('  },');
}
lines.push('];');
lines.push('');
lines.push('/** 图鉴分级 → 计数（紫府级 / 真君级） */');
lines.push('export const FIGURE_COUNTS = {');
lines.push(`  zifu: ${counts.zifu}, jindan: ${counts.jindan}, daotai: ${counts.daotai},`);
lines.push(`  total: ${figures.length}, anonymous: ${skipped},`);
lines.push('};');
lines.push('');
lines.push('/** 按分级取人物 */');
lines.push("export function figuresByTier(tier: FigureTier): WorldFigure[] {");
lines.push('  return WORLD_FIGURES.filter(f => f.tier === tier);');
lines.push('}');
lines.push('');
lines.push('/** 真君级 = 金丹 + 道胎（合计数） */');
lines.push('export function junFigures(): WorldFigure[] {');
lines.push("  return WORLD_FIGURES.filter(f => f.tier === 'jindan' || f.tier === 'daotai');");
lines.push('}');
lines.push('');
lines.push('/** 模糊搜索（姓名/道号/领地/区域/神通） */');
lines.push('export function searchFigures(kw: string): WorldFigure[] {');
lines.push('  const q = kw.trim();');
lines.push('  if (!q) return WORLD_FIGURES;');
lines.push('  return WORLD_FIGURES.filter(f =>');
lines.push("    f.name.includes(q) || f.detail.includes(q) || f.note.includes(q) ||");
lines.push("    f.places.some(p => p.includes(q)) || f.regions.some(r => r.includes(q)));");
lines.push('}');
lines.push('');

writeFileSync(OUT, lines.join('\n'), 'utf-8');
console.log(`[gen-world-figures] ${figures.length} 位天下人物 → ${OUT}`);
console.log(`  紫府级 ${counts.zifu} · 金丹 ${counts.jindan} · 道胎 ${counts.daotai}`);
