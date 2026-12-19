/**
 * V3.16（NPC-25）对话节点树测试
 * 覆盖（镜像：断言源码与数据契约，运行时行为见 scripts/check-npc-runtime.mjs 第 [25] 段）：
 *   ① 对话树结构完备：entry 存在、节点可达、无死角、无死链（auditDialogueTrees 为空）；
 *   ② 旗标读写成对：每个 DIALOGUE_FLAGS 既有写入者又有消费点（防"配而不用"）；
 *   ③ effects.items 指向真实存在的物品，数量为正；
 *   ④ 门槛四类齐备（rel / realm / dao / flags），隐藏项必有门槛；
 *   ⑤ 文案古风，无现代用语与禁用语（兵解 / 尸解）；
 *   ⑥ 引擎接入：有树走树、无树回落；节点选项走 dh: 前缀且不静默；
 *   ⑦ npc_memory 的对话旗标写入受 DIALOGUE_FLAGS 白名单约束。
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const SRC = join(__dirname, '..', 'src');
const read = (p) => readFileSync(join(SRC, p), 'utf-8').replace(/\r\n/g, '\n');

const dialogues = read('data/dialogues.ts');
const dialogueEngine = read('engine/dialogue.ts');
const npcMemory = read('engine/npc_memory.ts');

/** 用正则粗略切出每个 NPC 的树文本块（够用于契约断言） */
function treeBlock(npcId) {
  const start = dialogues.indexOf(`\n  ${npcId}: {`);
  assert.ok(start >= 0, `缺少对话树：${npcId}`);
  // 到下一个顶层 key（两个空格缩进 + 标识符 + ': {'）或文件末尾
  const rest = dialogues.slice(start + 1);
  const next = rest.slice(1).search(/\n  [a-z_]+: \{\n    entry:/);
  return next < 0 ? rest : rest.slice(0, next + 1);
}

const CORE = ['li_mutian', 'li_chijing', 'li_tongya', 'si_yuanbai', 'xue_zhanggui', 'wan_tiancang', 'xiao_chuting'];

test('NPC-25 ①：首批核心卡 7 张，各有 entry 与至少两个节点', () => {
  assert.match(dialogues, /export const DIALOGUE_TREES: Record<string, DialogueTree> = \{/);
  for (const id of CORE) {
    const block = treeBlock(id);
    assert.match(block, /entry: '\w+'/, `${id} 缺 entry`);
    const nodes = block.match(/\n      \w+: \{\n        id: '/g) || [];
    assert.ok(nodes.length >= 2, `${id} 节点数不足（${nodes.length}）`);
    assert.match(block, /opening: \[\{ speaker: 'npc'/, `${id} 节点缺开场白`);
  }
  const treeCount = (dialogues.match(/\n  [a-z_]+: \{\n    entry: '/g) || []).length;
  assert.equal(treeCount, CORE.length, `树数量应为 ${CORE.length}，实际 ${treeCount}`);
});

test('NPC-25 ②：旗标登记表 7 条，且每条既有写入者又有消费点', () => {
  const flags = [...dialogues.matchAll(/'dh_[a-z_]+'/g)].map(m => m[0].slice(1, -1));
  const declared = dialogues.match(/export const DIALOGUE_FLAGS = \[([\s\S]*?)\] as const;/)[1]
    .match(/'dh_[a-z_]+'/g).map(s => s.slice(1, -1));
  assert.equal(declared.length, 7, `DIALOGUE_FLAGS 应为 7 条，实际 ${declared.length}`);
  assert.equal(new Set(declared).size, declared.length, 'DIALOGUE_FLAGS 有重复');
  for (const f of declared) {
    assert.match(dialogues, new RegExp(`effects: \\{[^}]*flags: \\['${f}'\\]`), `旗标 ${f} 无写入者`);
    assert.match(dialogues, new RegExp(`requires: \\{ flags: \\['${f}'\\]`), `旗标 ${f} 无消费点`);
  }
  assert.ok(flags.length >= 7, '旗标总量统计异常');
});

test('NPC-25 ③：effects.items 指向真实物品且数量为正；隐藏项必有门槛', () => {
  // 数据层 import 了 getItem 并在 audit 中校验，此处做静态补充：items 只允许 count ≥ 1
  const itemUses = [...dialogues.matchAll(/items: \[\{ id: '([a-z_]+)', count: (\d+) \}\]/g)];
  for (const [, id, n] of itemUses) {
    assert.ok(Number(n) >= 1, `物品 ${id} 数量非正`);
  }
  const hiddenBlocks = [...dialogues.matchAll(/hidden: true,[\s\S]{0,120}?requires: \{([^}]*)\}/g)];
  assert.ok(hiddenBlocks.length >= 5, `隐藏项应 ≥5（实际 ${hiddenBlocks.length}）`);
  for (const [, req] of hiddenBlocks) {
    assert.ok(/rel|realm|dao|flags/.test(req), `隐藏项缺门槛：${req}`);
  }
});

test('NPC-25 ④：门槛四类齐备（rel / realm / dao / flags）', () => {
  assert.match(dialogues, /requires: \{ rel: \d+ \}/);
  assert.match(dialogues, /requires: \{ realm: \d+, rel: \d+ \}/);
  assert.match(dialogues, /requires: \{ dao: '\w+' \}/);
  assert.match(dialogues, /requires: \{ flags: \['dh_[a-z_]+'\]/);
  assert.match(dialogues, /export function auditDialogueTrees\(\): string\[\]/);
  assert.match(dialogues, /export function treeOf\(npcId: string\)/);
  assert.match(dialogues, /export function nodeOf\(npcId: string, nodeId: string\)/);
});

test('NPC-25 ⑤：文案古风，无现代用语与禁用语', () => {
  const dataSeg = dialogues.slice(dialogues.indexOf('export const DIALOGUE_TREES'));
  const banned = ['兵解', '尸解', '系统', '数据', '信息', '模块', '功能'];
  const texts = [...dataSeg.matchAll(/text: '([^']*)'/g)].map(m => m[1]);
  assert.ok(texts.length >= 60, `台词条数异常（${texts.length}）`);
  for (const t of texts) {
    for (const w of banned) assert.ok(!t.includes(w), `台词出现禁用词「${w}」：${t}`);
    assert.ok(!/[A-Za-z]/.test(t), `台词含 ASCII 字母：${t}`);
  }
});

test('NPC-25 ⑥：引擎接入——有树走树、无树回落、dh: 前缀不静默', () => {
  assert.match(dialogueEngine, /import \{ treeOf, nodeOf, type DhOption as DhOptionSpec/);
  assert.match(dialogueEngine, /const tree = treeOf\(npcId\);/);
  assert.match(dialogueEngine, /options\.unshift\(\.\.\.dialogueNodeOptions\(npcId, tree\.entry, rel\)\)/);
  assert.match(dialogueEngine, /context: tree\.entry/);
  // 节点选项走 dh: 前缀，且在 disabled 判定之后（先给 hint 再结算）
  assert.match(dialogueEngine, /if \(optionId\.startsWith\('dh:'\)\) \{[\s\S]{0,80}return doDialogueNodeChoice\(base, npc, optionId\);/);
  assert.match(dialogueEngine, /const picked = dialogue\.options\.find\(o => o\.id === optionId\);\n  if \(picked\?\.disabled\)/);
  // 无树者不得被改动（常规六项仍在 defaultOptions 中）
  assert.match(dialogueEngine, /function defaultOptions\(npcId: string, rel: number, _personality: string\): DialogueOption\[\]/);
  // 灵石为负须先校验余额（不产生"好感加了钱没付"的撕裂态）
  assert.match(dialogueEngine, /if \(eff\.lingshi !== undefined && eff\.lingshi < 0 && !player\.canAfford\(-eff\.lingshi\)\)/);
});

test('NPC-25 ⑦：对话旗标写入受白名单约束（npc_memory 唯一入口）', () => {
  assert.match(npcMemory, /import \{ DIALOGUE_FLAGS \} from '@\/data\/dialogues';/);
  assert.match(npcMemory, /export function rememberDialogueFlag\(npcId: string, flag: string\): boolean \{/);
  assert.match(npcMemory, /if \(!\(DIALOGUE_FLAGS as readonly string\[\]\)\.includes\(flag\)\) return false;/);
  assert.match(npcMemory, /export function hasDialogueFlag\(npcId: string, flag: string\): boolean \{/);
});
