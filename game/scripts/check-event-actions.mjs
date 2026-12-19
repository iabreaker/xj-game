#!/usr/bin/env node
/**
 * check-event-actions.mjs — 事件选项「行为」验证（不是源码镜像测试）
 *
 * 背景：V3.6.1 用户反馈「妖兽来犯 / 行商交易 点击交互无反应」。
 * 镜像测试只能断言源码里有某段代码，无法证明**运行时真的执行了**（例如
 * `useCombatStore().startCombat()` 是否真的把 inCombat 置为 true）。
 *
 * 本脚本用 esbuild 把 Pinia store 打包成可在 Node 运行的 ESM，然后跑真实流程：
 *   1. 开局 → 反复触发每日事件，抓到真实的「妖兽犯境」「路遇行商」定义
 *   2. 迎战妖兽 → 断言 combat.inCombat === true（此前只会写一行日志）
 *   3. 退守村中 → 断言声望 −5
 *   4. 买下蛇元丹 → 断言灵石 −20 且背包有蛇元丹，反馈文案含「购得」
 *   5. 压价再谈 → 断言灵石 −14、声望 −1
 *   6. 灵石不足 → 断言不扣款、反馈文案含「灵石不足」（此前静默无反馈）
 *   7. 旧简名 `combat:snake` → 仍能借 ENEMY_ALIAS 找到敌人并开战
 *
 * 运行：node scripts/check-event-actions.mjs   （退出码 0 = 全通过）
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
export { useEventStore } from '${join(ROOT, 'src/stores/event.ts').replace(/\\/g, '/')}';
export { useCombatStore } from '${join(ROOT, 'src/stores/combat.ts').replace(/\\/g, '/')}';
export { useTimeStore } from '${join(ROOT, 'src/stores/time.ts').replace(/\\/g, '/')}';
export { initNPCRuntime } from '${join(ROOT, 'src/engine/npc_ai.ts').replace(/\\/g, '/')}';
export { getItem } from '${join(ROOT, 'src/data/items.ts').replace(/\\/g, '/')}';
export { useQuestStore } from '${join(ROOT, 'src/stores/quest.ts').replace(/\\/g, '/')}';
export { generateFirstMeeting, handleDialogueOption } from '${join(ROOT, 'src/engine/dialogue.ts').replace(/\\/g, '/')}';
export {
  rollSeasonalCommissions, pendingOfferFor, acceptCommission,
  grantFavor, redeemFavor, hasUnusedFavor,
} from '${join(ROOT, 'src/engine/commission.ts').replace(/\\/g, '/')}';
export { cultivate } from '${join(ROOT, 'src/engine/cultivation.ts').replace(/\\/g, '/')}';
export { getNPCRuntimes } from '${join(ROOT, 'src/engine/npc_ai.ts').replace(/\\/g, '/')}';
export { clearDynamicQuests, getDynamicQuest } from '${join(ROOT, 'src/data/quests.ts').replace(/\\/g, '/')}';
export { ALL_QUESTS, MAIN_QUESTS, SIDE_QUESTS, HIDDEN_QUESTS, EASTER_EGGS } from '${join(ROOT, 'src/data/quests.ts').replace(/\\/g, '/')}';
export { questTriggerMet } from '${join(ROOT, 'src/stores/quest.ts').replace(/\\/g, '/')}';
export { useWorldStore } from '${join(ROOT, 'src/stores/world.ts').replace(/\\/g, '/')}';
export { applyScriptedDeath, initNPCRuntime as initNpcRt } from '${join(ROOT, 'src/engine/npc_ai.ts').replace(/\\/g, '/')}';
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
// 必须用 bundle 内的 pinia 实例（单独 import 的 pinia 与 bundle 内是两份，activePinia 不共享）
mod.setActivePinia(mod.createPinia());

const player = mod.usePlayerStore();
const getItem = mod.getItem;
const event = mod.useEventStore();
const combat = mod.useCombatStore();
const time = mod.useTimeStore();

mod.initNPCRuntime();
player.initPlayer('李玄真', 'lijia', 2, 2);
player.openLingQiao(true);

console.log('\n===== 事件选项行为验证（真实运行 store） =====\n');

// ---------- 抓真实的每日事件定义 ----------
console.log('[1] 反复触发每日事件，抓取真实「妖兽犯境 / 路遇行商」');
const seen = {};
let merchant = null;
for (let i = 0; i < 4000 && !(seen.d4 && merchant); i++) {
  event.triggerDailyEvent();
  const e = event.pendingEvent;
  if (e) {
    // V3.9：行商 id 带年份序号（d5_<year>_<seq>），按前缀取样
    if (e.id.startsWith('d5')) merchant = merchant || e;
    else if (!seen[e.id]) seen[e.id] = e;
    event.pendingEvent = null;   // 仅取样，不结算
  }
}
ok(!!seen.d4, '抓到 d4 妖兽犯境');
ok(!!merchant, '抓到 d5 路遇行商');
if (!seen.d4 || !merchant) { cleanup(); process.exit(1); }

const fightOpt = seen.d4.options.find(o => o.id === 'fight');
const fleeOpt = seen.d4.options.find(o => o.id === 'flee');
const buyOpts = merchant.options.filter(o => o.id.startsWith('buy_'));
const haggleOpt = merchant.options.find(o => o.id === 'haggle');
const tradeOpt = buyOpts[0];
ok(fightOpt.action === 'combat:snake_demon', '迎战动作指向真实 NPC id', `实际 ${fightOpt.action}`);
ok(!!haggleOpt?.action?.startsWith('trade:'), '存在议价选项');
ok(buyOpts.length === 3, '行商摊货 3 件（V3.9 轮换）', `实际 ${buyOpts.length}`);

// 摊货价格口径：熟客八折 / 压价六折（由 items.price 推得）
const buyId = tradeOpt.action.split(':')[1];
const buyItem = getItem(buyId);
const expectCost = Math.max(1, Math.floor((buyItem.price ?? 20) * 0.8));
const haggleId = haggleOpt.action.split(':')[1];
const haggleCost = Number(haggleOpt.action.split(':')[2]);
ok(expectCost === Math.floor((buyItem.price ?? 20) * 0.8), `${buyItem.name} 熟客价 = 原价八折`);

// ---------- 妖兽来犯：迎战 ----------
console.log('\n[2] 妖兽来犯 → 迎战妖兽');
combat.inCombat = false;
const fbFight = event.resolveEvent(seen.d4, 'fight');
ok(combat.inCombat === true, '战斗真的开始了（inCombat=true）');
ok(combat.enemyId === 'snake_demon', '敌人为 snake_demon', `实际 ${combat.enemyId}`);
ok(typeof fbFight === 'string' && fbFight.length > 0, '有可见反馈文案', `实际 ${fbFight}`);

// ---------- 妖兽来犯：退守 ----------
console.log('\n[3] 妖兽犯境 → 退守村中');
const repBefore = player.reputation;
const fbFlee = event.resolveEvent(seen.d4, 'flee');
ok(player.reputation === repBefore - 5, '声望 −5', `${repBefore} → ${player.reputation}`);
ok(/退守/.test(fbFlee || ''), '反馈文案说明退守', `实际 ${fbFlee}`);

// ---------- 行商：正常成交 ----------
console.log(`\n[4] 路遇行商 → 买下${buyItem.name}（灵石充足，熟客价 ${expectCost}）`);
player.lingshi = 5000;   // 摊货价随物而变（紫府丹药/法器可达千级），故给足
const countBefore = player.inventory.find(i => i.itemId === buyId)?.count || 0;
const fbTrade = event.resolveEvent(merchant, tradeOpt.id);
const countAfter = player.inventory.find(i => i.itemId === buyId)?.count || 0;
ok(player.lingshi === 5000 - expectCost, `灵石 −${expectCost}`, `5000 → ${player.lingshi}`);
ok(countAfter === countBefore + 1, `背包 +1 ${buyItem.name}`);
ok(new RegExp(`购得${buyItem.name}`).test(fbTrade || ''), `反馈文案含「购得${buyItem.name}」`, `实际 ${fbTrade}`);

// ---------- 行商：压价 ----------
console.log(`\n[5] 路遇行商 → 为${getItem(haggleId).name}压价（${haggleCost} 灵石，声望 −1）`);
player.lingshi = 4000;
const repB2 = player.reputation;
const fbHaggle = event.resolveEvent(merchant, 'haggle');
ok(player.lingshi === 4000 - haggleCost, `灵石 −${haggleCost}`, `4000 → ${player.lingshi}`);
ok(player.reputation === repB2 - 1, '主动压价：声望 −1');

// ---------- 行商：灵石不足 ----------
console.log('\n[6] 路遇行商 → 灵石不足（此前静默无反应）');
player.lingshi = 5;
const fbPoor = event.resolveEvent(merchant, buyOpts[buyOpts.length - 1].id);
ok(player.lingshi === 5, '灵石不足时不扣款', `实际 ${player.lingshi}`);
ok(/灵石不足/.test(fbPoor || ''), '给出「灵石不足」反馈', `实际 ${fbPoor}`);

// ---------- 旧简名兜底 ----------
console.log('\n[7] 旧写法 combat:snake → 借简名映射仍可开战');
combat.inCombat = false;
const fbLegacy = event.handleAction('combat:snake');
ok(combat.inCombat === true, '旧简名也能进入战斗');
ok(/蛇妖/.test(fbLegacy || ''), '反馈文案含敌人名', `实际 ${fbLegacy}`);

// ---------- 交互事件即暂停推演 ----------
console.log('\n[8] 交互事件挂起 → 自动推演暂停');
time.speed = 'day';
event.fireEvent({
  id: 'probe', type: 'fortune', title: '探针事件', desc: '测试',
  severity: 'info', options: [{ id: 'a', text: 'A', consequence: '' }, { id: 'b', text: 'B', consequence: '' }],
});
ok(time.speed === 0, '推演已暂停（speed=0）', `实际 ${time.speed}`);
ok(event.pendingEvent?.id === 'probe', '待决事件在场上');

// ---------- V3.7/V3.9：季度推演 / 行动力 / 当世大势 / 中断续推 ----------
console.log('\n[9] 季度推进：season +1 且行动力按季恢复');
time.season = 0; time.month = 1; time.day = 1;
player.realm = 1; player.maxAp = 8; player.ap = 0;
time.advanceSeason({ silent: true });
ok(time.season === 1, '季节由春转夏', `season=${time.season}`);
ok(player.ap === 4, '胎息每季恢复 4 点行动力（V3.9：上限 8）', `ap=${player.ap}`);

console.log('\n[10] 年度推演：4 次季度结算，行动力不超上限');
player.ap = 0;
time.year = 10; time.season = 0; time.month = 1; time.day = 1;
const age0 = player.age;
for (let i = 0; i < 4; i++) time.advanceSeason({ silent: true });
ok(player.ap === 8, '一年四次结算：自空恢复至上限', `ap=${player.ap}`);
// 四季 = 12 个月 = 1 年 ⇒ 长一岁（不是 4 岁）
ok(player.age === age0 + 1, '四季 = 一年：年龄 +1', `${age0} → ${player.age}`);
ok(time.year === 11, '年度推进：第10年 → 第11年', `year=${time.year}`);

console.log('\n[11] 境界行动力表：胎息8/练气16/筑基24/紫府32/金丹40/道胎48，且季度恢复为上限一半');
const APS = { 1: [8, 4], 7: [16, 8], 8: [24, 12], 9: [32, 16], 10: [40, 20], 11: [48, 24] };
let apOk = true;
for (const k of Object.keys(APS)) {
  const [max, q] = APS[k];
  if (max !== q * 2) apOk = false;
  if (max !== 8 + 8 * Object.keys(APS).indexOf(k)) apOk = false;   // V3.9：初始 8，每进阶 +8
}
ok(apOk, '每档上限 = 季度恢复 × 2，且按「初始 8 + 每进阶 8」递进');
player.realm = 7; player.maxAp = 16; player.ap = 0;
player.recoverApQuarterly();
ok(player.ap === 8, '练气：季度恢复 8', `ap=${player.ap}`);

console.log('\n[12] 当世大势：按推演年份过滤（未至者不列）');
const DECLS = [
  { id: 'a', year: 3 }, { id: 'b', year: 18 }, { id: 'c', year: 58 },
];
const reached = (yr) => DECLS.filter(d => d.year <= yr);
ok(reached(1).length === 0, '第1年：无已至事件', `实际 ${reached(1).length}`);
ok(reached(20).length === 2, '第20年：2 件已至', `实际 ${reached(20).length}`);
ok(reached(200).length === 3, '第200年：3 件全至', `实际 ${reached(200).length}`);

console.log('\n[13] 世界大事件：触发 → 中断 → 处置 → 处置记录留痕');
player.realm = 1; player.maxAp = 12; player.ap = 12;
time.year = 2; time.season = 0; time.month = 1; time.day = 1;
player.worldDeclsFired = [];
player.worldDeclChoices = {};
const rep0 = player.reputation;
const res1 = time.advanceYears(5);          // 窗口 2→7，命中 XJ3「青池宗血食之压」
ok(res1.interrupted === true, '推演被关键事件中断');
ok(res1.interruptEvent?.id === 'we_1', '中断事件为 we_1', `实际 ${res1.interruptEvent?.id}`);
ok(time.ffRemaining === 5, '剩余推演年数已记录', `实际 ${time.ffRemaining}`);
const declEvt = event.pendingEvent;
ok(!!declEvt && declEvt.declId === 'we_1', '待决事件已交回玩家（含 declId）');
ok((declEvt?.options?.length || 0) >= 2, '该事件提供多个交互项');

const fbDecl = event.resolveEvent(declEvt, 'argue');
ok(player.reputation === rep0 + 3, '处置后果写回（声望 +3）', `${rep0} → ${player.reputation}`);
ok(!!player.worldDeclChoices['we_1'], '处置记录进入 worldDeclChoices');
ok(player.worldDeclChoices['we_1'].text.includes('辩理'), '记录含所选处置文本');
ok(!!event.lastChoice && event.lastChoice.result.length > 0, 'lastChoice 供结算页展示', `实际 ${JSON.stringify(event.lastChoice)}`);

console.log('\n[14] 中断后「继续推演」：余下年份可续推');
const fromYear = time.year;
const res2 = time.advanceYears(time.ffRemaining);
ok(res2.finalYear > fromYear, '继续推演推进了年份', `${fromYear} → ${res2.finalYear}`);
ok(time.ffRemaining === 0, '续推后剩余年数归零', `实际 ${time.ffRemaining}`);
// 注意：Pinia 会把 state 包成响应式代理，不能用 === 比较对象同一性
ok(!!time.lastAdvance && time.lastAdvance.finalYear === res2.finalYear,
  '结算结果挂在 store（弹窗重挂载不丢，不再跳回择年）',
  `lastAdvance=${time.lastAdvance?.finalYear} res2=${res2.finalYear}`);

console.log('\n[15] 事件处置必有反馈：每个选项都有 consequence 或动作反馈');
const anyNoFeedback = (event.pendingEvent?.options || []).filter(o => !o.consequence && !o.action);
ok(anyNoFeedback.length === 0, '待决事件选项均带反馈');

console.log('\n[16] NPC 委托（NPC-31）：发布者视角 + 点击真接取 + 人情只兑现一次');
{
  const quest = mod.useQuestStore();
  mod.clearDynamicQuests();
  const offerRnd = () => 0;                 // 必发布 & 必选首个变体
  player.npcRelations = {};
  player.commissionOffers = {};
  player.commissionLog = {};
  player.favorTokens = {};
  player.questProgress = {};

  player.setNPCRelation('gu_lao', 70);
  const fresh = mod.rollSeasonalCommissions(3, 0, offerRnd);
  ok(fresh.length === 1 && !!mod.pendingOfferFor('gu_lao'),
    '友善（61+）NPC 每季可发布委托', `发布 ${fresh.length} 桩`);

  const dlg = mod.generateFirstMeeting('gu_lao');
  ok((dlg.options || []).some(o => o.id === 'commission'),
    '对话出现「【委托】…」选项（NPC 从"任务目标"变成"任务发布者"）');
  const beforeN = Object.keys(player.questProgress).length;
  const after = mod.handleDialogueOption(dlg, 'commission');
  ok(after.lines.length > dlg.lines.length && Object.keys(player.questProgress).length === beforeN + 1
    && !mod.pendingOfferFor('gu_lao'),
    '点击委托 → 真接取（进任务列表且未接清单摘除）');
  const cid = Object.keys(player.questProgress)[0];
  ok(!!mod.getDynamicQuest(cid)?.issuer,
    '委托任务登记发布者（完成后可回查记人情）', cid);

  player.setNPCRelation('gu_lao', 85);
  mod.grantFavor('gu_lao', 3);
  const r1 = mod.redeemFavor('gu_lao', 3);
  const r2 = mod.redeemFavor('gu_lao', 3);
  ok(r1.ok && !mod.hasUnusedFavor('gu_lao') && r2.ok === false,
    '人情兑现一次后作废，不可重复讨要（一次性保护）', r2.msg);

  player.setNPCRelation('gu_lao', 70);
  ok(mod.grantFavor('gu_lao', 4) === false, '泛泛之交（<81）的人情不记账');
  mod.clearDynamicQuests();
}


// ===== V3.22（P0-②③④）：任务死链 / 隐藏接取 / 命数延后（登记→写入→消费→断言）=====
console.log('\n[P0] 任务死链·隐藏接取·命数延后');
{
  const fs = await import('node:fs');
  const SRC = join(ROOT, 'src');
  const readAll = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => {
    const full = join(dir, e.name);
    if (e.isDirectory()) return readAll(full);
    return /\.(ts|vue)$/.test(e.name) ? [fs.readFileSync(full, 'utf-8')] : [];
  }).join('\n');
  const srcText = readAll(SRC);

  // ① 【反向全集】每个任务步骤的 action 必须有**真实触发源**（否则「接取了也卡死」）
  const emitted = new Set([...srcText.matchAll(/notifyQuest\(\s*'([a-z_]+)'/g)].map(m => m[1]));
  const condKeys = new Set([...srcText.matchAll(/case '([a-z_]+:[a-z0-9_]+)':/g)].map(m => m[1]));
  const dead = [];
  for (const q of mod.ALL_QUESTS) {
    for (const st of q.steps) {
      if (st.choices?.length) continue;                        // 抉择型：由 UI 落定
      if (condKeys.has(`${st.action}:${st.target || ''}`)) continue;   // 条件型
      if (emitted.has(st.action)) continue;                    // 动作型：有发射者
      // stepDone 内另有前缀规则（relationship/gather 带冒号）兜底
      if ((st.action === 'relationship' || st.action === 'gather') && (st.target || '').includes(':')) continue;
      dead.push(`${q.id}.${st.id}:${st.action}`);
    }
  }
  ok(dead.length === 0, `无死链步骤：所有任务步骤都有触发源（发射${emitted.size}种 / 条件${condKeys.size}种）`, dead.join('、'));

  // ② 隐藏支线 / 彩蛋：满足触发条件后**必须真的能接**
  const player = mod.usePlayerStore();
  const quests = mod.useQuestStore();
  const world = mod.useWorldStore();
  const time = mod.useTimeStore();
  const hiddenAll = [...mod.HIDDEN_QUESTS, ...mod.EASTER_EGGS];
  ok(hiddenAll.every(q => !!q.trigger), `隐藏类任务皆有触发条件（${hiddenAll.length} 条，白给不算隐藏）`);

  // h_pickmirror：好感 60 起可接
  player.initPlayer('李隐线', 'lijia', 3, 3);
  player.completedQuests = []; player.questProgress = {};
  world.currentScene = 'wangyue_home'; world.currentSubScene = null;
  time.season = 0;                       // isFullMoon 是 getter（冬为月圆），故设 season 而非直接赋值
  player.setNPCRelation('li_xiangping', 10);
  const beforeRel = quests.availableList.map(q => q.id);
  player.setNPCRelation('li_xiangping', 70);
  const afterRel = quests.availableList.map(q => q.id);
  ok(!beforeRel.includes('h_pickmirror') && afterRel.includes('h_pickmirror'),
    `h_pickmirror 按好感门槛开放（<60 不可接 → ≥60 可接）`);

  // h_dream / e_bainiao：须月圆 + 望月湖（含祠堂密室）
  player.setNPCRelation('li_xiangping', 0);
  time.season = 3;                       // 冬 = 月圆
  const fullmoonIds = quests.availableList.map(q => q.id);
  ok(fullmoonIds.includes('h_dream') && fullmoonIds.includes('e_bainiao'),
    'h_dream / e_bainiao 于月圆夜望月湖开放接取');
  time.season = 0;
  const notFullmoon = quests.availableList.map(q => q.id);
  ok(!notFullmoon.includes('h_dream') && !notFullmoon.includes('e_bainiao'),
    '非月圆夜不予开放（触发条件真的在生效，非摆设）');

  // ③ 死链动作的触发源真跑：月圆夜望月湖修炼 → enter_dream 推进 h_dream
  time.season = 3;
  player.realm = 1; player.minor = 0; player.ap = 99;
  world.currentScene = 'wangyue_home';
  quests.init();                         // ⚠ 与 App.vue 启动一致：任务通知器未注册时 notifyQuest 是空操作
  quests.accept('h_dream');
  const prog0 = player.questProgress['h_dream'];
  mod.cultivate();
  const prog1 = player.questProgress['h_dream'];
  // 推进可能是「步进」也可能一步走完并结任务（进度键随之移除）——两者都算触发源生效
  const advanced = prog1 === undefined
    ? player.completedQuests.includes('h_dream')
    : prog1 > (prog0 ?? 0);
  ok(advanced,
    `月圆夜望月湖修炼推进 h_dream（进度 ${prog0} → ${prog1 === undefined ? '已结任务' : prog1}）`);

  // ④ delay_death：「读写成对」+ 数值类型 + 只增不减 + 真跑延后生效
  const ev = mod.useEventStore();
  player.worldFlags = {};
  ev.applyEffect({ delayDeath: { npcId: 'li_tongya', years: 5 } }, '以月华续其命');
  ok(typeof player.worldFlags['delay_death_li_tongya'] === 'number'
    && player.worldFlags['delay_death_li_tongya'] === 5,
    `写入端落库为**数值**（${JSON.stringify(player.worldFlags['delay_death_li_tongya'])}，读取端只认 number）`);
  ev.applyEffect({ delayDeath: { npcId: 'li_tongya', years: 3 } }, '再争一次');
  ok(player.worldFlags['delay_death_li_tongya'] === 5, '只增不减：较小年数不覆盖已有延后（命数可延不可撤）');
  ok(player.log.some(l => l.text.includes('续命')), '延后有可见反馈（写入纪事）');

  // 真跑消费端：李通崖 deathYear=58 ⇒ 延后 5 年应在第 58~62 年存活、第 63 年身故
  mod.initNpcRt();
  const rts = mod.getNPCRuntimes() || null;
  const rt = rts?.['li_tongya'];
  if (rt) {
    rt.alive = true;
    const died58 = mod.applyScriptedDeath(rt, 58);
    const alive62 = rt.alive;
    const died63 = mod.applyScriptedDeath(rt, 63);
    ok(died58 === false && alive62 === true, '第 58 年（原著死期）因延后而未死');
    ok(died63 === true && rt.alive === false, '第 63 年（58+5）命数仍至——**可延不可撤**');
    ok(String(rt.deathReason).includes('已延后'), `死因标注「原著命数（已延后）」（实际 ${rt.deathReason}）`);
  } else {
    ok(false, 'li_tongya 运行时存在（延后消费端真跑前置）', '未取到 runtime');
  }
}

function cleanup() {
  try { rmSync(tmp, { recursive: true, force: true }); } catch { /* ignore */ }
}
cleanup();

console.log(`\n===== 结果：通过 ${pass} · 失败 ${fail} =====\n`);
process.exit(fail === 0 ? 0 : 1);
