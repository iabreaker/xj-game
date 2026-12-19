/**
 * data/ui_unlock.ts — 界面解锁表（V3.23 · 阶段 B · 用户意见 1.8）
 *
 * 【要解决的问题】
 * 旧实现：底栏 9 个页签从第 1 年起**全部可用** —— 胎息期玩家一进游戏就能打开
 * 「地图」（72 个节点）与「态势」（59 势力 / 177 位天下人物），信息过载且无从下手。
 * 用户意见 1.8：「部分支线、场景、界面随等级提升、时间演进开放，初始页面一定要简单」。
 *
 * 【口径】
 *   · 解锁门槛只看**大境**（`player.realm`），与场景的 `realmReq` 同轴；
 *   · 未解锁的页签**显示为灰态 + 给出解锁条件，而不是直接隐藏** ——
 *     隐藏会让玩家不知道"后面还有内容"（报告 §3.9 的判定）。
 *   · **开局必须可达的页签**（否则主线走不通）：事件流 / 场景 / 角色 / 修炼 / 任务。
 *     特别注意 q1_1 第一步是 `enter_scene: citang`、q1_3 是 `houshan`
 *     ⇒ **「场景」不可延后解锁**（这是本表最容易写错的一格）。
 *
 * 【纪律】本表是页签可见性的**唯一事实源**：`BottomNav` 由它渲染，`App.vue` 由它守门。
 * 新增页签必须同时登记在此，否则门禁 [23] 会报「BottomNav 里出现了未登记的页签」。
 */
export interface TabUnlock {
  /** 与 `App.vue` 的 `currentView` case 同名 */
  tab: string;
  icon: string;
  label: string;
  /** 解锁所需大境（0 = 开局即可；沿用非连续境界枚举数值） */
  realmMin: number;
  /** 未解锁时的提示（「看得见的门」文案）；0 门槛者留空 */
  hint: string;
}

export const TAB_UNLOCKS: TabUnlock[] = [
  // —— 开局即有（5 项：主线与基本循环所需，缺一即卡关）——
  { tab: 'stream', icon: '📜', label: '事件', realmMin: 0, hint: '' },
  { tab: 'scene', icon: '🏯', label: '场景', realmMin: 0, hint: '' },
  { tab: 'character', icon: '👤', label: '角色', realmMin: 0, hint: '' },
  { tab: 'cultivation', icon: '🧘', label: '修炼', realmMin: 0, hint: '' },
  { tab: 'quest', icon: '🗓️', label: '任务', realmMin: 0, hint: '' },
  // —— 随后逐境打开（把"信息过载"的两页推迟到玩家看得懂的时候）——
  { tab: 'inventory', icon: '🎒', label: '背包', realmMin: 7, hint: '练气后气脉开阔，方可从容整理囊中之物' },
  { tab: 'map', icon: '🗺️', label: '地图', realmMin: 8, hint: '筑基后神识可及百里，方能览天下舆图' },
  { tab: 'log', icon: '🪞', label: '纪事', realmMin: 8, hint: '筑基后心境渐定，可回查百年所历之事' },
  { tab: 'faction', icon: '🌏', label: '态势', realmMin: 9, hint: '紫府后神游太虚，方有资格观天下态势' },
];

/**
 * 该页签在指定境界是否已解锁。
 * **未登记的页签一律视为可用**（如 `mirror` 玄鉴铜镜、`history` 兜底页）——
 * 本表只负责"明确推迟"的那几个，不承担白名单职责（否则新增页签会静默变成进不去）。
 */
export function isTabUnlocked(tab: string, realm: number): boolean {
  const t = TAB_UNLOCKS.find(x => x.tab === tab);
  if (!t) return true;
  return realm >= t.realmMin;
}

/** 未解锁提示（已解锁或未登记返回空串） */
export function lockedHintOf(tab: string): string {
  return TAB_UNLOCKS.find(x => x.tab === tab)?.hint || '';
}

/** 某境界下可见（已解锁）的页签清单 */
export function unlockedTabsAt(realm: number): TabUnlock[] {
  return TAB_UNLOCKS.filter(t => realm >= t.realmMin);
}
