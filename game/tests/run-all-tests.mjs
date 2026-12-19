#!/usr/bin/env node
/**
 * run-all-tests.mjs — 综合测试运行脚本
 * 运行所有功能测试并汇总结果
 */
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const tests = [
  { name: '数据层', file: 'data.test.mjs' },
  { name: '战斗系统', file: 'combat.test.mjs' },
  { name: '社交系统', file: 'relationship.test.mjs' },
  { name: '流程场景', file: 'flow.test.mjs' },
  { name: 'V2时间事件', file: 'v2_time_event.test.mjs' },
  { name: 'V2 NPC AI', file: 'v2_npc_ai.test.mjs' },
  { name: 'V2.2 BUG修复', file: 'v22_bugfix.test.mjs' },
];

let totalPass = 0, totalFail = 0;
const results = [];

for (const t of tests) {
  console.log(`\n========== 运行 ${t.name}测试 ==========\n`);
  await new Promise((resolve) => {
    const proc = spawn('node', ['--test', join(__dirname, t.file)], { stdio: 'inherit' });
    proc.on('close', (code) => {
      results.push({ name: t.name, code });
      resolve();
    });
  });
}

console.log('\n\n========== 测试汇总 ==========');
results.forEach(r => {
  const status = r.code === 0 ? '✓ 全部通过' : `✗ 失败(退出码${r.code})`;
  console.log(`${r.name}: ${status}`);
});

const allPass = results.every(r => r.code === 0);
console.log(`\n总计：${allPass ? '✓ 全部通过' : '✗ 存在失败'}`);
process.exit(allPass ? 0 : 1);
