/**
 * V3.16（NPC-32）首领更迭与继承链测试
 *
 * 镜像（源码契约 + 算法镜像）：运行时行为见 scripts/check-npc-runtime.mjs 第 [27] 段。
 *   ① `deathHandling.inheritTo` 从"零消费"变为真接位（重定向表 + 位置接管）；
 *   ② 任务/场景目标解析经继承链（穿透多级、带防环上限）；
 *   ③ decay 档只动 npcRelations（不越权改声望、不硬映射两套势力 id 口径）；
 *   ④ revenge 档写入世界旗标并**有明确消费点**（NPC 主动上门质问）；
 *   ⑤ `killed_kin` 补上写入者（此前只有消费者，是死分支）；
 *   ⑥ 三个死亡出口（原著命数 / 寿元意外 / 破境身死）+ 致死战全部接入。
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const SRC = join(__dirname, '..', 'src');
const read = (p) => readFileSync(join(SRC, p), 'utf-8').replace(/\r\n/g, '\n');

const succession = read('engine/succession.ts');
const quest = read('stores/quest.ts');
const combat = read('stores/combat.ts');
const npcAi = read('engine/npc_ai.ts');
const relationship = read('engine/relationship.ts');
const npcMemory = read('engine/npc_memory.ts');
const player = read('stores/player.ts');
const types = read('stores/types.ts');

test('继承链：resolveNpcTarget 穿透多级 + 防环上限 + 零开销早退', () => {
  assert.match(succession, /export function resolveNpcTarget\(npcId: string\): string \{/);
  assert.match(succession, /const table = usePlayerStore\(\)\.npcSuccessor;\n  if \(!table\) return npcId;/);
  assert.match(succession, /for \(let i = 0; i < MAX_HOPS; i\+\+\)/);
  assert.match(succession, /if \(!next \|\| next === cur\) break;/);
  assert.match(succession, /const MAX_HOPS = 4;/);
  assert.match(succession, /export function isNpcOrSuccessor\(target: string, npcId: string\): boolean \{/);
});

test('继承链算法镜像：A→B→C 穿透到底，A→A 环安全退出', () => {
  const MAX_HOPS = 4;
  const resolve = (table, id) => {
    let cur = id;
    for (let i = 0; i < MAX_HOPS; i++) {
      const next = table[cur];
      if (!next || next === cur) break;
      cur = next;
    }
    return cur;
  };
  assert.equal(resolve({ a: 'b', b: 'c' }, 'a'), 'c', '多级继承穿透到底');
  assert.equal(resolve({ a: 'a' }, 'a'), 'a', '自环不炸（原地返回）');
  assert.equal(resolve({ a: 'b', b: 'a' }, 'a'), 'a', '互环在跳数上限内退出');
  assert.equal(resolve({}, 'x'), 'x', '无记录原样返回');
});

test('任务系统：话题查询 / 步骤达成 / 任务落位三处均经继承链', () => {
  assert.match(quest, /import \{ resolveNpcTarget, isNpcOrSuccessor \} from '@\/engine\/succession';/);
  assert.match(quest, /step\.action === 'talk' && step\.target && isNpcOrSuccessor\(step\.target, npcId\)/);
  assert.match(quest, /if \(target === undefined\) return false;[\s\S]{0,160}return isNpcOrSuccessor\(step\.target, target\);/);
  assert.match(quest, /const targetId = resolveNpcTarget\(step\.target\);/);
});

test('decay 档：口径唯一（只动 npcRelations），不引 faction store、不硬映射势力 id', () => {
  assert.match(succession, /export const DECAY_RELATION_DELTA = -3;/);
  assert.match(succession, /player\.adjustNPCRelation\(id, DECAY_RELATION_DELTA\)/);
  assert.doesNotMatch(succession, /useFactionStore/, '不得引入势力 store（两套势力 id 口径不通）');
  assert.doesNotMatch(succession, /adjustGoodwill/, '不得改势力好感（口径不通，会造出易腐对照表）');
  assert.doesNotMatch(succession, /player\.reputation\s*=/, '不得越权改声望（那是战斗与事件的账）');
});

test('revenge 档：世界旗标 + 明确的消费点（防"配而不用"）', () => {
  assert.match(succession, /player\.worldFlags\[`revenge_\$\{npcId\}`\] = year;/);
  assert.match(succession, /export function pendingRevengeKin\(\): Record<string, string> \{/);
  assert.match(succession, /export function hasPendingRevenge\(victimId: string\): boolean \{/);
  assert.match(succession, /export const MAX_REVENGE_KIN = 6;/);
  // 消费者：NPC 主动对话的寻仇分支
  assert.match(npcAi, /const revengeKin = pendingRevengeKin\(\);/);
  assert.match(npcAi, /else if \(revengeKin\[r\.id\]\) \{/);
  assert.match(npcAi, /之死，今日当有个说法/);
});

test('killed_kin 补上写入者（此前只有消费点，是死分支）', () => {
  // V3.19 口径修正：原正则锚定数组**尾部**（`'killed', 'killed_kin'] as const;`），
  // 一旦登记新旗标（如 T5 的 taught_relation）就会误报。断言本意是「killed / killed_kin 已登记为记忆旗标」，
  // 故改为允许其后再有旗标，仍要求二者相邻出现。
  assert.match(npcMemory, /'killed', 'killed_kin'(?:, '[a-z_]+')*\] as const;/);
  assert.match(relationship, /remember\(id, 'killed_kin'\);/);
  assert.match(npcAi, /flags\?\.includes\('killed_kin'\)/);
});

test('三个死亡出口 + 致死战全部接入继承处置', () => {
  const sites = npcAi.match(/handleNpcDeathSuccession\(id, time\.year\);/g) || [];
  assert.equal(sites.length, 3, `年度推演的三个死亡出口都应接入（实际 ${sites.length}）`);
  assert.match(combat, /import \{ handleNpcDeathSuccession \} from '@\/engine\/succession';/);
  // V3.20 口径修正：原 200 字窗口过窄——致死战出口其后又插入了「夺权」（T8）等步骤。
  //   断言本意是「二者同在致死战链路且先后有序」，故放宽窗口（仍要求顺序）。
  assert.match(combat, /propagateNpcDeath\(this\.enemyId, player\.year\);[\s\S]{0,800}handleNpcDeathSuccession\(this\.enemyId, player\.year\);/);
});

test('主动投递置于社交层最前（否则长年被 slice(0,6) 挤掉）', () => {
  assert.match(npcAi, /const socialLogs = \[\n    \.\.\.yearlyProactiveDialogues\(runtimes, time\.year\),/);
});

test('新字段 npcSuccessor 声明齐备（否则存档静默丢字段）', () => {
  assert.match(types, /npcSuccessor\?: Record<string, string>;/);
  const initSeg = player.slice(player.indexOf('const INITIAL_PLAYER'), player.indexOf('export const usePlayerStore'));
  assert.match(initSeg, /npcSuccessor: \{\},/);
});

test('数据：三档 fallback 均有实例，inherit 目标必须真实存在', () => {
  const cards = read('data/npc_cards.ts');
  assert.match(cards, /fallback: 'inherit'/);
  assert.match(cards, /fallback: 'decay'/);
  assert.match(cards, /fallback: 'revenge'/);
  assert.match(cards, /inheritTo: 'chi_wei'/);
  assert.match(cards, /inheritTo: 'li_xiangping'/);
});
