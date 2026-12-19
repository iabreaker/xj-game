// 仅验证《望月初修》草案的算术与可达性。无网络、存档或游戏依赖。
// 用法：node V0.4/check-paths.mjs
import assert from 'node:assert/strict';

const gates = [30, 60, 90, 120, 150, 180];
const dateOf = t => '第' + (8 + Math.floor(t / 4)) + '年' + '春夏秋冬'[t % 4];
const invite = (10 - 8) * 4;
const harvest = invite + 20;
const letter = (20 - 8) * 4;

function train(talent, takePill) {
  let tier = 0, progress = 0, season = 0, steps = 0, pill = false, jade;
  const milestones = new Map();
  const step = x => {
    progress += x;
    if (progress >= gates[tier]) {
      progress = 0;
      tier++;
      if (tier === 4) jade = season;
    }
  };
  while (tier < gates.length) {
    assert.ok(++season < 60);
    // 最早第10年春，演示领丹后立即服用，先于当季修炼。
    if (season === invite && takePill) {
      step(Math.floor(gates[tier] * 0.3));
      pill = true;
    }
    for (let i = 0; i < 4 && tier < gates.length; i++) {
      step(6 + Math.max(0, Math.min(2, talent - 2)));
      steps++;
    }
    milestones.set(season, [tier, progress, steps]);
  }
  assert.ok(jade && jade < season);
  assert.equal(pill, takePill);
  return { jade, ready: season, steps, ap: (4 - steps % 4) % 4, milestones };
}

const paths = {
  sky: { title: '天元托购', cost: 30, tier: 2 },
  river: { title: '江河托购', cost: 50, tier: 3 },
  gather: { title: '江河自采', cost: 0, tier: 3 }
};
function run(build, route, failsOnce = false) {
  const { talent, pill, trade, escort, fruit, armor, ledger, help } = build;
  const { cost, tier } = paths[route];
  const practice = train(talent, pill);
  let t = practice.ready;
  let cash = 4 + 8 + 8 + 10 + Number(trade) * 10 - Number(armor) * 5;
  if (escort) { t += 2; cash += 10; }
  if (fruit) {
    t = Math.max(t, harvest);
    // 非守山者未设隐藏山道，需要交接，有余力或已经过了其他季则可立即做。
    if (trade && help !== 'fruit' && !practice.ap && t === practice.ready) t++;
    cash += 10;
  }
  if (route === 'sky' && cash < 30) { t += ledger ? 2 : 4; cash += 5; }
  if (route !== 'sky') t = Math.max(t, letter);
  if (cash < cost) return null;
  const start = t;
  if (route === 'gather') {
    // 等到传法时至少已恢复一季行动力。
    if (help !== 'boat') t++;
    const collected = quarters => Math.floor(quarters / 2);
    assert.equal(collected(19), 9);
    t += 20;
    assert.equal(collected(20), 10);
  } else {
    t++;
    cash -= cost;
  }
  t += failsOnce ? 8 : 4;
  return { start, t, cash, percent: 50 + 5 * (tier + talent) };
}

const bool = [false, true];
const builds = [];
for (const talent of [2, 3, 4])
for (const pill of bool)
for (const trade of bool)
for (const escort of bool)
for (const fruit of bool)
for (const armor of bool)
for (const ledger of bool)
for (const help of pill ? ['none'] : (fruit ? ['none','fruit','boat'] : ['none','boat'])) {
  builds.push({talent,pill,trade,escort,fruit,armor,ledger,help});
}
assert.equal(train(2, false).steps, 105);
assert.equal(train(2, false).ready, 27);
assert.equal(train(2, false).jade, 13);
// 与《实施与验收》中的同档分支表逐行对照。
const example = { talent:2, pill:false, trade:false, escort:false, fruit:false, armor:false, ledger:false, help:'none' };
const sample = train(2, false);
for (const [q, when, state] of [
  [8,'第10年春',[3,12,32]], [13,'第11年夏',[4,12,52]],
  [19,'第12年冬',[5,6,76]], [27,'第14年冬',[6,0,105]]
]) {
  assert.equal(dateOf(q), when);
  assert.deepEqual(sample.milestones.get(q), state);
}
assert.equal(sample.ap,3);
assert.deepEqual(run(example,'sky'),{start:27,t:32,cash:0,percent:70});
assert.equal(run(example,'river'),null);
assert.deepEqual(run({...example,help:'boat'},'gather'),{start:48,t:72,cash:30,percent:75});
for (const b of builds) {
  assert.ok(run(b,'sky') && run(b,'gather'), '基本路线断开');
  assert.equal(!!run(b,'river'), 30+10*(+b.trade + +b.escort + +b.fruit)-5*b.armor >= 50);
}
console.log('选择组合 ' + builds.length + ' 组。下表为不额外等待、首试成功的边界，非玩家行为概率。');
for (const [key, path] of Object.entries(paths)) {
  const rows = [];
  for (const build of builds) {
    const r = run(build,key);
    if (!r) continue;
    const retry = run(build,key,true);
    assert.ok(r.cash >= 0 && r.cash <= 60 && r.percent >= 70 && r.percent <= 85);
    assert.equal(retry.cash, r.cash);
    assert.equal(retry.t, r.t + 4);
    if (key !== 'sky') assert.ok(r.start >= letter);
    rows.push(r);
  }
  const dates = rows.map(r => r.t);
  assert.ok(dates.length);
  console.log(path.title + ' 可行 ' + dates.length + ' 组，' +
    dateOf(Math.min(...dates)) + ' 至 ' + dateOf(Math.max(...dates)));
}

function fight(arrows, rock, actions) {
  let hp = 80, mp = 50, snake = 60, taunt = 0, cd = 0, safe = true;
  let led = false, cliff = false, turns = 0;
  for (const a of actions) {
    assert.ok(hp > 0 && snake > 0);
    turns++;
    if (a === '偏首' || a === '击颚') {
      assert.ok(!cd && mp >= 15);
      cd = 2;
      mp -= 15;
    }
    if (turns === 1) {
      assert.ok(['偏首','掩护','抢攻'].includes(a));
      if (a === '掩护') hp -= 10;
      else snake -= 4;
      safe = a !== '抢攻';
    } else if (!led) {
      if (a === '齐射') {
        assert.ok(arrows);
        snake -= 10;
        led = true;
      } else {
        assert.equal(a, '贴身');
        hp -= 12;
        snake -= 3;
        led = ++taunt === 2;
      }
      cliff = led;
    } else {
      if (a === '落石') { assert.ok(rock && cliff); snake = 0; }
      else {
        assert.ok(['击颚','合击'].includes(a));
        snake -= a === '击颚' ? 32 : 16;
        if (snake > 0) hp -= 16;
      }
      cliff = false;
    }
    cd = Math.max(0,cd-1);
  }
  return [turns, Math.max(0,hp), mp, Math.max(0,snake), safe];
}

const scenes = [
  [true, true, '偏首 齐射 落石', [3,80,35,0,true]],
  [true, false, '掩护 齐射 击颚 合击 击颚', [5,38,20,0,true]],
  [false, false, '偏首 贴身 贴身 击颚 合击 击颚', [6,24,5,0,true]],
  [false, false, '掩护 贴身 贴身 合击 合击 合击', [6,0,50,6,true]],
  [false, true, '抢攻 贴身 贴身 落石', [4,56,50,0,false]]
];
for (const [arrows, rock, seq, expected] of scenes) {
  const actual = fight(arrows,rock,seq.split(' '));
  assert.deepEqual(actual,expected,seq);
  console.log('长虫战 ' + seq + ' → 生机 ' + actual[1] + ' / 法力 ' + actual[2] + ' / 敌余 ' + actual[3]);
}
assert.throws(() => fight(true,true,'偏首 齐射 击颚 落石'.split(' ')));
assert.throws(() => fight(false,true,['偏首','齐射']));
console.log('路径、费用、重试与战斗示例断言通过。');
