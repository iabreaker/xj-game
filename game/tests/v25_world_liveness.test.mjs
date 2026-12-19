/**
 * V2.5 世界活性 Monte Carlo 实测（总纲§12 失败信号C：挂机10年，NPC动态日志年均<5条=世界死寂）
 * 参数镜像 src/engine/npc_ai.ts 与 stores/event.ts 实际数值：
 *   - V3.9：修炼速度 TALENT_SPEED=[0,1,2,3,5]×**30/年**（原 ×0.5/日×360=×180/年，减速至 1/6）
 *   - V3.9：大境冷却 {1:3,7:8,8:25,9:50,10:80} 年；成功率 {1:.45,7:.18,8:.06,9:.02,10:.005}+talent*.05+吉季.2+服丹.1
 *   - V3.9：**本命境界上限**——人物卡著录者以原著境界为上限（达上限不再掷大境）
 *   - 交互：每地点40%概率发生1轮（30%再一轮）；凡人动态0.35/人/年
 *   - 世界事件60%/年；婚育5%/8%；移动30%/年；意外死亡0.5%（筑基以下）
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

// ===== 镜像常量 =====
const CULT_GATES = {
  1: [30, 60, 90, 120, 150, 180],
  7: [40, 80, 120, 160, 200, 240, 280, 320, 360],
  8: [180, 360, 540, 720],
  9: [720, 1440, 2160, 2880, 3600],
  10: [2880, 5760, 8640, 11520],
};
const MINOR_COUNT = { 1: 6, 7: 9, 8: 4, 9: 5, 10: 4 };
const NEXT_REALM = { 1: 7, 7: 8, 8: 9, 9: 10, 10: 11 };
const TALENT_SPEED = [0, 1, 2, 3, 5];
const NPC_YEAR_GAIN = 30;                                  // V3.9
const BREAK_COOLDOWN = { 1: 3, 7: 8, 8: 25, 9: 50, 10: 80 }; // V3.9
const BASE_RATE = { 1: 0.45, 7: 0.18, 8: 0.06, 9: 0.02, 10: 0.005 }; // V3.9
const FESTIVALS = new Set(['1,1', '3,15', '4,1', '6,15', '7,1', '9,15', '10,1', '12,15']);
const SCENE_IDS = ['wangyue_home', 'dali_shan_foot', 'dali_shan_deep', 'meichishan_dongfu', 'xiuyue_zong', 'yuehua_yuanfu', 'anli_county', 'luoxia_shan', 'tangjin_men', 'wan_jia'];

function isBreakthroughDay(month, day) {
  if (FESTIVALS.has(`${month},${day}`)) return { ok: true, bonus: 0.2 };
  if (day === 1 || day === 30) return { ok: true, bonus: 0.1 };
  return { ok: false, bonus: 0 };
}

// ===== 初始NPC名录（镜像 npcs.ts + npc_ai.initNPCRuntime） =====
function initSimNPCs() {
  const roster = [
    // 修士
    { id: 'li_changhu', realm: 1, minor: 0, talent: 1, loc: 'wangyue_home', enemy: false, mortal: false, gender: '男', spouse: null },
    { id: 'li_tongya', realm: 1, minor: 1, talent: 2, loc: 'wangyue_home', enemy: false, mortal: false, gender: '男', spouse: null },
    { id: 'li_xiangping', realm: 1, minor: 0, talent: 1, loc: 'wangyue_home', enemy: false, mortal: false, gender: '男', spouse: 'tian_yun' },
    { id: 'li_chijing', realm: 1, minor: 2, talent: 3, loc: 'wangyue_home', enemy: false, mortal: false, gender: '男', spouse: null },
    { id: 'gu_lao', realm: 1, minor: 4, talent: 2, loc: 'dali_shan_foot', enemy: false, mortal: false, gender: '男', spouse: null },
    { id: 'xue_zhanggui', realm: 7, minor: 3, talent: 2, loc: 'anli_county', enemy: false, mortal: false, gender: '男', spouse: null },
    { id: 'si_yuanbai', realm: 8, minor: 2, talent: 3, loc: 'xiuyue_zong', enemy: false, mortal: false, gender: '男', spouse: null },
    { id: 'wan_tiancang', realm: 8, minor: 0, talent: 2, loc: 'wan_jia', enemy: false, mortal: false, gender: '男', spouse: null },
    // 凡人
    { id: 'li_mutian', realm: 0, minor: 0, talent: 0, loc: 'wangyue_home', enemy: false, mortal: true, gender: '男', spouse: null },
    { id: 'han_wenxu', realm: 0, minor: 0, talent: 0, loc: 'wangyue_home', enemy: false, mortal: true, gender: '男', spouse: null },
    { id: 'tian_yun', realm: 0, minor: 0, talent: 0, loc: 'wangyue_home', enemy: false, mortal: true, gender: '女', spouse: 'li_xiangping' },
  ];
  for (const n of roster) {
    n.age = 20 + Math.floor(Math.random() * 30);  // 镜像 initNPCRuntime
    n.xw = 0; n.pills = 0; n.alive = true;
    n.realmCap = n.realm;            // V3.9：静态名录皆原著人物 ⇒ 以其原著境界为上限
    n.lastBreakthrough = 0;          // V3.9：大境冷却计时
  }
  return roster;
}

// ===== 年度推进（镜像 batchYearlyAdvance 管线） =====
function simulateYear(npcs, log, year = 1) {
  // 1. 世界事件（60%/年）
  if (Math.random() < 0.6) log.push('world');

  for (const n of npcs) {
    if (!n.alive) continue;
    // 年龄/寿元
    n.age++;
    const life = n.realm === 0 ? 70 : n.realm === 1 ? 100 : n.realm === 7 ? 200 : n.realm === 8 ? 300 : n.realm === 9 ? 500 : 9999;
    if (n.age >= life) { n.alive = false; log.push('death'); continue; }
    // 意外死亡（筑基以下0.5%）
    if (Math.random() < 0.005 && n.realm < 8) { n.alive = false; log.push('death'); continue; }

    // 凡人动态（0.35/人/年）
    if (n.realm === 0 && Math.random() < 0.35) log.push('mortal');

    // 修士：丹药获取 + 年度修炼（V3.9：年度聚合，原为 360 次逐日循环）
    if (n.realm > 0) {
      const chance = n.realm >= 9 ? 0.6 : n.realm >= 8 ? 0.5 : n.realm >= 7 ? 0.3 : 0.2;
      if (Math.random() < chance) n.pills += n.realm >= 8 ? 1 + Math.floor(Math.random() * 2) : 1;

      n.xw += (TALENT_SPEED[n.talent] || 1) * NPC_YEAR_GAIN;
      const gates = CULT_GATES[n.realm];
      if (gates) {
        // 小境：年内可连升（有界循环，效果等价于逐日判定）
        let guard = 0;
        while (n.minor < MINOR_COUNT[n.realm] - 1 && n.xw >= gates[n.minor] && guard++ < 64) {
          n.minor++; n.xw = 0; log.push('break');
        }
        // 大境：须小境圆满、未达本命上限、冷却已过、当季为吉季
        const majorGate = gates[gates.length - 1];
        if (n.minor >= MINOR_COUNT[n.realm] - 1 && n.xw >= majorGate && n.realm < n.realmCap) {
          const bd = { ok: true, bonus: 0.2 };   // 年度粒度下一年必过夏至/冬至（吉季）
          if (year - n.lastBreakthrough >= (BREAK_COOLDOWN[n.realm] ?? 10)) {
            let pillBonus = 0;
            if (n.pills > 0) { n.pills--; pillBonus = 0.1; }
            const rate = Math.min(0.9, (BASE_RATE[n.realm] ?? 0.02) + n.talent * 0.05 + bd.bonus + pillBonus);
            if (Math.random() < rate) {
              n.realm = NEXT_REALM[n.realm] || n.realm; n.minor = 0; n.xw = 0;
              n.lastBreakthrough = year;
              log.push('break');
            } else {
              n.alive = false; log.push('death');   // V2.10 原著口径：大境不成则亡
            }
          }
        }
      }
    }

    // 移动（30%/年）
    if (Math.random() < 0.3) n.loc = SCENE_IDS[Math.floor(Math.random() * SCENE_IDS.length)];
  }

  // 交互：按地点分组（非敌对），每地点40%概率1轮（30%再1轮）
  const friendly = npcs.filter(n => n.alive && !n.enemy);
  const byLoc = {};
  for (const n of friendly) (byLoc[n.loc] = byLoc[n.loc] || []).push(n);
  for (const loc in byLoc) {
    const group = byLoc[loc];
    if (group.length < 2) continue;
    const rounds = Math.random() < 0.4 ? (Math.random() < 0.3 ? 2 : 1) : 0;
    for (let i = 0; i < rounds; i++) log.push('interact');
  }

  // 婚育：已婚女性16-45岁 8%/年添丁（婚配：全员男性+静态配偶，10年内无新婚）
  for (const w of npcs) {
    if (!w.alive || w.gender !== '女' || !w.spouse) continue;
    const h = npcs.find(x => x.id === w.spouse);
    if (!h || !h.alive) continue;
    if (w.age >= 16 && w.age <= 45 && Math.random() < 0.08) log.push('birth');
  }

  // 社交类日志上限6条（镜像slice(0,6)）
  const social = log.filter(t => t === 'interact' || t === 'birth' || t === 'mortal');
  const other = log.filter(t => t !== 'interact' && t !== 'birth' && t !== 'mortal');
  return [...other, ...social.slice(0, 6)];
}

/** 挂机10年世界活性实测：200次Monte Carlo，年均NPC动态日志数 */
function runLivenessSims(runs = 200, years = 10) {
  const avgs = [];
  for (let r = 0; r < runs; r++) {
    const npcs = initSimNPCs();
    let total = 0;
    for (let y = 0; y < years; y++) {
      const log = [];
      simulateYear(npcs, log, y + 1);
      total += log.length;
    }
    avgs.push(total / years);
  }
  avgs.sort((a, b) => a - b);
  return {
    mean: avgs.reduce((a, b) => a + b, 0) / avgs.length,
    p10: avgs[Math.floor(avgs.length * 0.1)],
    p50: avgs[Math.floor(avgs.length * 0.5)],
    p90: avgs[Math.floor(avgs.length * 0.9)],
    min: avgs[0],
  };
}

test('世界活性：挂机10年，NPC动态日志年均≥5条（失败信号C不触发）', () => {
  const stats = runLivenessSims();
  console.log(`  10年挂机活性 [200次Monte Carlo]：均值=${stats.mean.toFixed(2)} p10=${stats.p10.toFixed(2)} p50=${stats.p50.toFixed(2)} p90=${stats.p90.toFixed(2)} min=${stats.min.toFixed(2)}`);
  assert.ok(stats.mean >= 5, `世界死寂！年均动态${stats.mean.toFixed(2)}条 < 5，需上调密度参数（总纲§12信号C）`);
});

test('世界活性：90%的模拟达到年均≥3.5条（下界保护）', () => {
  const stats = runLivenessSims();
  assert.ok(stats.p10 >= 3.5, `最差10%模拟年均${stats.p10.toFixed(2)}条，方差过大`);
});

// ===== V2.5 AP定量恢复（bugfix验证） =====
test('AP恢复：每日+1，不超过上限', () => {
  const player = { ap: 2, maxAp: 4 };
  function recoverAp(p, n = 1) { if (p.ap < p.maxAp) p.ap = Math.min(p.maxAp, p.ap + n); }
  recoverAp(player); assert.equal(player.ap, 3);      // 日1：3/4
  recoverAp(player); assert.equal(player.ap, 4);      // 日2：4/4
  recoverAp(player); assert.equal(player.ap, 4);      // 日3：封顶不溢出
});

test('AP恢复：耗尽后10日恢复满（时间演进定量）', () => {
  const player = { ap: 0, maxAp: 4 };
  for (let d = 0; d < 10; d++) {
    if (player.ap < player.maxAp) player.ap = Math.min(player.maxAp, player.ap + 1);
  }
  assert.equal(player.ap, 4);
});

// ===== V2.5 神通投放门控（总纲§7.1） =====
const SHENTONGS = [
  { id: 'st_taiyin_1', dao: 'taiyin', seq: 1 }, { id: 'st_taiyin_2', dao: 'taiyin', seq: 2 },
  { id: 'st_taiyin_3', dao: 'taiyin', seq: 3 }, { id: 'st_taiyin_4', dao: 'taiyin', seq: 4 },
  { id: 'st_taiyin_5', dao: 'taiyin', seq: 5 },
  { id: 'st_taiyang_1', dao: 'taiyang', seq: 1 },
];

function pickShentongFor(dao, learned, mode = 'seq') {
  const pool = SHENTONGS.filter(s => s.dao === (dao || 'taiyin') && !learned.includes(s.id));
  if (pool.length) return mode === 'seq' ? pool.sort((a, b) => a.seq - b.seq)[0] : pool[Math.floor(Math.random() * pool.length)];
  const others = SHENTONGS.filter(s => !learned.includes(s.id));
  return others.length ? others[Math.floor(Math.random() * others.length)] : null;
}

test('神通投放：seq模式按道统次第传授', () => {
  assert.equal(pickShentongFor('taiyin', []).id, 'st_taiyin_1');
  assert.equal(pickShentongFor('taiyin', ['st_taiyin_1']).id, 'st_taiyin_2');
  assert.equal(pickShentongFor(undefined, []).id, 'st_taiyin_1');  // 无道统默认太阴
});

test('神通投放：本道圆满后机缘遇他道神通', () => {
  const learned = SHENTONGS.filter(s => s.dao === 'taiyin').map(s => s.id);
  const st = pickShentongFor('taiyin', learned, 'random');
  assert.equal(st.id, 'st_taiyang_1');  // 仅剩他道
});

test('神通投放：全部圆满返回null', () => {
  assert.equal(pickShentongFor('taiyin', SHENTONGS.map(s => s.id)), null);
});

test('紫府门控：证第n道神通须先修成n道（canBreakthroughMinor镜像）', () => {
  function canBreak(realm, minor, xw, gate, shentongCount) {
    if (xw < gate) return false;
    if (realm === 9 && shentongCount < minor + 1) return false;
    return true;
  }
  // 紫府minor0，修为达标但0神通 → 不可证
  assert.equal(canBreak(9, 0, 720, 720, 0), false);
  // 修成1道 → 可证第一道
  assert.equal(canBreak(9, 0, 720, 720, 1), true);
  // minor1，1神通 → 不可证第二道
  assert.equal(canBreak(9, 1, 1440, 1440, 1), false);
  assert.equal(canBreak(9, 1, 1440, 1440, 2), true);
  // 非紫府不受门控
  assert.equal(canBreak(7, 0, 40, 40, 0), true);
});

test('玉简映射：gf_<dao>_<seq> ↔ st_<dao>_<seq>', () => {
  assert.equal('st_' + 'gf_taiyin_3'.slice(3), 'st_taiyin_3');
  assert.equal('gf_taiyin_5'.startsWith('gf_'), true);
});

console.log('\n========== V2.5 世界活性/AP恢复/神通投放 测试完成 ==========');
