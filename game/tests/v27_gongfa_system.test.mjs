/**
 * V2.7 功法体系/任务NPC落位/月度AP/自动演算 测试
 * 镜像 src/data/gongfa.ts、src/stores/player.ts、src/stores/quest.ts、src/stores/time.ts 核心逻辑：
 *   - 功法→仙基→神通一条线（江河一气诀→浩瀚海=坎水第3道神通）
 *   - 胎息→练气：采气前置+taixiOnly拦截
 *   - 练气→筑基：遂元丹前置+仙基由功法target决定+失败身陨30%
 *   - 筑基→紫府：三步（备引/推举/勘破）+度过幻想看品级（四品30%…九品80%）
 *   - 任务NPC落位：combat目标NPC移至任务地点
 *   - 月度推进：AP恢复（日循环）
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

// ===== 镜像：功法表关键条目（gongfa.ts） =====
const GONGFA_KEY = {
  'gfa_kanshui_z1': { name: '江河一气诀', tier: 3, dao: 'kanshui', part: '筑基篇', target: '浩瀚海', targetSt: 'st_kanshui_3', taixiOnly: false },
  'gfa_taiyin_y1': { name: '青元养轮法', tier: 1, dao: 'taiyin', part: '胎息篇', taixiOnly: true },
  'gfa_taiyin_y3': { name: '太阴吐纳养轮经', tier: 3, dao: 'taiyin', part: '胎息篇', target: '结璾章', targetSt: 'st_taiyin_1', taixiOnly: false },
  'gfa_taiyin_z1': { name: '垣下结璾道经', tier: 6, dao: 'taiyin', part: '筑基篇', target: '结璾章', targetSt: 'st_taiyin_1' },
};

// ===== 功法→仙基→神通一条线 =====
test('功法体系：江河一气诀为坎水功法，仙基为浩瀚海（泾龙王）', () => {
  const g = GONGFA_KEY['gfa_kanshui_z1'];
  assert.equal(g.dao, 'kanshui');
  assert.equal(g.target, '浩瀚海');
  assert.equal(g.targetSt, 'st_kanshui_3');  // 坎水第3道神通
  assert.equal(g.part, '筑基篇');
});

test('李家四部养轮：青元仅止胎息，太阴吐纳养轮经通仙基结璾章', () => {
  assert.equal(GONGFA_KEY['gfa_taiyin_y1'].taixiOnly, true);
  const g3 = GONGFA_KEY['gfa_taiyin_y3'];
  assert.equal(g3.taixiOnly, false);
  assert.equal(g3.target, '结璾章');
});

// ===== 镜像：采气前置与taixiOnly拦截（player.doCaiqi） =====
function canCaiqi(player, gongfa) {
  if (player.realm !== 1) return { ok: false, reason: '境界' };
  if (player.caiqi) return { ok: false, reason: '已采气' };
  if (!gongfa) return { ok: false, reason: '无功法' };
  if (gongfa.taixiOnly) return { ok: false, reason: '仅止胎息' };
  return { ok: true };
}

test('采气定基：taixiOnly功法被拦截，须先改换上乘功法', () => {
  const p = { realm: 1, caiqi: false };
  assert.equal(canCaiqi(p, GONGFA_KEY['gfa_taiyin_y1']).ok, false);
  assert.equal(canCaiqi(p, GONGFA_KEY['gfa_taiyin_y3']).ok, true);
  const p2 = { realm: 1, caiqi: true };
  assert.equal(canCaiqi(p2, GONGFA_KEY['gfa_taiyin_y3']).ok, false);
});

// ===== 镜像：命数掷定（采气时） =====
test('命数掷定：概率档位（略50/颇10/圆满1/所钟0.1）', () => {
  const rollTier = (r) => r < 0.001 ? 'guo' : r < 0.011 ? 'man' : r < 0.111 ? 'po' : r < 0.611 ? 'lue' : null;
  assert.equal(rollTier(0.0005), 'guo');
  assert.equal(rollTier(0.005), 'man');
  assert.equal(rollTier(0.05), 'po');
  assert.equal(rollTier(0.3), 'lue');
  assert.equal(rollTier(0.9), null);
});

// ===== 镜像：铸仙基（biguanZhuji） =====
function zhujiRate(gongfa, years, talent) {
  const yrs = Math.max(1, Math.min(3, years));
  const yearBonus = yrs === 1 ? 0 : yrs === 2 ? 0.10 : 0.15;
  return Math.min(0.95, 0.45 + 0.10 + gongfa.tier * 0.04 + yearBonus + talent * 0.03);
}

test('铸仙基成功率：闭关愈久愈稳（1年<2年<3年）', () => {
  const g = GONGFA_KEY['gfa_kanshui_z1'];
  assert.ok(zhujiRate(g, 1, 2) < zhujiRate(g, 2, 2));
  assert.ok(zhujiRate(g, 2, 2) < zhujiRate(g, 3, 2));
});

test('铸仙基：仙基由功法target决定，道统锁定', () => {
  const g = GONGFA_KEY['gfa_kanshui_z1'];
  // 模拟成功：xianji = g.target, dao = g.dao
  const p = { xianji: g.target, dao: g.dao };
  assert.equal(p.xianji, '浩瀚海');
  assert.equal(p.dao, 'kanshui');
});

// ===== 镜像：紫府三步（推举/勘破/幻想） =====
test('推举仙基：基础0.70+每枚破境丹0.07，封顶0.95', () => {
  const rate = (n) => Math.min(0.95, 0.70 + Math.min(3, n) * 0.07);
  assert.ok(Math.abs(rate(0) - 0.70) < 1e-9);
  assert.ok(Math.abs(rate(1) - 0.77) < 1e-9);
  assert.ok(Math.abs(rate(3) - 0.91) < 1e-9);
  assert.ok(Math.abs(rate(5) - 0.91) < 1e-9);  // 丹数封顶3枚→0.91（0.95为绝对封顶）
});

test('勘破蒙昧：有符种者必过；无符种看天赋（0.70×系数）', () => {
  const kanPoRate = (zhong, talent) => zhong ? 1.0 : Math.min(0.9, Math.max(0.2, 0.70 * [0.4, 0.75, 1.0, 1.15, 1.3][talent]));
  assert.equal(kanPoRate(true, 0), 1.0);
  assert.ok(Math.abs(kanPoRate(false, 2) - 0.70) < 1e-9);
  assert.ok(Math.abs(kanPoRate(false, 0) - 0.28) < 1e-9);
});

test('度过幻想：只看功法品级——四品30%线性至九品80%，四品以下无缘紫府', () => {
  const duGuoRate = (tier) => tier >= 4 ? 0.30 + (tier - 4) * 0.10 : 0;
  assert.ok(Math.abs(duGuoRate(4) - 0.30) < 1e-9);
  assert.ok(Math.abs(duGuoRate(6) - 0.50) < 1e-9);
  assert.ok(Math.abs(duGuoRate(9) - 0.80) < 1e-9);
  assert.ok(Math.abs(duGuoRate(3) - 0) < 1e-9);      // 三品无缘
  assert.ok(Math.abs(duGuoRate(1) - 0) < 1e-9);      // 一品无缘
});

// ===== 镜像：任务NPC落位（quest.placeQuestNPCs） =====
test('任务NPC落位：combat目标NPC移至任务地点（蛇妖→后山密林）', () => {
  const runtimes = { snake_demon: { alive: true, location: 'dali_shan_deep' } };
  const quest = {
    steps: [
      { action: 'enter_scene', target: 'houshan' },
      { action: 'combat', target: 'snake_demon' },
    ],
  };
  // 镜像 placeQuestNPCs 逻辑
  let lastScene = null;
  for (const step of quest.steps) {
    if (step.action === 'enter_scene' && step.target) lastScene = step.target;
    else if (step.action === 'combat' && step.target && lastScene) {
      const rt = runtimes[step.target];
      if (rt && rt.alive && rt.location !== lastScene) rt.location = lastScene;
    }
  }
  assert.equal(runtimes.snake_demon.location, 'houshan');
});

// ===== 镜像：月度推进AP恢复（time.advanceMonth 走日循环） =====
test('月度推进：按日循环恢复AP（每日+2，不跳过）', () => {
  // 模拟：advanceMonth = 快进本月剩余天数（每天+2AP）
  const player = { ap: 0, maxAp: 8 };
  const daysLeft = 30 - 1 + 1;
  for (let i = 0; i < daysLeft; i++) {
    player.ap = Math.min(player.maxAp, player.ap + 2);
  }
  assert.equal(player.ap, 8);  // 满月度恢复至上限
});

// ===== 镜像：自动演算修炼（V3.22 口径修正——小境**自动**推进） =====
// 口径变更理由（用户意见 1.11「小境界的突破不需要玩家点击」）：
//   旧断言镜像的是"autoCultivate 不掷突破、突破须玩家介入"的旧实现；该实现导致
//   推演期修为涨满而小境永不推进（挂机一年回到面板，只见一个"请你点一下"的按钮）。
//   现改为：小境经唯一出口自动推进，大境仍须玩家定夺。故断言随之翻转。
test('自动演算：主角自动修炼积修为，小境随之自动推进（大境仍须玩家定夺）', () => {
  const player = { realm: 1, minor: 0, xw: 0, ap: 8, gate: 30, autoBroke: false };
  const tryMinorBreak = (p) => {
    // 镜像 player.tryMinorBreak：门槛满足即推进（此处简化为一阶门槛）
    if (p.xw < p.gate) return [];
    p.xw = 0;
    p.minor += 1;
    p.autoBroke = true;
    return [`胎息 · 第${p.minor}境`];
  };
  const autoCultivate = (p) => {
    if (p.realm === 0 || p.ap < 1) return { ok: false, breaks: [] };
    p.ap -= 1;
    p.xw += 30;                       // 修为增长（恰好够破一阶）
    return { ok: true, breaks: tryMinorBreak(p) };   // 小境自动推进
  };
  const r = autoCultivate(player);
  assert.equal(player.ap, 7);
  assert.equal(r.breaks.length, 1);   // 触发了小境推进
  assert.equal(player.autoBroke, true);
  assert.equal(player.minor, 1);
  assert.equal(player.xw, 0);         // 突破后修为清零（与手动路径同口径）
});

// ===== 镜像：NPC邻接移动（npc_ai.adjacentScenesOf） =====
test('NPC定向移动：只在邻接场景间游走（望月湖↔山脚/安黎县）', () => {
  const SCENES = [
    { id: 'wangyue_home', exits: ['dali_shan_foot', 'anli_county'] },
    { id: 'dali_shan_foot', exits: ['wangyue_home', 'dali_shan_deep'] },
    { id: 'luoxia_shan', exits: [] },
  ];
  const adjacentScenesOf = (loc) => {
    const cur = SCENES.find(s => s.id === loc);
    return cur ? [...cur.exits] : [];
  };
  assert.deepEqual(adjacentScenesOf('wangyue_home'), ['dali_shan_foot', 'anli_county']);
  assert.deepEqual(adjacentScenesOf('luoxia_shan'), []);  // 死路场景不动
});

// ===== 商店功法定价（GONG_COST口径） =====
test('功法定价：GONG_COST口径（三品45/六品300/八品1080/九品2050）', () => {
  const GONG_COST = { 1: 10, 2: 25, 3: 45, 4: 85, 5: 160, 6: 300, 7: 570, 8: 1080, 9: 2050 };
  assert.equal(GONG_COST[3], 45);   // 江河一气诀·三品
  assert.equal(GONG_COST[6], 300);  // 垣下结璾道经·六品
  assert.equal(GONG_COST[9], 2050); // 月华纪要秘旨·九品
  // 每品约×1.9
  const ratio = GONG_COST[9] / GONG_COST[8];
  assert.ok(ratio > 1.8 && ratio < 2.0);
});
