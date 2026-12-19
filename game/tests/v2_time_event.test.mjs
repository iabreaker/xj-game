/**
 * V2时间与事件系统测试
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

// 八节数据
const EIGHT_FESTIVALS = [
  { name: '立春', month: 1, day: 1, desc: '春之始' },
  { name: '春分', month: 3, day: 15, desc: '昼夜平分' },
  { name: '立夏', month: 4, day: 1, desc: '夏之始' },
  { name: '夏至', month: 6, day: 15, desc: '突破吉日' },
  { name: '立秋', month: 7, day: 1, desc: '秋之始' },
  { name: '秋分', month: 9, day: 15, desc: '昼夜平分' },
  { name: '立冬', month: 10, day: 1, desc: '冬之始' },
  { name: '冬至', month: 12, day: 15, desc: '太阴最盛' },
];

function isHuiShuo(month, day) {
  return day === 1 || day === 30;
}

function isBreakthroughDay(month, day) {
  const fest = EIGHT_FESTIVALS.find(f => f.month === month && f.day === day);
  if (fest) return { ok: true, festival: fest.name, bonus: 0.2 };
  if (isHuiShuo(month, day)) return { ok: true, festival: '晦朔', bonus: 0.1 };
  return { ok: false, bonus: 0 };
}

// 时间状态
function createTime() {
  return { year: 1, season: 0, month: 1, day: 1, timeOfDay: 0 };
}

function advanceTimeOfDay(t) {
  t.timeOfDay++;
  if (t.timeOfDay > 3) {
    t.timeOfDay = 0;
    advanceDay(t);
  }
}

function advanceDay(t) {
  t.day++;
  if (t.day > 30) {
    t.day = 1;
    advanceMonth(t);
  }
}

function advanceMonth(t) {
  t.month++;
  if (t.month > 12) {
    t.month = 1;
    t.year++;
  }
  const newSeason = Math.floor((t.month - 1) / 3);
  t.season = newSeason;
}

test('八节：立春在1月1日', () => {
  assert.equal(EIGHT_FESTIVALS[0].month, 1);
  assert.equal(EIGHT_FESTIVALS[0].day, 1);
});

test('八节：夏至在6月15日', () => {
  const fest = EIGHT_FESTIVALS.find(f => f.name === '夏至');
  assert.equal(fest.month, 6);
  assert.equal(fest.day, 15);
});

test('八节：冬至在12月15日', () => {
  const fest = EIGHT_FESTIVALS.find(f => f.name === '冬至');
  assert.equal(fest.month, 12);
  assert.equal(fest.day, 15);
});

test('吉日判定：夏至为吉日', () => {
  const bd = isBreakthroughDay(6, 15);
  assert.equal(bd.ok, true);
  assert.equal(bd.festival, '夏至');
  assert.equal(bd.bonus, 0.2);
});

test('吉日判定：立春为吉日', () => {
  const bd = isBreakthroughDay(1, 1);
  assert.equal(bd.ok, true);
  assert.equal(bd.festival, '立春');
});

test('吉日判定：晦朔日（月初）为吉日', () => {
  const bd = isBreakthroughDay(3, 1);
  assert.equal(bd.ok, true);
  assert.equal(bd.festival, '晦朔');
  assert.equal(bd.bonus, 0.1);
});

test('吉日判定：晦朔日（月末）为吉日', () => {
  const bd = isBreakthroughDay(5, 30);
  assert.equal(bd.ok, true);
});

test('吉日判定：普通日非吉日', () => {
  const bd = isBreakthroughDay(5, 15);
  assert.equal(bd.ok, false);
  assert.equal(bd.bonus, 0);
});

test('时间推进：推进一个时辰', () => {
  const t = createTime();
  advanceTimeOfDay(t);
  assert.equal(t.timeOfDay, 1);
  assert.equal(t.day, 1);
});

test('时间推进：推进四个时辰到次日', () => {
  const t = createTime();
  for (let i = 0; i < 4; i++) advanceTimeOfDay(t);
  assert.equal(t.timeOfDay, 0);
  assert.equal(t.day, 2);
});

test('时间推进：推进30天到次月', () => {
  const t = createTime();
  for (let i = 0; i < 4 * 30; i++) advanceTimeOfDay(t);  // 30天
  assert.equal(t.day, 1);
  assert.equal(t.month, 2);
});

test('时间推进：推进12个月到次年', () => {
  const t = createTime();
  for (let i = 0; i < 4 * 30 * 12; i++) advanceTimeOfDay(t);  // 12月
  assert.equal(t.month, 1);
  assert.equal(t.year, 2);
});

test('季节：春季为0', () => {
  const t = createTime();
  t.month = 2;
  advanceMonth(t);
  assert.equal(t.season, 0);  // 春
});

test('季节：夏季为1', () => {
  const t = createTime();
  t.month = 5;
  advanceMonth(t);
  assert.equal(t.season, 1);  // 夏
});

test('季节：秋季为2', () => {
  const t = createTime();
  t.month = 8;
  advanceMonth(t);
  assert.equal(t.season, 2);  // 秋
});

test('季节：冬季为3', () => {
  const t = createTime();
  t.month = 11;
  advanceMonth(t);
  assert.equal(t.season, 3);  // 冬
});

// ====== 事件系统测试 ======
const DAILY_EVENTS = [
  { id: 'd1', type: 'cultivate', title: '修炼感悟', autoResolve: true, rewards: { yuehua: 5 } },
  { id: 'd2', type: 'explore', title: '望月湖畔', autoResolve: true, rewards: { item: 'yueyushi' } },
  { id: 'd4', type: 'combat', title: '妖兽犯境', autoResolve: false, options: [
    { id: 'fight', text: '迎战', consequence: '战斗' },
    { id: 'flee', text: '退守', consequence: '声望-5' },
  ]},
];

function fireEvent(event, pendingEvent) {
  if (event.autoResolve) {
    return { resolved: true, event, option: 'auto' };
  }
  return { resolved: false, pending: event };
}

function resolveEvent(event, optionId) {
  const opt = event.options?.find(o => o.id === optionId);
  return { event, option: optionId, consequence: opt?.consequence };
}

test('事件：自动解决事件直接返回', () => {
  const r = fireEvent(DAILY_EVENTS[0], null);
  assert.equal(r.resolved, true);
});

test('事件：需选择事件加入待处理', () => {
  const r = fireEvent(DAILY_EVENTS[2], null);
  assert.equal(r.resolved, false);
  assert.ok(r.pending);
});

test('事件：解决选项返回后果', () => {
  const r = resolveEvent(DAILY_EVENTS[2], 'fight');
  assert.equal(r.option, 'fight');
  assert.equal(r.consequence, '战斗');
});

test('事件：选择退守返回声望-5', () => {
  const r = resolveEvent(DAILY_EVENTS[2], 'flee');
  assert.equal(r.option, 'flee');
  assert.equal(r.consequence, '声望-5');
});

console.log('\n========== V2时间事件测试完成 ==========');
