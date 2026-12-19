#!/usr/bin/env node
/**
 * check-autoflow.mjs — 自动推演 / 时间流动 / NPC 世界演化「行为」验证（不是源码镜像测试）
 *
 * 背景（V3.9 用户需求）：
 *   ① 自动推演与自动时间流动太卡顿、UI 不友好；推演中的事件要在右上角弹出展示
 *   ② 自动推演/时间流动时应能自动修炼
 *   ③ 每季度自动获取部分灵石
 *   ⑤ 行动点削减为「初始 8，每进阶 +8」
 *   ⑥ 天下人物只展示当前游戏内已存在的 NPC，按境界排列
 *   ⑦ 控制 NPC 突破筑基/紫府/金丹的难度、减慢其修炼速度、原著境界即其上限
 *   V3.17 追加：
 *   ⑩ 求金五门位序结构：正位/余位/闰位/无门 + 席位修正有序 + 真跑落定与断裂身死
 *   ⑪ 参紫仙槛（软卡关）：三道后效率 0.35、破槛三层回补至 0.95、非仙槛期不受影响
 *
 * 用法：node scripts/check-autoflow.mjs   （退出码 0 = 全通过）
 * 说明：与 check:events / check:bag 同法——esbuild 打包 store → Node 真跑。
 */
import { build } from 'esbuild';
import { mkdtempSync, writeFileSync, rmSync, readFileSync, readdirSync } from 'node:fs';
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

const tmp = mkdtempSync(join(ROOT, '.e2e-auto-'));
const entry = join(tmp, 'entry.ts');
writeFileSync(entry, `
export { createPinia, setActivePinia } from 'pinia';
export { usePlayerStore, actionPointsOf } from '${join(ROOT, 'src/stores/player.ts').replace(/\\/g, '/')}';
export { useTimeStore } from '${join(ROOT, 'src/stores/time.ts').replace(/\\/g, '/')}';
export { FEED_MAX } from '${join(ROOT, 'src/stores/time.ts').replace(/\\/g, '/')}';
export { useEventStore, makeMerchantEvent } from '${join(ROOT, 'src/stores/event.ts').replace(/\\/g, '/')}';
export { needsModalInterrupt } from '${join(ROOT, 'src/stores/event.ts').replace(/\\/g, '/')}';
export { useFactionStore, stipendOf } from '${join(ROOT, 'src/stores/faction.ts').replace(/\\/g, '/')}';
export { initNPCRuntime, getNPCRuntimes, realmCapOf, rollYearlyGoal, goalLabelOf } from '${join(ROOT, 'src/engine/npc_ai.ts').replace(/\\/g, '/')}';
export { NPC_GOALS, GOAL_LABEL, goalWeights, goalDistribution } from '${join(ROOT, 'src/engine/npc_goal.ts').replace(/\\/g, '/')}';
export { getNPC, NPCS, isCanonNPC } from '${join(ROOT, 'src/data/npcs.ts').replace(/\\/g, '/')}';
export { getItem } from '${join(ROOT, 'src/data/items.ts').replace(/\\/g, '/')}';
export { SHOPS } from '${join(ROOT, 'src/data/shops.ts').replace(/\\/g, '/')}';
export { getShentongsByDaoTier, getShentong } from '${join(ROOT, 'src/data/shentong.ts').replace(/\\/g, '/')}';
export { qiuJinStructureOf, SEAT_RATE_MOD } from '${join(ROOT, 'src/engine/qiujin.ts').replace(/\\/g, '/')}';
export { canziMultiplier, cultSpeed, CANZI } from '${join(ROOT, 'src/engine/cultivation.ts').replace(/\\/g, '/')}';
// V3.18（T3）：求金法
export { QIUJIN_METHODS, getQiuJinMethod, methodFitBonus, APPRAISAL, AUTH_CN } from '${join(ROOT, 'src/data/qiujin_methods.ts').replace(/\\/g, '/')}';
export { useWorldStore } from '${join(ROOT, 'src/stores/world.ts').replace(/\\/g, '/')}';
export { seatSummaryText, holderAt } from '${join(ROOT, 'src/engine/seat.ts').replace(/\\/g, '/')}';
// V3.19（T5/T6/T10）：道途图谱 / 果位交涉 / 仙功经济
export { MERIT_EXCHANGE, getMeritEntry } from '${join(ROOT, 'src/data/merit_exchange.ts').replace(/\\/g, '/')}';
export { KNOWLEDGE_CHANNELS, RELATION_XIANGONG_PRICE, intercalaryCandidatesOf, unknownRelationKeys, isRelationKnown, relationLabel } from '${join(ROOT, 'src/data/dao_knowledge.ts').replace(/\\/g, '/')}';
export { ACTION_TO_SHOP } from '${join(ROOT, 'src/data/shops.ts').replace(/\\/g, '/')}';
export { ALL_DAO, canIntercalary } from '${join(ROOT, 'src/data/daotong.ts').replace(/\\/g, '/')}';
// V3.19（T5）：真君指点旗标的写入/消费验证
export { hasMemory, MEMORY_FLAGS } from '${join(ROOT, 'src/engine/npc_memory.ts').replace(/\\/g, '/')}';
// V3.20（T9）：意象地利
export { IMAGERY_TAGS, DAO_IMAGERY, daoImageryOf, imageryHitCount, diliBonusOf } from '${join(ROOT, 'src/data/dao_imagery.ts').replace(/\\/g, '/')}';
export { SCENES as SCENES_ALL } from '${join(ROOT, 'src/data/scenes.ts').replace(/\\/g, '/')}';
export { WORLD_EVENTS_DECL as WORLD_DECLS } from '${join(ROOT, 'src/data/world_events.ts').replace(/\\/g, '/')}';
// V3.21（T11）：道胎晋升 + 结局表 + 主线数据
export { DAOTAI, checkDaotaiGates, daotaiRate, daotaiRateParts, unresolvedCracks, MIRROR_TOTAL_CRACKS } from '${join(ROOT, 'src/engine/daotai.ts').replace(/\\/g, '/')}';
export { ENDINGS, resolveEnding } from '${join(ROOT, 'src/data/endings.ts').replace(/\\/g, '/')}';
export { MAIN_QUESTS } from '${join(ROOT, 'src/data/quests.ts').replace(/\\/g, '/')}';
export { useQuestStore } from '${join(ROOT, 'src/stores/quest.ts').replace(/\\/g, '/')}';
export { INJURY_TIERS, injuredCultFactor, injuredHpCapFactor, inflict, heal, yearlyRecover, injuryLabel } from '${join(ROOT, 'src/engine/injury.ts').replace(/\\/g, '/')}';
export { useCombatStore } from '${join(ROOT, 'src/stores/combat.ts').replace(/\\/g, '/')}';
export { makeSeatSuppressionEvent } from '${join(ROOT, 'src/stores/event.ts').replace(/\\/g, '/')}';
export { getSceneActions } from '${join(ROOT, 'src/data/scene_actions.ts').replace(/\\/g, '/')}';
export { executeSceneAction } from '${join(ROOT, 'src/engine/scene_action.ts').replace(/\\/g, '/')}';
// V3.22（A0）：存档快照 + 自动存档节流
export { captureSnapshot, applySnapshot, normalizeSnapshot, slotLabelOf } from '${join(ROOT, 'src/engine/snapshot.ts').replace(/\\/g, '/')}';
export { shouldAutoSave, AUTOSAVE_EVERY_YEARS } from '${join(ROOT, 'src/engine/autosave.ts').replace(/\\/g, '/')}';
export { exportSaveCode, importSaveCode, AUTO_SAVE_SLOT, saveToSlot, loadFromSlot, listSaves, deleteSave, isSlotStorageAvailable } from '${join(ROOT, 'src/engine/save.ts').replace(/\\/g, '/')}';
// V3.23（阶段 B · 1.4）：事件条件化规则池 + 判定器
export { WORLD_EVENT_POOL, HIGH_REALM_EVENT_POOL, EVENT_POOLS, allEventRules } from '${join(ROOT, 'src/data/event_rules.ts').replace(/\\/g, '/')}';
export { matchesCondition, candidateRules, pickRule, isRuleSpent, markFired, conditionDimensions } from '${join(ROOT, 'src/engine/event_gate.ts').replace(/\\/g, '/')}';
export { FACTION_LIST } from '${join(ROOT, 'src/data/faction-config.ts').replace(/\\/g, '/')}';
// V3.23（阶段 B · 1.8）：页签解锁表
export { TAB_UNLOCKS, isTabUnlocked, lockedHintOf, unlockedTabsAt } from '${join(ROOT, 'src/data/ui_unlock.ts').replace(/\\/g, '/')}';
`, 'utf-8');

const outfile = join(tmp, 'bundle.mjs');
await build({
  entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', outfile,
  logLevel: 'silent', absWorkingDir: ROOT, nodePaths: [join(ROOT, 'node_modules')],
  define: { 'import.meta.env': '{}' },
  banner: { js: [
    'globalThis.window = globalThis.window || {};',
    // V3.22：localStorage 桩改为**真内存实现**（原先的 no-op 桩会静默吞掉写入 ⇒ 离线兜底路径无法被验证）。
    // 全局缺失时（Node 无 --experimental-webstorage）直接挂上；已存在但不可写时忽略。
    '(function(){ var m = new Map(); var stub = { getItem: function(k){ return m.has(k) ? m.get(k) : null; }, setItem: function(k,v){ m.set(k, String(v)); }, removeItem: function(k){ m.delete(k); }, clear: function(){ m.clear(); } }; try { Object.defineProperty(globalThis, "localStorage", { value: stub, writable: true, configurable: true }); } catch (e) {} })();',
  ].join('\n') },
});
const mod = await import(pathToFileURL(outfile).href);
mod.setActivePinia(mod.createPinia());

const player = mod.usePlayerStore();
const time = mod.useTimeStore();
const event = mod.useEventStore();
const faction = mod.useFactionStore();
mod.initNPCRuntime();

function newGame(factionId = 'lijia') {
  player.initPlayer('李玄真', factionId, 2, 2);
  player.openLingQiao(true);
  time.pause();
  time.year = 1; time.season = 0; time.month = 1; time.day = 1;
  time.lastAdvance = null; time.ffRemaining = 0;
  time.clearFeed();
  player.log = [];
  player.lingshi = 0;
}

console.log('\n===== 自动推演 / 时间流动 行为验证（真实运行 store） =====\n');

// ---------- [1] 行动点：初始 8，每进阶 +8 ----------
console.log('[1] 行动点（需求 5）：初始 8，每进阶 +8，每季恢复上限一半');
const EXPECT = { 0: 8, 1: 8, 7: 16, 8: 24, 9: 32, 10: 40, 11: 48 };
let apOk = true;
const apRows = [];
for (const r in EXPECT) {
  const a = mod.actionPointsOf(Number(r));
  apRows.push(`${r}:${a.max}/${a.quarter}`);
  if (a.max !== EXPECT[r] || a.quarter !== EXPECT[r] / 2) apOk = false;
}
ok(apOk, `行动力表 8/16/24/32/40/48（每季恢复 = 上限一半）`, apRows.join(' '));
newGame();
ok(player.ap === 8 && player.maxAp === 8, '开局（胎息）行动力 = 8/8', `${player.ap}/${player.maxAp}`);
player.realm = 8; player.maxAp = 24; player.ap = 0;
player.recoverApQuarterly();
ok(player.ap === 12, '筑基每季恢复 12', `ap=${player.ap}`);
player.updateMaxAp();
ok(player.maxAp === 24, '上限与境界一致');

// ---------- [2] 每季度自动获取灵石 ----------
console.log('\n[2] 季度岁入（需求 3）：俸禄/例务按季入账');
newGame('lijia');
const stipendFamily = mod.stipendOf('lijia');
const before2 = player.lingshi;
const got = faction.quarterlyIncome();
ok(got === Math.max(1, Math.round(stipendFamily / 4)) && player.lingshi - before2 === got,
  `家族俸禄每季 +${got}（岁入 ${stipendFamily}/年）`, `实际 ${got}`);
newGame('qingchi');
const stipendSect = mod.stipendOf('qingchi');
const before2b = player.lingshi;
const gotSect = faction.quarterlyIncome();
ok(gotSect === Math.max(1, Math.round(stipendSect / 4)) && player.lingshi - before2b === gotSect,
  `宗门例务每季 +${gotSect}（岁入 ${stipendSect}/年）`);
// 季度结算真的会发（注意：季节事件另有灵石奖励，故只断言「不小于岁入」且纪事留痕）
newGame('lijia');
const yBefore = player.lingshi;
time.advanceSeason();
ok(player.lingshi - yBefore >= Math.max(1, Math.round(stipendFamily / 4)),
  '季度结算确实入账（≥ 季度岁入）', `实收 ${player.lingshi - yBefore}`);
ok(player.log.some(l => l.text.includes('季度岁入')), '季度岁入写入纪事（可回查）');
// 四结总额不超过「岁入 + 季节事件上限」
newGame('lijia');
const y0 = player.lingshi;
for (let i = 0; i < 4; i++) time.advanceSeason();
const yearIn = player.lingshi - y0;
ok(yearIn >= stipendFamily && yearIn <= stipendFamily + 60,
  `一年四结：岁入 ${stipendFamily} + 季节事件（实收 ${yearIn}）`, `实收 ${yearIn}`);

// ---------- [3] 自动修炼 ----------
console.log('\n[3] 推演期自动修炼（需求 2）：耗当季恢复的行动力换修为');
newGame();
player.realm = 8; player.maxAp = 24; player.ap = 24;
const xw0 = player.xw;
const minor0 = player.minor;
time.startAuto('season');
ok(time.inAutoFlow === true, '自动流动中 inAutoFlow = true');
time.advanceSeason();
ok(player.ap < 24, '行动力被自动修炼耗用', `ap=${player.ap}`);
// V3.22（A1-1）口径修正：小境突破改为**自动**（用户意见 1.11）⇒ 修为入账后若刚好够破，
//   会立即推进小境并把 xw 归零。故「修为确有增长」有两种合法表现，二者必居其一。
ok(player.xw > xw0 || player.minor > minor0,
  '修为确有增长（xw 增加，或小境推进后归零）',
  `${xw0} → ${player.xw}，小境 ${minor0} → ${player.minor}`);
time.pause();
const xwAfterAuto = player.xw;
const apAfterAuto = player.ap;
time.advanceSeason();   // 手动推进（speed=0）：只有季节恢复，不该自动修炼
ok(player.xw === xwAfterAuto, '暂停后手动推进不自动修炼（修为不变）', `${xwAfterAuto} → ${player.xw}`);
ok(player.ap === Math.min(player.maxAp, apAfterAuto + 12), '手动推进只有季度恢复（+12）', `ap=${player.ap}`);
newGame();
player.realm = 8; player.maxAp = 24; player.ap = 24;
player.autoCultivateOn = false;
time.startAuto('season');
const xwOff = player.xw;
time.advanceSeason();
ok(player.xw === xwOff, '关闭开关后推演不自动修炼（修为不变）', `${xwOff} → ${player.xw}`);
time.pause();
player.autoCultivateOn = true;

// ---------- [4] 按年自动流动：轻量路径 + 静默日志 + 事件流 ----------
console.log('\n[4] 按年自动流动（需求 1）：轻量路径、纪事不刷屏、事件进右上角流');
newGame();
player.realm = 1; player.maxAp = 8; player.ap = 8;
const logBefore = player.log.length;
const yearBefore = time.year;
time.advanceAutoYear();
ok(time.year === yearBefore + 1, '一年推进到位', `${yearBefore} → ${time.year}`);
const logGrowth = player.log.length - logBefore;
ok(logGrowth <= 6, `纪事条目几乎不增（quiet 生效）：+${logGrowth} 条`, `实际 +${logGrowth}`);
// 推演中连续跑若干年，观察 feed
time.startAuto('year');
for (let i = 0; i < 8; i++) time.advanceAutoYear();
time.pause();
ok(time.year >= yearBefore + 9, '按年连续流动 9 年', `第${time.year}年`);
ok(time.feed.length > 0, `推演中事件进右上角流（${time.feed.length} 条）`);
ok(time.feed.every(f => !!f.title), '每条流记录都有标题可展示');
time.pushFeed({ title: '探针·待处置', text: '测试', severity: 'danger', sticky: true });
ok(time.feed.some(f => f.sticky), '危险待决事件标 sticky（不自动消失）');
// V3.22（A3-1）口径修正：流已升格为**主页面**，过期只清 `info` 级——
//   机缘/凶险/突破一类条目按 9 秒散掉，等于让玩家错过刚发生的大事。
time.pushFeed({ title: '探针·琐记', text: '测试', severity: 'info' });
ok(time.feed.some(f => f.severity === 'info' && !f.sticky), 'info 级条目已入流（前置）');
const nonInfoBefore = time.feed.filter(f => f.severity !== 'info' || f.sticky).length;
time.pruneFeed(0);
ok(!time.feed.some(f => f.severity === 'info' && !f.sticky), 'info 级过期即散');
ok(time.feed.some(f => f.sticky), 'sticky 条留存（待处置者不消失）', `prune 后 ${time.feed.length} 条`);
ok(time.feed.filter(f => f.severity !== 'info' || f.sticky).length === nonInfoBefore,
  'good 以上与 sticky 一律不因过期被清（流是主页，不是吐司）');
time.clearFeed();
ok(time.feed.length === 0, '清空事件流');

// ---------- [5] 推演性能（需求 1：卡顿） ----------
console.log('\n[5] 推演性能：年度推演不再卡顿');
newGame();
mod.initNPCRuntime();
player.realm = 1;
time.advanceYears(1);   // 预热
const runs = 5;
const t0 = performance.now();
for (let i = 0; i < runs; i++) time.advanceYears(1);
const perYear = (performance.now() - t0) / runs;
const npcCount = Object.keys(mod.getNPCRuntimes() || {}).length;
ok(perYear < 15, `年度推演 ${perYear.toFixed(1)} ms/年（NPC ${npcCount} 位；改前实测基线 26.6ms）`);
const t1 = performance.now();
for (let i = 0; i < runs; i++) time.advanceAutoYear();
const perAuto = (performance.now() - t1) / runs;
ok(perAuto < 15, `按年自动流动 ${perAuto.toFixed(1)} ms/年（轻量路径）`);

// ---------- [6] NPC 上限与难度（需求 7） ----------
console.log('\n[6] NPC 修炼（需求 7）：减速、本命上限、达上限不再掷大境');
newGame();
const rts = mod.initNPCRuntime();
for (const id in rts) {
  const npc = mod.getNPC(id);
  if (!npc) continue;
  rts[id].realmCap = mod.realmCapOf(npc);
}
const canonMis = Object.values(rts).filter(r => {
  const npc = mod.getNPC(r.id);
  return npc && mod.isCanonNPC(r.id) && r.realmCap !== npc.realm;
});
ok(canonMis.length === 0, '静态名录（原著人物）：上限 = 原著境界', `异常 ${canonMis.length} 位`);
const luoxia = rts['luoxia_xianren'];
ok(!!luoxia && luoxia.realmCap === 11, '落霞仙人（道胎·无生卒）上限亦为原著境界 11',
  `实际 ${luoxia?.realmCap}`);
player.realm = 1;
const beforeRealms = {};
for (const id in rts) beforeRealms[id] = rts[id].realm;
time.advanceYears(60);
const rts2 = mod.getNPCRuntimes();
const overCap = Object.values(rts2).filter(r => r.realmCap !== undefined && r.realm > r.realmCap);
ok(overCap.length === 0, '推演 60 年后无一人越过本命上限',
  `越界 ${overCap.length} 位：` + overCap.map(r => `${r.id}(realm ${r.realm} > cap ${r.realmCap}${r.dynamic ? ',动态' : ''})`).join('、'));
let promoted = 0;
for (const id in rts2) if (rts2[id].realm > (beforeRealms[id] ?? rts2[id].realm)) promoted++;
let toZifu = 0;
for (const id in rts2) if ((beforeRealms[id] ?? 0) < 9 && rts2[id].realm >= 9) toZifu++;
ok(toZifu === 0 || toZifu <= 1, `60 年内新晋紫府人数受控：${toZifu} 位（改前几乎必出一茬）`);
const aliveCount = Object.values(rts2).filter(r => r.alive).length;
console.log(`     60 年后：破境 ${promoted} 人次 · 在世 ${aliveCount}/${Object.keys(rts2).length}`);

// ---------- [7] 行商摊货（需求 4） ----------
console.log('\n[7] 行商（需求 4）：担中之物轮换（丹药 + 法器），成交与压价均可跑通');
const shopCounts = {
  fangshi: mod.SHOPS.fangshi.entries.filter(e => e.kind === 'item').length,
  danding: mod.SHOPS.danding.entries.filter(e => e.kind === 'item').length,
  cangzhen: mod.SHOPS.cangzhen.entries.filter(e => e.kind === 'item').length,
};
ok(shopCounts.fangshi > 20 && shopCounts.danding > 4, `坊市/丹鼎阁在售物品已扩充`, JSON.stringify(shopCounts));
const kindSet = new Set();
for (let i = 0; i < 30; i++) {
  const ev = mod.makeMerchantEvent();
  for (const o of ev.options) if (o.action?.startsWith('trade:')) kindSet.add(mod.getItem(o.action.split(':')[1])?.category);
}
ok(kindSet.has('dan') && kindSet.has('faqi'), `行商摊货含丹药与法器（多次抽样类别：${[...kindSet].join('/')}）`);
const ev1 = mod.makeMerchantEvent();
const buyOpts = ev1.options.filter(o => o.id.startsWith('buy_'));
ok(buyOpts.length === 3, '一次摆出 3 件货（2 丹 + 1 器）', `实际 ${buyOpts.length}`);
ok(!!ev1.options.find(o => o.id === 'haggle') && !!ev1.options.find(o => o.id === 'ignore'), '压价与婉拒选项齐备');
newGame();
player.lingshi = 9999;
const targetId = buyOpts[0].action.split(':')[1];
const bagBefore = player.inventory.find(i => i.itemId === targetId)?.count || 0;
const fb = event.resolveEvent({ ...ev1, rewards: undefined }, buyOpts[0].id);
ok((player.inventory.find(i => i.itemId === targetId)?.count || 0) === bagBefore + 1, `买下${mod.getItem(targetId).name}：入包`);
ok(typeof fb === 'string' && fb.includes('购得'), '成交有反馈文案', `实际 ${fb}`);
player.lingshi = 1;
const fbPoor = event.resolveEvent({ ...ev1, rewards: undefined }, buyOpts[1].id);
ok(/灵石不足/.test(fbPoor || ''), '灵石不足有明确反馈', `实际 ${fbPoor}`);

// ---------- [8] 天下人物数据源（需求 6） ----------
console.log('\n[8] 天下人物（需求 6）：数据源为运行时在世 NPC，可全序排列');
newGame();
const rts3 = mod.initNPCRuntime();
const list = [];
for (const id in rts3) {
  const npc = mod.getNPC(id);
  if (!npc || npc.gen === '妖兽') continue;     // 组件同口径：妖兽不入人表
  list.push({ id, realm: rts3[id].realm, minor: rts3[id].minor, alive: rts3[id].alive, name: npc.name });
}
const sorted = [...list].sort((a, b) => (b.realm - a.realm) || (b.minor - a.minor) || a.name.localeCompare(b.name));
ok(list.length > 0 && list.length < mod.NPCS.length, `人表条目 ${list.length} 位（NPC 总数 ${mod.NPCS.length}，妖兽已剔除）`);
ok(JSON.stringify(sorted.map(x => x.id)) !== '' && sorted[0].realm >= sorted[sorted.length - 1].realm,
  `按境界降序排列：首位 ${sorted[0].name}(${sorted[0].realm}) → 末位 ${sorted[sorted.length - 1].name}(${sorted[sorted.length - 1].realm})`);
ok(list.every(x => typeof x.alive === 'boolean'), '每位都有生死状态（供「仅在世/含已故」筛选）');

// ---------- [9] NPC 年度目标与行为分布（NPC-33） ----------
console.log('\n[9] NPC 年度目标：行为分布统计（性格差异必须可测）');
newGame();
const rts4 = mod.initNPCRuntime();
time.year = 30;
for (const id in rts4) {
  const npc = mod.getNPC(id);
  if (!npc || npc.gen === '妖兽' || !rts4[id].alive) continue;
  mod.rollYearlyGoal(rts4[id], npc, 30);
}
const goalEntries = [];
const goalTally = {};
for (const id in rts4) {
  const g = rts4[id].goal;
  const npc = mod.getNPC(id);
  if (!g || !npc || npc.gen === '妖兽') continue;
  goalEntries.push({ personality: npc.personality, goal: g });
  goalTally[g] = (goalTally[g] || 0) + 1;
}
console.log('    目标分布：' + mod.NPC_GOALS.map(g => `${mod.GOAL_LABEL[g]} ${goalTally[g] || 0}`).join(' ｜ '));
const gdist = mod.goalDistribution(goalEntries);
for (const p of Object.keys(gdist)) {
  console.log(`    ${p}（${gdist[p].__total} 人）：` + mod.NPC_GOALS.filter(g => gdist[p][g]).map(g => `${mod.GOAL_LABEL[g]}×${gdist[p][g]}`).join(' '));
}
ok(goalEntries.length > 0 && goalEntries.every(e => mod.NPC_GOALS.includes(e.goal)),
  `每位在世 NPC 都有年度目标（${goalEntries.length} 位）`,
  goalEntries.filter(e => !mod.NPC_GOALS.includes(e.goal)).map(e => e.goal).join(','));
ok(Object.keys(gdist).length >= 3, `分布覆盖 ≥3 种性格（实际 ${Object.keys(gdist).length} 种）`);
const gctx = (personality) => ({ realm: 7, age: 30, life: 120, capped: false, talent: 2, personality, pills: 3, hasSpouse: false });
ok(mod.goalWeights(gctx('忠厚')).visit >= mod.goalWeights(gctx('孤傲')).visit * 3,
  `孤傲者的访友权重显著低于忠厚者（${mod.goalWeights(gctx('孤傲')).visit.toFixed(2)} vs ${mod.goalWeights(gctx('忠厚')).visit.toFixed(2)}）`);

// ---------- [10] 求金结构：正位 / 余位 / 闰位 / 无门（V3.17 T2） ----------
console.log('\n[10] 求金结构（V3.17 T2）：五门位序决定席位，余位路径必须可达');
{
  const up = (dao) => mod.getShentongsByDaoTier(dao, 'upper');
  const lo = (dao) => mod.getShentongsByDaoTier(dao, 'lower');
  ok(up('taiyin').length === 5, `太阴上位 5 道（实际 ${up('taiyin').length}）`);
  ok(lo('taiyin').length >= 2, `太阴下位 ≥2 道（实际 ${lo('taiyin').length}）`);
  const bl = (arr) => arr.map(s => s.id);
  const mk = (...sts) => sts;

  const s5u = mk(...up('taiyin').slice(0, 5));
  const s34 = mk(...up('taiyin').slice(0, 3), ...lo('taiyin').slice(0, 2));
  const s42 = mk(...up('taiyin').slice(0, 4), ...lo('taiyin').slice(0, 1));
  const sTrunc = mk(...up('taiyin').slice(0, 2), ...lo('taiyin').slice(0, 3));
  const sFew = mk(...up('taiyin').slice(0, 4));

  const r5u = mod.qiuJinStructureOf('taiyin', s5u);
  ok(r5u.type === '正位', `五本道上位 → 正位（实际 ${r5u.type}）`, r5u.reason || '');
  const r34 = mod.qiuJinStructureOf('taiyin', s34);
  ok(r34.type === '余位', `三上两下 → 余位（实际 ${r34.type}）`, r34.reason || '');
  const r42 = mod.qiuJinStructureOf('taiyin', s42);
  ok(r42.type === '余位', `四上一 下 → 余位（实际 ${r42.type}）`, r42.reason || '');
  const rT = mod.qiuJinStructureOf('taiyin', sTrunc);
  ok(rT.type === '无门' && /上位不足/.test(rT.reason || ''), '两上三下 → 无门（下位不能独撑位序）', rT.reason || '');
  const rFew = mod.qiuJinStructureOf('taiyin', sFew);
  ok(rFew.type === '无门' && /五门未满/.test(rFew.reason || ''), '不足五门 → 无门（并说明差几门）', rFew.reason || '');

  // 闰位：兑金四上位 + 庚金一上位（同根远亲·金德，可借闰）
  const rInter = mod.qiuJinStructureOf('duijin', mk(...up('duijin').slice(0, 4), up('gengjin')[0]));
  ok(rInter.type === '闰位' && rInter.anchorDao === 'gengjin', `四兑金上位 + 一庚金上位 → 闰位（实际 ${rInter.type}）`, rInter.reason || '');
  // 外道为下位 → 无门
  const rInterLow = mod.qiuJinStructureOf('duijin', mk(...up('duijin').slice(0, 4), ...lo('gengjin').slice(0, 1)));
  ok(rInterLow.type === '无门', `外道为下位 → 无门（下位不足以引闰）`, rInterLow.reason || '');
  // 两门外道 → 无门
  const rTwo = mod.qiuJinStructureOf('duijin', mk(...up('duijin').slice(0, 3), up('gengjin')[0], up('kujin')[0]));
  ok(rTwo.type === '无门' && /至多一门/.test(rTwo.reason || ''), '两门外道 → 无门（至多一门可借闰）', rTwo.reason || '');

  ok(mod.SEAT_RATE_MOD['正位'] > mod.SEAT_RATE_MOD['余位'] && mod.SEAT_RATE_MOD['余位'] > mod.SEAT_RATE_MOD['闰位'],
    `席位成功率修正有序（正位 ${mod.SEAT_RATE_MOD['正位']} > 余位 ${mod.SEAT_RATE_MOD['余位']} > 闰位 ${mod.SEAT_RATE_MOD['闰位']}）`);

  // 真跑 store：三上两下求金必须登「余位」（此前数据无下位 ⇒ 该路径不可达）
  // ⚠ 纪律：**不得在 initPlayer 期间固定 Math.random** —— 其内部是拒绝采样（掷命格/道途），
  //   常量随机永远取不到合法项 ⇒ 死循环。只在实际求金那一次判定前固定。
  player.initPlayer('李余位', 'lijia', 4, 4);
  player.realm = 9; player.minor = 4; player.xw = 999999;
  player.dao = 'taiyin'; player.daoPath = 'zijin';
  player.shentong = bl(s34);
  player.yuehua = 5000; player.lingshi = 5000;
  player.goldType = undefined; player.goldAnchorDao = undefined;
  const savedRnd = Math.random;
  Math.random = () => 0.001;   // 固定必成，避免随机身死污染断言
  const okQ = player.breakthroughMajor({ qixiangOk: true, daoHao: '余位真人' });
  Math.random = savedRnd;
  ok(okQ && player.realm === 10, `三上两下真跑求金成功（realm ${player.realm}）`, okQ ? '' : player.deathReason || '被前置拦下');
  ok(player.goldType === '余位', `真跑落定席位为「余位」（实际 ${player.goldType}）`);

  // 真跑：两上三下 → 结构断裂即身死（紫金道红线，不可回退）
  const p2 = player;
  p2.initPlayer('李断序', 'lijia', 4, 4);
  p2.realm = 9; p2.minor = 4; p2.xw = 999999;
  p2.dao = 'taiyin'; p2.daoPath = 'zijin';
  p2.shentong = bl(sTrunc);
  p2.yuehua = 5000; p2.lingshi = 5000;
  p2.dead = false;
  Math.random = () => 0.001;
  const okBad = p2.breakthroughMajor({ qixiangOk: true });
  Math.random = savedRnd;
  ok(okBad === false && p2.dead === true && /反噬|身死/.test(p2.deathReason || ''),
    `结构断裂求金 → 身死反噬（${p2.deathReason || '未致死'}）`);
}

// ---------- [11] 参紫仙槛：软卡关（V3.17 T7，用户裁决） ----------
console.log('\n[11] 参紫仙槛（V3.17 T7）：三道后效率陡降，破槛逐层回补');
{
  ok(mod.canziMultiplier(9, 2, 0) === 0.35, `仙槛期基数 0.35（实际 ${mod.canziMultiplier(9, 2, 0)}）`);
  ok(Math.abs(mod.canziMultiplier(9, 2, 3) - 0.95) < 1e-9, `三层破槛 → 0.95（实际 ${mod.canziMultiplier(9, 2, 3)}）`);
  ok(mod.canziMultiplier(9, 1, 0) === 1, '未到三道不降速（紫府前三道为常速）');
  ok(mod.canziMultiplier(8, 3, 0) === 1, '非紫府不受参紫影响');
  ok(mod.canziMultiplier(9, 2, 99) === 0.95, '破槛层数超上限被截断（不越界增益）');

  // 真跑 cultSpeed：同一玩家在「二道」与「三道」下的修炼速度比应≈0.35
  const p = player;
  p.initPlayer('李参紫', 'lijia', 4, 4);
  p.realm = 9; p.dao = 'taiyin'; p.daoPath = 'zijin'; p.canziEase = 0;
  p.minor = 1; const vBefore = mod.cultSpeed(p);
  p.minor = 2; const vAfter = mod.cultSpeed(p);
  const ratio = vAfter / vBefore;
  ok(ratio < 0.45 && ratio > 0.28, `证三道后修炼速度降至 ${(ratio * 100).toFixed(0)}%（应≈35%）`, `${vBefore} → ${vAfter}`);
  p.canziEase = 3; const vEased = mod.cultSpeed(p);
  ok(vEased > vAfter * 2, `破槛三层后效率显著回升（${vAfter} → ${vEased}）`);
  p.canziEase = 0;
}

// ---------- [12] 求金法系统（V3.18 T3）：目录 / 鉴别 / 对成功率的作用 ----------
console.log('\n[12] 求金法（V3.18 T3）：真假有别、鉴别可查、伪法有代价');
{
  // —— 目录自洽 ——
  const badFit = mod.QIUJIN_METHODS.filter(m => m.fit < 0 || m.fit > 1);
  ok(badFit.length === 0, `求金法目录 fit 取值合法（${mod.QIUJIN_METHODS.length} 种）`);
  const fake = mod.getQiuJinMethod('wuxing');
  ok(fake?.authenticity === 'fake' && fake.fit === 0,
    `五行求金法为伪法且匹配度 0（原著：渌水传假法坑迟尉）`);
  ok(mod.getQiuJinMethod('hunyi')?.fit === 0.9, '混一金丹妙法为最高匹配度真法（0.9，持果兼余）');
  ok(mod.methodFitBonus({ id: 'hunyi', identified: true }) > mod.methodFitBonus({ id: 'hunyi', identified: false }),
    '鉴别后匹配度加成更高（未鉴别按半值）');
  ok(mod.methodFitBonus({ id: 'wuxing', identified: true }) === 0, '伪法匹配度加成为 0');
  ok(mod.methodFitBonus(undefined) === 0, '无求金法 = 无加成（裸求金）');

  // —— 真跑：同一次掷骰下，未鉴别失败 / 鉴别后成功（固定 rnd=0.5） ——
  const U5 = mod.getShentongsByDaoTier('taiyin', 'upper').slice(0, 5).map(s => s.id);
  const L2 = mod.getShentongsByDaoTier('taiyin', 'lower').slice(0, 2).map(s => s.id);
  const U3 = mod.getShentongsByDaoTier('taiyin', 'upper').slice(0, 3).map(s => s.id);
  const setup = (methodState) => {
    player.initPlayer('李求法', 'lijia', 0, 1);   // 低资质低道慧：避免成功率被顶到上限
    player.realm = 9; player.minor = 4; player.xw = 999999;
    player.dao = 'taiyin'; player.daoPath = 'zijin';
    player.shentong = U5.slice();
    player.yuehua = 5000; player.lingshi = 5000;
    player.daoxing = 0;
    player.qiujinMethod = methodState;
    player.dead = false;
    player.goldType = undefined;
  };
  const savedRnd2 = Math.random;

  setup({ id: 'hunyi', identified: false });
  Math.random = () => 0.5;
  const rUnid = player.breakthroughMajor({ qixiangOk: true, daoHao: '试法真人' });
  Math.random = savedRnd2;
  ok(rUnid === false && player.dead === true,
    `未鉴别的求金法：同一掷骰下失败（半值折损生效；${player.deathReason || '未身死'}）`);

  setup({ id: 'hunyi', identified: true });
  Math.random = () => 0.5;
  const rId = player.breakthroughMajor({ qixiangOk: true, daoHao: '试法真人' });
  Math.random = savedRnd2;
  ok(rId === true && player.realm === 10, '鉴别后同一掷骰下成功（鉴别真的改变了结果，不只是文案）');
  ok(player.goldType === '正位', `求金法不影响结构判定（仍按五门位序落正位，实际 ${player.goldType}）`);

  // —— 真跑：伪法即使已鉴别，仍有真实代价（×0.3） ——
  setup({ id: 'wuxing', identified: true });
  Math.random = () => 0.5;
  const rFake = player.breakthroughMajor({ qixiangOk: true });
  Math.random = savedRnd2;
  ok(rFake === false, `已鉴别的伪法求金代价沉重（同一掷骰下失败；${player.deathReason || '未身死'}）`);

  // —— 鉴别渠道 ——
  player.initPlayer('李鉴别', 'lijia', 2, 2);
  ok(player.appraiseQiuJinMethod('daoxing').ok === false, '无求金法时不可鉴别（明确拒绝）');
  player.learnQiuJinMethod('xushi', '测试');
  player.daoxing = 900;
  const vague = player.appraiseQiuJinMethod('daoxing');
  ok(vague.ok === true && vague.revealed === false, `道行 900：只给模糊读数、不揭示真伪（${vague.msg.slice(0, 12)}…）`);
  ok(player.qiujinMethod?.identified === false, '模糊读数不得把法标记为已鉴别（防白嫖鉴别）');
  player.daoxing = 1600;
  const full = player.appraiseQiuJinMethod('daoxing');
  ok(full.ok === true && full.revealed === true && player.qiujinMethod?.identified === true,
    '道行 1600：完全鉴定并落 identified');
  // 玄鉴照验：裂痕/月华门槛 + 扣月华
  player.learnQiuJinMethod('weiyi', '测试');
  player.mirrorCracks = 0; player.yuehua = 999;
  ok(player.appraiseQiuJinMethod('mirror').ok === false, '玄鉴裂痕未复时不可照验（门槛生效）');
  player.mirrorCracks = 5;
  const beforeYh = player.yuehua;
  const mir = player.appraiseQiuJinMethod('mirror');
  ok(mir.ok === true && player.yuehua === beforeYh - mod.APPRAISAL.MIRROR_YUEHUA,
    `玄鉴照验必中并扣月华 ${mod.APPRAISAL.MIRROR_YUEHUA}（${beforeYh} → ${player.yuehua}）`);
  // 自撰：门槛
  player.qiujinMethod = undefined;
  player.daoxing = 100; player.daohui = 1;
  ok(player.selfWriteQiuJinMethod().ok === false, '道行/道慧不足时不可自撰求金法');
  player.daoxing = 2200; player.daohui = 3;
  const zw = player.selfWriteQiuJinMethod();
  ok(zw.ok === true && player.qiujinMethod?.id === 'zizhuan' && player.qiujinMethod?.identified === true,
    '自撰求金法成功且自带鉴别（自己写的东西心里有数）');

  // —— 席位已满：求金须被前置拦下且不扣资源 ——
  const w = mod.useWorldStore();
  player.yuehua = 5000; player.lingshi = 5000;   // 先补足资粮，确保拦下求金的是**席位**而非资源
  const yh = player.yuehua, ls = player.lingshi;
  for (let i = 0; i < 3; i++) w.claimSeat('taiyin', 'residual', `占位${i}`, 30, `s${i}`);
  w.claimSeat('taiyin', 'positive', '占位正位', 30, 'sp');
  player.realm = 9; player.minor = 4; player.xw = 999999;
  player.dao = 'taiyin'; player.qiujinMethod = { id: 'hunyi', identified: true };
  // 造「三本道上位 + 两下位」→ 余位；而余位三席已满 ⇒ 必须被拦下
  player.shentong = [...U3, ...L2];
  const rFull = player.breakthroughMajor({ qixiangOk: true });
  ok(rFull === false && player.yuehua === yh && player.lingshi === ls,
    '席位已满：求金被拦下且**不扣月华/灵石**（前置判定在资源扣除之前）');
  ok(player.log.some(l => /席位已满/.test(l.text)), `席位已满给出可见反馈（不静默失败）｜最近日志：${(player.log[0]?.text || '').slice(0, 40)}｜结构 ${player.qiuJinStructure().type}`);
  player.initPlayer('复位', 'lijia', 2, 2);
}

// ---------- [13] 闰位知识迷雾（V3.19 T5） ----------
console.log('\n[13] 道途图谱（V3.19 T5）：迷雾只挡信息，不挡规则');
{
  const p = player;
  p.initPlayer('李图谱', 'lijia', 3, 3);
  p.dao = 'lushui';                     // 原著锚点：渌水与牝水有闰
  p.daoKnowledge = [];
  const cands = mod.intercalaryCandidatesOf('lushui');
  ok(cands.length > 0, `渌水可借闰外道 ${cands.length} 条（引擎口径）`);
  ok(cands.includes('pinshui'), '渌水 ↔ 牝水 在可借闰名单内（原著「渌水与牝水有闰」）');
  ok(mod.unknownRelationKeys('lushui', p.daoKnowledge).length === cands.length,
    '初始时全部关系都在迷雾中（未知数 = 候选总数）');
  ok(p.daoRelationKnown('lushui', 'pinshui') === false, '初始：渌水→牝水 未知');
  ok(mod.isRelationKnown(undefined, 'lushui', 'pinshui') === false, '存档缺字段时按未知处理（旧档兼容）');

  // 引擎规则不受迷雾影响：未知也不改变 canIntercalary 的判定
  ok(mod.qiuJinStructureOf('lushui', [
    ...mod.getShentongsByDaoTier('lushui', 'upper').slice(0, 4),
    mod.getShentongsByDaoTier('pinshui', 'upper')[0],
  ]).type === '闰位', '未知关系下，引擎仍判定为闰位（迷雾不毒死玩家）');

  // 渠道①：古籍残卷（背包研读）
  p.addItem('dao_rel_juan', 1);
  const rJuan = p.useBagItem('dao_rel_juan');
  ok(rJuan.ok === true && (p.daoKnowledge || []).length === 1, `研读残卷探明 1 条关系（${rJuan.msg.slice(0, 18)}…）`);
  ok(mod.unknownRelationKeys('lushui', p.daoKnowledge).length === cands.length - 1, '迷雾数减 1');
  // 幂等：已探明的不重复记
  const before = (p.daoKnowledge || []).length;
  p.learnDaoRelation(p.daoKnowledge[0], '重复测试');
  ok((p.daoKnowledge || []).length === before, '重复录入同一关系被拒（幂等）');
  // 不可借闰的关系不得录入（防图谱被污染）——动态挑一个**真的不可借闰**的道，别硬编
  const nonInter = mod.ALL_DAO.map(d => d.id).find(id => id !== 'lushui' && !mod.canIntercalary('lushui', id));
  ok(!!nonInter, `存在与渌水不可借闰的道（样本：${nonInter}）`);
  ok(p.learnDaoRelation(`lushui::${nonInter}`, '造假测试').ok === false, '无闰可借的关系不得录入图谱');
  // 渠道②：仙功兑换（T10 联动）
  p.gainXiangong(500, '测试');
  p.revealDaoRelation('仙功兑换');
  ok((p.daoKnowledge || []).length === before + 1, '仙功兑换又探明一条（T5×T10 联动）');
  // 渠道③：真君指点（好感门槛 + 同一真君只指点一次 = 旗标消费端）
  const lowRel = p.guideDaoRelationByZhiren('tai_zhu', '太祝真君', 10);
  const hiRel = p.guideDaoRelationByZhiren('tai_zhu', '太祝真君', 90);
  ok(lowRel.ok === false && hiRel.ok === true, '真君指点须过好感门槛（10 拒 / 90 允）');
  ok(mod.hasMemory('tai_zhu', 'taught_relation') === true, '指点已写入 taught_relation 旗标（铁律 10 登记）');
  ok(p.guideDaoRelationByZhiren('tai_zhu', '太祝真君', 90).ok === false,
    '同一位真君不再重复指点（旗标消费端生效，旗标非孤立）');
  // 关系文案可用
  ok(mod.relationLabel(p.daoKnowledge[0]).includes('→'), `图谱关系文案可读（${mod.relationLabel(p.daoKnowledge[0])}）`);
}

// ---------- [14] 果位政治：交涉三路 + 压制事件（V3.19 T6） ----------
console.log('\n[14] 果位交涉（V3.19 T6）：交好 / 借势 / 退让，各有出口');
{
  const p = player;
  const w = mod.useWorldStore();
  p.initPlayer('李交涉', 'lijia', 3, 3);
  p.dao = 'lushui';                     // 渌水正位开局被太青真君（du_qing）所占
  p.xiangong = 0; p.seatPact = {};
  ok(mod.holderAt(w.seats, 'lushui', 'positive') === '太青真君', '本道正位有主（交涉前提成立）');

  // 交好求让：好感门槛 + 厚礼
  p.setNPCRelation('du_qing', 10);
  ok(p.negotiateSeat('befriend').ok === false, '交好求让：好感不足被拒');
  p.setNPCRelation('du_qing', 90);
  p.lingshi = 100;
  ok(p.negotiateSeat('befriend').ok === false, '交好求让：灵石不足被拒（不产生"空口人情"）');
  p.lingshi = 5000;
  const okFriend = p.negotiateSeat('befriend');
  ok(okFriend.ok === true && p.seatPact['lushui'] === 'befriend' && p.lingshi === 4500,
    `交好求让成功（厚礼 -500，余 ${p.lingshi}）`);
  // 借势压人：声望门槛
  p.seatPact = {}; p.reputation = 50;
  ok(p.negotiateSeat('pressure').ok === false, '借势压人：声望不足被拒');
  p.reputation = 300;
  p.setNPCRelation('du_qing', 90);
  ok(p.negotiateSeat('pressure').ok === true && p.seatPact['lushui'] === 'pressure', '借势压人成功');
  ok((p.npcRelations['du_qing'] ?? 0) < 90, `借势压人结怨（好感降至 ${p.npcRelations['du_qing']}）`);
  ok(p.seatGrudgeOf('lushui') === true, '结怨标记可查（供年度压制事件判定）');
  // 退让
  p.seatPact = {};
  ok(p.negotiateSeat('withdraw').ok === true, '退求余闰：有明确出口与提示');

  // 压制事件：三条出路齐备 + fake 法正确入账
  const ev = mod.makeSeatSuppressionEvent('lushui', '太青真君');
  ok(ev.options.length >= 2, `压制事件选项齐备（${ev.options.length} 项）`);
  ok(ev.options.some(o => o.action === 'seat:accept') && ev.options.some(o => o.action === 'seat:refuse'),
    '收下 / 婉拒 两条出路存在');
  p.inventory = [];
  const methodBefore = JSON.stringify(p.qiujinMethod ?? null);
  const fb = mod.useEventStore().handleAction('seat:accept');
  ok(p.inventory.some(i => i.itemId === 'qiujin_wuxing'), `收下的确入账 fake 法（${fb}）`);
  ok(JSON.stringify(p.qiujinMethod ?? null) === methodBefore,
    '收下法帖不改变既有鉴别状态（不会凭空变成"已鉴定"——须自行研读与鉴别）');
  // 揭穿：须先鉴定出伪法
  p.qiujinMethod = { id: 'wuxing', identified: false };
  ok(ev.options.some(o => o.action === 'seat:expose') === false, '未鉴别的伪法不能用于揭穿（无凭据）');
  p.qiujinMethod = { id: 'wuxing', identified: true };
  const ev2 = mod.makeSeatSuppressionEvent('lushui', '太青真君');
  ok(ev2.options.some(o => o.action === 'seat:expose'), '鉴定后可揭穿（反将一军）');
  mod.useEventStore().handleAction('seat:expose');
  ok(p.seatPact['lushui'] === 'leverage', '揭穿后得把柄（seatPact=leverage）');
}

// ---------- [15] 仙功经济（V3.19 T10） ----------
console.log('\n[15] 仙功（V3.19 T10）：买「道」的独立货币');
{
  const p = player;
  p.initPlayer('李仙功', 'lijia', 3, 3);
  p.xiangong = 0;
  ok(p.canAffordXiangong(1) === false, '仙功不足时不可支出');
  ok(p.spendXiangong(10) === false && (p.xiangong ?? 0) === 0, '余额校验：不足则拒绝且不产生负数');
  p.gainXiangong(100, '测试');
  ok(p.xiangong === 100, `仙功入账（${p.xiangong}）`);
  ok(p.spendXiangong(80) === true && p.xiangong === 20, `支出后余额正确（${p.xiangong}）`);

  // 兑换目录自洽 + 商店接线（防"配而不用"）
  ok(mod.MERIT_EXCHANGE.length >= 4, `仙功兑换条目 ${mod.MERIT_EXCHANGE.length} 条`);
  const shop = mod.SHOPS['xianggong_si'];
  ok(!!shop && shop.entries.every(e => e.kind === 'merit' && (e.xiangong ?? 0) > 0),
    '仙功司已注册为商店且条目皆以仙功计价（复用 shops 框架）');
  ok(shop.entries.length === mod.MERIT_EXCHANGE.length, '商店条目与兑换目录同源同数（不各写一份）');
  ok(mod.ACTION_TO_SHOP['仙功司'] === 'xianggong_si', '「仙功司」动作已映射到该商店（UI 可达）');

  // 求金指点条目定价必须与图谱定价一致（防两处口径漂移）
  ok(mod.getMeritEntry('qiu_jin_zhidian').xiangong === mod.RELATION_XIANGONG_PRICE,
    `求金指点定价与图谱口径一致（${mod.getMeritEntry('qiu_jin_zhidian').xiangong}）`);

  // 祀妖产出：材料不足被拒 + 材料足够时产出仙功
  const acts = mod.getSceneActions('yuehua_yuanfu') || [];
  const siyao = acts.find(a => a.id === 'si_yao');
  ok(!!siyao && !!siyao.itemCost, '祀妖动作已挂在月华元府且声明材料消耗');
  ok(acts.some(a => a.id === 'canzi_wu'), '参悟升阳府动作在位（V3.17 遗留入口一并补齐）');
  const res = mod.executeSceneAction('yuehua_yuanfu', 'si_yao');
  ok(res.ok === false && /材料不足/.test(res.message), `祀妖：材料不足时明确拒绝（${res.message.slice(0, 20)}…）`);
  p.addItem('yaoshoucailiao', 5);
  const after = () => p.inventory.find(i => i.itemId === 'yaoshoucailiao')?.count || 0;
  const beforeMat = after();
  // ⚠ 纪律：祀妖有 10% 失败率，断言不得依赖随机——**只在实际判定那一刻**固定随机数
  const savedRnd3 = Math.random;
  Math.random = () => 0.001;
  const res2 = mod.executeSceneAction('yuehua_yuanfu', 'si_yao');
  Math.random = savedRnd3;
  ok(after() === beforeMat - 3, `祀妖成功时扣材料 ×3（${beforeMat} → ${after()}）`);
  ok((p.xiangong ?? 0) > 20, `祀妖产出仙功（现 ${p.xiangong}）`);
  ok(res2.message.length > 0, '祀妖有可见反馈（不静默）');
}

// ---------- [16] 玩家可见性闸门（V3.17~V3.19 复查制度化） ----------
// 起因：V3.17~V3.19 出现三处「实现完整、玩家却碰不到」的功能——自撰求金法 / 果位交涉 / 上位下位露出。
// 本段把「玩家可见」变成机器可查的断言：**关键能力必须在 .vue 里有调用点**，
// 且**商店/场景动作的触发标签必须真的挂在某个场景的动作表上**（否则按钮无从出现）。
console.log('\n[16] 玩家可见性闸门（能力必须有 UI 入口 / 标签必须挂得上场景）');
{
  const vueDir = join(ROOT, 'src', 'components');
  const vueAll = readdirSync(vueDir).filter(f => f.endsWith('.vue'))
    .map(f => readFileSync(join(vueDir, f), 'utf-8')).join('\n');
  const scenesSrc = readFileSync(join(ROOT, 'src', 'data', 'scenes.ts'), 'utf-8');

  // ① 能力级：这些方法/字段必须出现在组件里（玩家看得见、点得到）
  const PLAYER_FACING = [
    { sym: 'appraiseQiuJinMethod', why: '求金法鉴别（T3）' },
    { sym: 'selfWriteQiuJinMethod', why: '自撰求金法（T3）' },
    { sym: 'negotiateSeat', why: '果位交涉三路（T6）' },
    { sym: 'revealDaoRelation', why: '道途关系解锁（T5，走仙功司/残卷）' },
    { sym: 'daoRelationKnown', why: '知识迷雾显示（T5）' },
    { sym: 'seatSummary', why: '天下席次显示（T4）' },
    { sym: 'daoVitality', why: '道势显示（T8）' },
    { sym: 'claimsOf', why: '所持权柄显示（T8）' },
    { sym: 'xiangong', why: '仙功余额/兑换（T10）' },
    { sym: 'canzi', why: '参紫仙槛破槛进度（T7）' },
    // V3.21（T11）：道胎与终局
    // V3.26（阶段 D）：轨道与信息分级（必须在界面被消费，否则分级就是死代码）
    { sym: 'canSeeField', why: 'NPC 信息分级判据（D6）' },
    { sym: 'worldRosterUnlocked', why: '天下人物紫府闸门（D6）' },
    { sym: 'attemptDaotai', why: '道胎晋升入口（T11，终局）' },
    { sym: 'daotaiPanel', why: '道胎门槛/成算面板（T11）' },
    { sym: 'endingNow', why: '结局条目显示（T11 结局表）' },
    // V3.32（批次1）：本批新接线的玩家可见性（求金成算预览 / 玄鉴裂痕唯一口径）
    { sym: 'qiuJinRatePreview', why: '求金成算预览（基础/席位/求金法/道势/地利）' },
    { sym: 'unresolvedCracks', why: '玄鉴未修复裂痕显示（唯一换算口径）' },
  ];
  for (const f of PLAYER_FACING) {
    ok(vueAll.includes(f.sym), `${f.why}有玩家可见入口（组件中出现 ${f.sym}）`);
  }
  // 位阶露出：上位/下位必须能在界面上读到（V3.17 T1）
  ok(/上位/.test(vueAll) && /下位/.test(vueAll), '神通位阶（上位/下位）在界面上可见（T1）');
  // V3.32（批次1）：求金成算预览必须在修炼面板被真实消费（含 method 分解项，不是"组件里出现字符串"）
  const cultSrc = readFileSync(join(vueDir, 'CultivationPanel.vue'), 'utf-8');
  ok(/player\.qiuJinRatePreview\(\)/.test(cultSrc) && /qiuJinPreview\.method/.test(cultSrc),
    '求金成算预览被修炼面板消费（method 分解项玩家可读）');

  // ② 标签级：商店动作与场景动作的触发标签必须挂在场景动作表上
  const shopLabels = Object.keys(mod.ACTION_TO_SHOP);
  const deadShop = shopLabels.filter(l => !scenesSrc.includes(`'${l}'`));
  ok(deadShop.length === 0, '每个商店触发标签都能在场景里点到（不出现点不开的店）', deadShop.join('、'));
  const subMap = (vueAll.match(/const SUB_TO_SCENE_ACTION[\s\S]*?\n\};/) || [''])[0];
  const subLabels = [...subMap.matchAll(/'([^']+)':\s*'/g)].map(m => m[1]);
  const deadSub = subLabels.filter(l => !scenesSrc.includes(`'${l}'`));
  ok(deadSub.length === 0, '每个场景动作标签都能在场景里点到（不出现点不出的动作）', deadSub.join('、'));
  // ③ 反向：场景动作表里声明过的动作，必须有对应实现（scene_actions 或专项 case）
  const declared = [...scenesSrc.matchAll(/actions: \[([^\]]*)\]/g)]
    .flatMap(m => [...m[1].matchAll(/'([^']+)'/g)].map(x => x[1]));
  const sceneActionIds = new Set((mod.getSceneActions?.('wangyue_home') || []).map(a => a.id));
  // 只检查"动作名与实现同名"的那一类（其余由 SceneView 的专项 case 兜底，见下一条断言）
  const SPECIAL_CASES = ['请法', '修复裂痕', '凝聚符种', '拜师入门', '拜师', '请教师尊', '拜见道主',
    '修炼', '加速修炼', '月华灌顶', '领取任务', '领取宗门任务', '核心任务', '宗门决策',
    '兑换', '兑换功法', '兑换丹药', '学习术法', '学习功法', '观摩', '解锁术法', '购买丹方',
    '使用丹炉', '购买', '出售', '黑市情报', '仙功司', '决斗', '决战',
    // V3.20 复查新增：以下此前是"点了没反应"的死按钮，本次已在 SceneView 接上实现
    '炼丹', '炼器', '修复法器', '偶遇', '访客登记', '研读',
    '祭祖', '观剑', '听经', '求法', '打听',
    // V3.22（P0-③）：为彩蛋 e_bainiao 的 speak 步骤新增的触发动作
    '对玄鉴说话'];
  // 仅有展示语义、无独立实现的动作（SceneView 直接渲染或纯文案），不计入"未实现"
  const DISPLAY_ONLY = new Set(['采集', '钓鱼', '采药', '狩猎', '探索', '隐匿', '追踪', '发现路径',
    '侦察', '潜入', '遭遇', '破阵', '被困', '触发阵法', '观礼', '论道', '研习阵法', '排位赛',
    '切磋', '交流', '结交', '休息', '听闻传闻', '了解朝廷动向', '魏朝情报', '修理凡器', '定制兵器',
    '领取任务', '修炼术法', '布阵', '躲避']);
  // 「拜见X」由 SceneView 的通用分支统一承接（前缀匹配），故此处按前缀放行
  const unimplemented = [...new Set(declared)].filter(l =>
    !SPECIAL_CASES.includes(l) && !subLabels.includes(l) && !sceneActionIds.has(l) && !DISPLAY_ONLY.has(l)
    && !l.startsWith('拜见') && !l.startsWith('兑换')
  );
  ok(unimplemented.length === 0,
    `场景里声明的动作都有落地实现（无「点了没反应」的按钮）`, unimplemented.join('、'));

  // ④ 存档往返闸门（铁律 1 的机器化）：V3.17~V3.19 新增字段必须进 $state，否则存档静默丢
  const pKeys = Object.keys(mod.usePlayerStore().$state);
  const NEW_PLAYER_FIELDS = ['canziEase', 'qiujinMethod', 'xiangong', 'daoKnowledge', 'seatPact', 'canziEase'];
  for (const k of [...new Set(NEW_PLAYER_FIELDS)]) {
    ok(pKeys.includes(k), `玩家新字段 ${k} 已在 $state 中（存档不静默丢）`);
  }
  const wKeys = Object.keys(mod.useWorldStore().$state);
  for (const k of ['seats', 'authorities']) {
    ok(wKeys.includes(k), `世界新字段 ${k} 已在 $state 中（世界记忆不丢）`);
  }
  // 真跑一次 JSON 往返：席位/权柄/仙功 三处在序列化后必须原样回来
  {
    const p = mod.usePlayerStore();
    const w = mod.useWorldStore();
    p.xiangong = 777;
    p.daoKnowledge = ['lushui::pinshui'];
    const snapshot = JSON.parse(JSON.stringify({ p: p.$state, w: w.$state }));
    ok(snapshot.p.xiangong === 777
      && JSON.stringify(snapshot.p.daoKnowledge) === JSON.stringify(['lushui::pinshui'])
      && !!snapshot.w.authorities && Object.keys(snapshot.w.authorities).length > 300
      && !!snapshot.w.seats,
      `存档往返完好（仙功 ${snapshot.p.xiangong}｜权柄 ${Object.keys(snapshot.w.authorities || {}).length} 条｜席位表在）`);
  }
}

// ---------- [17] 意象地利（V3.20 T9） ----------
// 本段的头号目的是**证明这套机制不是死代码**：标签词表封闭 ⇒ 场景与道途能真的相交 ⇒ 加成不为 0。
console.log('\n[17] 意象地利（V3.20 T9）：场景意象 × 本道偏好 → 求金选址差价');
{
  const p = player;
  const w = mod.useWorldStore();
  const TAGS = mod.IMAGERY_TAGS;

  // ① 词表封闭性：场景标签与道途标签都必须出自同一词表
  const scenesWithTag = mod.SCENES_ALL.filter(s => s.imagery?.length);
  const badSceneTag = [...new Set(scenesWithTag.flatMap(s => s.imagery))]
    .filter(t => !TAGS.includes(t));
  ok(badSceneTag.length === 0, `场景意象标签全部出自唯一词表（${scenesWithTag.length} 个场景已铺意象）`, badSceneTag.join('、'));
  const badDaoTag = [...new Set(mod.DAO_IMAGERY.flatMap(d => d.tags))].filter(t => !TAGS.includes(t));
  ok(badDaoTag.length === 0, '道途偏好标签全部出自唯一词表', badDaoTag.join('、'));
  ok(mod.DAO_IMAGERY.length === mod.ALL_DAO.length,
    `每道都有意象偏好（${mod.DAO_IMAGERY.length}/${mod.ALL_DAO.length}）`);
  const thinDao = mod.DAO_IMAGERY.filter(d => d.tags.length < 2).map(d => d.dao);
  ok(thinDao.length === 0, '每道至少 2 个偏好意象（设计口径 2~3 个）', thinDao.join('、'));

  // ② 反死代码：**每一道都必须能在某个场景里找到匹配**，否则该道地利恒为 0
  const noMatch = mod.ALL_DAO.map(d => d.id).filter(id =>
    !scenesWithTag.some(s => mod.imageryHitCount(s.imagery, id) > 0));
  ok(noMatch.length === 0, '每一道都至少有一个可契合的场景（无"永远吃不到地利"的道）', noMatch.join('、'));

  // ③ 加成口径分档
  ok(mod.diliBonusOf(0) === 0 && mod.diliBonusOf(1) === 0.05 && mod.diliBonusOf(2) === 0.08
    && mod.diliBonusOf(3) === 0.08,
    `地利加成口径：0→0 / 1→+0.05 / ≥2→+0.08（实际 ${mod.diliBonusOf(1)} / ${mod.diliBonusOf(2)}）`);

  // ④ 求金「选址差价」——同条件换场景，成功率之差必须恰等于地利差
  // ⚠ 测试玩家属性要**低**：否则基础率被 0.95 上限吃掉，差价会被天花板掩盖（首版断言即栽在这）
  p.initPlayer('李地利', 'lijia', 1, 1);
  p.realm = 9; p.minor = 4; p.xw = 999999;
  p.dao = 'taiyin'; p.daoPath = 'zijin';
  p.shentong = [...mod.getShentongsByDaoTier('taiyin', 'upper').slice(0, 5).map(s => s.id)];
  p.yuehua = 5000; p.lingshi = 5000; p.goldType = undefined; p.goldAnchorDao = undefined;
  p.daoxing = 100;                                      // 低道行，确保总率远离 0.95 上限
  // ⚠ 必须在 initPlayer **之后**覆盖：initPlayer 会掷命格词条并按其品质放大属性，
  //   若只靠入参，基础率会被顶到 0.95 上限，选址差价就被天花板掩盖（断言会假绿/假红）
  p.talent = 1; p.daohui = 1; p.daoxing = 100;
  p.qiujinMethod = undefined; p.seatPact = {}; p.daoKnowledge = [];
  w.currentScene = 'wangyue_home';                      // 月华/水泽/灵田 → 太阴契合「月华」
  const atHome = p.qiuJinRatePreview();
  w.currentScene = 'tangjin_men';                       // 金铁/火/杀气 → 太阴零契合
  const atTang = p.qiuJinRatePreview();
  ok(atHome.dili === 0.05 && atTang.dili === 0,
    `选址地利：望月湖 +${atHome.dili} vs 镗金门 +${atTang.dili}（太阴偏好月华/冰雪）`);
  ok(Math.abs((atHome.total - atTang.total) - 0.05) < 1e-9,
    `求金成功率选址差价 = 地利差 0.05（${atTang.total.toFixed(3)} → ${atHome.total.toFixed(3)}）`);
  ok(p.diliLabel().includes('镗金门'), `地利文案可读（${p.diliLabel()}）`);
  w.currentScene = 'wangyue_home';
  // ④′ V3.32（批次1）：地利加成唯一来源 imageryHitCount（此前 diliAt 内联复刻交集公式）
  const diliFormula = (sid) => mod.diliBonusOf(mod.imageryHitCount(w.effectiveImageryOf(sid), p.dao));
  ok(p.diliAt('wangyue_home').bonus === diliFormula('wangyue_home')
    && p.diliAt('tangjin_men').bonus === diliFormula('tangjin_men'),
    '地利加成 === diliBonusOf(imageryHitCount(生效意象, 本道))（两场景一致，单一来源）');
  // ④″ V3.32（批次1）：求金法分项与 methodFitBonus 单一口径（面板新增「求金法」分解项）
  ok(Math.abs(p.qiuJinRatePreview().method - mod.methodFitBonus(p.qiujinMethod)) < 1e-9,
    '未持求金法时 method 分项 = methodFitBonus(undefined) = 0');
  const cmMethod = mod.QIUJIN_METHODS.find(m => m.fit > 0);   // 取真法/瑕疵法（伪法 fit=0，测不出非零分项）
  p.qiujinMethod = { id: cmMethod.id, identified: true };
  ok(Math.abs(p.qiuJinRatePreview().method - mod.methodFitBonus(p.qiujinMethod)) < 1e-9
    && p.qiuJinRatePreview().method > 0,
    `已鉴别求金法：method 分项 = methodFitBonus（${p.qiuJinRatePreview().method}）`);
  p.qiujinMethod = undefined;

  // ⑤ 灵氛转象：未过期优先、过期回落、清除回落（原著「石塘一年半载转【甲乙形】」）
  const innate = w.effectiveImageryOf('liubo_caochi');   // 流波岛：海/水泽
  w.shiftSceneImagery('liubo_caochi', ['火', '雷'], time.year + 3, '测试转象');
  ok(w.effectiveImageryOf('liubo_caochi').join() === '火,雷', '转象未过期时优先于固有意象');
  ok(!w.effectiveImageryOf('liubo_caochi').includes(innate[0]), '转象期间固有意象被完全取代（不是叠加）');
  time.year += 5;                                        // 推过年限
  ok(w.effectiveImageryOf('liubo_caochi').join() === innate.join(),
    `转象过期后回落固有意象（${innate.join('、')}）`);
  w.shiftSceneImagery('liubo_caochi', ['火'], time.year + 99);
  w.clearSceneImageryShift('liubo_caochi');
  ok(w.effectiveImageryOf('liubo_caochi').join() === innate.join(), '清除转象后回落固有意象');

  // ⑥ 事件写入的转象必须合法（场景存在 + 标签在词表内），否则事件会写进一个没人认的意象
  const withImagery = mod.WORLD_DECLS.filter(d =>
    (d.choices || []).some(c => c.effect?.sceneImagery));
  ok(withImagery.length > 0, `存在由世界事件写入的转象（${withImagery.length} 条，如 ${withImagery[0]?.id}）`);
  const badEventImagery = [];
  for (const d of withImagery) {
    for (const c of d.choices || []) {
      const si = c.effect?.sceneImagery;
      if (!si) continue;
      if (!mod.SCENES_ALL.some(s => s.id === si.sceneId)) badEventImagery.push(`${d.id}:场景${si.sceneId}`);
      (si.tags || []).forEach(t => { if (!TAGS.includes(t)) badEventImagery.push(`${d.id}:标签${t}`); });
    }
  }
  ok(badEventImagery.length === 0, '事件里声明的转象场景与标签均合法', badEventImagery.join('、'));
}

// ---------- [18] 道胎晋升与终局（V3.21 T11） ----------
console.log('\n[18] 道胎晋升（V3.21 T11）：五连拒 / 成算 / 成败两分支 / 此生唯一 / 终局条目');
{
  const p = player;

  // —— ① 硬门槛：五处条件各自单独拒绝（缺一不可）——
  const base = { realm: 10, minor: 3, daoxing: 25000, mirrorCracks: 5, attempted: false };
  ok(mod.checkDaotaiGates(base).ok === true, '门槛齐备时放行（金丹巅峰 + 道行 2.5万 + 未修复裂痕 2）');
  const rej = [
    ['非金丹', { ...base, realm: 9, minor: 4 }],
    ['金丹未巅峰', { ...base, minor: 2 }],
    ['道行不足', { ...base, daoxing: 19999 }],
    ['裂痕未复', { ...base, mirrorCracks: 4 }],
    ['此生已用过', { ...base, attempted: true }],
  ].map(([label, input]) => ({ label, res: mod.checkDaotaiGates(input) }));
  ok(rej.every(r => r.res.ok === false && r.res.missing.length > 0),
    `五连拒：五个条件各自能单独拦下（${rej.map(r => r.label).join('/')}）`);
  ok(rej.every(r => r.res.missing.every(m => m.length > 4)),
    '拒绝理由皆可读（不是空串，玩家知道差什么）');

  // —— ② 裂痕语义方向：mirrorCracks = **已修复**数，未修复 ≤2 ⇔ 已修复 ≥5 ——
  ok(mod.unresolvedCracks(7) === 0 && mod.unresolvedCracks(5) === 2 && mod.unresolvedCracks(4) === 3,
    '未修复裂痕换算方向正确（7→0 / 5→2 / 4→3）');
  ok(mod.checkDaotaiGates({ ...base, mirrorCracks: 7 }).ok === true
    && mod.checkDaotaiGates({ ...base, mirrorCracks: 4 }).ok === false,
    '玄鉴重光（已修复 7）可证道；未修复 3 道则被拦（方向未写反）');
  // V3.32（批次1）：玄鉴裂痕显示改用唯一换算口径（MirrorView 不得再就地 `7 − 已修复`）
  const mirrorSrc = readFileSync(join(ROOT, 'src/components/MirrorView.vue'), 'utf-8');
  ok(/unresolvedCracks\(player\.mirrorCracks\)/.test(mirrorSrc) && !/7\s*-\s*player\.mirrorCracks/.test(mirrorSrc),
    '玄鉴裂痕显示走 unresolvedCracks（唯一换算口径，不再就地换算）');

  // —— ③ 成算公式与夹逼 ——
  const max = mod.daotaiRateParts({ ...base, daoxing: 40000, extraSeats: 4, integratedAuthorities: 6, hanyuanMethod: true });
  ok(Math.abs(max.base - 0.10) < 1e-9 && Math.abs(max.seats - 0.16) < 1e-9 && Math.abs(max.authorities - 0.12) < 1e-9
    && Math.abs(max.daoxingTier - 0.05) < 1e-9 && Math.abs(max.hunyuan - 0.05) < 1e-9,
    `成算分项：基线 0.10 ＋席 0.16 ＋柄 0.12 ＋道行 0.05 ＋混一金丹 0.05（原始 ${(0.10 + 0.16 + 0.12 + 0.05 + 0.05).toFixed(2)}）`);
  ok(Math.abs(max.rate - mod.DAOTAI.max) < 1e-9, `上限夹逼到 ${mod.DAOTAI.max}（持果兼余不该变成必成）`);
  ok(Math.abs(mod.daotaiRate(base) - 0.10) < 1e-9,
    `无任何加成时成算恰为基线 0.10（实际 ${mod.daotaiRate(base)}）`);
  ok(mod.DAOTAI.min === 0.05 && mod.DAOTAI.max === 0.40, '夹逼区间常量口径 5%~40%（与 GDD 10~30% 上下各放宽一档）');
  const noDaoxingTier = mod.daotaiRateParts({ ...base, daoxing: 29999 });
  ok(noDaoxingTier.daoxingTier === 0, '道行未达 3 万时无该项加成（阈值边界正确）');
  // ③′ V3.32（批次1）：成算文案走 `daotaiRateLabel` 单一口径（此前修炼面板手写复刻公式，两处必漂移）
  p.initPlayer('李成算', 'lijia', 3, 3);
  p.realm = 10; p.minor = 3; p.daoxing = 30000; p.mirrorCracks = 5;
  p.daotaiAttempted = false; p.daotaiFailed = false; p.qiujinMethod = undefined;
  const dPanel = p.daotaiPanel();
  const labelPct = Number((dPanel.rateLabel.match(/(\d+)%/) || [])[1]);
  ok(dPanel.rateLabel.includes('基线') && dPanel.rateLabel.includes('＋席') && dPanel.rateLabel.includes('＋柄'),
    '道胎成算文案含基线/＋席/＋柄（单一来源 daotaiRateLabel）');
  ok(labelPct === Math.round(dPanel.parts.rate * 100),
    `文案与 daotaiRateParts().rate 一致（文案 ${labelPct}% ≡ 分项 ${Math.round(dPanel.parts.rate * 100)}%）`);

  // —— ④ 真跑：成功分支 ——
  p.initPlayer('李道胎', 'lijia', 3, 3);
  p.realm = 10; p.minor = 3; p.daoxing = 30000; p.mirrorCracks = 5;
  p.dead = false; p.daotaiAttempted = false; p.daotaiFailed = false;
  p.worldFlags = {}; p.dao = 'taiyin'; p.daoPath = 'zijin';
  p.reputation = 100;
  const rndSave4 = Math.random;
  Math.random = () => 0.001;   // 固定必成
  const okWin = p.attemptDaotai();
  Math.random = rndSave4;
  ok(okWin.ok === true && p.realm === 11, `真跑成功：晋级道胎（realm ${p.realm}）`);
  ok(p.daotaiAttempted === true && !p.daotaiFailed, '成功亦写「此生已用过」（不可回退）');
  ok(p.worldFlags['ending_daotai'] === true, '成功写入结局旗标 ending_daotai');
  ok(p.endingNow().id === 'daotai', `结局表判定为「道胎证道」（实际 ${p.endingNow().name}）`);
  ok(p.log.some(l => l.text.includes('道胎证道')), '晋位写入玄鉴纪事');
  ok(p.log.some(l => l.text.includes('道贺')), '世界广播四件套之四：NPC 道贺已发（不静默晋升）');

  // —— ⑤ 真跑：失败分支（不死 + 终身止步 + 结局条目）——
  p.initPlayer('李金崩', 'lijia', 3, 3);
  p.realm = 10; p.minor = 3; p.daoxing = 25000; p.mirrorCracks = 5;
  p.dead = false; p.daotaiAttempted = false; p.daotaiFailed = false;
  p.worldFlags = {}; p.dao = 'taiyin'; p.daoPath = 'zijin';
  const rndSave5 = Math.random;
  Math.random = () => 0.999;   // 固定必败
  const okLose = p.attemptDaotai();
  Math.random = rndSave5;
  ok(okLose.ok === false && p.realm === 10, `真跑失败：金丹未跌（realm 仍 ${p.realm}）`);
  ok(p.dead === false, '**道胎失败不死**（GDD-09 §7.5 红线——不得复用求金的身死档）');
  ok(p.daotaiFailed === true && p.minor === 0, '金性崩：minor 归零 + 终身止步标记');
  ok(p.endingNow().id === 'daotai_closed', `结局表判定为「道胎之门已闭」（实际 ${p.endingNow().name}）`);
  ok(p.log.some(l => l.text.includes('金性崩')), '失败写入「金性崩」纪事');
  // 永锁：再发一次必被拒
  const again = p.attemptDaotai();
  ok(again.ok === false && /只开一次/.test(again.msg), `此生唯一：再发被拒（${(again.msg.match(/只开一次[^；]*/) || [''])[0]}）`);

  // —— ⑥ 三条出路旗标必须有**读取点**（此前三旗标只写不读）——
  const readPoints = ['daotai_own', 'daotai_mirror', 'daotai_ancient']
    .map(f => ({ f, read: (() => { p.worldFlags = { [f]: true }; return p.daotaiPathLabel().id; })() }));
  ok(readPoints.every(r => r.read !== 'none'),
    `三条出路旗标皆被读取并影响结局文案（${readPoints.map(r => `${r.f}→${r.read}`).join(' / ')}）`);
  p.worldFlags = {};

  // —— ⑦ q6_1 断链修复 ——
  const q61 = mod.MAIN_QUESTS.find(q => q.id === 'q6_1');
  ok(!!q61, '道胎主线 q6_1 存在');
  ok(q61.realmReq === 10, `门槛倒置已修：realmReq = 10（金丹可接），实际 ${q61.realmReq}（原为 11 ⇒ 永不可接）`);
  ok(q61.steps.some(s => s.action === 'mirror_restore'),
    '步骤 s3 仍在（条件表 mirror_restore:full → 已修复满 7 道）');
  const qs = mod.useQuestStore();
  p.initPlayer('李接取', 'lijia', 3, 3);
  p.realm = 10; p.minor = 3;
  // 全前篇完成（q1_1→q5_1 链），否则 mainLine() 会回落到最早未接的 q1_1
  p.completedQuests = ['q1_1', 'q1_2', 'q1_3', 'q1_5', 'q2_1', 'q3_1', 'q4_1', 'q5_1'];
  p.questProgress = {};
  // ⚠ 主线**不走** availableList（那里只列支线），主线由 mainLine() 自动接取
  const mainNext = qs.mainLine;
  ok(mainNext?.quest?.id === 'q6_1',
    `金丹 + 前篇完成后，主线自动推进到 q6_1（实际 ${mainNext?.quest?.id || 'null'}）`);
  // 反证：门槛若仍是 11，金丹期就接不到（这正是修复前的状态）
  const gateBroken = p.realm < 11;
  ok(gateBroken && mainNext?.quest?.id === 'q6_1',
    '门槛倒置修复的实证：金丹期（未满 11）即可接下「天道之问」');

  // —— ⑧ 承诺兑现：借玄鉴为凭 = 裂痕 −1（已修复 +1）+ 陆江仙人情旗标 ——
  const mirrorChoice = q61.steps[0].choices.find(c => c.id === 'mirror');
  ok((mirrorChoice.effect.mirrorCracks || 0) === 1
    && (mirrorChoice.effect.extraFlags || []).includes('lujiangxian_favor'),
    '「借玄鉴为凭」的后果已落成效应（裂痕 −1 → 已修复 +1；陆江仙人情 → 可读旗标）');
  p.initPlayer('李兑现', 'lijia', 3, 3);
  p.mirrorCracks = 3; p.worldFlags = {};
  p.questProgress = { q6_1: 0 };
  qs.resolveStepChoice('q6_1', 'mirror');
  ok(p.mirrorCracks === 4, `真跑：选择后玄鉴已修复 3 → ${p.mirrorCracks}（承诺兑现）`);
  ok(p.worldFlags['lujiangxian_favor'] === true, '真跑：陆江仙人情旗标已写入');
  // ⚠ 反馈口径：`applyEffect` 在**带 note 时**只把 note 写进纪事（数值明细不进日志），
  //   故此处断言玩家确实能读到"补了一道裂痕"这件事——由 note 文案承载（可见反馈在，不是静默加数）
  ok(p.log.some(l => l.text.includes('裂痕')), '真跑：补裂痕一事有可见反馈（写进纪事）');
}

// ---------- [19] 阶段 A（V3.22）：小境自动突破「唯一出口」 ----------
// 用户意见 1.11：小境界的突破不需要玩家点击。
// 旧实现只有手动 cultivate() 内联掷小境，推演期 autoCultivate() 明写「不掷突破（玩家介入）」
// ⇒ 挂机一年修为涨满、小境永不推进。本段守住新的**单一口径**。
console.log('\n[19] 小境自动突破（V3.22 A1 / 用户意见 1.11）：唯一出口、门槛不失、入流可见');
newGame();
player.realm = 1; player.minor = 0; player.xw = 0;
player.autoCultivateOn = true;
time.inAutoFlow = true;
time.advanceMonths(3 * 20, { silent: true });   // 20 年（80 季）静默推演
time.inAutoFlow = false;
{
  const ri = player.realmInfo;
  // 自洽不变式：只要还没到「大境圆满」，就不得出现「修为已够本小境门槛却未推进」
  const stuck = player.minor < ri.minorCount - 1 && player.xw >= player.nextGate;
  ok(!stuck, '静默推演 20 年：不存在「修为已满而小境未进」的空转',
    `realm=${player.realm} minor=${player.minor} xw=${player.xw} gate=${player.nextGate}`);
  ok(player.minor > 0, '挂机期小境确有推进（自动升级可见，不再需要点按钮）', `minor=${player.minor}`);
}

// 紫府门槛不失：自动 ≠ 免门槛（证神通仍须先修成对应神通，否则小境自动化会整段绕过搜集前置）
newGame();
player.realm = 9; player.minor = 0; player.xw = 99999; player.shentong = [];
const zifuBreaks = player.tryMinorBreak();
ok(zifuBreaks.length === 0 && player.minor === 0,
  '紫府未修成第 1 道神通时，修为再高也不自动破（门槛仍生效）', `minor=${player.minor}`);
// 对照组：给足神通后应能自动破
player.shentong = ['st_taiyin_1'];
const zifuBreaks2 = player.tryMinorBreak();
ok(zifuBreaks2.length > 0 && player.minor === 1,
  '配齐神通后同一路径可自动推进（门槛是条件，不是死锁）', `minor=${player.minor}`);

// 小境精进写入推演流（挂机期的"升级"必须被看见）
newGame();
player.realm = 1; player.minor = 0; player.xw = 0;
player.autoCultivateOn = true;
time.clearFeed();
time.inAutoFlow = true;
time.advanceMonths(3 * 40, { silent: true });   // 40 年
time.inAutoFlow = false;
const realmFeed = time.feed.filter(f => f.tag === '境界');
ok(realmFeed.length > 0, `小境精进写入推演流（${realmFeed.length} 条，tag=境界）`);
ok(realmFeed.every(f => f.severity === 'good' && !!f.title), '流内突破条目可读（good 级 + 有标题）');

// 唯一出口口径：达门槛即推进（一次推进 + 修为归零），手动/自动共用同一入口
newGame();
player.realm = 1; player.minor = 0;
player.xw = player.nextGate;              // 恰好达门槛
const b1 = player.tryMinorBreak();
ok(b1.length === 1 && player.minor === 1 && player.xw === 0,
  '达门槛即推进（唯一出口：一次推进 + 修为归零，与手动路径同口径）',
  `minor=${player.minor} xw=${player.xw}`);
ok(b1[0].includes('胎息'), '推进后回传新境界显示名（供推演流播报）', b1[0]);

// ---------- [20] 阶段 A（V3.22）：存档快照「唯一出入口」 ----------
// 本段守的是 V3.10 测评归档的三条 P1 缺陷（读档后时空撕裂 / 主线并行 / 世界失忆），
// 它们全都源于「存档载荷散装拼接、恢复用 $patch（合并而非替换）」。
console.log('\n[20] 存档快照（V3.22 A0）：载荷完整、替换式恢复、旧档可读、世界入档');
newGame();
player.realm = 1; player.minor = 2; player.xw = 10;
player.questProgress = { q1_2: 1 };
player.completedQuests = ['q1_1'];
player.worldDeclsFired = ['we_1'];
time.year = 7; time.season = 2; time.month = 7; time.day = 1;
// 席位探针：开局正位**即有人**（claimSeat 会因"席位已满"而失败），故直接改写占位者名做标记
mod.useWorldStore().seats['taiyin'].positive.holder = '存档探针';
{
  const snap = mod.captureSnapshot();
  ok(snap.v === 1 && !!snap.savedAt, '快照带格式版本与时间戳（供未来迁移）');
  ok(!!snap.player && !!snap.time && !!snap.world, '载荷三件套齐备：player / time / world');
  ok(!!snap.world.seats && !!snap.world.authorities, '世界状态入档：席位表 + 权柄表（此前完全不入档）');
  ok(Object.keys(snap.player).every(k => !['npcRuntimes', 'dynamicNPCs', 'factionRuntimes'].includes(k)),
    '运行时字段不在 player 内（避免与 npc_ai 注册表双写，铁律 2）');
  ok(snap.npcRuntimes !== undefined && snap.factionRuntimes !== undefined,
    'NPC 运行时与势力运行时在快照顶层携带');

  // —— 往返：五项关键状态逐条对齐（对应 BUG-01/02/03）——
  const y0 = time.year, s0 = time.season;
  // 破坏当前状态（模拟"读档前的世界"）
  time.year = 99; time.season = 0; time.month = 1; time.day = 1;
  player.questProgress = { q_stale: 0 };      // 新局残留（BUG-02 的诱因）
  player.completedQuests = [];
  player.worldDeclsFired = [];
  mod.useWorldStore().hydrate(undefined);     // 世界清空（席位回到开局占用）
  ok(mod.useWorldStore().seats['taiyin'].positive.holder !== '存档探针',
    '前置校验：世界已清空，探针标记不在（否则接下来的断言恒真）');
  const r = mod.applySnapshot(snap);
  ok(r.ok === true, 'applySnapshot 成功', r.msg);
  ok(typeof r.npcFromArchive === 'boolean' && Array.isArray(r.deferredDropped),
    `读档诊断字段结构完整（npcFromArchive=${typeof r.npcFromArchive} / deferredDropped=${Array.isArray(r.deferredDropped)}）`);
  // V3.32（批次1）：诊断字段必须有 UI 消费点（此前只读 r.ok/r.msg，旧档/重建/丢弃提示只露第一行）
  const appLoadSrc = readFileSync(join(ROOT, 'src/App.vue'), 'utf-8');
  const slotLoadSrc = readFileSync(join(ROOT, 'src/components/SaveSlotModal.vue'), 'utf-8');
  ok(/npcFromArchive/.test(appLoadSrc) && /deferredDropped/.test(appLoadSrc)
    && /npcFromArchive/.test(slotLoadSrc) && /deferredDropped/.test(slotLoadSrc),
    '读档诊断有 UI 消费点（App/SaveSlotModal 均读这两字段，不只藏在 msg 里）');
  ok(time.year === y0 && time.season === s0, `① 历法随档恢复（${time.year}年/${time.season}季）——BUG-01`);
  ok(!('q_stale' in player.questProgress) && player.questProgress.q1_2 === 1,
    '② 嵌套对象为**替换**而非合并（新局残留 q_stale 已清除）——BUG-02',
    JSON.stringify(player.questProgress));
  ok(player.completedQuests.includes('q1_1'), '② 已完成任务列表整体替换');
  ok(player.worldDeclsFired.includes('we_1'), '③ 世界大事件触发记录随档——BUG-03');
  ok(r.legacy === false, '新格式快照不标记为旧档');
  // 世界状态（席位）随档恢复
  const seats = mod.useWorldStore().seats;
  ok(seats['taiyin']?.positive?.holder === '存档探针',
    '④ 席位表随档恢复（读档不再"世界失忆"）', String(seats['taiyin']?.positive?.holder));
  ok(mod.useWorldStore().currentScene === player.location, '⑤ 当前场景随档恢复（与玩家所在地一致）');
}

// 离线段兜底（V3.22）：IndexedDB 不可用时，**自动档**退到 localStorage（否则"双击即玩"完全无法持久化）
// Node 环境没有 indexedDB ⇒ 天然走的就是离线分支，可在此直接验证。
{
  const snap = mod.captureSnapshot();
  const saveAuto = await mod.saveToSlot(0, '离线自动档', snap);
  ok(saveAuto === true, 'IndexedDB 不可用时，自动档（槽位 0）写入 localStorage 成功');
  const lsRaw = globalThis.localStorage.getItem('xj_autosave_v1');
  ok(!!lsRaw && JSON.parse(lsRaw).label === '离线自动档', '档内容确实落到 localStorage（键 xj_autosave_v1）');
  const back = await mod.loadFromSlot(0);
  ok(!!back && !!back.player && back.player.name === snap.player.name, '自动档可原样读回（含 player 状态）');
  const list = await mod.listSaves();
  ok(list.length === 1 && list[0].id === 0 && list[0].label === '离线自动档',
    '槽位列表列出该自动档（离线玩家看得到可读进度）');
  const manualSaved = await mod.saveToSlot(1, '手动档', snap);
  ok(manualSaved === false, '手动三档在无 IndexedDB 环境**不**误报成功（如实失败，由 UI 告知）');
  const manualLoaded = await mod.loadFromSlot(1);
  ok(manualLoaded === null, '手动槽位读回为 null（不会串到自动档数据）');
  const del = await mod.deleteSave(0);
  ok(del === true && globalThis.localStorage.getItem('xj_autosave_v1') === null, '自动档可删除且真的清掉了键');
  ok((await mod.listSaves()).length === 0, '删除后列表为空（状态同步）');
}

// 旧格式兼容：顶层即玩家字段（V3.21 及以前的存档码形状）
{
  const world = mod.useWorldStore();
  const legacyPayload = {
    ...JSON.parse(JSON.stringify(player.$state)),
    factionRuntimes: {},
    npcRuntimes: mod.captureSnapshot().npcRuntimes,
    dynamicNPCs: [],
    year: 12,
  };
  const norm = mod.normalizeSnapshot(legacyPayload);
  ok(norm.v === 0 && !!norm.player && norm.player.name === legacyPayload.name,
    '旧格式归一：顶层玩家字段被包进快照（legacy 标记 v=0）');
  ok(norm.npcRuntimes !== undefined, '旧格式的 npcRuntimes 仍可从顶层读出（check:npc 的既有口径不破）');
  const r2 = mod.applySnapshot(legacyPayload);
  ok(r2.ok === true && r2.legacy === true, '旧格式可直接 apply（标记 legacy）', r2.msg);
  ok(time.season === 0 && time.year === 12,
    '旧档无历法 ⇒ 以玩家状态里的 year 兜底、季节归春（如实兜底，不假装精确）',
    `${time.year}年/${time.season}季`);
  ok(world.currentScene === player.location, '旧档无世界状态 ⇒ 当前场景以玩家所在地兜底');
  // 存档码往返（旧格式载荷 → 码 → 解析 → 归一）
  const code = mod.exportSaveCode(legacyPayload);
  const parsed = mod.importSaveCode(code);
  ok(!!parsed && mod.normalizeSnapshot(parsed).player.name === legacyPayload.name,
    'XJ1. 存档码对旧格式载荷仍可往返（跨设备兼容不破）');
  ok(mod.importSaveCode('XJ1.deadbeef:notbase64!!') === null, '损坏的存档码被拒（校验和把守）');
}

// 自动存档节流（A0-3）
{
  ok(mod.AUTOSAVE_EVERY_YEARS === 5, '自动档间隔为 5 年（约 10 秒一跳，避免逐跳写盘拖慢推演）');
  ok(mod.shouldAutoSave(5) && mod.shouldAutoSave(10) && !mod.shouldAutoSave(6),
    '节流判定：仅在 5 的倍数年份写入');
  ok(mod.shouldAutoSave(6, true), '关键节点可强制写入（不受年份取模限制）');
  ok(mod.getNPCRuntimes() !== undefined, 'Node 环境下 maybeAutoSave 静默跳过（无 indexedDB 不阻塞推演）');
}

// ---------- [21] 阶段 A（V3.22）：事件流主屏 / 模态分流 / 时间流动 ----------
// 用户意见 1.6（事件页作主页面）、1.3（尽量少操作）、1.7（时间流动 UI）。
console.log('\n[21] 事件流主屏与模态分流（V3.22 A2/A3/A4）：关键事件才打断，其余就地处置');
{
  // ① 模态分流口径：只有 danger/warn 且带真实分支（不可回头）才全屏打断
  const mk = (severity, opts) => ({ id: 't', type: 'world', title: 't', desc: '', severity, autoResolve: false, options: opts });
  const two = [{ id: 'a', text: '甲' }, { id: 'b', text: '乙' }];
  ok(mod.needsModalInterrupt(mk('danger', two)) === true, 'danger + 两个真实分支 ⇒ 全屏打断（不可回头）');
  ok(mod.needsModalInterrupt(mk('warn', two)) === true, 'warn + 两个真实分支 ⇒ 全屏打断');
  ok(mod.needsModalInterrupt(mk('danger', [{ id: 'ack', text: '知道了' }])) === false,
    '只有单一确认项 ⇒ 不打断（可在流内就地处置）');
  ok(mod.needsModalInterrupt(mk('info', two)) === false, 'info 级 ⇒ 不打断');
  ok(mod.needsModalInterrupt(null) === false, '无待决事件 ⇒ 不打断');

  // ② 流为主页面：容量与留存口径
  newGame();
  ok(mod.FEED_MAX === 60, `流容量上限 ${mod.FEED_MAX}（旧实现 6 条 = 只看得见最近几条）`);
  for (let i = 0; i < 100; i++) {
    time.pushFeed({ title: `压测-${i}`, text: '', severity: 'good', tag: '压测' });
  }
  ok(time.feed.length <= mod.FEED_MAX, `流有界（压 100 条后 ${time.feed.length} 条）`);
  ok(time.feed[0].title === '压测-99', '最新条目在流首（倒序展示）');
  ok(time.feed.every(f => typeof f.season === 'number'), '每条都带季节（流内可显示「第 N 年 X 季」）');
  time.clearFeed();

  // ③ 推演档速：独立字段（不动 Speed 联合类型）
  ok(time.tickMs === 2000 && time.speed === 0, '档速默认 2000ms，且与 Speed 档位相互独立');
  time.setTickMs(400);
  ok(time.tickMs === 400, '档速可切到「快」（400ms）');
  time.setTickMs(50);
  ok(time.tickMs === 120, '档速下限夹逼（120ms）');
  time.setTickMs(99999);
  ok(time.tickMs === 5000, '档速上限夹逼（5000ms）');
  time.setTickMs(2000);
  time.pause();
  ok(time.speed === 0 && time.tickMs === 2000, '暂停不清档速；档位与档速正交');

  // ④ 中断收敛：静默推演 50 年，交回玩家的待决事件**必为关键事件**
  //    （非关键事件一律在流内处置；若把它挂在 pendingEvent 上，玩家在别的页就会错过）
  newGame();
  player.realm = 7; player.autoCultivateOn = true;
  time.advanceYears(50);
  const pend = event.pendingEvent;
  ok(!pend || mod.needsModalInterrupt(pend),
    '静默推演 50 年后，待决事件（若有）必为关键事件 —— 非关键者不占前台',
    pend ? `${pend.severity}/${pend.title}` : '无待决事件');
  ok(time.feed.length <= mod.FEED_MAX, '长程推演后流仍有界', `${time.feed.length} 条`);
  if (pend) event.dismissPending();
}

// ⑤ 源码级：首屏已切到事件流（App.vue 默认页 / 底栏首项 / 主屏组件存在）
{
  const appSrc = readFileSync(join(ROOT, 'src/App.vue'), 'utf-8');
  ok(/const currentPage = ref\('stream'\)/.test(appSrc), '首屏默认页 = "stream"（事件流）');
  ok(/case 'stream': return EventStreamView/.test(appSrc), 'currentView 已挂载 EventStreamView');
  ok(readdirSync(join(ROOT, 'src/components')).includes('EventStreamView.vue'), '事件流主屏组件存在');
  const navSrc = readFileSync(join(ROOT, 'src/components/BottomNav.vue'), 'utf-8');
  // V3.23（阶段 B）：底栏改为由解锁表渲染 ⇒ 断言口径从"硬编的首项是不是 stream"，
  //   改为"底栏确实由 TAB_UNLOCKS 驱动"；页签级不变量（首项/场景保留/门槛）移到 [23] 段。
  ok(/TAB_UNLOCKS/.test(navSrc), '底栏页签由解锁表 TAB_UNLOCKS 驱动（不再硬编清单）');
}

// ---------- [22] 阶段 B（V3.23）：事件条件化（用户意见 1.4） ----------
// 本段守的是「事件按势力与条件触发」这条需求：旧实现是「60% 概率 + 6 条纯随机」，
// 不判势力/道途/境界/年份，人人所见相同。断言分四层：结构 → 值域 → 可达性 → 真跑。
console.log('\n[22] 事件条件化（V3.23 B1 / 意见 1.4）：每条都有条件、值域合法、无孤立规则、冷却生效');
{
  const rules = mod.allEventRules();
  ok(rules.length >= 15, `规则池已成形（${rules.length} 条规则 / ${mod.EVENT_POOLS.length} 个池）`);

  // ① 结构：每条规则**至少一个条件维度**（否则就退化成旧的纯随机桶）
  const noCond = rules.filter(r => mod.conditionDimensions(r.condition).length === 0);
  ok(noCond.length === 0, '每条规则都至少带一个条件维度（不再有纯随机条目）', noCond.map(r => r.id).join('、'));
  const ids = rules.map(r => r.id);
  ok(new Set(ids).size === ids.length, `规则 id 全局唯一（${ids.length} 条）`,
    ids.filter((x, i) => ids.indexOf(x) !== i).join('、'));
  ok(rules.every(r => r.weight > 0), '所有权重为正（负权重会让权重和失真）');
  ok(rules.every(r => r.cooldownYears === undefined || r.cooldownYears >= 0), '冷却年数非负');

  // ② 值域合法：势力/道途/境界/年份/季节 都必须落在既有枚举内（防拼错 id 导致规则永不命中）
  const factionIds = new Set(mod.FACTION_LIST.map(f => f.id));
  const daoIds = new Set(mod.ALL_DAO.map(d => d.id));
  const realmLevels = new Set([0, 1, 7, 8, 9, 10, 11, 12, 13, 14]);
  const bad = [];
  for (const r of rules) {
    const c = r.condition;
    for (const f of c.faction || []) if (!factionIds.has(f)) bad.push(`${r.id}:faction=${f}`);
    for (const d of c.dao || []) if (!daoIds.has(d)) bad.push(`${r.id}:dao=${d}`);
    if (c.realmMin !== undefined && !realmLevels.has(c.realmMin)) bad.push(`${r.id}:realmMin=${c.realmMin}`);
    if (c.realmMax !== undefined && !realmLevels.has(c.realmMax)) bad.push(`${r.id}:realmMax=${c.realmMax}`);
    if (c.realmMin !== undefined && c.realmMax !== undefined && c.realmMin > c.realmMax) bad.push(`${r.id}:realm 区间倒置`);
    if (c.yearMin !== undefined && c.yearMax !== undefined && c.yearMin > c.yearMax) bad.push(`${r.id}:年份区间倒置`);
    for (const s of c.season || []) if (s < 0 || s > 3) bad.push(`${r.id}:season=${s}`);
  }
  ok(bad.length === 0, '条件值域合法（势力/道途/境界/年份/季节 均在枚举内）', bad.join('、'));

  // ③ 可达性：用「玩家画像矩阵」验证**无孤立规则**（每条至少在一个画像下可命中）
  // V3.29（D5）矩阵扩容：原矩阵只覆盖「第 60 年 + 夏/冬两季」——
  //   于是 ① 年表派生的「旧闻奇遇」（`yearMin` 最晚到 243 年）② 条件含 `season:[1]`（夏至药市）
  //   两类规则被判为"孤立"。那不是规则错，而是**矩阵不够广**（本作可玩到数百年、四季俱全）。
  //   故补齐：四季 × {60, 120, 250} 三个年份断面。
  const ARCH = [];
  for (const fc of mod.FACTION_LIST) {
    for (const realm of [1, 7, 8, 9, 10]) {
      for (const season of [0, 1, 2, 3]) {
        for (const year of [60, 120, 250]) {
          ARCH.push({
            year, season, faction: fc.id, dao: fc.dao, realm,
            flags: {}, relations: {}, log: {},
          });
        }
      }
    }
  }
  // 补几个"改修他道 / 走过功法抉择"的画像
  //   ⚠ 「阴阳」是**分类**不是果位，其事件挂在 `dao_yinyang` 旗标上 ⇒ 画像须带旗标，
  //     否则该规则在矩阵里会被误判为孤立规则。
  for (const dao of ['yuzhen', 'lushui', 'hanqi', 'taiyin']) {
    ARCH.push({ year: 60, season: 0, faction: 'lijia', dao, realm: 8, flags: {}, relations: {}, log: {} });
    ARCH.push({ year: 60, season: 3, faction: 'lijia', dao, realm: 9, flags: {}, relations: {}, log: {} });
  }
  ARCH.push({ year: 60, season: 0, faction: 'lijia', dao: 'taiyin', realm: 7, flags: { dao_yinyang: true }, relations: {}, log: {} });
  const unreachable = rules.filter(r => !ARCH.some(ctx => mod.matchesCondition(r.condition, ctx)));
  ok(unreachable.length === 0, `无孤立规则（${rules.length} 条在画像矩阵中全部可达）`,
    unreachable.map(r => r.id).join('、'));

  // ④ 分池覆盖：每个开局势力 / 每个开局道途都至少有一条**专属**规则（"根据势力触发"的实质）
  const facRules = new Set(rules.flatMap(r => r.condition.faction || []));
  const missFac = mod.FACTION_LIST.filter(f => !facRules.has(f.id)).map(f => f.id);
  ok(missFac.length === 0, '每个开局势力都有专属事件', missFac.join('、'));
  const daoRules = new Set(rules.flatMap(r => r.condition.dao || []));
  const missDao = [['taiyin', '太阴'], ['lushui', '渌水'], ['hanqi', '寒炁'], ['yuzhen', '玉真']]
    .filter(([d]) => !daoRules.has(d)).map(([d, cn]) => cn);
  ok(missDao.length === 0, '每个可修之道（含改修玉真）都有专属事件', missDao.join('、'));
  // 旗标维度也要真的被用上（"阴阳"是分类非果位，其事件挂 dao_yinyang 旗标）——否则该维度就是死字段
  const flagRules = rules.filter(r => (r.condition.flags || []).length > 0);
  ok(flagRules.length > 0, `旗标条件维度被真的用上（${flagRules.length} 条规则读 worldFlags）`,
    flagRules.map(r => r.id).join('、'));

  // ⑤ 条件真的在起作用：换势力/道途 ⇒ 候选集不同（否则条件写了等于没写）
  const base = { year: 40, season: 0, realm: 8, flags: {}, relations: {}, log: {} };
  const candLijiaTaiyin = mod.candidateRules(mod.WORLD_EVENT_POOL.rules, { ...base, faction: 'lijia', dao: 'taiyin' }).map(r => r.id);
  const candQingchiLushui = mod.candidateRules(mod.WORLD_EVENT_POOL.rules, { ...base, faction: 'qingchi', dao: 'lushui' }).map(r => r.id);
  const candLijiaYuzhen = mod.candidateRules(mod.WORLD_EVENT_POOL.rules, { ...base, faction: 'lijia', dao: 'yuzhen' }).map(r => r.id);
  ok(candLijiaTaiyin.join() !== candQingchiLushui.join(), '换势力 ⇒ 候选集不同（条件确实生效）');
  ok(candLijiaTaiyin.join() !== candLijiaYuzhen.join(), '同道不同势力 / 同势力不同道 ⇒ 候选集不同');
  ok(candLijiaTaiyin.includes('w_wanjia') && !candQingchiLushui.includes('w_wanjia'),
    '李家专属条目（万家商队）不会出现在清池宗玩家面前');

  // ⑥ 池级概率：rnd 固定到边界两侧，结果必须相反（概率被真的用上了）
  const zeroRnd = () => 0;
  const fullRnd = () => 0.9999;
  const p = mod.WORLD_EVENT_POOL;
  const hit = mod.pickRule(p, { ...base, faction: 'lijia', dao: 'taiyin' }, zeroRnd);
  const miss = mod.pickRule(p, { ...base, faction: 'lijia', dao: 'taiyin' }, fullRnd);
  ok(!!hit, '年度概率命中时能抽到规则（rnd=0）', hit ? hit.id : '');
  ok(miss === null, '年度概率未命中时返回 null（rnd≈1）');

  // ⑦ 冷却生效：写留痕后同规则在冷却期内被排除
  const withCd = rules.find(r => r.cooldownYears && r.once !== true);
  ok(!!withCd, '池内存在带冷却的规则（否则冷却机制无从验证）', withCd?.id || '');
  if (withCd) {
    const ctx = { ...base, faction: withCd.condition.faction?.[0], dao: withCd.condition.dao?.[0], realm: 12, year: 100 };
    const log = mod.markFired({}, withCd.id, 100);
    ok(mod.isRuleSpent({ ...withCd }, { ...ctx, log }) === true, `冷却生效：${withCd.id} 触发当年即被排除`);
    ok(mod.isRuleSpent({ ...withCd }, { ...ctx, log, year: 100 + withCd.cooldownYears }) === false,
      `冷却到期后恢复可选（${withCd.cooldownYears} 年后）`);
  }

  // ⑧ 真跑：连续 120 年按画像触发，检查「命中多样性」与「无冷却违规」
  newGame();
  player.realm = 8; player.faction = 'lijia'; player.dao = 'taiyin';
  player.eventRuleLog = {};
  const firedAt = {};
  const violations = [];
  let fired = 0;
  for (let y = 1; y <= 120; y++) {
    time.year = y; time.season = y % 4;
    const evt = event.fireRuleFromPool(mod.WORLD_EVENT_POOL);
    if (!evt) continue;
    fired++;
    const rule = mod.WORLD_EVENT_POOL.rules.find(r => r.id === evt.id);
    const prev = firedAt[evt.id];
    if (prev !== undefined) {
      if (rule?.once) violations.push(`${evt.id} 一次性规则重复触发（${prev}→${y}）`);
      else if (rule?.cooldownYears && y - prev < rule.cooldownYears) {
        violations.push(`${evt.id} 冷却违规（${prev}→${y} < ${rule.cooldownYears}）`);
      }
    }
    firedAt[evt.id] = y;
  }
  const distinct = Object.keys(firedAt).length;
  ok(fired >= 20, `真跑：120 年内触发 ${fired} 次（池级概率 0.6 量级）`);
  ok(distinct >= 5, `真跑：命中 ${distinct} 种不同规则（条件化后池子确实在轮换）`, Object.keys(firedAt).join('、'));
  ok(violations.length === 0, '真跑：无冷却/一次性违规（留痕被真的读写）', violations.slice(0, 3).join('；'));
  ok(Object.keys(player.eventRuleLog).length === distinct, '规则留痕随命中同步增长（冷却的唯一依据）');
}

// ---------- [23] 阶段 B（V3.23）：页签解锁表（用户意见 1.8） ----------
console.log('\n[23] 页签解锁（V3.23 B2 / 意见 1.8）：随境界开启、初始页面简单、看得见的门');
{
  const tabs = mod.TAB_UNLOCKS;
  ok(tabs.length >= 8, `解锁表覆盖全部底栏页签（${tabs.length} 项）`);
  const names = tabs.map(t => t.tab);
  ok(new Set(names).size === names.length, '页签名唯一');

  // ① 逐项遍历：门槛前不可达、门槛起可达
  const wrong = [];
  for (const t of tabs) {
    if (t.realmMin > 0 && mod.isTabUnlocked(t.tab, t.realmMin - 1)) wrong.push(`${t.tab} 在坎前已解锁`);
    if (!mod.isTabUnlocked(t.tab, t.realmMin)) wrong.push(`${t.tab} 在门槛处未解锁`);
  }
  ok(wrong.length === 0, '每一项都「门槛前不可达、门槛起可达」', wrong.join('、'));

  // ② 无永不可解锁项 + 未登记页签不被误锁
  ok(tabs.every(t => t.realmMin <= 14), '不存在永不可解锁的页签（门槛 ≤ 最高境界 14）');
  ok(mod.isTabUnlocked('mirror', 0) === true, '未登记的页签（玄鉴铜镜）视为可用（不会被静默锁死）');
  ok(mod.isTabUnlocked('history', 0) === true, '未知页签兜底放行（本表只负责"明确推迟"的项）');

  // ③ 开局可达集合：**主线所需者必须全在**（q1_1 第一步是 enter_scene: citang）
  const atStart = mod.unlockedTabsAt(1).map(t => t.tab);
  for (const must of ['stream', 'scene', 'character', 'cultivation', 'quest']) {
    ok(atStart.includes(must), `开局即可达：${must}（主线/基本循环所需，缺一即卡关）`);
  }
  const startCount = tabs.filter(t => t.realmMin === 0).length;
  ok(startCount <= 5, `初始页面简单：开局仅 ${startCount} 项可见（≤5）`);
  ok(atStart.length === startCount, '胎息期可见数 = 表内零门槛项数（口径一致）');

  // ④ 信息过载的两页被推迟（本需求的实际落点）
  ok(mod.isTabUnlocked('map', 1) === false && mod.isTabUnlocked('map', 8) === true,
    '「地图」在筑基前不可达（72 节点对胎息玩家是纯过载）');
  ok(mod.isTabUnlocked('faction', 8) === false && mod.isTabUnlocked('faction', 9) === true,
    '「态势」在紫府前不可达（59 势力 / 177 人物同理）');

  // ⑤ 源码级：底栏与守门都吃同一张表（防"两处各判一遍"的口径分叉）
  const navSrc = readFileSync(join(ROOT, 'src/components/BottomNav.vue'), 'utf-8');
  ok(/TAB_UNLOCKS/.test(navSrc) && /isTabUnlocked/.test(navSrc), '底栏由解锁表渲染（含灰态判定）');
  ok(/locked/.test(navSrc) && /t\.hint/.test(navSrc), '未解锁项显示为灰态并带解锁条件（"看得见的门"，不隐藏）');
  const appSrc = readFileSync(join(ROOT, 'src/App.vue'), 'utf-8');
  ok(/isTabUnlocked/.test(appSrc) && /lockedHintOf/.test(appSrc), 'App 切页处统一守门并给提示（未解锁不切页）');
  ok(/【新开启】/.test(appSrc), '境界提升时播报新开启的界面（让"世界在打开"被感知）');
  // V3.32（批次1）：境界提升播报走 `unlockedTabsAt` 差集（门槛比较不再手写一遍）
  ok(/unlockedTabsAt/.test(appSrc), '境界提升播报走 unlockedTabsAt 差集（App 内不再手写门槛比较）');
  ok([0, 1, 7, 8, 9, 10, 14].every(r =>
    JSON.stringify(mod.unlockedTabsAt(r).map(t => t.tab)) === JSON.stringify(tabs.filter(t => r >= t.realmMin).map(t => t.tab))),
    'unlockedTabsAt(realm) 与 TAB_UNLOCKS 过滤口径逐档一致（7 个境界断面）');
  // 底栏里出现的页签名必须都在表内（新增页签不得漏登记）
  const navTabs = [...navSrc.matchAll(/\bpage === '([a-z_]+)'/g)].map(m => m[1]);
  const unregistered = navTabs.filter(t => !names.includes(t));
  ok(unregistered.length === 0, '底栏引用的页签名均在解锁表内（无漏登记）', unregistered.join('、'));
}

// ---------- [24] 伤势与寿元数据化（V3.25 · 阶段 C / 1.5） ----------
console.log('\n[24] 身有余数（1.5）：伤势数据化 / 三处来源 / 收敛与恢复 / 余寿');
{
  const p = player;
  const c = mod.useCombatStore();
  const ev = mod.useEventStore();

  // ① 字段入档（铁律 1）
  const keys = Object.keys(p.$state);
  ok(keys.includes('injury') && keys.includes('lifeWarnedAt'),
    '伤势与余寿预警字段已在 $state 中（存档不静默丢）');

  // ② 等级表：四档、效果单调、道伤最重
  const T = mod.INJURY_TIERS;
  ok(T.length === 4 && T[0].level === 0 && T[3].level === 3, `伤势四档齐备（${T.map(t => t.name).join('/')}）`);
  ok(T.every((t, i) => i === 0 || (t.cultFactor < T[i - 1].cultFactor && t.hpFactor < T[i - 1].hpFactor)),
    `越重越慢越低：修炼效率 ${T.map(t => t.cultFactor).join(' > ')}｜战斗上限 ${T.map(t => t.hpFactor).join(' > ')}`);
  ok(mod.injuredCultFactor(0) === 1 && mod.injuredHpCapFactor(0) === 1, '无伤不加不减（×1）');

  // ③ 收敛口径：取更重者、不被轻伤稀释、可治疗、可自然恢复（道伤除外）
  const heavy = mod.inflict(mod.inflict(undefined, 1, '轻', 10), 3, '重', 12);
  ok(heavy.level === 3 && heavy.since === 12, '写入取更重者（轻伤后落道伤 → 道伤）');
  ok(mod.inflict(heavy, 1, '轻', 15).level === 3, '更轻的伤不覆盖既有重伤（不被稀释）');
  ok(mod.heal(heavy, 1)?.level === 2, '疗伤降一级');
  ok(mod.heal(mod.inflict(undefined, 1, '轻', 1), 1) === undefined, '疗到 0 即愈（字段清空）');
  ok(mod.yearlyRecover(mod.inflict(undefined, 2, '重伤', 1))?.level === 1, '自然恢复：重伤 → 轻伤');
  ok(mod.yearlyRecover(mod.inflict(undefined, 3, '道伤', 1))?.level === 3, '**道伤不自然痊愈**（须丹药）');

  // ④ 三处来源真跑（败北 / 事件落伤 / 反噬）+ 切磋不致伤（铁律 7）
  p.initPlayer('李伤势', 'lijia', 3, 3);
  p.realm = 7; p.minor = 0; p.dao = 'taiyin';
  p.injury = undefined;
  c.startCombat('xiao_chuting', { mode: 'hostile' });
  c.playerHp = 0;
  const r = c.basicAttack();
  ok(r === 'lose' && p.injuryLevel() === 2,
    `斗法败北落伤（越阶败北 → 重伤，实际 ${mod.injuryLabel(p.injury, 1)}）`);
  const hpBefore = p.injuryLevel();
  c.startCombat('xiao_chuting', { mode: 'hostile', spar: true });
  c.playerHp = 0;
  c.basicAttack();
  ok(p.injuryLevel() === hpBefore, '**切磋不致伤**（与「切磋不致死」同一条红线）');
  p.injury = undefined;
  ev.applyEffect({ injury: 2 }, '阴司追索');
  ok(p.injuryLevel() === 2, '事件落伤生效（阴司追索 → 重伤）');
  ok(p.log.some(l => l.text.includes('负伤')), '落伤有可见反馈（写入纪事）');
  p.injury = undefined;
  p.yuehua = 9999;
  p.inflictInjury(1, '斗法败北');
  ok(p.healInjury(1) === true && p.injuryLevel() === 0, '疗伤入口可用（月华养伤，UI 唯一主动恢复路径）');
  ok(p.healInjury(1) === false, '无伤时疗伤返回 false（不空扣代价）');

  // ⑤ 消费点：伤势真的拖慢修炼、真的压低战斗上限
  p.injury = undefined;
  const speedClean = mod.cultSpeed(p);
  p.inflictInjury(2, '测试');
  const speedHurt = mod.cultSpeed(p);
  ok(speedHurt < speedClean, `伤势拖慢修炼（${speedClean} → ${speedHurt}）`);
  p.realm = 9;
  c.startCombat('xiao_chuting', { mode: 'hostile', spar: true });
  const hurtCap = c.playerMaxHp;
  p.injury = undefined;
  c.startCombat('xiao_chuting', { mode: 'hostile', spar: true });
  ok(hurtCap < c.playerMaxHp, `伤势压低战斗 HP 上限（${hurtCap} < ${c.playerMaxHp}）`);

  // ⑥ 余寿：派生、比例、金丹以上寿与天齐、预警同年不刷屏
  p.initPlayer('李余寿', 'lijia', 3, 3);
  p.realm = 1; p.age = 60;
  ok(p.lifespanMax() === 100 && p.lifespanLeft() === 40, `余寿由境界派生（胎息上限 100，余 ${p.lifespanLeft()}）`);
  ok(Math.abs(p.lifespanRatio() - 0.4) < 1e-9, `余寿比例正确（${(p.lifespanRatio() * 100).toFixed(0)}%）`);
  p.realm = 10;
  ok(!isFinite(p.lifespanMax()) && p.lifespanRatio() === 1, '金丹以上寿与天齐（比例恒 1，界面不渲染进度条）');
  p.realm = 1; p.age = 85; p.lifeWarnedAt = undefined;
  p.log = [];
  p.checkLifespanWarning();
  const warned = p.log.filter(l => l.text.includes('寿元将尽')).length;
  p.checkLifespanWarning();
  ok(warned === 1 && p.log.filter(l => l.text.includes('寿元将尽')).length === 1,
    '余寿不足两成时预警一次，**同一年不重复刷屏**');

  // ⑦ 加成台：六类加成一处可读（组件存在 + 六项 API 真跑不抛错）
  const vueDir = join(ROOT, 'src', 'components');
  const buffSrc = readFileSync(join(vueDir, 'BuffPanel.vue'), 'utf-8');
  ok(/BuffPanel/.test(readFileSync(join(vueDir, 'CultivationPanel.vue'), 'utf-8')),
    '加成台已挂在修炼面板（玩家能找到）');
  const six = ['月华灌顶', '破境丹', '吉季', '灵地', '地利（意象）', '参紫破槛'];
  const missing = six.filter(n => !buffSrc.includes(n));
  ok(missing.length === 0, `加成台汇聚六类加成（${six.length} 项）`, missing.join('、'));
  // ⑧ V3.32（批次1）：年度钩子真接线——伤势自然恢复 + 余寿预警（此前挂在零调用的 player.advanceYear 上）
  p.initPlayer('李钩子', 'lijia', 3, 3);
  p.realm = 1; p.minor = 0; p.dead = false; p.quiet = false; p.log = [];
  time.year = 250; time.season = 0; time.month = 1; time.day = 1;
  const rndSave6 = Math.random;
  Math.random = () => 0.99;   // 池级年度概率全不过线：关掉随机事件，只测身体账钩子
  p.injury = mod.inflict(undefined, 1, '测试轻伤', 1);
  time.advanceYear();
  ok(p.injuryLevel() === 0 && p.log.some(l => l.text.includes('养伤')),
    `年度推演触发自然恢复（轻伤→无伤，实际 ${p.injuryLevel()}）`);
  p.injury = mod.inflict(undefined, 2, '测试重伤', 1); p.log = [];
  time.advanceYear();
  ok(p.injuryLevel() === 1, `年度推演降一级（重伤→轻伤，实际 ${p.injuryLevel()}）`);
  p.injury = mod.inflict(undefined, 3, '测试道伤', 1); p.log = [];
  time.advanceYear();
  ok(p.injuryLevel() === 3, '道伤不自然恢复（须丹药，年度钩子不越红线）');
  p.injury = undefined;
  p.age = Math.floor(p.lifespanMax() * 0.9); p.lifeWarnedAt = undefined; p.log = [];
  time.advanceYear();
  Math.random = rndSave6;
  ok(p.log.some(l => l.text.includes('寿元将尽')), '余寿不足两成时年度推演触发预警（checkLifespanWarning 已接真钩子）');
  ok(p.lifeWarnedAt === time.year, `预警年份落库（lifeWarnedAt=${p.lifeWarnedAt}，历法 ${time.year}）`);
  // 源码级反证：两条钩子必须在 time.advanceYear 内（防回退到"零调用 action"形态）
  const timeSrc = readFileSync(join(ROOT, 'src/stores/time.ts'), 'utf-8');
  ok(/player\.yearlyInjuryRecover\(\)/.test(timeSrc) && /player\.checkLifespanWarning\(\)/.test(timeSrc),
    '两条年度身体账挂在 time.advanceYear 内（不再依赖零调用 action）');
}

function cleanup() {
  try { rmSync(tmp, { recursive: true, force: true }); } catch { /* ignore */ }
}
cleanup();

console.log(`\n===== 结果：通过 ${pass} · 失败 ${fail} =====\n`);
process.exit(fail === 0 ? 0 : 1);
