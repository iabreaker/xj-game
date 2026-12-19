/**
 * V3.6 玄鉴纪事 + 关键事件交互项 + 人物卡元数据 测试
 * 覆盖：
 *   ① 玄鉴纪事：事件分类（颜色）映射完备，历史页内容已并入「太古前尘」；
 *   ② 导航改造：底栏「玄鉴」格改为「纪事」、历史页取消、（铜镜由顶栏保留）；
 *   ③ 关键主线事件交互项：danger 级声明必有 playerWindow、choices ≥2 且各有后果；
 *   ④ 推演中断规则：带 choices + 介入窗口的 danger 事件必须中断推演；
 *   ⑤ 人物卡元数据（GDD-10 §1.1）：P5 轨道 / 可改写等级 / 讣告齐备；
 *   ⑥ 主线关键节点带抉择时不得被自动推进。
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const SRC = join(__dirname, '..', 'src');
const read = (p) => readFileSync(join(SRC, p), 'utf-8');

// ============================================================
// ① 玄鉴纪事
// ============================================================
const logPanel = read('components/LogPanel.vue');

test('玄鉴纪事：分类着色映射完备（十类，各有配色）', () => {
  const cats = ['main', 'death', 'breakthrough', 'world', 'quest', 'social', 'combat', 'cultivate', 'event', 'system'];
  for (const c of cats) {
    assert.match(logPanel, new RegExp(`\\{ key: '${c}', label:`), `缺少分类 ${c}`);
    assert.match(logPanel, new RegExp(`\\.c-${c} \\{ color:`), `缺少配色 .c-${c}`);
  }
  assert.match(logPanel, /class="entry" :class="'c-' \+ catOf\(e\.type\)"/);
});

test('玄鉴纪事：三分区（纪事 / 当世大势 / 太古前尘）——历史页内容已并入', () => {
  assert.match(logPanel, /纪事（\{\{ total \}\}）/);
  // V3.7：当世大势改为「只列已至事件」，计数改用 reachedDecls
  assert.match(logPanel, /当世大势（\{\{ reachedDecls\.length \}\}）/);
  assert.match(logPanel, /太古前尘（\{\{ HISTORY_TIMELINE\.length \}\}）/);
  const worldEvents = read('data/world_events.ts');
  assert.match(worldEvents, /export const HISTORY_TIMELINE/);
  assert.match(worldEvents, /export const ERAS/);
});

test('玄鉴纪事：当世大势展示介入窗口与可选处置（原著章号可回查）', () => {
  assert.match(logPanel, /decl-ch/);
  assert.match(logPanel, /介入窗口/);
  assert.match(logPanel, /当时可选处置/);
  // V3.7：只列已至事件 + 显示对应操作记录（worldDeclChoices）
  assert.match(logPanel, /worldDeclChoices/);
  assert.match(logPanel, /你的处置/);
  assert.match(logPanel, /reachedDecls\.length \}\} 件已至/);
});

// ============================================================
// ② 导航改造
// ============================================================
const bottomNav = read('components/BottomNav.vue');
const topBar = read('components/TopBar.vue');
const appVue = read('App.vue');

test('底栏：原「玄鉴」格改为「纪事」（page=log）', () => {
  // V3.23（阶段 B · 1.8）口径修正：底栏不再硬编页签清单，改由 `data/ui_unlock.ts` 渲染
  //   ⇒ 断言从"底栏源码里有没有 page==='log'"改为"解锁表里登记了 log 页签、且底栏由表驱动"。
  //   本意不变：玄鉴铜镜仍在顶栏进入（不在底栏），纪事是底栏页签之一。
  const unlock = read('data/ui_unlock.ts');
  assert.match(unlock, /tab: 'log'/);
  assert.match(unlock, /label: '纪事'/);
  assert.match(bottomNav, /TAB_UNLOCKS/);
  assert.doesNotMatch(bottomNav, /'mirror'/);
});

test('历史页取消：组件已删、无引用；銅镜（玄鉴）改由顶栏进入', () => {
  assert.equal(existsSync(join(SRC, 'components', 'HistoryPanel.vue')), false, 'HistoryPanel.vue 应已删除');
  assert.doesNotMatch(appVue, /HistoryPanel/);
  assert.match(topBar, /page', 'mirror'/);
  assert.doesNotMatch(topBar, /'history'/);
});

test('入口页/索引导出未被破坏（底层原子模块）', () => {
  // 兜底：'history' 路由仍可渲染（回落到纪事），避免旧入口白屏
  assert.match(appVue, /case 'history': return LogPanel/);
});

// ============================================================
// ③ 关键事件交互项（GDD-09 §4.2 / §9.1）
// ============================================================
const worldEvents = read('data/world_events.ts');
const eventStore = read('stores/event.ts');

/** 粗解析 WORLD_EVENTS_DECL 各项（够用即可：按 `    id: 'we_` 切块） */
const declBlocks = worldEvents
  .split(/\n  \{\n/)
  .filter(b => /id: 'we_/.test(b) && /title:/.test(b))
  .map(b => b.split(/\n  \}/)[0]);

test('关键事件表：含原著章号与玄鉴纪年（P1 可回查）', () => {
  const withChapter = declBlocks.filter(b => /chapter: '/.test(b));
  assert.ok(withChapter.length >= 12, `带原著章号的事件应 ≥12 条，实际 ${withChapter.length}`);
  for (const b of declBlocks) assert.match(b, /year: \d+/);
});

test('危险级事件：必有 choices ≥2，且每项都写后果预告', () => {
  const danger = declBlocks.filter(b => /severity: 'danger'/.test(b));
  assert.ok(danger.length >= 6, `danger 事件应 ≥6 条，实际 ${danger.length}`);
  for (const b of danger) {
    assert.match(b, /choices: \[/, `danger 事件缺 choices：${(b.match(/title: '([^']+)'/) || [])[1]}`);
    const opts = b.match(/\{ id: '[a-z_]+', text: '/g) || [];
    assert.ok(opts.length >= 2, 'danger 事件至少 2 个交互项');
    const texts = (b.match(/text: '[^']*'/g) || []).length;
    const cons = (b.match(/consequence: '[^']*'/g) || []).length;
    assert.equal(texts, cons, '每个选项都要有 consequence（后果预告）');
  }
});

test('危险级事件：必有 playerWindow（出席/缺席双分支，GDD-09 §4.2）', () => {
  const danger = declBlocks.filter(b => /severity: 'danger'/.test(b));
  for (const b of danger) {
    assert.match(b, /playerWindow: \{/, 'danger 事件必须有玩家介入窗口');
    assert.match(b, /onAttend:/);
    assert.match(b, /onAbsent:/);
  }
});

test('中断规则：带 choices + 介入窗口的 danger 事件必须中断推演', () => {
  assert.match(eventStore, /interrupt: !!d\.choices\?\.length && d\.severity === 'danger' && !!d\.playerWindow/);
  // 镜像该规则
  const shouldInterrupt = (d) => !!d.choices?.length && d.severity === 'danger' && !!d.playerWindow;
  assert.equal(shouldInterrupt({ severity: 'danger', choices: [1, 2], playerWindow: {} }), true);
  assert.equal(shouldInterrupt({ severity: 'danger', choices: [1, 2] }), false);  // 无窗口不中断
  assert.equal(shouldInterrupt({ severity: 'good', choices: [1, 2], playerWindow: {} }), false);
});

test('事件声明 → 前端交互 GameEvent：choices 映射为 options 且带后果', () => {
  assert.match(eventStore, /export function declToEvent\(decl: WorldEventDecl\): GameEvent/);
  assert.match(eventStore, /options,/);
  assert.match(eventStore, /effect: c\.effect/);
  assert.match(eventStore, /onAttend: decl\.playerWindow\?\.onAttend/);
  assert.match(eventStore, /chapterRef: decl\.chapter/);
});

test('交互后果写回：数值/好感/旗标/寿元/NPC 生死/家族损失 六类齐备', () => {
  for (const k of ['lingshi', 'yuehua', 'reputation', 'daoxing', 'lifespan', 'factionGoodwill', 'npcGoodwill', 'npcDeath', 'clanLoss', 'flag']) {
    assert.match(worldEvents, new RegExp(`${k}\\?:`), `EventEffect 缺字段 ${k}`);
  }
  assert.match(eventStore, /applyEffect\(effect: EventEffect/);
  // 幂等：同一声明只触发一次（中断路径与年度路径不重复）
  assert.match(eventStore, /worldDeclsFired/);
  assert.match(eventStore, /fireDeclById/);
});

test('人物型索引：关键事件版式（章号/影响/介入窗口/不可回头）', () => {
  // V3.22（A2-1）口径修正：事件卡主体从 EventModal 抽到 EventCardBody（弹窗与事件流**共用一套渲染**，
  //   避免两套模板漂移），故断言改扫 EventCardBody；EventModal 退化为外壳，另断其复用关系。
  const card = read('components/EventCardBody.vue');
  assert.match(card, /原著第 \{\{ event\.chapterRef \}\} 章/);
  assert.match(card, /ev-window/);
  assert.match(card, /不可回头/);
  assert.match(card, /isKey/);
  const modal = read('components/EventModal.vue');
  assert.match(modal, /EventCardBody/, 'EventModal 复用 EventCardBody（单一渲染来源）');
});

// ============================================================
// ⑤ 人物卡元数据（GDD-10 §1.1）
// ============================================================
// 人物卡元数据与静态人物定义
const npcCards = read('data/npc_cards.ts');
const npcs = read('data/npcs.ts');
const npcBlocks = npcCards
  .split(/\n  (?=[a-z_]+: \{)/)
  .filter(b => /track: '[ABC]'/.test(b) || /rewrite: '/.test(b));

test('人物卡元数据：每张卡都标 P5 轨道与可改写等级', () => {
  assert.ok(npcBlocks.length >= 20, `人物卡应 ≥20 张，实际 ${npcBlocks.length}`);
  for (const b of npcBlocks) {
    const name = (b.match(/^([a-z_]+): \{/) || [])[1] || '?';
    if (/rewrite: '/.test(b)) assert.match(b, /track: '[ABC]'/, `${name} 有 rewrite 但缺 track`);
  }
  // 三值只允许 none/process/fate
  const rewrites = [...npcCards.matchAll(/rewrite: '(\w+)'/g)].map(m => m[1]);
  assert.ok(rewrites.length > 0);
  for (const r of rewrites) assert.ok(['none', 'process', 'fate'].includes(r), `非法 rewrite 值：${r}`);
});

test('人物卡元数据：原著硬死亡（rewrite none）者给出死亡年与讣告', () => {
  // 李木田 XJ20、李长湖 XJ3（GDD-09 §2.1 已验证锚点）
  assert.match(npcCards, /li_mutian: \{[\s\S]*?deathYear: 20/);
  assert.match(npcCards, /li_changhu: \{[\s\S]*?deathYear: 3/);
  const obits = [...npcCards.matchAll(/obituary: '([^']+)'/g)].map(m => m[1]);
  assert.ok(obits.length >= 10, `讣告应 ≥10 条，实际 ${obits.length}`);
  // 讣告是「一句话，不独白」（GDD-10 §1.1）
  for (const o of obits) assert.ok(o.length <= 80, `讣告过长（>80字）：${o}`);
});

test('李根水人物卡：保留原著谱系，不臆造生卒与出现窗口', () => {
  // 原著第 7 章仅明确「李木田之父」、收留并租田救济陈二牛；没有可核验 XJ 生卒或出场窗口。
  assert.match(npcs, /id: 'li_genshui', name: '李根水'/);
  assert.match(npcCards, /li_genshui: \{[\s\S]*?track: 'C', rewrite: 'none'/);
  const block = npcCards.split(/\n  (?=[a-z_]+: \{)/).find(b => b.startsWith('li_genshui:')) || '';
  assert.doesNotMatch(block, /birthYear:|deathYear:|deathChapter:|appearWindow:|obituary:/,
    '未核实的李根水生卒与窗口不得写入人物卡');
});

test('人物卡元数据：P5 红线——原著主角（track A）一律不可改写', () => {
  const trackA = [...npcCards.matchAll(/track: 'A'[^\n]*/g)].map(m => m[0]);
  assert.ok(trackA.length >= 4, `track A 应 ≥4 张（张元禹/落霞仙人/杨判/杜青/萧初庭），实际 ${trackA.length}`);
  for (const line of trackA) assert.match(line, /rewrite: 'none'/, `track A 必须 rewrite none：${line}`);
});

test('人物卡元数据：读时并入 NPC（不污染运行态、存档兼容）', () => {
  const npcs = read('data/npcs.ts');
  assert.match(npcs, /import \{ NPC_CARD_META \} from '\.\/npc_cards'/);
  assert.match(npcs, /for \(const n of NPCS\) \{[\s\S]*?Object\.assign\(n, meta\)/);
  // 讣告已接入 NPC AI 死亡日志
  const npcAi = read('engine/npc_ai.ts');
  assert.match(npcAi, /obituaryOf/);
  assert.match(npcAi, /'death'/);
});

// ============================================================
// ⑥ 主线关键节点抉择
// ============================================================
const quests = read('data/quests.ts');
const questStore = read('stores/quest.ts');

test('主线关键节点：≥6 个节点带 choices，且有抉择提示', () => {
  const prompts = (quests.match(/prompt: '/g) || []).length;
  const choiceBlocks = (quests.match(/choices: \[/g) || []).length;
  assert.ok(choiceBlocks >= 6, `带抉择的主线节点应 ≥6，实际 ${choiceBlocks}`);
  assert.equal(prompts, choiceBlocks, '每个抉择节点都应有 prompt');
});

test('主线关键节点：抉择项后果预告齐备（text/consequence 一一对应）', () => {
  const texts = (quests.match(/text: '[^']*', consequence:/g) || []).length;
  // V3.21 口径修正：原正则要求 `consequence: '…', effect: {` **同行**——
  //   一旦把 effect 拆成多行（长文案/多字段时的正常写法）就会误报。断言本意是
  //   「每个抉择项都同时给了后果预告与结构化效应」，故允许其间换行。
  const cons = (quests.match(/consequence: '[^']*',\s*effect: \{/g) || []).length;
  assert.ok(texts >= 15, `抉择项应 ≥15 个，实际 ${texts}`);
  assert.equal(texts, cons, '每个抉择项都要带 consequence + effect');
});

test('主线抉择：带 choices 的步骤不得被自动推进（须玩家落定）', () => {
  assert.match(questStore, /if \(step\.choices\?\.length\) return false;/);
  assert.match(questStore, /resolveStepChoice\(questId: string, choiceId: string\)/);
  assert.match(questStore, /useEventStore\(\)\.applyEffect\(choice\.effect, choice\.text\)/);
  // 镜像：自动推进判定
  const stepDone = (step, action, target) => {
    if (step.choices?.length) return false;
    if (!action || step.action !== action) return false;
    return true;
  };
  assert.equal(stepDone({ action: 'choose_dao', choices: [{}, {}] }, 'choose_dao'), false);
  assert.equal(stepDone({ action: 'choose_dao' }, 'choose_dao'), true);
});

test('主线抉择：任务面板渲染交互项（当前主线 + 进行中）', () => {
  const panel = read('components/QuestPanel.vue');
  assert.match(panel, /curChoices/);
  const hits = (panel.match(/class="action-btn qc-btn"/g) || []).length;
  assert.equal(hits, 2, '当前主线与进行中两处都应渲染抉择按钮');
});
