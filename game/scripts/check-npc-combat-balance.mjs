#!/usr/bin/env node
/**
 * check-npc-combat-balance.mjs — NPC 战力平衡回归与门禁（V3.11 · NPC-24）
 *
 * 背景：《NPC系统分析报告 v1.1》§4.2 的结论是「先建可测量基线，再调公式」。此脚本就是那条基线：
 *   · 它不猜、不读源码文本，而是用 esbuild 打包真实 store 后**真跑战斗**；
 *   · 每条门禁对应报告 §4.2.3 的一条风险，退出码非 0 即视为平衡回归失败。
 *
 * 门禁（硬）：
 *   G1 全部静态卡都能产出战力快照（无 null、无 unknown 字段）
 *   G2 `NO_ATTACK_SPELL` 数 = 0 —— 任何 NPC 都不该只能靠兜底强攻出手
 *   G3 辅助技「空转率」= 0 —— 敌方施展护盾/治疗后必须真产生状态变化（此前只写一行日志）
 *   G4 同境战斗不存在「一回合秒杀玩家」——敌方单次最高伤害 < 玩家最大生机
 *   G5 无有效攻击技者的兜底伤害 ≤ 同境有技者 —— 兜底不得比正规输出更强
 *   G6 紫府以上且有道统者，攻击池必须含其**神通** —— 境界与招式不得再脱节
 *
 * 指标/门禁：同境/跨一境/跨二境的胜负曲线与 TTK；按真实非连续境界序列取前一/前二大境，避免把 level 7 错当作 level 6（凡人）。
 *
 * 运行：node scripts/check-npc-combat-balance.mjs   （退出码 0 = 全通过）
 */
import { build } from 'esbuild';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join, resolve } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const P = (...p) => join(ROOT, ...p).replace(/\\/g, '/');

let pass = 0;
let fail = 0;
function ok(cond, label, extra = '') {
  if (cond) { pass++; console.log(`  ✓ ${label}`); }
  else { fail++; console.log(`  ✗ ${label}${extra ? ` —— ${extra}` : ''}`); }
}

const tmp = mkdtempSync(join(ROOT, '.e2e-tmp-'));
const entry = join(tmp, 'entry.ts');
writeFileSync(entry, `
export { createPinia, setActivePinia } from 'pinia';
export { usePlayerStore } from '${P('src/stores/player.ts')}';
export { useCombatStore } from '${P('src/stores/combat.ts')}';
export { useTimeStore } from '${P('src/stores/time.ts')}';
export { useWorldStore } from '${P('src/stores/world.ts')}';
export { initNPCRuntime, getNPCRuntimes } from '${P('src/engine/npc_ai.ts')}';
export { imageryStrikeMultiplier, IMAGERY_FIRST_STRIKE } from '${P('src/engine/npc_combat.ts')}';
export { npcCombatProfileOf, innateStrikeOf, realmTierIndex, combatPreviewOf, SOFT_REALM_PRESSURE, REALM_PRESSURE_JITTER, pressureMeleeMultiplier } from '${P('src/engine/npc_combat.ts')}';
export { getNPC, NPCS } from '${P('src/data/npcs.ts')}';
export { realmOf } from '${P('src/data/realms.ts')}';
export { getShentongsByDao } from '${P('src/data/shentong.ts')}';
`, 'utf-8');

const outfile = join(tmp, 'bundle.mjs');
await build({
  entryPoints: [entry],
  bundle: true,
  format: 'esm',
  platform: 'node',
  outfile,
  logLevel: 'silent',
  absWorkingDir: ROOT,
  nodePaths: [join(ROOT, 'node_modules')],
  define: { 'import.meta.env': '{}' },
  banner: {
    js: [
      'globalThis.window = globalThis.window || {};',
      'globalThis.localStorage = globalThis.localStorage || { getItem: () => null, setItem() {}, removeItem() {} };',
    ].join('\n'),
  },
});

const mod = await import(pathToFileURL(outfile).href);
mod.setActivePinia(mod.createPinia());

const player = mod.usePlayerStore();
const combat = mod.useCombatStore();
const time = mod.useTimeStore();

mod.initNPCRuntime();
player.initPlayer('李玄真', 'lijia', 2, 2);
player.openLingQiao(true);

console.log('\n===== NPC 战力基线（真实跑战斗） =====\n');

/** 给玩家配一套与该境界相称的招式（避免用「空手玩家」得出失真的曲线） */
function equipPlayer(realm) {
  // V3.25（1.5）：**每局重置伤势**——伤势会降战斗 HP 上限（受伤→更易再伤→雪崩），
  //   若 420 次采样复用同一带伤身体，跨一境胜率会从 ~20% 崩到 0%（实测），
  //   于是门禁测到的是"伤势连锁"而非"境界压制"。伤势本身由 check:auto [24] 段单独把守。
  player.injury = undefined;
  player.realm = realm;
  player.spells = realm >= 7 ? ['jinguang', 'yuehua_jian'] : realm >= 1 ? ['jinguang'] : [];
  player.shentong = [];
  player.equipment = { weapon: realm >= 7 ? 'yuehua' : realm >= 1 ? 'qingfeng' : undefined };
}

// ================= G1 快照覆盖 =================
console.log('[G1] 全部静态卡可产出战力快照');
const ids = mod.NPCS.map(n => n.id);
const profiles = ids.map(id => ({ id, p: mod.npcCombatProfileOf(id) }));
const missing = profiles.filter(x => !x.p).map(x => x.id);
ok(missing.length === 0, `26 张卡全部可快照（${ids.length} 张）`, missing.join(', '));
const badShape = profiles.filter(x => x.p && (!Array.isArray(x.p.attacks) || typeof x.p.expectedDamage !== 'number' || typeof x.p.hp !== 'number'));
ok(badShape.length === 0, '快照字段完整（attacks/expectedDamage/hp）', badShape.map(x => x.id).join(', '));

// ================= G2 敌对 NPC 必有攻击技 =================
console.log('\n[G2] 敌对/妖兽 NPC 必须有可用攻击技');
const enemies = profiles.filter(x => {
  const n = mod.getNPC(x.id);
  return n.stance === 'enemy' || n.gen === '妖兽';
});
const enemyNoAttack = enemies.filter(x => !x.p.hasValidAttack).map(x => x.id);
ok(enemyNoAttack.length === 0, `敌对/妖兽 ${enemies.length} 张全部有攻击技`, enemyNoAttack.join(', '));
// 非战斗 NPC（凡人、纯辅助型散修）允许走本命兜底，但必须在快照里显式标记，不得静默
const civilianFallback = profiles.filter(x => !x.p.hasValidAttack).map(x => x.id);
console.log(`  · 参考指标：走本命兜底者 ${civilianFallback.length} 张（${civilianFallback.join(', ') || '无'}）——凡人/纯辅助型，均已在快照打 NO_ATTACK_SPELL 标记`);

// 同时记录「高境却只有低阶术法」——V3.11 已并入神通，此信号应当大幅减少
const undertiered = profiles.filter(x => x.p.warnings.includes('UNDERTIERED_SPELLS')).map(x => x.id);
console.log(`  · 参考指标：境界与招式脱节（UNDERTIERED_SPELLS）= ${undertiered.length} 张${undertiered.length ? `（${undertiered.join(', ')}）` : ''}`);

// ================= G6 高境并入神通 =================
console.log('\n[G6] 紫府以上且道统有神通数据者，攻击池须含神通');
const noDataDaos = new Set();
const highRealm = profiles.filter(x => {
  const p = x.p;
  const dao = mod.getNPC(x.id)?.dao;
  if (p.realm < 9 || !dao) return false;
  const has = mod.getShentongsByDao(dao).length > 0;
  if (!has) noDataDaos.add(`${dao}（${mod.getNPC(x.id).name}）`);
  return has;
});
const noShentongAttack = highRealm.filter(x => !x.p.attacks.some(a => a.kind === 'shentong')).map(x => x.id);
ok(noShentongAttack.length === 0,
  `紫府以上 ${highRealm.length} 张卡的攻击池均含神通（境界与招式不再脱节）`, noShentongAttack.join(', '));
if (noDataDaos.size > 0) {
  console.log(`  · 数据缺口（非遗漏，属神通表未覆盖的道统）：${[...noDataDaos].join('、')} —— 已登记待补`);
}

// ================= G3 辅助技空转率 =================
console.log('\n[G3] 辅助技空转率必须为 0（施展即生效）');
const supportUsers = profiles.filter(x => x.p.supports.length > 0);
let supportCasts = 0;
let supportNoEffect = 0;
for (const { id } of supportUsers) {
  equipPlayer(mod.getNPC(id).realm);
  for (let round = 0; round < 40; round++) {
    combat.startCombat(id, { mode: 'hostile' });
    // 把敌方打到七成血以下，促使它择机开护盾/治疗
    combat.enemyHp = Math.floor(combat.enemyMaxHp * 0.5);
    const beforeShield = combat.enemyShield || 0;
    const beforeHp = combat.enemyHp;
    const logLen = combat.log.length;
    combat.enemyTurn();
    const newLines = combat.log.slice(logLen).join(' ');
    // 注意：身/命类神通同时是攻击技，只有出现「护持/回复」字样才算真的施展了辅助效果
    const castSupport = /身周护持|生机回复/.test(newLines);
    if (castSupport) {
      supportCasts++;
      const changed = (combat.enemyShield || 0) > beforeShield || combat.enemyHp > beforeHp;
      if (!changed) supportNoEffect++;
    }
    combat.endCombat();
  }
}
ok(supportCasts > 0, `样本中确实施展了辅助技（${supportCasts} 次）`);
ok(supportNoEffect === 0, `辅助技空转率 = 0（${supportCasts} 次全部产生状态变化）`, `空转 ${supportNoEffect} 次`);

// ================= G4 同境不得一回合秒杀 =================
console.log('\n[G4] 同境战斗不存在「一回合秒杀玩家」');
const oneShot = [];
const overkillRows = [];
for (const { id, p } of profiles) {
  equipPlayer(p.realm);
  combat.startCombat(id, { mode: 'hostile' });
  const playerMax = combat.playerMaxHp;
  // 连打 60 次单回合，取敌方单次最高伤害
  let worst = 0;
  for (let i = 0; i < 60; i++) {
    combat.startCombat(id, { mode: 'hostile' });
    const hpBefore = combat.playerHp;
    combat.enemyTurn();
    worst = Math.max(worst, hpBefore - combat.playerHp);
  }
  combat.endCombat();
  overkillRows.push({ id, realm: p.realm, worst, playerMax });
  if (worst >= playerMax) oneShot.push(`${id}(${worst}≥${playerMax})`);
}
ok(oneShot.length === 0, '没有任何 NPC 能一回合打空玩家生机', oneShot.join(', '));

// ================= G5 兜底弱于任何正规招式 =================
console.log('\n[G5] 无技者的本命兜底必须弱于同境任何正规招式');
let fallbackViolation = [];
for (const realm of [0, 1, 7, 8, 9, 10, 11]) {
  const r = mod.realmOf(realm);
  const fallbackTotal = mod.innateStrikeOf(realm) + Math.floor(r.power * 0.3);
  const sameRealm = profiles.filter(x => x.p.realm === realm && x.p.hasValidAttack);
  if (sameRealm.length === 0) continue;
  const minAttack = Math.min(...sameRealm.map(x => x.p.attacks[0].power + Math.floor(r.power * 0.3)));
  if (fallbackTotal >= minAttack) fallbackViolation.push(`realm${realm}: 兜底${fallbackTotal} ≥ 正规最低${minAttack}`);
}
ok(fallbackViolation.length === 0, '各境界兜底伤害严格低于同境正规招式', fallbackViolation.join('; '));

// ================= G7 压制表自洽与单调 =================
console.log('\n[G7] 境界压制表自洽：taken[g] === dealt[-g]，且难度随境界差单调递增');
const T = mod.SOFT_REALM_PRESSURE;
const asym = [];
for (const g of [-4, -3, -2, -1, 0, 1, 2, 3, 4]) {
  if (T[g].taken !== T[-g].dealt) asym.push(`g=${g}: taken ${T[g].taken} ≠ dealt[${-g}] ${T[-g].dealt}`);
}
ok(asym.length === 0, 'taken[g] === dealt[-g]（无双语义分叉）', asym.join('; '));
// 低境补偿：差距越大，拿到的补偿越大。按 [-1,-2,-3,-4] 读序须**严格递增**
const lowerSide = [-1, -2, -3, -4].map(g => T[g].dealt);
const lowerMonotone = lowerSide.every((v, i) => i === 0 || v > lowerSide[i - 1]);
ok(lowerMonotone, `低境补偿随差距递增（dealt[-1] ${lowerSide.join(' < ')}）`);
// 高境收束：差距越大，输出被压得越狠。按 [1,2,3,4] 读序须**严格递减**
const upperSide = [1, 2, 3, 4].map(g => T[g].dealt);
const upperMonotone = upperSide.every((v, i) => i === 0 || v < upperSide[i - 1]);
ok(upperMonotone, `高境收束随差距递减（dealt[1] ${upperSide.join(' > ')}）`);
ok(T[0].dealt === 1 && T[0].taken === 1, '同境无修正（dealt = taken = 1）');
ok(mod.REALM_PRESSURE_JITTER > 0 && mod.REALM_PRESSURE_JITTER <= 0.2,
  `斗法起伏常量存在且有界（±${(mod.REALM_PRESSURE_JITTER * 100).toFixed(0)}%）`);
// 拳脚口径不变式：**无气机者（凡人 power = 0）一律不获补偿**——「凡人徒手压练气」的防回归
const meleeViolation = [];
for (const [attacker, defender] of [[0, 9], [0, 8], [0, 7], [0, 1]]) {
  const v = mod.pressureMeleeMultiplier(attacker, defender, 0.5);
  if (v > 1 + 1e-9) meleeViolation.push(`凡人→realm ${defender} ⇒ ${v.toFixed(2)}`);
}
ok(meleeViolation.length === 0, '拳脚口径：凡人（无气机）一律不获补偿', meleeViolation.join('; '));
// 修士之间：低境须获补偿（否则跨一境窗口归零），高境须受收束
ok(mod.pressureMeleeMultiplier(7, 8, 0.5) > 1, '拳脚口径：修士低境获补偿（跨一境不失周旋之力）');
const meleeUpperOk = [[9, 0], [8, 7], [9, 8]].every(([a, d]) => mod.pressureMeleeMultiplier(a, d, 0.5) < 1);
ok(meleeUpperOk, '拳脚口径：高境一侧仍受收束（倍率 < 1）');
ok(mod.pressureMeleeMultiplier(9, 8, 0.5) < 1 && mod.pressureMeleeMultiplier(0, 9, 0.5) <= 1,
  '拳脚口径：凡人挑战高境必被压制（无补偿可依）');

// ================= 软指标：胜负曲线与 TTK =================
// 样本量取 60：跨境胜率是**阈值敏感**的（同表在 dealt[-1] 由 1.40→1.45 时会整体翻转），
// 30 样本的粒度 3.3% 不足以稳定观测窗口，故加倍以降噪。
const SAMPLES = 60;
console.log(`\n[指标] 战斗曲线（同境 / 跨一境 / 跨二境，各 ${SAMPLES} 次样本）`);
const encounters = ['snake_demon', 'bandit', 'ji_xiushi', 'si_yuanbai', 'chi_wei'];
function winRate(npcId, playerRealm) {
  // V3.20（T9）口径更新：**基准测量须与「意象先手」解耦**。
  //   斗法意象先手 = 战场意象契合己道时首回合 +10%（`imageryStrikeMultiplier`）。
  //   若基准局恰好落在契合场景（默认开局正是望月湖「月华」×太阴），跨一境胜率会被整体抬高
  //   （实测最高 62% > 60% 门禁线），于是"门禁变红但并非平衡变坏"。
  //   ⇒ 基准一律在**无意象**场景测量；意象增益本身由 [意象先手] 段的单测与真跑单独把守。
  mod.useWorldStore().currentScene = '__bench_neutral__';
  let wins = 0, turns = 0, n = 0;
  for (let i = 0; i < SAMPLES; i++) {
    equipPlayer(playerRealm);
    combat.startCombat(npcId, { mode: 'hostile' });
    const r = combat.autoBattle();
    n++;
    turns += r.turns;
    if (r.result === 'win') wins++;
    combat.endCombat();
  }
  return { rate: wins / Math.max(1, n), ttk: turns / Math.max(1, n) };
}
// 解耦断言：基准局的意象加成必须为 0（若未来有人挪动 currentScene，这里会立刻红）
mod.useWorldStore().currentScene = '__bench_neutral__';
equipPlayer(9);
ok(mod.usePlayerStore().diliAt().hits.length === 0,
  '基准测量与意象增益解耦（意象契合局的首回合 +10% 不计入境界压制基线）',
  `hits=${JSON.stringify(mod.usePlayerStore().diliAt().hits)}`);
const rows = [];
const REALM_ORDER = [0, 1, 7, 8, 9, 10, 11, 12, 13, 14];
function lowerRealm(realm, gap) {
  const idx = REALM_ORDER.indexOf(realm);
  return REALM_ORDER[Math.max(0, idx < 0 ? 0 : idx - gap)];
}
for (const id of encounters) {
  const base = mod.npcCombatProfileOf(id).realm;
  const same = winRate(id, base);
  const cross1 = winRate(id, lowerRealm(base, 1));
  const cross2 = winRate(id, lowerRealm(base, 2));
  rows.push({ id, realm: base, same, cross1, cross2 });
  console.log(`  · ${mod.getNPC(id).name}（${base} 境）：同境胜率 ${(same.rate * 100).toFixed(0)}% / 跨一境 ${(cross1.rate * 100).toFixed(0)}% / 跨二境 ${(cross2.rate * 100).toFixed(0)}%；同境 TTK ${same.ttk.toFixed(1)} 回合`);
}
const totalSame = rows.reduce((s, r) => s + r.same.rate, 0) / rows.length;
ok(totalSame > 0, '同境交战玩家并非毫无胜算（胜率 > 0）', `实测 ${(totalSame * 100).toFixed(0)}%`);

/*
 * 跨境口径（GDD-02 / SUP-01）：按**均值**判定，而非单点最大/最小。
 * 理由：单点口径会把「练气挑筑基」这类本就该毫无胜算的对局也当成达标线，
 * 逼着调参去抬高倍率，反而破坏「境界差越大越无望」的单调性。
 * 均值口径问的是「同一张大境界差下，玩家总体上还有没有那几成机会」。
 */
const cross1Rates = rows.filter(r => r.realm >= 7).map(r => r.cross1.rate);
const cross2Rates = rows.filter(r => r.realm >= 8).map(r => r.cross2.rate);
const avg = xs => xs.reduce((s, v) => s + v, 0) / Math.max(1, xs.length);
const avgCross1 = avg(cross1Rates);
const avgCross2 = avg(cross2Rates);
ok(avgCross1 >= 0.05 && avgCross1 <= 0.40,
  '跨一境均值落在 5%~40% 越阶窗口（软墙，非硬闸）', `实测 ${(avgCross1 * 100).toFixed(1)}%`);
ok(avgCross2 > 0 && avgCross2 <= 0.50,
  '跨二境均值保留有限越阶窗口（>0 且≤50%）', `实测 ${(avgCross2 * 100).toFixed(1)}%`);
ok(cross2Rates.some(r => r > 0), '跨二境至少有对局可以取胜（机缘非零）',
  `实测 ${(Math.max(...cross2Rates) * 100).toFixed(0)}%`);
/*
 * 单局上限（防「某个对局反而更容易」的回归）：均值达标还不够——历史上就出现过
 * 单个对局 100%（因拳脚吃到低境补偿而反超），把均值也一起抬上去。这里卡住单局上限，
 * 让「境界差越大越无望」在**每一个**对局上都成立。
 */
ok(Math.max(...cross1Rates) <= 0.60, '跨一境无单局越窗者（单局 ≤60%）',
  `最大 ${(Math.max(...cross1Rates) * 100).toFixed(0)}%`);
ok(Math.max(...cross2Rates) <= 0.60, '跨二境无单局越窗者（单局 ≤60%）',
  `最大 ${(Math.max(...cross2Rates) * 100).toFixed(0)}%`);
for (const id of encounters) {
  const base = mod.npcCombatProfileOf(id).realm;
  const preview = mod.combatPreviewOf(id, lowerRealm(base, 1));
  ok(!!preview && preview.gap === -1, `${id} 战前预览按非连续境界计算一境差`);
}

// 输出「敌方最高单次伤害 / 玩家生机」比，作为压制曲线的原始数据
console.log('\n[指标] 敌方单次最高伤害占玩家生机比例（越低越安全）');
const ratioRows = overkillRows
  .map(r => ({ ...r, ratio: r.worst / r.playerMax }))
  .sort((a, b) => b.ratio - a.ratio)
  .slice(0, 6);
for (const r of ratioRows) {
  console.log(`  · ${mod.getNPC(r.id).name}（${r.realm} 境）：${r.worst}/${r.playerMax} = ${(r.ratio * 100).toFixed(0)}%`);
}
const worstRatio = overkillRows.reduce((m, r) => Math.max(m, r.worst / r.playerMax), 0);
console.log(`  · 全局最高：${(worstRatio * 100).toFixed(0)}%（门禁线 100%）`);

// ===== V3.20（T9）：斗法意象先手（首回合 +10%）=====
console.log('\n[意象先手] 战场意象契合己道 → 首回合 +10%（原著「占尽阵格意象的优势」）');
{
  const M = mod.imageryStrikeMultiplier;
  ok(M(0, 1) === 1, '意象不契合：首回合无加成');
  ok(Math.abs(M(1, 1) - 1.10) < 1e-9, `意象契合：首回合 +10%（实际 ${M(1, 1)}）`);
  ok(Math.abs(M(2, 1) - 1.10) < 1e-9, '契合多个标签不叠加（仍 +10%）');
  ok(M(1, 2) === 1 && M(1, 9) === 1, '仅首回合生效（第 2 回合起无加成）');
  ok(mod.IMAGERY_FIRST_STRIKE === 0.10, '倍率常量唯一口径 IMAGERY_FIRST_STRIKE=0.10');
  // 战斗链路真跑：同条件两场景，首回合伤害应更高（且差异在 10% 量级）
  const p = mod.usePlayerStore();
  const c = mod.useCombatStore();
  const w = mod.useWorldStore();
  // ⚠ 纪律：**不得在 initPlayer 期间固定 Math.random**——其内部是拒绝采样（掷命格/道途），
  //   常量随机永远取不到合法项 ⇒ 死循环。故拆成「准备（真随机）→ 固定随机 → 出手 → 还原」。
  const prepare = (sceneId) => {
    p.initPlayer('李先手', 'lijia', 3, 3);
    // 攻击者境界要够高：敌方防御会先吸收一部分伤害，低境时差值被抹平（12 vs 12 假绿）
    p.realm = 9; p.minor = 0; p.dao = 'taiyin'; p.spells = []; p.shentong = [];
    w.currentScene = sceneId;
    // ⚠ 必须用**同境**对手：对低境敌人有 ×0.3 高境收束，伤害被压到个位数后
    //   取整会把 1.1 倍直接吞掉（实测 8 vs 8 假绿）；同境（realm 9 vs 9）无收束，差值清晰（29 vs 27）
    c.startCombat('xiao_chuting', { spar: true });
  };
  // 伤害含随机起伏（`pressureMeleeMultiplier` 取 roll）：只在出手那一刻固定，
  //   否则两次测量的浮动会掩盖 ±10% 的真实差异（实测出现过 16 vs 16 的假绿）
  const hit = (sceneId) => {
    prepare(sceneId);
    const rndSave = Math.random;
    Math.random = () => 0.5;
    const before = c.enemyHp;
    c.basicAttack();
    const dmg = before - c.enemyHp;
    Math.random = rndSave;
    return dmg;
  };
  const dHome = hit('wangyue_home');   // 月华 → 太阴契合
  const dTang = hit('tangjin_men');    // 无契合
  ok(dHome > dTang, `真跑：契合场景首回合伤害更高（${dHome} > ${dTang}，因敌方防御先吸收，差值大于名义 10%）`);
  ok(dHome - dTang >= 1, `真跑：差值至少 1 点（可被玩家察觉，非舍入噪声）`);
}

function cleanup() {
  try { rmSync(tmp, { recursive: true, force: true }); } catch { /* ignore */ }
}
cleanup();

console.log(`\n===== 结果：通过 ${pass} · 失败 ${fail} =====\n`);
process.exit(fail === 0 ? 0 : 1);
