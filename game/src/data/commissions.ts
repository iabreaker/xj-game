/**
 * commissions.ts — NPC 委托模板 T1/T3/T5（V3.16 · NPC-31）
 *
 * 问题（分析报告 P2-3）：NPC 只会**当任务目标**（"去跟薛掌柜说话""去杀蛇蟒"），
 * 从不会**发布任务**。玩家与 NPC 的关系里缺了"他请你帮个忙"这一层。
 *
 * 设计（任务清单 §六 NPC-31 的"最小骨架"）：
 *   · **T1 采集**：去某处取某物 N 件（复用 `gather:<itemId>:<count>` 条件步骤）
 *   · **T3 讨伐**：除掉某害（复用既有的 `enter_scene` + `combat` 步骤与任务落位）
 *   · **T5 人情债**：不是任务，而是**关系账本**——你替他办过事，他记你一份情，
 *     求金前可兑现一次灵宝（一次性，用后作废）。
 *
 * 严格复用既有任务系统：委托生成的是标准 `Quest` 对象，只是**运行时注册**（不进静态表），
 * 由 `data/quests.ts` 的 `registerDynamicQuest()` 收进 `getQuest()` 的查询口径。
 */
import type { Quest, QuestStep } from './quests';

export type CommissionKind = 'T1' | 'T3' | 'T5';

/** T1 采集 / T3 讨伐的**变体**（同一模板下的不同差事，避免每次都是"采三株灵草"） */
export interface CommissionVariant {
  /** 步骤目标：T1 = 物品 id；T3 = 敌人 NPC id */
  target: string;
  /** T1 需要的数量 */
  count?: number;
  name: string;
  desc: string;
  /** T3 的讨伐地点（缺省用敌人巢穴） */
  scene?: string;
}

export const COMMISSION_VARIANTS: Record<'T1' | 'T3', CommissionVariant[]> = {
  T1: [
    { target: 'lingcao', count: 3, name: '采灵草', desc: '山脚灵草三株，宗门丹房等着用。' },
    { target: 'yueyushi', count: 2, name: '拾月玉石', desc: '望月湖两块月玉石，炼器要用。' },
    { target: 'shougu', count: 2, name: '取兽骨', desc: '后山两根兽骨，入药正好。' },
  ],
  T3: [
    { target: 'snake_demon', name: '除蛇蟒', desc: '后山蛇蟒为患，采药人不敢近。', scene: 'houshan' },
    { target: 'bandit', name: '清劫修', desc: '古黎道劫修劫掠商旅，断了商路。', scene: 'anli_county' },
    { target: 'tiger_demon', name: '驱虎妖', desc: '大黎山虎妖出没，伤了猎户。', scene: 'houshan' },
  ],
};

/** 委托门槛：友善（61）起肯托事；人情债要亲密（81）才认。 */
export const COMMISSION_MIN_REL = 61;
export const FAVOR_MIN_REL = 81;

/** 每季发布概率（单个 NPC）与冷却年数——四季 × 0.25 / 3 年冷却 ≈ 三年一桩 */
export const COMMISSION_SEASON_CHANCE = 0.25;
export const COMMISSION_COOLDOWN_YEARS = 3;
/** 同时挂着的未接委托上限（防止面板被刷满） */
export const MAX_PENDING_OFFERS = 3;

/** 人情账本兑现的灵宝（原著宝库流通法器，fq4 系） */
export const FAVOR_REWARD_ITEMS = ['fq4_1', 'fq4_3', 'fq4_4'];

/** 委托 id 前缀：`cm_<npcId>_<year>`（quest.ts 据此识别"这是委托，不是静态任务"） */
export const COMMISSION_ID_PREFIX = 'cm_';

export interface CommissionOffer {
  npcId: string;
  kind: CommissionKind;
  target: string;
  count?: number;
  name: string;
  desc: string;
  year: number;
  season: number;
}

/** 委托任务的 id（同时是"发布者"信息的载体：`cm_<npcId>_<year>`） */
export function commissionQuestId(npcId: string, year: number): string {
  return `${COMMISSION_ID_PREFIX}${npcId}_${year}`;
}

/** 从委托任务 id 反查发布者 */
export function issuerOfCommission(questId: string): string | undefined {
  if (!questId.startsWith(COMMISSION_ID_PREFIX)) return undefined;
  const rest = questId.slice(COMMISSION_ID_PREFIX.length);
  const cut = rest.lastIndexOf('_');
  return cut > 0 ? rest.slice(0, cut) : undefined;
}

/**
 * 把委托模板实例化为标准 `Quest`。
 * @param importance 作为奖励系数（T3 比 T1 重）
 */
export function buildCommissionQuest(offer: CommissionOffer, npcName: string): Quest {
  const steps: QuestStep[] = [];
  if (offer.kind === 'T1') {
    steps.push({
      id: 's1',
      desc: `${offer.desc}（需 ${offer.count} 件）`,
      action: 'gather',
      target: `${offer.target}:${offer.count}`,
    });
  } else {
    if (offer.desc) steps.push({ id: 's0', desc: offer.desc, action: 'enter_scene', target: offerScene(offer) });
    steps.push({ id: 's1', desc: `了结此事：${offer.name}`, action: 'combat', target: offer.target });
  }
  const heavy = offer.kind === 'T3';
  return {
    id: commissionQuestId(offer.npcId, offer.year),
    name: `${npcName}所托·${offer.name}`,
    type: 'side',
    chapter: 0,
    desc: offer.desc,
    steps,
    rewards: heavy ? { lingshi: 45, reputation: 8 } : { lingshi: 25, reputation: 4 },
    issuer: offer.npcId,
  };
}

/** T3 的讨伐地点：变体指定优先，其次敌人巢穴，最后回落山脚 */
function offerScene(offer: CommissionOffer): string {
  const v = COMMISSION_VARIANTS.T3.find(x => x.target === offer.target);
  return v?.scene || 'dali_shan_foot';
}
