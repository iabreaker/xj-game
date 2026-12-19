/**
 * V3.16（NPC-18a）好感漂移与生死之交上限测试
 *
 * 镜像（源码契约 + 算法镜像）：运行时行为见 scripts/check-npc-runtime.mjs 第 [26] 段。
 *   ① 档位表单一口径（data/relation_rules.ts），96 = 生死之交、95 = 亲密；
 *   ② 年度漂移三条口径：只处理有往来记录者 / 区间 (FLOOR, 100) / 同年幂等；
 *   ③ 生死之交名录 ≤5，裁掉「最先达到该档位者」；
 *   ④ 两个新字段必须在 INITIAL_PLAYER 声明（否则 Pinia $state 会静默丢字段）；
 *   ⑤ 年度漂移接入 batchYearlyAdvance 的社交层。
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const SRC = join(__dirname, '..', 'src');
const read = (p) => readFileSync(join(SRC, p), 'utf-8');

const rules = read('data/relation_rules.ts');
const rel = read('engine/relationship.ts');
const player = read('stores/player.ts');
const types = read('stores/types.ts');
const npcAi = read('engine/npc_ai.ts');

// ============================================================
// ① 档位表单一口径
// ============================================================
test('档位表集中在 data/relation_rules.ts（零依赖，避免 store ↔ engine 循环引用）', () => {
  assert.match(rules, /export const RELATION_LEVELS = \[/);
  assert.match(rules, /\{ min: 96, max: 100, name: '生死之交'/);
  assert.match(rules, /export const INTIMATE_MIN = 96;/);
  assert.match(rules, /export const INTIMATE_MAX = 5;/);
  assert.match(rules, /export const INTIMATE_DEMOTE_TO = INTIMATE_MIN - 1;/);
  assert.match(rules, /export const RELATION_DRIFT_FLOOR = 50;/);
  assert.doesNotMatch(rules, /^import /m, '关系规则模块必须零依赖（否则会形成循环引用）');
  // 关系引擎改为从单一来源取表，不再自带副本
  assert.match(rel, /import \{ RELATION_LEVELS, RELATION_DRIFT_PER_YEAR, RELATION_DRIFT_FLOOR \} from '@\/data\/relation_rules';/);
  assert.doesNotMatch(rel, /const RELATION_LEVELS = \[/);
});

// ============================================================
// ② 漂移三条口径
// ============================================================
test('年度漂移：只处理有往来记录者 / 区间 (FLOOR, 100) / 同年幂等 / 年份由调用方下传', () => {
  assert.match(rel, /export function driftRelations\(year: number\): string\[\]/);
  assert.match(rel, /if \(player\.relationDriftYear === year\) return \[\];/);
  assert.match(rel, /if \(cur <= RELATION_DRIFT_FLOOR \|\| cur >= 100\) continue;/);
  assert.match(rel, /const gap = yearsSinceContact\(npcId, year\);/);
  assert.match(rel, /if \(gap < 1\) continue;/);
  // 性能纪律：年度路径不在循环内解析 store
  const body = rel.slice(rel.indexOf('export function driftRelations'));
  assert.ok(!/useTimeStore\(\)/.test(body.slice(0, 1400)), 'driftRelations 不得自行解析 time store（年份须传入）');
});

test('漂移算法镜像：不越过下限、不把 100 拉下来、只处理有记录者', () => {
  const FLOOR = 50;
  const drift = (cur, hadContact, gap) => {
    if (cur <= FLOOR || cur >= 100) return cur;
    if (!hadContact || gap < 1) return cur;
    return cur - 1;
  };
  assert.equal(drift(81, true, 10), 80);
  assert.equal(drift(50, true, 10), 50, '下限不衰减');
  assert.equal(drift(100, true, 10), 100, '满值不衰减');
  assert.equal(drift(90, false, -1), 90, '无往来记录不衰减');
  assert.equal(drift(90, true, 0), 90, '本年见过面不衰减');
});

// ============================================================
// ③ 生死之交名录上限
// ============================================================
test('生死之交名录 ≤5：写入侧统一裁剪，裁「最先达到者」', () => {
  assert.match(player, /enforceIntimateCap\(\): string\[\] \{/);
  assert.match(player, /setNPCRelation\(npcId: string, value: number\) \{[\s\S]{0,200}this\.enforceIntimateCap\(\);/,
    'setNPCRelation 是唯一写入点，裁剪必须挂在它后面');
  assert.match(player, /ids\.sort\(\(a, b\) => order\[a\] - order\[b\]\);/);
  assert.match(player, /const demoted = ids\.slice\(0, ids\.length - INTIMATE_MAX\);/);
});

test('名录裁剪算法镜像：第 6 人入册时裁掉最早的，而非数值最低的', () => {
  const INTIMATE_MIN = 96, INTIMATE_MAX = 5, DEMOTE = 95;
  const rel = {}, order = {};
  let seq = 0;
  const enforce = () => {
    for (const id in rel) if (rel[id] >= INTIMATE_MIN && order[id] === undefined) order[id] = ++seq;
    for (const id in order) if ((rel[id] || 0) < INTIMATE_MIN) delete order[id];
    const ids = Object.keys(order);
    if (ids.length <= INTIMATE_MAX) return [];
    ids.sort((a, b) => order[a] - order[b]);
    const out = ids.slice(0, ids.length - INTIMATE_MAX);
    for (const id of out) { rel[id] = DEMOTE; delete order[id]; }
    return out;
  };
  const set = (id, v) => { rel[id] = v; return enforce(); };

  set('a', 100);                      // 最先达到，数值最高
  for (const id of ['b', 'c', 'd', 'e']) set(id, 96);
  assert.equal(Object.keys(order).length, 5);
  const demoted = set('f', 96);       // 第 6 人
  assert.deepEqual(demoted, ['a'], '裁掉的是最早的 a（尽管它数值最高）');
  assert.equal(rel['a'], 95);
  assert.equal(Object.keys(order).length, 5);

  // 名额释放：b 跌出档位后，a 可重新晋入
  set('b', 95);
  set('a', 96);
  assert.equal(Object.keys(order).length, 5);
  assert.ok(order['a'] !== undefined && order['b'] === undefined);
});

// ============================================================
// ④ 新字段声明（Pinia $state 陷阱）
// ============================================================
test('三个新字段均声明在 INITIAL_PLAYER 与 PlayerState（否则存档静默丢字段）', () => {
  const initSeg = player.slice(player.indexOf('const INITIAL_PLAYER'), player.indexOf('export const usePlayerStore'));
  for (const f of ['intimateOrder', 'intimateSeq', 'relationDriftYear']) {
    assert.match(initSeg, new RegExp(`\\b${f}: `), `INITIAL_PLAYER 缺 ${f}`);
    assert.match(types, new RegExp(`\\b${f}\\?: `), `PlayerState 缺可选字段 ${f}`);
  }
});

// ============================================================
// ⑤ 接入年度推演
// ============================================================
test('年度漂移接入 batchYearlyAdvance 社交层（年份显式下传）', () => {
  assert.match(npcAi, /import \{ recordBondInteraction, driftRelations \} from '\.\/relationship';/);
  assert.match(npcAi, /\.\.\.driftRelations\(time\.year\),/);
});
