import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadGame } from './lib/load-game.mjs';

const game = loadGame(`
  export { useWorldStore } from './src/stores/world';
  export { useQuestStore } from './src/stores/quest';
  export { usePlayerStore } from './src/stores/player';
  export { currentTrack } from './src/engine/track';
  export { exportSaveCode, importSaveCode, AUTO_SAVE_SLOT } from './src/engine/save';
  export { captureSnapshot, applySnapshot, saveSnapshotToSlot, continueFromSlot } from './src/engine/snapshot';
`);

function fresh(track) {
  game.setActivePinia(game.createPinia());
  const world = game.useWorldStore();
  assert.equal(world.setTrack(track), true);
  return world;
}

function assertSandboxRestored() {
  assert.equal(game.useWorldStore().track, 'B');
  assert.equal(game.currentTrack(), 'B');
  assert.equal(game.usePlayerStore().faction, 'lijia');
  const quest = game.useQuestStore();
  quest.autoAcceptMain();
  assert.deepEqual(game.usePlayerStore().questProgress, {});
  assert.equal(quest.mainLine, null);
}

test('推演李氏 XJ1 存档在剧本局中导入后，仍是自由历练', () => {
  fresh('B');
  const code = game.exportSaveCode(game.captureSnapshot());
  fresh('A');
  game.useQuestStore().autoAcceptMain();
  assert.ok('q1_1' in game.usePlayerStore().questProgress);
  assert.ok(game.applySnapshot(game.importSaveCode(code)).ok);
  assertSandboxRestored();
});

test('离线自动槽经继续游戏恢复推演轨道及运行时', async t => {
  // Node 无 IndexedDB，使用独立的内存存储走游戏的离线自动槽路径。
  const entries = new Map();
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else delete globalThis.localStorage;
  });
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    setItem: (k, v) => entries.set(k, v),
    getItem: k => entries.get(k) ?? null,
    removeItem: k => entries.delete(k),
  } });
  fresh('B');
  assert.ok(await game.saveSnapshotToSlot(game.AUTO_SAVE_SLOT));
  fresh('A');
  assert.ok((await game.continueFromSlot(game.AUTO_SAVE_SLOT)).ok);
  assertSandboxRestored();
});

test('旧式裸档、缺轨道或非法轨道的快照在推演局中恢复为剧本', () => {
  fresh('A');
  const snap = game.captureSnapshot();
  for (const raw of [snap.player, { ...snap, world: {} }, { ...snap, world: { track: '?' } }]) {
    const world = fresh('B');
    assert.ok(game.applySnapshot(raw).ok);
    assert.equal(world.track, 'A');
    assert.equal(game.currentTrack(), 'A');
  }
});

test('新建默认剧本时清除上一局推演轨道的运行时状态', () => {
  fresh('B');
  fresh('A');
  assert.equal(game.currentTrack(), 'A');
});
