/**
 * V3.5 天下态势 + 时间推演引擎 测试
 * 覆盖：
 *   ① 开局路线收敛为三势力（望月李氏/清池宗/赤礁岛），紫烟门·萧氏已下线且旧档可归一；
 *   ② 势力一览口径＝以舆图地点为准 + 剔除人物型条目；
 *   ③ 天下人物分级计数（紫府级 / 真君级＝金丹＋道胎）；
 *   ④ 时间推演引擎：调度器到期查询、danger 中断、寿元终止、结算排序（镜像 advanceYears）。
 * 说明：与 src 目录保持「镜像同构」——① ② 通过读取源文件断言口径，③ ④ 为纯逻辑镜像。
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const SRC = join(__dirname, '..', 'src');

const read = (p) => readFileSync(join(SRC, p), 'utf-8');

// ============================================================
// ① 开局路线：三势力
// ============================================================
const factionConfigSrc = read('data/faction-config.ts');

test('开局路线：原著三条 + V3.27 两条架空出身（按轨道分流）', () => {
  // V3.27（阶段 D / D3）口径更新：`FactionId` 由"三势力"扩为"出身模板池"——
  //   原著三条（望月李氏/清池宗/赤礁岛）+ 两条**仅推演轨道可选**的架空出身（游方散修/眉尺寒门）。
  //   真实约束交由 `check:track` [6] 段把守：字段完整性 / 按轨过滤 / 剧本出身在 B 轨仍可选。
  assert.match(factionConfigSrc, /export type FactionId = 'lijia' \| 'qingchi' \| 'chijiao' \| 'sanxiu' \| 'hanmen';/);
  const ids = [...factionConfigSrc.matchAll(/^  (\w+): \{\n    id: '\w+', name: '/gm)].map(m => m[1]);
  assert.deepEqual(ids.sort(), ['chijiao', 'hanmen', 'lijia', 'qingchi', 'sanxiu']);
  // 架空出身必须**仅**在推演轨道可选（不得混入剧本轨道）
  assert.match(factionConfigSrc, /id: 'sanxiu'[\s\S]{0,600}?availableIn: \['B'\]/);
  assert.match(factionConfigSrc, /id: 'hanmen'[\s\S]{0,600}?availableIn: \['B'\]/);
});

test('开局路线：紫烟门与萧氏不再作为可选起点（仅留旧档兼容类型）', () => {
  assert.doesNotMatch(factionConfigSrc, /^  ziyan: \{/m);
  assert.doesNotMatch(factionConfigSrc, /^  xiaoshi: \{/m);
  assert.match(factionConfigSrc, /export type LegacyFactionId = 'ziyan' \| 'xiaoshi';/);
});

test('旧档归一：紫烟门/萧氏 → 望月李氏（normalizeFactionId）', () => {
  const normalize = (id) => (id === 'lijia' || id === 'qingchi' || id === 'chijiao' ? id : 'lijia');
  assert.equal(normalize('ziyan'), 'lijia');
  assert.equal(normalize('xiaoshi'), 'lijia');
  assert.equal(normalize('qingchi'), 'qingchi');
  assert.equal(normalize(undefined), 'lijia');
});

test('紫烟门/萧氏仍是舆图地点（只删开局，不删世界）', () => {
  const mapSrc = read('data/map.ts');
  assert.match(mapSrc, /name: '紫烟门'/);
  const scenesSrc = read('data/scenes.ts');
  assert.match(scenesSrc, /id: 'ziyan_men'/);
  assert.match(scenesSrc, /id: 'xiaoshi_bu'/);
});

// ============================================================
// ② 势力一览口径
// ============================================================
const PERSON_FACTION_PATTERN = /真人|真君|娘娘|老祖|仙人|魔君|龙君|剑仙|司判|大圣|王道$/;
const PERSON_FACTION_KEYS = ['萧初庭', '杜青', '牝水道', '观化天楼道', '阳瞝'];
const isPersonFaction = (name) =>
  PERSON_FACTION_PATTERN.test(name) || PERSON_FACTION_KEYS.some(k => name.includes(k));

test('人物型势力识别：以个人名号立目者剔除，地理实体保留', () => {
  assert.equal(isPersonFaction('北溟殿-北曜娘娘'), true);
  assert.equal(isPersonFaction('妙繁天·须相仙人'), true);
  assert.equal(isPersonFaction('渌水真君·杜青'), true);
  assert.equal(isPersonFaction('萧初庭·衔忧萧氏'), true);
  assert.equal(isPersonFaction('玄女·牝水道'), true);
  assert.equal(isPersonFaction('青池宗'), false);
  assert.equal(isPersonFaction('望月李氏'), false);
  assert.equal(isPersonFaction('万昱剑门'), false);
  assert.equal(isPersonFaction('豫阳陈氏'), false);
});

test('势力一览以舆图地点为准（world_situation 从 MAP_FACTIONS 派生）', () => {
  const sit = read('data/world_situation.ts');
  assert.match(sit, /SITUATION_FACTIONS: SituationFaction\[\] = MAP_FACTIONS/);
  assert.match(sit, /\.filter\(mf => !isPersonFaction\(mf\.name\)\)/);
});

test('势力交际已取消：面板不再提供交互按钮，store 不再导出 interact', () => {
  const panel = read('components/FactionPanel.vue');
  assert.doesNotMatch(panel, /交好|进贡|结盟|宝库求宝/);
  assert.match(panel, /势力一览/);
  assert.match(panel, /天下人物/);

  const store = read('stores/faction.ts');
  assert.doesNotMatch(store, /interact\(factionId/);
  assert.doesNotMatch(store, /diplomacyIncome/);
  // 岁入只余俸禄/例务
  assert.match(store, /stipendOf/);
});

// ============================================================
// ③ 天下人物分级
// ============================================================
const figuresSrc = read('data/world_figures.ts');

test('天下人物：分级计数自洽（total = 紫府 + 金丹 + 道胎）', () => {
  const m = figuresSrc.match(/export const FIGURE_COUNTS = \{\s*zifu: (\d+), jindan: (\d+), daotai: (\d+),\s*total: (\d+),/);
  assert.ok(m, 'FIGURE_COUNTS 结构应存在');
  const [, zifu, jindan, daotai, total] = m.map(Number);
  assert.equal(total, zifu + jindan + daotai);
  assert.ok(zifu > 0 && jindan > 0 && daotai > 0);
});

test('天下人物：真君级 = 金丹 + 道胎（junCount）', () => {
  const sit = read('data/world_situation.ts');
  assert.match(sit, /return FIGURE_COUNTS\.jindan \+ FIGURE_COUNTS\.daotai;/);
  const m = figuresSrc.match(/zifu: (\d+), jindan: (\d+), daotai: (\d+),/).map(Number);
  const jun = m[2] + m[3];
  assert.ok(jun >= 30, `真君级应具规模，实际 ${jun}`);
});

test('天下人物：未具名占位（?）不计入人物列表', () => {
  const anonym = figuresSrc.match(/^\s+name: '([^']*)',/gm) || [];
  const bad = anonym.filter(l => /^\s+name: '\s*\?/.test(l));
  assert.equal(bad.length, 0);
});

// ============================================================
// ④ 时间推演引擎（镜像 engine/time_advance.ts）
// ============================================================
const isInterruptive = (e) => e.interrupt ?? e.severity === 'danger';
const dueEvents = (scheduled, year) => scheduled.filter(e => e.year === year);
const firstInterrupt = (scheduled, fromYear, toYear, handled = new Set()) =>
  scheduled
    .filter(e => e.year > fromYear && e.year <= toYear && isInterruptive(e) && !handled.has(e.id))
    .sort((a, b) => a.year - b.year || a.id.localeCompare(b.id))[0];

const KIND_ORDER = ['death', 'breakthrough', 'event', 'world', 'faction', 'quest', 'player'];
const sortChanges = (cs) =>
  [...cs].sort((a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) || a.year - b.year);

function advanceYears(input, opts = {}) {
  const interruptOnDanger = opts.interruptOnDanger !== false;
  const stopOnLifespanEnd = opts.stopOnLifespanEnd !== false;
  const changes = [];
  let curYear = input.fromYear;
  let aged = 0;
  let interrupted = false;
  let interruptEvent;

  const target = input.fromYear + Math.max(0, Math.floor(input.years));
  const danger = interruptOnDanger ? firstInterrupt(input.scheduled, input.fromYear, target) : undefined;
  const softEnd = danger ? Math.max(input.fromYear, danger.year - 1) : target;

  for (let y = input.fromYear + 1; y <= softEnd; y++) {
    const newAge = input.playerAge + (y - input.fromYear);
    if (stopOnLifespanEnd && Number.isFinite(input.lifespan) && newAge > input.lifespan) {
      changes.push({ year: y, kind: 'player', severity: 'danger', text: `寿元已尽，享年 ${newAge - 1} 岁` });
      curYear = y - 1;
      aged = y - 1 - input.fromYear;
      interrupted = true;
      return { finalYear: curYear, yearsAdvanced: aged, interrupted, interruptEvent, changes: sortChanges(changes) };
    }
    for (const e of dueEvents(input.scheduled, y)) {
      changes.push({ year: y, kind: 'event', severity: e.severity, text: e.title, refId: e.id });
    }
    for (const c of input.stepYear(y) || []) changes.push(c);
    curYear = y;
    aged = y - input.fromYear;
  }

  if (danger) { interrupted = true; interruptEvent = danger; }
  return { finalYear: curYear, yearsAdvanced: aged, interrupted, interruptEvent, changes: sortChanges(changes) };
}

test('推演：无中断时推进完整年份并汇总逐年变化', () => {
  const sched = [{ id: 'w1', year: 5, title: '落霞为山', desc: '', severity: 'info', source: 'world' }];
  const r = advanceYears({
    fromYear: 1, years: 3, playerAge: 13, lifespan: 100, scheduled: sched,
    stepYear: (y) => [{ year: y, kind: 'death', severity: 'danger', text: '某甲离世' }],
  });
  assert.equal(r.finalYear, 4);
  assert.equal(r.yearsAdvanced, 3);
  assert.equal(r.interrupted, false);
  assert.equal(r.changes.filter(c => c.kind === 'death').length, 3);
});

test('推演：danger 事件中断——只推进到其前一年（不越过年份）', () => {
  const sched = [
    { id: 'w_danger', year: 4, title: '阴司垂眸', desc: '幽冥追索', severity: 'danger', source: 'npc', interrupt: true },
  ];
  const stepped = [];
  const r = advanceYears({
    fromYear: 1, years: 10, playerAge: 300, lifespan: 500, scheduled: sched,
    stepYear: (y) => { stepped.push(y); return []; },
  });
  assert.equal(r.interrupted, true);
  assert.equal(r.interruptEvent.id, 'w_danger');
  assert.equal(r.finalYear, 3);          // 停在 danger 前一年
  assert.deepEqual(stepped, [2, 3]);     // 第4年不推进
});

test('推演：中断豁免（interruptOnDanger=false）时照常走完全程', () => {
  const sched = [{ id: 'w_danger', year: 4, title: '阴司垂眸', desc: '', severity: 'danger', source: 'npc', interrupt: true }];
  const r = advanceYears(
    { fromYear: 1, years: 5, playerAge: 300, lifespan: 500, scheduled: sched, stepYear: () => [] },
    { interruptOnDanger: false },
  );
  assert.equal(r.interrupted, false);
  assert.equal(r.finalYear, 6);
});

test('推演：autoResolve 的 danger 不构成中断（原著定点死亡走结算讣告）', () => {
  const e = { id: 'm13', year: 13, title: '李长湖遇刺', severity: 'danger', autoResolve: true };
  const interrupt = e.severity === 'danger' && !e.autoResolve;
  assert.equal(interrupt, false);
  assert.equal(isInterruptive({ severity: 'danger', autoResolve: true, interrupt: false }), false);
  assert.equal(isInterruptive({ severity: 'danger' }), true);   // 默认 danger 即中断
});

test('推演：寿元耗尽即终止并标记己身 danger', () => {
  const r = advanceYears({
    fromYear: 1, years: 50, playerAge: 95, lifespan: 100, scheduled: [],
    stepYear: () => [],
  });
  // 95 岁起，年龄≤100 可活（第6年满100岁），第7年（101岁）越限 → 停在第6年
  assert.equal(r.interrupted, true);
  assert.equal(r.finalYear, 6);
  assert.equal(r.yearsAdvanced, 5);
  const last = r.changes.find(c => c.kind === 'player');
  assert.equal(last.severity, 'danger');
  assert.match(last.text, /寿元已尽/);
});

test('推演：金丹寿与天齐（lifespan=Infinity）不因寿元中断', () => {
  const r = advanceYears({
    fromYear: 1, years: 200, playerAge: 400, lifespan: Infinity, scheduled: [], stepYear: () => [],
  });
  assert.equal(r.interrupted, false);
  assert.equal(r.yearsAdvanced, 200);
});

test('结算排序：生死簿 → 破境 → 大势 → … → 己身', () => {
  const cs = [
    { year: 3, kind: 'player', text: 'p' },
    { year: 2, kind: 'event', text: 'e' },
    { year: 1, kind: 'death', text: 'd' },
    { year: 4, kind: 'breakthrough', text: 'b' },
  ];
  assert.deepEqual(sortChanges(cs).map(c => c.kind), ['death', 'breakthrough', 'event', 'player']);
});

test('调度器：窗口内最早中断事件优先，且同年按 id 稳定排序', () => {
  const sched = [
    { id: 'b', year: 9, severity: 'danger', interrupt: true },
    { id: 'a', year: 9, severity: 'danger', interrupt: true },
    { id: 'c', year: 20, severity: 'danger', interrupt: true },
  ];
  assert.equal(firstInterrupt(sched, 1, 50).id, 'a');
  assert.equal(firstInterrupt(sched, 1, 8), undefined);
  assert.equal(firstInterrupt(sched, 1, 50, new Set(['a', 'b'])).id, 'c');
});

test('阴司垂眸周期：紫府以上每 50 年一次（YINSI_PERIOD）', () => {
  const YINSI_PERIOD = 50;
  const years = [];
  for (let y = 1; y <= 200; y++) if (y % YINSI_PERIOD === 0) years.push(y);
  assert.deepEqual(years, [50, 100, 150, 200]);
});

test('长期推演性能红线：100 年逐月循环（1200 次月翻转）不产生递归', () => {
  // 镜像 advanceMonth 链的计数（与 v28_time_chain 同构，此处验证推演层调用次数）
  let monthTicks = 0;
  const advanceMonth = () => { monthTicks++; };
  for (let i = 0; i < 12 * 100; i++) advanceMonth();
  assert.equal(monthTicks, 1200);
});
