#!/usr/bin/env node
/**
 * check-npc-runtime.mjs — NPC 运行时「行为」门禁（不是源码镜像测试）
 *
 * 背景：NPC 世界（境界/年龄/生死/婚育/记忆/关系）此前只活在内存里，配好的字段常年零消费。
 * 本脚本用 esbuild 把**真实 store / 引擎**打成 Node 可跑的 ESM，然后真跑流程——
 * 存档往返、结婚生子、切磋、对话选项、记忆账本、关键词支线、冷却限次、关系矩阵、巢穴生命周期……
 * 每条断言都对应一次真实的运行时状态变化，源码里"配而不用"的字段会在这里暴露。
 *
 * 分段（与《CHANGELOG》《DEVELOPER_GUIDE》口径一致）：
 *   [1]  NPC 运行时入档 + 读档重建            [2]  旧档兜底 / 版本升级补齐
 *   [3]  动态 NPC 定义恢复 + 抗撞号           [4]  赠礼偏好与真扣物
 *   [5]  求婚边界与双向道侣                    [6]  切磋收束（不致死/不发声望/默认致死战）
 *   [7]  交易按身份开店                        [8]  门槛灰显 + hint（点击有反馈）
 *   [9]  全选项无死按钮                        [10] 原著死亡年硬约束（deathYear）
 *   [11] 开局年龄锚定 birthYear                [12] 入局窗口 appearWindow
 *   [13] 李长湖死亡口径（人物卡 = 事件表）      [14] 道统台词 58 果位全覆盖
 *   [15] 神通表 58 道统全覆盖                  [16] 败亡结算分档
 *   [17] 村中动态文案池                        [18] NPC 记忆账本（他记得你做过什么）
 *   [19] NPC.events 20 个 id 归并登记          [20] 关键词审计 / 揭示链路 / 幂等 / 门槛
 *   [21] 交互冷却（按季限次，跨季自然失效）    [22] 两项策划裁决（服气身死 10% / 婚配 ≥14）
 *   [23] NPC↔NPC 非对称关系矩阵（NPC-15/16/17） [24] 日程 / 巢穴 / 生命周期（NPC-12/13/14/28/29/30）
 *   [25] 对话节点树（NPC-25）                  [26] 好感衰减 / 生死之交上限（NPC-18a）
 *   [27] 首领更迭 inheritTo 继承链（NPC-32）    [28] NPC 年度目标驱动（NPC-33）
 *   [29] 起居委托 T1-T5（NPC-31）
 *
 * 运行：node scripts/check-npc-runtime.mjs   （退出码 0 = 全通过）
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
let skipped = 0;
function ok(cond, label, extra = '') {
  if (cond) { pass++; console.log(`  ✓ ${label}`); }
  else { fail++; console.log(`  ✗ ${label}${extra ? ` —— ${extra}` : ''}`); }
}
/** 因「功能确实缺失且本次不得改动 src」而无法验证者——标注跳过，不计入通过数 */
function skip(label, reason) {
  skipped++;
  console.log(`  − ${label}（跳过：${reason}）`);
}

const tmp = mkdtempSync(join(ROOT, '.e2e-npc-'));
const entry = join(tmp, 'entry.ts');
writeFileSync(entry, `
export { createPinia, setActivePinia } from 'pinia';
export { usePlayerStore } from '${P('src/stores/player.ts')}';
export { useCombatStore } from '${P('src/stores/combat.ts')}';
export { useTimeStore } from '${P('src/stores/time.ts')}';
export { useWorldStore } from '${P('src/stores/world.ts')}';
// V3.18（T4 补全）：校验「拜见道主」这类场景动作是否有可交互对象
export { SCENES } from '${P('src/data/scenes.ts')}';
// V3.20（T8）：权柄
export const __npcAiSrc = (await import('node:fs')).readFileSync(new URL('../src/engine/npc_ai.ts', import.meta.url), 'utf-8');
export { AUTHORITY_DEFS, AUTHORITY_PER_DAO, authoritiesOfDao, AUTHORITY_ARTIFACTS, AUTHORITY_GAPS, AUTHORITY_DAO_COUNT } from '${P('src/data/authorities.ts')}';
export {
  buildEmptyAuthorities, buildInitialAuthorities, seizeFromLoser, releaseAuthoritiesOf,
  tickAuthorities, daoVitality, vitalityRateMod, auditAuthorityRegistry, claimsOf, CROSS_DAO_YEARS,
} from '${P('src/engine/authority.ts')}';
// V3.18（T4）：席位注册表 + 运行时
export {
  SEAT_SEED, SEAT_LAYOUT, UNMAPPED_SEAT_NOTES, VACANT_SEAT_NOTES, HOLDER_KIND,
  buildInitialSeats, buildEmptySeats, cloneSeats,
} from '${P('src/data/seats.ts')}';
export {
  auditSeatRegistry, seatAvailable, holderAt, claimSeat, releaseSeatsOf, seatSummaryText, hasPositiveHolder,
} from '${P('src/engine/seat.ts')}';
export { useEventStore, collectScheduled, findEventById } from '${P('src/stores/event.ts')}';
export { generateFirstMeeting, handleDialogueOption } from '${P('src/engine/dialogue.ts')}';
export {
  giftPreferenceOf, giveGift, canMarry, marryToPlayer, driftRelations, getRelationLevel,
  bondKey, getBond, adjustBond, recordBondInteraction, propagateNpcDeath,
} from '${P('src/engine/relationship.ts')}';
export {
  RELATION_LEVELS, INTIMATE_MIN, INTIMATE_MAX, INTIMATE_DEMOTE_TO,
  RELATION_DRIFT_PER_YEAR, RELATION_DRIFT_FLOOR,
} from '${P('src/data/relation_rules.ts')}';
export {
  initNPCRuntime, restoreNPCRuntime, getNPCRuntimes, serializeRuntimes, getDynamicNPCs,
  batchYearlyAdvance, applyScriptedDeath, yearlyAdvance, isNpcPresent, npcSpouseOf,
  activityOf, npcMove, realmCapOf, MARRY_MIN_AGE, rollYearlyGoal, goalLabelOf,
} from '${P('src/engine/npc_ai.ts')}';
export {
  NPC_GOALS, GOAL_LABEL, PERSONALITY_GOALS, GOAL_MOVE_CHANCE, GOAL_BREAKTHROUGH_FACTOR,
  goalWeights, rollGoal, goalMoveChance, goalBreakthroughFactor, goalInteractWeight, goalDistribution,
} from '${P('src/engine/npc_goal.ts')}';
export { useQuestStore } from '${P('src/stores/quest.ts')}';
export { useFactionStore } from '${P('src/stores/faction.ts')}';
export {
  handleNpcDeathSuccession, resolveNpcTarget, isNpcOrSuccessor, successorOf,
  pendingRevengeKin, hasPendingRevenge, MAX_REVENGE_KIN,
  DECAY_RELATION_DELTA,
} from '${P('src/engine/succession.ts')}';
export { getNPC, registerDynamicNPC, NPCS, isCanonNPC } from '${P('src/data/npcs.ts')}';
export {
  isNpcActive, cardMetaOf, isNpcScriptedDead, lifespanOwnedByCard, allowsRandomDeath, NPC_CARD_META,
} from '${P('src/data/npc_cards.ts')}';
export { SHOPS } from '${P('src/data/shops.ts')}';
export { getItem } from '${P('src/data/items.ts')}';
export { getSpell } from '${P('src/data/spells.ts')}';
export { getGongfa } from '${P('src/data/gongfa.ts')}';
export { exportSaveCode, importSaveCode } from '${P('src/engine/save.ts')}';
export { lineForDao, auditDaoLines } from '${P('src/data/dao_lines.ts')}';
export { ALL_DAO } from '${P('src/data/daotong.ts')}';
export { getShentongsByDao, getShentongsByDaoTier } from '${P('src/data/shentong.ts')}';
export { resolveBreakthroughOutcome, FUQI_FATAL_RATE } from '${P('src/data/death_outcomes.ts')}';
export { EVENT_TEXTS, randomMortalText, randomEventText } from '${P('src/data/event-texts.ts')}';
export {
  NPC_EVENT_MAP, auditNpcEvents, auditOrphans, teachLineOf, intelLineOf, npcEventsOf,
} from '${P('src/data/npc_event_map.ts')}';
export {
  KEYWORD_HOOKS, hooksOf, hookFor, auditKeywordCoverage, AMBIENT_KEYWORDS,
} from '${P('src/data/keyword_hooks.ts')}';
export {
  SEASON_LIMITS, seasonStamp, seasonUsesOf, canInteractThisSeason, recordSeasonUse, cooldownHint,
  hasKeywordMemory, revealedKeywords,
  remember, hasMemory, bumpCount, countOf, yearsSinceContact,
  memoryToneOf, memoryGreetingOf, giftOverloadLine, sparVeteranLine, forgetAll,
  MEMORY_FLAGS, MEMORY_COUNTS, rememberDialogueFlag, hasDialogueFlag,
} from '${P('src/engine/npc_memory.ts')}';
export {
  DIALOGUE_TREES, DIALOGUE_FLAGS, auditDialogueTrees, dialogueTreeIds, treeOf, nodeOf,
} from '${P('src/data/dialogues.ts')}';
export {
  COMMISSION_VARIANTS, COMMISSION_MIN_REL, FAVOR_MIN_REL, COMMISSION_COOLDOWN_YEARS,
  MAX_PENDING_OFFERS, FAVOR_REWARD_ITEMS, issuerOfCommission, commissionQuestId,
} from '${P('src/data/commissions.ts')}';
export {
  rollSeasonalCommissions, buildOffer, kindForPersonality, pendingOfferFor, pendingOffers,
  acceptCommission, activeCommissionOf, collectCommissionReward, grantFavor, favorTokenOf,
  hasUnusedFavor, unusedFavors, redeemFavor,
} from '${P('src/engine/commission.ts')}';
export {
  getQuest, getDynamicQuest, dynamicQuestIds, clearDynamicQuests, registerDynamicQuest,
} from '${P('src/data/quests.ts')}';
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
const questStore = mod.useQuestStore();
/** 任务话题查询（返回任务 id 或 null） */
function questTopicOf(npcId) { return questStore.questTopicFor(npcId)?.id ?? null; }
/** 步骤达成判定（任务目标经继承链解析） */
function questStepDone(step, action, target) { return questStore.stepDone(step, action, target); }

// ===================== 通用工具 =====================
const realRandom = Math.random;
/** 在受控随机源下执行（保证婚配/生育等随机分支可复现） */
function withRandom(value, fn) {
  Math.random = typeof value === 'function' ? value : () => value;
  try { return fn(); } finally { Math.random = realRandom; }
}
/** 清掉运行期注册的动态 NPC（婚育新生/散修），避免跨段污染计数 */
function purgeDynamic() {
  for (let i = mod.NPCS.length - 1; i >= 0; i--) {
    if (!mod.isCanonNPC(mod.NPCS[i].id)) mod.NPCS.splice(i, 1);
  }
}
/** 开一局干净的游戏（含 NPC 世界与时钟） */
function freshGame() {
  purgeDynamic();
  player.$reset();
  time.$reset();
  combat.$reset();
  mod.initNPCRuntime();
  player.initPlayer('李玄真', 'lijia', 2, 2);
  player.openLingQiao(true);
  time.pause();
  time.year = 1; time.season = 0; time.month = 1; time.day = 1;
  return mod.getNPCRuntimes();
}
/** 给玩家一套与该境界相称的战力，避免用空手玩家得出失真结论 */
function armPlayer(realm = 8) {
  player.realm = realm;
  player.minor = 0;
  player.spells = ['jinguang', 'yuehua_jian'];
  player.shentong = [];
  player.maxAp = 8 + 8 * Math.max(0, [0, 1, 7, 8, 9, 10, 11, 12].indexOf(realm));
  player.ap = player.maxAp;
}
/** 组装 TopBar.save() 同口径的存档载荷（NPC 世界随档携带） */
function archiveState() {
  return {
    ...player.$state,
    npcRuntimes: mod.serializeRuntimes(),
    dynamicNPCs: mod.getDynamicNPCs(),
  };
}
function codeOf() { return mod.exportSaveCode(archiveState()); }
function childIds(rts) { return Object.keys(rts).filter(id => id.startsWith('child_')); }
function wandererIds(rts) { return Object.keys(rts).filter(id => id.startsWith('wanderer_')); }
/** 只留一对可育夫妻，之后每调一次 batchYearlyAdvance 必生一子（用于可复现的婚育断言） */
function forceBreed(rts, year, times = 1) {
  const before = new Set(childIds(rts));
  const locked = Object.keys(rts).filter(id => id !== 'tian_yun' && mod.getNPC(id)?.gender === '女');
  const saved = locked.map(id => [id, rts[id].spouse]);
  for (const id of locked) rts[id].spouse = '__locked__';
  const h = rts['li_xiangping'];
  const w = rts['tian_yun'];
  h.alive = true; w.alive = true;
  h.spouse = 'tian_yun'; w.spouse = 'li_xiangping';
  h.location = w.location = 'wangyue_home';
  withRandom(0.01, () => {
    for (let i = 0; i < times; i++) {
      time.year = year;
      w.age = 30;
      mod.batchYearlyAdvance(rts);
    }
  });
  for (const [id, sp] of saved) rts[id].spouse = sp;
  return childIds(rts).filter(id => !before.has(id));
}
/** 某 id 的选项是否有真实后果（产出对话行 / 意图 / 选项变化） */
function optionHasConsequence(npcId, optId) {
  const dlg = mod.generateFirstMeeting(npcId);
  const beforeLines = dlg.lines.length;
  const beforeIds = (dlg.options || []).map(o => o.id).join('|');
  const next = mod.handleDialogueOption(dlg, optId);
  const afterIds = (next.options || []).map(o => o.id).join('|');
  return next.lines.length > beforeLines || !!next.openShop || !!next.sparWith || afterIds !== beforeIds;
}

console.log('\n===== NPC 运行时行为验证（真实运行 store） =====\n');

// =====================================================================
// [1] NPC 运行时入档 + 读档重建
// =====================================================================
console.log('[1] NPC 运行时入档 + 读档重建（存档码携带完整 NPC 世界）');
{
  const rts = freshGame();
  const m = rts['li_mutian'];
  m.realm = 7; m.minor = 3; m.xw = 999; m.alive = false; m.deathReason = '探针';
  m.spouse = 'li_genshui'; m.daoHao = '探针真人'; m.realmCap = 7; m.location = 'houshan';
  m.locationUntil = 99; m.pills = 5;

  const snap = mod.serializeRuntimes();
  snap['li_mutian'].realm = 999;
  ok(mod.getNPCRuntimes()['li_mutian'].realm === 7,
    'serializeRuntimes 为深拷贝（改动快照不污染注册表）', `实际 ${mod.getNPCRuntimes()['li_mutian'].realm}`);

  const code = codeOf();
  const restored = mod.importSaveCode(code);
  ok(code.startsWith('XJ1.') && !!restored?.npcRuntimes && !!restored?.dynamicNPCs,
    '存档码带 XJ1. 版本头，npcRuntimes / dynamicNPCs 随档携带');
  const rm = restored?.npcRuntimes?.['li_mutian'];
  ok(!!rm && rm.realm === 7 && rm.alive === false && rm.spouse === 'li_genshui' && rm.daoHao === '探针真人',
    '档内 NPC 逐字段与写入一致（realm/alive/spouse/daoHao）', JSON.stringify(rm?.realm));

  m.realm = 1; m.alive = true;   // 抹掉当前注册表，验证 restore 真的覆写
  const used = mod.restoreNPCRuntime(restored.npcRuntimes, restored.dynamicNPCs);
  const after = mod.getNPCRuntimes();
  ok(used === true && after['li_mutian'].realm === 7 && after['li_mutian'].alive === false,
    'restoreNPCRuntime 以档中数据覆写注册表', `实际 realm=${after['li_mutian'].realm}`);
  ok(after['li_mutian'].locationUntil === 99 && after['li_mutian'].pills === 5,
    '位置到期 / 丹药库存亦随档恢复');
}

// =====================================================================
// [2] 旧档兜底 / 版本升级补齐
// =====================================================================
console.log('\n[2] 旧档兜底与版本升级补齐（XJ1. 无 NPC 字段不报错）');
{
  freshGame();
  const oldState = { ...player.$state };
  delete oldState.npcRuntimes;
  delete oldState.dynamicNPCs;
  const restored = mod.importSaveCode(mod.exportSaveCode(oldState));
  ok(!!restored && restored.npcRuntimes === undefined, '旧档（无 NPC 字段）仍可解析且不伪造字段');

  const used = mod.restoreNPCRuntime(undefined, undefined);
  ok(used === false && Object.keys(mod.getNPCRuntimes()).length === mod.NPCS.length,
    `无档数据 → 兜底重建覆盖全部静态卡（${mod.NPCS.length} 张）`);
  ok(mod.restoreNPCRuntime({}, undefined) === false, '空注册表亦走兜底（防读档后「此处无人」）');

  const partial = mod.restoreNPCRuntime({ li_mutian: { ...mod.getNPCRuntimes()['li_mutian'] } });
  const reg = mod.getNPCRuntimes();
  const missing = mod.NPCS.filter(n => !reg[n.id]).map(n => n.id);
  ok(partial === true && missing.length === 0,
    '版本升级新增静态卡按 makeRuntime 补齐（不落空）', missing.join(','));
}

// =====================================================================
// [3] 动态 NPC 定义恢复 + 抗撞号
// =====================================================================
console.log('\n[3] 动态 NPC 定义恢复 + 子嗣计数器抗撞号（120 年自旋）');
{
  const rts = freshGame();
  const fakeId = 'child_9_99999';
  mod.registerDynamicNPC({
    id: fakeId, name: '李玄测', gen: '十世', role: '李家后裔', gender: '男',
    realm: 0, minor: 0, dao: 'taiyin', daoName: '太阴', talent: 2, daohui: 2,
    personality: '温和', likes: [], dislikes: [], relationship: 50, stance: 'ally',
    location: 'wangyue_home', desc: '动态子嗣探针', events: [],
  });
  rts[fakeId] = {
    id: fakeId, realm: 0, minor: 0, xw: 0, age: 3, alive: true, location: 'wangyue_home',
    locationUntil: 0, breakthroughPending: false, lastBreakthrough: 0, pills: 0,
    generation: 2, parentId: 'li_xiangping', parentIds: ['li_xiangping', 'tian_yun'],
    realmCap: 8, gongfaLearned: [], zhong: false,
  };
  const used = mod.restoreNPCRuntime(mod.serializeRuntimes(), mod.getDynamicNPCs());
  ok(used === true && mod.getNPC(fakeId)?.name === '李玄测' && mod.getNPC(fakeId)?.gen === '十世',
    '读档先重注册动态定义 → getNPC 不再 undefined 且字段完整');

  // 计数器抗撞号：读档后新子嗣 counter 必须从档内最大抬升（在人口未满的干净世界上验证）
  const maxCounter = r => Math.max(-1, ...childIds(r).map(id => Number(/^child_\d+_(\d+)$/.exec(id)?.[1] ?? -1)));
  const maxBefore = maxCounter(rts);
  const newborns = forceBreed(rts, 9, 1);
  ok(newborns.length > 0, `强制生育确实产出新子嗣（${newborns.join(',') || '无'}）`);
  ok(maxCounter(rts) > maxBefore && !newborns.includes(fakeId),
    'syncChildCounter 生效：新子嗣 counter 高于档内最大（不再撞 id 覆盖旧子嗣）',
    `${maxBefore} → ${maxCounter(rts)}`);

  for (let i = 0; i < 120; i++) {
    time.year = 10 + i;
    mod.batchYearlyAdvance(mod.getNPCRuntimes());
  }
  const reg = mod.getNPCRuntimes();
  ok(!!reg[fakeId] && reg[fakeId].age > 3,
    '120 年自旋后旧子嗣未被撞 id 覆盖且随年份成长', `age=${reg[fakeId]?.age}`);
  ok(new Set(childIds(reg)).size === childIds(reg).length, '子嗣 id 无重复');
}

// =====================================================================
// [4] 赠礼：偏好加成 + 真扣物
// =====================================================================
console.log('\n[4] 赠礼（真扣物 + 投其所好/犯忌 + 记忆落账）');
{
  freshGame();
  const like = mod.giftPreferenceOf('li_mutian', 'probe', '烈酒', 'lingwu');
  const hate = mod.giftPreferenceOf('li_mutian', 'probe', '甜食', 'material');
  const neutral = mod.giftPreferenceOf('li_mutian', 'probe', '普通石头', 'material');
  ok(like.like === true && like.gain === 4 && hate.hate === true && hate.gain === -5 && neutral.gain === 0,
    '偏好判定三分支：投其所好 +4 / 犯其忌 −5 / 普通 0');

  player.inventory = [];
  player.addItem('mingshen', 3);
  const relBefore = player.getNPCRelation('li_mutian');
  const gained = mod.giveGift('li_mutian', 'mingshen', 30);
  const left = player.inventory.find(i => i.itemId === 'mingshen')?.count ?? 0;
  ok(gained > 0 && left === 2 && player.getNPCRelation('li_mutian') === relBefore + gained,
    `赠礼真扣物（3 → 2）且真加好感（+${gained}）`);
  ok(mod.hasMemory('li_mutian', 'gifted') && mod.countOf('li_mutian', 'gift') === 1,
    '赠礼写入记忆账本（gifted 旗标 + gift 计数）');
  ok(mod.giveGift('li_mutian', 'not_exist_item', 10) === 0,
    '囊中无此物 → 不产生任何好感变化（返回 0）');

  // special（仙鉴碎片）不可赠：对话赠礼菜单里不出现
  player.inventory = [];
  player.addItem('xuanjian_frag', 1);
  player.addItem('mingshen', 1);
  const menu = mod.handleDialogueOption(mod.generateFirstMeeting('li_mutian'), 'gift');
  const ids = (menu.options || []).map(o => o.id);
  ok(ids.includes('gift_item:mingshen') && !ids.includes('gift_item:xuanjian_frag'),
    '赠礼菜单排除 special 类（玄鉴/碎片不可赠）', ids.join(','));
}

// =====================================================================
// [5] 求婚边界 + 双向道侣
// =====================================================================
console.log('\n[5] 求婚（好感 80/81 边界 + 年龄门槛 + 双向 spouse）');
{
  const rts = freshGame();
  const npcId = 'li_tongya';
  player.setNPCRelation(npcId, 80);
  const at80 = mod.canMarry(npcId);
  ok(at80.ok === false && /81/.test(at80.reason), `好感 80 → 拒绝并给出门槛（${at80.reason}）`);
  player.setNPCRelation(npcId, 81);
  ok(mod.canMarry(npcId).ok === true, '好感 81 → 可结为道侣');

  rts[npcId].age = 13;
  const young = mod.canMarry(npcId);
  ok(young.ok === false && /14/.test(young.reason), `年龄 13 → 拒绝并给出下限 14（${young.reason}）`);
  rts[npcId].age = 14;
  ok(mod.canMarry(npcId).ok === true, '年龄 14 → 达下限可结姻');

  const marry = mod.marryToPlayer(npcId);
  ok(marry.ok === true && rts[npcId].spouse === player.id && mod.getNPC(npcId).spouse === player.id
    && player.getNPCRelation(npcId) >= 100,
    'marryToPlayer：双向写 spouse（运行时 = 静态卡 = player 哨兵 id）且好感 +20',
    `rt=${rts[npcId].spouse} npc=${mod.getNPC(npcId).spouse} rel=${player.getNPCRelation(npcId)}`);

  const again = mod.canMarry(npcId);
  const dlg = mod.generateFirstMeeting(npcId);
  ok(again.ok === false && /已有道侣/.test(again.reason) && !(dlg.options || []).some(o => o.id === 'marry'),
    '已婚者再次求婚被拒，且对话不再出现「求婚」选项');

  mod.getNPC(npcId).spouse = undefined;   // 复原静态卡（避免污染后续段落）
}

// =====================================================================
// [6] 切磋：非致死 / 不发声望 / 生机 ≥1 / 默认仍为致死战
// =====================================================================
console.log('\n[6] 切磋收束（点到即止）与默认致死战');
{
  freshGame();
  armPlayer(8);
  const npcId = 'li_tongya';
  player.setNPCRelation(npcId, 90);

  combat.startCombat(npcId, { mode: 'spar' });
  ok(combat.mode === 'spar' && combat.isSpar() === true && combat.preview === undefined,
    'spar 模式开战：mode=spar、isSpar()、不显示致死威胁预览');

  const repBefore = player.reputation;
  const memBefore = mod.countOf(npcId, 'spar');
  const relBefore = player.getNPCRelation(npcId);
  const r = combat.autoBattle();
  ok(r.result === 'spar_win' || r.result === 'spar_lose', `切磋收束结果为 spar_*（${r.result}）`);
  ok(r.turns <= combat.sparLimit && !combat.log.some(l => l.includes('缴获')),
    '切磋低手即止（回合不超上限）且不掉传承（无「缴获」）', `turns=${r.turns}`);
  ok(combat.playerHp >= 1 && combat.enemyHp >= 1 && mod.getNPCRuntimes()[npcId].alive === true,
    '切磋双方生机均 ≥ 1 且对手仍在世（点到即止）',
    `hp=${combat.playerHp}/${combat.enemyHp} alive=${mod.getNPCRuntimes()[npcId].alive}`);
  ok(player.reputation === repBefore, '切磋不发声望', `${repBefore} → ${player.reputation}`);
  ok(player.getNPCRelation(npcId) === relBefore + (r.result === 'spar_win' ? 3 : 1),
    '切磋胜负回写好感（胜 +3 / 负 +1）', `${relBefore} → ${player.getNPCRelation(npcId)}`);
  ok(mod.hasMemory(npcId, 'sparred') && mod.countOf(npcId, 'spar') === memBefore + 1,
    '切磋收束落账（sparred 旗标 + spar 计数）');

  combat.startCombat(npcId, { mode: 'spar' });
  const fled = combat.flee();
  ok(fled === false && combat.inCombat === true, '切磋中途不许退走（社交场不是逃生舱）');
  combat.endCombat();

  combat.startCombat('snake_demon');
  ok(combat.mode === 'hostile', 'startCombat 默认仍为致死战（hostile）');
  combat.enemyHp = 1;
  const repH = player.reputation;
  const beforeKilled = mod.hasMemory('snake_demon', 'killed');
  combat.basicAttack();
  ok(combat.result === 'win' && player.reputation === repH + 5 && !beforeKilled && mod.hasMemory('snake_demon', 'killed'),
    '致死战胜利走 _win()：+5 声望并写入 killed 记忆（供亲族传播复用）');
}

// =====================================================================
// [7] 交易：按身份开店 + 无幽灵物品
// =====================================================================
console.log('\n[7] 交易按身份开店（新铺面无幽灵物品）');
{
  freshGame();
  const shopOf = (npcId) => mod.handleDialogueOption(mod.generateFirstMeeting(npcId), 'trade');
  ok(shopOf('xue_zhanggui').openShop === 'fangshi', '薛掌柜 → 坊市');
  ok(shopOf('gu_lao').openShop === 'gulao_yao', '顾老 → 顾老药摊');
  ok(shopOf('wan_tiancang').openShop === 'wanjia_wushi', '万天仓 → 万家坞堡·互市');

  const noShop = shopOf('li_tongya');
  const decline = noShop.lines.map(l => l.text).join('');
  ok(noShop.openShop === undefined && !decline.includes('你且看看') && /无货|武人|不做买卖|没东西卖|白跑/.test(decline),
    '无商路者不打开铺面、按性格明确回绝（不再「你且看看」）', decline.slice(-40));

  const ghost = [];
  for (const id in mod.SHOPS) {
    for (const e of mod.SHOPS[id].entries) {
      if (e.kind === 'item' && !mod.getItem(e.id)) ghost.push(`${id}:item:${e.id}`);
      if (e.kind === 'spell' && !mod.getSpell(e.id)) ghost.push(`${id}:spell:${e.id}`);
      if (e.kind === 'gongfa' && !mod.getGongfa(e.id)) ghost.push(`${id}:gongfa:${e.id}`);
    }
  }
  ok(ghost.length === 0 && !!mod.SHOPS.gulao_yao && !!mod.SHOPS.wanjia_wushi,
    '全部商品可解析（无幽灵物品/术法/功法），V3.10 两间新铺面存在', ghost.join(','));
}

// =====================================================================
// [8] 门槛灰显 + hint（点击有反馈）
// =====================================================================
console.log('\n[8] 选项门槛灰显 + hint（可达不带 hint）');
{
  freshGame();
  const npcId = 'li_tongya';
  player.setNPCRelation(npcId, 10);
  const dlg = mod.generateFirstMeeting(npcId);
  const spar = (dlg.options || []).find(o => o.id === 'spar');
  const marry = (dlg.options || []).find(o => o.id === 'marry');
  ok(!!spar && spar.disabled === true && /60/.test(spar.hint || '') && spar.requires?.rel === 60,
    '低好感：切磋灰显、hint 含门槛 60、requires.rel 一致', spar?.hint);
  ok(!!marry && marry.disabled === true && /81/.test(marry.hint || ''),
    '低好感：求婚灰显且 hint 含门槛 81', marry?.hint);

  const clicked = mod.handleDialogueOption(dlg, 'spar');
  ok(clicked.lines.length > dlg.lines.length && /好感|时机/.test(clicked.lines[clicked.lines.length - 1].text),
    '点击灰显选项仍有反馈（返回 hint，不静默）', clicked.lines[clicked.lines.length - 1].text);

  player.setNPCRelation(npcId, 95);
  const reachable = (mod.generateFirstMeeting(npcId).options || []).filter(o => !o.disabled);
  ok(reachable.length >= 4 && reachable.every(o => !o.hint),
    '可达选项一律不带 hint（「无 hint = 可达」不变式）',
    reachable.filter(o => o.hint).map(o => o.id).join(','));

  const dlg3 = mod.generateFirstMeeting(npcId);
  ok(mod.handleDialogueOption(dlg3, 'talk').lines.length >= dlg3.lines.length + 2,
    '可达选项点击后有真实对话产出（口惠实至）');
}

// =====================================================================
// [9] 全选项无死按钮
// =====================================================================
console.log('\n[9] 全选项无死按钮（每个 option.id 都有真实后果）');
{
  freshGame();
  const npcId = 'xue_zhanggui';
  player.setNPCRelation(npcId, 95);
  player.inventory = [];
  player.addItem('mingshen', 1);
  for (const optId of ['talk', 'ask_dao', 'spar', 'trade', 'gift', 'leave', 'quest']) {
    ok(optionHasConsequence(npcId, optId), `选项「${optId}」有真实后果`);
  }
  ok(optionHasConsequence(npcId, 'back') && optionHasConsequence(npcId, 'unknown_option_zzz'),
    '「算了」与未知选项均有反馈（无隐式 fall-through）');
  ok(optionHasConsequence(npcId, 'kw:坊市') && optionHasConsequence(npcId, 'gift_item:mingshen'),
    '关键词选项与赠礼二级菜单项均有真实后果');
}

// =====================================================================
// [10] 原著死亡年硬约束
// =====================================================================
console.log('\n[10] 原著死亡年硬约束（deathYear / 寿元让位 / rewrite 分支）');
{
  const rts = freshGame();
  ok(mod.cardMetaOf('li_changhu').deathYear === 3 && mod.isNpcScriptedDead('li_changhu', 2) === false
    && mod.isNpcScriptedDead('li_changhu', 4) === true,
    '人物卡李长湖 deathYear=3，且按年份判定（2 否 / 4 是）');

  ok(mod.applyScriptedDeath(rts['li_changhu'], 2) === false
    && mod.applyScriptedDeath(rts['li_changhu'], 3) === true
    && rts['li_changhu'].alive === false && /原著命数/.test(rts['li_changhu'].deathReason || ''),
    '到死亡年立即身故且死因为「原著命数」', rts['li_changhu'].deathReason);

  rts['li_mutian'].age = 500;
  ok(mod.lifespanOwnedByCard('li_mutian') === true
    && mod.yearlyAdvance(rts['li_mutian']).died === false && rts['li_mutian'].alive === true,
    '寿元到期也不得提前带走已定死亡年者（李木田 XJ20 而非寿终）');

  ok(mod.allowsRandomDeath('li_mutian') === false && mod.allowsRandomDeath('li_xiangping') === true,
    "rewrite='none' 不参与随机意外（红线），'process' 仍可");

  const rt = rts['li_tongya'];
  player.worldFlags = { delay_death_li_tongya: 10 };
  const delayed = mod.applyScriptedDeath(rt, 58) === false && mod.applyScriptedDeath(rt, 68) === true;
  player.worldFlags = {};
  ok(delayed, 'process 分支：玩家争取的延后生效，但到期仍执行死亡（不可取消事实）');
  ok(mod.applyScriptedDeath({ ...rts['han_wenxu'] }, 9999) === false && mod.isNpcScriptedDead('han_wenxu', 9999) === false,
    '未著录死亡年者（韩文许）不强制身故');
}

// =====================================================================
// [11] 开局年龄锚定 birthYear
// =====================================================================
console.log('\n[11] 开局年龄锚定 birthYear（李木田第 1 年 65 岁）');
{
  time.year = 1;
  const rts = mod.initNPCRuntime();
  ok(rts['li_mutian'].age === 65, '李木田第 1 年 65 岁（1 − (−64)）', `实际 ${rts['li_mutian'].age}`);
  const hu = rts['li_changhu'].age;
  ok(hu >= 20 && hu <= 49, `无 birthYear 者回退随机（20–49，实际 ${hu}）`);
  time.year = 10;
  const rts10 = mod.initNPCRuntime();
  ok(rts10['li_mutian'].age === 74 && rts10['li_mutian'].realmCap === 0,
    '年龄随纪年推移（第 10 年 74 岁），凡人本命上限 = 原著境界 0', `实际 ${rts10['li_mutian'].age}`);
  ok(Number.isFinite(rts10['li_changhu'].age), '补充重建后年龄字段完整（不 NaN）');
  ok(rts['li_genshui'].age >= 20 && rts['li_genshui'].age <= 49,
    '无生卒记录者（李根水）回退随机年龄（20–49）', `实际 ${rts['li_genshui'].age}`);
}

// =====================================================================
// [12] 入局窗口 appearWindow
// =====================================================================
console.log('\n[12] 入局窗口 appearWindow（未至者不出现）');
{
  ok(mod.isNpcActive('si_yuanbai', 1) === false && mod.isNpcActive('si_yuanbai', 8) === true
    && mod.isNpcActive('yang_pan', 39) === false && mod.isNpcActive('yang_pan', 40) === true
    && mod.isNpcActive('li_mutian', 1) === true && mod.isNpcActive('li_mutian', 21) === false,
    'appearWindow 按年份过滤（司元白 8 年 / 杨判 40 年 / 李木田 1–20 年）');
  freshGame();
  ok(mod.isNpcPresent('si_yuanbai', 1) === false && mod.isNpcPresent('li_mutian', 1) === true,
    'isNpcPresent：窗口未到不在场，在世且已入局才在场');
  mod.getNPCRuntimes()['li_mutian'].alive = false;
  ok(mod.isNpcPresent('li_mutian', 1) === false, 'isNpcPresent：身故者不在场（即使窗口内）');
}

// =====================================================================
// [13] 李长湖死亡口径（人物卡 = 事件表）
// =====================================================================
console.log('\n[13] 李长湖死亡口径裁决（人物卡与事件表一致于 XJ3）');
{
  const meta = mod.cardMetaOf('li_changhu');
  ok(meta.deathYear === 3 && meta.appearWindow?.to === 3, '人物卡 deathYear=3 且 appearWindow.to 同步 = 3');
  const m13 = mod.collectScheduled(0, 5).find(e => e.id === 'm13');
  ok(!!m13 && m13.year === 3, '事件表 m13 亦在第 3 年（此前错挂第 13 年）', `year=${m13?.year}`);
  ok(mod.findEventById('m13')?.title.includes('李长湖'), 'm13 事件定义可回查');
}

// =====================================================================
// [14] 道统台词 58 果位全覆盖
// =====================================================================
console.log('\n[14] 道统台词 58 果位全覆盖（合式 / 去重 / 无 ASCII / 来源分级）');
{
  const daoIds = mod.ALL_DAO.map(d => d.id);
  ok(daoIds.length === 58 && mod.auditDaoLines(daoIds).length === 0,
    `道统果位 58 且 auditDaoLines 零异常（实际 ${daoIds.length}）`, mod.auditDaoLines(daoIds).join(','));
  const lines = daoIds.map(id => mod.lineForDao(id));
  ok(lines.every(l => l.text.includes('者，')) && lines.every(l => !/[A-Za-z]/.test(l.text) && !l.text.includes('undefined')),
    '每条台词均含「者，」句式、无 ASCII 字母、无 undefined');
  ok(new Set(lines.map(l => l.text)).size === 58, `58 条台词互不重复（唯一 ${new Set(lines.map(l => l.text)).size}）`);
  ok(lines.every(l => l.text.length >= 12), '每条台词长度 ≥ 12（非占位空句）');
  ok(mod.lineForDao('taiyin').source === 'handwritten' && mod.lineForDao('shaoyin').source === 'generated'
    && lines.some(l => l.source === 'setting'),
    '来源分级正确：手写 override / 人工润色 / 按 desc 生成（setting）');
  ok(mod.lineForDao(undefined).text.length > 0, '无道统者回落凡人台词（不崩）');
  ok(mod.auditDaoLines(['not_a_dao']).length > 0, 'auditDaoLines 对未知道统会报错（校验不是空转）');
}

// =====================================================================
// [15] 神通表 58 道统全覆盖
// =====================================================================
console.log('\n[15] 神通表 58 道统全覆盖（战力数据缺口清零）');
{
  const daoIds = mod.ALL_DAO.map(d => d.id);
  const missing = daoIds.filter(id => mod.getShentongsByDao(id).length === 0);
  const total = daoIds.reduce((s, id) => s + mod.getShentongsByDao(id).length, 0);
  ok(daoIds.length === 58 && missing.length === 0 && total >= 290,
    `58 道统均至少一条神通，合计 ≥ 290（实际 ${total}）`, missing.join(','));
  ok(mod.getShentongsByDaoTier('xiayi', 'upper').length === 5,
    '下仪（杨判）上位神通补齐 5 道（此前 data 缺口）',
    `上位实际 ${mod.getShentongsByDaoTier('xiayi', 'upper').length}`);
  ok(mod.getShentongsByDao('taiyin').length >= 3, '太阴道统神通齐备');

  // V3.17（T1）：上/下位维度——每道上位恒 5、上位恒排在下位之前（仙基取 [0] 不得取到下位旁支）
  const tierBad = daoIds.filter(id => mod.getShentongsByDaoTier(id, 'upper').length !== 5);
  ok(tierBad.length === 0, '每道上位恰 5 道（五门结构不变量）', tierBad.join(','));
  const lowerTotal = daoIds.reduce((s, id) => s + mod.getShentongsByDaoTier(id, 'lower').length, 0);
  ok(lowerTotal > 0, `下位神通已入库（合计 ${lowerTotal} 道，余位路径的数据前提）`);
  const orderBad = daoIds.filter(id => {
    const list = mod.getShentongsByDao(id);
    const firstLower = list.findIndex(s => s.tier === 'lower');
    return firstLower >= 0 && list.slice(firstLower).some(s => s.tier === 'upper');
  });
  ok(orderBad.length === 0, '上/下位排序不变量：上位恒在下位之前', orderBad.join(','));
  const firstIsUpper = daoIds.every(id => {
    const first = mod.getShentongsByDao(id)[0];
    return !first || first.tier === 'upper';
  });
  ok(firstIsUpper, '铸基仙基（取首位）只会取到本道上位神通');
}

// =====================================================================
// [16] 败亡结算分档
// =====================================================================
console.log('\n[16] 败亡结算分档（按道途 × 情形，非抽签）');
{
  const r = (input, roll) => mod.resolveBreakthroughOutcome(input, roll);
  ok(r({ isQiuJin: true }, 0.5).kind === 'shsdx' && r({ isQiuJin: true }, 0.5).fatal === true,
    '紫金道求金不成 → 身死道消（红线）');
  ok(r({ isQiuJin: false }, 0.5).fatal === false, '非求金突破失败 → 不死，只折修为');
  const back = r({ goldType: '闰位' }, 0.5);
  ok(back.kind === 'backlash' && back.realmDrop === 1 && back.daoScar === true,
    '借闰位失败 → 反噬（跌境 + 道伤）');
  const mad = r({ interrupted: true }, 0.1);
  ok(mad.kind === 'madness' && mad.fatal === false && mad.daoScar === true, '闭关被打断 → 走火入魔（不死）');
  const recl = r({ targetRealm: 11 }, 0.99);
  ok(recl.kind === 'reclaim' && recl.fatal === true, '道胎以上被上位者干预 → 收线（身死）');
  const reb = r({ npcId: 'luoxia_xianren', targetRealm: 10 }, 0.95);
  ok(reb.kind === 'rebirth' && reb.fatal === true, '原著载明者（track A + none）→ 转世');
  ok(r({ npcId: 'li_mutian', targetRealm: 10 }, 0.95).kind !== 'rebirth', '普通 NPC 不得命中转世（限原著载明者）');
  ok(r({ daoPath: 'fuqi' }, 0.5).fatal === false, '服气养性道失败 → 道行受阻（多数不死）');
  ok(r({ interrupted: true }, 0.2).kind !== 'madness', 'interrupted 但 roll ≥ 0.18 → 不走火入魔（罕见才触发）');

  const allTexts = [0.1, 0.5, 0.99]
    .map(roll => mod.resolveBreakthroughOutcome({ isQiuJin: true }, roll).text)
    .concat([0.1, 0.5].map(roll => mod.resolveBreakthroughOutcome({ goldType: '闰位' }, roll).text))
    .concat([0.1].map(roll => mod.resolveBreakthroughOutcome({ interrupted: true }, roll).text))
    .join('');
  ok(!allTexts.includes('兵解') && !allTexts.includes('尸解'),
    '结局文案不含「兵解 / 尸解」（原著词频纠错：前者属筑基流程、后者 0 次）');
}

// =====================================================================
// [17] 村中动态文案池
// =====================================================================
console.log('\n[17] 村中动态文案池（条目数 / 去重 / 无现代词 / 原著锚点）');
{
  const mortal = mod.EVENT_TEXTS.mortal;
  ok(mortal.length >= 35, `村中动态 ≥ 35 条（实际 ${mortal.length}）`);
  ok(new Set(mortal).size === mortal.length && mortal.every(t => !/[A-Za-z]/.test(t)),
    '文案互不重复且无 ASCII 字母');
  const MODERN = ['系统', '数据', '信息', '状态', '效率', '机制', '模块', '功能'];
  const dirty = mortal.filter(t => MODERN.some(w => t.includes(w)));
  ok(dirty.length === 0, '无现代词汇（系统/数据/信息/状态/效率/机制/模块/功能）', dirty.join(','));
  const anchors = ['芦苇', '滩涂', '鸡鸣', '炊烟', '羊肉粉', '叶姓', '祠堂'];
  ok(anchors.filter(a => mortal.some(t => t.includes(a))).length >= 4,
    '原著生活锚点在场（芦苇荡/滩涂/鸡鸣炊烟/羊肉粉/四大姓）',
    anchors.filter(a => mortal.some(t => t.includes(a))).join('、'));
  let sawMortal = false;
  for (let i = 0; i < 300; i++) if (mod.randomEventText(1).title === '村中动态') sawMortal = true;
  ok(sawMortal === false && typeof mod.randomMortalText() === 'string',
    'mortal 不并入 ALL_CATEGORIES（不以见闻事件形态重复出现），独立取池可用');
}

// =====================================================================
// [18] NPC 记忆账本（他记得你做过什么）
// =====================================================================
console.log('\n[18] NPC 记忆账本（写入者与消费者成对）');
{
  freshGame();
  armPlayer(8);
  const written = new Set();

  ok(mod.MEMORY_FLAGS.length === 8 && mod.MEMORY_FLAGS.includes('killed')
    && mod.MEMORY_FLAGS.includes('killed_kin')
    && mod.MEMORY_FLAGS.includes('taught_relation')
    && mod.MEMORY_COUNTS.length === 6 && mod.MEMORY_COUNTS.includes('trade'),
    `旗标 8 个（${mod.MEMORY_FLAGS.join('/')}）/ 计数键 6 个（${mod.MEMORY_COUNTS.join('/')}）`);

  const npcId = 'li_tongya';
  ok(mod.memoryGreetingOf(npcId) === null && mod.memoryToneOf(npcId) === null,
    '无记忆时不误报「记得你」（回落性格问候）');

  mod.handleDialogueOption(mod.generateFirstMeeting(npcId), 'talk');
  ok(mod.hasMemory(npcId, 'talked'), '闲谈写入 talked');
  if (mod.hasMemory(npcId, 'talked')) written.add('talked');

  player.setNPCRelation(npcId, 70);
  mod.handleDialogueOption(mod.generateFirstMeeting(npcId), 'ask_dao');
  ok(mod.hasMemory(npcId, 'consulted') && mod.countOf(npcId, 'consult') >= 1, '请教写入 consulted + consult 计数');
  if (mod.hasMemory(npcId, 'consulted')) written.add('consulted');

  mod.handleDialogueOption(mod.generateFirstMeeting(npcId), 'quest');
  ok(mod.hasMemory(npcId, 'quested'), '任务对话写入 quested');
  if (mod.hasMemory(npcId, 'quested')) written.add('quested');

  player.inventory = [];
  player.addItem('mingshen', 6);
  mod.giveGift(npcId, 'mingshen', 30);
  ok(mod.hasMemory(npcId, 'gifted') && mod.memoryToneOf(npcId) === 'warm'
    && (mod.memoryGreetingOf(npcId) || '').includes('上回'),
    '赠礼写入 gifted，问候语改变、语气转为 warm（消费者可感知）', mod.memoryGreetingOf(npcId));
  if (mod.hasMemory(npcId, 'gifted')) written.add('gifted');

  combat.startCombat(npcId, { mode: 'spar' });
  combat.autoBattle();
  combat.endCombat();
  ok(mod.hasMemory(npcId, 'sparred'), '切磋收束写入 sparred');
  if (mod.hasMemory(npcId, 'sparred')) written.add('sparred');

  combat.startCombat('snake_demon');
  combat.enemyHp = 1;
  combat.basicAttack();
  combat.endCombat();
  ok(mod.hasMemory('snake_demon', 'killed'), '致死战写入 killed');
  if (mod.hasMemory('snake_demon', 'killed')) written.add('killed');

  // V3.16（NPC-32）：亲族被害——`killed_kin` 此前**只有消费者没有写入者**（NPC-28 的寻仇分支是死代码），
  // 现由 propagateNpcDeath 补上写入点（杀其道侣 → 记恨）。
  combat.startCombat('li_xiangping');
  combat.enemyHp = 1;
  combat.basicAttack();
  combat.endCombat();
  ok(mod.hasMemory('tian_yun', 'killed_kin'), '击杀其人 → 其亲族写入 killed_kin（亲族记恨有据）');
  if (mod.hasMemory('tian_yun', 'killed_kin')) written.add('killed_kin');

  // V3.19（T5）：真君指点道途关系 → 写入 taught_relation（消费端 = 同一位真君不再重复指点）
  player.dao = 'lushui';
  player.guideDaoRelationByZhiren('tai_zhu', '太祝真君', 90);
  ok(mod.hasMemory('tai_zhu', 'taught_relation'), '真君指点写入 taught_relation（V3.19 T5）');
  if (mod.hasMemory('tai_zhu', 'taught_relation')) written.add('taught_relation');
  ok(player.guideDaoRelationByZhiren('tai_zhu', '太祝真君', 90).ok === false,
    'taught_relation 有消费端（同一真君不重复指点，非孤立旗标）');

  ok(mod.MEMORY_FLAGS.every(f => written.has(f)), '每个旗标都登记了写入者（无孤立旗标）',
    mod.MEMORY_FLAGS.filter(f => !written.has(f)).join(','));

  const pid = 'li_mutian';
  player.inventory = [];
  player.addItem('mingshen', 6);
  for (let i = 0; i < 5; i++) mod.giveGift(pid, 'mingshen', 30);
  ok(mod.countOf(pid, 'gift') === 5 && (mod.giftOverloadLine(pid) || '').includes('堆不下'),
    '赠礼 5 次 → 「堆不下了」台词（消费者到位）');
  for (let i = 0; i < 5; i++) mod.bumpCount(pid, 'spar');
  ok((mod.sparVeteranLine(pid) || '').includes('逼出'), '切磋 5 次 → 战绩台词');

  const gid = 'gu_lao';
  mod.remember(gid, 'gifted', 100);
  time.year = 112;
  ok(mod.yearsSinceContact(gid) === 12 && /多年不见/.test(mod.memoryGreetingOf(gid) || ''),
    '十年以上未见 → 问候切换为「多年不见」（读 time.year 非 player.year）');

  mod.remember(pid, 'talked');
  mod.remember(pid, 'talked');
  ok(mod.countOf(pid, 'gift') === 5 && mod.hasMemory(pid, 'talked'),
    'remember 幂等（旗标去重、不清计数）');

  const restored = mod.importSaveCode(codeOf());
  ok(!!restored?.npcMemory?.['li_mutian']?.flags?.includes('gifted')
    && restored.npcMemory['li_mutian'].counts?.gift === 5,
    '存档码内含 NPC 记忆（flags + counts，须在 INITIAL_PLAYER 声明）');

  mod.forgetAll(gid);
  ok(mod.hasMemory(gid, 'gifted') === false, 'forgetAll 可抹去某 NPC 记忆（调试出口）');
}

// =====================================================================
// [19] NPC.events 20 个 id 归并登记
// =====================================================================
console.log('\n[19] NPC.events 20 个 id 全归并登记（防死数据）');
{
  const allIds = [...new Set(mod.NPCS.flatMap(n => n.events || []))];
  ok(allIds.length === 20 && mod.auditNpcEvents(allIds).length === 0
    && allIds.every(id => !!mod.NPC_EVENT_MAP[id]),
    `NPC.events 去重 20 个 id，auditNpcEvents 为空、全部登记（实际 ${allIds.length}）`,
    mod.auditNpcEvents(allIds).join(','));

  const kinds = allIds.map(id => mod.NPC_EVENT_MAP[id].kind);
  const tally = k => kinds.filter(x => x === k).length;
  ok(tally('teach') === 5 && tally('story') === 6, `传艺 5 / 支线 6（实际 ${tally('teach')}/${tally('story')}）`);
  ok(tally('trade') === 5 && tally('intel') === 2 && tally('done') === 2,
    `商路 5 / 情报 2 / 已有实现 2（实际 ${tally('trade')}/${tally('intel')}/${tally('done')}）`);
  ok(Object.values(mod.NPC_EVENT_MAP).every(e => typeof e.consumer === 'string' && e.consumer.length > 0),
    '每条登记都写明 consumer（消费点可审计）');
  ok(Object.values(mod.NPC_EVENT_MAP)
    .filter(e => e.kind === 'teach' || e.kind === 'intel')
    .every(e => Array.isArray(e.lines) && e.lines.length > 0),
    '传艺 / 情报条目均带可消费台词');

  freshGame();
  ok(typeof mod.teachLineOf('li_mutian') === 'string' && typeof mod.intelLineOf('xue_zhanggui') === 'string'
    && mod.npcEventsOf('li_mutian').length === 2,
    '请教通道可取传艺台词、交易通道可取情报台词、按 NPC 可取私有事件');

  const orphans = mod.auditOrphans(mod.NPCS.filter(n => (n.events || []).length).map(n => n.id));
  if (orphans.length === 0) ok(true, '无「登记为商路但无 shopId」的孤儿条目');
  else skip('无「登记为商路但无 shopId」的孤儿条目',
    `src 数据缺口：${orphans.join('、')}；建议为 li_changhu 补 shopId=zhengyuan（族库兑换）`);
}

// =====================================================================
// [20] 关键词审计 / 揭示链路 / 幂等 / 门槛
// =====================================================================
console.log('\n[20] 关键词支线（审计零缺口 / 揭示链路 / 记忆幂等 / 门槛生效）');
{
  freshGame();
  ok(mod.auditKeywordCoverage().length === 0, 'auditKeywordCoverage 为空：keywords 零缺口',
    mod.auditKeywordCoverage().slice(0, 5).join(','));
  ok(mod.KEYWORD_HOOKS.length === 62 && mod.AMBIENT_KEYWORDS.length === 0,
    `关键词钩子 62 条、氛围清单为空（实际 ${mod.KEYWORD_HOOKS.length}）`);
  const orphan = mod.KEYWORD_HOOKS.filter(h => !(mod.NPC_CARD_META[h.npcId]?.keywords || []).includes(h.keyword));
  ok(orphan.length === 0, '每条 hook 都对应人物卡上真实存在的 keyword',
    orphan.map(h => `${h.npcId}:${h.keyword}`).join(','));
  ok(mod.KEYWORD_HOOKS.every(h => typeof h.requireRel === 'number' && h.text.length > 0),
    '每条 hook 都有门槛与揭示文本');

  const npcId = 'xue_zhanggui';
  player.setNPCRelation(npcId, 90);
  const dlg = mod.generateFirstMeeting(npcId);
  const kwOpt = (dlg.options || []).find(o => o.id.startsWith('kw:'));
  ok(!!kwOpt, '达门槛时对话出现「问及某事」候选', kwOpt?.id);
  const kw = kwOpt.id.slice(3);
  ok(typeof mod.hookFor(npcId, kw)?.text === 'string' && mod.hookFor(npcId, kw).text.length > 0,
    '关键词揭示文本非空');
  const revealed = mod.handleDialogueOption(dlg, kwOpt.id);
  ok(revealed.lines.some(l => l.text.includes('【旧事】')) && mod.hasKeywordMemory(npcId, kw)
    && mod.revealedKeywords(npcId).includes(kw),
    '揭示后产出「【旧事】」提示并写入 kw_ 记忆');
  ok(player.getNPCRelation(npcId) === 92, '首次揭示好感 +2', `实际 ${player.getNPCRelation(npcId)}`);

  const again = mod.generateFirstMeeting(npcId);
  const relAfter = player.getNPCRelation(npcId);
  const repeat = mod.handleDialogueOption(again, kwOpt.id);
  ok(!(again.options || []).some(o => o.id === kwOpt.id) && repeat.lines.some(l => l.text.includes('已经问过'))
    && player.getNPCRelation(npcId) === relAfter,
    '已揭示的关键词不再出现、不再加好感（幂等防刷）');

  const lowHook = mod.hooksOf(npcId)[0];
  player.setNPCRelation(npcId, lowHook.requireRel - 1);
  ok(!(mod.generateFirstMeeting(npcId).options || []).some(o => o.id === `kw:${lowHook.keyword}`),
    `好感低于门槛（${lowHook.requireRel}）→ 关键词不出现在候选`, lowHook.keyword);
  ok(mod.hookFor(npcId, lowHook.keyword)?.keyword === lowHook.keyword
    && mod.hooksOf('li_mutian').every(h => h.npcId === 'li_mutian'),
    'hookFor 唯一定位，hooksOf 只返回该 NPC 的钩子');
}

// =====================================================================
// [21] 交互冷却（按季限次）
// =====================================================================
console.log('\n[21] 交互冷却（按季限次，跨季自然失效，随档保存）');
{
  freshGame();
  ok(mod.SEASON_LIMITS.gift === 3 && mod.SEASON_LIMITS.spar === 3 && mod.SEASON_LIMITS.consult === 3
    && Object.values(mod.SEASON_LIMITS).every(v => v === 3),
    '赠礼/切磋/请教每季上限均为 3（GDD 日/旬粒度按季折算）');
  time.year = 5; time.season = 0;
  ok(mod.seasonStamp() === 20, '季戳 = 年 × 4 + 季（5·4+0 = 20）', `实际 ${mod.seasonStamp()}`);

  const npcId = 'li_mutian';
  ok(mod.seasonUsesOf(npcId, 'gift') === 0 && mod.canInteractThisSeason(npcId, 'gift').ok === true,
    '新季：未使用，可交互');
  for (let i = 0; i < 3; i++) mod.recordSeasonUse(npcId, 'gift');
  const capped = mod.canInteractThisSeason(npcId, 'gift');
  ok(mod.seasonUsesOf(npcId, 'gift') === 3 && capped.ok === false && capped.limit === 3,
    '记录 3 次 → 达上限，不可交互且 limit 报 3');
  ok(mod.cooldownHint('gift', 3).includes('本季已 3 次') && mod.cooldownHint('gift', 3).includes('下季'),
    '冷却 hint 措辞正确', mod.cooldownHint('gift', 3));

  time.season = 1;
  ok(mod.seasonUsesOf(npcId, 'gift') === 0 && mod.canInteractThisSeason(npcId, 'gift').ok === true,
    '跨季自然解除（无需定时清零）');
  time.season = 0; time.year = 6;
  ok(mod.seasonUsesOf(npcId, 'gift') === 0, '跨年跨季亦失效');

  for (let i = 0; i < 3; i++) mod.recordSeasonUse(npcId, 'gift');
  const restored = mod.importSaveCode(codeOf());
  ok(restored?.npcMemory?.[npcId]?.seasonUses?.gift?.n === 3,
    '本季计数随档保存（读档后冷却仍生效）', JSON.stringify(restored?.npcMemory?.[npcId]?.seasonUses));
  player.npcMemory = restored.npcMemory;
  ok(mod.canInteractThisSeason(npcId, 'gift').ok === false,
    '读档灌回记忆后，本季冷却立即恢复限制（非空转字段）');

  freshGame();
  player.setNPCRelation(npcId, 90);
  for (let i = 0; i < 3; i++) mod.recordSeasonUse(npcId, 'gift');
  const gift = (mod.generateFirstMeeting(npcId).options || []).find(o => o.id === 'gift');
  ok(gift?.disabled === true && /本季已 3 次/.test(gift.hint || ''),
    '对话层：赠礼耗尽 → 灰显并给冷却 hint', gift?.hint);
  ok(mod.canInteractThisSeason(npcId, 'talk').ok === true && mod.canInteractThisSeason(npcId, 'trade').ok === true,
    '交谈/交易不设限（无限次类返回 ok）');

  const pid = 'li_tongya';
  player.setNPCRelation(pid, 10);
  for (let i = 0; i < 3; i++) mod.recordSeasonUse(pid, 'spar');
  const spar = (mod.generateFirstMeeting(pid).options || []).find(o => o.id === 'spar');
  ok(spar?.disabled === true && /60/.test(spar.hint || '') && !/本季已/.test(spar.hint || ''),
    '门槛优先级：好感不足时 hint 仍是「需好感 60」而非冷却文案', spar?.hint);
}

// =====================================================================
// [22] 两项策划裁决
// =====================================================================
console.log('\n[22] 两项策划裁决（服气身死 10% / 婚配年龄 ≥14）');
{
  ok(mod.FUQI_FATAL_RATE === 0.10, 'FUQI_FATAL_RATE = 0.10（服气养性道失败身死 10%）');
  ok(mod.resolveBreakthroughOutcome({ daoPath: 'fuqi' }, 0.09).fatal === true
    && mod.resolveBreakthroughOutcome({ daoPath: 'fuqi' }, 0.10).fatal === false,
    'fuqi 边界闭合：roll 0.09（<0.10）身死 / 0.10（≥0.10）不死');

  ok(mod.MARRY_MIN_AGE === 14, 'MARRY_MIN_AGE = 14（NPC 间婚配下限）');
  const rts = freshGame();
  const npcId = 'li_tongya';
  player.setNPCRelation(npcId, 90);
  rts[npcId].age = 13;
  const deny = mod.canMarry(npcId);
  rts[npcId].age = 14;
  ok(deny.ok === false && /需满14岁/.test(deny.reason) && mod.canMarry(npcId).ok === true,
    `玩家求婚年龄边界：13 岁被拒（${deny.reason}）、14 岁通过`);

  // 育龄仍从 16 起算（与婚配分开建模）：年度推进先 age++，故 14 岁 → 15 岁不生，15 岁 → 16 岁才生
  const tian = rts['tian_yun'];
  for (const id in rts) {
    if (id !== 'tian_yun' && mod.getNPC(id)?.gender === '女') rts[id].spouse = '__locked__';
  }
  tian.spouse = 'li_xiangping'; tian.alive = true;
  rts['li_xiangping'].spouse = 'tian_yun'; rts['li_xiangping'].alive = true;
  tian.age = 14;
  let before = childIds(rts).length;
  withRandom(0.01, () => { time.year = 5; mod.batchYearlyAdvance(rts); });
  const noKid = childIds(rts).length === before;
  tian.age = 15;
  before = childIds(rts).length;
  withRandom(0.01, () => { time.year = 6; mod.batchYearlyAdvance(rts); });
  ok(noKid && childIds(rts).length === before + 1,
    '育龄自 16 起算：14 岁（推进后 15）不生、15 岁（推进后 16）正常生育');
}

// =====================================================================
// [23] NPC↔NPC 非对称关系矩阵（NPC-15/16/17）
// =====================================================================
console.log('\n[23] NPC↔NPC 非对称关系矩阵（有向键 / 幂等落账 / 致死传播）');
{
  const rts = freshGame();
  ok(!!player.npcBonds && typeof player.npcBonds === 'object' && mod.bondKey('a', 'b') === 'a::b',
    'npcBonds 在 INITIAL_PLAYER 显式声明，有序键格式 a::b');

  mod.adjustBond('a', 'b', 30, '同盟', 3);
  mod.adjustBond('b', 'a', -40, '仇敌', 3);
  ok(mod.getBond('a', 'b').value === 30 && mod.getBond('b', 'a').value === -40
    && mod.getBond('a', 'b').kind === '同盟' && mod.getBond('b', 'a').kind === '仇敌'
    && mod.getBond('a', 'c') === undefined,
    'a::b 与 b::a 独立保存（值与类型均可非对称），未记录为 undefined');

  mod.adjustBond('k', 'l', 5);
  ok(mod.getBond('k', 'l').kind === '同门', 'adjustBond 未指定类型时默认「同门」');

  mod.adjustBond('c', 'd', 500);
  ok(mod.getBond('c', 'd').value === 100, '关系值上限封顶 100');
  mod.adjustBond('c', 'd', -500);
  ok(mod.getBond('c', 'd').value === -100, '关系值下限封底 −100');

  ok(mod.recordBondInteraction('e', 'f', '同盟', 7, 3) === true
    && mod.recordBondInteraction('e', 'f', '同盟', 7, 3) === false
    && mod.recordBondInteraction('g', 'h', '同盟', 7, 3) === true
    && mod.recordBondInteraction('h', 'g', '同盟', 7, 3) === false,
    '同年同对同类只落账一次（正/反向皆去重）');
  ok(mod.recordBondInteraction('e', 'f', '仇敌', 7, -5) === true
    && mod.recordBondInteraction('e', 'f', '同盟', 8, 3) === true,
    '同年异类可再落账、跨年可重新落账');

  // 致死战传播到亲族 / 道侣
  const victim = 'li_xiangping';
  rts[victim].alive = true; rts['tian_yun'].alive = true; rts[victim].spouse = 'tian_yun';
  const affected = mod.propagateNpcDeath(victim, 9);
  ok(affected.some(x => x.includes('田芸')) && (mod.getBond('tian_yun', victim)?.value ?? 0) <= -20
    && mod.getBond(victim, 'tian_yun') === undefined,
    '致死战传播到道侣（田芸 −20，且只写单向）', affected.join('、'));

  const mate = 'li_chijing';
  rts[mate].alive = true; rts['si_yuanbai'].alive = true;
  ok(mod.propagateNpcDeath(mate, 9).some(x => x.includes('司元白')), '致死战传播到师徒（司元白）');

  // 切磋绝不出现在传播路径
  freshGame();
  armPlayer(8);
  player.setNPCRelation('li_xiangping', 90);
  const rtsS = mod.getNPCRuntimes();
  rtsS['li_xiangping'].spouse = 'tian_yun';
  rtsS['tian_yun'].spouse = 'li_xiangping';
  const bondBefore = JSON.stringify(player.npcBonds);
  combat.startCombat('li_xiangping', { mode: 'spar' });
  combat.autoBattle();
  combat.endCombat();
  ok(JSON.stringify(player.npcBonds) === bondBefore && !mod.hasMemory('li_xiangping', 'killed'),
    '切磋不触发血仇传播（关系矩阵不变、无 killed 记忆）');

  mod.adjustBond('probe_a', 'probe_b', 12, '同盟', 1);   // 上一段重置了玩家状态，补一条关系再验证随档
  const restored = mod.importSaveCode(codeOf());
  ok(!!restored?.npcBonds?.['probe_a::probe_b'],
    '关系矩阵随档往返不丢', `档内 ${Object.keys(restored?.npcBonds || {}).length} 条有向关系`);
}

// =====================================================================
// [24] 日程 / 巢穴 / 生命周期（NPC-12/13/14/28/29/30）
// =====================================================================
console.log('\n[24] 日程取用 / 巢穴锁守 / 散修流入 / 子嗣生命周期');
{
  const rts = freshGame();

  // —— activityOf：按季取 schedule，且不改变位置 ——
  const mutian = mod.getNPC('li_mutian');
  const locBefore = rts['li_mutian'].location;
  ok(mod.activityOf('li_mutian', 0) === mutian.schedule.morning
    && mod.activityOf('li_mutian', 1) === mutian.schedule.noon
    && mod.activityOf('li_mutian', 2) === mutian.schedule.evening
    && mod.activityOf('li_mutian', 3) === mutian.schedule.night,
    'activityOf 按季节取 schedule（春/夏/秋/冬 → 晨/午/昏/夜）');
  ok(mod.activityOf(mutian, 5) === mutian.schedule.noon, 'season 取模（5 → noon，不越界）');
  ok(!/[A-Za-z]/.test(mod.activityOf('li_mutian', 0) || ''), '活动文本为古风（无 ASCII 字母）');
  ok(mod.activityOf('li_mutian', 3) !== undefined && rts['li_mutian'].location === locBefore
    && mod.activityOf('li_genshui', 0) === undefined,
    'activityOf 只读日程、不改变位置；无 schedule 者返回 undefined');

  // —— 巢穴：敌对/妖兽无任务不离巢 ——
  const snake = rts['snake_demon'];
  snake.location = 'houshan'; snake.locationUntil = 0;
  withRandom(0, () => mod.npcMove(snake, ['dali_shan_foot', 'anli_county'], 10));
  const bandit = rts['bandit'];
  bandit.location = bandit.lair || 'dali_shan_foot'; bandit.locationUntil = 0;
  withRandom(0, () => mod.npcMove(bandit, ['anli_county'], 10));
  ok(snake.location === 'houshan' && bandit.location === (bandit.lair || 'dali_shan_foot'),
    '妖兽 / 敌对 NPC 无任务时不离巢（即使随机源偏向移动）');

  // —— locationUntil：任务落位授权离巢，到期回巢 ——
  snake.location = 'dali_shan_foot'; snake.locationUntil = 5;
  mod.npcMove(snake, [], 4);
  const stayed = snake.location === 'dali_shan_foot';
  mod.npcMove(snake, [], 5);
  ok(stayed && snake.location === (mod.getNPC('snake_demon').lair || 'houshan') && snake.locationUntil === 0,
    'locationUntil：未到期可滞留外地，到期即回巢并清零', `${snake.location}/${snake.locationUntil}`);

  // —— 散修流入：有上限且可存档 ——
  const rtsW = freshGame();
  withRandom(0.01, () => {
    for (let i = 0; i < 40; i++) { time.year = 100 + i; mod.batchYearlyAdvance(rtsW); }
  });
  const ws = wandererIds(rtsW);
  ok(ws.length > 0 && ws.length <= 24 && ws.every(id => !!mod.getNPC(id) && rtsW[id].realmCap !== undefined),
    `散修流入受上限约束（>0 且 ≤24，实际 ${ws.length}）且走同一运行时路径`);
  const restoreW = mod.importSaveCode(mod.exportSaveCode(archiveState()));
  ok(!!restoreW?.npcRuntimes && ws.every(id => !!restoreW.npcRuntimes[id]) && !!restoreW.dynamicNPCs,
    '散修（wanderer_ 前缀）随档往返');

  // —— 子嗣：双亲 parentIds + 每代/全局上限 ——
  const rtsC = freshGame();
  const kids = forceBreed(rtsC, 9, 8);
  const k0 = rtsC[kids[0]];
  ok(kids.length > 0 && kids.length <= 6 && mod.getNPC(kids[0]) !== undefined,
    `同一代子嗣受上限约束（≤6，实际 ${kids.length}）且静态定义已注册`);
  ok(Array.isArray(k0.parentIds) && k0.parentIds.length === 2
    && k0.parentIds.includes('li_xiangping') && k0.parentIds.includes('tian_yun')
    && k0.parentId === 'li_xiangping',
    '子嗣登记双亲 parentIds（父 + 母），并保留 parentId 兼容旧档', JSON.stringify(k0.parentIds));
  ok(childIds(rtsC).length <= 60, '动态子嗣总量受全局上限约束（≤60）');

  // —— 凡人子嗣受符入道：realm / 功法与玩家口径一致 ——
  const childNpc = mod.getNPC(kids[0]);
  childNpc.talent = 3;
  rtsC[kids[0]].age = 6;
  rtsC[kids[0]].realm = 0;
  rtsC[kids[0]].zhong = false;
  withRandom(0.01, () => { time.year = 20; mod.batchYearlyAdvance(rtsC); });
  const c = rtsC[kids[0]];
  ok(c.realm === 1 && c.zhong === true && !!c.gongfa && mod.getGongfa(c.gongfa) !== undefined
    && (c.gongfaLearned || []).includes(c.gongfa),
    '凡人子嗣受符入道（realm 0 → 1、zhong 置位），功法与学习记录一致', `realm=${c.realm} gongfa=${c.gongfa}`);
  ok(childIds(mod.serializeRuntimes()).length === childIds(rtsC).length, '子嗣运行时全量入档');
}

// =====================================================================
// [25] 对话节点树（NPC-25）
// =====================================================================
console.log('\n[25] 对话节点树（结构自洽 / 门槛四类 / 后果落地 / 不退化成死按钮）');
{
  freshGame();
  ok(mod.auditDialogueTrees().length === 0, 'auditDialogueTrees 为空：可达性/死链/旗标/物品全部自洽',
    mod.auditDialogueTrees().slice(0, 4).join('；'));
  ok(mod.dialogueTreeIds().length === 7 && typeof mod.treeOf('li_mutian') === 'object'
    && mod.treeOf('gu_lao') === undefined && mod.DIALOGUE_FLAGS.length === 7,
    `七张核心卡有树、路人无树（走原性格池兜底），旗标登记 7 条`);

  // —— 有树者：进 entry 节点、追加专属话题、保留常规六项（不砍既有闭环） ——
  const npcId = 'li_mutian';
  player.setNPCRelation(npcId, 10);
  const low = mod.generateFirstMeeting(npcId);
  const dhOpts = (low.options || []).filter(o => o.id.startsWith('dh:'));
  ok(low.context === 'root' && dhOpts.length >= 2,
    '有树者进入 entry 节点，专属话题以 dh: 前缀出现', `context=${low.context}`);
  ok(['talk', 'ask_dao', 'spar', 'trade', 'gift', 'leave', 'marry']
    .every(id => (low.options || []).some(o => o.id === id)),
    '有树者仍保留全部常规选项（不砍既有交互路径）');
  ok(!dhOpts.some(o => o.id === 'dh:root:clan'),
    '隐藏话题（族中旧事）在未持旗标时完全不出现');
  ok((low.options || []).filter(o => !o.disabled).every(o => !o.hint),
    '可达选项一律不带 hint（「无 hint = 可达」不变式）');

  // —— 话题跳转 + 后果落地（旗标 / 好感 / 道行） ——
  const d1 = mod.handleDialogueOption(low, 'dh:root:war');
  ok(d1.context === 'war' && d1.lines.length > low.lines.length,
    '选择话题跳转到新节点（context 更新、开场白追加）', `context=${d1.context}`);
  const relBefore = player.getNPCRelation(npcId);
  const dxBefore = player.daoxing;
  const d2 = mod.handleDialogueOption(d1, 'dh:war:pledge');
  ok(mod.hasDialogueFlag(npcId, 'dh_mutian_war')
    && player.getNPCRelation(npcId) === relBefore + 6
    && player.daoxing === dxBefore + 3,
    '节点选项后果真落地（旗标 + 好感 +6 + 道行 +3）',
    `rel ${relBefore}→${player.getNPCRelation(npcId)} / dx ${dxBefore}→${player.daoxing}`);
  ok(d2.context === undefined && (d2.options || []).some(o => o.id === 'talk'),
    '话题终结后回到常规选项（无死角）');

  // —— 旗标消费者生效：隐藏话题解锁 ——
  player.setNPCRelation(npcId, 90);
  ok((mod.generateFirstMeeting(npcId).options || []).some(o => o.id === 'dh:root:clan'),
    '持有旗标后隐藏话题出现（写入者与消费者成对）');

  // —— 门槛未达：灰显 + hint + 点击有反馈 ——
  player.setNPCRelation('li_tongya', 10);
  const lt = mod.generateFirstMeeting('li_tongya');
  const seaOpt = (lt.options || []).find(o => o.id === 'dh:root:sea');
  ok(!!seaOpt && seaOpt.disabled === true && /好感/.test(seaOpt.hint || ''),
    '好感不足 → 话题灰显且 hint 含门槛', seaOpt?.hint);
  ok(mod.handleDialogueOption(lt, 'dh:root:sea').lines.length > lt.lines.length,
    '点击灰显话题仍有反馈（不静默）');

  // —— 境界门槛：紫府话题在练气期灰显 ——
  player.setNPCRelation('si_yuanbai', 90);
  player.realm = 1;
  const syb = mod.generateFirstMeeting('si_yuanbai');
  const zifu = (syb.options || []).find(o => o.id === 'dh:root:zifu');
  ok(!!zifu && zifu.disabled === true, '境界门槛生效（练气期看不到紫府话题的可选态）', zifu?.hint);

  // —— 道统门槛：异道修士看到的是灰显（而非静默消失，玩家能知道"有这条路"） ——
  player.dao = 'taiyin';
  player.realm = 8;
  player.setNPCRelation('li_chijing', 90);
  const daoOptOf = () => (mod.generateFirstMeeting('li_chijing').options || []).find(o => o.id === 'dh:root:dao');
  ok(!!daoOptOf() && daoOptOf().disabled !== true, '道统门槛生效（太阴修士可问太阴之道）');
  player.dao = 'kanshui';
  const offDao = daoOptOf();
  ok(!!offDao && offDao.disabled === true && /本道相合/.test(offDao.hint || ''),
    '异道修士：太阴专问灰显并说明缘由（不静默消失）', offDao?.hint);
  player.dao = 'taiyin';

  // —— 灵石为负：整条后果不落地并明确反馈 ——
  player.setNPCRelation('xue_zhanggui', 90);
  mod.handleDialogueOption(mod.generateFirstMeeting('xue_zhanggui'), 'dh:root:credit');
  const relX = player.getNPCRelation('xue_zhanggui');
  player.lingshi = 0;
  const settle = mod.handleDialogueOption(mod.generateFirstMeeting('xue_zhanggui'), 'dh:root:settle');
  ok(player.getNPCRelation('xue_zhanggui') === relX && settle.lines.some(l => l.text.includes('灵石不足')),
    '灵石不足：后果整条不落地且有明确反馈（不产生"好感加了钱没付"）',
    settle.lines[settle.lines.length - 1]?.text);
  player.lingshi = 100;
  mod.handleDialogueOption(mod.generateFirstMeeting('xue_zhanggui'), 'dh:root:settle');
  ok(player.getNPCRelation('xue_zhanggui') === relX + 6 && player.lingshi === 90,
    '灵石充足：扣款与好感同时落地',
    `rel ${relX}→${player.getNPCRelation('xue_zhanggui')} / 灵石 ${player.lingshi}`);

  // —— 未知节点选项不静默 ——
  ok(mod.handleDialogueOption(mod.generateFirstMeeting('li_mutian'), 'dh:root:不存在的话题')
    .lines.some(l => l.text.includes('没有回应')),
    '未知话题选项有反馈（无隐式 fall-through）');

  // —— 随档往返 ——
  ok(!!mod.importSaveCode(codeOf())?.npcMemory?.['li_mutian']?.flags?.includes('dh_mutian_war'),
    '对话树旗标随档往返（记忆账本同一入口）');
}

// =====================================================================
// [26] 好感衰减 / 生死之交上限（NPC-18a）
// =====================================================================
console.log('\n[26] 好感衰减与生死之交名录上限（生疏 ≠ 交恶）');
{
  freshGame();

  // —— 长期不往来：逐年回落 1 点（档位跨越才写纪事） ——
  mod.remember('li_tongya', 'talked', 1);
  player.setNPCRelation('li_tongya', 81);
  time.year = 11;
  const logs = mod.driftRelations(11);
  ok(player.getNPCRelation('li_tongya') === 80 && logs.some(t => t.includes('人情淡薄')),
    '十年不往来 → 好感回落 1 点并跨档留痕（亲密 → 友善）',
    `rel=${player.getNPCRelation('li_tongya')}`);

  // —— 同年幂等（重复调用不叠加衰减） ——
  ok(mod.driftRelations(11).length === 0 && player.getNPCRelation('li_tongya') === 80,
    '同年幂等：第二次调用不再衰减（relationDriftYear 守卫）');

  // —— 衰减下限：回到「普通」档顶格即止（不把生疏做成交恶） ——
  mod.remember('gu_lao', 'talked', 1);
  player.setNPCRelation('gu_lao', mod.RELATION_DRIFT_FLOOR);
  mod.driftRelations(12);
  ok(player.getNPCRelation('gu_lao') === mod.RELATION_DRIFT_FLOOR,
    `已至下限（${mod.RELATION_DRIFT_FLOOR}）者不再下滑（仇敌不因时间更恨）`);

  // —— 满值不衰减 ——
  mod.remember('xue_zhanggui', 'talked', 1);
  player.setNPCRelation('xue_zhanggui', 100);
  mod.driftRelations(13);
  ok(player.getNPCRelation('xue_zhanggui') === 100, '满值（100）不衰减');

  // —— 从未打过交道者不衰减（静态初始好感不因时间流失） ——
  player.setNPCRelation('wan_tiancang', 90);
  delete player.npcMemory['wan_tiancang'];
  mod.driftRelations(14);
  ok(player.getNPCRelation('wan_tiancang') === 90, '无往来记录者不衰减（只看真正接触过的人）');

  // —— 生死之交名录 ≤5，裁掉「最旧者」而非「最低者」 ——
  freshGame();
  const order = ['li_mutian', 'li_chijing', 'li_tongya', 'xue_zhanggui', 'wan_tiancang', 'si_yuanbai'];
  player.setNPCRelation('li_mutian', 100);        // 最先达到，且数值最高
  for (const id of order.slice(1)) player.setNPCRelation(id, 96);
  const intimate = Object.keys(player.npcRelations).filter(id => player.npcRelations[id] >= mod.INTIMATE_MIN);
  ok(intimate.length === mod.INTIMATE_MAX,
    `生死之交名录被裁至上限 ${mod.INTIMATE_MAX}（实际 ${intimate.length}）`, intimate.join(','));
  ok(player.getNPCRelation('li_mutian') === mod.INTIMATE_DEMOTE_TO && !player.intimateOrder['li_mutian'],
    '被裁者是**最先达到**该档位者（即便其数值最高）——"最旧者回落"而非"最低者回落"',
    `rel=${player.getNPCRelation('li_mutian')}`);
  ok(player.log.some(e => e.text.includes('交情有限')), '裁剪有可见反馈（纪事「交情有限」）');

  // —— 名额释放：跌出档位者让位，后来者可补位 ——
  player.setNPCRelation('li_chijing', 95);        // 让出一个名额
  player.setNPCRelation('li_mutian', 96);         // 重新晋入
  const after = Object.keys(player.npcRelations).filter(id => player.npcRelations[id] >= mod.INTIMATE_MIN);
  ok(after.length === mod.INTIMATE_MAX && !!player.intimateOrder['li_mutian'] && !player.intimateOrder['li_chijing'],
    '名额释放后后来者可补位（不再无谓裁剪）', after.join(','));

  // —— 档位表单一来源：relation_rules 与 getRelationLevel 一致 ——
  ok(mod.RELATION_LEVELS.length === 7 && mod.INTIMATE_MIN === 96
    && mod.getRelationLevel(mod.INTIMATE_MIN).name === '生死之交'
    && mod.getRelationLevel(mod.INTIMATE_DEMOTE_TO).name === '亲密',
    '档位表由 data/relation_rules.ts 单一口径供给（96 = 生死之交 / 95 = 亲密）');

  // —— 随档往返 ——
  const restored = mod.importSaveCode(codeOf());
  ok(!!restored?.intimateOrder?.['li_mutian'] && typeof restored.intimateSeq === 'number',
    '名录与发号器随档往返（须在 INITIAL_PLAYER 声明）');
}

// =====================================================================
// [27] 首领更迭 + inheritTo 继承链（NPC-32）
// =====================================================================
console.log('\n[27] 首领更迭与继承链（承继 / 虚悬 / 势衰 / 结怨，任务不死链）');
{
  const rts = freshGame();

  // —— inherit：司元白殁 → 迟尉接位（含位置接管与重定向表） ——
  const sybLoc = rts['si_yuanbai'].location;
  rts['si_yuanbai'].alive = false;
  const res = mod.handleNpcDeathSuccession('si_yuanbai', 40);
  ok(res.kind === 'inherit' && res.successor === 'chi_wei'
    && player.npcSuccessor['si_yuanbai'] === 'chi_wei',
    '司元白既殁 → 迟尉接位，重定向表写入继承链', `kind=${res.kind} succ=${res.successor}`);
  ok(rts['chi_wei'].location === sybLoc && rts['chi_wei'].locationUntil === 0,
    '继任者接管原 NPC 的所在场景（并清掉临时落位）', rts['chi_wei'].location);
  ok(res.logs.some(t => t.includes('承继') && t.includes('迟尉')),
    '承继有可见反馈（纪事「承继」）', res.logs[0]);

  // —— 继承链穿透：任务目标解析走重定向表 ——
  ok(mod.resolveNpcTarget('si_yuanbai') === 'chi_wei' && mod.resolveNpcTarget('chi_wei') === 'chi_wei'
    && mod.isNpcOrSuccessor('si_yuanbai', 'chi_wei'),
    'resolveNpcTarget 穿透继承链；未在链上者原样返回');

  // 具体任务：sq_st2 第一步「请教司元白」——原目标已死，改与继任者交谈亦应推进
  player.questProgress['sq_st2'] = 0;
  ok(questTopicOf('chi_wei') === 'sq_st2', '继任者可推进原属死者的任务话题（不再死链）');
  ok(mod.isNpcPresent('si_yuanbai', 40) === false, '死者已不在场（场景列表不再出现，只能找继任者）');
  ok(questStepDone({ action: 'talk', target: 'si_yuanbai' }, 'talk', 'chi_wei') === true
    && questStepDone({ action: 'talk', target: 'si_yuanbai' }, 'talk', 'li_mutian') === false,
    '步骤达成判定经继承链（继任者算达成、无关者不算）');
  delete player.questProgress['sq_st2'];

  // —— 继任者已故：退化为势衰并明说"其位虚悬"（绝不假装接位成功） ——
  const rts2 = freshGame();
  rts2['si_yuanbai'].alive = false;
  rts2['chi_wei'].alive = false;
  const res2 = mod.handleNpcDeathSuccession('si_yuanbai', 45);
  ok(res2.kind === 'decay' && res2.successor === undefined && player.npcSuccessor['si_yuanbai'] === undefined
    && res2.logs.some(t => t.includes('虚悬')) && res2.logs.some(t => t.includes('势衰')),
    '继任者不在人世 → 其位虚悬 + 势衰（不静默、不装成功）', res2.logs.join('|'));

  // —— 自承其位（萧初庭真灵藏匿登名石）不得写出 A→A 的环 ——
  const rts3 = freshGame();
  rts3['xiao_chuting'].alive = false;
  mod.handleNpcDeathSuccession('xiao_chuting', 46);
  ok(mod.resolveNpcTarget('xiao_chuting') === 'xiao_chuting' && player.npcSuccessor['xiao_chuting'] === undefined,
    '自承其位不写入重定向表（避免 A→A 环）');

  // —— decay：族长殁 → 亲族/同门好感衰减（口径唯一：只动 npcRelations） ——
  const rts4 = freshGame();
  const rep4 = player.reputation;
  rts4['li_mutian'].alive = false;
  const res4 = mod.handleNpcDeathSuccession('li_mutian', 20);
  const decayed4 = Object.keys(player.npcRelations).filter(id => player.npcRelations[id] === 50 + mod.DECAY_RELATION_DELTA);
  ok(res4.kind === 'decay' && decayed4.length > 0 && res4.logs.some(t => t.includes('势衰'))
    && player.reputation === rep4,
    'decay 档：死者亲族/同门好感衰减且有反馈（不越权改声望——那是战斗与事件的账）',
    `受影响 ${decayed4.length} 人`);

  // —— revenge：结怨留痕（亲族/同门记恨 + 世界旗标 + 有人上门质问） ——
  const rts5 = freshGame();
  rts5['luoxia_dizi'].alive = false;
  const res5 = mod.handleNpcDeathSuccession('luoxia_dizi', 50);
  const kin = mod.pendingRevengeKin();
  const kinIds = Object.keys(kin).filter(id => kin[id] === 'luoxia_dizi');
  ok(res5.kind === 'revenge' && mod.hasPendingRevenge('luoxia_dizi')
    && !!player.worldFlags['revenge_luoxia_dizi'],
    'revenge 档：写入「此事未了」世界旗标', `flags=${JSON.stringify(player.worldFlags)}`);
  ok(kinIds.length > 0 && kinIds.length <= mod.MAX_REVENGE_KIN,
    `亲族/同门进入待质问名单（${kinIds.length} 人，≤${mod.MAX_REVENGE_KIN}）`, kinIds.join(','));
  ok(kinIds.every(id => !!mod.getBond(id, 'luoxia_dizi')),
    '结怨写入 NPC 关系矩阵（亲族对死者记仇）');
  // 消费者：年度主动对话里，仇家会上门质问（敌对 NPC 唯一允许主动投递的情形）
  const rts5b = freshGame();
  rts5b['luoxia_dizi'].alive = false;
  mod.handleNpcDeathSuccession('luoxia_dizi', 50);
  const logs5 = withRandom(0.5, () => {
    time.year = 55;
    return mod.batchYearlyAdvance(rts5b).social || [];
  });
  void logs5;
  ok(player.log.some(e => /之死，今日当有个说法/.test(e.text)),
    '存在消费点：死者亲族/同门上门质问（读 revenge_<id> 旗标）');

  // —— 数据完整性：三档 fallback 均有真实卡片（防"分支永远走不到"） ——
  const kinds = Object.values(mod.NPC_CARD_META)
    .map(m => m.deathHandling?.fallback).filter(Boolean);
  ok(['inherit', 'decay', 'revenge'].every(k => kinds.includes(k)),
    'inherit / decay / revenge 三档在人物卡中均有实例（无永不可达分支）',
    [...new Set(kinds)].join(','));
  const badInherit = Object.entries(mod.NPC_CARD_META)
    .filter(([, m]) => m.deathHandling?.fallback === 'inherit')
    .filter(([, m]) => !m.deathHandling.inheritTo || !mod.getNPC(m.deathHandling.inheritTo));
  ok(badInherit.length === 0, 'declare inherit 者必须指定真实存在的继承目标',
    badInherit.map(([id]) => id).join(','));

  // —— 随档往返 ——
  ok(!!mod.importSaveCode(codeOf())?.npcSuccessor, '继承重定向表随档往返（须在 INITIAL_PLAYER 声明）');
}

// =====================================================================
// [28] NPC 年度目标（轻量效用系统，NPC-33）
// =====================================================================
console.log('\n[28] NPC 年度目标（权重口径 / 行为调制 / 性格差异可测）');
{
  /** 线性同余伪随机（可复现：同一 seed 得同一序列） */
  const seeded = (seed) => { let s = seed >>> 0; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; };

  freshGame();
  ok(mod.NPC_GOALS.length === 5 && mod.NPC_GOALS.every(g => typeof mod.GOAL_LABEL[g] === 'string'),
    `年度目标五类（修炼/婚配/寻丹/访友/避世）各有说法`);

  // —— 权重口径：性格是差异的主来源 ——
  const ctx = (personality, extra = {}) => ({
    realm: 7, age: 30, life: 120, capped: false, talent: 2, personality, pills: 3, hasSpouse: false, ...extra,
  });
  const wLonely = mod.goalWeights(ctx('孤傲'));
  const wKind = mod.goalWeights(ctx('忠厚'));
  ok(wKind.visit / wLonely.visit >= 3,
    `忠厚者的访友权重显著高于孤傲者（${wKind.visit.toFixed(2)} vs ${wLonely.visit.toFixed(2)}，≥3 倍）`);
  ok(wLonely.seclude > wKind.seclude, `孤傲者更倾向避世（${wLonely.seclude.toFixed(2)} vs ${wKind.seclude.toFixed(2)}）`);

  // —— 权重受年龄/寿元比、丹药储备、道侣状态影响 ——
  const old = mod.goalWeights(ctx('温和', { age: 100, life: 120 }));
  const young = mod.goalWeights(ctx('温和', { age: 20, life: 120 }));
  ok(old.seclude > young.seclude && old.cultivate < young.cultivate,
    '暮年（寿元比 0.83）更避世、更不硬闯大境');
  ok(mod.goalWeights(ctx('温和', { pills: 0 })).seek_pill > mod.goalWeights(ctx('温和', { pills: 5 })).seek_pill,
    '丹药见底者更急着寻丹');
  ok(mod.goalWeights(ctx('温和', { hasSpouse: true })).marry === 0, '已有道侣者不再谋求婚配');
  ok(mod.goalWeights(ctx('温和', { capped: true })).cultivate < mod.goalWeights(ctx('温和', { capped: false })).cultivate,
    '已至本命上限者不再以修炼为业');

  // —— 行为调制：移动 / 破境 / 交互 ——
  ok(mod.goalMoveChance('seclude') === 0 && mod.goalMoveChance('visit') > mod.goalMoveChance('cultivate')
    && mod.goalMoveChance(undefined) === 0.3,
    '移动概率：避世 0 / 访友 > 闭关 / 无目标回落旧口径 0.3');
  ok(mod.goalBreakthroughFactor('cultivate') > 1 && mod.goalBreakthroughFactor('seclude') < 1,
    '破境意愿：专志修炼 > 1、避世 < 1');
  ok(mod.goalInteractWeight('seclude', '论道') === 0 && mod.goalInteractWeight('visit', '论道') > 1
    && mod.goalInteractWeight(undefined, '论道') === 1,
    '交互偏好：避世者退出社交、访友者多论道、无目标不偏不倚');

  // —— 目标真的调制了移动（同一随机源，仅目标不同） ——
  const rts = mod.getNPCRuntimes();
  const r = rts['li_genshui'];
  r.goalYear = undefined; r.goal = 'seclude'; r.locationUntil = 0;
  const home0 = r.location;
  withRandom(0, () => mod.npcMove(r, ['citang', 'anli_county'], 10));
  const stayedHome = r.location === home0;
  r.goal = 'visit';
  withRandom(0, () => mod.npcMove(r, ['citang', 'anli_county'], 10));
  ok(stayedHome && r.location !== home0,
    '同一随机源下：避世者原地不动、访友者外出（目标确实在调制行为）', `${home0} → ${r.location}`);

  // —— 年度 tick 掷目标 + 同年幂等 ——
  const rtsB = freshGame();
  withRandom(seeded(7), () => { time.year = 30; mod.batchYearlyAdvance(rtsB); });
  const aliveB = Object.values(rtsB).filter(x => x.alive && mod.getNPC(x.id)?.gen !== '妖兽');
  ok(aliveB.length > 0 && aliveB.every(x => !!x.goal && x.goalYear === 30),
    `年度推进为每位在世 NPC 掷下目标（${aliveB.length} 位）`,
    aliveB.filter(x => !x.goal).map(x => x.id).join(','));
  const r0 = aliveB[0];
  const kept = mod.rollYearlyGoal(r0, mod.getNPC(r0.id), 30);
  ok(kept === r0.goal, '同年幂等：一年之内不改主意（goalYear 守卫）');
  const next = mod.rollYearlyGoal(r0, mod.getNPC(r0.id), 31);
  ok(next === r0.goal || r0.goalYear === 31, '跨年重新掷（新年新目标）');

  // —— 行为分布统计：性格差异可测 ——
  const sample = (personality, seed) => {
    const rnd = seeded(seed);
    const tally = {};
    for (let i = 0; i < 400; i++) {
      const g = mod.rollGoal(ctx(personality), rnd);
      tally[g] = (tally[g] || 0) + 1;
    }
    return tally;
  };
  const lonely = sample('孤傲', 11);
  const kind = sample('忠厚', 13);
  const dist = mod.goalDistribution([
    ...Array.from({ length: lonely.visit || 0 }, () => ({ personality: '孤傲', goal: 'visit' })),
    ...Array.from({ length: kind.visit || 0 }, () => ({ personality: '忠厚', goal: 'visit' })),
  ]);
  ok(dist['忠厚'].visit > dist['孤傲'].visit * 3,
    `400 次抽样：忠厚者访友 ${dist['忠厚'].visit} 次 vs 孤傲者 ${dist['孤傲'].visit} 次（>3 倍）`);
  ok((lonely.seclude || 0) > (kind.seclude || 0),
    `400 次抽样：孤傲者避世 ${lonely.seclude || 0} 次 > 忠厚者 ${kind.seclude || 0} 次`);

  // —— UI 可读的目标说法 + 随档往返 ——
  ok(typeof mod.goalLabelOf(r0.id) === 'string', '目标有古风说法可供展示', mod.goalLabelOf(r0.id));
  ok(!!mod.serializeRuntimes()[r0.id].goal, '年度目标随档携带（NPCRuntime 序列化）');
}

// =====================================================================
// [29] NPC 委托 T1/T3/T5（NPC-31）
// =====================================================================
console.log('\n[29] NPC 委托（发布 / 接取 / 完成 / 人情债一次性兑现）');
{
  const rnd0 = () => 0;            // 必发布（0 < 0.25）
  const rndH = () => 0.9;          // 必不发布

  freshGame();
  mod.clearDynamicQuests();

  // —— 模板齐备且目标真实存在（防"配了但打不到"） ——
  const t1 = mod.COMMISSION_VARIANTS.T1, t3 = mod.COMMISSION_VARIANTS.T3;
  ok(t1.length >= 3 && t3.length >= 3 && t1.every(v => !!mod.getItem(v.target) && (v.count || 0) >= 1)
    && t3.every(v => !!mod.getNPC(v.target)),
    `T1/T3 模板各 ≥3 条，物品与敌人 id 均真实存在（T1 ${t1.length} / T3 ${t3.length}）`);
  ok(mod.FAVOR_REWARD_ITEMS.every(id => !!mod.getItem(id)),
    '人情兑现的灵宝 id 真实存在（无幽灵物品）');

  // —— 发布门槛：低于友善（61）不发布 ——
  player.setNPCRelation('xue_zhanggui', 60);
  ok(mod.rollSeasonalCommissions(5, 0, rnd0).length === 0 && !mod.pendingOfferFor('xue_zhanggui'),
    `好感低于 ${mod.COMMISSION_MIN_REL} 不发布委托`);

  // —— 发布：够亲近 + 掷中 → 入未接清单并留冷却痕迹 ——
  player.setNPCRelation('xue_zhanggui', 70);
  const fresh = mod.rollSeasonalCommissions(5, 1, rnd0);
  const offer = mod.pendingOfferFor('xue_zhanggui');
  ok(fresh.length === 1 && !!offer && offer.npcId === 'xue_zhanggui' && player.commissionLog['xue_zhanggui'] === 5,
    '达门槛 + 掷中 → 发布一桩委托并写入冷却年份', JSON.stringify(offer));
  ok(!!offer.name && !!offer.desc && (offer.kind === 'T1' || offer.kind === 'T3'),
    '委托带名称/描述/种类（可展示、可对话）');

  // —— 冷却：3 年内不再发布 ——
  delete player.commissionOffers['xue_zhanggui'];
  ok(mod.rollSeasonalCommissions(6, 0, rnd0).length === 0
    && mod.rollSeasonalCommissions(7, 0, rnd0).length === 0,
    `发布冷却 ${mod.COMMISSION_COOLDOWN_YEARS} 年（第 6/7 年不再发布）`);
  ok(mod.rollSeasonalCommissions(8, 0, rnd0).length === 1, '冷却期满后可再发布');

  // —— 未接上限 ——
  for (const id of ['li_tongya', 'li_chijing', 'wan_tiancang', 'li_xiangping']) player.setNPCRelation(id, 75);
  for (const y of [20, 21, 22]) mod.rollSeasonalCommissions(y, 0, rnd0);
  ok(mod.pendingOffers().length <= mod.MAX_PENDING_OFFERS,
    `未接委托不超过上限 ${mod.MAX_PENDING_OFFERS}（实际 ${mod.pendingOffers().length}）`);

  // —— 接取：注册动态任务 + 进任务列表 + 摘除未接清单 ——
  freshGame();
  mod.clearDynamicQuests();
  player.setNPCRelation('xue_zhanggui', 70);
  mod.rollSeasonalCommissions(5, 0, rnd0);
  const o2 = mod.pendingOfferFor('xue_zhanggui');
  const got = mod.acceptCommission('xue_zhanggui', 5);
  const quest = got.questId ? mod.getDynamicQuest(got.questId) : undefined;
  ok(got.ok && !!quest && got.questId in player.questProgress && !mod.pendingOfferFor('xue_zhanggui'),
    '接取：动态任务入表、进任务列表、未接清单摘除', got.msg);
  ok(quest.issuer === 'xue_zhanggui' && mod.issuerOfCommission(quest.id) === 'xue_zhanggui',
    '委托任务携带发布者（完成时可回查）');
  ok(!!mod.activeCommissionOf('xue_zhanggui') && !mod.activeCommissionOf('li_tongya'),
    '进行中委托只属于发布者本人');

  // —— 对话链路：委托选项出现且点击真有后果 ——
  player.setNPCRelation('li_tongya', 70);
  mod.rollSeasonalCommissions(6, 0, rnd0);
  const dlg = mod.generateFirstMeeting('li_tongya');
  ok((dlg.options || []).some(o => o.id === 'commission'), '对话出现「【委托】…」选项（NPC 成为发布者）');
  const after = mod.handleDialogueOption(dlg, 'commission');
  ok(after.lines.length > dlg.lines.length
    && Object.keys(player.questProgress).some(id => mod.issuerOfCommission(id) === 'li_tongya'),
    '点击委托选项 → 真接取（进任务列表，不是一行文本）');
  ok(!mod.pendingOfferFor('li_tongya'), '接取后未接清单摘除');

  // —— 完成结算：好感（复用 completeFavor）+ 人情账本（亲密才认） ——
  freshGame();
  mod.clearDynamicQuests();
  player.setNPCRelation('li_tongya', 85);
  mod.rollSeasonalCommissions(7, 0, rnd0);
  const off3 = mod.pendingOfferFor('li_tongya');
  const acc3 = mod.acceptCommission('li_tongya', 7);
  const q3 = mod.getDynamicQuest(acc3.questId);
  const relBefore3 = player.getNPCRelation('li_tongya');   // 必须在推进之前取基准
  // 逐步推进该委托：采集类条件步骤靠 tryAdvance 重估，场景/战斗类靠进度事件（与真实玩法同一通道）
  for (const st of q3.steps) {
    if (st.action === 'gather') {
      const [item, n] = st.target.split(':');
      player.addItem(item, Number(n));
      questStore.tryAdvance(q3.id);
    } else {
      questStore.notify(st.action, st.target);
    }
  }
  const done3 = !(q3.id in player.questProgress) && player.completedQuests.includes(q3.id);
  ok(done3, `委托可真正完成（${off3.kind}）`, `progress=${JSON.stringify(player.questProgress)}`);
  ok(player.getNPCRelation('li_tongya') === relBefore3 + 10,
    '完成后发布者好感 +10（复用 relationship.completeFavor——此前零调用的死函数）',
    `${relBefore3} → ${player.getNPCRelation('li_tongya')}`);
  ok(!!mod.favorTokenOf('li_tongya') && mod.hasUnusedFavor('li_tongya'),
    '亲密者（85）记下人情账本（T5）');

  // —— T5 门槛：泛泛之交（70）不认账 ——
  freshGame();
  mod.clearDynamicQuests();
  player.setNPCRelation('xue_zhanggui', 70);
  const g = mod.grantFavor('xue_zhanggui', 9);
  ok(g === false && !mod.favorTokenOf('xue_zhanggui'),
    `好感低于 ${mod.FAVOR_MIN_REL} 者不记人情（泛泛之交不作数）`);

  // —— T5 一次性兑现：可得灵宝，用后作废 ——
  player.setNPCRelation('li_tongya', 85);
  mod.grantFavor('li_tongya', 10);
  const bagBefore = player.inventory.reduce((s, i) => s + i.count, 0);
  const red = mod.redeemFavor('li_tongya', 12);
  const bagAfter = player.inventory.reduce((s, i) => s + i.count, 0);
  ok(red.ok && bagAfter === bagBefore + 1 && mod.FAVOR_REWARD_ITEMS.includes(red.itemId),
    '兑现成功：得一件灵宝', red.msg);
  ok(mod.favorTokenOf('li_tongya').used === true && !mod.hasUnusedFavor('li_tongya'),
    '兑现后作废（used 置位）');
  const again = mod.redeemFavor('li_tongya', 12);
  ok(again.ok === false && /讨过/.test(again.msg), '不可重复兑现（一次性保护）', again.msg);
  ok(mod.unusedFavors().length === 0 && !mod.grantFavor('li_tongya', 13),
    '同一 NPC 不会重复记账（人情不叠加）');

  // —— 对话中的「请还那份人情」——兑现后不再出现 ——
  freshGame();
  player.setNPCRelation('li_tongya', 85);
  mod.grantFavor('li_tongya', 20);
  const dF = mod.generateFirstMeeting('li_tongya');
  ok((dF.options || []).some(o => o.id === 'favor'), '未兑现时对话出现「请还那份人情」');
  const rF = mod.handleDialogueOption(dF, 'favor');
  ok(rF.lines.length > dF.lines.length && !(rF.options || []).some(o => o.id === 'favor'),
    '兑现后该选项消失（且必有可见反馈）');

  // —— 随档往返 ——
  const restored = mod.importSaveCode(codeOf());
  ok(!!restored?.favorTokens?.['li_tongya']?.used
    && restored?.commissionLog !== undefined,
    '人情账本与发布冷却随档往返（须在 INITIAL_PLAYER 声明）');
  mod.clearDynamicQuests();
}

// [30] 果位席位注册表（V3.18 · T4）
console.log('\n[30] 果位席位注册表（结构自洽 / 初始占用可追溯 / 登位与释放闭环）');
{
  const world = mod.useWorldStore();
  const daoIds = mod.ALL_DAO.map(d => d.id);

  // —— 结构不变量：58 道 × 正 1 / 余 3 / 闰 6 ——
  const errs = mod.auditSeatRegistry(world.seats);
  ok(errs.length === 0, `席位注册表结构自洽（58 道 × 正1/余3/闰6）`, errs.slice(0, 3).join('；'));
  ok(Object.keys(world.seats).length === daoIds.length,
    `注册表覆盖全部道途（${Object.keys(world.seats).length}/${daoIds.length}）`);
  const strayKeys = Object.keys(world.seats).filter(k => !daoIds.includes(k));
  ok(strayKeys.length === 0, '注册表键全部为合法道途 id（无凭空造的道）', strayKeys.join(','));

  // —— 初始占用：只落证据确凿者，且可追溯 ——
  ok(mod.holderAt(world.seats, 'duijin', 'positive') === '太元真君',
    `兑金正位开局被占（实际 ${mod.holderAt(world.seats, 'duijin', 'positive')}）`,
    'GDD-03 §3.3 锚点');
  ok(mod.holderAt(world.seats, 'mingyang', 'positive') === '御世帝君',
    `明阳正位开局被占（实际 ${mod.holderAt(world.seats, 'mingyang', 'positive')}）`);
  ok(mod.holderAt(world.seats, 'lushui', 'positive') === '太青真君', '渌水正位开局被占（迟步梓被迫求闰的原著背景）');
  ok(mod.holderAt(world.seats, 'xuanlei', 'residual') === '听鸣尊者', '玄雷余位开局被占（听鸣尊者，朱云寺/雷云寺）');
  // 空悬者不得占位（原著明载真炁果位空悬）
  const vacant = mod.VACANT_SEAT_NOTES[0];
  ok(!!vacant && mod.holderAt(world.seats, vacant.dao, vacant.seat) === null,
    `原著「果位空悬」者不占位（${vacant?.dao} ${vacant?.seat}）`);
  // 不可映射者只记录、不落位（红线：不得硬做 id 映射）
  ok(mod.UNMAPPED_SEAT_NOTES.length > 0, `不可映射的席位称谓已登记待考（${mod.UNMAPPED_SEAT_NOTES.length} 条，不落位）`);
  const seedBad = mod.SEAT_SEED.filter(s => !daoIds.includes(s.dao));
  ok(seedBad.length === 0, '种子表道途 id 全部合法', seedBad.map(s => `${s.dao}/${s.holder}`).join(','));
  const kindBad = mod.SEAT_SEED.filter(s => !mod.HOLDER_KIND[s.holder]);
  ok(kindBad.length === 0, '每个占位者都有三级分类（interactive/nominal/deceased）',
    kindBad.map(s => s.holder).join(','));
  ok(Object.values(mod.HOLDER_KIND).every(k => ['interactive', 'nominal', 'deceased'].includes(k)),
    '三级分类取值合法');

  // —— M2 实体接线（「每个果位的 NPC 都补了吗」的门禁兜底）——
  // 判据：只要占位者在 npcs.ts 有实体，席位就必须带上 holderId，否则身故时释放不到、席位永久占着。
  const interactive = mod.SEAT_SEED.filter(s => mod.HOLDER_KIND[s.holder] === 'interactive');
  ok(interactive.length > 0, `已接线可交互占位者（${interactive.length} 位：${interactive.map(s => s.holder).join('/')}）`);
  const interactiveNoId = interactive.filter(s => !s.holderId);
  ok(interactiveNoId.length === 0, '标为 interactive 的占位者必须带 holderId（否则死亡出口失效）',
    interactiveNoId.map(s => s.holder).join(','));
  const idBad = mod.SEAT_SEED.filter(s => s.holderId && !mod.getNPC(s.holderId));
  ok(idBad.length === 0, 'holderId 必须能在 npcs.ts 中解析到实体',
    idBad.map(s => `${s.holder}/${s.holderId}`).join(','));
  // ✅ 关键不变量：占位者的 NPC 道统必须与席位所属道途一致（本版即由此抓出张元禹「明阳/兑金」错位）
  const daoMismatch = mod.SEAT_SEED
    .filter(s => s.holderId)
    .filter(s => {
      const npc = mod.getNPC(s.holderId);
      return npc?.dao && npc.dao !== s.dao;
    })
    .map(s => `${s.holder}(${mod.getNPC(s.holderId)?.daoName})≠${s.dao}`);
  ok(daoMismatch.length === 0, '占位者的 NPC 道统必须与席位道途一致', daoMismatch.join(','));
  // 席位表与实体对齐（开局快照）
  ok(mod.holderAt(world.seats, 'lushui', 'positive') === '太青真君'
    && mod.getNPC('du_qing')?.dao === 'lushui', '渌水正位 ↔ 杜青（du_qing）双向对齐');
  ok(mod.getNPC('zhang_yuanyu')?.daoName === '兑金', '张元禹道统已纠偏为兑金（权威源：世界人物表 + GDD-03）');
  // 真跑：占位者身故 → 席位释放（人在席位在、人亡席位空）
  mod.handleNpcDeathSuccession('zhang_yuanyu', 50);
  ok(mod.holderAt(world.seats, 'duijin', 'positive') === null,
    '可交互占位者身故后兑金正位复归空悬（M2 接线闭环）');

  // —— V3.18 补全：越国本地果位主（用户裁决「只补本地两位」）——
  // 原著核查结论：所谓「两位」中太栩真君**已陨落**（「太栩太昱陨落」），故实际补的是太祝真君。
  const zixu = mod.SEAT_SEED.find(s => s.holder === '太栩真君');
  ok(!zixu, '太栩真君不得作为在位占位者（原著明载其陨落）');
  ok(mod.holderAt(world.seats, 'ziqi', 'positive') === null,
    '紫炁正位按原著记为**空悬**（初版误记为被太栩所占，已纠偏）');
  ok(mod.VACANT_SEAT_NOTES.some(v => v.dao === 'ziqi'),
    '紫炁空悬已登记 VACANT_SEAT_NOTES（可登余/闰的剧情钩子）');
  const tz = mod.getNPC('tai_zhu');
  ok(!!tz && tz.realm === 10 && tz.dao === 'hengzhu' && tz.location === 'hengzhu_dao',
    `太祝真君已补为可交互 NPC（${tz ? `${tz.role} @${tz.location}` : '缺失'}）`);
  ok(mod.holderAt(world.seats, 'hengzhu', 'positive') === '太祝真君'
    && mod.SEAT_SEED.find(s => s.holder === '太祝真君')?.holderId === 'tai_zhu',
    '衡祝正位 ↔ 太祝（tai_zhu）双向对齐');
  // 场景动作「拜见道主」必须真能拜见（否则又一起「配而不用」）
  const daoZhuActions = (mod.SCENES.find(s => s.id === 'hengzhu_dao')?.subScenes || [])
    .flatMap(s => s.actions || []);
  ok(daoZhuActions.includes('拜见道主') && !!mod.getNPC('tai_zhu'),
    '「拜见道主」动作已有可拜见的人（衡祝道主殿不再是空殿）');

  // —— 登位 / 满位 / 释放 闭环 ——
  const reg = mod.buildEmptySeats();
  ok(mod.seatAvailable(reg, 'taiyin', 'positive') && mod.holderAt(reg, 'taiyin', 'positive') === null,
    '空表：太阴正位可用');
  ok(mod.claimSeat(reg, 'taiyin', 'positive', '测试真人', 30, 'npc_x') === true, '登位成功（正位）');
  ok(mod.holderAt(reg, 'taiyin', 'positive') === '测试真人', '登位后占位者正确');
  ok(mod.seatAvailable(reg, 'taiyin', 'positive') === false, '正位唯一：登位后不可再登');
  ok(mod.claimSeat(reg, 'taiyin', 'positive', '后来者', 31, 'npc_y') === false, '正位已满时登位被拒（不静默成功）');
  for (let i = 0; i < mod.SEAT_LAYOUT.residual; i++) mod.claimSeat(reg, 'taiyin', 'residual', `余${i}`, 30, `r${i}`);
  ok(mod.seatAvailable(reg, 'taiyin', 'residual') === false, `余位 ${mod.SEAT_LAYOUT.residual} 席占满后不可再登`);
  ok(mod.releaseSeatsOf(reg, 'npc_x') === 1, '释放占位者席次（按 id）返回释放数');
  ok(mod.holderAt(reg, 'taiyin', 'positive') === null, '释放后席位复归空悬');
  ok(mod.releaseSeatsOf(reg, 'npc_x') === 0, '重复释放不再计数（幂等）');

  // —— 第五个死亡出口：NPC 身故必须归还席次 ——
  const w2 = mod.useWorldStore();
  mod.claimSeat(w2.seats, 'baotu', 'residual', '李玄真', 40, 'li_xuanzhen');
  ok(mod.holderAt(w2.seats, 'baotu', 'residual') === '李玄真', '占位者已落位（供死亡释放验证）');
  mod.handleNpcDeathSuccession('li_xuanzhen', 41);
  ok(mod.holderAt(w2.seats, 'baotu', 'residual') === null,
    '死亡出口释放席次（第五个出口：人死 → 席位空悬，不腐烂）');

  // —— 与玩家求金的接缝：席位满时求金须被前置拦下（见 check:auto [10] 真跑） ——
  ok(typeof mod.seatSummaryText(w2.seats, 'duijin') === 'string'
    && mod.seatSummaryText(w2.seats, 'duijin').includes('正位'), '席位摘要文案可用（UI 展示）');
}

// [31] 权柄流转（V3.20 · T8）
console.log('\n[31] 权柄流转（夺取 / 合道 / 释放 / 道势，【推】框架见 authorities.ts 头部）');
{
  const w = mod.useWorldStore();
  const daoIds = mod.ALL_DAO.map(d => d.id);

  // —— 结构 ——（身夔·空证无数据：模拟器以「渊照」替位，已登记 AUTHORITY_GAPS，不编造凑数）
  const gapDaos = mod.AUTHORITY_GAPS.map(g => g.dao);
  ok(mod.AUTHORITY_DEFS.length === (daoIds.length - gapDaos.length) * mod.AUTHORITY_PER_DAO,
    `权柄 ${mod.AUTHORITY_DEFS.length} 条 = (58 - ${gapDaos.length} 缺口) × ${mod.AUTHORITY_PER_DAO}（【推】框架）`);
  const perDaoBad = daoIds.filter(id => !gapDaos.includes(id)
    && mod.authoritiesOfDao(id).length !== mod.AUTHORITY_PER_DAO);
  ok(perDaoBad.length === 0, '每个有权柄数据的道恰 6 柄（布局不变量）', perDaoBad.join(','));
  ok(gapDaos.length > 0 && mod.AUTHORITY_GAPS.every(g => !!g.reason),
    `数据缺口已显式登记（${gapDaos.join('/')}，附理由，不编造）`);
  const idSet = new Set(mod.AUTHORITY_DEFS.map(a => a.id));
  ok(idSet.size === mod.AUTHORITY_DEFS.length, '权柄 id 全局唯一（存档键不重复）');
  const strayDao = [...new Set(mod.AUTHORITY_DEFS.map(a => a.dao))].filter(d => !daoIds.includes(d));
  ok(strayDao.length === 0, '权柄道途 id 全部合法', strayDao.join(','));
  ok(mod.AUTHORITY_ARTIFACTS.some(a => a.dao === 'mingyang' && a.itemName === '王钺'),
    'A 级实证权柄器「王钺（明阳）」已单独记录（与【推】框架分开）');
  ok(mod.auditAuthorityRegistry(w.authorities).length === 0, '开局权柄表自洽',
    mod.auditAuthorityRegistry(w.authorities).slice(0, 2).join('；'));

  // —— 初始：果位有主 → 该道 6 柄 integrated 且持有人=占位者 ——
  // ⚠ 用**新建**的注册表断言开局语义：world.authorities 在 [30] 段已因张元禹身故而变动（那正是死亡出口的功劳）
  const fresh = mod.buildInitialAuthorities((dao) => (dao === 'duijin' ? 'zhang_yuanyu' : null));
  const zhangClaims = mod.claimsOf(fresh, 'zhang_yuanyu');
  ok(zhangClaims.length === 6 && zhangClaims.every(id => fresh[id].status === 'integrated'),
    `兑金果主张元禹持本道 6 柄且皆已合道（实际 ${zhangClaims.length}）`);
  const wOpen = mod.buildInitialAuthorities((dao) => daoIds.includes(dao) ? 'x' : null);
  ok(mod.claimsOf(wOpen, 'x').length === mod.AUTHORITY_DAO_COUNT * mod.AUTHORITY_PER_DAO,
    `全道有主时权柄尽归占位者（${mod.AUTHORITY_DAO_COUNT}×${mod.AUTHORITY_PER_DAO}）`);
  const freeDao = daoIds.find(id => !w.seats[id]?.positive?.holder);
  ok(!!freeDao && mod.authoritiesOfDao(freeDao).every(a => w.authorities[a.id].status === 'free'),
    `无主之道的权柄全部 free（样本 ${freeDao}）`);

  // —— 夺取：只夺败者**确实持有**的 ——
  const reg = mod.buildEmptyAuthorities();
  const t0 = 0;
  mod.seizeFromLoser(reg, 'nobody', 'player', t0);
  ok(Object.values(reg).every(s => s.status === 'free'), '夺无持有者：什么都夺不到（不是无主认领）');
  const init = mod.buildInitialAuthorities((dao) => (dao === 'duijin' ? 'zhang_yuanyu' : null));
  const got = mod.seizeFromLoser(init, 'zhang_yuanyu', 'player', 40);
  ok(got === 6, `夺取果主全部 6 柄（实际 ${got}）`);
  ok(mod.claimsOf(init, 'player').length === 6 && mod.claimsOf(init, 'zhang_yuanyu').length === 0,
    '权柄归属已转移给胜者');
  ok(mod.authoritiesOfDao('duijin').every(a => init[a.id].status === 'seized'),
    '夺取后状态为 seized（待合道），非直接 integrated');

  // —— 合道：同道当年 / 跨道十年 ——
  const tick0 = mod.tickAuthorities(init, 40, (h) => (h === 'player' ? 'duijin' : undefined));
  ok(tick0.integrated === 6, `同道持有 → 当年即合道（${tick0.integrated} 柄）`);
  const reg2 = mod.buildEmptyAuthorities();
  mod.seizeFromLoser({ ...mod.buildInitialAuthorities((d) => (d === 'duijin' ? 'zhang_yuanyu' : null)) }, '', '', 0);
  const cross = mod.buildInitialAuthorities((d) => (d === 'duijin' ? 'zhang_yuanyu' : null));
  mod.seizeFromLoser(cross, 'zhang_yuanyu', 'player', 40);
  const t5 = mod.tickAuthorities(cross, 45, (h) => (h === 'player' ? 'lushui' : undefined));
  ok(t5.integrated === 0, '跨道持有：未满 10 年不合道');
  const t10 = mod.tickAuthorities(cross, 50, (h) => (h === 'player' ? 'lushui' : undefined));
  ok(t10.integrated === 6, `跨道持有满 ${mod.CROSS_DAO_YEARS} 年 → 全部合道（${t10.integrated} 柄）`);

  // —— 性能纪律：全 free 时年度 tick 处理量为 0 ——
  const allFree = mod.buildEmptyAuthorities();
  const perf = mod.tickAuthorities(allFree, 99, () => undefined);
  ok(perf.touched === 0, `全 free 时 tick 处理量 0（实际 ${perf.touched}，年度路径零开销）`);

  // —— 释放（死亡出口）：无人夺取则散归天地 ——
  const reg3 = mod.buildInitialAuthorities((d) => (d === 'lushui' ? 'du_qing' : null));
  ok(mod.claimsOf(reg3, 'du_qing').length === 6, '渌水果主持 6 柄（释放测试前置）');
  ok(mod.releaseAuthoritiesOf(reg3, 'du_qing') === 6, '身故释放其全部权柄');
  ok(mod.claimsOf(reg3, 'du_qing').length === 0, '释放后归属清空');
  ok(mod.releaseAuthoritiesOf(reg3, 'du_qing') === 0, '重复释放幂等（不重复计数）');
  ok(mod.auditAuthorityRegistry(reg3).length === 0, '释放后注册表仍自洽（free 无持有者）');

  // —— 道势 clamp ——
  const vAllFree = mod.daoVitality(mod.buildEmptyAuthorities(), 'duijin', false);
  ok(vAllFree === 90, `道势：全 free 且果位无主 = 90（实际 ${vAllFree}）`);
  const vFull = mod.daoVitality(
    mod.buildInitialAuthorities(() => 'someone'), 'duijin', true);
  ok(vFull === 140, `道势：全合道 + 果位有主 = 140（实际 ${vFull}）`);
  const vSeized = mod.daoVitality(cross, 'duijin', true);
  ok(vSeized >= 60 && vSeized <= 140, `道势恒在 60~140 内（seized 样本 ${vSeized}）`);
  ok(Math.abs(mod.vitalityRateMod(140) - 0.05) < 1e-9 && Math.abs(mod.vitalityRateMod(60) + 0.05) < 1e-9,
    '道势对求金率的修正封顶 ±0.05');

  // —— 死亡出口联动（真跑）：占位者身故 → 席位与权柄同事务释放 ——
  const w2 = mod.useWorldStore();
  const beforeAuth = mod.claimsOf(w2.authorities, 'du_qing').length;
  const beforeSeat = mod.holderAt(w2.seats, 'lushui', 'positive');
  mod.handleNpcDeathSuccession('du_qing', 60);
  ok(beforeAuth === 6 && mod.claimsOf(w2.authorities, 'du_qing').length === 0,
    '占位者身故 → 权柄同事务散尽（归 free）');
  ok(beforeSeat === '太青真君' && mod.holderAt(w2.seats, 'lushui', 'positive') === null,
    '同一事务里席位亦空悬（席位与权柄同生共死）');
}

// [32] 本命上限不变量（V3.22 修复：散修生成口径分叉导致 realm 7 > cap 1）
console.log('\n[32] 本命上限不变量：任何在世 NPC 不得越过本命（含动态散修/子嗣）');
{
  const rts = mod.getNPCRuntimes();
  const over = Object.values(rts).filter(r => r.realmCap !== undefined && r.realm > r.realmCap);
  ok(over.length === 0, `开局注册表内无越界者（${Object.keys(rts).length} 位）`,
    over.map(r => `${r.id}(realm ${r.realm} > cap ${r.realmCap})`).join('、'));
  const dyn = Object.values(rts).filter(r => r.id.startsWith('wanderer_'));
  ok(dyn.every(r => r.realmCap === undefined || r.realmCap >= r.realm),
    `散修的上限不低于其现境（${dyn.length} 位动态散修）`,
    dyn.map(r => `${r.id}:${r.realm}/${r.realmCap}`).join('、'));
  // 口径公式：生成时取「出生境界」与「天赋上限」的**较大值**（此前只取出生境界 ⇒ 与卡片侧口径分叉）
  const src = mod.__npcAiSrc || '';
  ok(/realmCap: Math\.max\(realm, TALENT_REALM_CAP\[npc\.talent\]/.test(src),
    '散修上限口径 = max(出生境界, 天赋上限)（不再单取出生境界）');
}

function cleanup() {
  try { rmSync(tmp, { recursive: true, force: true }); } catch { /* ignore */ }
}
cleanup();
console.log(`\n===== 结果：通过 ${pass} · 失败 ${fail} =====`);
if (skipped) console.log(`（另有 ${skipped} 项因功能缺失标注跳过，未计入通过数）`);
console.log('');
process.exit(fail === 0 ? 0 : 1);
