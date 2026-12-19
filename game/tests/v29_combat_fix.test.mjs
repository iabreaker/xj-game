/**
 * V2.9 战斗系统修复测试
 * 背景 BUG：后山密林战蛇妖回合无法演进——CD 只在敌方实际出招时递减，
 *   蛇妖（仅金光术cd2）首回合出招CD2→回合末减1→次回合CD1>0走「蓄力中」return 不减 →
 *   CD 永久卡 1 → 蛇妖永远无动作；玩家侧同理（术法全CD无普攻 → 无操作 → 卡死）。
 * V2.9 修复：tickCooldowns 每回合统一递减；普攻保底；autoBattle 一键结算。
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

// ===== 镜像：V2.9 回合循环（stores/combat.ts） =====
function makeCombat(enemySpells = [{ id: 'jinguang', cd: 2 }]) {
  return {
    inCombat: true,
    enemyHp: 100, enemyMaxHp: 100,
    playerHp: 80, playerMaxHp: 80,
    playerMp: 100, playerMaxMp: 100,
    enemySpells,
    spellCooldowns: {},
    turn: 1,
    log: [],
    enemyActed: 0,   // 统计敌方实际出招次数
    enemyCharged: 0, // 统计敌方蓄力回合数
  };
}

// 修复后：CD 递减在 _afterPlayerAction 统一做（每回合一次，无论敌方是否出招）
function playerActThenEndRound(c, opts = {}) {
  // 敌方回合
  const usable = c.enemySpells.filter(s => (c.spellCooldowns['e_' + s.id] || 0) <= 0);
  if (usable.length === 0) {
    c.enemyCharged++;
  } else {
    const pick = usable[0];
    c.spellCooldowns['e_' + pick.id] = pick.cd;
    c.enemyActed++;
    c.playerHp -= 10;  // 固定伤害模拟
  }
  // 回合末统一递减（V2.9 核心修复点）
  for (const k in c.spellCooldowns) {
    if (c.spellCooldowns[k] > 0) c.spellCooldowns[k]--;
  }
  c.turn++;
}

// ===== BUG 复现（负例）：旧实现敌方 CD 永久卡死 =====
test('复现旧BUG：CD只在出招时递减 → 蛇妖CD卡1永远蓄力（证明修复必要）', () => {
  const c = makeCombat();
  // 旧实现：出招设CD2→出招分支末尾减1；蓄力分支不减
  const oldEnemyTurn = () => {
    const usable = c.enemySpells.filter(s => (c.spellCooldowns['e_' + s.id] || 0) <= 0);
    if (usable.length === 0) { c.enemyCharged++; return; }  // 不减CD
    c.spellCooldowns['e_' + usable[0].id] = 2;
    c.enemyActed++;
    c.spellCooldowns['e_' + usable[0].id]--;  // 出招时减
  };
  oldEnemyTurn();  // 回合1：出招 CD2→1
  oldEnemyTurn();  // 回合2：CD1>0 → 蓄力（不减）
  oldEnemyTurn();  // 回合3：CD1>0 → 蓄力（不减）
  assert.equal(c.enemyActed, 1);       // 只出手过1次
  assert.equal(c.spellCooldowns['e_jinguang'], 1);  // 永久卡1
});

// ===== 修复验证：蛇妖战斗回合可演进 =====
test('修复后：蛇妖（金光术cd2）周期性出招——出1歇1循环，回合持续演进', () => {
  const c = makeCombat();
  for (let i = 0; i < 10; i++) {
    playerActThenEndRound(c);
  }
  assert.equal(c.turn, 11);            // 10回合全部演进
  assert.ok(c.enemyActed >= 5);        // 出1歇1节奏（cd2：出手→CD1→歇→再出手）
  assert.ok(c.enemyCharged >= 4);
  assert.ok(c.enemyActed + c.enemyCharged === 10);  // 每回合都有行为记录
});

test('修复后：CD=3 的术法呈现 出手→歇2 →再出手 节奏', () => {
  const c = makeCombat([{ id: 'x', cd: 3 }]);
  const acted = [];
  for (let i = 0; i < 7; i++) {
    const usable = c.enemySpells.filter(s => (c.spellCooldowns['e_' + s.id] || 0) <= 0);
    acted.push(usable.length > 0);
    playerActThenEndRound(c);
  }
  assert.deepEqual(acted, [true, false, false, true, false, false, true]);  // 周期3
});

// ===== 普攻（保底行动） =====
test('普攻：无CD无灵耗，伤害随境界与武器成长，最低1点', () => {
  const basicDamage = (realmPower, weapon) => Math.max(1, Math.floor(2 + realmPower * 0.25 + (weapon ? 4 : 0)));
  assert.equal(basicDamage(2, false), 2);    // 胎息
  assert.equal(basicDamage(2, true), 6);     // 带武器
  assert.equal(basicDamage(12, false), 5);   // 练气
  assert.equal(basicDamage(0, false), 2);    // 最低保底
});

// ===== autoBattle 决策镜像 =====
test('自动战斗决策：低血优先治疗，否则威力最大攻击术，全CD则普攻', () => {
  const spells = [
    { id: 'jinguang', power: 4, cost: 15, cd: 2, effect: 'damage' },
    { id: 'yuehua_jian', power: 12, cost: 30, cd: 3, effect: 'damage' },
    { id: 'xujiu', power: 0, cost: 20, cd: 4, effect: 'heal' },
  ];
  const decide = (playerHp, playerMaxHp, mp, cooldowns) => {
    const usable = spells.filter(s => (cooldowns[s.id] || 0) <= 0 && mp >= s.cost);
    const lowHp = playerHp < playerMaxHp * 0.3;
    if (lowHp) {
      const heal = usable.find(s => s.effect === 'heal');
      if (heal) return heal.id;
    }
    const atk = usable.filter(s => s.effect === 'damage').sort((a, b) => b.power - a.power)[0];
    if (atk) return atk.id;
    return 'basic';
  };
  // 满血：选威力最大
  assert.equal(decide(80, 80, 100, {}), 'yuehua_jian');
  // 低血：优先治疗
  assert.equal(decide(20, 80, 100, {}), 'xujiu');
  // 全CD：普攻
  assert.equal(decide(80, 80, 100, { jinguang: 1, yuehua_jian: 2, xujiu: 3 }), 'basic');
  // 灵力不足：普攻
  assert.equal(decide(80, 80, 5, {}), 'basic');
});

// ===== autoBattle 全程结算（含200回合保险） =====
test('自动战斗全程结算：战斗终局必出 result；200回合保险强制脱离', () => {
  // 模拟：每回合打12点，敌100血 → 9回合内终结
  const c = makeCombat();
  let rounds = 0;
  while (c.inCombat && rounds < 200) {
    c.enemyHp -= 12;
    if (c.enemyHp <= 0) { c.inCombat = false; c.result = 'win'; break; }
    playerActThenEndRound(c);
    rounds++;
    if (c.playerHp <= 0) { c.inCombat = false; c.result = 'lose'; break; }
  }
  assert.equal(c.result, 'win');
  assert.ok(rounds <= 9);

  // 保险：双方每回合只打1点且血量巨大 → 200回合强制脱离
  const c2 = makeCombat();
  c2.enemyHp = c2.enemyMaxHp = 99999;
  c2.playerHp = c2.playerMaxHp = 99999;
  let guard = 0;
  while (guard++ < 200) {
    c2.enemyHp -= 1;
    if (c2.enemyHp <= 0) break;
    playerActThenEndRound(c2);
  }
  if (guard >= 200) { c2.result = 'flee'; c2.inCombat = false; }  // 保险触发
  assert.equal(c2.result, 'flee');
  assert.equal(c2.inCombat, false);
});

// ===== 胜利结算统一出口（奖励+任务钩子只走一次） =====
test('胜利统一出口：result/inCombat/声望+5 一次性结算', () => {
  const c = makeCombat();
  let repGain = 0;
  const win = () => { c.result = 'win'; c.inCombat = false; repGain += 5; };
  c.enemyHp = 5;
  c.enemyHp -= 12;      // 溢出击杀
  if (c.enemyHp <= 0) win();
  assert.equal(c.result, 'win');
  assert.equal(c.inCombat, false);
  assert.equal(repGain, 5);  // 恰一次
});

// ===== 逃跑失败也递减CD（防逃跑刷CD漏洞） =====
test('逃跑失败：CD照常递减（不可用逃跑刷CD）', () => {
  const c = makeCombat();
  c.spellCooldowns['e_jinguang'] = 1;
  // 逃跑失败 → 敌方回合（蓄力）→ 回合末CD递减
  const usable = c.enemySpells.filter(s => (c.spellCooldowns['e_' + s.id] || 0) <= 0);
  assert.equal(usable.length, 0);   // 蓄力中
  for (const k in c.spellCooldowns) {
    if (c.spellCooldowns[k] > 0) c.spellCooldowns[k]--;
  }
  assert.equal(c.spellCooldowns['e_jinguang'], 0);  // 已恢复可用
});
