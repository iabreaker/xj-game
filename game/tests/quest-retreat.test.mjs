import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadGame } from './lib/load-game.mjs';

const game = loadGame(`
  export { usePlayerStore } from './src/stores/player';
  export { useQuestStore } from './src/stores/quest';
  export { useWorldStore } from './src/stores/world';
  export { captureSnapshot, applySnapshot } from './src/engine/snapshot';
  export { exportSaveCode, importSaveCode } from './src/engine/save';
  export { setTrackRuntime } from './src/engine/track';
`);

function fixture() {
  game.setActivePinia(game.createPinia());
  game.setTrackRuntime('A');
  const p = game.usePlayerStore(), q = game.useQuestStore(), w = game.useWorldStore();
  q.init();
  p.initPlayer('读档试修', 'lijia', 2, 2);
  p.openLingQiao();
  p.lingshi = 100;
  p.minor = 5;
  p.xw = 180;
  p.completedQuests = ['q1_1', 'q1_2', 'q1_3', 'q1_5', 'q2_1'];
  q.autoAcceptMain();
  assert.equal(p.questProgress.q3_1, 1);
  return { p, q, w };
}

// 同一个 Pinia 实例中换档，覆盖可选字段被 JSON 省略后的状态清理。
function load(code) {
  const result = game.applySnapshot(game.importSaveCode(code));
  assert.ok(result.ok, result.msg);
  return result;
}

test('Q04 采气前后两份 XJ1 存档分别恢复计划与已结算结果，切换后不重领奖励', () => {
  const { p, q, w } = fixture();
  const { yuehua, daoxing } = p;
  assert.ok(q.resolveStepChoice('q3_1', 'at_home'));
  const planned = game.exportSaveCode(game.captureSnapshot());
  p.caiqiPlan = undefined;
  w.currentScene = 'dali_shan_foot';
  load(planned);
  assert.equal(p.caiqiPlan, 'at_home');
  assert.equal(w.currentScene, 'wangyue_home');
  assert.equal(p.questProgress.q3_1, 1);
  assert.equal(p.lingshi, 100);
  assert.equal(p.yuehua, yuehua);
  assert.ok(p.doCaiqi());
  const settled = game.exportSaveCode(game.captureSnapshot());

  load(planned);
  assert.equal(p.caiqi, false);
  assert.equal(p.caiqiPlan, 'at_home');
  assert.equal(p.worldFlags.caiqi_home, undefined);
  load(settled);
  assert.equal(p.caiqi, true);
  assert.equal(p.caiqiPlan, undefined);
  assert.equal(p.worldFlags.caiqi_home, true);
  assert.equal(q.needsCaiqiRepair, false);
  assert.equal(p.doCaiqi(), false);
  q.notify('caiqi');
  assert.equal(p.questProgress.q3_1, 2);
  assert.equal(p.lingshi, 55);
  assert.equal(p.yuehua, yuehua + 20);
  assert.equal(p.daoxing, daoxing + 4);
});

test('Q04 旧裸档已获地点效果但未采气，清空别档计划与消耗状态，补采只收费一次', () => {
  const { p, q } = fixture();
  const legacy = game.captureSnapshot().player;
  legacy.questProgress.q3_1 = 2;
  legacy.worldFlags.caiqi_home = true;
  legacy.yuehua += 20;
  legacy.daoxing += 4;
  delete legacy.caiqiPlan;
  delete legacy.caiqi;
  delete legacy.suiyuanUsed;
  const code = game.exportSaveCode(legacy);
  assert.ok(q.resolveStepChoice('q3_1', 'at_home'));
  assert.ok(load(code).legacy);
  assert.equal(p.caiqiPlan, undefined);
  p.caiqi = true;
  p.suiyuanUsed = true;
  load(code);
  assert.equal(p.caiqi, false);
  assert.equal(p.suiyuanUsed, false);
  assert.equal(q.needsCaiqiRepair, true);
  assert.equal(q.resolveStepChoice('q3_1', 'at_home'), false);
  assert.ok(p.doCaiqi());
  assert.equal(q.needsCaiqiRepair, false);
  assert.equal(p.doCaiqi(), false);
  q.notify('caiqi');
  assert.equal(p.questProgress.q3_1, 2);
  assert.equal(p.worldFlags.caiqi_home, true);
  assert.equal(p.yuehua, legacy.yuehua);
  assert.equal(p.daoxing, legacy.daoxing);
  assert.equal(p.lingshi, legacy.lingshi - 45);
});

for (const [track, faction] of [['B', 'lijia'], ['A', 'qingchi']]) {
  test('Q05 旧档已有主线可继续，完成后不再接取家族任务 · ' + track + '/' + faction, () => {
    const { p, q, w } = fixture();
    const old = game.captureSnapshot();
    old.saveVersion = '0.3.32';
    old.world.track = track;
    old.player.faction = faction;
    old.player.completedQuests = [];
    old.player.questProgress = { q1_1: 2 };
    load(game.exportSaveCode(old));
    assert.equal(w.track, track);
    assert.equal(p.faction, faction);
    assert.equal(q.mainLine?.quest.id, 'q1_1');
    assert.equal(q.mainLine.stepIdx, 2);
    q.notify('cultivate');
    q.autoAcceptMain();
    q.notify('breakthrough');
    assert.deepEqual(p.completedQuests, ['q1_1']);
    assert.deepEqual(p.questProgress, {});
    assert.equal(q.mainLine, null);
    assert.equal(p.yuehua, old.player.yuehua + 20);
  });
}
