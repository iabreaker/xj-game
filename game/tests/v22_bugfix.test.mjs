/**
 * V2.2 BUG修复测试
 * 1. 开窍后无法修炼修复
 * 2. 场景动作数值机制
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

// ===== BUG 1: 开窍机制 =====
function createPlayer() {
  return {
    realm: 0, minor: 0, zhong: false, spells: [],
    inventory: [], xw: 0, daoxing: 0, yuehua: 100, lingshi: 50,
    ap: 4, log: [],
  };
}

function openLingQiao(player, withZhong = true) {
  if (player.realm >= 1) return;
  player.realm = 1;
  player.minor = 0;
  player.zhong = withZhong;
  if (!player.spells.includes('jieyin')) player.spells.push('jieyin');
  if (!player.spells.includes('jinguang')) player.spells.push('jinguang');
  player.inventory.push({ itemId: 'mingshen', count: 1 });
}

const TALENT_SPEED = { 0: 2, 1: 3, 2: 6, 3: 10, 4: 16 };
function cultSpeed(player) {
  if (player.realm === 0) return 0;
  let speed = TALENT_SPEED[player.talent || 2] || 2;
  if (player.zhong) speed *= 1.6;
  return Math.floor(speed);
}

test('BUG1修复：开场realm=0凡人cultSpeed=0', () => {
  const p = createPlayer();
  p.talent = 2;
  assert.equal(cultSpeed(p), 0);
});

test('BUG1修复：开窍后realm=1可修炼', () => {
  const p = createPlayer();
  p.talent = 2;
  openLingQiao(p, true);
  assert.equal(p.realm, 1);
  assert.equal(p.zhong, true);
  // 6 * 1.6 = 9.6 → 9
  assert.ok(cultSpeed(p) > 0, `开窍后cultSpeed=${cultSpeed(p)}应>0`);
});

test('BUG1修复：开窍习得接引法和金光术', () => {
  const p = createPlayer();
  openLingQiao(p, true);
  assert.ok(p.spells.includes('jieyin'));
  assert.ok(p.spells.includes('jinguang'));
});

test('BUG1修复：开窍获得明神散', () => {
  const p = createPlayer();
  openLingQiao(p, true);
  assert.ok(p.inventory.some(i => i.itemId === 'mingshen' && i.count === 1));
});

test('BUG1修复：已开窍不再重复开窍', () => {
  const p = createPlayer();
  openLingQiao(p, true);
  const spellsBefore = p.spells.length;
  openLingQiao(p, true);  // 再次调用
  assert.equal(p.spells.length, spellsBefore);  // 不重复
});

// ===== BUG 2: 场景动作数值 =====
const SCENE_ACTIONS = {
  'wangyue_home': [
    { id: 'gather_lake', name: '湖畔采集', apCost: 1, successRate: 0.85, combatChance: 0,
      rewards: [
        { type: 'item', id: 'yueyushi', min: 1, max: 2, chance: 0.6 },
        { type: 'item', id: 'luweijing', min: 2, max: 4, chance: 0.3 },
      ]},
  ],
  'dali_shan_deep': [
    { id: 'explore_deep', name: '深山探索', apCost: 2, successRate: 0.4, combatChance: 0.25,
      rewards: [
        { type: 'item', id: 'xuanjian_frag', min: 1, max: 1, chance: 0.05 },
        { type: 'lingshi', min: 15, max: 25, chance: 0.3 },
      ]},
  ],
};

function rand(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function calcSuccessRate(action, playerRealm) {
  const realmBonus = Math.min(0.3, playerRealm * 0.05);
  return Math.min(0.95, action.successRate + realmBonus);
}

function calcCombatChance(action, playerRealm) {
  const realmReduction = Math.min(0.3, playerRealm * 0.05);
  return Math.max(0, action.combatChance - realmReduction);
}

function executeSceneAction(player, sceneId, actionId) {
  const actions = SCENE_ACTIONS[sceneId] || [];
  const action = actions.find(a => a.id === actionId);
  if (!action) return { ok: false, message: '动作不存在' };
  if (player.ap < action.apCost) return { ok: false, message: '行动力不足' };
  player.ap -= action.apCost;

  const combatChance = calcCombatChance(action, player.realm);
  const combatTriggered = Math.random() < combatChance;
  const successRate = calcSuccessRate(action, player.realm);
  const success = Math.random() < successRate;

  if (!success && !combatTriggered) {
    return { ok: false, message: '失败', rewards: [], combatTriggered: false };
  }

  const rewards = [];
  for (const r of action.rewards) {
    if (Math.random() > r.chance) continue;
    const amount = rand(r.min, r.max);
    if (amount <= 0) continue;
    if (r.type === 'item') {
      player.inventory.push({ itemId: r.id, count: amount });
      rewards.push({ type: 'item', desc: `${r.id} ×${amount}`, amount });
    } else if (r.type === 'lingshi') {
      player.lingshi += amount;
      rewards.push({ type: 'lingshi', desc: `灵石 +${amount}`, amount });
    }
  }

  return { ok: true, message: '成功', rewards, combatTriggered, enemyId: action.enemyId };
}

test('BUG2：动作不存在返回错误', () => {
  const p = createPlayer();
  const r = executeSceneAction(p, 'wangyue_home', 'nonexistent');
  assert.equal(r.ok, false);
  assert.equal(r.message, '动作不存在');
});

test('BUG2：行动力不足拒绝执行', () => {
  const p = createPlayer();
  p.ap = 0;
  const r = executeSceneAction(p, 'wangyue_home', 'gather_lake');
  assert.equal(r.ok, false);
  assert.equal(r.message, '行动力不足');
});

test('BUG2：境界加成提升成功率', () => {
  const action = { successRate: 0.5 };
  const r0 = calcSuccessRate(action, 0);
  const r5 = calcSuccessRate(action, 5);
  assert.equal(r0, 0.5);
  assert.ok(r5 > r0, `境界5成功率${r5}应大于境界0的${r0}`);
  assert.ok(r5 <= 0.95, '成功率不超过95%上限');
});

test('BUG2：境界减伤降低遭遇率', () => {
  const action = { combatChance: 0.3 };
  const c0 = calcCombatChance(action, 0);
  const c5 = calcCombatChance(action, 5);
  assert.equal(c0, 0.3);
  assert.ok(c5 < c0, `境界5遭遇率${c5}应小于境界0的${c0}`);
  assert.ok(c5 >= 0, '遭遇率不为负');
});

test('BUG2：成功执行消耗行动力', () => {
  const p = createPlayer();
  p.ap = 4;
  const r = executeSceneAction(p, 'wangyue_home', 'gather_lake');
  if (r.ok) {
    assert.equal(p.ap, 3);
  }
});

test('BUG2：成功执行有产出', () => {
  const p = createPlayer();
  // 强制成功（设置高成功率+多次尝试）
  let gotReward = false;
  for (let i = 0; i < 20; i++) {
    const p2 = createPlayer();
    const r = executeSceneAction(p2, 'wangyue_home', 'gather_lake');
    if (r.ok && r.rewards.length > 0) {
      gotReward = true;
      assert.ok(r.rewards.some(x => x.type === 'item'), '应有物品产出');
      break;
    }
  }
  assert.ok(gotReward, '20次尝试中至少一次应有产出');
});

test('BUG2：深山探索高消耗', () => {
  const p = createPlayer();
  p.ap = 2;
  const r = executeSceneAction(p, 'dali_shan_deep', 'explore_deep');
  // 可能成功也可能失败，但AP一定消耗了
  assert.equal(p.ap, 0);
});

test('BUG2：深山探索有仙鉴碎片机会', () => {
  // 验证数据配置正确
  const deepAction = SCENE_ACTIONS['dali_shan_deep'][0];
  const fragReward = deepAction.rewards.find(r => r.id === 'xuanjian_frag');
  assert.ok(fragReward, '深山探索应包含仙鉴碎片');
  assert.equal(fragReward.chance, 0.05, '仙鉴碎片概率5%');
});

console.log('\n========== V2.2 BUG修复测试完成 ==========');
