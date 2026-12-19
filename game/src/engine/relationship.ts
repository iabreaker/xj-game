/**
 * engine/relationship.ts — 社交引擎
 * 好感度增减、结姻、仇恨系统
 */
import { usePlayerStore } from '@/stores/player';
import { getNPC, NPCS } from '@/data/npcs';
import type { Personality } from '@/data/npcs';
import { cardMetaOf } from '@/data/npc_cards';
import { getItem } from '@/data/items';
import { RELATION_LEVELS, RELATION_DRIFT_PER_YEAR, RELATION_DRIFT_FLOOR } from '@/data/relation_rules';
import { getNPCRuntimes, npcSpouseOf, MARRY_MIN_AGE } from './npc_ai';
import { remember, bumpCount, yearsSinceContact } from './npc_memory';

export type NpcBondKind = '师徒' | '仇敌' | '道侣' | '同盟' | '同门';
export interface NpcBond {
  value: number;
  kind: NpcBondKind;
  year: number;
}

/** NPC 关系矩阵使用有向键；a::b 与 b::a 分开保存，允许关系值与类型非对称。 */
export function bondKey(a: string, b: string): string {
  return `${a}::${b}`;
}

/** 确保旧档/新档均有可消费的 NPC 关系矩阵。 */
export function ensureNpcBonds(): Record<string, NpcBond> {
  const player = usePlayerStore();
  if (!player.npcBonds) player.npcBonds = {};
  return player.npcBonds as Record<string, NpcBond>;
}

export function getBond(a: string, b: string): NpcBond | undefined {
  return ensureNpcBonds()[bondKey(a, b)];
}

export function adjustBond(a: string, b: string, delta: number, kind?: NpcBondKind, year?: number): NpcBond {
  const bonds = ensureNpcBonds();
  const key = bondKey(a, b);
  const cur = bonds[key];
  const next: NpcBond = {
    value: Math.max(-100, Math.min(100, (cur?.value ?? 0) + delta)),
    kind: kind || cur?.kind || '同门',
    year: year ?? cur?.year ?? 0,
  };
  bonds[key] = next;
  return next;
}

/** 年度自动交互落账；同一年/同一有序对/同一类型只生效一次。 */
export function recordBondInteraction(a: string, b: string, kind: NpcBondKind, year: number, delta: number): boolean {
  const old = getBond(a, b);
  const reverse = getBond(b, a);
  if ((old?.year === year && old.kind === kind) || (reverse?.year === year && reverse.kind === kind)) return false;
  adjustBond(a, b, delta, kind, year);
  return true;
}

/** 致死战击杀后的亲缘/师友传播；切磋不应调用本函数。 */
export function propagateNpcDeath(victimId: string, year: number): string[] {
  const player = usePlayerStore();
  const runtimes = getNPCRuntimes() || {};
  const victim = getNPC(victimId);
  if (!victim) return [];
  const affected: string[] = [];
  const relations: { id: string; kind: NpcBondKind }[] = [];
  const victimRuntime = runtimes[victimId];
  const parentIds = (victimRuntime as { parentId?: string; parentIds?: string[] } | undefined)?.parentIds || [];
  if (victimRuntime?.parentId) relations.push({ id: victimRuntime.parentId, kind: '师徒' });
  for (const parentId of parentIds) relations.push({ id: parentId, kind: '师徒' });
  for (const npc of NPCS) {
    if (npc.id === victimId) continue;
    const rt = runtimes[npc.id];
    if (rt?.spouse === victimId || victim.spouse === npc.id) relations.push({ id: npc.id, kind: '道侣' });
    if (rt?.parentId === victimId) relations.push({ id: npc.id, kind: '师徒' });
    for (const parentId of ((rt as { parentIds?: string[] } | undefined)?.parentIds || [])) {
      if (parentId === victimId) relations.push({ id: npc.id, kind: '师徒' });
    }
    for (const rel of npc.relations || []) {
      const target = NPCS.find(n => n.id === rel.target || n.name === rel.target);
      if (target?.id === victimId) relations.push({ id: npc.id, kind: rel.kind });
    }
    const victimRel = victim.relations?.find(rel => rel.target === npc.id || rel.target === npc.name);
    if (victimRel) relations.push({ id: npc.id, kind: victimRel.kind });
  }
  for (const { id, kind } of relations) {
    const npc = getNPC(id);
    if (!npc || !runtimes[id]?.alive) continue;
    if (kind === '仇敌') {
      player.adjustNPCRelation(id, 5);
      affected.push(`${npc.name}（仇敌得利）`);
    } else {
      player.adjustNPCRelation(id, -20);
      affected.push(`${npc.name}（${kind}）`);
      // V3.16（NPC-32）：给亲族留下「你杀了他的人」——供 NPC 主动上门质问消费。
      // 此前 `yearlyProactiveDialogues` 已在读 `killed_kin` 旗标，却**没有任何写入者**（死分支）。
      remember(id, 'killed_kin');
    }
    recordBondInteraction(id, victimId, kind, year, kind === '仇敌' ? 5 : -20);
  }
  if (affected.length) player.addLog(`【血仇传播】${victim.name}身死，${affected.join('、')}对你态度改变。`, 'social');
  return affected;
}

// 性格对应的好恶偏好
const PERSONALITY_PREFS: Record<Personality, { likes: string[]; dislikes: string[] }> = {
  '刚直': { likes: ['战斗', '武道', '功法'], dislikes: ['欺骗', '懦弱', '背叛'] },
  '温和': { likes: ['疗伤', '丹药', '照顾'], dislikes: ['争斗', '伤害', '冷漠'] },
  '果决': { likes: ['任务', '谋略', '效率'], dislikes: ['犹豫', '拖延', '失约'] },
  '狡黠': { likes: ['情报', '交易', '灵石'], dislikes: ['被骗', '失算', '直白'] },
  '孤傲': { likes: ['功法', '道统', '实力'], dislikes: ['套近乎', '啰嗦', '俗务'] },
  '忠厚': { likes: ['守约', '重诺', '义气'], dislikes: ['违约', '欺骗', '背信'] },
};

// 好感度变化关系表（V3.16 起移入 data/relation_rules.ts，供 store 写入侧共用，避免循环引用）
export function getRelationLevel(value: number) {
  return RELATION_LEVELS.find(l => value >= l.min && value <= l.max) || RELATION_LEVELS[3];
}

export function relationName(value: number): string {
  return getRelationLevel(value).name;
}

/**
 * V3.16（NPC-18a）：年度好感漂移——长期不往来的 NPC 逐年回落。
 *
 * 口径（三条，缺一都会把"生疏"做成"交恶"或"白送"）：
 *   ① 只处理**有过往来记录**者（npcMemory 有 lastYear）：从未打过交道的静态初始好感不动；
 *   ② 回落区间为 `FLOOR < rel < 100`——已至仇敌底线的不再更恨，满值的不再下滑；
 *   ③ 同年幂等：`player.relationDriftYear === year` 直接跳过（防止同一年的重复调用叠加衰减）。
 *
 * 性能：年份由调用方（`batchYearlyAdvance`）下传，不在循环内解析 store；
 * 只遍历 `npcRelations` 的键（玩家真正接触过的人），不是全部 NPC。
 * @returns 变化的文案清单（供纪事/事件流）
 */
export function driftRelations(year: number): string[] {
  const player = usePlayerStore();
  if (player.relationDriftYear === year) return [];
  player.relationDriftYear = year;
  if (!player.npcMemory) return [];

  const logs: string[] = [];
  for (const npcId of Object.keys(player.npcRelations || {})) {
    const cur = player.npcRelations[npcId];
    if (cur <= RELATION_DRIFT_FLOOR || cur >= 100) continue;
    const gap = yearsSinceContact(npcId, year);
    if (gap < 1) continue;                       // 本年见过面 / 无往来记录
    player.setNPCRelation(npcId, cur - RELATION_DRIFT_PER_YEAR);
    const npc = getNPC(npcId);
    if (npc && getRelationLevel(cur - RELATION_DRIFT_PER_YEAR).name !== getRelationLevel(cur).name) {
      logs.push(`【人情淡薄】久未往来，${npc.name}与你已不复当初（${getRelationLevel(cur).name} → ${getRelationLevel(cur - RELATION_DRIFT_PER_YEAR).name}）。`);
    }
  }
  return logs;
}

/**
 * V3.10（NPC-03）：物品 → 偏好词的语义归类。
 * 人物卡的 giftTaste 用的是「烈酒/兵刃/剑谱/灵石」这类**语义词**，而物品只有 id/category，
 * 因此既要按名称/ID 直配，也要按类别给一层兜底归类，否则偏好表几乎永远命中不了。
 */
const TASTE_TAGS: Record<string, string[]> = {
  dan: ['丹药', '丹', '灵药'],
  faqi: ['法器', '兵器', '兵刃', '剑', '器', '宝物'],
  lingwu: ['灵材', '灵物', '药', '清茶'],
  material: ['材料', '杂物', '旧闻'],
  fulu: ['符箓', '符'],
  lingzi: ['灵石', '资财'],
  gongfa: ['功法', '剑谱', '道论', '玉简', '阵图'],
  special: ['奇物'],
};

/** 偏好词是否命中该物品（名称/ID 直配，或类别归类命中） */
function hitTaste(taste: string, itemId: string, itemName: string, category: string): boolean {
  if (!taste) return false;
  if (itemName.includes(taste) || itemId.includes(taste)) return true;
  return (TASTE_TAGS[category] || []).includes(taste);
}

/**
 * V3.10（NPC-03）：赠礼偏好判定。
 * 优先用人物卡 `giftTaste`（策划锁定口径），无卡则回退性格偏好表。
 * @returns { gain, note } gain 为该礼物的额外好感；note 供文案展示是否投其所好
 */
export function giftPreferenceOf(npcId: string, itemId: string, itemName: string, category: string): { gain: number; like: boolean; hate: boolean } {
  const npc = getNPC(npcId);
  if (!npc) return { gain: 0, like: false, hate: false };
  const taste = cardMetaOf(npcId).giftTaste;
  const prefs = PERSONALITY_PREFS[npc.personality] || { likes: [], dislikes: [] };
  // 口径：人物卡 giftTaste（策划锁定）优先；无卡则「个人 likes/dislikes + 性格偏好」并集
  const likes = taste?.like?.length ? taste.like : [...(npc.likes || []), ...prefs.likes];
  const hates = taste?.hate?.length ? taste.hate : [...(npc.dislikes || []), ...prefs.dislikes];

  const hate = hates.some(t => hitTaste(t, itemId, itemName, category));
  if (hate) return { gain: -5, like: false, hate: true };
  const like = likes.some(t => hitTaste(t, itemId, itemName, category));
  return { gain: like ? 4 : 0, like, hate: false };
}

// 赠送礼物
export function giveGift(npcId: string, itemId: string, itemValue: number): number {
  const player = usePlayerStore();
  const npc = getNPC(npcId);
  if (!npc) return 0;
  if (!player.removeItem(itemId, 1)) return 0;

  const it = getItem(itemId);
  const itemName = it?.name || itemId;
  let baseGain = Math.floor(itemValue / 10);  // 基础好感
  baseGain = Math.max(1, Math.min(15, baseGain));

  // V3.10（NPC-03）：人物卡 giftTaste 优先，其次性格偏好；不投其所好甚至踩雷
  const pref = giftPreferenceOf(npcId, itemId, itemName, it?.category || 'material');

  const total = baseGain + pref.gain;
  player.adjustNPCRelation(npcId, total);
  // V3.13（NPC-26）：记下"受过礼"——下次见面 NPC 会提起（记忆账本）
  bumpCount(npcId, 'gift');
  remember(npcId, 'gifted');
  const tone = pref.hate ? '（此物正犯其忌）' : pref.like ? '（正投其所好）' : '';
  player.addLog(`赠${npc.name}「${itemName}」，好感${total > 0 ? '+' : ''}${total}${tone}（当前 ${player.getNPCRelation(npcId)}）`, 'social');
  return total;
}

// 完成NPC委托
export function completeFavor(npcId: string, importance = 1): number {
  const player = usePlayerStore();
  const gain = 5 + importance * 5;
  player.adjustNPCRelation(npcId, gain);
  player.addLog(`完成 ${getNPC(npcId)?.name} 的委托，好感+${gain}`, 'event');
  return gain;
}

// 能否结姻
export function canMarry(npcId: string): { ok: boolean; reason: string } {
  const player = usePlayerStore();
  const npc = getNPC(npcId);
  if (!npc) return { ok: false, reason: 'NPC不存在' };
  // V3.10（NPC-04）：运行时道侣优先——玩家求婚后写的是运行时，静态卡不随档保存
  if (npc.spouse || npcSpouseOf(npcId)) return { ok: false, reason: '已有道侣' };
  const rel = player.getNPCRelation(npcId);
  if (rel < 81) return { ok: false, reason: `好感度不足（需81，当前${rel}）` };
  // V3.14（策划裁决 2026-09-22）：婚配年龄下限 14（原著「黎泾村男女十三五结婚」）
  const npcAge = getNPCRuntimes()?.[npcId]?.age;
  if (npcAge !== undefined && npcAge < MARRY_MIN_AGE) {
    return { ok: false, reason: `对方年纪尚小（需满${MARRY_MIN_AGE}岁，现${npcAge}岁）` };
  }
  if (player.realm < 1) return { ok: false, reason: '凡人不可结姻' };
  if (npc.realm < 1) return { ok: false, reason: '对方为凡人' };
  // 道统冲突检查（简化）
  if (player.dao && npc.dao) {
    // 强克制道统需更高好感
    if (player.dao !== npc.dao && rel < 90) {
      return { ok: false, reason: '道统冲突，需好感≥90' };
    }
  }
  return { ok: true, reason: '可结为道侣' };
}

/**
 * V3.10（NPC-04）：结为道侣——`marry()` 只加好感，不落夫妻关系，导致求婚"成功了但对方仍无道侣"。
 * 此函数为唯一入口：双向写运行时 spouse（'player' 为玩家哨兵 id），静态卡同步一份用于当次展示。
 */
export function marryToPlayer(npcId: string): { ok: boolean; msg: string } {
  const player = usePlayerStore();
  const npc = getNPC(npcId);
  if (!npc) return { ok: false, msg: 'NPC不存在' };
  const check = canMarry(npcId);
  if (!check.ok) return { ok: false, msg: check.reason };

  const rt = getNPCRuntimes()?.[npcId];
  if (rt) rt.spouse = player.id;   // 运行时为准（随档保存）
  npc.spouse = player.id;          // 静态卡同步（当次展示一致；不随档）
  player.adjustNPCRelation(npcId, 20);
  player.addLog(`你与${npc.name}结为道侣。自此双修同参，荣辱与共。`, 'social');
  return { ok: true, msg: `你与${npc.name}结为道侣。` };
}

// 结姻
export function marry(npcId: string): boolean {
  const player = usePlayerStore();
  const check = canMarry(npcId);
  if (!check.ok) {
    player.addLog(check.reason, 'system');
    return false;
  }
  player.adjustNPCRelation(npcId, 20);
  player.addLog(`与 ${getNPC(npcId)?.name} 结为道侣！`, 'event');
  return true;
}
