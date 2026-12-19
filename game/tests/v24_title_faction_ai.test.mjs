/**
 * V2.4 道号称谓 / 势力开局 / NPC婚育服丹 / 求金规则 测试
 * 依据：游戏总纲 §6（道号段位）、§7.2（求金）、§8（势力线）、§9（NPC AI）
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

// ===== 道号段位表（与 src/data/titles.ts 同构） =====
const TITLE_TIERS = [
  { realm: 9,  minMinor: 0, suffix: '真人' },
  { realm: 9,  minMinor: 3, suffix: '大真人' },
  { realm: 9,  minMinor: 4, suffix: '大真人', epithet: '神通圆满·紫府巅峰' },
  { realm: 10, minMinor: 0, suffix: '真君' },
  { realm: 11, minMinor: 0, suffix: '仙人' },
  { realm: 12, minMinor: 0, suffix: '仙君' },
];
const REALM_ORDER = [0, 1, 7, 8, 9, 10, 11, 12, 13, 14];

function titleTierOf(realm, minor) {
  let best = null;
  for (const t of TITLE_TIERS) {
    if (realm > t.realm || (realm === t.realm && minor >= t.minMinor)) best = t;
  }
  return best;
}
function genDaoHao(name) {
  const t = (name || '').trim();
  return t.length >= 2 ? t.slice(-2) : (t || '无名');
}
function fullTitle(realm, minor, daoHao, name) {
  const t = titleTierOf(realm, minor);
  if (!t) return name;
  const hao = daoHao || genDaoHao(name);
  return t.epithet ? `${hao}${t.suffix}（${t.epithet}）` : `${hao}${t.suffix}`;
}
function realmIdx(l) { const i = REALM_ORDER.indexOf(l); return i >= 0 ? i : 0; }
function npcAttitude(npcRealm, playerRealm) {
  return realmIdx(npcRealm) - realmIdx(playerRealm);
}

// ===== 求金规则（与 player.breakthroughMajor 求金分支同构） =====
function qiuJin({ yuehua, lingshi, qixiangOk, rand }) {
  if (yuehua < 40 || lingshi < 70) return { attempted: false, reason: '资粮不足' };
  if (qixiangOk === false) return { attempted: false, reason: '气象未至' };
  const ok = rand < 0.8;
  return ok ? { attempted: true, ok: true } : { attempted: true, ok: false, dead: true, reason: '求金不成，身死道消' };
}

// ===== 婚育规则（与 npc_ai 同构） =====
function canMarry(r, npc) {
  if (!npc || !r.alive || r.spouse) return false;
  if (!npc.gender || npc.gen === '妖兽' || npc.stance === 'enemy') return false;
  return r.age >= 18;
}
const GEN_CHARS = ['玄', '渊', '唯', '见'];
function genChildName(surname, year, given) {
  let genChar;
  if (year < 15) genChar = GEN_CHARS[0];
  else if (year < 30) genChar = GEN_CHARS[1];
  else if (year < 45) genChar = GEN_CHARS[2];
  else genChar = GEN_CHARS[3];
  return `${surname}${genChar}${given}`;
}
function canBirth(wifeAge) { return wifeAge >= 16 && wifeAge <= 45; }

// ===== 自动服丹（与 npc_ai 大境突破分支同构） =====
function majorBreakRate(talent, bdBonus, pills) {
  let pillBonus = 0, pillsLeft = pills;
  if (pillsLeft > 0) { pillsLeft--; pillBonus = 0.1; }
  return { rate: 0.5 + talent * 0.05 + bdBonus + pillBonus, pillsLeft };
}

// ---------- 道号段位 ----------
test('道号：凡人~筑基无段位', () => {
  assert.equal(titleTierOf(0, 0), null);
  assert.equal(titleTierOf(1, 5), null);
  assert.equal(titleTierOf(8, 3), null);
});

test('道号：紫府一~三道神通为真人', () => {
  assert.equal(titleTierOf(9, 0).suffix, '真人');
  assert.equal(titleTierOf(9, 2).suffix, '真人');
});

test('道号：紫府四神通为大真人', () => {
  assert.equal(titleTierOf(9, 3).suffix, '大真人');
  assert.equal(titleTierOf(9, 3).epithet, undefined);
});

test('道号：紫府五神通圆满为紫府巅峰大真人', () => {
  const t = titleTierOf(9, 4);
  assert.equal(t.suffix, '大真人');
  assert.equal(t.epithet, '神通圆满·紫府巅峰');
});

test('道号：金丹为真君，道胎为仙人，仙君为金仙', () => {
  assert.equal(titleTierOf(10, 0).suffix, '真君');
  assert.equal(titleTierOf(11, 0).suffix, '仙人');
  assert.equal(titleTierOf(12, 0).suffix, '仙君');
});

test('道号：完整称谓生成', () => {
  assert.equal(fullTitle(9, 0, undefined, '李玄真'), '玄真真人');
  assert.equal(fullTitle(9, 3, undefined, '李玄真'), '玄真大真人');
  assert.equal(fullTitle(9, 4, undefined, '李玄真'), '玄真大真人（神通圆满·紫府巅峰）');
  assert.equal(fullTitle(10, 0, undefined, '李玄真'), '玄真真君');
  assert.equal(fullTitle(11, 2, undefined, '李玄真'), '玄真仙人');
  assert.equal(fullTitle(8, 0, undefined, '李玄真'), '李玄真');
});

test('道号：取姓名后两字', () => {
  assert.equal(genDaoHao('李玄真'), '玄真');
  assert.equal(genDaoHao('李尺泾'), '尺泾');
  assert.equal(genDaoHao(''), '无名');
});

// ---------- NPC称谓矩阵 ----------
test('称谓：境界差计算', () => {
  assert.ok(npcAttitude(0, 9) < 0);   // 凡人看紫府：敬畏方向
  assert.ok(npcAttitude(9, 0) > 0);   // 紫府看凡人：俯视方向
  assert.equal(npcAttitude(9, 9), 0); // 同境：道友
});

// ---------- 求金规则 ----------
test('求金：资粮不足不可求金', () => {
  const r = qiuJin({ yuehua: 30, lingshi: 70, qixiangOk: true, rand: 0.1 });
  assert.equal(r.attempted, false);
  assert.equal(r.reason, '资粮不足');
});

test('求金：气象未至不可求金', () => {
  const r = qiuJin({ yuehua: 40, lingshi: 70, qixiangOk: false, rand: 0.1 });
  assert.equal(r.attempted, false);
  assert.equal(r.reason, '气象未至');
});

test('求金：失败即身陨（原著铁律）', () => {
  const r = qiuJin({ yuehua: 40, lingshi: 70, qixiangOk: true, rand: 0.99 });
  assert.equal(r.ok, false);
  assert.equal(r.dead, true);
});

test('求金：成功证金丹', () => {
  const r = qiuJin({ yuehua: 40, lingshi: 70, qixiangOk: true, rand: 0.1 });
  assert.equal(r.ok, true);
  assert.equal(r.dead, undefined);
});

// ---------- 婚育规则 ----------
test('婚育：妖兽/敌人/未成年/已婚不可结婚', () => {
  assert.equal(canMarry({ alive: true, age: 25 }, { gender: '男', gen: '妖兽' }), false);
  assert.equal(canMarry({ alive: true, age: 25 }, { gender: '男', stance: 'enemy' }), false);
  assert.equal(canMarry({ alive: true, age: 15 }, { gender: '男' }), false);
  assert.equal(canMarry({ alive: true, age: 25, spouse: 'x' }, { gender: '男' }), false);
  assert.equal(canMarry({ alive: true, age: 25 }, { gender: '男' }), true);
});

test('婚育：生育年龄窗口16-45', () => {
  assert.equal(canBirth(15), false);
  assert.equal(canBirth(16), true);
  assert.equal(canBirth(45), true);
  assert.equal(canBirth(46), false);
});

test('婚育：子女名含父姓+辈分字（玄→渊→唯→见）', () => {
  assert.equal(genChildName('李', 5, '宣'), '李玄宣');
  assert.equal(genChildName('李', 25, '蛟'), '李渊蛟');
  assert.equal(genChildName('李', 35, '尘'), '李唯尘');
  assert.equal(genChildName('李', 45, '霜'), '李见霜');
});

// ---------- 自动服丹 ----------
test('服丹：有丹药时突破率+10%且消耗一枚', () => {
  const r = majorBreakRate(2, 0.2, 3);
  assert.equal(r.rate, 0.5 + 0.1 + 0.2 + 0.1);
  assert.equal(r.pillsLeft, 2);
});

test('服丹：无丹药不加成不消耗', () => {
  const r = majorBreakRate(2, 0.2, 0);
  assert.equal(r.rate, 0.5 + 0.1 + 0.2);
  assert.equal(r.pillsLeft, 0);
});

console.log('\n========== V2.4 道号/势力/婚育/求金 测试完成 ==========');
