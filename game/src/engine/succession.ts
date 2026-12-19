/**
 * succession.ts — 势力首领更迭与继承链（V3.16 · NPC-32）
 *
 * 问题：`data/npc_cards.ts` 里有 5 处 `deathHandling.inheritTo`（司元白→迟尉、李通崖→李尺泾…），
 * **全库零消费**。于是原著人物一死，其位就空着、指向他的任务步骤永远卡死（死链任务）。
 *
 * 设计（按 GDD-10 §5 死亡处置矩阵的三档 fallback）：
 *   · `inherit`  —— 继任者接位：移到原位、写入重定向表；任务/场景解析经 `resolveNpcTarget` 穿透继承链；
 *   · `decay`    —— 势力好感衰减（天下演化口径，非玩家交互）；
 *   · `revenge`  —— 结怨留痕：亲族对死者的仇隙与「此事未了」的世界旗标（供 NPC 主动上门质问消费）；
 *   · 继任者缺位或已故时**退化为 decay 并明说"其位虚悬"**，不静默、不装成功。
 *
 * 纪律：本模块只负责"人死了之后世界怎么接续"，不负责讣告（那是 `obituaryOf`）与玩家好感传播
 * （那是 `propagateNpcDeath`），三件事各归其位，避免同一后果写两遍。
 */
import { usePlayerStore } from '@/stores/player';
import { getNPC, NPCS } from '@/data/npcs';
import { cardMetaOf } from '@/data/npc_cards';
import { getNPCRuntimes } from './npc_ai';
import { adjustBond } from './relationship';
// V3.18（T4）：席位注册表——死亡时释放占位者的席次
import { useWorldStore } from '@/stores/world';

export type SuccessionKind = 'inherit' | 'decay' | 'revenge' | 'none';

export interface SuccessionResult {
  kind: SuccessionKind;
  /** 实际接位者（仅 inherit 且继任者在世时有值） */
  successor?: string;
  logs: string[];
}

/** decay 档：亲族/同门对玩家的好感衰减幅度 */
export const DECAY_RELATION_DELTA = -3;
/**
 * decay 档为什么不写 `factions.ts` 的势力好感、也不动玩家声望：
 *   ① 人物卡的 `faction`（'lijia' / 'qingchi' / 'luoxiashan'…）与 `factions.ts` 的势力 id
 *      （'fc_1' / 'fc_24'…）是**两套互不相通的口径**，硬做映射只会凭空造出一张易腐的对照表；
 *   ② 玩家声望已由战斗（胜 +5）与事件各自结算，此处再插一脚会让"同一件事两次改声望"，
 *      且语义含混（杀妖兽也扣声望？）。
 * 故 decay 落在**口径唯一且可观测**的一处：死者亲族/同门对玩家的好感（npcRelations）。
 */
export const REVENGE_BOND_DELTA = -10;
/** 继承链解析最大跳数（防 A→B→A 的环） */
const MAX_HOPS = 4;
/** 结怨传播人数上限（防"一宗全记恨"刷屏；亲族优先占用名额） */
export const MAX_REVENGE_KIN = 6;

/** 直接继任者（死亡重定向表的单跳读取） */
export function successorOf(npcId: string): string | undefined {
  return usePlayerStore().npcSuccessor?.[npcId];
}

/**
 * 任务/场景目标解析的唯一出口：`A 死 → B 接位` 之后，凡引用 A 的地方都应落到 B 头上。
 * 穿透多级继承（A→B→C），并带跳数上限防环。
 *
 * 未有任何继承记录时**零开销直接返回原值**（`stepDone` 等高频路径会调用它）。
 */
export function resolveNpcTarget(npcId: string): string {
  const table = usePlayerStore().npcSuccessor;
  if (!table) return npcId;
  let cur = npcId;
  for (let i = 0; i < MAX_HOPS; i++) {
    const next = table[cur];
    if (!next || next === cur) break;
    cur = next;
  }
  return cur;
}

/** 某目标是否应视为"该 NPC 本人或其后继者" */
export function isNpcOrSuccessor(target: string, npcId: string): boolean {
  return target === npcId || resolveNpcTarget(target) === npcId || resolveNpcTarget(npcId) === target;
}

/**
 * 死者的亲族/师友 + 同门（用于结怨传播与"谁会上门质问"）。
 *
 * 口径：先收亲族（配偶/父母/子女/关系表），再用**同势力同门**补足名额——
 * 原著里"一人横死、一宗记仇"是常态；只用亲缘会出现"死者孤身则无人追究"的死角
 * （而 `luoxia_dizi` 这类卡恰好只有同门）。上限 6 人，避免全员刷屏。
 */
function kinOf(npcId: string, runtimes: Record<string, { alive: boolean; spouse?: string; parentId?: string; parentIds?: string[] }>): string[] {
  const npc = getNPC(npcId);
  const out = new Set<string>();
  const rt = runtimes[npcId];
  if (rt?.spouse) out.add(rt.spouse);
  if (rt?.parentId) out.add(rt.parentId);
  for (const p of rt?.parentIds || []) out.add(p);
  for (const id in runtimes) {
    const r = runtimes[id];
    if (id === npcId || !r.alive) continue;
    if (r.spouse === npcId || r.parentId === npcId || (r.parentIds || []).includes(npcId)) out.add(id);
  }
  for (const n of NPCS) {
    if (n.id === npcId) continue;
    for (const rel of n.relations || []) {
      if (rel.kind === '仇敌') continue;
      const target = NPCS.find(x => x.id === rel.target || x.name === rel.target);
      if (target?.id === npcId) out.add(n.id);
    }
    for (const rel of npc?.relations || []) {
      if (rel.kind === '仇敌') continue;
      const target = NPCS.find(x => x.id === rel.target || x.name === rel.target);
      if (target?.id === n.id) out.add(n.id);
    }
  }
  // 同门补足（亲族优先占名额）
  const factionId = cardMetaOf(npcId).faction;
  if (factionId && factionId !== 'none' && out.size < MAX_REVENGE_KIN) {
    for (const n of NPCS) {
      if (out.size >= MAX_REVENGE_KIN) break;
      if (n.id === npcId || out.has(n.id)) continue;
      if (cardMetaOf(n.id).faction !== factionId) continue;
      if (!runtimes[n.id]?.alive) continue;
      out.add(n.id);
    }
  }
  return [...out].filter(id => !!runtimes[id]?.alive && !!getNPC(id)).slice(0, MAX_REVENGE_KIN);
}

/** decay 档：亲族/同门好感的下滑（decay 分支与"继任者缺位"共用） */
function applyDecay(npcId: string, year: number, runtimes: Record<string, { alive: boolean; spouse?: string; parentId?: string; parentIds?: string[] }>, logs: string[]): void {
  const npc = getNPC(npcId);
  if (!npc) return;
  const player = usePlayerStore();
  const kin = kinOf(npcId, runtimes);
  for (const id of kin) player.adjustNPCRelation(id, DECAY_RELATION_DELTA);
  const kinNote = kin.length
    ? `其亲族与同门（${kin.map(id => getNPC(id)?.name || id).join('、')}）与你疏远了几分`
    : '其门中人烟渐稀，再无人替你说话';
  logs.push(`【势衰】${npc.name}既殁，${kinNote}。`);
  void year;
}

/**
 * NPC 死亡后的世界接续（**唯一入口**）。
 *
 * 调用点：年度推演的三个死亡出口（原著命数 / 寿元意外 / 破境身死）+ 致死战结算。
 * @returns 处置结果（kind + 接位者 + 可入纪事的文案）
 */
export function handleNpcDeathSuccession(npcId: string, year: number): SuccessionResult {
  const player = usePlayerStore();
  const npc = getNPC(npcId);

  // V3.18（T4）：**第五个死亡出口**——席位释放。占位者身故，其席次复归空悬（世界有记忆）。
  // 放在最前：即使此人无人物卡元数据（后续会 early return），席位也必须归还，否则席位表会腐烂。
  {
    const world = useWorldStore();
    let released = world.releaseSeats(npcId);
    if (npc?.name) released += world.releaseSeats(npc.name);
    if (released > 0) {
      player.addLog(`【席位空悬】${npc?.name || npcId}身故，其占的 ${released} 个席次复归空悬，天下又添几分变数。`, 'world');
    }
    // V3.20（T8）：权柄随人亡而失（与席位释放**同事务**）——先于夺取语义之外兜底：
    //   致死战里胜者已先行夺走权柄，故此处释放的是"无人夺取的那部分"（原著：位格无所归则散）。
    let authReleased = world.releaseAuthorities(npcId);
    if (npc?.name) authReleased += world.releaseAuthorities(npc.name);
    if (authReleased > 0) {
      player.addLog(`【权柄失主】${npc?.name || npcId}既殁，其所持 ${authReleased} 柄权柄无所归，散归天地。`, 'world');
    }
  }

  const handling = cardMetaOf(npcId).deathHandling;
  if (!npc || !handling) return { kind: 'none', logs: [] };

  const runtimes = getNPCRuntimes() || {};
  const logs: string[] = [];

  // ---- inherit：继任者接位，任务目标经重定向表穿透 ----
  if (handling.fallback === 'inherit') {
    const sid = handling.inheritTo;
    // 自承其位（如萧初庭真灵藏匿登名石）无重定向意义——按"其位虚悬"处理，避免写出 A→A 的环
    const succ = sid && sid !== npcId ? getNPC(sid) : undefined;
    const succRt = sid && sid !== npcId ? runtimes[sid] : undefined;
    if (sid && succ && succRt?.alive) {
      if (!player.npcSuccessor) player.npcSuccessor = {};
      player.npcSuccessor[npcId] = sid;
      // 接位：继任者移到原 NPC 的所在，取消其临时落位
      succRt.location = runtimes[npcId]?.location ?? succRt.location;
      succRt.locationUntil = 0;
      logs.push(`【承继】${npc.name}既殁，${npc.role}之位由${succ.name}接续。`);
      player.addLog(logs[logs.length - 1], 'world');
      // 师承关系落账：继任者与死者的关系转为「师徒」（承其衣钵）
      adjustBond(sid, npcId, 10, '师徒', year);
      return { kind: 'inherit', successor: sid, logs };
    }
    // 继任者缺位/已故：明说"其位虚悬"，并退化为势衰（绝不假装接位成功）
    const missing = sid ? (succ?.name || sid) : '后人';
    logs.push(`【承继】${npc.name}既殁，${missing}不在人世，${npc.role}之位虚悬。`);
    player.addLog(logs[logs.length - 1], 'world');
    applyDecay(npcId, year, runtimes as never, logs);
    if (logs.length > 1) player.addLog(logs[logs.length - 1], 'world');
    return { kind: 'decay', logs };
  }

  // ---- decay：声望 + 亲族/同门好感下滑 ----
  if (handling.fallback === 'decay') {
    applyDecay(npcId, year, runtimes as never, logs);
    if (logs.length) player.addLog(logs[logs.length - 1], 'world');
    return { kind: 'decay', logs };
  }

  // ---- revenge：结怨留痕（亲族记恨 + 「此事未了」世界旗标） ----
  const kin = kinOf(npcId, runtimes as never);
  for (const id of kin) adjustBond(id, npcId, REVENGE_BOND_DELTA, '仇敌', year);
  if (!player.worldFlags) player.worldFlags = {};
  player.worldFlags[`revenge_${npcId}`] = year;
  logs.push(kin.length
    ? `【结怨】${npc.name}之死，${kin.map(id => getNPC(id)?.name || id).join('、')}誓要追究——此事未了。`
    : `【结怨】${npc.name}死得不明不白，此事未了。`);
  player.addLog(logs[logs.length - 1], 'world');
  return { kind: 'revenge', logs };
}

/**
 * 「有未了结的仇怨」的死者 → 其亲族映射（`kinId → victimId`）。
 *
 * 供 NPC 主动对话消费（NPC-28 的寻仇分支）：一次构建、循环内查表，
 * 避免在年度循环里对每个 NPC 反复解析体系化数据（性能纪律）。
 */
export function pendingRevengeKin(): Record<string, string> {
  const player = usePlayerStore();
  const flags = player.worldFlags;
  if (!flags) return {};
  const out: Record<string, string> = {};
  const runtimes = getNPCRuntimes() || {};
  for (const key of Object.keys(flags)) {
    if (!key.startsWith('revenge_')) continue;
    const victimId = key.slice('revenge_'.length);
    const kin = kinOf(victimId, runtimes as never);
    for (const id of kin) out[id] = victimId;
  }
  return out;
}

/** 该 NPC 是否有未了结的仇怨（供 UI/测试查询） */
export function hasPendingRevenge(victimId: string): boolean {
  return !!usePlayerStore().worldFlags?.[`revenge_${victimId}`];
}
