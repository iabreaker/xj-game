#!/usr/bin/env node
/**
 * check-inventory-actions.mjs — 背包 / 装备 / 丹药「行为」验证（不是源码镜像测试）
 *
 * 背景：V3.8 两项需求——① 修改器支持获取全部丹药与法器；② 背包按类型分类并可在包内使用装备、丹药。
 * 镜像测试（tests/*.mjs）只能证明源码里写了什么，证明不了运行时真的生效：
 * 「点了没扣背包」「换了装备凭空多出一把」「破境丹白嫖成功率」这类缺陷必须真跑 store 才能抓。
 *
 * 本脚本用 esbuild 把 store 打包成 Node 可运行 ESM，然后断言：
 *   1. 数据层：物品去重、丹药/法器全量齐全（修改器「全部发放」的依据）
 *   2. 修改器路径：全量发放真的把每种都塞进背包
 *   3. 服丹：修为增益丹真加修为并扣 1；破境丹/疗伤丹在包内**拒绝消耗**并给明确去向
 *       （V3.17 T7 追加：破槛丹 effect.type='canzi'——非仙槛期拒绝、仙槛期加层、三层封顶、灵地动作接线）
 *   4. 装备：境界校验生效；换装后「囊中 + 手上」总数守恒（无复制、无凭空消失）
 *   5. 卸下回囊
 *   6. 玉简研读：修成神通并扣玉简；已修成则拒绝
 *   7. 仙鉴碎片：靠任务/探索攒的碎片（inventory）也能修裂痕（旧版只认 mirrorFrags 计数 = 永远修不了）
 *   8. 推举仙基：破境丹真的被消耗（旧版只加成功率不扣丹 = 无限白嫖）
 *   9. 战斗中服丹：回生生效、扣丹、敌方照常出手
 *
 * 运行：node scripts/check-inventory-actions.mjs   （退出码 0 = 全通过）
 */
import { build } from 'esbuild';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join, resolve } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');

let pass = 0;
let fail = 0;
function ok(cond, label, extra = '') {
  if (cond) { pass++; console.log(`  ✓ ${label}`); }
  else { fail++; console.log(`  ✗ ${label}${extra ? ` —— ${extra}` : ''}`); }
}

// ---------- 打包 store 到临时 ESM ----------
// 临时目录必须放在工程内，否则解析不到 node_modules（pinia / vue）
const tmp = mkdtempSync(join(ROOT, '.e2e-tmp-'));
const entry = join(tmp, 'entry.ts');
writeFileSync(entry, `
export { createPinia, setActivePinia } from 'pinia';
export { usePlayerStore } from '${join(ROOT, 'src/stores/player.ts').replace(/\\/g, '/')}';
export { useCombatStore } from '${join(ROOT, 'src/stores/combat.ts').replace(/\\/g, '/')}';
export { useTimeStore } from '${join(ROOT, 'src/stores/time.ts').replace(/\\/g, '/')}';
export { initNPCRuntime } from '${join(ROOT, 'src/engine/npc_ai.ts').replace(/\\/g, '/')}';
export { ALL_ITEMS, getItem, getItemName } from '${join(ROOT, 'src/data/items.ts').replace(/\\/g, '/')}';
export { FAQI_FULL, getFaqiFull } from '${join(ROOT, 'src/data/faqi-full.ts').replace(/\\/g, '/')}';
export { SCENE_ACTIONS } from '${join(ROOT, 'src/data/scene_actions.ts').replace(/\\/g, '/')}';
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
mod.initNPCRuntime();

const ALL_ITEMS = mod.ALL_ITEMS;
const getItem = mod.getItem;
const FAQI_FULL = mod.FAQI_FULL;
const getFaqiFull = mod.getFaqiFull;
// V3.17（T7）：灵地参悟动作表（校验「参紫破槛」挂在本道灵地）
const SCENE_ACTIONS = mod.SCENE_ACTIONS;

console.log('\n===== 背包 / 装备 / 丹药 行为验证（真实运行 store） =====\n');

// ---------- 工具 ----------
const uniqItems = (() => {
  const m = new Map();
  for (const i of ALL_ITEMS) if (!m.has(i.id)) m.set(i.id, i);
  return [...m.values()];
})();
const byCat = (cat) => uniqItems.filter(i => i.category === cat);
const bagCount = (id) => (player.inventory.find(i => i.itemId === id)?.count || 0);
const clearBag = () => { player.inventory = []; };
const freshPlayer = () => {
  player.initPlayer('李玄真', 'lijia', 2, 2);
  player.openLingQiao(true);
};

// ---------- [1] 数据层：修改器「全部发放」的依据 ----------
console.log('[1] 物品数据：去重与全量');
const dupIds = ALL_ITEMS.length - uniqItems.length;
ok(dupIds === 0, `物品总表无重复 id（共 ${uniqItems.length} 种）`, `重复 ${dupIds} 个`);
const danItems = byCat('dan');
const faqiItems = byCat('faqi');
// 口径说明：29 = 原著丹药表（gen-danyao 生成）基线；V3.17（T7）起允许追加**游戏设计的**丹药
// （如「破槛丹」= 参紫仙槛破槛，items.ts 手写，非原著明文），故此处断言基线而非精确值。
// 去重由上方 dupIds 断言把守，故放宽为上界安全的下界断言不会掩盖重复问题。
ok(danItems.length >= 29, `丹药齐备（≥ 29 种：原著基线 29 + 游戏设计丹药）`, `实际 ${danItems.length}`);
ok(faqiItems.length >= 67, `法器齐备（≥67 件）`, `实际 ${faqiItems.length}`);
ok(byCat('gongfa').length === 15, '神通玉简齐备（15 种）', `实际 ${byCat('gongfa').length}`);
const catSet = [...new Set(uniqItems.map(i => i.category))].sort();
console.log(`     实际类别：${catSet.join(' / ')}`);

// ---------- [2] 修改器：全量发放 ----------
console.log('\n[2] 修改器全量发放（giveAll 语义：每「种」n 个）');
freshPlayer();
clearBag();
const PACK = 2;
for (const i of danItems) player.addItem(i.id, PACK);
ok(danItems.every(i => bagCount(i.id) === PACK), `全部丹药各发放 ×${PACK}`);
ok(player.inventory.length === danItems.length, `丹药种数吻合（${player.inventory.length}/${danItems.length}）`);
clearBag();
for (const f of FAQI_FULL) player.addItem(f.id, 1);
ok(FAQI_FULL.every(f => bagCount(f.id) === 1), `全部法器各发放 ×1（${FAQI_FULL.length} 件）`);

// ---------- [3] 丹药：包内可服 / 不可服 ----------
console.log('\n[3] 背包服丹：只有修为增益丹可当场服');
freshPlayer();
clearBag();
const speedDan = danItems.find(i => i.effect?.type === 'cult_speed');
const brkDan = danItems.find(i => i.effect?.type === 'breakthrough' && i.id === 'suiyuan');
const healDan = danItems.find(i => i.effect?.type === 'heal');
player.addItem(speedDan.id, 1);
const xwBefore = player.xw;
const minorBefore = player.minor;
const rSpeed = player.useDan(speedDan.id);
const xwGain = Math.floor(50 * speedDan.effect.value);
ok(rSpeed.ok === true, `服${speedDan.name}：成功`, rSpeed.msg);
// V3.22（A1-1）口径修正：修为入账后会走**小境自动推进**的唯一出口（用户意见 1.11），
//   因此「服丹所得」有两种合法表现：① xw 增加；② 修为刚好够破，小境推进后 xw 归零。
//   断言改判「修为确实到账」——二者必居其一，否则就是"服了丹没反应"（这才是本断言的本意）。
ok(
  player.xw === xwBefore + xwGain || player.minor > minorBefore,
  `修为 +${xwGain} 已到账（xw 增加，或小境推进后归零）`,
  `${xwBefore} → ${player.xw}，小境 ${minorBefore} → ${player.minor}`,
);
ok(bagCount(speedDan.id) === 0, '丹药已扣 1（背包清空）');

player.addItem(brkDan.id, 1);
const rBrk = player.useDan(brkDan.id);
ok(rBrk.ok === false && bagCount(brkDan.id) === 1, `破境丹（${brkDan.name}）在包内拒绝消耗`, rBrk.msg);
ok(/修炼/.test(rBrk.msg), '破境丹给出明确去向（修炼页突破时消耗）', rBrk.msg);

player.addItem(healDan.id, 1);
const rHeal = player.useDan(healDan.id);
ok(rHeal.ok === false && bagCount(healDan.id) === 1, `疗伤丹（${healDan.name}）在包内拒绝消耗`, rHeal.msg);
ok(/战斗/.test(rHeal.msg), '疗伤丹给出明确去向（战斗中服用）', rHeal.msg);

// V3.17（T7）：参紫破槛丹（effect.type='canzi'）——非仙槛期拒绝消耗并说明条件（配而用防线）
const canziDan = danItems.find(i => i.effect?.type === 'canzi');
if (canziDan) {
  freshPlayer();
  clearBag();
  player.addItem(canziDan.id, 1);
  const rOut = player.useDan(canziDan.id);
  ok(rOut.ok === false && bagCount(canziDan.id) === 1, `破槛丹（${canziDan.name}）在非仙槛期拒绝消耗`, rOut.msg);
  ok(/参紫|仙槛/.test(rOut.msg), '破槛丹给出明确条件（紫府参紫仙槛期服用）', rOut.msg);
  // 仙槛期：真加破槛层数并扣丹；三层后拒绝再服（先清掉上一段"非仙槛期"留下的那枚）
  clearBag();
  player.realm = 9; player.minor = 2; player.canziEase = 0;
  const before = player.xw;
  for (let i = 1; i <= 3; i++) {
    player.addItem(canziDan.id, 1);
    const r = player.useDan(canziDan.id);
    ok(r.ok === true && (player.canziEase ?? 0) === i, `破槛丹第 ${i} 次服用 → 破槛 ${i}/3`, `${r.msg}`);
  }
  ok((player.canziEase ?? 0) === 3 && player.spendAp(0) !== undefined, '破槛层数封顶 3 层', `${player.canziEase}`);
  player.addItem(canziDan.id, 1);
  const rCap = player.useDan(canziDan.id);
  ok(rCap.ok === false && bagCount(canziDan.id) === 1, '三层后再服破槛丹被拒绝（不浪费丹药）', `${rCap.msg}｜余丹 ${bagCount(canziDan.id)}`);
  player.realm = 1; player.minor = 0; player.canziEase = 0;
  void before;
}

// V3.17（T7）：灵地参悟（scene action reward.type='canzi'）必须挂在本道灵地上且真能破槛
{
  const acts = SCENE_ACTIONS['yuehua_yuanfu'] || [];
  const wu = acts.find(a => a.id === 'canzi_wu');
  ok(!!wu && wu.dao === 'taiyin', '月华元府挂有本道（太阴）参悟升阳府动作',
    wu ? `dao=${wu.dao}` : '未找到 canzi_wu');
  ok(!!wu && wu.rewards.some(r => r.type === 'canzi'), '参悟动作产出 canzi 破槛奖励');
}

// ---------- [4] 装备：境界校验 + 换装守恒 ----------
console.log('\n[4] 法器装备：境界校验与换装守恒');
freshPlayer();   // realm = 1 胎息
clearBag();
const lowTier = [...FAQI_FULL].filter(f => f.realmReq <= player.realm).sort((a, b) => a.tier - b.tier);
const highTier = [...FAQI_FULL].sort((a, b) => b.realmReq - a.realmReq)[0];
ok(lowTier.length > 0, `胎息可用法器存在（${lowTier.length} 件）`);
const A = lowTier[0];
const B = lowTier[lowTier.length - 1];   // 另一件同境界可用法器

player.addItem(A.id, 1);
const rEqA = player.equipFaqi(A.id);
ok(rEqA.ok === true, `装备 ${A.name} 成功`, rEqA.msg);
ok(player.equipment.weapon === A.id, '兵器槽已更新');
ok(bagCount(A.id) === 0, '装备后背包扣除（不再是「背包里也有、手上也有」）');

player.addItem(B.id, 1);
const rEqB = player.equipFaqi(B.id);
ok(rEqB.ok === true, `换装 ${B.name} 成功`, rEqB.msg);
ok(bagCount(A.id) === 1, '旧兵器回到背包（+1）');
ok(bagCount(B.id) === 0, '新兵器从背包扣出（−1）');
const held = bagCount(A.id) + bagCount(B.id) + (player.equipment.weapon === A.id ? 1 : 0) + (player.equipment.weapon === B.id ? 1 : 0);
ok(held === 2, '「囊中 + 手上」总数守恒 = 2（无复制）', `实际 ${held}`);

console.log('\n[5] 境界未足：强行佩用应被否决且不扣背包');
player.addItem(highTier.id, 1);
const rHigh = player.equipFaqi(highTier.id);
ok(rHigh.ok === false, `${highTier.name}（需 ${highTier.realmReq} 境）被拒`, rHigh.msg);
ok(bagCount(highTier.id) === 1 && player.equipment.weapon === B.id, '被拒后背包与兵器槽均未变动');
const rForce = player.equipFaqi(highTier.id, { ignoreRealm: true });
ok(rForce.ok === true, '修改器指定 ignoreRealm 时可强行装备（调试通路）', rForce.msg);

console.log('\n[6] 卸下：回到背包');
const unequippedId = player.equipment.weapon;
const rUn = player.unequipFaqi('weapon');
ok(rUn.ok === true && player.equipment.weapon === undefined, '兵器槽已空', rUn.msg);
ok(bagCount(unequippedId) === 1, `${unequippedId} 回到背包`);
ok(player.unequipFaqi('armor').ok === false, '空护甲槽卸下时给出反馈而非静默');

// ---------- [7] 玉简研读 ----------
console.log('\n[7] 神通玉简：研读修成神通并扣玉简');
freshPlayer();
clearBag();
const jade = byCat('gongfa')[0];
player.addItem(jade.id, 1);
const stBefore = player.shentong.length;
const rRead = player.readShentongJade(jade.id);
ok(rRead.ok === true, `研读 ${jade.name} 成功`, rRead.msg);
ok(player.shentong.length === stBefore + 1, '修成一道神通', `${stBefore} → ${player.shentong.length}`);
ok(bagCount(jade.id) === 0, '玉简已消耗');
player.addItem(jade.id, 1);
const rRead2 = player.readShentongJade(jade.id);
ok(rRead2.ok === false && bagCount(jade.id) === 1, '已修成者重复研读被拒且不折损玉简', rRead2.msg);

// ---------- [8] 仙鉴碎片（V3.8 bugfix 回归） ----------
console.log('\n[8] 仙鉴碎片：任务/探索攒的碎片（背包路径）也能修裂痕');
freshPlayer();
clearBag();
player.mirrorFrags = 0;      // 计数为 0 —— 旧实现下永远修不了
player.mirrorCracks = 0;
player.addItem('xuanjian_frag', 2);
const rFix = player.repairMirror();
ok(rFix.ok === true, '以囊中碎片修复成功', rFix.msg);
ok(player.mirrorCracks === 1, '裂痕 +1', `实际 ${player.mirrorCracks}`);
ok(bagCount('xuanjian_frag') === 1, '碎片 −1');
player.mirrorFrags = 1;      // 旧档/修改器留下的计数路径仍可用
player.inventory = player.inventory.filter(i => i.itemId !== 'xuanjian_frag');
const rFix2 = player.repairMirror();
ok(rFix2.ok === true && player.mirrorFrags === 0, '旧计数路径（mirrorFrags）仍可修复', rFix2.msg);
ok(player.repairMirror().ok === false, '无碎片时给出反馈而非静默');

// ---------- [9] 推举仙基：破境丹必须被消耗 ----------
console.log('\n[9] 推举仙基：破境丹随推举同化（旧版只加成功率不扣丹）');
freshPlayer();
clearBag();
player.realm = 8;
player.minor = 3;
player.xw = 999;
player.zifuLingwu = true;
player.tuiju = false;
const brkPills = danItems.filter(i => i.effect?.type === 'breakthrough').slice(0, 3);
brkPills.forEach(p => player.addItem(p.id, 2));
const totalBefore = brkPills.reduce((a, p) => a + bagCount(p.id), 0);
ok(totalBefore === 6, '背包内破境丹共 6 枚', `实际 ${totalBefore}`);
player.doTuiJu(3);
const totalAfter = brkPills.reduce((a, p) => a + bagCount(p.id), 0);
ok(totalBefore - totalAfter === 3, '推举消耗 3 枚破境丹（成与不成皆化）', `${totalBefore} → ${totalAfter}`);

// ---------- [10] 战斗中服丹 ----------
console.log('\n[10] 战斗中服丹：回生生效、扣丹、敌方照常出手');
freshPlayer();
clearBag();
player.addItem(healDan.id, 2);
combat.startCombat('snake_demon');
ok(combat.inCombat === true, '战斗已开始');
combat.playerHp = Math.max(1, Math.floor(combat.playerMaxHp * 0.2));   // 打成残血
const hpBefore = combat.playerHp;
const turnBefore = combat.turn;
const healed = combat.useDanInCombat(healDan.id);
ok(healed > 0, `服丹回生 ${healed} 点`, `hp ${hpBefore}/${combat.playerMaxHp}`);
// 注意：useDanInCombat 内部已让敌方出手，故此刻的 playerHp 可能更低；回生量须按「封顶前的上限」核算
ok(healed === Math.min(combat.playerMaxHp - hpBefore, healDan.effect.value),
  '回生量按丹药数值结算（生机上限封顶）', `实际回生 ${healed}`);
ok(bagCount(healDan.id) === 1, '丹药已扣 1');
ok(combat.turn > turnBefore || combat.playerHp < hpBefore + healed, '服丹让出一次行动（敌方照常出手）',
  `turn ${turnBefore} → ${combat.turn}`);
ok(combat.useDanInCombat(speedDan.id) === -1, '非疗伤丹在战斗中不可服（返回 -1，不消耗）');
ok(bagCount(speedDan.id) === 0, '非疗伤丹未被误扣');
combat.endCombat();

// ---------- [11] 统一入口 useBagItem ----------
console.log('\n[11] 统一入口 useBagItem：按类别分派，绝不静默');
freshPlayer();
clearBag();
player.addItem(speedDan.id, 1);
ok(player.useBagItem(speedDan.id).ok === true, '丹药 → 走 useDan（成功）');
player.addItem('luweijing', 1);
const rMat = player.useBagItem('luweijing');
ok(rMat.ok === false && /材料|芦苇|编织/.test(rMat.msg) && bagCount('luweijing') === 1,
  '材料类：说明用途、不消耗、不静默', rMat.msg);
const rGhost = player.useBagItem('not_exist_id');
ok(rGhost.ok === false && rGhost.msg.length > 0, '不存在的物品也有反馈', rGhost.msg);

// ---------- 收尾 ----------
function cleanup() {
  try { rmSync(tmp, { recursive: true, force: true }); } catch { /* ignore */ }
}
cleanup();

console.log(`\n===== 结果：通过 ${pass} · 失败 ${fail} =====\n`);
process.exit(fail === 0 ? 0 : 1);
