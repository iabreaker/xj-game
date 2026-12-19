/**
 * V3.21（T11）道胎晋升与终局测试
 *
 * 镜像（源码契约）：运行时行为见 `scripts/check-autoflow.mjs` 第 [18] 段（199 项中的 32 项）。
 *   ① 道胎硬门槛五条齐备，且**裂痕口径方向**正确（`mirrorCracks` 是"已修复"数）；
 *   ② 成算公式与夹逼区间常量唯一来源 `engine/daotai.ts`；
 *   ③ **道胎失败不死**：`death_outcomes` 必须有道胎专属档，且排在「高境收线」之前；
 *   ④ **此生唯一**：`attemptDaotai` 必须在掷骰**之前**写入 `daotaiAttempted`（顺序即红线）；
 *   ⑤ 结局表 `endings.ts` 且「道胎证道」优先级最高；
 *   ⑥ 道胎主线 `q6_1` 的三处断链修复（门槛倒置 / 承诺未兑现 / 旗标只写不读）。
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const SRC = join(__dirname, '..', 'src');
const read = (p) => readFileSync(join(SRC, p), 'utf-8');

const daotai = read('engine/daotai.ts');
const death = read('data/death_outcomes.ts');
const player = read('stores/player.ts');
const endings = read('data/endings.ts');
const quests = read('data/quests.ts');

test('道胎成算：单一来源 + 夹逼区间', () => {
  assert.match(daotai, /export function daotaiRateParts/);
  assert.match(daotai, /export function daotaiRate\(/);
  assert.match(daotai, /base: 0\.10/);
  assert.match(daotai, /min: 0\.05/);
  assert.match(daotai, /max: 0\.40/);
  // 上限与下限都必须真的参与夹逼（防"写了常量却不 clamp"）
  assert.match(daotai, /Math\.max\(DAOTAI\.min, Math\.min\(DAOTAI\.max,/);
});

test('裂痕口径方向：mirrorCracks 是「已修复」数，未修复须换算', () => {
  assert.match(daotai, /export function unresolvedCracks/);
  assert.match(daotai, /MIRROR_TOTAL_CRACKS\s*=\s*7/);
  // 门槛判定必须走 unresolvedCracks，不得直接比较 mirrorCracks <= 2（方向会反）
  assert.match(daotai, /const un = unresolvedCracks\(input\.mirrorCracks\);/);
  assert.ok(!/mirrorCracks\s*<=\s*DAOTAI\.cracksUnresolvedMax/.test(daotai),
    '门槛不得直接比较 mirrorCracks <= max（方向会反）');
});

test('道胎失败不死：专属档必须存在且优先于「高境收线」', () => {
  assert.match(death, /'jinshibeng'/);
  assert.match(death, /isDaotai\?: boolean;/);
  const idxDaotai = death.indexOf('if (isDaotai) {');
  const idxReclaim = death.indexOf('① 高境收线');
  assert.ok(idxDaotai > 0, '存在 isDaotai 专属档');
  assert.ok(idxReclaim > 0 && idxDaotai < idxReclaim,
    '专属档必须排在「高境收线（targetRealm≥11 即死）」之前，否则道胎失败会被误判身死');
  assert.match(death, /kind: 'jinshibeng'[^\n]*fatal: false/);
});

test('此生唯一：attemptDaotai 必须「先销资格、后掷骰」', () => {
  const idxFlag = player.indexOf('this.daotaiAttempted = true;');
  const idxRoll = player.indexOf('const success = Math.random() < rate;', idxFlag - 2000);
  assert.ok(idxFlag > 0, '写入 daotaiAttempted');
  assert.ok(idxRoll > idxFlag,
    '资格写入必须早于掷骰（顺序即红线：中途任何异常都不得让「此生一次」退回）');
  assert.match(player, /daotaiAttempted: false,\n\s*daotaiFailed: false,/);
});

test('结局表：道胎证道优先级最高且被真消费', () => {
  assert.match(endings, /id: 'daotai'/);
  assert.match(endings, /id: 'daotai_closed'/);
  const idxDaotai = endings.indexOf("if (flags?.['ending_daotai'])");
  const idxFailed = endings.indexOf('if (daotaiFailed)');
  const idxDead = endings.indexOf('if (dead)');
  assert.ok(idxDaotai > 0 && idxDaotai < idxFailed && idxFailed < idxDead,
    '判定顺序：证道 > 门已闭 > 身死（优先级即设计）');
  // 消费点：player 与 App 终章各一处（防结局表变成"配而不用"）
  assert.match(player, /endingNow\(\)/);
  const app = readFileSync(join(__dirname, '..', 'src', 'App.vue'), 'utf-8');
  assert.match(app, /player\.endingNow\(\)/, '终章弹窗消费结局表');
});

test('q6_1 三处断链修复：门槛 / 承诺 / 旗标读点', () => {
  // ① 门槛倒置：realmReq 必须为 10（原 11 ⇒ 主线永不可接）
  assert.match(quests, /id: 'q6_1'[\s\S]{0,2400}?realmReq: 10,/);
  assert.ok(!/id: 'q6_1'[\s\S]{0,2400}?realmReq: 11,/.test(quests), 'q6_1 不得再是 realmReq 11');
  // ② 承诺兑现：借玄鉴为凭 → 已修复 +1 与「陆江仙人情」旗标
  assert.match(quests, /mirrorCracks: 1/);
  assert.match(quests, /extraFlags: \['lujiangxian_favor'\]/);
  // ③ 旗标读点：三条出路旗标必须被 player 读取（此前只写不读）
  for (const f of ['daotai_own', 'daotai_mirror', 'daotai_ancient']) {
    assert.ok(player.includes(f), `${f} 需有读取点`);
  }
  assert.match(player, /daotaiPathLabel\(\)/);
});
