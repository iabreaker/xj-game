/**
 * V3.16（NPC-33）NPC 年度目标（轻量效用系统）测试
 *
 * 镜像（源码契约 + 算法镜像）：运行时行为见 scripts/check-npc-runtime.mjs 第 [28] 段、
 * 行为分布统计见 scripts/check-autoflow.mjs 第 [9] 段。
 *   ① 五类目标 + 权重表（性格是差异主来源）；
 *   ② 目标真的调制三件事：移动概率 / 破境意愿 / 交互类型权重；
 *   ③ 年度 tick 掷目标且同年幂等；新生与散修入局时亦掷；
 *   ④ 无目标（旧档）一律回落原口径（兼容性）；
 *   ⑤ 不做行为树/状态机框架——只做一次年度效用选择（与任务清单 §十 的口径一致）。
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const SRC = join(__dirname, '..', 'src');
const read = (p) => readFileSync(join(SRC, p), 'utf-8');

const goal = read('engine/npc_goal.ts');
const npcAi = read('engine/npc_ai.ts');

test('五类目标与三张调制表齐备，且模块零 store 依赖（纯函数）', () => {
  assert.match(goal, /export type NpcGoal = 'cultivate' \| 'marry' \| 'seek_pill' \| 'visit' \| 'seclude';/);
  assert.match(goal, /export const NPC_GOALS: NpcGoal\[\] = \['cultivate', 'marry', 'seek_pill', 'visit', 'seclude'\];/);
  assert.match(goal, /export const GOAL_MOVE_CHANCE: Record<NpcGoal, number> = \{/);
  assert.match(goal, /export const GOAL_BREAKTHROUGH_FACTOR: Record<NpcGoal, number> = \{/);
  assert.match(goal, /export const GOAL_INTERACT_WEIGHTS: Record<NpcGoal, Record<string, number>> = \{/);
  assert.match(goal, /export const PERSONALITY_GOALS: Record<string, Partial<Record<NpcGoal, number>>> = \{/);
  assert.match(goal, /export function goalWeights\(c: GoalContext\): Record<NpcGoal, number> \{/);
  assert.match(goal, /export function rollGoal\(c: GoalContext, rnd: \(\) => number = Math\.random\): NpcGoal \{/);
  assert.doesNotMatch(goal, /usePlayerStore|useTimeStore/, '效用权重必须是纯函数（不得解析 store）');
  const codeOnly = goal.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  assert.doesNotMatch(codeOnly, /StateMachine|behaviour_tree|behaviourTree/, '不得引入行为树/状态机框架（任务清单 §十）');
});

test('权重镜像：孤傲者访友权重显著低于忠厚者（≥3 倍），且暮年更避世', () => {
  // 复刻权重算法（与 src 同口径）
  const P = {
    '孤傲': { cultivate: 1.5, marry: 0.5, seek_pill: 0.8, visit: 0.35, seclude: 1.9 },
    '忠厚': { cultivate: 1.0, marry: 1.3, seek_pill: 0.9, visit: 1.8, seclude: 0.5 },
  };
  const weights = (p, { age = 30, life = 120, pills = 3, hasSpouse = false, capped = false } = {}) => {
    const w = { cultivate: 1, marry: 1, seek_pill: 1, visit: 1, seclude: 0.5 };
    if (capped) { w.cultivate *= 0.3; w.seclude *= 1.6; w.visit *= 1.3; } else { w.cultivate *= 1.8; }
    const ratio = life > 0 ? age / life : 0;
    if (ratio > 0.7) { w.seclude *= 2.2; w.visit *= 1.5; w.cultivate *= 0.5; w.seek_pill *= 0.6; }
    else if (ratio > 0 && ratio < 0.3) { w.visit *= 1.4; w.marry *= 1.4; }
    for (const k in (P[p] || {})) w[k] *= P[p][k];
    if (pills < 2) w.seek_pill *= 2.2; else w.seek_pill *= 0.5;
    if (hasSpouse) w.marry = 0;
    return w;
  };
  assert.ok(weights('忠厚').visit / weights('孤傲').visit >= 3, '访友权重差距 ≥3 倍');
  assert.ok(weights('孤傲').seclude > weights('忠厚').seclude, '孤傲者更避世');
  assert.ok(weights('温和', { age: 100 }).seclude > weights('温和', { age: 20 }).seclude, '暮年更避世');
  assert.equal(weights('温和', { hasSpouse: true }).marry, 0, '有偶者不再求偶');
});

test('加权掷取镜像：固定随机源下分布可复现且随性格分层', () => {
  const pick = (w, r) => {
    const keys = ['cultivate', 'marry', 'seek_pill', 'visit', 'seclude'];
    const total = keys.reduce((s, k) => s + Math.max(0, w[k]), 0);
    if (total <= 0) return 'cultivate';
    let x = r * total;
    for (const k of keys) { x -= Math.max(0, w[k]); if (x <= 0) return k; }
    return keys[keys.length - 1];
  };
  const lonely = { cultivate: 1.8 * 1.5, marry: 0.5, seek_pill: 1 * 0.8, visit: 1 * 0.35, seclude: 0.5 * 1.9 };
  const kind = { cultivate: 1.8, marry: 1, seek_pill: 0.9, visit: 1 * 1.8, seclude: 0.5 * 0.5 };
  const sample = (w, n = 1000) => {
    const t = {};
    for (let i = 0; i < n; i++) { const g = pick(w, (i + 0.5) / n); t[g] = (t[g] || 0) + 1; }
    return t;
  };
  const kd = sample(kind), ld = sample(lonely);
  assert.ok(kd.visit > ld.visit * 3, `忠厚者访友 ${kd.visit} 次 > 孤傲者 ${ld.visit} 次的 3 倍`);
  assert.ok(ld.seclude > kd.seclude, `孤傲者避世 ${ld.seclude} 次 > 忠厚者 ${kd.seclude} 次`);
  assert.equal(pick(kind, 0.999), 'seclude', '尾部落在最后一项');
  assert.equal(pick({ cultivate: 0, marry: 0, seek_pill: 0, visit: 0, seclude: 0 }, 0.5), 'cultivate', '权重全 0 时兜底不崩');
});

test('目标接入年度循环：掷目标 → 调制丹药/破境/移动', () => {
  assert.match(npcAi, /import \{ rollGoal, goalMoveChance, goalBreakthroughFactor, goalInteractWeight, type NpcGoal, type GoalContext, GOAL_LABEL \} from '\.\/npc_goal';/);
  assert.match(npcAi, /rollYearlyGoal\(r, npc, time\.year\);/);
  assert.match(npcAi, /if \(r\.goalYear === year && r\.goal\) return r\.goal;/);
  assert.match(npcAi, /if \(Math\.random\(\) < goalMoveChance\(runtime\.goal\) && valid\.length > 0\)/);
  assert.match(npcAi, /goalBreakthroughFactor\(runtime\.goal\)/);
  assert.match(npcAi, /if \(runtime\.goal === 'seek_pill'\) \{ chance = Math\.min\(0\.9, chance \* 1\.5\); bonus = 1; \}/);
  assert.match(npcAi, /const weights = INTERACT_TYPES\.map\(t => goalInteractWeight\(a\.goal, t\.kind\)\);/);
  assert.match(npcAi, /if \(wTotal <= 0\) continue;/, '避世者（权重全 0）退出年度社交');
});

test('兼容性：无目标回落原口径；新生/散修入局即掷目标', () => {
  assert.match(goal, /goal \? GOAL_MOVE_CHANCE\[goal\] : 0\.3;/, '无目标回落 30% 移动概率（旧档兼容）');
  assert.match(goal, /goal \? GOAL_BREAKTHROUGH_FACTOR\[goal\] : 1/);
  assert.match(goal, /if \(!goal\) return 1;/);
  // V3.28（阶段 D / D4）口径更新：入局掷目标的两处调用点被改写为「新生用 runtimes[childId]、
  //   来客用 spawnDynamicWanderer 返回的 runtime」——断言口径从"变量名形态"改为**语义计数**
  //   （新生一处 + 入局一处，共 2 处），避免再被变量重命名打红。意图不变：两类新入局者都必须掷目标。
  // ⚠ 只数**入局那两处**（新生 `runtimes[childId]`、来客 `runtime`）——不可用 `[^)]*` 泛匹配：
  //   那样会把函数定义与年度循环里的第三处调用一并算进来（实测 4 ≠ 2）。
  const rolls = npcAi.match(/rollYearlyGoal\((?:runtimes\[childId\]|runtime)\s*,/g) || [];
  assert.equal(rolls.length, 2, `新生与来客入局时各掷一次（实际 ${rolls.length}）`);
  assert.ok(rolls.some(r => /childId/.test(r)), '新生一侧有掷目标调用');
  assert.ok(rolls.some(r => /runtime/.test(r)), '来客入局一侧有掷目标调用');
  assert.match(npcAi, /goal\?: NpcGoal;/);
  assert.match(npcAi, /goalYear\?: number;/);
});

test('可展示：目标有古风说法（供纪事/面板），且经 goalLabelOf 暴露', () => {
  assert.match(goal, /export const GOAL_LABEL: Record<NpcGoal, string> = \{/);
  for (const label of ['潜心修炼', '谋求婚配', '四处寻丹', '访友论道', '避世不出']) {
    assert.ok(goal.includes(label), `目标说法「${label}」缺失`);
  }
  assert.match(npcAi, /export function goalLabelOf\(npcOrId: NPC \| string\): string \| undefined \{/);
  assert.match(goal, /export function goalDistribution\(/);
});
