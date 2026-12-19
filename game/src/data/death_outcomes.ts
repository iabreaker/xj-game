/**
 * death_outcomes.ts — 败亡结算分档（V3.12 · NPC-35）
 *
 * 设计依据（**原著词频核查**，A 级）：
 *   · 身死道消 42 次 —— 主流结局
 *   · 反噬     23 次 —— 可用于借道/越阶失败
 *   · 转世    245 次 —— 多为世界观叙述（落霞仙人十九次转世），**不得当作通用失败结局**
 *   · 夺舍     22 次 —— 属他者行为，不是"你的突破失败"
 *   · 兵解      4 次 —— **误用警示**：原著「六轮兵解铸成一道仙基」是**筑基必经流程**，不是死法
 *   · 走火入魔  2 次 —— 罕见；GDD-06 只在「闭关中断」处列为风险
 *   · 尸解      0 次 —— **不得使用**
 *
 * 故结算**按道途 × 情形分档**，而非"三种结局随机抽"：
 *   紫金道求金失败 → 身死道消（红线，不可逆）
 *   服气养性道失败 → 道行受阻为主，另有 **10%** 走火失守身死（策划裁决 2026-09-22）
 *   借闰位/跨道失败 → 反噬（跌境 + 道伤，不死）
 *   闭关被打断      → 走火入魔（低概率）
 *   高境收线        → 身死道消（限道胎以上干预）
 *   原著载明者转世  → 转世（仅 rewrite='none' 且 track='A'，如落霞仙人）
 */
import { cardMetaOf } from '@/data/npc_cards';

export type DeathOutcomeKind = 'shsdx' | 'backlash' | 'madness' | 'reclaim' | 'rebirth' | 'jinshibeng';

export interface DeathOutcome {
  kind: DeathOutcomeKind;
  /** 结果标签（纪事/结算页用） */
  label: string;
  /** 古风文案（每类 3 变体随机取一） */
  text: string;
  /** 是否身故 */
  fatal: boolean;
  /** 反噬：跌落大境数 */
  realmDrop: number;
  /** 是否留下道伤（负面标记，供后续事件消费） */
  daoScar: boolean;
}

export interface BreakthroughOutcomeInput {
  /** 紫金道（求金不成即死）/ 服气养性道（道行缓进） */
  daoPath?: 'zijin' | 'fuqi';
  /** 所求席位：正位/余位/闰位（闰位=借外道，失败易反噬） */
  goldType?: '正位' | '余位' | '闰位';
  /** 是否处于推演闭关中被外部事件打断 */
  interrupted?: boolean;
  /**
   * V3.21（T11）：本次是否「道胎晋升」。
   * 道胎失败**不死**（GDD-09 §7.5 明文：「金性崩，跌落金丹，终身止步」）——
   * 故必须在档位判定里**优先于**「高境收线（targetRealm≥11 即死）」分支，
   * 否则道胎一失败就被误判成身死，与红线相悖。
   */
  isDaotai?: boolean;
  /** 目标境界（大境 level） */
  targetRealm?: number;
  /** NPC id（用于读取人物卡的 rewrite/track，判定是否允许转世） */
  npcId?: string;
  /**
   * 本次突破是否「求金」（紫府→金丹及以上登席）。
   * 原著的死亡铁律是**求金不成即死**；普通大境/小境突破失败并不致死，只会反噬折修为。
   * 默认 true（求金语境），非求金调用必须显式传 false，否则会把普通失败误判为身陨。
   */
  isQiuJin?: boolean;
}

const TEXTS: Record<DeathOutcomeKind, string[]> = {
  shsdx: [
    '别院的灯亮了七夜，第八夜灭了。次日照旧有人去山里收殓他的尸骨。',
    '他在自己最熟悉的那条路上骤然遭劫，下界只看见一段盛极而断的命数。',
    '闭关那日的茶还温着，门却再没开过。',
  ],
  backlash: [
    '借来的道终究要还。他吐出一口黑血，境界自紫府跌落，经脉里留着一段再压不下去的道伤。',
    '金性未成，反噬先至。他的仙基上多了一道裂，从此每逢阴天便疼。',
    '那道不属于他的气机散了。他活下来了——只是从此少了几境，也少了几分胆气。',
  ],
  madness: [
    '有人在关外喊了一声他的名字。气机一散，六轮俱乱，从此村里多了个讲不清话的人。',
    '他出关时谁都认不出：眼是红的，话是碎的，见光便躲。',
    '关没破，人先乱了。同门把他锁在偏院，每日送一碗饭。',
  ],
  reclaim: [
    '有人只抽去一根线。他在自己走了半生的路上骤然遭劫，身死道消。',
    '天上没有雷，也没有人。他的命数忽然断了，像谁在簿上轻轻划了一笔。',
    '那一日晴得很好。他走着走着，便没了。',
  ],
  rebirth: [
    '这一世死去的那具躯壳，只是下一次转世的柴。',
    '肉身入土，一线真灵往北去了——那里有他要等的时机。',
  ],
  // V3.21（T11）：道胎失败——不死，但一生只有一次
  jinshibeng: [
    '金性在最后一刻崩了。他睁开眼时还是金丹，可那道通往道胎的门，从此对他关死了。',
    '差一点点。他听见过门后的声音，然后一切都散了——人还活着，路没了。',
    '他吐出一口金气，颜色已经不对了。此身仍在，此生已止。',
  ],
};

/** 服气养性道突破失败的身死概率（策划裁决 2026-09-22：10%） */
export const FUQI_FATAL_RATE = 0.10;

/** 是否允许「转世」结局：仅原著载明者（rewrite='none' 且 track='A'） */
function allowsRebirth(npcId?: string): boolean {
  if (!npcId) return false;
  const meta = cardMetaOf(npcId);
  return meta.rewrite === 'none' && meta.track === 'A';
}

function pick(list: string[], seed: number): string {
  return list[Math.abs(seed) % list.length];
}

/**
 * 结算一次突破失败。
 * @param input 语境（道途/席位/是否被打断/目标境界/NPC）
 * @param roll 随机数（0-1，可注入以便测试）
 */
export function resolveBreakthroughOutcome(
  input: BreakthroughOutcomeInput,
  roll: number = Math.random(),
): DeathOutcome {
  const { daoPath = 'zijin', goldType, interrupted, targetRealm = 10, npcId, isQiuJin = true, isDaotai = false } = input;
  const seed = Math.floor(roll * 1e6) + targetRealm + (npcId?.length || 0);

  // ⓪ 道胎晋升失败（V3.21 T11）：**优先于一切致死档**。
  //    依据 GDD-09 §7.5：道胎失败是「金性崩，跌落金丹，终身止步」——**不死**。
  //    若放在 ① 之后，`targetRealm>=11 && roll>=0.98` 会把道胎失败误判为「命数被收」而身死。
  if (isDaotai) {
    return { kind: 'jinshibeng', label: '金性崩', text: pick(TEXTS.jinshibeng, seed), fatal: false, realmDrop: 0, daoScar: true };
  }

  // ① 高境收线（最优先：道胎以上干预，命数被抽，无解）
  if (roll >= 0.98 && targetRealm >= 11) {
    return { kind: 'reclaim', label: '命数被收', text: pick(TEXTS.reclaim, seed), fatal: true, realmDrop: 0, daoScar: false };
  }

  // ② 转世：仅原著载明者（落霞仙人一类），且必须是 hard-coded 生死
  if (targetRealm >= 10 && allowsRebirth(npcId) && roll >= 0.9) {
    return { kind: 'rebirth', label: '转世', text: pick(TEXTS.rebirth, seed), fatal: true, realmDrop: 0, daoScar: false };
  }

  // ③ 闭关被打断 → 走火入魔（低概率；NPC 侧暂无此状态源，主要由玩家侧调用）
  if (interrupted && roll < 0.18) {
    return { kind: 'madness', label: '走火入魔', text: pick(TEXTS.madness, seed), fatal: false, realmDrop: 0, daoScar: true };
  }

  // ④ 借闰位 / 跨道求金失败 → 反噬（跌境不死，留道伤）
  if (goldType === '闰位') {
    return { kind: 'backlash', label: '反噬', text: pick(TEXTS.backlash, seed), fatal: false, realmDrop: 1, daoScar: true };
  }

  // ⑤ 服气养性道：道行缓进，失败**多数不致死**，但仍有 10% 走火失守（策划裁决 2026-09-22）
  //    依据：原著中走火入魔罕见（全文 2 次），故概率压低而非归零；余者只落道行。
  if (daoPath === 'fuqi') {
    if (roll < FUQI_FATAL_RATE) {
      return { kind: 'shsdx', label: '道行失守', text: pick(TEXTS.shsdx, seed), fatal: true, realmDrop: 0, daoScar: false };
    }
    return { kind: 'backlash', label: '道行受阻', text: pick(TEXTS.backlash, seed), fatal: false, realmDrop: 0, daoScar: false };
  }

  // ⑥ 非求金突破（小境/普通大境）：原著只把「求金不成」定为死律，其余失败只折修为
  if (!isQiuJin) {
    return { kind: 'backlash', label: '修为反噬', text: pick(TEXTS.backlash, seed), fatal: false, realmDrop: 0, daoScar: false };
  }

  // ⑦ 紫金道求金不成即死 —— 红线（原著口径，不可改）
  return { kind: 'shsdx', label: '身死道消', text: pick(TEXTS.shsdx, seed), fatal: true, realmDrop: 0, daoScar: false };
}
