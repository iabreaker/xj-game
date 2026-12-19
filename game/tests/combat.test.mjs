/**
 * 战斗系统测试 — 验证道统克制与伤害计算
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

// 简化的战斗引擎（与src保持一致的核心算法）
function createCombat() {
  return {
    inCombat: false,
    enemyHp: 0, enemyMaxHp: 0,
    playerHp: 0, playerMaxHp: 0,
    playerMp: 0, playerMaxMp: 0,
    turn: 1,
    spellCooldowns: {},
    log: [],
    result: null,
  };
}

const REALMS = {
  0: { name: '凡人', vitality: 60, power: 0 },
  1: { name: '胎息', vitality: 80, power: 2 },
  7: { name: '练气', vitality: 130, power: 12 },
  8: { name: '筑基', vitality: 220, power: 35 },
  9: { name: '紫府', vitality: 400, power: 100 },
};

function realmOf(level) {
  for (let i = 14; i >= 0; i--) {
    const r = REALMS[level];
    if (r) return r;
  }
  return REALMS[0];
}

// 道统克制
function getKeChi(a, b) {
  if (a === b) return { attackBonus: -0.10, defenseBonus: 0.20, hasDebuff: false };
  const strong = {
    'taiyin': ['taiyang'],
    'taiyang': ['taiyin'],
    'lihuo': ['duijin', 'jiaomu'],
    'gengjin': ['zhengmu', 'jimu'],
    'wutu': ['kanshui'],
    'xuanlei': ['suiqi'],
  };
  if (strong[a]?.includes(b)) return { attackBonus: 0.40, defenseBonus: 0.30, hasDebuff: true };
  return { attackBonus: 0, defenseBonus: 0, hasDebuff: false };
}

// 术法
const SPELLS = {
  jinguang: { name: '金光术', cost: 15, power: 4, cd: 2, effect: { type: 'damage' } },
  yuehua_jian: { name: '月华剑气', cost: 30, power: 12, cd: 3, effect: { type: 'damage' } },
  taiyin_shield: { name: '太阴玄光盾', cost: 40, power: 15, cd: 4, effect: { type: 'shield', value: 30 } },
  moonfall: { name: '月落星沉', cost: 80, power: 50, cd: 6, effect: { type: 'damage' } },
};

// 开始战斗
function startCombat(state, enemyName, enemyRealm, enemyDao, playerDao) {
  const er = realmOf(enemyRealm);
  state.inCombat = true;
  state.enemyName = enemyName;
  state.enemyRealm = enemyRealm;
  state.enemyDao = enemyDao;
  state.enemyMaxHp = er.vitality;
  state.enemyHp = er.vitality;
  state.playerMaxHp = 80;
  state.playerHp = 80;
  state.playerMaxMp = 50;
  state.playerMp = 50;
  state.turn = 1;
  state.spellCooldowns = {};
  state.log = [];
  state.result = null;
  state.playerDao = playerDao;

  if (playerDao && enemyDao) {
    const kc = getKeChi(playerDao, enemyDao);
    state.log.push(`道统克制：攻${Math.round(kc.attackBonus*100)}%/防${Math.round(kc.defenseBonus*100)}%`);
  }
  state.log.push(`遭遇 ${enemyName}（${er.name}），战斗开始！`);
}

// 释放术法
function castSpell(state, spellId, playerRealm) {
  if (!state.inCombat) return 'invalid';
  const spell = SPELLS[spellId];
  if (!spell) return 'invalid';
  if ((state.spellCooldowns[spellId] || 0) > 0) return 'invalid';
  if (state.playerMp < spell.cost) return 'invalid';

  state.playerMp -= spell.cost;
  state.spellCooldowns[spellId] = spell.cd;

  const playerPower = realmOf(playerRealm).power;
  let damage = spell.power + playerPower * 0.3;

  // 道统克制
  if (state.playerDao && state.enemyDao) {
    const kc = getKeChi(state.playerDao, state.enemyDao);
    damage *= (1 + kc.attackBonus);
  }

  if (spell.effect.type === 'damage') {
    state.enemyHp -= Math.floor(damage);
    state.log.push(`你施展 ${spell.name}，造成 ${Math.floor(damage)} 伤害`);
  }

  if (state.enemyHp <= 0) {
    state.enemyHp = 0;
    state.log.push(`${state.enemyName} 战败！`);
    state.result = 'win';
    state.inCombat = false;
    return 'win';
  }
  return 'continue';
}

// ====== 测试用例 ======

test('战斗：初始状态正确', () => {
  const c = createCombat();
  assert.equal(c.inCombat, false);
  assert.equal(c.turn, 1);
  assert.equal(c.result, null);
});

test('战斗：开始战斗后状态正确', () => {
  const c = createCombat();
  startCombat(c, '李通崖', 1, 'taiyin', 'taiyin');
  assert.equal(c.inCombat, true);
  assert.equal(c.enemyName, '李通崖');
  assert.equal(c.enemyHp, 80);  // 胎息vitality=80
  assert.equal(c.playerHp, 80);
});

test('战斗：道统克制提示在log中', () => {
  const c = createCombat();
  startCombat(c, '敌方', 1, 'taiyang', 'taiyin');
  assert.ok(c.log[0].includes('道统克制'));
  assert.ok(c.log[0].includes('40%'));  // 太阴克太阳，+40%
});

test('战斗：同道统减伤', () => {
  const c = createCombat();
  startCombat(c, '敌方', 1, 'taiyin', 'taiyin');
  assert.ok(c.log[0].includes('-10%'));  // 同道统攻方-10%
});

test('战斗：金光术造成伤害', () => {
  const c = createCombat();
  startCombat(c, '敌方', 1, 'duijin', 'taiyin');
  const result = castSpell(c, 'jinguang', 1);
  assert.equal(result, 'continue');
  assert.ok(c.enemyHp < c.enemyMaxHp);
  assert.ok(c.log.some(l => l.includes('金光术') && l.includes('伤害')));
});

test('战斗：术法CD生效', () => {
  const c = createCombat();
  startCombat(c, '敌方', 1, 'duijin', 'taiyin');
  castSpell(c, 'jinguang', 1);
  const r2 = castSpell(c, 'jinguang', 1);  // CD中
  assert.equal(r2, 'invalid');
  assert.equal(c.spellCooldowns.jinguang, 2);  // CD2
});

test('战斗：灵力不足时无法施法', () => {
  const c = createCombat();
  startCombat(c, '敌方', 1, 'duijin', 'taiyin');
  c.playerMp = 10;  // 不足以施展金光术(15)
  const r = castSpell(c, 'jinguang', 1);
  assert.equal(r, 'invalid');
});

test('战斗：道统克制增伤', () => {
  const c1 = createCombat();
  startCombat(c1, '敌方', 1, 'duijin', 'taiyin');  // 无克制
  castSpell(c1, 'jinguang', 1);
  const noKeChi = c1.enemyMaxHp - c1.enemyHp;

  const c2 = createCombat();
  startCombat(c2, '敌方', 1, 'taiyang', 'taiyin');  // 太阴克太阳
  castSpell(c2, 'jinguang', 1);
  const withKeChi = c2.enemyMaxHp - c2.enemyHp;

  assert.ok(withKeChi > noKeChi, `克制伤害${withKeChi}应大于无克制${noKeChi}`);
});

test('战斗：击杀敌人获胜', () => {
  const c = createCombat();
  startCombat(c, '弱敌', 1, 'duijin', 'taiyin');
  // 直接造成致命伤害（设为1血）
  c.enemyHp = 1;
  const r = castSpell(c, 'jinguang', 1);  // 金光术power4+0.6=4.6→4，必杀
  assert.equal(c.result, 'win');
  assert.equal(c.inCombat, false);
  assert.equal(c.enemyHp, 0);
});

test('战斗：神通威力远大于小术', () => {
  const c1 = createCombat();
  startCombat(c1, '敌方', 1, 'duijin', 'taiyin');
  castSpell(c1, 'jinguang', 1);  // 胎息小术 power4
  const smallDmg = c1.enemyMaxHp - c1.enemyHp;

  const c2 = createCombat();
  startCombat(c2, '敌方', 1, 'duijin', 'taiyin');
  c2.playerMp = 100;  // 给足灵力施展神通
  castSpell(c2, 'moonfall', 9);  // 紫府神通 power50
  const bigDmg = c2.enemyMaxHp - c2.enemyHp;

  // moonfall power50 vs jinguang power4，差距应在3倍以上
  assert.ok(bigDmg > smallDmg * 3, `神通伤害${bigDmg}应大于小术${smallDmg}的3倍`);
});

console.log('\n========== 战斗测试完成 ==========');
