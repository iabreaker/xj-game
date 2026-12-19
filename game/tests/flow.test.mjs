/**
 * 场景与修炼流程测试 — 验证游戏流程正确性
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

// 场景数据
const SCENES = [
  { id: 'wangyue_home', name: '望月湖·李家本宅', realmReq: 0, actionCost: 0, exits: ['dali_shan_foot', 'anli_county'] },
  { id: 'dali_shan_foot', name: '大黎山·山脚古道', realmReq: 1, actionCost: 1, exits: ['wangyue_home', 'dali_shan_deep', 'xiuyue_zong', 'anli_county'] },
  { id: 'dali_shan_deep', name: '大黎山·深山密林', realmReq: 3, actionCost: 2, exits: ['dali_shan_foot', 'meichishan_dongfu'] },
  { id: 'xiuyue_zong', name: '修越宗', realmReq: 5, actionCost: 2, exits: ['dali_shan_foot', 'yuehua_yuanfu'] },
  { id: 'yuehua_yuanfu', name: '月华元府', realmReq: 8, actionCost: 3, exits: ['xiuyue_zong'] },
  { id: 'anli_county', name: '安黎县', realmReq: 0, actionCost: 2, exits: ['wangyue_home', 'dali_shan_foot'] },
  { id: 'luoxia_shan', name: '落霞山', realmReq: 9, actionCost: 5, exits: [] },
];

function getScene(id) {
  return SCENES.find(s => s.id === id);
}

function canEnter(sceneId, playerRealm) {
  const s = getScene(sceneId);
  return s ? playerRealm >= s.realmReq : false;
}

// 玩家状态
function createPlayer() {
  return {
    name: '李玄真', realm: 0, minor: 0, xw: 0, daoxing: 0,
    yuehua: 100, lingshi: 50, reputation: 10, ap: 4,
    location: 'wangyue_home', age: 13, year: 1,
    talent: 2, daohui: 2, zhong: false,
    spells: [], inventory: [], npcRelations: {},
    completedQuests: [], mirrorFrags: 0, mirrorCracks: 0,
  };
}

function realmOf(level) {
  const r = { 0: { name: '凡人', life: 70 }, 1: { name: '胎息', life: 100 }, 7: { name: '练气', life: 200 } };
  return r[level] || r[0];
}

const CULT_GATES = { 1: [30, 60, 90, 120, 150, 180] };

// 修炼速度
function cultSpeed(p) {
  if (p.realm === 0) return 0;
  const TALENT_SPEED = { 0: 2, 1: 3, 2: 6, 3: 10, 4: 16 };
  const DAOHUI_SPEED = { 0: 1, 1: 1.5, 2: 2, 3: 3, 4: 4 };
  let speed = TALENT_SPEED[p.talent] || 2;
  if (p.zhong) speed *= 1.6;
  speed *= (DAOHUI_SPEED[p.daohui] || 1);
  return Math.floor(speed);
}

// ====== 测试用例 ======

test('场景：望月湖凡人可入', () => {
  assert.equal(canEnter('wangyue_home', 0), true);
});

test('场景：大黎山脚需胎息', () => {
  assert.equal(canEnter('dali_shan_foot', 0), false);
  assert.equal(canEnter('dali_shan_foot', 1), true);
});

test('场景：修越宗需胎息玉京轮(5)', () => {
  assert.equal(canEnter('xiuyue_zong', 4), false);
  assert.equal(canEnter('xiuyue_zong', 5), true);
});

test('场景：落霞山需紫府', () => {
  assert.equal(canEnter('luoxia_shan', 8), false);
  assert.equal(canEnter('luoxia_shan', 9), true);
});

test('玩家：初始状态正确', () => {
  const p = createPlayer();
  assert.equal(p.name, '李玄真');
  assert.equal(p.realm, 0);
  assert.equal(p.yuehua, 100);
  assert.equal(p.lingshi, 50);
  assert.equal(p.ap, 4);
  assert.equal(p.location, 'wangyue_home');
});

test('玩家：初始无术法无物品', () => {
  const p = createPlayer();
  assert.equal(p.spells.length, 0);
  assert.equal(p.inventory.length, 0);
});

test('修炼：凡人不可修炼', () => {
  const p = createPlayer();
  assert.equal(cultSpeed(p), 0);
});

test('修炼：胎息·白毫四寸·中等道慧', () => {
  const p = createPlayer();
  p.realm = 1;
  p.talent = 2;
  p.daohui = 2;
  // 6 * 2 = 12
  assert.equal(cultSpeed(p), 12);
});

test('修炼：符种1.6倍加成', () => {
  const p = createPlayer();
  p.realm = 1;
  p.talent = 2;
  p.daohui = 2;
  p.zhong = true;
  // 6 * 1.6 * 2 = 19.2 → 19
  assert.equal(cultSpeed(p), 19);
});

test('修炼：白毫九寸·道慧奇才最快', () => {
  const p = createPlayer();
  p.realm = 1;
  p.talent = 4;
  p.daohui = 4;
  // 16 * 4 = 64
  assert.equal(cultSpeed(p), 64);
});

test('修炼：修为值达门槛可突破', () => {
  const p = createPlayer();
  p.realm = 1;
  p.minor = 0;
  p.xw = 30;  // 第一轮门槛
  const canBreak = p.xw >= CULT_GATES[1][0];
  assert.equal(canBreak, true);
});

test('修炼：修为值不足不可突破', () => {
  const p = createPlayer();
  p.realm = 1;
  p.minor = 0;
  p.xw = 20;
  const canBreak = p.xw >= CULT_GATES[1][0];
  assert.equal(canBreak, false);
});

test('场景：望月湖到安黎县可达', () => {
  const home = getScene('wangyue_home');
  assert.ok(home.exits.includes('anli_county'));
});

test('场景：大黎山脚可通往修越宗', () => {
  const foot = getScene('dali_shan_foot');
  assert.ok(foot.exits.includes('xiuyue_zong'));
});

test('场景：月华元府只能从修越宗进入', () => {
  const yuanfu = getScene('yuehua_yuanfu');
  assert.ok(yuanfu.exits.includes('xiuyue_zong'));
  assert.equal(yuanfu.exits.length, 1);
});

test('场景：落霞山无出口（最终决战地）', () => {
  const luoxia = getScene('luoxia_shan');
  assert.equal(luoxia.exits.length, 0);
});

test('玄鉴：初始裂痕7道', () => {
  const p = createPlayer();
  assert.equal(7 - p.mirrorCracks, 7);
});

test('玄鉴：修复裂痕需碎片', () => {
  const p = createPlayer();
  p.mirrorFrags = 1;
  assert.equal(p.mirrorFrags >= 1, true);
  p.mirrorFrags--;
  p.mirrorCracks++;
  assert.equal(p.mirrorFrags, 0);
  assert.equal(p.mirrorCracks, 1);
  assert.equal(7 - p.mirrorCracks, 6);
});

test('玄鉴：7道裂痕全修复', () => {
  const p = createPlayer();
  p.mirrorFrags = 7;
  for (let i = 0; i < 7; i++) {
    if (p.mirrorFrags > 0 && p.mirrorCracks < 7) {
      p.mirrorFrags--;
      p.mirrorCracks++;
    }
  }
  assert.equal(p.mirrorFrags, 0);
  assert.equal(p.mirrorCracks, 7);
  assert.equal(7 - p.mirrorCracks, 0);
});

test('游戏流程：凡人→开窍→修炼→突破', () => {
  const p = createPlayer();
  assert.equal(p.realm, 0);
  // 开窍
  p.zhong = true;
  p.realm = 1;
  // 修炼
  const speed = cultSpeed(p);  // 19
  p.xw += speed;
  assert.equal(p.xw, 19);
  // 多次修炼达到门槛
  while (p.xw < CULT_GATES[1][0]) {
    p.xw += speed;
  }
  assert.ok(p.xw >= 30);
  // 突破
  p.minor = 1;
  p.xw = 0;
  assert.equal(p.minor, 1);
});

test('游戏流程：行动力消耗与恢复', () => {
  const p = createPlayer();
  assert.equal(p.ap, 4);
  p.ap -= 1;  // 修炼
  assert.equal(p.ap, 3);
  p.ap -= 2;  // 移动
  assert.equal(p.ap, 1);
  // 年度推进
  p.year++;
  p.age++;
  p.ap = 4;
  assert.equal(p.ap, 4);
  assert.equal(p.year, 2);
});

console.log('\n========== 场景与流程测试完成 ==========');
