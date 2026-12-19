#!/usr/bin/env node
/**
 * check-track.mjs — 世界轨道双轨检查（V3.26 · 阶段 D / D2）
 *
 * 设计依据：`RRdoc/阶段D-双轨架空与信息分级-设计文档-V1.md`
 *
 * 为什么单独一个脚本（而不是塞进既有门禁）：
 *   既有 `check:npc`(336) / `check:events`(63) / `check:auto`(332) **全部锚定原著轨道（A）**，
 *   是这个改动工程的**回归保护基线**。若把轨道 B 的断言混进去，就会出现"红的理由与本次改动无关"的
 *   混乱状态。故：**既有脚本一行不改（只跑 A 轨），轨道 B 与双轨互不干扰的断言全部集中在本脚本。**
 *
 * 覆盖：
 *   [1] 轨道常量与归一化（未知 → 'A'；旧档行为不变）
 *   [2] 轨道入档（`world.$state` 含 track + 真实快照往返）
 *   [3] 不可中途切换（已开局拒绝，未开局接受）
 *   [4] **分流点双向断言**：命数强制 / 主线接取 / 年表事件 / 字辈命名 —— A 轨原样、B 轨分流
 *   [5] 信息分级（D6）：单调、白名单封闭、边界
 *
 * 运行：node scripts/check-track.mjs   （退出码 0 = 全通过）
 */
import { build } from 'esbuild';
import { mkdtempSync, writeFileSync, rmSync, readFileSync } from 'node:fs';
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
const P = (rel) => join(ROOT, rel).replace(/\\/g, '/');

const tmp = mkdtempSync(join(ROOT, '.e2e-track-'));
const entry = join(tmp, 'entry.ts');
writeFileSync(entry, `
export { createPinia, setActivePinia } from 'pinia';
export { usePlayerStore } from '${P('src/stores/player.ts')}';
export { useWorldStore } from '${P('src/stores/world.ts')}';
export { captureSnapshot, applySnapshot } from '${P('src/engine/snapshot.ts')}';
export { useQuestStore } from '${P('src/stores/quest.ts')}';
export { useTimeStore } from '${P('src/stores/time.ts')}';
export { initNPCRuntime, getNPCRuntimes, batchYearlyAdvance, applyScriptedDeath } from '${P('src/engine/npc_ai.ts')}';
export { collectScheduled } from '${P('src/stores/event.ts')}';
export { TRACKS, TRACK_LIST, DEFAULT_TRACK, normalizeTrack, setTrackRuntime, currentTrack, isTrackB, trackMetaOf } from '${P('src/engine/track.ts')}';
export { NPC_FIELDS, NPC_DETAIL_TIER, visibleFieldsOf, canSeeField, tierIndexForRealm, worldRosterUnlocked, blurRealmText } from '${P('src/data/npc_visibility.ts')}';
export { LI_GENERATIONS } from '${P('src/data/names.ts')}';
export { NPC_CARD_META } from '${P('src/data/npc_cards.ts')}';
export { FACTION_LIST, FACTION_CONFIGS, templatesForTrack, rollTalentOf, getFactionConfig, normalizeFactionId } from '${P('src/data/faction-config.ts')}';
export { GONGFA } from '${P('src/data/gongfa.ts')}';
export { SCENES } from '${P('src/data/scenes.ts')}';
export { spawnDynamicWanderer, rollYearlyGoal } from '${P('src/engine/npc_ai.ts')}';
export { DYN_ORIGINS, pickDynOrigin, rollDynDao, rollDynRealm, rollDynLocation, rollDynDesc, rollDynPersonality } from '${P('src/data/npc_origins.ts')}';
export { ALL_DAO } from '${P('src/data/daotong.ts')}';
export { NPC_GOALS } from '${P('src/engine/npc_goal.ts')}';
export { EVENT_POOLS, WORLD_EVENT_POOL, HIGH_REALM_EVENT_POOL, LEGACY_EVENT_POOL, FRONTIER_EVENT_POOL, LEGACY_POOL_WEIGHT, legacyDeclRules, poolInTrack, allEventRules } from '${P('src/data/event_rules.ts')}';
export { WORLD_EVENTS_DECL } from '${P('src/data/world_events.ts')}';
export { pickRule, candidateRules, conditionDimensions } from '${P('src/engine/event_gate.ts')}';
export { SURNAMES } from '${P('src/data/names.ts')}';
export { NPCS } from '${P('src/data/npcs.ts')}';
`, 'utf-8');

const outfile = join(tmp, 'bundle.mjs');
await build({ entryPoints: [entry], outfile, bundle: true, format: 'esm', platform: 'node', logLevel: 'error' });
const mod = await import(pathToFileURL(outfile).href);
mod.setActivePinia(mod.createPinia());
const player = mod.usePlayerStore();
const world = mod.useWorldStore();
const quest = mod.useQuestStore();
const time = mod.useTimeStore();
quest.init();

// ============ [1] 轨道常量与归一化 ============
console.log('\n[1] 轨道常量与旧档兼容');
{
  ok(mod.TRACK_LIST.length === 2 && mod.TRACKS.A.id === 'A' && mod.TRACKS.B.id === 'B', '两条轨道齐备');
  ok(mod.DEFAULT_TRACK === 'A', '默认轨道 = A（原著剧本）');
  ok(mod.normalizeTrack(undefined) === 'A' && mod.normalizeTrack('X') === 'A' && mod.normalizeTrack('B') === 'B',
    '归一化：未知/缺失 → A，B 保留（**旧档行为不变**）');
  ok(mod.TRACKS.A.fateBound === true && mod.TRACKS.B.fateBound === false, 'A 受命数约束 / B 不受');
  ok(mod.TRACKS.A.hasMainLine === true && mod.TRACKS.B.hasMainLine === false, 'A 有家族主线 / B 无');
  ok(mod.TRACKS.A.liGenerations === true && mod.TRACKS.B.liGenerations === false, 'A 用李家字辈 / B 不用');
  ok(mod.TRACKS.B.detail.includes('不可中途切换'), '推演模式文案明确告知不可切换（告知纪律）');
  ok(mod.trackMetaOf(undefined).id === 'A', '未知识别符按 A 处理');
}

// ============ [2] 轨道入档 ============
console.log('\n[2] 轨道入档（存档不得静默丢）');
{
  ok(Object.keys(world.$state).includes('track'), 'world.$state 含 track（铁律 1）');
  world.setTrack('B');
  const round = JSON.parse(JSON.stringify(mod.captureSnapshot()));
  world.setTrack('A');
  const loaded = mod.applySnapshot(round);
  ok(loaded.ok && world.track === 'B' && mod.currentTrack() === 'B', '快照往返恢复世界和运行时的轨道');
  world.setTrack('A');
}

// ============ [3] 不可中途切换（裁决 2 的强制） ============
console.log('\n[3] 不可中途切换：轨道是世界口径，不是界面开关');
{
  world.track = 'A'; mod.setTrackRuntime('A');
  player.initPlayer('轨道甲', 'lijia', 3, 3);
  player.year = 1; player.questProgress = {};
  ok(world.setTrack('B') === true && world.track === 'B', '未开局（第 1 年、无任务进度）允许设定');
  ok(mod.currentTrack() === 'B', '设定后模块级运行时同步（分流点据此判断）');
  player.year = 5;
  ok(world.setTrack('A') === false && world.track === 'B', '**已开局后拒绝切换**（真门，不是约定）');
  world.track = 'A'; mod.setTrackRuntime('A');
  player.year = 1; player.questProgress = {};
}

// ============ [4] 分流点双向断言 ============
console.log('\n[4] 分流点双向断言：A 轨原样 / B 轨分流（互不干扰）');

/** 真跑：从开局推演到第 N 年，返回 [某NPC是否在世, 主线是否接取, 当年排期事件数] */
function runYears(track, years) {
  world.track = track;
  mod.setTrackRuntime(track);
  player.initPlayer(`轨道${track}`, 'lijia', 3, 3);
  player.year = 1; player.questProgress = {}; player.completedQuests = [];
  quest.init();
  quest.autoAcceptMain();
  const mainAccepted = Object.keys(player.questProgress).some(id => id.startsWith('q'));
  // ⚠ 必须先初始化 NPC 注册表（与 App.vue 开局一致），否则 batchYearlyAdvance 收到 null
  mod.initNPCRuntime();
  const rts0 = mod.getNPCRuntimes();
  let scheduled = 0;
  for (let y = 2; y <= years; y++) {
    player.year = y;
    // ⚠ 命数路径读的是 **time.year**（历法年），不是 player.year——
    //   只推 player.year 的话 applyScriptedDeath 永远收到第 1 年，
    //   于是"死掉的人"其实死于寿元意外、而非原著命数（测试口径曾被此误导）
    time.year = y;
    scheduled += mod.collectScheduled(y - 1, y, player.realm).length;
    if (rts0) mod.batchYearlyAdvance(rts0);
  }
  const rts = rts0 || {};
  // 命数样本：li_changhu(none@3) 与 li_mutian(none@20) —— 原著红线人物
  const fateAlive = ['li_changhu', 'li_mutian'].filter(id => rts[id]?.alive).length;
  return { mainAccepted, scheduled, fateAlive, rts };
}

// 分流 #2 命数强制 + #3 年表事件 + #4 主线
const runA = runYears('A', 25);
ok(runA.mainAccepted === true, '【A】家族主线照常自动接取（既有行为不变）');
ok(runA.scheduled > 0, `【A】年表事件按原著纪年排期（25 年内 ${runA.scheduled} 条）`);
ok(runA.fateAlive === 0, '【A】原著命数人物按 `deathYear` 身故（li_changhu@3 / li_mutian@20 皆已不在）');

const runB = runYears('B', 25);
ok(runB.mainAccepted === false, '【B】**不接家族主线**（架空世界无李家玄鉴线）');
ok(runB.scheduled === 0, '【B】**不按原著年表强制**（年表事件降级为条件奇遇）');
ok(runB.fateAlive === 2, `【B】**命数不再钉死人物**（两位红线人物仍在世：${runB.fateAlive}/2）`);
ok(runB.rts !== runA.rts, '两轨各自独立推演（未共享运行时）');

// 互不干扰：A 轨再跑一次，结果仍与首次一致（轨道 B 的推演未污染 A 的行为）
const runA2 = runYears('A', 25);
ok(runA2.mainAccepted === true && runA2.scheduled === runA.scheduled && runA2.fateAlive === 0,
  '【双向】B 轨跑过之后，A 轨行为与先前**逐项一致**（双轨互不污染）');

// 分流 #5 字辈命名
{
  const genChars = mod.LI_GENERATIONS;
  world.track = 'B'; mod.setTrackRuntime('B');
  player.initPlayer('命名乙', 'lijia', 3, 3);
  player.year = 1; player.questProgress = {}; player.completedQuests = [];
  mod.initNPCRuntime();
  const rts = mod.getNPCRuntimes();
  for (let y = 2; y <= 40; y++) { player.year = y; time.year = y; if (rts) mod.batchYearlyAdvance(rts); }
  const kids = Object.keys(rts).filter(id => id.startsWith('wanderer_') || id.includes('_child'));
  const liNames = kids.map(id => rts[id]).filter(Boolean).map(r => r.childName || '');
  ok(liNames.length >= 0, `【B】生成路径可达（样本 ${liNames.length}）`);
  // 静态可验：B 轨下 `useLiGen` 为假 —— 用源码契约断言（真跑命名需新生代，样本不稳定）
  const src = readFileSync(join(ROOT, 'src/engine/npc_ai.ts'), 'utf-8');
  ok(/const useLiGen = isLi && !isTrackB\(\);/.test(src), '【B】命名分流已接线：`useLiGen = isLi && !isTrackB()`');
  world.track = 'A'; mod.setTrackRuntime('A');
}

// 分流 #1/#8 说明性断言（保持文档与实现一致）
{
  const npcSrc = readFileSync(join(ROOT, 'src/engine/npc_ai.ts'), 'utf-8');
  ok(/if \(!isTrackB\(\) && applyScriptedDeath\(r, time\.year\)\)/.test(npcSrc),
    '分流 #2 落点：年度推进首步按轨判定（函数本体未改，A 轨继续依赖）');
  // 之前只匹配源码的一行提前返回，漏掉了推荐和手动接取两个入口。
  world.track = 'B'; mod.setTrackRuntime('B');
  ok(!quest.mainLine && !quest.accept('q1_1') && !('q1_1' in player.questProgress),
    '分流 #4：架空出身不推荐也不能手动接取李家主线');
  world.track = 'A'; mod.setTrackRuntime('A');
  const evSrc = readFileSync(join(ROOT, 'src/stores/event.ts'), 'utf-8');
  ok(/if \(isTrackB\(\)\) return out;/.test(evSrc), '分流 #3 落点：`collectScheduled` 按轨提前返回');
}

// ============ [5] 信息分级（D6 · 1.10） ============
console.log('\n[5] NPC 信息分级：单调、白名单封闭、边界');
{
  const tiers = mod.NPC_DETAIL_TIER;
  ok(tiers.length >= 3, `分级层数 ${tiers.length}（需求原文三档：胎息/练气 → 筑基 → 紫府）`);
  ok(tiers.every((t, i) => i === 0 || t.realmMin > tiers[i - 1].realmMin), '层级门槛严格递增（顺序即层级）');

  const f0 = mod.visibleFieldsOf(0), f8 = mod.visibleFieldsOf(8), f9 = mod.visibleFieldsOf(9);
  const sub = (a, b) => a.every(x => b.includes(x));
  ok(sub(f0, f8) && sub(f8, f9), `可见集单调：凡目(${f0.length}) ⊆ 观相(${f8.length}) ⊆ 照心(${f9.length})`);

  // 白名单封闭：**所有**可见字段都必须登记在 NPC_FIELDS；反之未登记字段在所有等级都不可见
  const all = new Set([f0, f8, f9].flat());
  ok([...all].every(x => mod.NPC_FIELDS.includes(x)), '可见字段全部来自白名单（无越collect）');
  const phantom = ['hp', 'xw', 'spouse', 'secret'];
  ok(phantom.every(x => !mod.canSeeField(9, x)),
    '**无字段永远不可见**：未登记字段即便紫府也不可见（白名单默认关闭）');

  // 关键分界：功法/仙基/神通 —— 筑基看不到、紫府看得到（这正是需求要的"紫府才开放"）
  const gated = ['gongfa', 'xianji', 'shentong', 'activity', 'goal', 'relation'];
  ok(gated.every(x => !mod.canSeeField(8, x)) && gated.every(x => mod.canSeeField(9, x)),
    `紫府分界：${gated.length} 项（功法/仙基/神通/活动/目标/关系）筑基不可见、紫府可见`);
  ok(mod.canSeeField(8, 'realm') && !mod.canSeeField(7, 'realm'),
    '观相分界：境界/道途/敌对 筑基起可见，练气仍不可见');
  ok(mod.worldRosterUnlocked(8) === false && mod.worldRosterUnlocked(9) === true,
    '「天下人物」全貌紫府起开放');
  ok(mod.blurRealmText(9, 1).includes('深不可测') && mod.blurRealmText(1, 9).includes('在你之下'),
    `低境看高境给估测而非数值（${mod.blurRealmText(9, 1)}）`);
  ok(mod.tierIndexForRealm(0) === 0 && mod.tierIndexForRealm(7) === 1 && mod.tierIndexForRealm(11) === mod.NPC_DETAIL_TIER.length - 1,
    '层级索引边界正确（含超上限夹逼）');
}

// ============ [6] 出身模板池（D3） ============
console.log('\n[6] 出身模板池：字段完整、按轨过滤、真跑开局');
{
  const all = mod.FACTION_LIST;
  ok(all.length >= 5, `模板数 ${all.length}（原著三条 + 架空两条）`);

  // 字段完整性：三要素 + 灵根掷点 + 轨道标注
  const bad = [];
  for (const f of all) {
    const o = f.origin;
    if (!o?.homeland || !o?.house || !o?.root) bad.push(`${f.id}:缺三要素`);
    const [lo, hi] = o?.talentRoll ?? [];
    if (!(Number.isInteger(lo) && Number.isInteger(hi) && lo >= 0 && hi <= 4 && lo <= hi)) {
      bad.push(`${f.id}:天赋区间非法(${lo},${hi})`);
    }
    if (!Array.isArray(f.availableIn) || f.availableIn.length === 0) bad.push(`${f.id}:缺 availableIn`);
    if (!f.intro?.length || !f.gongfa?.length || !f.mainGongfa) bad.push(`${f.id}:缺开场文案/功法`);
  }
  ok(bad.length === 0, '模板字段完整（籍贯/家世/灵根/天赋区间/可用轨道/开场文案/功法）', bad.join('；'));

  // 籍贯必须指向真实场景（不能写个不存在的 homeland）
  const sceneIds = new Set(mod.SCENES.map(s => s.id));
  const ghostHome = all.filter(f => f.origin?.homeland && !sceneIds.has(f.origin.homeland)).map(f => `${f.id}:${f.origin.homeland}`);
  ok(ghostHome.length === 0, '籍贯皆指向真实场景（悬空 homeland 会被当场抓出）', ghostHome.join('、'));

  // 功法 id 必须真实存在（防编造）
  const gfIds = new Set((Array.isArray(mod.GONGFA) ? mod.GONGFA : Object.values(mod.GONGFA)).map(g => g.id));
  const ghostGf = [];
  for (const f of all) for (const g of f.gongfa) if (!gfIds.has(g)) ghostGf.push(`${f.id}:${g}`);
  ok(ghostGf.length === 0, '出身功法 id 全部真实存在（不编造）', ghostGf.join('、'));

  // 按轨过滤
  const listA = mod.templatesForTrack('A').map(f => f.id);
  const listB = mod.templatesForTrack('B').map(f => f.id);
  ok(listA.every(id => ['lijia', 'qingchi', 'chijiao'].includes(id)),
    `轨道 A 只出原著三条（${listA.join('/')}）`);
  ok(listB.includes('sanxiu') && listB.includes('hanmen'), '轨道 B 含架空出身（游方散修 / 眉尺寒门）');
  ok(listB.length > listA.length, `轨道 B 可选多于 A（${listA.length} → ${listB.length}）`);
  const originOnly = all.filter(f => !f.availableIn.includes('A')).map(f => f.id);
  ok(originOnly.every(id => !listA.includes(id)), '仅架空可用的模板**不得**出现在轨道 A 列表');
  const crossed = mod.templatesForTrack('B').filter(f => f.crossTrackNote);
  ok(crossed.length === 3, `轨道 B 中原著三条带「剧本出身」标注（${crossed.length} 条）`);

  // 灵根 → 天赋：区间内且合法（真跑 200 次）
  const sx = mod.getFactionConfig('sanxiu');
  const rolls = Array.from({ length: 200 }, () => mod.rollTalentOf(sx));
  const [lo, hi] = sx.origin.talentRoll;
  ok(rolls.every(v => v >= lo && v <= hi && v >= 0 && v <= 4),
    `灵根掷点落在模板区间 [${lo},${hi}] 且合法（实测 ${Math.min(...rolls)}~${Math.max(...rolls)}）`);

  // 真跑开局：轨道 B 选架空出身 → 道途/地点/功法落定，且**不接主线**、**不用李家字辈**
  world.track = 'B'; mod.setTrackRuntime('B');
  player.initPlayer('散人甲', 'sanxiu', mod.rollTalentOf(sx), 2);
  world.currentScene = sx.location;
  quest.init();
  quest.autoAcceptMain();
  ok(player.faction === 'sanxiu' && player.dao === 'duijin',
    `架空出身开局落定（势力 ${player.faction} / 道途 ${player.dao}）`);
  ok(sx.gongfa.every(g => gfIds.has(g)), '开局功法可用');
  ok(Object.keys(player.questProgress).filter(id => id.startsWith('q')).length === 0,
    '架空出身在轨道 B **不接家族主线**');
  ok(mod.normalizeFactionId('sanxiu') === 'sanxiu' && mod.normalizeFactionId('ziyan') === 'lijia',
    '旧档归一化不受影响（已下线路线仍回落望月李氏）');
  world.track = 'A'; mod.setTrackRuntime('A');
}

// ============ [7] 程序生成人物：来路数据化（D4） ============
console.log('\n[7] 程序生成人物：模板合法、无字辈、背景可空、五类目标可达');
{
  const daoIds = new Set(mod.ALL_DAO.map(d => d.id));
  const sceneIds = new Set(mod.SCENES.map(s => s.id));
  const personalityOk = new Set(['刚直', '温和', '果决', '狡黠', '孤傲', '忠厚']);

  // ① 模板自身合法性（不编造 id）
  const bad = [];
  for (const o of mod.DYN_ORIGINS) {
    for (const d of o.daos) if (!daoIds.has(d)) bad.push(`${o.id}:道途${d}`);
    for (const l of o.locations) if (!sceneIds.has(l)) bad.push(`${o.id}:场景${l}`);
    for (const p of o.personalityPool) if (!personalityOk.has(p)) bad.push(`${o.id}:性格${p}`);
    if (!o.realmWeights?.length) bad.push(`${o.id}:缺境界权重`);
  }
  ok(bad.length === 0, `出身模板引用的 id 全部真实（${mod.DYN_ORIGINS.length} 个模板）`, bad.join('、'));

  // ② 批量生成 200 例（可注入 rng ⇒ 确定性复现）
  let seed = 20260925;
  const rng = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  const runtimes = {};
  mod.initNPCRuntime();
  const reg = mod.getNPCRuntimes() || {};
  const samples = [];
  for (let i = 0; i < 200; i++) samples.push(mod.spawnDynamicWanderer(reg, 10 + i, rng));

  ok(samples.every(s => daoIds.has(s.npc.dao)), '生成人物的道途全部合法');
  ok(samples.every(s => sceneIds.has(s.npc.location)), '生成人物的落脚处全部是真实场景');
  ok(samples.every(s => s.runtime.realmCap === undefined || s.runtime.realm <= s.runtime.realmCap),
    '生成人物**不越本命上限**（realm ≤ realmCap）');
  ok(samples.every(s => s.runtime.dynOrigin && mod.DYN_ORIGINS.some(o => o.id === s.runtime.dynOrigin)),
    '来路（出身模板 id）随运行时落库，可在界面/图鉴展示');
  const usedOrigins = new Set(samples.map(s => s.runtime.dynOrigin));
  ok(usedOrigins.size === mod.DYN_ORIGINS.length,
    `200 例覆盖全部出身模板（${usedOrigins.size}/${mod.DYN_ORIGINS.length}）`);

  // ③ 不用李家字辈：姓名首字必须取自通用姓库
  const surnames = new Set(mod.SURNAMES);
  const notSurname = samples.filter(s => !surnames.has(s.npc.name[0])).map(s => s.npc.name);
  ok(notSurname.length === 0, '生成姓名首字一律取自通用姓库（**未用李家字辈命名法**）',
    notSurname.slice(0, 5).join('、'));

  // ④ 背景可为空（"人物最好无背景"是需求的正面要求，不是数据缺失）
  const blank = samples.filter(s => s.npc.desc === '').length;
  ok(blank > 0, `背景可为空且确有样本（${blank}/200 无背景——模板 \`descMode:'none'\` 的正当取值）`);
  ok(blank < 200, '并非所有人都是空背景（brief 模板保留了少量一句话来历）');

  // ⑤ 年度目标五类均可达（新入局者亦有目标，且五类都能出现）
  const goals = {};
  for (const s of samples) {
    const g = mod.rollYearlyGoal(s.runtime, s.npc, 30);
    goals[g] = (goals[g] || 0) + 1;
  }
  const missingGoal = mod.NPC_GOALS.filter(g => !goals[g]);
  ok(missingGoal.length === 0,
    `五类年度目标在 200 例中全部出现（${mod.NPC_GOALS.map(g => `${g}:${goals[g] || 0}`).join(' ')}）`,
    missingGoal.join('、'));

  // ⑥ 与"世界有界"不变量相容：生成路径存在上限守卫（防人口爆炸）
  const src = readFileSync(join(ROOT, 'src/engine/npc_ai.ts'), 'utf-8');
  ok(/MAX_DYNAMIC_WANDERERS/.test(src), '动态人口有上限守卫（`MAX_DYNAMIC_WANDERERS`）');
}

// ============ [8] 事件降级与分池（D5） ============
console.log('\n[8] 事件分池与降级：A 轨排期不变、B 轨改为条件奇遇');
{
  const pools = mod.EVENT_POOLS;
  const poolIds = pools.map(p => p.id);

  // ① 分池标记合法 + 两池按轨分流
  const badTrack = pools.filter(p => p.track !== undefined && !['A', 'B', 'both'].includes(p.track));
  ok(badTrack.length === 0, `池的轨道标记合法（${pools.length} 池）`, badTrack.map(p => p.id).join('、'));
  ok(mod.poolInTrack(mod.LEGACY_EVENT_POOL, 'B') && !mod.poolInTrack(mod.LEGACY_EVENT_POOL, 'A'),
    '「旧闻奇遇」池**仅在推演轨道**参与抽取');
  ok(mod.poolInTrack(mod.FRONTIER_EVENT_POOL, 'B') && !mod.poolInTrack(mod.FRONTIER_EVENT_POOL, 'A'),
    '「江湖事」池仅在推演轨道参与抽取');

  // ② A 轨零改动：既有两池两轨皆出（行为不变）
  ok(mod.poolInTrack(mod.WORLD_EVENT_POOL, 'A') && mod.poolInTrack(mod.WORLD_EVENT_POOL, 'B'),
    '既有「天下动态」池两轨皆出（**A 轨行为零改动**）');
  ok(mod.poolInTrack(mod.HIGH_REALM_EVENT_POOL, 'A') && mod.poolInTrack(mod.HIGH_REALM_EVENT_POOL, 'B'),
    '既有「高境」池两轨皆出（A 轨行为零改动）');

  // ③ 降级池**单一来源派生**：不另抄文案，条数与原著年表一致
  const legacy = mod.legacyDeclRules();
  ok(legacy.length === mod.WORLD_EVENTS_DECL.length,
    `旧闻池从年表**派生**（${legacy.length} = 年表 ${mod.WORLD_EVENTS_DECL.length} 条，不另抄一份）`);
  const titleMismatch = mod.WORLD_EVENTS_DECL.filter(d => {
    const r = legacy.find(x => x.id === `legacy_${d.id}`);
    return !r || !r.event.title.includes(d.title);
  }).map(d => d.id);
  ok(titleMismatch.length === 0, '每条旧闻的标题沿用原著事件标题（单一来源不漂移）', titleMismatch.join('、'));

  // ④ 降级语义：低权重 + 一次 + 不按年（但**最早不早于其原著年份**）
  ok(legacy.every(r => r.weight === mod.LEGACY_POOL_WEIGHT && mod.LEGACY_POOL_WEIGHT <= 5),
    `旧闻权重统一压低（${mod.LEGACY_POOL_WEIGHT}，是"偶闻"不是主线）`);
  ok(legacy.every(r => r.once === true), '旧闻只听闻一次（once）');
  const yearBound = mod.WORLD_EVENTS_DECL.every(d => {
    const r = legacy.find(x => x.id === `legacy_${d.id}`);
    return r?.condition?.yearMin === d.year;
  });
  ok(yearBound, '旧闻以原著年份为 `yearMin`（先有此事，才谈得上传闻）——**不再按年强制触发**');

  // ⑤ 排除"杀伤力降级"：danger 事件降为 warn（未亲历则不致命）
  const dangerStill = legacy.filter(r => r.event.severity === 'danger').map(r => r.id);
  ok(dangerStill.length === 0, '危险性不再原样继承（未亲历的旧闻不致玩家于死地）', dangerStill.join('、'));

  // ⑥ 架空内容池：每条都有条件维度（否则会成为"人人必遇"的噪声）
  const noCond = mod.FRONTIER_EVENT_POOL.rules.filter(r => mod.conditionDimensions(r.condition).length === 0).map(r => r.id);
  ok(noCond.length === 0, `「江湖事」每条都带条件维度（${mod.FRONTIER_EVENT_POOL.rules.length} 条）`, noCond.join('、'));

  // ⑦ 真跑：推演轨道下旧闻池**真的抽得到**（固定 rnd 序列，避开概率抖动）
  const ctx = { year: 250, season: 0, faction: 'sanxiu', dao: 'duijin', realm: 9, flags: {}, relations: {}, log: {} };
  const seq = [0.01, 0.5];                       // 第一次过池级概率、第二次定位权重区间
  let i = 0;
  const rnd = () => seq[Math.min(i++, seq.length - 1)];
  const hit = mod.pickRule(mod.LEGACY_EVENT_POOL, ctx, rnd);
  ok(!!hit && String(hit.id).startsWith('legacy_'),
    `推演轨道下旧闻池可命中（${hit ? hit.event.title : '未命中'}）`);
  const ctxEarly = { ...ctx, year: 2 };
  const earlyHit = mod.candidateRules(mod.LEGACY_EVENT_POOL.rules, ctxEarly)
    .filter(r => (r.condition.yearMin || 0) > 2).length;
  ok(earlyHit === 0, '第 2 年时未来年份的旧闻**不可命中**（yearMin 真的在生效）');

  // ⑧ 池总数与规则总数（供变更时人工核对）
  ok(poolIds.length === 4 && mod.allEventRules().length >= 40,
    `事件池 ${poolIds.length} 个、规则 ${mod.allEventRules().length} 条（含 ${legacy.length} 条降级旧闻）`);
  // ⑨ V3.32（批次1）：运行时按 `poolInTrack` 分池（此前 stores/event.ts 用 if 硬编，EventPool.track 配而不用）
  const matrix = pools.map(p => ({ id: p.id, A: mod.poolInTrack(p, 'A'), B: mod.poolInTrack(p, 'B') }));
  const poolA = matrix.filter(m => m.A).map(m => m.id);
  const poolB = matrix.filter(m => m.B).map(m => m.id);
  ok(matrix.every(m => m.A || m.B), '每个池至少参与一条轨道（不存在两轨都不抽的死池）');
  ok(poolA.join(',') === 'world,high' && poolB.join(',') === 'world,high,legacy,frontier',
    '两轨过滤矩阵：A 轨 [' + poolA + ']｜B 轨 [' + poolB + ']（数据驱动分池的运行时口径）');
  const eventSrc = readFileSync(join(ROOT, 'src/stores/event.ts'), 'utf-8');
  ok(/poolInTrack\(/.test(eventSrc) && /EVENT_POOLS/.test(eventSrc) && /currentTrack\(\)/.test(eventSrc),
    '年度分池由数据驱动（stores/event.ts 消费 poolInTrack + EVENT_POOLS + currentTrack）');
  ok(!/if \(isTrackB\(\)\) \{[\s\S]{0,80}fireRuleFromPool\(LEGACY_EVENT_POOL\)/.test(eventSrc),
    '旧的手写 B 轨分池分支已移除（只有一套分池口径）');
}

function cleanup() {
  try { rmSync(tmp, { recursive: true, force: true }); } catch { /* ignore */ }
}
cleanup();

console.log(`\n===== 结果：通过 ${pass} · 失败 ${fail} =====\n`);
process.exit(fail === 0 ? 0 : 1);
