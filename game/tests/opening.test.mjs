import test from 'node:test';
import assert from 'node:assert/strict';
import { loadGame } from './lib/load-game.mjs';

const game = loadGame(`
  export { startNewGame } from './src/engine/new_game';
  export { currentTrack } from './src/engine/track';
  export { getNPCRuntimes } from './src/engine/npc_ai';
  export { templatesForTrack } from './src/data/faction-config';
  export { usePlayerStore } from './src/stores/player';
  export { useEventStore, needsModalInterrupt } from './src/stores/event';
  export { useQuestStore } from './src/stores/quest';
  export { useWorldStore } from './src/stores/world';
`);

// 与标题页共用完整开局入口。只调用 autoAcceptMain 会漏掉 App 曾经硬接 q1_1 的问题。
for (const track of ['A', 'B']) {
  for (const cfg of game.templatesForTrack(track)) {
    const family = track === 'A' && cfg.id === 'lijia';
    test(`${track} · ${cfg.name}：${family ? '家族主线' : '自由历练'}，确认开窍并保留本门功法`, () => {
      game.setActivePinia(game.createPinia());
      const opening = game.startNewGame('新修士', cfg.id, track);
      assert.ok(opening);
      const player = game.usePlayerStore();
      const world = game.useWorldStore();
      const event = game.useEventStore();
      const quest = game.useQuestStore();

      assert.equal(game.currentTrack(), track);
      assert.equal(world.track, track);
      assert.equal(player.faction, cfg.id);
      assert.equal(player.location, cfg.location);
      assert.equal(world.currentScene, cfg.location);
      assert.equal(world.currentSubScene, null);
      assert.ok(world.scene);
      assert.equal(opening.npcRuntimes, game.getNPCRuntimes());

      const first = event.pendingEvent;
      assert.equal(first?.id, 'm1');
      assert.equal(event.eventLog.length, 1);
      assert.equal(game.needsModalInterrupt(first), false, '开场在首屏事件流内确认');
      assert.equal(first.options[0].id, 'ok');
      assert.equal(first.type, family ? 'main' : 'cultivate');
      if (family) {
        assert.equal(quest.mainLine?.quest.id, 'q1_1');
        assert.equal(quest.mainLine.stepIdx, 0);
        assert.match(first.desc, /玄鉴/);
      } else {
        assert.match(first.title, /自由历练/);
        assert.ok(first.desc.includes(world.scene.name));
        assert.doesNotMatch(opening.intro + first.desc, /祠堂|玄鉴为镜/);
        assert.equal(player.log.some(line => line.text.includes('唤入祠堂密室')), false);
        assert.equal(quest.mainLine, null);
        assert.equal(quest.accept('q1_1'), false);
      }
      assert.equal(player.realm, 0);
      event.resolveEvent(first, first.options[0].id);
      assert.equal(event.pendingEvent, null);
      assert.equal(player.realm, 1);
      assert.equal(player.zhong, cfg.id === 'lijia');
      assert.equal(player.gongfa, cfg.mainGongfa);
      assert.equal(player.dao, cfg.dao);
      assert.ok(cfg.gongfa.every(id => player.gongfaLearned.includes(id)));
      quest.autoAcceptMain();
      assert.deepEqual(Object.keys(player.questProgress), family ? ['q1_1'] : []);
    });
  }
}

test('原著轨道拒绝仅推演可用的出身，角色和事件没有被初始化', () => {
  game.setActivePinia(game.createPinia());
  const player = game.usePlayerStore();
  const initial = player.name;
  assert.equal(game.startNewGame('散人', 'sanxiu', 'A'), null);
  assert.equal(player.name, initial);
  assert.equal(game.useEventStore().pendingEvent, null);
  assert.deepEqual(Object.keys(player.questProgress), []);
});
