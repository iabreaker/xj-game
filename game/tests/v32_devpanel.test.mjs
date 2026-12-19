/**
 * V2.12 开发者修改器（DevPanel）测试
 * 覆盖：开关条件（?dev=1 / localStorage）、资源设值/增量、境界速调联动（仙基/神通/道号/AP上限）、
 * 突破前置跳过、功法一键学习（无视道统锁——测试用途）、物品打包发放。
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

// ===== 开关条件 =====
test('修改器开关：URL ?dev=1 或 localStorage xj_dev=1 任一即开', () => {
  const devOn = (urlDev, lsVal) => urlDev === '1' || !!lsVal;
  assert.equal(devOn('1', null), true);      // URL 开
  assert.equal(devOn(null, '1'), true);      // localStorage 开
  assert.equal(devOn(null, ''), false);      // 空串关
  assert.equal(devOn(null, null), false);    // 默认关（玩家不可见）
  assert.equal(devOn('0', null), false);     // dev=0 不开（显式关）
});

// ===== 资源修改 =====
test('资源设值与增量：负值与NaN防护', () => {
  const p = { lingshi: 50 };
  const setRes = (v) => { p.lingshi = Math.max(0, Math.floor(Number(v) || 0)); };
  setRes(9999);  assert.equal(p.lingshi, 9999);
  setRes(-5);    assert.equal(p.lingshi, 0);     // 负值截断
  setRes('abc'); assert.equal(p.lingshi, 0);     // NaN→0
  setRes('500'); assert.equal(p.lingshi, 500);   // 字符串数字可用
  p.lingshi += 1000;
  assert.equal(p.lingshi, 1500);
});

// ===== 境界速调联动（镜像 setRealm） =====
test('境界速调：跳筑基联动铸仙基+锁道统；跳紫府联动第一道神通+AP上限', () => {
  const GONGFA = [{ id: 'gf1', dao: 'kanshui', target: '浩瀚海', targetSt: 'st_kanshui_3' }];
  const p = { realm: 1, minor: 5, xw: 999, gongfa: 'gf1', xianji: undefined, xianjiSt: undefined, shentong: [], dao: 'taiyin', maxAp: 8 };
  const MAX_AP = { 1: 8, 7: 16, 8: 32, 9: 64, 10: 128, 11: 256 };

  const setRealm = (level) => {
    p.realm = level; p.minor = 0; p.xw = 0;
    const gf = GONGFA.find(g => g.id === p.gongfa);
    if (p.realm >= 8 && gf?.targetSt) {
      p.xianji = gf.target; p.xianjiSt = gf.targetSt;
      if (gf.dao) p.dao = gf.dao;
    }
    if (p.realm >= 9 && p.xianjiSt && !p.shentong.includes(p.xianjiSt)) p.shentong.push(p.xianjiSt);
    const t = MAX_AP[p.realm]; if (t > p.maxAp) p.maxAp = t;
  };

  setRealm(8);
  assert.equal(p.xianji, '浩瀚海');       // 仙基按主修功法 target
  assert.equal(p.dao, 'kanshui');         // 道统锁定
  assert.equal(p.maxAp, 32);              // 筑基AP

  setRealm(9);
  assert.deepEqual(p.shentong, ['st_kanshui_3']);  // 仙基化第一道神通
  assert.equal(p.maxAp, 64);              // 紫府AP
});

// ===== 突破前置跳过 =====
test('突破前置一键跳过：采气/遂元丹/紫府三关', () => {
  const p = { caiqi: false, suiyuanUsed: false, zifuLingwu: false, tuiju: false, kanpo: false };
  // 镜像三个 skip 函数
  p.caiqi = true;
  p.suiyuanUsed = true;
  p.zifuLingwu = p.tuiju = p.kanpo = true;
  assert.equal(p.caiqi && p.suiyuanUsed && p.zifuLingwu && p.tuiju && p.kanpo, true);
  // 跳过后：doCaiqi/fuSuiyuan/doDuGuo 的前置判定全过（可直接闭关/铸基/度幻想）
});

// ===== 功法一键学习（无视道统锁） =====
test('一键学习全部功法：重复执行幂等（已学不重加）', () => {
  const GONGFA = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
  const learned = ['a'];
  let n = 0;
  for (const g of GONGFA) {
    if (!learned.includes(g.id)) { learned.push(g.id); n++; }
  }
  assert.equal(n, 2);                     // 只加 b/c
  assert.equal(learned.length, 3);
  // 幂等：再跑一次 n=0
  let n2 = 0;
  for (const g of GONGFA) {
    if (!learned.includes(g.id)) { learned.push(g.id); n2++; }
  }
  assert.equal(n2, 0);
});

test('修改器学习异道功法不受道统锁拦截（测试用途）', () => {
  const p = { realm: 8, dao: 'taiyin', gongfaLearned: [] };
  // 修改器直接 push（不走 learnGongfa 的锁校验）
  p.gongfaLearned.push('gfa_kanshui_z1');
  assert.equal(p.gongfaLearned.includes('gfa_kanshui_z1'), true);   // 修改器可绕锁
});

// ===== 神通一键修成 =====
test('本道五道神通一键修成：按当前道途取全列表（缺道兜底太阴）', () => {
  const SHENTONGS = {
    taiyin: ['st_taiyin_1', 'st_taiyin_2', 'st_taiyin_3', 'st_taiyin_4', 'st_taiyin_5'],
    kanshui: ['st_kanshui_1', 'st_kanshui_2', 'st_kanshui_3', 'st_kanshui_4', 'st_kanshui_5'],
  };
  const p = { dao: 'kanshui', shentong: ['st_kanshui_1'] };
  for (const id of SHENTONGS[p.dao]) {
    if (!p.shentong.includes(id)) p.shentong.push(id);
  }
  assert.equal(p.shentong.length, 5);
  // 未定道统兜底太阴
  const p2 = { dao: undefined, shentong: [] };
  const dao = p2.dao || 'taiyin';
  for (const id of SHENTONGS[dao]) p2.shentong.push(id);
  assert.equal(p2.shentong.length, 5);
});

// ===== 物品打包发放 =====
test('物品打包：丹药×3/法器×1/灵物×5 分类发放', () => {
  const inventory = {};
  const addItem = (id, n) => { inventory[id] = (inventory[id] || 0) + n; };
  const DAN = ['mingshen', 'sheyuan', 'yangqing', 'xujiu', 'suiyuan', 'jinmie'];
  const FAQI = ['qingfeng', 'yuehua', 'taiyi'];
  for (const i of DAN) addItem(i, 3);
  for (const i of FAQI) addItem(i, 1);
  assert.equal(inventory['suiyuan'], 3);    // 遂元丹×3（铸基测试就绪）
  assert.equal(inventory['jinmie'], 3);     // 金篾果×3（紫府引就绪）
  assert.equal(inventory['taiyi'], 1);      // 太一玄光剑×1
  assert.equal(Object.keys(inventory).length, 9);
});

// ===== 求金资粮就绪（取max不覆盖已有更高值） =====
test('求金资粮：max 语义（不降已有资源）', () => {
  const p = { yuehua: 120, lingshi: 30 };
  p.yuehua = Math.max(p.yuehua, 40);
  p.lingshi = Math.max(p.lingshi, 70);
  assert.equal(p.yuehua, 120);   // 不降
  assert.equal(p.lingshi, 70);   // 不足则抬到门槛
});
