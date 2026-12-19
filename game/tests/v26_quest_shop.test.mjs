/**
 * V2.6 任务系统 + 商店系统 + AP调整 测试
 * 镜像 src/stores/quest.ts、src/data/shops.ts、src/stores/time.ts 的核心逻辑：
 *   - 任务闭环：接取 → 进度（动作钩子+条件步骤）→ 完成 → 奖励
 *   - 商店：购买条件（灵石/境界/已习得）、出售半价
 *   - AP：上限8、每日恢复2
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

// ===== 镜像：任务判定逻辑（stores/quest.ts） =====
function checkConditionalStep(step, player) {
  const t = step.target || '';
  const key = `${step.action}:${t}`;
  switch (key) {
    case 'cultivate:taixi_full': return player.realm > 1 || (player.realm === 1 && player.minor >= 5);
    case 'cultivate:zhuji_peak': return player.realm > 8 || (player.realm === 8 && player.minor >= 3);
    case 'cultivate:zifu_5': return player.realm > 9 || (player.realm === 9 && player.minor >= 4);
    case 'breakthrough:zhuji': return player.realm >= 8;
    case 'breakthrough:zifu_1': return player.realm >= 9;
    case 'breakthrough:jindan': return player.realm >= 10;
    case 'breakthrough:daotai': return player.realm >= 11;
    case 'mirror_restore:full': return player.mirrorCracks >= 7;
  }
  if (step.action === 'relationship' && t.includes(':')) {
    const [npcId, val] = t.split(':');
    return (player.relations[npcId] || 50) >= parseInt(val, 10);
  }
  if (step.action === 'gather' && t.includes(':')) {
    const [itemId, val] = t.split(':');
    return (player.inventory[itemId] || 0) >= parseInt(val, 10);
  }
  return false;
}

function stepDone(step, player, action, target) {
  if (checkConditionalStep(step, player)) return true;
  if (!action || step.action !== action) return false;
  if (!step.target) return true;
  if (step.action === 'cultivate') return true;
  return step.target === target;
}

function makePlayer() {
  return { realm: 1, minor: 0, mirrorCracks: 0, relations: {}, inventory: {}, questProgress: {}, completed: [] };
}

// ===== 任务闭环测试 =====
test('任务闭环：接取→enter_scene→talk→完成', () => {
  const player = makePlayer();
  const quest = {
    id: 'sq_trade',
    steps: [
      { id: 's1', action: 'enter_scene', target: 'anli_county' },
      { id: 's2', action: 'enter_scene', target: 'fangshi' },
      { id: 's3', action: 'talk', target: 'xue_zhanggui' },
    ],
  };
  player.questProgress[quest.id] = 0;
  const notify = (action, target) => {
    let idx = player.questProgress[quest.id];
    let guard = 0;
    while (idx < quest.steps.length && guard++ < 10) {
      if (!stepDone(quest.steps[idx], player, action, target)) break;
      idx++;
      player.questProgress[quest.id] = idx;
    }
    if (idx >= quest.steps.length) {
      delete player.questProgress[quest.id];
      player.completed.push(quest.id);
    }
  };
  notify('enter_scene', 'anli_county');
  assert.equal(player.questProgress[quest.id], 1);
  notify('enter_scene', 'wangyue_home');  // 错误场景不推进
  assert.equal(player.questProgress[quest.id], 1);
  notify('enter_scene', 'fangshi');
  assert.equal(player.questProgress[quest.id], 2);
  notify('talk', 'li_mutian');            // 错误NPC不推进
  assert.equal(player.questProgress[quest.id], 2);
  notify('talk', 'xue_zhanggui');
  assert.deepEqual(player.completed, ['sq_trade']);
  assert.equal(player.questProgress[quest.id], undefined);
});

test('条件步骤：境界里程碑自动满足（cultivate:taixi_full）', () => {
  const player = makePlayer();
  player.realm = 7;  // 已入练气
  assert.equal(checkConditionalStep({ action: 'cultivate', target: 'taixi_full' }, player), true);
  player.realm = 1; player.minor = 5;
  assert.equal(checkConditionalStep({ action: 'cultivate', target: 'taixi_full' }, player), true);
  player.minor = 3;
  assert.equal(checkConditionalStep({ action: 'cultivate', target: 'taixi_full' }, player), false);
});

test('条件步骤：好感与收集计数', () => {
  const player = makePlayer();
  player.relations['li_xiangping'] = 80;
  assert.equal(checkConditionalStep({ action: 'relationship', target: 'li_xiangping:80' }, player), true);
  player.inventory['hexie'] = 99;
  assert.equal(checkConditionalStep({ action: 'gather', target: 'hexie:100' }, player), false);
  player.inventory['hexie'] = 100;
  assert.equal(checkConditionalStep({ action: 'gather', target: 'hexie:100' }, player), true);
});

test('可接取过滤：前置任务/境界/已完成', () => {
  const quests = [
    { id: 'a', prereq: undefined, realmReq: 0 },
    { id: 'b', prereq: ['a'], realmReq: 0 },
    { id: 'c', prereq: undefined, realmReq: 8 },
  ];
  const completed = ['a'];
  const playerRealm = 1;
  const avail = quests.filter(q =>
    !completed.includes(q.id) &&
    (q.realmReq === undefined || playerRealm >= q.realmReq) &&
    (!q.prereq || q.prereq.every(p => completed.includes(p)))
  );
  assert.deepEqual(avail.map(q => q.id), ['b']);
});

// ===== 商店逻辑测试 =====
test('商店购买条件：灵石/境界/已习得', () => {
  const player = { lingshi: 100, realm: 1, spells: ['jinguang'] };
  const SPELL_REALM = { jinguang: 1, yuehua_jian: 7 };
  const entry = { id: 'yuehua_jian', kind: 'spell', price: 120 };
  const canBuy = (e) =>
    !player.spells.includes(e.id) &&
    player.lingshi >= e.price &&
    player.realm >= (e.realmReq ?? SPELL_REALM[e.id] ?? 0);
  assert.equal(canBuy(entry), false);                       // 灵石不足且境界不足
  player.lingshi = 200;
  assert.equal(canBuy(entry), false);                       // 境界不足
  player.realm = 7;
  assert.equal(canBuy(entry), true);                        // 条件齐备
  player.spells.push('yuehua_jian');
  assert.equal(canBuy(entry), false);                       // 已习得
  assert.equal(canBuy({ id: 'jinguang', kind: 'spell', price: 10 }), false); // 已习得
});

test('商店出售：半价向下取整，最低1', () => {
  const sellPrice = (p) => Math.max(1, Math.floor(p * 0.5));
  assert.equal(sellPrice(30), 15);
  assert.equal(sellPrice(3), 1);
  assert.equal(sellPrice(1), 1);
  assert.equal(sellPrice(0), 1);
});

// ===== AP 调整测试 =====
test('AP：上限8，每日恢复2，不越上限', () => {
  const recoverAp = (ap, maxAp, n) => Math.min(maxAp, ap + n);
  assert.equal(recoverAp(0, 8, 2), 2);
  assert.equal(recoverAp(7, 8, 2), 8);
  assert.equal(recoverAp(8, 8, 2), 8);
});

// ===== 子场景动作路由表完整性 =====
test('商店路由：子场景动作均有对应商店', () => {
  const SHOPS = ['zhengyuan', 'yanwu', 'chuangong', 'zangjing', 'danding', 'fangshi', 'cangzhen'];
  const ACTION_TO_SHOP = {
    '兑换功法': 'zhengyuan', '兑换丹药': 'danding', '学习术法': 'yanwu',
    '学习功法': 'chuangong', '观摩': 'chuangong', '解锁术法': 'zangjing',
    '购买丹方': 'danding', '使用丹炉': 'danding', '购买': 'fangshi',
    '出售': 'fangshi', '黑市情报': 'fangshi', '兑换': 'cangzhen',
  };
  for (const shopId of Object.values(ACTION_TO_SHOP)) {
    assert.ok(SHOPS.includes(shopId), `商店 ${shopId} 未定义`);
  }
});
