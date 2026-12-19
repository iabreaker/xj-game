import { getFactionConfig, rollTalentOf, type FactionId } from '../data/faction-config';
import { useEventStore } from '../stores/event';
import { usePlayerStore } from '../stores/player';
import { useQuestStore } from '../stores/quest';
import { useWorldStore } from '../stores/world';
import { initNPCRuntime } from './npc_ai';
import { hasFamilyMain, type Track } from './track';

/** 仅供标题页新建角色。读档按已有任务恢复，不能再次触发开窍。 */
export function startNewGame(name: string, faction: FactionId, track: Track) {
  const cfg = getFactionConfig(faction);
  const world = useWorldStore();
  if (!cfg?.availableIn.includes(track) || !world.setTrack(track)) return null;

  const player = usePlayerStore();
  player.initPlayer(name, faction, rollTalentOf(cfg), 2);
  world.currentScene = cfg.location;
  world.currentSubScene = null;
  const npcRuntimes = initNPCRuntime();

  const quest = useQuestStore();
  quest.init();
  quest.autoAcceptMain();

  // m1 的结算负责所有出身的开窍。同步加入事件流，避免延时回调覆盖刚读入的存档。
  const family = hasFamilyMain(track, faction);
  const scene = world.scene?.name ?? cfg.name;
  useEventStore().fireEvent({
    id: 'm1',
    type: family ? 'main' : 'cultivate',
    title: family ? '灵窍开启' : '自由历练 · 灵窍开启',
    desc: family
      ? '灵窍开启，你踏上了修仙之路。玄鉴为镜，你为镜中人。'
      : `你在${scene}踏上仙途。可去「场景」探访当地，或在「修炼」中研习${cfg.daoCn}功法。`,
    severity: 'good', autoResolve: false,
    options: [{ id: 'ok', text: '踏入仙途', consequence: '开始修炼之路' }],
  });
  return { npcRuntimes, intro: family ? cfg.intro[0] : `自由历练 · ${scene}` };
}
