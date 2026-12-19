import { getFactionConfig, rollTalentOf, type FactionId } from '../data/faction-config';
import { useEventStore } from '../stores/event';
import { usePlayerStore } from '../stores/player';
import { useQuestStore } from '../stores/quest';
import { useWorldStore } from '../stores/world';
import { initNPCRuntime } from './npc_ai';
import { useTimeStore } from '../stores/time';
import { useFactionStore } from '../stores/faction';
import { useCombatStore } from '../stores/combat';

import { hasFamilyMain, type Track } from './track';

export type Opening = 'classic' | 'wangyue' | 'recap';

/** 仅供标题页新建角色。读档按已有任务恢复，不能再次触发开窍。 */
export function startNewGame(name: string, faction: FactionId, track: Track, mode: Opening = 'classic') {
  const cfg = getFactionConfig(faction);
  const world = useWorldStore();
  if (!cfg?.availableIn.includes(track) || (mode !== 'classic' && !hasFamilyMain(track, faction))) return null;
  const player = usePlayerStore(), time = useTimeStore();
  time.pause();
  time.$reset();
  player.$reset();
  useEventStore().hydrateRuntime();
  useCombatStore().$reset();
  useFactionStore().$reset();
  world.$reset();
  world.setTrack(track);
  const npcRuntimes = initNPCRuntime(true);
  if (mode !== 'classic') {
    player.name = name;
    player.birth = '望月李氏旁支';
    player.talent = rollTalentOf(cfg);
    player.lingshi = player.yuehua = 0;
    player.autoCultivateOn = false;
    player.wangyue = { version: 1, node: 'M01', recap: mode === 'recap' };
    player.addLog('十三岁，随族中人到眉尺河边帮忙。', 'main');
    world.currentScene = cfg.location;
    world.currentSubScene = 'luweidang';
    useQuestStore().init();
    return { npcRuntimes, intro: '望月初修 · 眉尺河' };
  }
  player.initPlayer(name, faction, rollTalentOf(cfg), 2);
  world.currentScene = cfg.location;
  world.currentSubScene = null;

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
