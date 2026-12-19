#!/usr/bin/env node
/**
 * audit-situation.mjs — 天下态势口径自检（V3.5）
 * 校验：① 势力一览 = 舆图地点 − 人物型条目；② 家族/区域/类型计数；③ 旧势力与舆图的对应落差。
 * 运行：node scripts/audit-situation.mjs
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const SRC = join(resolve(__dirname, '..'), 'src', 'data');

const mapSrc = readFileSync(join(SRC, 'map.ts'), 'utf-8');
const facSrc = readFileSync(join(SRC, 'factions.ts'), 'utf-8');

const PATTERN = /真人|真君|娘娘|老祖|仙人|魔君|龙君|剑仙|司判|大圣|王道$/;
const KEYS = ['萧初庭', '杜青', '牝水道', '观化天楼道', '阳瞝'];
const isPerson = (n) => PATTERN.test(n) || KEYS.some(k => n.includes(k));

const rows = [...mapSrc.matchAll(
  /\{ id: '([^']+)', name: '([^']+)', type: '([^']+)', x: ([\d.]+), y: ([\d.]+), region: '(\w+)'(?:, sceneId: '([^']+)')? \}/g,
)].map(m => ({ id: m[1], name: m[2], type: m[3], region: m[6], hasScene: !!m[7] }));

const dropped = rows.filter(r => isPerson(r.name));
const kept = rows.filter(r => !isPerson(r.name));

const byType = {};
for (const r of kept) byType[r.type] = (byType[r.type] || 0) + 1;
const byRegion = {};
for (const r of kept) byRegion[r.region] = (byRegion[r.region] || 0) + 1;

const legacy = [...facSrc.matchAll(/id: 'fc_\d+', name: '([^']+)'/g)].map(m => m[1]);

/** 名异实同归一（与 world_situation.ts NAME_ALIAS 同构） */
const NAME_ALIAS = {
  大鸱葵观: '大鸺葵观', 万昱剑门: '剑门·万昱剑门', 司马氏: '司马家',
  望月李氏: '望月湖·李家', 白邙都仙道: '白邺都仙道',
};
const TO_MAP_NAME = Object.fromEntries(Object.entries(NAME_ALIAS).map(([m, s]) => [s, m]));
/** 势力级别（与 factions.ts 同步解析） */
const LEVELS = [...facSrc.matchAll(/id: '(fc_\d+)', name: '([^']+)'[\s\S]*?level: '(\w+)'/g)]
  .reduce((acc, m) => ({ ...acc, [m[2]]: m[3] }), {});
const HIGH = ['daotai', 'jindan', 'zifu'];

const isOnMap = (n) => {
  const norm = TO_MAP_NAME[n] || n;
  return rows.some(r => r.name === norm || norm.includes(r.name) || r.name.includes(norm));
};
const orphans = legacy.filter(n => !isPerson(n) && !isOnMap(n));
const offMapHigh = orphans.filter(n => HIGH.includes(LEVELS[n]));
const prunedMinor = orphans.filter(n => !HIGH.includes(LEVELS[n]));

console.log('===== 天下态势 · 势力一览口径自检 =====');
console.log(`舆图据点总数      : ${rows.length}`);
console.log(`剔除人物型条目    : ${dropped.length}${dropped.length ? ' → ' + dropped.map(d => d.name).join('、') : ''}`);
console.log(`势力一览（采用）  : ${kept.length}`);
console.log(`可前往（有场景）  : ${kept.filter(r => r.hasScene).length}`);
console.log(`家族系            : ${kept.filter(r => r.type === '家族' || r.type === '家族联盟').map(r => r.name).join('、')}`);
console.log(`类型分布          : ${Object.entries(byType).map(([k, v]) => `${k}${v}`).join(' ')}`);
console.log(`区域分布          : ${Object.entries(byRegion).map(([k, v]) => `${k}${v}`).join(' ')}`);
console.log(`原著底本旧势力    : ${legacy.length}`);
console.log(`不与舆图对应      : ${orphans.length}`);
console.log(`  ├ 高境（志异区）: ${offMapHigh.length} → ${offMapHigh.join('、')}`);
console.log(`  └ 低境（已裁剪）: ${prunedMinor.length} → ${prunedMinor.join('、')}`);
