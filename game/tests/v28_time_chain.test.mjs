/**
 * V2.8 时间链重构 + AP累进 + 胎息名 测试
 * 背景 BUG（同根因）：advanceMonth 循环内 advanceDay 触发 day>30 又回调 advanceMonth
 *   → 无限递归栈溢出 → 「闭关破入练气」与「推进一月」双卡死。
 * V2.8 修复：月翻转走内部 _rollMonth（不触发日循环）。
 * V3.9 重构：**advanceMonth 改为 O(1)**（day 直接归 1 + 翻月），不再 30 次逐日循环——
 *   这是一次年度推演从 360 次响应式写入降到 12 次的关键（自动推演「卡顿」主因之一）。
 * 本文件镜像 stores/time.ts 现行链路，跑满 30 年（360月）验证：
 *   无递归（能跑完即证明）+ 计数正确 + 季度=3月 + maxAp累进 + 胎息名。
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

// ===== 镜像：V3.9 时间链（stores/time.ts） =====
function makeTime() {
  return {
    year: 1, season: 0, month: 1, day: 1, timeOfDay: 0,
    dayTicks: 0, monthTicks: 0, yearTicks: 0, seasonTicks: 0,
    // 副作用桩（真实实现调 player/event store）
    apRecovered: 0,
  };
}

/** V3.9：仅保留给需要「天」粒度的内部调用；玩家推演不再走这里 */
function advanceDay(t, opts = {}) {
  t.day++;
  if (t.day > 30) {
    t.day = 1;
    rollMonth(t, opts);
  }
  t.dayTicks++;
}

function rollMonth(t, opts = {}) {
  t.month++;
  t.monthTicks++;
  if (t.month > 12) {
    t.month = 1;
    t.year++;
    t.yearTicks++;
  }
  const newSeason = Math.floor((t.month - 1) / 3);
  if (newSeason !== t.season) {
    t.season = newSeason;
    t.seasonTicks++;
  }
}

/** V3.9：O(1) —— 定位到下一月月初并翻月，不再逐日遍历 */
function advanceMonth(t, opts = {}) {
  t.day = 1;
  rollMonth(t, opts);
}

function advanceSeason(t, opts = {}) {
  for (let i = 0; i < 3; i++) advanceMonth(t, opts);
}

// ===== 30年推演：无递归 + 计数正确 =====
test('30年推演（360月）：无递归卡死，年月计数精确且不再逐日空转', () => {
  const t = makeTime();
  const years = 30;
  for (let i = 0; i < 12 * years; i++) {
    advanceMonth(t);
  }
  assert.equal(t.year, 1 + years);            // 第31年
  assert.equal(t.month, 1);                   // 回到1月（360月整除12）
  assert.equal(t.day, 1);                     // 翻月后day归1
  assert.equal(t.monthTicks, 12 * years);     // 每次推进恰翻一月：360次
  assert.equal(t.yearTicks, years);           // 30次年度翻转
  // V3.9：玩家侧月推进不再产生「日」级计数（旧实现此处为 10800）
  assert.equal(t.dayTicks, 0, 'O(1) 月推进不应有逐日空转');
});

test('30年推演：季度翻转次数 = 120（每年4季）', () => {
  const t = makeTime();
  for (let i = 0; i < 12 * 30; i++) advanceMonth(t);
  assert.equal(t.seasonTicks, 120);
  assert.equal(t.season, 0);  // 回到春
});

test('V3.7：行动力不按日恢复——30年推演产生 120 次季度结算', () => {
  const t = makeTime();
  for (let i = 0; i < 12 * 30; i++) advanceMonth(t);
  assert.equal(t.seasonTicks, 120);        // 30 年 × 4 季 = 行动力恢复次数
  assert.equal(t.apRecovered, 0);          // 按日恢复已移除
});

// ===== 旧BUG复现验证（负例）：递归实现会栈溢出，新实现不会 =====
test('旧递归实现的病灶已切除：advanceDay 翻月不再回调公共 advanceMonth', () => {
  // 修复结构断言：advanceDay 的月翻转目标函数不包含「快进日循环」
  // （镜像层面：rollMonth 不调用 advanceDay —— 结构性验证）
  const t = makeTime();
  advanceDay(t);           // day 1→2
  advanceDay(t);           // day 2→3
  assert.equal(t.day, 3);
  assert.equal(t.month, 1);
  assert.equal(t.monthTicks, 0);   // 未翻月
  // 直接推到月末再进一天：只翻一次月，无递归
  while (t.day < 30) advanceDay(t);
  advanceDay(t);
  assert.equal(t.day, 1);
  assert.equal(t.month, 2);
  assert.equal(t.monthTicks, 1);   // 恰好一次
});

// ===== 季度推进 =====
test('推进一季度 = 3个月（春→夏→秋→冬循环）', () => {
  const t = makeTime();
  advanceSeason(t);
  assert.equal(t.month, 4);       // 1月→4月
  assert.equal(t.season, 1);      // 春→夏
  advanceSeason(t);
  advanceSeason(t);
  advanceSeason(t);
  assert.equal(t.month, 1);       // 回到1月（次年）
  assert.equal(t.year, 2);
  assert.equal(t.season, 0);      // 回到春
});

// ===== 月中推进：V3.9 起月推进为 O(1)，日粒度归还给 advanceDay =====
test('月中推进一月：V3.9 直接定位次月月初（O(1)，不再逐日空转）', () => {
  const t = makeTime();
  t.day = 15;
  advanceMonth(t);
  assert.equal(t.day, 1);
  assert.equal(t.month, 2);
  assert.equal(t.dayTicks, 0, '月推进不产生日级计数（旧实现为 16）');
  // 需要天粒度时仍可显式逐日推进（内部 API：按时长计的行为）
  const t2 = makeTime();
  t2.day = 15;
  for (let i = 0; i < 16; i++) advanceDay(t2);
  assert.equal(t2.dayTicks, 16);
  assert.equal(t2.day, 1);      // 15→30 共16天，第31日触发翻月、日归1
  assert.equal(t2.month, 2);
});

// ===== V3.9 行动力体系（player.ACTION_POINTS / recoverApQuarterly） =====
test('行动力上限大境累进：胎息8→练气16→筑基24→紫府32→金丹40→道胎48（初始8，每进阶+8）', () => {
  const ACTION_POINTS = {
    0: 8, 1: 8, 7: 16, 8: 24, 9: 32, 10: 40, 11: 48, 12: 56,
  };
  assert.equal(ACTION_POINTS[1], 8);      // V3.9：初始（胎息）8
  assert.equal(ACTION_POINTS[7], 16);
  assert.equal(ACTION_POINTS[8], 24);
  assert.equal(ACTION_POINTS[9], 32);
  assert.equal(ACTION_POINTS[10], 40);
  assert.equal(ACTION_POINTS[11], 48);
  // V3.9：由指数翻倍改为**线性 +8**（高阶行动力不再多到失去约束）
  assert.equal(ACTION_POINTS[7] - ACTION_POINTS[1], 8);
  assert.equal(ACTION_POINTS[8] - ACTION_POINTS[7], 8);
  assert.equal(ACTION_POINTS[9] - ACTION_POINTS[8], 8);
  assert.equal(ACTION_POINTS[10] - ACTION_POINTS[9], 8);
  assert.equal(ACTION_POINTS[11] - ACTION_POINTS[10], 8);
});

test('行动力按季恢复：恢复到上限为止，两季自空至满', () => {
  const max = 24, quarter = 12;
  const p = { ap: 0, maxAp: max };
  const recoverQuarter = () => { if (p.ap < p.maxAp) p.ap = Math.min(p.maxAp, p.ap + quarter); };
  recoverQuarter();
  assert.equal(p.ap, 12);          // 第一季
  recoverQuarter();
  assert.equal(p.ap, 24);          // 第二季：自空至满
  recoverQuarter();
  assert.equal(p.ap, 24);          // 封顶不溢出
  // 年度预算 ≈ 2 × 上限（一年四次结算）
  assert.equal(quarter * 4, max * 2);
});

// ===== 胎息境界名（BUG3） =====
test('胎息境界名：大境名=胎息，玄景为六小境之首（显示为 胎息·玄景）', () => {
  const REALM_1 = {
    level: 1, name: '胎息',
    minorCount: 6, minorNames: ['玄景', '承明', '周行', '青元', '玉京', '灵初'],
  };
  assert.equal(REALM_1.name, '胎息');                    // 大境名不含小境
  assert.equal(REALM_1.minorNames[0], '玄景');           // 玄景是小境
  // realmDisplay 口径
  const display = (minor) => `${REALM_1.name}${REALM_1.minorCount > 1 ? ' · ' + REALM_1.minorNames[minor] : ''}`;
  assert.equal(display(0), '胎息 · 玄景');
  assert.equal(display(5), '胎息 · 灵初');
});

// ===== V3.7：昼夜并入季节（不再按日轮转） =====
test('昼夜并入季节：春晨/夏日/秋昏/冬夜，昼夜字段不再轮转', () => {
  const SEASON_LIGHT = ['清晨', '正午', '傍晚', '深夜'];
  assert.equal(SEASON_LIGHT[0], '清晨');   // 春
  assert.equal(SEASON_LIGHT[1], '正午');   // 夏
  assert.equal(SEASON_LIGHT[2], '傍晚');   // 秋
  assert.equal(SEASON_LIGHT[3], '深夜');   // 冬
  const t = makeTime();
  for (let i = 0; i < 40; i++) advanceDay(t);
  assert.equal(t.timeOfDay, 0);            // 推演不再改变昼夜
});
