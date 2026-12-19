/**
 * engine/dialogue.ts — 对话引擎
 * 根据NPC性格/好感/场景/时辰生成对话
 *
 * V3.10 修复（P0-3/P1-4）：
 *   此前六个固定选项中「赠礼」「求婚」是死按钮（switch 无 case，点击毫无反应），
 *   「切磋」只出文本不进战斗、「交易」只回一句不开商店——玩家最直观的体验破损。
 *   本版把四个选项全部接到真实后果上，并补齐门槛灰显（GDD-10 §4.1）。
 */
import { usePlayerStore } from '@/stores/player';
import { useTimeStore } from '@/stores/time';
import { getNPC } from '@/data/npcs';
import { relationName, giveGift, canMarry, marryToPlayer, giftPreferenceOf } from './relationship';
import { realmName } from '@/data/realms';
import { npcAddressToPlayer, titleRankOf, fullTitle } from '@/data/titles';
import { notifyQuest } from '@/engine/quest_hooks';
import { useQuestStore } from '@/stores/quest';
import { getItem } from '@/data/items';
import { SHOPS } from '@/data/shops';
import { getQuest } from '@/data/quests';
import { lineForDao } from '@/data/dao_lines';
import { teachLineOf, intelLineOf } from '@/data/npc_event_map';
import { remember, bumpCount, memoryGreetingOf, giftOverloadLine, sparVeteranLine, hasKeywordMemory, rememberKeyword, canInteractThisSeason, recordSeasonUse, cooldownHint, rememberDialogueFlag, hasDialogueFlag, type MemoryCount } from './npc_memory';
import { hooksOf, hookFor } from '@/data/keyword_hooks';
import { treeOf, nodeOf, type DhOption as DhOptionSpec, type DhRequires, type DhEffects } from '@/data/dialogues';
import { pendingOfferFor, acceptCommission, hasUnusedFavor, redeemFavor, activeCommissionOf } from './commission';
import { npcSpouseOf } from './npc_ai';

export interface DialogueLine {
  speaker: 'npc' | 'player' | 'system';
  text: string;
}

export interface DialogueOption {
  id: string;
  text: string;
  action?: string;
  /** V3.10（NPC-07）：门槛与提示——不满足则灰显，点击返回 hint（禁止静默） */
  requires?: { rel?: number; realm?: number; dao?: string; flags?: string[] };
  hint?: string;
  disabled?: boolean;
}

export interface Dialogue {
  npcId: string;
  npcName: string;
  npcRealm: string;
  relation: string;
  lines: DialogueLine[];
  options: DialogueOption[];
  /** V3.16（NPC-25）：当前所处对话树节点 id（无树时为 undefined） */
  context?: string;
  /** V3.10（NPC-06）：本回合要打开的商店 id（由 App.vue 消费后清空） */
  openShop?: string;
  /** V3.10（NPC-05）：本回合要以切磋模式开战的对象（由 App.vue 消费后清空） */
  sparWith?: string;
}

/** 可赠之物的候选上限（背包里最值钱的几件，避免选项面板过长） */
const GIFT_CANDIDATES = 6;
/** 切磋所需好感（GDD-10 §4.1：不满足的选项灰显 + hint） */
const SPAR_REL = 60;
/** 求婚所需好感 */
const MARRY_REL = 81;
/** 请教所需好感（GDD-10 §4.4：关系 ≥61 才肯教东西） */
const CONSULT_REL = 61;

// 生成对话（首次接触）
export function generateFirstMeeting(npcId: string): Dialogue {
  const player = usePlayerStore();
  const npc = getNPC(npcId);
  if (!npc) return { npcId, npcName: '', npcRealm: '', relation: '', lines: [], options: [] };

  const rel = player.getNPCRelation(npcId);
  const relName = relationName(rel);

  // V2.4 称谓反馈（总纲§6.3）：NPC按境界差×立场称呼玩家
  const { address, attitude } = npcAddressToPlayer(
    npc.realm, player.realm, player.minor, player.name, player.daoHao, npc.stance,
  );
  const playerTitle = fullTitle(player.realm, player.minor, player.daoHao, player.name, player.dao);

  const lines: DialogueLine[] = [
    { speaker: 'system', text: `你遇见了 ${npc.name}（${npc.role}，${realmName(npc.realm)}）` },
    // V3.13（NPC-26）：有交互记忆时先走"他记得你"的问候，无记忆才回落性格问候
    { speaker: 'npc', text: memoryGreetingOf(npcId) || getGreetingLine(npc.personality, rel, address, attitude, npc.stance) },
  ];

  // 玩家已有道号段位时，补充一条身份提示
  if (titleRankOf(player.realm, player.minor) > 0) {
    lines.push({ speaker: 'system', text: `（对方眼中的你：${playerTitle}）` });
  }

  // V3.10（NPC-07）：常规选项统一由 defaultOptions 生成（门槛判定只有一处实现，不再两套规则漂移）
  const options: DialogueOption[] = defaultOptions(npcId, rel, npc.personality);

  // V3.14（NPC-27）：关键词支线——列出"够亲近且未问过"的旧事候选（点选，不做自由输入）
  const kwOpts = keywordOptionsFor(npcId, rel);
  if (kwOpts.length) {
    options.push(...kwOpts);
    lines.push({ speaker: 'system', text: '（有些旧事，似乎可以问起。）' });
  }

  // V2.7：任务话题——NPC是进行中任务的当前对话目标时，对话中出现任务选项
  try {
    const questStore = useQuestStore();
    const topic = questStore.questTopicFor(npcId);
    if (topic) {
      options.unshift({ id: 'quest', text: `【任务】${topic.name}`, action: 'quest' });
      lines.push({ speaker: 'system', text: `（${npc.name}似有事相谈——${topic.name}）` });
    }
  } catch { /* quest store 未就绪时忽略 */ }

  // V3.16（NPC-31）：NPC 委托——他请你帮个忙（发布者视角，此前 NPC 只会"当任务目标"）
  const offer = pendingOfferFor(npcId);
  if (offer) {
    options.unshift({ id: 'commission', text: `【委托】${offer.name}`, action: 'commission' });
    lines.push({ speaker: 'system', text: `（${npc.name}似有难处——${offer.desc}）` });
  } else {
    const active = activeCommissionOf(npcId);
    if (active) options.unshift({ id: 'commission_done', text: `【委托·进行中】${active.name}`, action: 'commission_done' });
  }
  // V3.16（NPC-31）：人情债兑现（亲密且未兑现过；求金前正是要用它的时候）
  if (hasUnusedFavor(npcId)) {
    options.push({ id: 'favor', text: '请还那份人情', action: 'favor' });
  }

  // V3.16（NPC-25）：核心卡专属对话树——只**追加**专属话题，不替换常规六项
  //   （常规选项是既有的存档/切磋/赠礼/交易闭环，替换会连带砍掉已验收的交互路径）
  const tree = treeOf(npcId);
  if (tree && nodeOf(npcId, tree.entry)) {
    const node = nodeOf(npcId, tree.entry)!;
    lines.push(...node.opening);
    options.unshift(...dialogueNodeOptions(npcId, tree.entry, rel));
    return {
      npcId, npcName: npc.name, npcRealm: realmName(npc.realm), relation: relName,
      lines, options, context: tree.entry,
    };
  }

  return {
    npcId, npcName: npc.name, npcRealm: realmName(npc.realm), relation: relName,
    lines, options,
  };
}

// ===== V3.16（NPC-25）：对话节点树渲染与结算 =====

/** 门槛是否达成（rel / realm / dao / flags 四类，与常规选项共用同一套语义） */
function dhRequiresMet(npcId: string, req: DhRequires | undefined, rel: number): boolean {
  if (!req) return true;
  const player = usePlayerStore();
  if (req.rel !== undefined && rel < req.rel) return false;
  if (req.realm !== undefined && player.realm < req.realm) return false;
  if (req.dao && player.dao !== req.dao) return false;
  if (req.flags?.length && !req.flags.every(f => hasDialogueFlag(npcId, f))) return false;
  return true;
}

/** 门槛提示文案（缺省生成，数据层可显式覆盖） */
function dhHintOf(req: DhRequires | undefined, rel: number): string {
  const parts: string[] = [];
  if (req?.rel !== undefined && rel < req.rel) parts.push(`需好感 ${req.rel}（当前 ${rel}）`);
  if (req?.realm !== undefined) parts.push(`需境界修为更深`);
  if (req?.dao) parts.push('需与本道相合');
  if (req?.flags?.length) parts.push('时机未到');
  return parts.join('；') || '时机未到。';
}

/**
 * 节点选项 → 前端选项。
 * **隐藏项**在门槛未达时完全不出现（"你还不知道有这回事"）；
 * 非隐藏但门槛未达者灰显 + hint；**可达项不带 hint**（不变式，回归脚本依赖）。
 */
function dialogueNodeOptions(npcId: string, nodeId: string, rel: number): DialogueOption[] {
  const node = nodeOf(npcId, nodeId);
  if (!node) return [];
  const out: DialogueOption[] = [];
  for (const o of node.options) {
    const met = dhRequiresMet(npcId, o.requires, rel);
    if (o.hidden && !met) continue;
    const id = `dh:${nodeId}:${o.id}`;
    if (met) {
      out.push({ id, text: o.text, action: 'dh' });
    } else {
      out.push({
        id, text: o.text, action: 'dh', disabled: true,
        requires: { rel: o.requires?.rel, realm: o.requires?.realm, dao: o.requires?.dao, flags: o.requires?.flags },
        hint: o.hint || dhHintOf(o.requires, rel),
      });
    }
  }
  return out;
}

/** 进入某节点：追加开场白，并把该节点选项置于最前（常规六项保留在其后） */
function enterDialogueNode(npcId: string, nodeId: string, base: Dialogue, rel: number): Dialogue {
  const node = nodeOf(npcId, nodeId);
  if (!node) return base;
  return {
    ...base,
    context: nodeId,
    lines: [...base.lines, ...node.opening],
    options: [...dialogueNodeOptions(npcId, nodeId, rel), ...base.options],
  };
}

/**
 * 写回节点选项后果。
 * 灵石为负时先校验余额——**不足则整条后果不落地**（避免"好感加了、钱没付"的撕裂态）。
 */
function applyDhEffects(npcId: string, eff: DhEffects | undefined): { ok: boolean; note: string } {
  if (!eff) return { ok: true, note: '' };
  const player = usePlayerStore();
  if (eff.lingshi !== undefined && eff.lingshi < 0 && !player.canAfford(-eff.lingshi)) {
    return { ok: false, note: `囊中灵石不足（需 ${-eff.lingshi}，当前 ${player.lingshi}）。` };
  }
  if (eff.rel) player.adjustNPCRelation(npcId, eff.rel);
  if (eff.daoxing) player.gainDaoxing(eff.daoxing);
  if (eff.lingshi !== undefined) {
    if (eff.lingshi > 0) player.gainLingshi(eff.lingshi);
    else if (eff.lingshi < 0) player.spendLingshi(-eff.lingshi);
  }
  for (const it of eff.items || []) player.addItem(it.id, it.count);
  for (const f of eff.flags || []) rememberDialogueFlag(npcId, f);
  return { ok: true, note: '' };
}

/** 结算一次节点选项：应答台词 + 结构化后果（+ 跳转下一节点或回归常规选项） */
function doDialogueNodeChoice(base: Dialogue, npc: { id: string; name: string; personality: string }, optionId: string): Dialogue {
  const player = usePlayerStore();
  const parts = optionId.split(':');            // dh:<nodeId>:<optId>
  const nodeId = parts[1];
  const optId = parts.slice(2).join(':');
  const spec: DhOptionSpec | undefined = nodeOf(npc.id, nodeId)?.options.find(o => o.id === optId);
  const lines: DialogueLine[] = [...base.lines];
  const rel = player.getNPCRelation(npc.id);

  // 找不到或门槛未达：绝不静默（V3.6.1 铁律）
  if (!spec) {
    lines.push({ speaker: 'system', text: '（对方没有回应。）' });
    return { ...base, lines };
  }
  if (!dhRequiresMet(npc.id, spec.requires, rel)) {
    lines.push({ speaker: 'system', text: `（${spec.hint || dhHintOf(spec.requires, rel)}）` });
    return { ...base, lines };
  }

  // 选项自带玩家台词时不再重复；否则用选项文案充当玩家的话（保证对话读起来连贯）
  if (!(spec.lines || []).some(l => l.speaker === 'player')) {
    lines.push({ speaker: 'player', text: spec.text });
  }
  lines.push(...(spec.lines || []));

  const applied = applyDhEffects(npc.id, spec.effects);
  if (!applied.ok) {
    lines.push({ speaker: 'system', text: `（${applied.note}）` });
    return { ...base, lines };
  }
  if (spec.effects?.rel) {
    lines.push({ speaker: 'system', text: `好感${spec.effects.rel > 0 ? '+' : ''}${spec.effects.rel}（现为 ${player.getNPCRelation(npc.id)}）。` });
  }

  const terminal: Dialogue = {
    ...base,
    lines,
    options: defaultOptions(npc.id, player.getNPCRelation(npc.id), npc.personality),
    context: undefined,
  };
  // 话题接了下一段：继续走树；否则回到常规选项（不留死角）
  if (spec.to) return enterDialogueNode(npc.id, spec.to, terminal, player.getNPCRelation(npc.id));
  return terminal;
}

// 根据性格和好感生成问候语（V2.4：叠加称谓矩阵，总纲§6.3）
function getGreetingLine(personality: string, rel: number, address?: string, attitude?: string, stance?: string): string {
  // 称谓优先：玩家段位/境界差决定开场称呼
  if (address && attitude) {
    if (stance === 'enemy' && attitude !== '无名') {
      return `「李家的娃娃……竟已成了${address}？」`;
    }
    switch (attitude) {
      case '敬畏': return `「拜见${address}！」`;
      case '恭敬': return `「见过${address}。」`;
      case '道友': return `「${address}，别来无恙。」`;
      case '提携': return `「${address}，修行可还顺遂？」`;
      case '俯视': break;  // 低位者按性格常规问候
    }
  }
  const greetings: Record<string, string[]> = {
    '刚直': [
      '你是何人？报上名来。',
      '练武之人，直说吧。',
      '又来了？切磋一番如何？',
    ],
    '温和': [
      '欢迎欢迎，请坐。',
      '别客气，当自己家。',
      '近来可好？',
    ],
    '果决': [
      '有事说事，别绕弯子。',
      '说吧，要做什么。',
      '时间宝贵，长话短说。',
    ],
    '狡黠': [
      '呵呵，又见面了。',
      '有什么好货？让我看看。',
      '近来可有新鲜事？',
    ],
    '孤傲': [
      '……',
      '你来做什么？',
      '闲人免进。',
    ],
    '忠厚': [
      '哎呀，老朋友来了。',
      '可算见到你了，近来可好？',
      '有啥需要帮忙的不？',
    ],
  };

  const arr = greetings[personality] || greetings['温和'];
  // 好感低时用更冷淡的问候
  if (rel < 30) return arr[arr.length - 1];
  if (rel > 80) return arr[2];
  return arr[Math.floor(Math.random() * arr.length)];
}

/** 当前纪年（无 pinia 上下文时回落玩家年份，再兜底第 1 年）——口径与 npc_memory 一致 */
function currentYearSafe(): number {
  try {
    const y = useTimeStore().year;
    if (Number.isFinite(y) && y > 0) return y;
  } catch { /* 无 pinia 上下文 */ }
  return usePlayerStore().year || 1;
}

/**
 * V3.16（NPC-18b）：冷却门槛——本季该类交互已用尽则灰显并给 hint。
 *
 * **优先级铁律**：好感门槛优先。若选项已被 `gate()` 判为不可达，此处**不得覆盖其 hint**——
 * 否则玩家看到的是「本季已 3 次」而看不到真正的原因（「需好感 60」），会被误导。
 * 可达时不加任何 hint，保持「无 hint = 可达」这一不变式（回归脚本依赖它）。
 */
function cooldownGate(opt: DialogueOption, npcId: string, kind: MemoryCount, _label: string): DialogueOption {
  if (opt.disabled) return opt;
  const c = canInteractThisSeason(npcId, kind);
  if (!c.ok) return { ...opt, disabled: true, hint: cooldownHint(kind, c.limit) };
  return opt;
}
function gate(opt: DialogueOption, rel: number, needRel: number, label: string): DialogueOption {
  if (needRel > 0 && rel < needRel) {
    return { ...opt, requires: { rel: needRel }, disabled: true, hint: `${label}需好感 ${needRel}（当前 ${rel}）` };
  }
  return opt;
}

/**
 * V3.14（NPC-27）：该 NPC 的可用关键词候选。
 * 条件 = 好感达门槛 + 尚未问过（记忆幂等）。**不做自由输入**：点选可避免错别字与拼音误触。
 */
function keywordOptionsFor(npcId: string, rel: number) {
  return hooksOf(npcId)
    .filter(h => rel >= h.requireRel && !hasKeywordMemory(npcId, h.keyword))
    .map(h => ({ id: `kw:${h.keyword}`, text: `问及「${h.keyword}」`, action: 'kw' }));
}

/** 关键词揭示（NPC-27）：揭示文本 + 记忆 + 小量好感；已揭示则不再加好感 */
function doKeywordReveal(base: Dialogue, npc: { id: string; name: string }, keyword: string): Dialogue {
  const player = usePlayerStore();
  const lines: DialogueLine[] = [...base.lines];
  const hook = hookFor(npc.id, keyword);
  if (!hook) {
    lines.push({ speaker: 'system', text: '（对方不愿多谈。）' });
    return { ...base, lines };
  }
  if (hasKeywordMemory(npc.id, keyword)) {
    lines.push({ speaker: 'system', text: `（关于「${keyword}」，你已经问过了。）` });
    return { ...base, lines };
  }
  lines.push({ speaker: 'player', text: `你可知道「${keyword}」？` });
  lines.push({ speaker: 'npc', text: hook.text });
  lines.push({ speaker: 'system', text: `【旧事】你问起了「${keyword}」，${npc.name}多说了一些。` });
  rememberKeyword(npc.id, keyword);
  player.adjustNPCRelation(npc.id, 2);
  if (hook.questId) notifyQuest('talk', npc.id);
  return { ...base, lines };
}
function giftCandidates(player: ReturnType<typeof usePlayerStore>) {
  return player.inventory
    .map(i => ({ i, it: getItem(i.itemId) }))
    .filter(x => !!x.it && x.it.category !== 'special')
    .map(x => ({ id: x.i.itemId, name: x.it!.name, price: x.it!.price ?? 20, count: x.i.count }))
    .sort((a, b) => b.price - a.price)
    .slice(0, GIFT_CANDIDATES);
}

/** 未备商路的 NPC 如何回绝交易（按性格给语感，而非一律"你且看看"） */
function tradeDeclineLine(personality: string): string {
  const lines: Record<string, string> = {
    '刚直': '我一介武人，无货可市。',
    '温和': '我这儿没什么可卖的，怕是让你白跑一趟。',
    '果决': '无货。别处去问。',
    '狡黠': '货嘛……我倒想有。可惜没有。',
    '孤傲': '我不做买卖。',
    '忠厚': '我这儿没东西卖，实在抱歉。',
  };
  return lines[personality] || '他并无存货。';
}

// 处理对话选项
export function handleDialogueOption(dialogue: Dialogue, optionId: string): Dialogue {
  const player = usePlayerStore();
  const npc = getNPC(dialogue.npcId);
  if (!npc) return dialogue;

  const newLines: DialogueLine[] = [...dialogue.lines];
  // 每回合重置「本回合意图」——否则上一回合开过的商店/战斗会被重复触发
  const base: Dialogue = { ...dialogue, lines: newLines, openShop: undefined, sparWith: undefined };

  // 赠礼二级菜单项（id 形如 gift_item:<itemId>）
  if (optionId.startsWith('gift_item:')) {
    return doGift(base, npc, optionId.slice('gift_item:'.length));
  }

  // V3.14（NPC-27）：关键词揭示（id 形如 kw:<关键词>）
  if (optionId.startsWith('kw:')) {
    return doKeywordReveal(base, npc, optionId.slice(3));
  }

  // 门槛未达：给 hint，绝不静默（V3.6.1「点击必须有反馈」铁律）
  const picked = dialogue.options.find(o => o.id === optionId);
  if (picked?.disabled) {
    newLines.push({ speaker: 'system', text: `（${picked.hint || '时机未到。'}）` });
    return { ...base, lines: newLines };
  }

  // V3.16（NPC-25）：对话树节点选项（id 形如 dh:<nodeId>:<optId>）
  if (optionId.startsWith('dh:')) {
    return doDialogueNodeChoice(base, npc, optionId);
  }

  switch (optionId) {
    case 'quest': {
      // V2.7：任务对话——推进 talk 步骤并给出任务相关台词
      let questName = '';
      let nextStep: { action: string } | null = null;
      try {
        const questStore = useQuestStore();
        const topic = questStore.questTopicFor(dialogue.npcId);
        if (topic) {
          questName = topic.name;
          const idx = player.questProgress[topic.id] ?? 0;
          nextStep = topic.steps[idx + 1] || null;
        }
      } catch { /* ignore */ }
      newLines.push({ speaker: 'player', text: questName ? `我正为「${questName}」一事而来。` : '我有一事相询。' });
      newLines.push({ speaker: 'npc', text: getQuestLine(npc.personality) });
      notifyQuest('talk', dialogue.npcId);  // 推进任务 talk 步骤
      player.adjustNPCRelation(npc.id, 2);
      bumpCount(npc.id, 'quest'); remember(npc.id, 'quested');   // V3.13（NPC-26）：记下"替你办过事"
      // V3.4（T-005）：若下一步是道统抉择（choose_dao），给出明确指引，避免反复点任务选项死循环
      if (nextStep && nextStep.action === 'choose_dao') {
        newLines.push({ speaker: 'system', text: `（若欲定道，可选「请教道统」——${npc.name}的道，或正是你寻觅的方向。）` });
      }
      break;
    }
    case 'talk':
      newLines.push({ speaker: 'player', text: '近来可有什么新鲜事？' });
      newLines.push({ speaker: 'npc', text: getTalkLine(npc.personality) });
      player.adjustNPCRelation(npc.id, 1);
      bumpCount(npc.id, 'talk'); remember(npc.id, 'talked');   // V3.13（NPC-26）
      break;
    case 'ask_dao':
      newLines.push({ speaker: 'player', text: npc.dao ? `你的${npc.daoName || npc.dao}道统，可否赐教？` : '可否请教修行之道？' });
      newLines.push({ speaker: 'npc', text: getDaoLine(npc) });
      // V3.14（NPC-38）：该 NPC 若配了传艺事件（teach_*），请教时真教一样东西
      //   ——此前 20 个 NPC.events 全是死数据；现归并入「请教」通道，不新增系统。
      if (player.getNPCRelation(npc.id) >= CONSULT_REL) {
        const taught = teachLineOf(npc.id);
        if (taught) {
          newLines.push({ speaker: 'npc', text: taught });
          newLines.push({ speaker: 'system', text: `（${npc.name}肯教你些东西——道行微增。）` });
          player.gainDaoxing(2);
        }
      }
      player.adjustNPCRelation(npc.id, 2);
      bumpCount(npc.id, 'consult'); remember(npc.id, 'consulted');   // V3.13（NPC-26）
      recordSeasonUse(npc.id, 'consult');                            // V3.14（NPC-18b）
      notifyQuest('choose_dao', npc.dao);  // V2.6：论道择途，任务进度钩子
      break;

    // ===== V3.10（NPC-05）：切磋——真进战斗，且走「非致死」模式 =====
    case 'spar': {
      newLines.push({ speaker: 'player', text: '可否切磋一番？' });
      const rel = player.getNPCRelation(npc.id);
      if (npc.stance === 'enemy') {
        newLines.push({ speaker: 'npc', text: '刀剑无眼。你要动手，便不是切磋。' });
        break;
      }
      if (rel < SPAR_REL) {
        newLines.push({ speaker: 'npc', text: '我们还不够熟络，改日吧。' });
        break;
      }
      // V3.13（NPC-26）：交过手的人，说话不一样（战绩由 combat._settleSpar 落账）
      const veteran = sparVeteranLine(npc.id);
      newLines.push({ speaker: 'npc', text: veteran || '好！点到即止——' });
      newLines.push({ speaker: 'system', text: '（切磋开始：双方均不伤性命，低手即止。）' });
      recordSeasonUse(npc.id, 'spar');   // V3.14（NPC-18b）：本季切磋次数
      return { ...base, lines: newLines, sparWith: npc.id };
    }

    // ===== V3.10（NPC-06）：交易——按 NPC 身份打开对应店铺 =====
    case 'trade': {
        const shopId = npc.shopId && SHOPS[npc.shopId] ? npc.shopId : undefined;
      newLines.push({ speaker: 'player', text: '可有什么好货？' });
      if (!shopId) {
        newLines.push({ speaker: 'npc', text: tradeDeclineLine(npc.personality) });
        break;
      }
      // V3.14（NPC-38）：配了 trade_info/blackmarket_info 的 NPC，交易时附赠一句情报
      const intel = intelLineOf(npc.id);
      newLines.push({ speaker: 'npc', text: intel ? intel : `${SHOPS[shopId].name}。你且看看。` });
      if (intel) newLines.push({ speaker: 'npc', text: `货在${SHOPS[shopId].name}，你且看看。` });
      return { ...base, lines: newLines, openShop: shopId };
    }

    // ===== V3.10（NPC-03）：赠礼——列囊中可赠之物，选后真扣物、真加好感 =====
    case 'gift': {
      newLines.push({ speaker: 'player', text: '一点薄礼，还望收下。' });
      const gifts = giftCandidates(player);
      if (gifts.length === 0) {
        newLines.push({ speaker: 'npc', text: '（你摸了摸囊中——空空如也。）' });
        break;
      }
      newLines.push({ speaker: 'system', text: '（你想送些什么？）' });
      return {
        ...base,
        lines: newLines,
        options: [
          ...gifts.map(g => ({ id: `gift_item:${g.id}`, text: `${g.name}（${g.price} 灵石）`, action: 'gift_item' })),
          { id: 'back', text: '算了', action: 'back' },
        ],
      };
    }
    case 'back':
      newLines.push({ speaker: 'player', text: '……罢了。' });
      break;

    // ===== V3.10（NPC-04）：求婚——写双向道侣关系（此前"求婚"是死按钮） =====
    case 'marry': {
      newLines.push({ speaker: 'player', text: '……我欲与你结为道侣。' });
      const r = marryToPlayer(npc.id);
      if (!r.ok) {
        newLines.push({ speaker: 'npc', text: `（${r.msg}）` });
        break;
      }
      newLines.push({ speaker: 'npc', text: '（他怔了许久，终是点了头。）……好。' });
      newLines.push({ speaker: 'system', text: `${npc.name}与你结为道侣。自此双修同参，荣辱与共。` });
      return { ...base, lines: newLines, options: dialogue.options.filter(o => o.id !== 'marry') };
    }

    // ===== V3.16（NPC-31）：委托——他请你帮个忙，接了就进任务列表 =====
    case 'commission': {
      newLines.push({ speaker: 'player', text: '你有难处，说来听听。' });
      const year = currentYearSafe();
      const r = acceptCommission(npc.id, year);
      if (!r.ok || !r.questId) {
        newLines.push({ speaker: 'npc', text: `（${r.msg}）` });
        break;
      }
      newLines.push({ speaker: 'npc', text: '「此事若成，我记你一份情。」' });
      newLines.push({ speaker: 'system', text: `【接取委托】${r.msg}` });
      try {
        const questStore = useQuestStore();
        const q = getQuest(r.questId);
        if (q) {
          questStore.placeQuestNPCs(q);   // T3 讨伐：把目标 NPC 落到任务地点
          questStore.tryAdvance(r.questId);
        }
      } catch { /* quest store 未就绪时忽略 */ }
      return { ...base, lines: newLines, options: defaultOptions(npc.id, player.getNPCRelation(npc.id), npc.personality) };
    }
    case 'commission_done': {
      const active = activeCommissionOf(npc.id);
      newLines.push({ speaker: 'player', text: '托我的事，还在办。' });
      newLines.push({
        speaker: 'npc',
        text: active ? `「${active.name}，不急。办妥了再说。」` : '「你且去忙。」',
      });
      break;
    }

    // ===== V3.16（NPC-31）：人情债——一次性兑现（用后作废） =====
    case 'favor': {
      const year = currentYearSafe();
      newLines.push({ speaker: 'player', text: '当日那份情，今日我想讨还。' });
      const r = redeemFavor(npc.id, year);
      if (!r.ok) {
        newLines.push({ speaker: 'npc', text: `（${r.msg}）` });
        break;
      }
      newLines.push({ speaker: 'npc', text: r.msg });
      newLines.push({ speaker: 'system', text: `（得${getItem(r.itemId!)?.name || r.itemId}一件。这份人情，两清了。）` });
      return { ...base, lines: newLines, options: dialogue.options.filter(o => o.id !== 'favor') };
    }

    case 'leave':
      newLines.push({ speaker: 'player', text: '告辞了。' });
      newLines.push({ speaker: 'npc', text: '慢走。' });
      break;

    default:
      // 未知选项：不得静默（旧实现在此处直接 fall through，是死按钮的根因）
      newLines.push({ speaker: 'system', text: '（对方没有回应。）' });
      break;
  }

  return { ...base, lines: newLines };
}

/**
 * V3.10（NPC-03）：赠礼结算——giveGift 已含「扣物 + 偏好加成 + 好感变更 + 纪事」，
 * 此处只负责把结果翻译成人话（投其所好/犯忌/普通），并复原常规选项。
 */
function doGift(base: Dialogue, npc: { id: string; name: string; personality: string }, itemId: string): Dialogue {
  const player = usePlayerStore();
  const it = getItem(itemId);
  const lines: DialogueLine[] = [...base.lines];

  if (!it) {
    lines.push({ speaker: 'system', text: '（此物已不在囊中。）' });
    return { ...base, lines, options: defaultOptions(npc.id, player.getNPCRelation(npc.id), npc.personality) };
  }
  const pref = giftPreferenceOf(npc.id, itemId, it.name, it.category);
  const gain = giveGift(npc.id, itemId, it.price ?? 20);
  if (gain !== 0) recordSeasonUse(npc.id, 'gift');   // V3.14（NPC-18b）：只有真送出去才计次
  if (gain === 0) {
    lines.push({ speaker: 'system', text: `（囊中并无${it.name}。）` });
  } else {
    lines.push({ speaker: 'player', text: `这一件${it.name}，还望笑纳。` });
    if (pref.hate) {
      lines.push({ speaker: 'npc', text: '……你倒是会挑。收下便是。' });
    } else if (pref.like) {
      lines.push({ speaker: 'npc', text: `「${it.name}」？难得你有心。` });
    } else {
      // V3.13（NPC-26）：送得多了，对方会点出来（可见反馈，也提示换种相处方式）
      lines.push({ speaker: 'npc', text: giftOverloadLine(npc.id) || '既是你送来的，我收下了。' });
    }
    lines.push({ speaker: 'system', text: `好感${gain > 0 ? '+' : ''}${gain}（现为 ${player.getNPCRelation(npc.id)}）。` });
  }
  return { ...base, lines, options: defaultOptions(npc.id, player.getNPCRelation(npc.id), npc.personality) };
}

/** 常规六项（赠礼结算后复原，保证还能继续交互）+ 达门槛时的求婚
 *  V3.14（NPC-18b）：叠加「按季限次」冷却——好感门槛与本季上限都满足才可用。
 */
function defaultOptions(npcId: string, rel: number, _personality: string): DialogueOption[] {
  const opts: DialogueOption[] = [
    { id: 'talk', text: '闲谈', action: 'talk' },
    cooldownGate({ id: 'ask_dao', text: '请教道统', action: 'ask_dao' }, npcId, 'consult', '请教'),
    cooldownGate(gate({ id: 'spar', text: '切磋', action: 'spar' }, rel, SPAR_REL, '切磋'), npcId, 'spar', '切磋'),
    { id: 'trade', text: '交易', action: 'trade' },
    cooldownGate({ id: 'gift', text: '赠礼', action: 'gift' }, npcId, 'gift', '赠礼'),
    { id: 'leave', text: '告辞', action: 'leave' },
  ];
  if (!npcSpouseOf(npcId)) {
    opts.push(rel >= MARRY_REL
      ? { id: 'marry', text: '求婚', action: 'marry' }
      : gate({ id: 'marry', text: '求婚', action: 'marry' }, rel, MARRY_REL, '求婚'));
  }
  return opts;
}

function getTalkLine(personality: string): string {
  const lines: Record<string, string[] | string> = {
    '刚直': ['大黎山近来妖兽频出，须当心。', '李家后辈当勤修武道。'],
    '温和': ['村中近来安稳，多亏了李家。', '天气不错，适合出门。'],
    '果决': ['有事说事，闲谈何用？', '大黎山深处有变，需留意。'],
    '狡黠': '坊市有些好货，你若有灵石……',
    '孤傲': '……没什么可说的。',
    '忠厚': '村中老人近来身子不好，唉。',
  };
  const arr = lines[personality] || lines['温和'];
  return Array.isArray(arr) ? arr[Math.floor(Math.random() * arr.length)] : arr;
}

/** V2.7：任务对话台词（NPC性格化回应） */
function getQuestLine(personality: string): string {
  const lines: Record<string, string[]> = {
    '刚直': ['此事我知之甚详，你且听好。', '既是正事，我便直说了。'],
    '温和': ['你既为此事而来，我必知无不言。', '此事说来话长，容我细讲。'],
    '果决': ['此事我略知一二，长话短说。', '想要消息，先听我说完。'],
    '狡黠': ['嘿嘿，这消息可不便宜……罢了，看在你的面子上。', '消息我有，就看你信不信了。'],
    '孤傲': ['……问吧，只此一次。', '此事与我无关，但我也听说了些。'],
    '忠厚': ['哎呀，你算问对人了。', '这事我知道，村里的老人都清楚。'],
  };
  const arr = lines[personality] || lines['温和'];
  return arr[Math.floor(Math.random() * arr.length)];
}

/**
 * V3.12（NPC-36）：道统台词改由 `data/dao_lines.ts` 统一供给（58 果位全覆盖）。
 * 此前只有 4 个道统有专属文案，其余 54 果位回落到通用句。
 */
function getDaoLine(npc: any): string {
  return lineForDao(npc?.dao).text;
}
