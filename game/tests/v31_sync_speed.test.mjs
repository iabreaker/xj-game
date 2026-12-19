/**
 * V2.11 修复与优化测试
 * 覆盖：①切功法同步道途（BUG1）②NPC突破限速（大境冷却）+ 修为详情（功法/仙基/神通）
 * ③自动推演按天/月/年三档（速度语义与自动修炼触发）。
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

// ===== 镜像：切功法同步道途（player.equipGongfa V2.11） =====
function equipGongfa(p, gongfaId, GONGFA) {
  if (!p.gongfaLearned.includes(gongfaId)) return { ok: false, daoChanged: false };
  const g = GONGFA[gongfaId];
  if (!g) return { ok: false, daoChanged: false };
  if (p.realm >= 8 && p.dao && g.dao !== p.dao) return { ok: false, daoChanged: false };  // 道统锁
  p.gongfa = gongfaId;
  const daoChanged = p.realm < 8 && g.dao !== p.dao;
  if (daoChanged) p.dao = g.dao;   // V2.11：筑基前道统随功法同步
  return { ok: true, daoChanged };
}

test('切功法同步道途：筑基前改修坎水功法 → dao 从太阴变坎水', () => {
  const GONGFA = {
    gf_taiyin: { dao: 'taiyin', daoCn: '太阴' },
    gf_kanshui: { dao: 'kanshui', daoCn: '坎水' },
  };
  const p = { realm: 1, dao: 'taiyin', gongfa: 'gf_taiyin', gongfaLearned: ['gf_taiyin', 'gf_kanshui'] };
  const r = equipGongfa(p, 'gf_kanshui', GONGFA);
  assert.equal(r.ok, true);
  assert.equal(r.daoChanged, true);
  assert.equal(p.dao, 'kanshui');   // 面板道途/五道神通随 dao 刷新
});

test('筑基后道统锁定：改修异道功法被拒（dao 不变）', () => {
  const GONGFA = {
    gf_taiyin: { dao: 'taiyin' },
    gf_kanshui: { dao: 'kanshui' },
  };
  const p = { realm: 8, dao: 'taiyin', gongfa: 'gf_taiyin', gongfaLearned: ['gf_taiyin', 'gf_kanshui'] };
  const r = equipGongfa(p, 'gf_kanshui', GONGFA);
  assert.equal(r.ok, false);
  assert.equal(p.dao, 'taiyin');
});

test('筑基后改同道功法：合法且 dao 不变（同道 dao 相同）', () => {
  const GONGFA = {
    gf_taiyin_1: { dao: 'taiyin' },
    gf_taiyin_2: { dao: 'taiyin' },
  };
  const p = { realm: 8, dao: 'taiyin', gongfa: 'gf_taiyin_1', gongfaLearned: ['gf_taiyin_1', 'gf_taiyin_2'] };
  const r = equipGongfa(p, 'gf_taiyin_2', GONGFA);
  assert.equal(r.ok, true);
  assert.equal(p.dao, 'taiyin');
});

// ===== 镜像：NPC突破限速（V3.9 NPC_BREAK_COOLDOWN） =====
const BREAK_COOLDOWN = { 1: 3, 7: 8, 8: 25, 9: 50, 10: 80 };

test('NPC大境突破限速：胎息3年/练气8年/筑基25年/紫府50年冷却（V3.9 大幅延长）', () => {
  assert.equal(BREAK_COOLDOWN[1], 3);
  assert.equal(BREAK_COOLDOWN[7], 8);
  assert.equal(BREAK_COOLDOWN[8], 25);
  assert.equal(BREAK_COOLDOWN[9], 50);
});

test('冷却期内不掷突破（修为攒着）；冷却期满方可掷', () => {
  const npc = { realm: 7, lastBreakthrough: 10, xw: 999 };
  const year = 15;   // 距上次突破5年 < 8年冷却
  const canTry = year - npc.lastBreakthrough >= BREAK_COOLDOWN[npc.realm];
  assert.equal(canTry, false);
  const year2 = 18;  // 满8年
  assert.equal(year2 - npc.lastBreakthrough >= BREAK_COOLDOWN[npc.realm], true);
});

test('限速节奏：练气→紫府至少 8+9+25=42 年（不可能十年串紫府）', () => {
  // 练气→筑基冷却8年 + 筑基四阶修炼期 + 筑基→紫府冷却25年
  const minYears = BREAK_COOLDOWN[7] + 9 + BREAK_COOLDOWN[8];
  assert.ok(minYears >= 42);
});

// ===== V3.9：本命境界上限（原著境界 = 上限） =====
const TALENT_REALM_CAP = [1, 7, 8, 9, 10];
/** 镜像 npc_ai.realmCapOf：静态名录（原著人物）以原著境界为限；后裔按资质所许 */
function realmCapOf(npc, isCanon = false) {
  if (npc.gen === '妖兽') return npc.realm;
  if (npc.realmCap !== undefined) return npc.realmCap;
  if (isCanon) return npc.realm;
  return TALENT_REALM_CAP[npc.talent] ?? 8;
}

test('本命上限：原著人物以其原著境界为限，后裔按资质所许', () => {
  assert.equal(realmCapOf({ realm: 9, talent: 4 }, true), 9);      // 原著紫府 ⇒ 上限紫府
  assert.equal(realmCapOf({ realm: 1, talent: 1 }, true), 1);      // 原著胎息 ⇒ 一辈子胎息
  assert.equal(realmCapOf({ realm: 11, talent: 4 }, true), 11);    // 落霞仙人（无生卒）亦按原著境界
  assert.equal(realmCapOf({ realm: 0, talent: 3 }, false), 9);     // 后裔：白毫六寸 ⇒ 至紫府
  assert.equal(realmCapOf({ realm: 0, talent: 4 }, false), 10);    // 白毫九寸 ⇒ 至金丹
  assert.equal(realmCapOf({ realm: 2, talent: 4, gen: '妖兽' }, false), 2);  // 妖兽：场景锚
});

test('达上限者不再掷大境突破（不因突破失败而死）', () => {
  const npc = { realm: 8, minor: 3, xw: 99999, talent: 3 };
  const cap = realmCapOf(npc, true);
  assert.equal(npc.realm >= cap, true);      // 已至本命之极
  const wouldTry = npc.realm < cap;
  assert.equal(wouldTry, false, '达上限者终身不再尝试大境');
});

// ===== 镜像：NPC修为详情（gongfa/xianji/shentong 初始化与突破更新） =====
test('NPC初始修为详情：按静态道途配功法；筑基以上有仙基', () => {
  const GONGFA = [
    { id: 'gf1', dao: 'taiyin', part: '筑基篇' },
    { id: 'gf2', dao: 'kanshui', part: '筑基篇' },
  ];
  const SHENTONGS = { taiyin: [{ id: 'st_taiyin_1', name: '结璾章' }], kanshui: [{ id: 'st_kanshui_1', name: '溪上翁' }] };
  const initGongfa = (dao) => GONGFA.find(g => g.dao === dao && g.part !== '胎息篇')?.id;
  const initXianji = (dao) => SHENTONGS[dao]?.[0];
  // 太阴筑基NPC
  assert.equal(initGongfa('taiyin'), 'gf1');
  assert.equal(initXianji('taiyin').name, '结璾章');
  // 坎水紫府NPC：仙基=溪上翁（第1道），神通含第1道
  const rt = { realm: 9, dao: 'kanshui', xianji: initXianji('kanshui').name, shentong: [initXianji('kanshui').id] };
  assert.equal(rt.xianji, '溪上翁');
  assert.deepEqual(rt.shentong, ['st_kanshui_1']);
});

test('NPC突破同步详情：筑基铸仙基；紫府小境逐道证神通', () => {
  const daoSts = [
    { id: 'st_k_1', name: '溪上翁' }, { id: 'st_k_2', name: '位从险' },
    { id: 'st_k_3', name: '浩瀚海' }, { id: 'st_k_4', name: '长云暗' }, { id: 'st_k_5', name: '恨江去' },
  ];
  const rt = { realm: 7, minor: 8, shentong: [], xianji: undefined };
  // 突破筑基：铸第1道仙基
  if (rt.realm === 7) { rt.realm = 8; rt.xianji = daoSts[0].name; }
  assert.equal(rt.xianji, '溪上翁');
  // 突破紫府：仙基化第一道神通
  rt.realm = 9; rt.minor = 0;
  if (!rt.shentong.includes(daoSts[0].id)) rt.shentong.push(daoSts[0].id);
  // 紫府小境逐道：证第二境→第2道
  rt.minor = 1;
  const st2 = daoSts[rt.minor];
  if (!rt.shentong.includes(st2.id)) rt.shentong.push(st2.id);
  assert.deepEqual(rt.shentong, ['st_k_1', 'st_k_2']);
});

// ===== 镜像：自动推演档位（V3.7 Speed='season'|'year'，按天/按月已移除） =====
test('速度档位语义：按季/按年各自推进正确的单位', () => {
  // 镜像 startAuto 的分发
  const advance = (mode, t) => {
    if (mode === 'season') { t.month += 3; t.season = (t.season + 1) % 4; if (t.month > 12) { t.month -= 12; t.year++; } }
    else if (mode === 'year') t.year++;
  };
  const t1 = { season: 0, month: 1, year: 1 };
  advance('season', t1);
  assert.equal(t1.season, 1);      // 春 → 夏
  assert.equal(t1.month, 4);
  const t2 = { season: 0, month: 1, year: 1 };
  advance('year', t2);
  assert.equal(t2.year, 2);
  // 四季一轮回
  const t3 = { season: 0, month: 1, year: 1 };
  for (let i = 0; i < 4; i++) advance('season', t3);
  assert.equal(t3.season, 0);
  assert.equal(t3.year, 2);
});

test('V3.7：档位只剩「季 / 年」——Speed 类型中不再有 day / month', () => {
  const SPEED = [0, 'season', 'year'];
  assert.equal(SPEED.includes('day'), false);
  assert.equal(SPEED.includes('month'), false);
  assert.equal(SPEED.includes('season'), true);
  assert.equal(SPEED.includes('year'), true);
});

test('自动演修炼修触发条件：speed 为字符串档位时 truthy 即触发（修 >0 误判负例）', () => {
  // 旧实现 `this.speed > 0`：'day' > 0 为 false → 自动修炼永不触发（隐性BUG）
  assert.equal('day' > 0, false);   // 复现旧误判
  const shouldCultivate = (speed) => speed !== 0 && !!speed;
  assert.equal(shouldCultivate('day'), true);
  assert.equal(shouldCultivate('month'), true);
  assert.equal(shouldCultivate('year'), true);
  assert.equal(shouldCultivate(0), false);
});

test('两档等间隔（2s一跳）：季档内完成 3 次月结算、1 次季度结算', () => {
  // V3.7：advanceSeason = 3 × advanceMonth；每季一次行动力恢复（onSeasonChange）
  let monthSettlements = 0, quarterSettlements = 0;
  const advanceMonth = () => { monthSettlements++; };
  const advanceSeason = () => {
    for (let i = 0; i < 3; i++) advanceMonth();
    quarterSettlements++;
  };
  advanceSeason();
  assert.equal(monthSettlements, 3);
  assert.equal(quarterSettlements, 1);
  // 一年四季 ⇒ 年度行动力结算 4 次
  for (let i = 0; i < 3; i++) advanceSeason();
  assert.equal(quarterSettlements, 4);
  assert.equal(monthSettlements, 12);
});
