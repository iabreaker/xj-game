/**
 * npc_event_map.ts — NPC 私有事件登记表（V3.14 · NPC-38）
 *
 * 背景：`NPC.events` 在 11 张卡上配了 **20 个唯一 id**，全库零消费——是纯死数据
 * （分析报告维度一发现 2）。本表把这些 id **归并进三个既有通道，不新增任何系统**：
 *
 *   teach_*  → 对话「请教」通道（GDD-10 §4.4：关系 ≥61）：传授术法/功法/心得
 *   trade_*  → 商路（`NPC.shopId`，V3.10 已建）与情报台词
 *   story_*  → 关键词支线（`keyword_hooks.ts`，NPC-27）与凡人动态池
 *   spar / discuss_dao → 已有实现（切磋 V3.10 / 论道 ask_dao），标 done
 *
 * 纪律：**新增 `NPC.events` 条目必须在本表登记**，否则 `check:npc` 第 [19] 段会判失败
 * （防止再走回"配而不用"的老路）。文案见 `RRdoc/NPC系统设定扩写与文案补全-V1.md` §四/§五/§六。
 */
import { getNPC } from '@/data/npcs';

export type NpcEventKind = 'teach' | 'trade' | 'intel' | 'story' | 'done';

export interface NpcEventEntry {
  kind: NpcEventKind;
  /** 一句话说明该条目最终落在哪（写明消费点，便于审计） */
  consumer: string;
  /** teach/intel 的具体台词（多条随机取一） */
  lines?: string[];
  /** story 类对应的关键词（用于关联 keyword_hooks） */
  keyword?: string;
}

/** 20 个 id 的归并结果（与设计文档 §1.4 一致） */
export const NPC_EVENT_MAP: Record<string, NpcEventEntry> = {
  // ===== 传艺（5）→ 对话「请教」通道 =====
  teach_warfa: {
    kind: 'teach', consumer: 'dialogue.ask_dao（传授·越兵战法）',
    lines: [
      '李木田把刀往地上一插：「越兵战法就八个字——结阵、不乱、听令、敢死。练熟了再谈别的。」',
      '「我随军二十年，只学明白一件事：阵里的人死了，阵没散，仗就能赢。」',
      '他叫你扎了一个时辰的马步，才说：「练武先练站得住。」',
    ],
  },
  teach_spell: {
    kind: 'teach', consumer: 'dialogue.ask_dao（传授·术法）',
    lines: [
      '「先把这一式按上三百遍。术不在多，在你抬手的时候不必想。」',
      '「你自己的灵气走哪条脉，比书上写的要紧。书上写的是别人的身子。」',
      '他只演示了一遍，收手道：「看得懂就学，看不懂再等几年。」',
    ],
  },
  teach_literacy: {
    kind: 'teach', consumer: 'dialogue.ask_dao（传授·识字）',
    lines: [
      '韩文许在沙盘上写了个「李」字：「先认自家的姓。认得字，才认得住路。」',
      '「读书不为功名。你往后看那仙家典册，字不认得，连门都进不去。」',
      '他把那半部残卷推过来：「字我一个都不认得。你认得了，讲给我听。」',
    ],
  },
  teach_survival: {
    kind: 'teach', consumer: 'dialogue.ask_dao（传授·山野常识）',
    lines: [
      '顾老指了指坡下的草：「这种能止血，那种吃了要拉三日。记住叶子背面的纹。」',
      '「进山别走直路，走兽走过的路。它们比你会挑地方。」',
      '「下雨前蛇会出来，涨水前鱼会往上游走。山里的东西，比人先知道。」',
    ],
  },
  teach_yuanqing: {
    kind: 'teach', consumer: 'dialogue.ask_dao（传授·《元清御雨诀》）',
    lines: [
      '司元白以指叩案，案上浮起一线水气：「御雨者，先御自己心里那点燥。」',
      '「青穗峰的雨下了三百年。你修的这个诀，是要同它讲和，不是要打赢它。」',
      '他把口诀念了一遍，只让你记头两句：「后头的，等你淋够雨自然会懂。」',
    ],
  },

  // ===== 商路/情报（6）→ NPC.shopId（V3.10 已建）+ 情报台词 =====
  trade_aid: {
    kind: 'trade', consumer: '商路（族务代购）→ dialogue.trade',
    lines: ['「族里另采一批，你跟着去，看着账，别多话。」'],
  },
  trade_herbs: { kind: 'trade', consumer: '商路 gulao_yao（顾老药摊）' },
  trade_items: { kind: 'trade', consumer: '商路 fangshi（坊市薛记）' },
  trade_faqi: { kind: 'trade', consumer: '商路 wanjia_wushi（万家互市）' },
  trade_info: {
    kind: 'intel', consumer: 'dialogue.trade（行情情报）',
    lines: [
      '「安黎县的价这三日翻了一倍，不是缺货，是有人囤。」',
      '「你要打听的不是货，是人。人比货好卖。」',
    ],
  },
  blackmarket_info: {
    kind: 'intel', consumer: 'dialogue.trade（黑市情报）',
    lines: [
      '「柜上摆的是给人看的。要真东西，你晚上再来，走西角门。」',
      '「有一批货别问来路——问了我也不会说，问了他就敢杀你。」',
    ],
  },

  // ===== 支线（6）→ keyword_hooks（NPC-27）/ 凡人池 =====
  recall_war: { kind: 'story', consumer: 'keyword_hooks（李木田·从军旧事）', keyword: '越兵战法' },
  clan_matter: { kind: 'story', consumer: 'keyword_hooks（族务）', keyword: '族长' },
  secret_mirror: { kind: 'story', consumer: 'keyword_hooks（李项平·捞镜）', keyword: '捞镜' },
  tell_xianyuan: { kind: 'story', consumer: 'keyword_hooks（韩文许·仙缘）', keyword: '仙缘' },
  village_gossip: { kind: 'story', consumer: 'event-texts.mortal（村中动态池）' },
  accept_disciple: { kind: 'story', consumer: 'quests q2_1（拜师线）+ keyword_hooks', keyword: '拜师' },

  // ===== 已有实现（2+1）=====
  spar: { kind: 'done', consumer: 'combat（切磋模式，V3.10）' },
  discuss_dao: { kind: 'done', consumer: 'dialogue.ask_dao（论道，V2.6）' },
  exchange_zhenfa: { kind: 'trade', consumer: '商路 wanjia_wushi（阵法互市）' },
};

/** 取某 NPC 的私有事件条目（按 events 顺序） */
export function npcEventsOf(npcId: string): { id: string; entry: NpcEventEntry }[] {
  const npc = getNPC(npcId);
  if (!npc?.events?.length) return [];
  return npc.events
    .map(id => ({ id, entry: NPC_EVENT_MAP[id] }))
    .filter(x => !!x.entry) as { id: string; entry: NpcEventEntry }[];
}

/** 取某 NPC 的传授台词（传授类事件随机取一），无则 null */
export function teachLineOf(npcId: string, rng: () => number = Math.random): string | null {
  const teaches = npcEventsOf(npcId).filter(e => e.entry.kind === 'teach' && e.entry.lines?.length);
  if (!teaches.length) return null;
  const pick = teaches[Math.floor(rng() * teaches.length)];
  const lines = pick.entry.lines!;
  return lines[Math.floor(rng() * lines.length)];
}

/** 取某 NPC 的情报台词（商路对话时追加），无则 null */
export function intelLineOf(npcId: string, rng: () => number = Math.random): string | null {
  const intels = npcEventsOf(npcId).filter(e => e.entry.kind === 'intel' && e.entry.lines?.length);
  if (!intels.length) return null;
  const pick = intels[Math.floor(rng() * intels.length)];
  const lines = pick.entry.lines!;
  return lines[Math.floor(rng() * lines.length)];
}

/**
 * 审计：找出 `NPC.events` 中**未登记**的 id（应为空）。
 * @param allEventIds 全库 NPC.events 去重后的 id 集合
 */
export function auditNpcEvents(allEventIds: string[]): string[] {
  return allEventIds.filter(id => !NPC_EVENT_MAP[id]);
}

/** 审计：本表里登记为 done/trade 但既无商路也无实现的条目（提示可能仍是死数据） */
export function auditOrphans(npcIdsWithEvents: string[]): string[] {
  const bad: string[] = [];
  for (const npcId of npcIdsWithEvents) {
    for (const { id, entry } of npcEventsOf(npcId)) {
      if (entry.kind === 'trade' && entry.consumer.includes('商路')) {
        const npc = getNPC(npcId);
        if (!npc?.shopId) bad.push(`${npcId}:${id}（登记为商路但 NPC 无 shopId）`);
      }
    }
  }
  return bad;
}
