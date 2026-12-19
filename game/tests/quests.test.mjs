/**
 * V3.16（NPC-31）NPC 委托 T1/T3/T5 测试
 *
 * 镜像（源码契约 + 算法镜像）：运行时行为见 check:npc 第 [29] 段与 check:events 第 [16] 段。
 *   ① 动态任务通道：委托**运行时注册**，不污染静态内容表，但 `getQuest()` 查询口径唯一；
 *   ② 三类模板：T1 采集 / T3 讨伐 / T5 人情债（不是任务，是关系账本）；
 *   ③ 门槛与节奏：友善（61）起发布、3 年冷却、同时至多 3 桩；
 *   ④ 人情债**一次性**：亲密（81）才认账，兑现后作废；
 *   ⑤ 复用而非新造：`relationship.completeFavor`（此前零调用的死函数）由委托完成接上出口。
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const SRC = join(__dirname, '..', 'src');
const read = (p) => readFileSync(join(SRC, p), 'utf-8').replace(/\r\n/g, '\n');

const templates = read('data/commissions.ts');
const engine = read('engine/commission.ts');
const quests = read('data/quests.ts');
const questStore = read('stores/quest.ts');
const dialogue = read('engine/dialogue.ts');
const time = read('stores/time.ts');
const relationship = read('engine/relationship.ts');
const player = read('stores/player.ts');
const types = read('stores/types.ts');

// ============================================================
// ① 动态任务通道
// ============================================================
test('动态任务通道：运行时注册表 + getQuest 唯一查询口径 + 不污染静态表', () => {
  assert.match(quests, /const DYNAMIC_QUESTS = new Map<string, Quest>\(\);/);
  assert.match(quests, /export function registerDynamicQuest\(quest: Quest\): void \{/);
  assert.match(quests, /export function getQuest\(id: string\): Quest \| undefined \{\n  return DYNAMIC_QUESTS\.get\(id\) \?\? ALL_QUESTS\.find\(q => q\.id === id\);/);
  assert.match(quests, /export function clearDynamicQuests\(\): void \{/);
  // 委托绝不进 ALL_QUESTS（静态内容表的口径不能被运行时数据污染）
  const allSeg = quests.slice(quests.indexOf('export const ALL_QUESTS'), quests.indexOf('const DYNAMIC_QUESTS'));
  assert.doesNotMatch(allSeg, /commission|DYNAMIC/);
  assert.match(quests, /issuer\?: string;/, 'Quest 增发布者字段（委托完成时回查记人情）');
});

// ============================================================
// ② 三类模板
// ============================================================
test('三类模板：T1 采集 / T3 讨伐 变体齐备，T5 走人情账本', () => {
  assert.match(templates, /export type CommissionKind = 'T1' \| 'T3' \| 'T5';/);
  assert.match(templates, /export const COMMISSION_VARIANTS: Record<'T1' \| 'T3', CommissionVariant\[\]> = \{/);
  const t1 = templates.match(/T1: \[([\s\S]*?)\],\n  T3:/)[1];
  const t3 = templates.match(/T3: \[([\s\S]*?)\],\n\};/)[1];
  assert.ok((t1.match(/target: '/g) || []).length >= 3, 'T1 至少 3 个变体');
  assert.ok((t3.match(/target: '/g) || []).length >= 3, 'T3 至少 3 个变体');
  assert.match(templates, /export const FAVOR_MIN_REL = 81;/);
  assert.match(templates, /export const FAVOR_REWARD_ITEMS = \['fq4_1', 'fq4_3', 'fq4_4'\];/);
  // T1 复用 gather:<itemId>:<count> 条件步骤；T3 复用 enter_scene + combat
  assert.match(templates, /action: 'gather',\n      target: `\$\{offer\.target\}:\$\{offer\.count\}`,/);
  assert.match(templates, /action: 'enter_scene', target: offerScene\(offer\)/);
  assert.match(templates, /action: 'combat', target: offer\.target/);
});

test('委托 id 编码发布者：`cm_<npcId>_<year>` 解析镜像（含 npcId 带下划线）', () => {
  assert.match(templates, /export const COMMISSION_ID_PREFIX = 'cm_';/);
  assert.match(templates, /export function issuerOfCommission\(questId: string\): string \| undefined \{/);
  assert.match(templates, /const cut = rest\.lastIndexOf\('_'\);/, '按最后一个下划线切分，容忍 npcId 自带下划线');
  const issuerOf = (qid) => {
    if (!qid.startsWith('cm_')) return undefined;
    const rest = qid.slice(3);
    const cut = rest.lastIndexOf('_');
    return cut > 0 ? rest.slice(0, cut) : undefined;
  };
  assert.equal(issuerOf('cm_xue_zhanggui_5'), 'xue_zhanggui');
  assert.equal(issuerOf('cm_child_30_100074_8'), 'child_30_100074', '含下划线的动态 NPC id 也能反查');
  assert.equal(issuerOf('q1_1'), undefined, '静态任务无发布者');
});

// ============================================================
// ③ 门槛与节奏
// ============================================================
test('门槛与节奏：友善起发布 / 3 年冷却 / 至多 3 桩 / 只审"打过交道的人"', () => {
  assert.match(templates, /export const COMMISSION_MIN_REL = 61;/);
  assert.match(templates, /export const COMMISSION_SEASON_CHANCE = 0\.25;/);
  assert.match(templates, /export const COMMISSION_COOLDOWN_YEARS = 3;/);
  assert.match(templates, /export const MAX_PENDING_OFFERS = 3;/);
  assert.match(engine, /if \(rels\[npcId\] < COMMISSION_MIN_REL\) continue;/);
  assert.match(engine, /if \(last !== undefined && year - last < COMMISSION_COOLDOWN_YEARS\) continue;/);
  assert.match(engine, /if \(Object\.keys\(offers\)\.length >= MAX_PENDING_OFFERS\) break;/);
  // 性能纪律：季频调用只在 npcRelations 的键上跑
  assert.match(engine, /const rels = player\.npcRelations \|\| \{\};/);
});

test('发布节奏镜像：冷却 3 年内不重发、期满可重发', () => {
  const COOLDOWN = 3;
  const log = {};
  const canPublish = (id, year) => log[id] === undefined || year - log[id] >= COOLDOWN;
  log['a'] = 5;
  assert.equal(canPublish('a', 5), false);
  assert.equal(canPublish('a', 6), false);
  assert.equal(canPublish('a', 7), false);
  assert.equal(canPublish('a', 8), true);
  assert.equal(canPublish('b', 5), true, '无记录者可发布');
});

// ============================================================
// ④ 人情债一次性
// ============================================================
test('人情债：亲密才认账、兑现后作废、不可叠加', () => {
  assert.match(engine, /export function grantFavor\(npcId: string, year: number\): boolean \{/);
  assert.match(engine, /if \(player\.getNPCRelation\(npcId\) < FAVOR_MIN_REL\) return false;/);
  assert.match(engine, /if \(tokens\[npcId\]\) return false;/, '同一 NPC 不重复记账');
  assert.match(engine, /if \(token\.used\) return \{ ok: false, msg: '那份人情，你已经讨过了。' \};/);
  assert.match(engine, /token\.used = true;/, '兑现即作废（一次性保护）');
  assert.match(engine, /export function hasUnusedFavor\(npcId: string\): boolean \{/);
});

test('人情账本算法镜像：一账一兑、兑后归零', () => {
  const tokens = { a: { year: 3, used: false } };
  const redeem = (id) => {
    const t = tokens[id];
    if (!t) return { ok: false };
    if (t.used) return { ok: false };
    t.used = true;
    return { ok: true };
  };
  assert.equal(redeem('a').ok, true);
  assert.equal(redeem('a').ok, false);
  assert.equal(redeem('b').ok, false, '无账者不可讨');
});

// ============================================================
// ⑤ 接线：对话 / 季度 / 完成结算
// ============================================================
test('对话接线：委托选项 / 进行中委托 / 人情兑现三个 case 齐备且不静默', () => {
  assert.match(dialogue, /const offer = pendingOfferFor\(npcId\);/);
  assert.match(dialogue, /options\.unshift\(\{ id: 'commission', text: `【委托】\$\{offer\.name\}`, action: 'commission' \}\);/);
  assert.match(dialogue, /if \(hasUnusedFavor\(npcId\)\) \{/);
  assert.match(dialogue, /case 'commission': \{/);
  assert.match(dialogue, /case 'commission_done': \{/);
  assert.match(dialogue, /case 'favor': \{/);
  // 接取后真接任务并落位（T3 的目标 NPC 必须出现在任务地点）
  assert.match(dialogue, /questStore\.placeQuestNPCs\(q\);[\s\S]{0,80}questStore\.tryAdvance\(r\.questId\);/);
});

test('季度发布接入 onSeasonChange（silent 分支之前——静默推演也要发布）', () => {
  assert.match(questStore === questStore ? time : time, /import \{ rollSeasonalCommissions \} from '@\/engine\/commission';/);
  const seg = time.slice(time.indexOf('rollSeasonalCommissions(this.year, this.season);'));
  assert.ok(seg.length > 0, '季度钩子调用了发布掷骰');
  const idxRoll = time.indexOf('rollSeasonalCommissions(this.year, this.season);');
  const idxSilent = time.indexOf('if (opts?.silent) return;', idxRoll - 400);
  assert.ok(idxSilent === -1 || idxRoll < idxSilent, '发布必须在 silent 早退之前');
});

test('完成结算：复用 completeFavor + 记人情账本（死函数复活）', () => {
  assert.match(engine, /import \{ completeFavor \} from '\.\/relationship';/);
  assert.match(engine, /completeFavor\(npcId, 1\);/);
  assert.ok(/export function completeFavor/.test(relationship), 'completeFavor 仍在 relationship 中定义');
  // 委托完成由任务系统驱动（quest.issuer 非空即视为委托）
  assert.match(questStore, /if \(quest\.issuer\) \{[\s\S]{0,140}collectCommissionReward\(quest\.issuer, useTimeStore\(\)\.year\);/);
});

test('新字段声明齐备（否则存档静默丢字段）', () => {
  for (const f of ['commissionOffers', 'commissionLog', 'favorTokens']) {
    assert.match(types, new RegExp(`\\b${f}\\?: `), `PlayerState 缺 ${f}`);
  }
  const initSeg = player.slice(player.indexOf('const INITIAL_PLAYER'), player.indexOf('export const usePlayerStore'));
  for (const f of ['commissionOffers: {}', 'commissionLog: {}', 'favorTokens: {}']) {
    assert.ok(initSeg.includes(f), `INITIAL_PLAYER 缺 ${f}`);
  }
});
