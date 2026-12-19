/**
 * 社交系统测试 — 好感度/结姻/仇恨
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

// 好感度等级
function relationName(v) {
  if (v <= 10) return '仇敌';
  if (v <= 25) return '厌恶';
  if (v <= 40) return '疏远';
  if (v <= 60) return '普通';
  if (v <= 80) return '友善';
  if (v <= 95) return '亲密';
  return '生死之交';
}

// 调整好感度（限制0-100）
function adjust(cur, delta) {
  return Math.max(0, Math.min(100, cur + delta));
}

// 赠礼
function giveGift(curRel, itemValue, isLiked) {
  let baseGain = Math.max(1, Math.min(15, Math.floor(itemValue / 10)));
  if (isLiked) baseGain += 3;
  return adjust(curRel, baseGain);
}

// 能否结姻
function canMarry(rel, pRealm, nRealm, daoSame) {
  if (rel < 81) return { ok: false, reason: '好感不足' };
  if (pRealm < 1) return { ok: false, reason: '凡人不可' };
  if (nRealm < 1) return { ok: false, reason: '对方为凡人' };
  if (!daoSame && rel < 90) return { ok: false, reason: '道统冲突需90' };
  return { ok: true, reason: '可结姻' };
}

// 结姻后好感
function marry(rel) {
  return adjust(rel, 20);
}

test('好感度：等级划分正确', () => {
  assert.equal(relationName(5), '仇敌');
  assert.equal(relationName(20), '厌恶');
  assert.equal(relationName(35), '疏远');
  assert.equal(relationName(50), '普通');
  assert.equal(relationName(75), '友善');
  assert.equal(relationName(90), '亲密');
  assert.equal(relationName(99), '生死之交');
});

test('赠礼：基础好感增加', () => {
  const newRel = giveGift(50, 30, false);
  assert.equal(newRel, 53);  // 50 + 3
});

test('赠礼：喜爱物品额外加成', () => {
  const newRel = giveGift(50, 30, true);
  assert.equal(newRel, 56);  // 50 + 3 + 3
});

test('赠礼：高价值物品好感上限15', () => {
  const newRel = giveGift(50, 200, false);
  assert.equal(newRel, 65);  // 50 + 15
});

test('赠礼：好感度不超过100', () => {
  const newRel = giveGift(95, 200, true);
  assert.equal(newRel, 100);
});

test('结姻：好感不足拒绝', () => {
  const r = canMarry(50, 1, 1, true);
  assert.equal(r.ok, false);
  assert.equal(r.reason, '好感不足');
});

test('结姻：凡人不可结姻', () => {
  const r = canMarry(95, 0, 1, true);
  assert.equal(r.ok, false);
  assert.equal(r.reason, '凡人不可');
});

test('结姻：对方凡人拒绝', () => {
  const r = canMarry(95, 1, 0, true);
  assert.equal(r.ok, false);
  assert.equal(r.reason, '对方为凡人');
});

test('结姻：同道统81好感可结', () => {
  const r = canMarry(85, 1, 1, true);
  assert.equal(r.ok, true);
});

test('结姻：道统冲突需90好感', () => {
  assert.equal(canMarry(85, 1, 1, false).ok, false);
  assert.equal(canMarry(92, 1, 1, false).ok, true);
});

test('结姻：结姻后+20好感', () => {
  const newRel = marry(85);
  assert.equal(newRel, 100);  // 85+20=105 → 100
});

test('好感度不会降至负数', () => {
  const newRel = adjust(5, -30);
  assert.equal(newRel, 0);
});

test('连续赠礼累积好感', () => {
  let rel = 50;
  rel = giveGift(rel, 30, false);  // +3
  rel = giveGift(rel, 30, false);  // +3
  rel = giveGift(rel, 30, true);   // +6
  assert.equal(rel, 62);
});

console.log('\n========== 社交系统测试完成 ==========');
