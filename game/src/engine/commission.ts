/**
 * commission.ts — NPC 委托引擎 T1/T3/T5（V3.16 · NPC-31）
 *
 * 起手问题：玩家与 NPC 的关系里只有"求人办事"（请教/赠礼/切磋），没有"他请你帮忙"。
 *
 * 三段式：
 *   · **发布**：每季在"与玩家有好感基础的角色"里掷一次（门槛 61 = 友善，三年冷却，同时至多 3 桩）；
 *   · **接取**：走对话（「【委托】…」选项）→ 注册动态任务 → 进任务列表，之后由既有任务系统推进；
 *   · **兑现**：完成后给发布者加好感（复用 `relationship.completeFavor`）并记**人情账本**；
 *     亲密者（81+）的那份人情可在求金前**一次性**兑换灵宝（用后作废，防反复白嫖）。
 *
 * 性能纪律：每季只在 `player.npcRelations` 的键上跑（那是"真正打过交道的人"），
 * 不是全部 34 位 NPC——季频调用，必须便宜（见 `rollSeasonalCommissions`）。
 */
import { usePlayerStore } from '@/stores/player';
import { getNPC } from '@/data/npcs';
import {
  COMMISSION_VARIANTS, COMMISSION_MIN_REL, FAVOR_MIN_REL,
  COMMISSION_SEASON_CHANCE, COMMISSION_COOLDOWN_YEARS, MAX_PENDING_OFFERS,
  FAVOR_REWARD_ITEMS, commissionQuestId, issuerOfCommission, buildCommissionQuest,
  type CommissionOffer, type CommissionKind,
} from '@/data/commissions';
import { registerDynamicQuest, getDynamicQuest } from '@/data/quests';
import { getItem } from '@/data/items';
import { completeFavor } from './relationship';

/** 可发放的委托种类（T5 是人情债，不是任务，故不在此列） */
const OFFER_KINDS: CommissionKind[] = ['T1', 'T3'];

/**
 * 为某 NPC 生成一桩委托（纯构造，不落账）。
 * T1/T3 变体按 NPC 性格倾向选：好斗/刚直派讨伐，温和/忠厚派采集。
 */
export function buildOffer(npcId: string, kind: CommissionKind, year: number, season: number, rnd: () => number = Math.random): CommissionOffer | undefined {
  const npc = getNPC(npcId);
  if (!npc) return undefined;
  const pool = kind === 'T1' ? COMMISSION_VARIANTS.T1 : COMMISSION_VARIANTS.T3;
  const v = pool[Math.floor(rnd() * pool.length)];
  if (!v) return undefined;
  return {
    npcId, kind, target: v.target, count: v.count, name: v.name, desc: v.desc, year, season,
  };
}

/** 性格 → 偏好委托种类（刚直/果决好斗，温和/忠厚/狡黠更常托采集） */
export function kindForPersonality(personality: string, rnd: () => number = Math.random): CommissionKind {
  const martial = personality === '刚直' || personality === '果决';
  const civil = personality === '温和' || personality === '忠厚' || personality === '狡黠';
  if (martial && rnd() < 0.75) return 'T3';
  if (civil && rnd() < 0.7) return 'T1';
  return OFFER_KINDS[Math.floor(rnd() * OFFER_KINDS.length)];
}

/** 该 NPC 当前挂着的未接委托 */
export function pendingOfferFor(npcId: string): CommissionOffer | undefined {
  return usePlayerStore().commissionOffers?.[npcId];
}

/** 全部未接委托 */
export function pendingOffers(): CommissionOffer[] {
  const map = usePlayerStore().commissionOffers || {};
  return Object.values(map);
}

/**
 * 每季发布掷骰（`time.onSeasonChange` 调用）。
 *
 * 幂等：同一季重复调用不会重复发布（`offer.season` 与发布冷却年份共同兜底）。
 * @returns 新发布的委托（供事件流/纪事展示）
 */
export function rollSeasonalCommissions(year: number, season: number, rnd: () => number = Math.random): CommissionOffer[] {
  const player = usePlayerStore();
  const rels = player.npcRelations || {};
  const offers = player.commissionOffers || (player.commissionOffers = {});
  const log = player.commissionLog || (player.commissionLog = {});
  const fresh: CommissionOffer[] = [];

  for (const npcId in rels) {
    if (Object.keys(offers).length >= MAX_PENDING_OFFERS) break;
    if (rels[npcId] < COMMISSION_MIN_REL) continue;
    if (offers[npcId]) continue;                                  // 上一桩还没接
    const last = log[npcId];
    if (last !== undefined && year - last < COMMISSION_COOLDOWN_YEARS) continue;
    const npc = getNPC(npcId);
    if (!npc) continue;
    if (rnd() >= COMMISSION_SEASON_CHANCE) continue;

    const kind = kindForPersonality(npc.personality, rnd);
    const offer = buildOffer(npcId, kind, year, season, rnd);
    if (!offer) continue;
    offers[npcId] = offer;
    log[npcId] = year;
    fresh.push(offer);
    player.addLog(`【有人相托】${npc.name}请你帮个忙——${offer.name}。`, 'social');
  }
  return fresh;
}

/**
 * 接取委托：注册动态任务并进入任务列表（由对话的「【委托】…」选项调用）。
 * @returns 是否接取成功及反馈文案
 */
export function acceptCommission(npcId: string, year: number): { ok: boolean; questId?: string; msg: string } {
  const player = usePlayerStore();
  const offers = player.commissionOffers || {};
  const offer = offers[npcId];
  const npc = getNPC(npcId);
  if (!offer || !npc) return { ok: false, msg: '他此刻并无事相托。' };

  const quest = buildCommissionQuest(offer, npc.name);
  registerDynamicQuest(quest);
  delete offers[npcId];
  // 接取即进入任务列表（委托是"他求你的"，不必玩家再点一次"接取"）
  player.questProgress[quest.id] = 0;
  player.addLog(`【接取委托】${quest.name}——${quest.desc}`, 'quest');
  void year;
  return { ok: true, questId: quest.id, msg: `${quest.name}。${quest.steps.map(s => s.desc).join('；')}` };
}

/** 该 NPC 是否已发布过委托（供 UI/测试查询） */
export function hasPendingOffer(npcId: string): boolean {
  return !!pendingOfferFor(npcId);
}

/** 委托完成后的结算：好感（复用 relationship.completeFavor）+ 人情账本 */
export function collectCommissionReward(npcId: string, year: number): { favor: boolean; msg: string } {
  const player = usePlayerStore();
  const npc = getNPC(npcId);
  if (!npc) return { favor: false, msg: '' };
  const rel = player.getNPCRelation(npcId);
  // 复用 relationship.completeFavor——它此前**全库零调用**（"完成NPC委托"写了却没人调），
  // 委托系统正是它本该接的那个出口。
  completeFavor(npcId, 1);
  const favor = grantFavor(npcId, year);
  const msg = favor
    ? `${npc.name}承你这份情——日后求金，可向他讨还一次。`
    : `${npc.name}谢过你（好感 +10）。`;
  return { favor, msg };
}

// ===== T5：人情债账本 =====

/**
 * 记下"他欠你一份情"。**只有亲密（81+）者才认账**——泛泛之交的人情不作数。
 * @returns 是否真的记了账（已在账上则不重复记）
 */
export function grantFavor(npcId: string, year: number): boolean {
  const player = usePlayerStore();
  if (player.getNPCRelation(npcId) < FAVOR_MIN_REL) return false;
  const tokens = player.favorTokens || (player.favorTokens = {});
  if (tokens[npcId]) return false;
  tokens[npcId] = { year, used: false };
  return true;
}

/** 该 NPC 的人情账（无则 undefined） */
export function favorTokenOf(npcId: string): { year: number; used: boolean } | undefined {
  return usePlayerStore().favorTokens?.[npcId];
}

/** 有没有**未兑现**的人情（供求金前展示/校验） */
export function hasUnusedFavor(npcId: string): boolean {
  const t = favorTokenOf(npcId);
  return !!t && !t.used;
}

/** 全部未兑现人情 */
export function unusedFavors(): string[] {
  const tokens = usePlayerStore().favorTokens || {};
  return Object.keys(tokens).filter(id => !tokens[id].used);
}

/**
 * 兑现人情（**一次性**）：求金前向该 NPC 讨一件灵宝。
 * 用后置 `used = true`——不可反复兑现（红线的对应物：人情是债，不是提款机）。
 */
export function redeemFavor(npcId: string, year: number): { ok: boolean; itemId?: string; msg: string } {
  const player = usePlayerStore();
  const npc = getNPC(npcId);
  const token = player.favorTokens?.[npcId];
  if (!npc || !token) return { ok: false, msg: '你与他并无旧情可讨。' };
  if (token.used) return { ok: false, msg: '那份人情，你已经讨过了。' };

  // 按道统相性挑一件灵宝（缺省取第一件）
  const itemId = FAVOR_REWARD_ITEMS.find(id => !!getItem(id)) || FAVOR_REWARD_ITEMS[0];
  const item = getItem(itemId);
  token.used = true;
  player.addItem(itemId, 1);
  player.adjustNPCRelation(npcId, -2);   // 人情两清：往后仍是朋友，但不再欠
  const msg = `${npc.name}取出一件${item?.name || itemId}：「拿去。这一回，情就两清了。」`;
  player.addLog(`【还情】${msg}`, 'social');
  void year;
  return { ok: true, itemId, msg };
}

/** 委托任务是否已注册（动态表查询，调试/测试用） */
export function commissionQuestOf(npcId: string, year: number) {
  return getDynamicQuest(commissionQuestId(npcId, year));
}

/**
 * 该 NPC 目前**进行中**的委托（已接未完成）。
 * 委托 id 自带发布者（`cm_<npcId>_<year>`），故从 `questProgress` 反查即可。
 */
export function activeCommissionOf(npcId: string): { id: string; name: string } | undefined {
  const player = usePlayerStore();
  for (const qid of Object.keys(player.questProgress || {})) {
    if (issuerOfCommission(qid) !== npcId) continue;
    const q = getDynamicQuest(qid);
    if (q) return { id: q.id, name: q.name };
  }
  return undefined;
}
