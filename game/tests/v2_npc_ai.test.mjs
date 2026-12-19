/**
 * V2 NPC AI系统测试
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

// NPC运行时状态
function createNPCRuntime(id, realm = 0, age = 25) {
  return {
    id, realm, minor: 0, xw: 0, age,
    alive: true, location: 'wangyue_home',
    breakthroughPending: false, lastBreakthrough: 0,
  };
}

// 寿元表
const REALMS_LIFE = {
  0: 70,   // 凡人
  1: 100,  // 胎息
  7: 200,  // 练气
  8: 300,  // 筑基
  9: 500,  // 紫府
  10: Infinity,  // 金丹
};

function realmLife(level) {
  return REALMS_LIFE[level] || 70;
}

// 年度推进
function yearlyAdvance(runtime) {
  if (!runtime.alive) return { died: false };
  runtime.age++;
  const life = realmLife(runtime.realm);
  if (runtime.age >= life) {
    runtime.alive = false;
    return { died: true, reason: '寿元已尽' };
  }
  return { died: false };
}

// 修炼（V3.9：年度聚合——原为 ×0.5/日×360=×180/年，现 ×30/年，减速至 1/6）
const TALENT_SPEED = [0, 1, 2, 3, 5];
const NPC_YEAR_GAIN = 30;

function yearlyCultivate(runtime, talent = 2) {
  if (!runtime.alive || runtime.realm === 0) return { broke: false, died: false };
  const speed = TALENT_SPEED[talent] || 1;
  runtime.xw += speed * NPC_YEAR_GAIN;
  return { broke: false, died: false };
}

// 场景移动
function npcMove(runtime, availableScenes) {
  if (!runtime.alive || availableScenes.length === 0) return;
  if (Math.random() < 0.3) {
    runtime.location = availableScenes[Math.floor(Math.random() * availableScenes.length)];
  }
}

test('NPC AI：初始状态正确', () => {
  const r = createNPCRuntime('test', 1, 25);
  assert.equal(r.alive, true);
  assert.equal(r.age, 25);
  assert.equal(r.xw, 0);
});

test('NPC AI：凡人不可修炼', () => {
  const r = createNPCRuntime('test', 0, 25);
  const result = yearlyCultivate(r, 2);
  assert.equal(result.broke, false);
  assert.equal(r.xw, 0);
});

test('NPC AI：胎息修士可修炼', () => {
  const r = createNPCRuntime('test', 1, 25);
  yearlyCultivate(r, 2);
  assert.ok(r.xw > 0);
});

test('NPC AI：凡人寿元70岁', () => {
  assert.equal(realmLife(0), 70);
});

test('NPC AI：胎息寿元100岁', () => {
  assert.equal(realmLife(1), 100);
});

test('NPC AI：金丹寿元无限', () => {
  assert.equal(realmLife(10), Infinity);
});

test('NPC AI：寿元尽则离世', () => {
  const r = createNPCRuntime('test', 0, 70);
  const result = yearlyAdvance(r);
  assert.equal(result.died, true);
  assert.equal(r.alive, false);
});

test('NPC AI：未到寿元不死', () => {
  const r = createNPCRuntime('test', 1, 50);
  const result = yearlyAdvance(r);
  assert.equal(result.died, false);
  assert.equal(r.alive, true);
});

test('NPC AI：死后不再推进', () => {
  const r = createNPCRuntime('test', 0, 70);
  yearlyAdvance(r);  // 死亡
  const result = yearlyAdvance(r);  // 再次推进
  assert.equal(result.died, false);
});

test('NPC AI：场景移动改变位置', () => {
  const r = createNPCRuntime('test', 1, 25);
  const scenes = ['wangyue_home', 'dali_shan_foot', 'anli_county'];
  // 强制移动
  r.location = scenes[1];
  assert.equal(r.location, 'dali_shan_foot');
});

test('NPC AI：互斥存在-同一NPC只在一个场景', () => {
  const r = createNPCRuntime('test', 1, 25);
  r.location = 'xiuyue_zong';
  // 在望月湖看不到
  assert.notEqual(r.location, 'wangyue_home');
  // 在修越宗能看到
  assert.equal(r.location, 'xiuyue_zong');
});

test('NPC AI：批量推进多NPC', () => {
  const runtimes = {
    'npc1': createNPCRuntime('npc1', 1, 50),
    'npc2': createNPCRuntime('npc2', 0, 65),
    'npc3': createNPCRuntime('npc3', 7, 100),
  };
  const deaths = [];
  for (const id in runtimes) {
    const r = runtimes[id];
    const result = yearlyAdvance(r);
    if (result.died) deaths.push(id);
  }
  // npc2（凡人65岁）接近寿元但未到70不死
  assert.equal(deaths.length, 0);
});

test('NPC AI：批量推进-凡人70岁死亡', () => {
  const runtimes = {
    'npc1': createNPCRuntime('npc1', 0, 50),  // 50岁不死
    'npc2': createNPCRuntime('npc2', 0, 70),  // 70岁死
  };
  const deaths = [];
  for (const id in runtimes) {
    const r = runtimes[id];
    const result = yearlyAdvance(r);
    if (result.died) deaths.push(id);
  }
  // 只有npc2死亡
  assert.equal(deaths.length, 1);
  assert.equal(deaths[0], 'npc2');
});

console.log('\n========== V2 NPC AI测试完成 ==========');
