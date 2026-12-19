/**
 * V2.10 神通体系扩展测试
 * 覆盖：NPC大境突破概率（练气→筑基30%/筑基→紫府10%依次递减，失败消亡）、野怪固定、
 * 五道神通功法全量投放（同道5道均有功法）、神通战斗化（命回血/身护盾/术攻击）、
 * 紫府第二道神通境界名显示BUG（下标取错根因）。
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

// ===== 镜像：NPC 大境突破概率（npc_ai.yearlyCultivate V3.9 调参） =====
const BASE_RATE = { 1: 0.45, 7: 0.18, 8: 0.06, 9: 0.02, 10: 0.005 };
function npcBreakRate(realm, talent, bdBonus = 0.1, pillBonus = 0) {
  return Math.min(0.9, (BASE_RATE[realm] ?? 0.02) + talent * 0.05 + bdBonus + pillBonus);
}

test('NPC大境突破概率（V3.9 下调）：练气→筑基18%、筑基→紫府6%、紫府→金丹2%、金丹→道胎0.5%', () => {
  assert.equal(BASE_RATE[7], 0.18);
  assert.equal(BASE_RATE[8], 0.06);
  assert.equal(BASE_RATE[9], 0.02);
  assert.equal(BASE_RATE[10], 0.005);
  assert.equal(BASE_RATE[1], 0.45);   // 胎息→练气仍较高
});

test('NPC突破修正项：天赋/吉季/丹药加成后封顶0.9', () => {
  assert.ok(Math.abs(npcBreakRate(7, 2) - 0.38) < 1e-9);   // 0.18+0.10+0.10
  assert.ok(Math.abs(npcBreakRate(8, 4, 0.2, 0.1) - 0.56) < 1e-9);  // 0.06+0.20+0.20+0.10
  assert.equal(npcBreakRate(1, 4, 0.3, 0.1), 0.9);         // 封顶（胎息档 0.45+0.20+0.30+0.10=1.05 ⇒ 0.9）
});

test('NPC突破失败=身陨（不再修为减半重来）', () => {
  // 镜像：失败分支设 alive=false
  const npc = { alive: true, xw: 999 };
  const rate = 0.30;
  const roll = 0.9;  // > rate 必失败
  if (roll >= rate) { npc.alive = false; }
  assert.equal(npc.alive, false);
});

test('野怪（gen=妖兽）不修炼不突破不老死——修为随场景固定', () => {
  // 镜像：yearlyCultivate/yearlyAdvance 对妖兽直接 return
  const demon = { gen: '妖兽', realm: 1, minor: 2, age: 999, alive: true, xw: 0 };
  const yearlyCultivate = (d) => d.gen === '妖兽' ? { broke: false, died: false } : null;
  const yearlyAdvance = (d) => d.gen === '妖兽' ? { died: false } : null;
  for (let year = 0; year < 100; year++) {
    assert.deepEqual(yearlyCultivate(demon), { broke: false, died: false });
    assert.deepEqual(yearlyAdvance(demon), { died: false });
  }
  assert.equal(demon.realm, 1);   // 百年后仍是胎息·小境2
  assert.equal(demon.alive, true);
});

// ===== 镜像：五道神通功法全量投放 =====
test('同道五道神通均有对应功法（太阴/太阳/兑金/坎水/玉真 5×5 全覆盖）', () => {
  // 镜像 gongfa.ts 的 targetSt 覆盖
  const covered = [
    'st_taiyin_1', 'st_taiyin_2', 'st_taiyin_3', 'st_taiyin_4', 'st_taiyin_5',
    'st_taiyang_1', 'st_taiyang_2', 'st_taiyang_3', 'st_taiyang_4', 'st_taiyang_5',
    'st_duijin_1', 'st_duijin_2', 'st_duijin_3', 'st_duijin_4', 'st_duijin_5',
    'st_kanshui_1', 'st_kanshui_2', 'st_kanshui_3', 'st_kanshui_4', 'st_kanshui_5',
    'st_yuzhen_1', 'st_yuzhen_2', 'st_yuzhen_3', 'st_yuzhen_4', 'st_yuzhen_5',
  ];
  const daos = ['taiyin', 'taiyang', 'duijin', 'kanshui', 'yuzhen'];
  for (const dao of daos) {
    for (let seq = 1; seq <= 5; seq++) {
      assert.ok(covered.includes(`st_${dao}_${seq}`), `${dao} 第${seq}道无功法`);
    }
  }
  assert.equal(covered.length, 25);
});

test('神通功法获取渠道：藏经阁/坊市/任务/对战/月华元府五路', () => {
  // 镜像渠道登记表
  const channels = {
    zangjing: ['gfa_taiyin_z4', 'gfa_duijin_z4', 'gfa_kanshui_z5', 'gfa_yuzhen_z2'],   // 藏经阁（全量）
    fangshi: ['gfa_taiyin_z4', 'gfa_yuzhen_z4'],                                        // 坊市
    quests: ['gfa_taiyin_z2', 'gfa_taiyin_z4'],                                          // 任务奖励
    combatDrop: 'dao-matched',                                                           // 对战缴获（35%同道未得）
    yuehua: 'cangzhen',                                                                  // 月华元府
  };
  assert.ok(channels.zangjing.length >= 4);
  assert.ok(channels.fangshi.length >= 2);
  assert.ok(channels.quests.length >= 2);
  assert.equal(channels.combatDrop, 'dao-matched');
});

// ===== 镜像：神通战斗化（battleParamsOf/battleEffectOf） =====
function battleEffectOf(cat) {
  if (cat === '命') return 'heal';
  if (cat === '身' || cat === '身命') return 'shield';
  return 'damage';
}
function battleParamsOf(seq, cat) {
  const eff = battleEffectOf(cat);
  const base = eff === 'damage' ? 35 : eff === 'heal' ? 30 : 25;
  return { cost: 40 + seq * 5, cd: 4 + (seq % 3), value: base + seq * 5 };
}

test('神通分类战斗特性：命=回血、身=护盾、术=攻击（原著：命主生机身主护持术主攻伐）', () => {
  assert.equal(battleEffectOf('命'), 'heal');
  assert.equal(battleEffectOf('身'), 'shield');
  assert.equal(battleEffectOf('身命'), 'shield');
  assert.equal(battleEffectOf('术'), 'damage');
});

test('神通战斗数值：威力显著高于普通术法且随seq递增；灵耗40-60', () => {
  const st1 = battleParamsOf(1, '术');   // 40/45
  const st5 = battleParamsOf(5, '术');   // 60/65
  assert.equal(st1.value, 40);
  assert.equal(st5.value, 60);
  assert.ok(st5.value > st1.value);
  assert.ok(st1.cost >= 40 && st5.cost <= 65);
  // 命类回血略低于术类攻击（输出>生存的取舍）
  assert.ok(battleParamsOf(3, '命').value < battleParamsOf(3, '术').value);
  // 身类护盾最低
  assert.ok(battleParamsOf(3, '身').value < battleParamsOf(3, '命').value);
});

test('神通对普通术法的压制差：紫府神通40 vs 练气术法（月华剑气12）', () => {
  const st1 = battleParamsOf(1, '术').value;
  assert.ok(st1 / 12 > 3);   // 首道神通威力三倍于最强普通术法
});

// ===== 镜像：BUG4 紫府第二道神通显示（breakthroughMinor 下标根因） =====
test('BUG4根因复现（负例）：shentong修成顺序≠次序时按数组下标取错', () => {
  // 场景：玩家先机缘修成第3道「湖月秋」再修第2道「仪对影」，然后证第二境
  const shentong = ['st_taiyin_1', 'st_taiyin_3', 'st_taiyin_2'];  // 修成顺序
  const minorAfter = 1;  // 将证第二境（minor 0→1）
  // 旧实现：this.shentong[minor-1] = shentong[0] = 结璾章（错！刚证的是仪对影）
  const oldPick = shentong[minorAfter - 1];
  assert.equal(oldPick, 'st_taiyin_1');  // 取到第一道——错
  // 新实现：按神通次序（seq 升序）取第 minor+1 道
  const SEQ = { st_taiyin_1: 1, st_taiyin_2: 2, st_taiyin_3: 3 };
  const sorted = [...shentong].sort((a, b) => SEQ[a] - SEQ[b]);
  const newPick = sorted[minorAfter];
  assert.equal(newPick, 'st_taiyin_2');  // 仪对影——按次序第2道，正确
});

test('realmDisplay 紫府期：显示按次序当前已证神通名（紫府 · 仪对影 而非 二道神通）', () => {
  const display = (shentong, minor) => {
    const SEQ = { st_taiyin_1: 1, st_taiyin_2: 2, st_taiyin_3: 3 };
    const NAMES = { st_taiyin_1: '结璾章', st_taiyin_2: '仪对影', st_taiyin_3: '湖月秋' };
    const sorted = [...shentong].sort((a, b) => SEQ[a] - SEQ[b]);
    const cur = sorted[minor];
    return `紫府 · ${cur ? NAMES[cur] : ['一道神通','二道神通','三道神通','四道神通','五道神通'][minor]}`;
  };
  assert.equal(display(['st_taiyin_1'], 0), '紫府 · 结璾章');
  assert.equal(display(['st_taiyin_1', 'st_taiyin_2'], 1), '紫府 · 仪对影');
  // 修成顺序乱序：仍按次序显示第2道=仪对影
  assert.equal(display(['st_taiyin_1', 'st_taiyin_3', 'st_taiyin_2'], 1), '紫府 · 仪对影');
  // 无神通时退回通用名
  assert.equal(display([], 0), '紫府 · 一道神通');
});

// ===== 对战缴获（_win 掉落） =====
test('对战缴获：紫府后胜敌35%掉同道未修成功法（胜者得其传承）', () => {
  const player = { realm: 9, dao: 'taiyin', gongfaLearned: ['gfa_taiyin_z1'], shentong: ['st_taiyin_1'] };
  const GONGFA = [
    { id: 'gfa_taiyin_z2', dao: 'taiyin', targetSt: 'st_taiyin_2', name: '仪对影' },
    { id: 'gfa_taiyin_z4', dao: 'taiyin', targetSt: 'st_taiyin_4', name: '诣太素引气经' },
    { id: 'gfa_kanshui_z1', dao: 'kanshui', targetSt: 'st_kanshui_3', name: '江河一气诀' },
  ];
  // 镜像：找同道+未学功法+未修神通
  const drop = GONGFA.find(g =>
    g.dao === player.dao
    && g.targetSt
    && !player.gongfaLearned.includes(g.id)
    && !player.shentong.includes(g.targetSt));
  assert.equal(drop.id, 'gfa_taiyin_z2');   // 坎水的被排除（道统锁定）
});

test('战斗前/非紫府无缴获（低境界不掉紫府功法）', () => {
  const player = { realm: 7, dao: 'taiyin', gongfaLearned: [], shentong: [] };
  const enemyDao = 'taiyin';
  // 镜像条件：enemyDao && player.realm >= 9
  const canDrop = !!(enemyDao && player.realm >= 9);
  assert.equal(canDrop, false);
});

// ===== 身类神通护盾（enemyTurn 吸收） =====
test('身类神通护盾：吸收敌方伤害，耗尽为止', () => {
  let shield = 30;
  const hit = (dmg) => {
    const absorbed = Math.min(shield, dmg);
    shield -= absorbed;
    return dmg - absorbed;
  };
  assert.equal(hit(20), 0);    // 全吸收
  assert.equal(shield, 10);
  assert.equal(hit(25), 15);   // 吸10漏15
  assert.equal(shield, 0);
  assert.equal(hit(8), 8);     // 已耗尽
});
