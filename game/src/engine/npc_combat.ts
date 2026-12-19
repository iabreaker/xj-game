/**
 * engine/npc_combat.ts — NPC 战力快照（V3.11 · NPC-19/20/21）
 *
 * 为什么单独成像：
 *   《NPC系统分析报告 v1.1》§4.2 指出——NPC 战力此前分散在 `stores/combat.ts` 的三处
 *   （境界取 HP / 静态 spells 池 / 敌方伤害公式），且**境界可成长而技能池不成长**：
 *   紫府、金丹乃至道胎的 NPC 只带 `jinguang`（胎息小术），单回合输出与练气修士无异；
 *   同时非攻击术法进入敌方抽招池后只写一行日志，等于白扔一回合。
 *
 * 本模块是**唯一**的战力口径来源：战斗界面、敌方回合、平衡回归脚本共用它，
 * 避免「公式分三处、谁改谁不知道」。它只做**读取与归一化**，不写任何状态。
 */
import { getNPC } from '@/data/npcs';
import { realmOf } from '@/data/realms';
import { getSpell } from '@/data/spells';
import { getShentong, battleParamsOf, battleEffectOf } from '@/data/shentong';
import { faqiBonusOf } from '@/data/faqi-full';
import { getNPCRuntimes } from './npc_ai';

/** 敌方可用的一招（普通术法与神通统一折算为同一形态） */
export interface NpcAttack {
  id: string;
  name: string;
  /** 施展后对玩家造成的伤害基数（未计境界战力加成、法器与克制） */
  power: number;
  cd: number;
  cost: number;
  kind: 'spell' | 'shentong';
}

/** 敌方辅助技（V3.11：有真实效果才允许进池，见 combat.enemyTurn） */
export interface NpcSupport {
  id: string;
  name: string;
  kind: 'shield' | 'heal';
  value: number;
  cd: number;
}

export interface NpcCombatProfile {
  npcId: string;
  name: string;
  realm: number;
  minor: number;
  hp: number;
  /** 境界基础战力（realms.power） */
  power: number;
  attacks: NpcAttack[];
  supports: NpcSupport[];
  faqi: { attack: number; defense: number; spell: number; name?: string };
  /** 单回合期望伤害（未计道统克制；含法器术法加成） */
  expectedDamage: number;
  hasValidAttack: boolean;
  /** 战力口径异常（供 UI 提示与回归门禁使用） */
  warnings: string[];
}

/**
 * NPC-22 软境界压制：所有境界差修正只允许从此表取值。
 *
 * **语义（务必按此读表）**：`gap = attackerTier - defenderTier`，正数 = 出手者境界更高。
 *   · `dealt` = 该出手者的**气机倍率**（战斗伤害链唯一消费的字段）。
 *     高境方 < 1（出手被收束），低境方 > 1（出手得补偿）。
 *   · `taken` = `dealt[-gap]`，即「对手在同 gap 下的气机倍率」——纯展示用，不参与伤害计算。
 *     取值可自校验：`taken[g] === dealt[-g]`。
 *
 * **为什么低境补偿要那么大（−2 档 3.75、−4 档 4.35）**：境界之间是**成倍的底子差**
 * （战力 12→35→100、生机 130→220→400），不是线性小差。要让跨境的战斗仍有胜算，
 * 补偿必须随差距放大；这也是本表唯一的调参入口——道统克制、法器、机缘都在表外独立结算。
 * 因此本表不读作「伤害加成」，而读作「把底子差抹回多少」：**劣势越深，补偿越大**。
 *
 * 曲线由 `npm run check:npc-combat` 实测标定（60 样本/格）：
 *   · 跨一境均值 11.7%（落 GDD-02 的 5%~40% 窗口，单局最高 47%）
 *   · 跨二境均值 12.2%（落 (0%, 50%] 窗口，单局最高 37%）
 * 另配 `REALM_PRESSURE_JITTER` 斗法起伏，避免临界越阶战退化成确定性赛跑。
 */
export const SOFT_REALM_PRESSURE: Record<number, { dealt: number; taken: number; label: string }> = {
  [-4]: { dealt: 4.35, taken: 0.24, label: '天堑（仍可借机破局）' },
  [-3]: { dealt: 4.05, taken: 0.30, label: '极大劣势' },
  [-2]: { dealt: 3.74, taken: 0.41, label: '大境压制' },
  [-1]: { dealt: 1.44, taken: 0.68, label: '一境劣势' },
  [0]: { dealt: 1, taken: 1, label: '同境' },
  [1]: { dealt: 0.68, taken: 1.44, label: '一境优势' },
  [2]: { dealt: 0.41, taken: 3.74, label: '大境优势' },
  [3]: { dealt: 0.30, taken: 4.05, label: '极大优势' },
  [4]: { dealt: 0.24, taken: 4.35, label: '天堑' },
};

const REALM_ORDER = [0, 1, 7, 8, 9, 10, 11, 12, 13, 14];

/** 将非连续境界等级转换为“大境序号差”。 */
export function realmTierIndex(level: number): number {
  const idx = REALM_ORDER.findIndex(x => x === level);
  if (idx >= 0) return idx;
  let best = 0;
  for (let i = 0; i < REALM_ORDER.length; i++) {
    if (REALM_ORDER[i] <= level) best = i;
  }
  return best;
}

export function realmGapOf(attackerRealm: number, defenderRealm: number): number {
  return Math.max(-4, Math.min(4, realmTierIndex(attackerRealm) - realmTierIndex(defenderRealm)));
}

export function pressureOf(attackerRealm: number, defenderRealm: number) {
  return SOFT_REALM_PRESSURE[realmGapOf(attackerRealm, defenderRealm)];
}

/**
 * NPC-22：斗法起伏（±12%）。
 *
 * 为什么需要它：压制倍率若被当成确定性乘数，跨境战会退化成「赛跑」——实测同一张表
 * 在 `dealt[-1]` 由 1.40 调到 1.45 时，30 场样本的胜率会从 0% 直接翻到 43%，
 * 中间不存在可用的过渡带。那样得到的「5%~40% 窗口」只是运气，换个种子即漂移。
 * 给每次出手加**有界浮动**后，临界越阶战才成为真正的概率事件：
 * 低境并非必胜也非必败，仍需靠道统克制、法器与临阵取舍去争那几成胜算。
 *
 * 纪律：浮动只作用于**伤害倍率**，不改变 `SOFT_REALM_PRESSURE` 的取值——调参仍只改表。
 * @param roll 测试注入用（0~1）；缺省取随机
 */
export const REALM_PRESSURE_JITTER = 0.12;

const clampRoll = (roll: number) => Math.max(0, Math.min(1, roll));
const swingOf = (roll: number) => (clampRoll(roll) - 0.5) * 2 * REALM_PRESSURE_JITTER;

/** 气机倍率（**道行手段**：术法 / 神通）。低境 > 1 为补偿，高境 < 1 为收束。 */
export function pressureDamageMultiplier(
  attackerRealm: number,
  defenderRealm: number,
  roll: number = Math.random(),
): number {
  const base = pressureOf(attackerRealm, defenderRealm).dealt;
  return base * (1 + swingOf(roll));
}

/**
 * V3.20（T9）：斗法「意象先手」——战场意象契合己道者，**首回合**攻势 +10%。
 * 原著依据【A】：「占尽阵格意象的优势」（斗法看阵格意象）。
 * 出口分离原则同 `pressureDamageMultiplier`：本函数只吐倍率，调用方负责相乘与显示，
 * 便于门禁单独断言口径、也便于日后调整而不牵动战斗主流程。
 */
export const IMAGERY_FIRST_STRIKE = 0.10;
export function imageryStrikeMultiplier(hitCount: number, turn: number): number {
  return (turn === 1 && hitCount > 0) ? 1 + IMAGERY_FIRST_STRIKE : 1;
}

/**
 * 气机倍率（**凡俗拳脚**）。
 *
 * 与术法口径的唯一差别：**无气机者不获补偿**。判据取该境战力（`realmOf(realm).power`）——
 * 凡人 power = 0，即「未曾开窍，无气机可言」。高境收束对所有人生效。
 *
 * 依据（实测反例）：若让拳脚也吃低境补偿，会出现两类荒谬战果——
 *   ① 凡人一拳 7.5 反超练气月华剑气 6.4 ⇒「凡人徒手压练气」；
 *   ② 胎息修士普攻被抬高后反超自身本命术法 ⇒ 越阶战退化成「拼兵器」。
 * 而**修士之间**的拳脚补偿必须保留：练气挑筑基时灵力（MP）只够放两三道术法，
 * 余下回合全靠拳脚周旋——砍掉它，跨一境窗口会直接归零（实测 16.8% → 0%）。
 *
 * 注意：**先封顶再起伏**，而非先起伏再封顶——否则同境（base = 1）会被单侧截断。
 */
export function pressureMeleeMultiplier(
  attackerRealm: number,
  defenderRealm: number,
  roll: number = Math.random(),
): number {
  const raw = pressureOf(attackerRealm, defenderRealm).dealt;
  const hasQi = realmOf(attackerRealm).power > 0;
  const base = hasQi ? raw : Math.min(1, raw);
  return base * (1 + swingOf(roll));
}

export interface CombatPreview {
  enemyId: string;
  enemyName: string;
  playerRealm: number;
  enemyRealm: number;
  gap: number;
  label: string;
  playerDamageMultiplier: number;
  enemyDamageMultiplier: number;
  playerTtk: { min: number; max: number };
  enemyTtk: { min: number; max: number };
  threat: '低' | '中' | '高' | '极高';
  warning: string;
}

/** 入口预览使用的静态估算；不改战斗状态，不承诺命定胜负。 */
export function combatPreviewOf(
  enemyId: string,
  playerRealm: number,
  playerDamage = Math.max(1, realmOf(playerRealm).power * 0.3 + 4),
): CombatPreview | null {
  const profile = npcCombatProfileOf(enemyId);
  if (!profile) return null;
  const pressure = pressureOf(playerRealm, profile.realm);
  const playerPerTurn = Math.max(1, playerDamage * pressure.dealt);
  const enemyPerTurn = Math.max(1, profile.expectedDamage * pressureOf(profile.realm, playerRealm).dealt);
  const playerTtk = Math.max(1, Math.ceil(profile.hp / playerPerTurn));
  const enemyTtk = Math.max(1, Math.ceil(realmOf(playerRealm).vitality / enemyPerTurn));
  const gap = realmGapOf(playerRealm, profile.realm);
  const threat: CombatPreview['threat'] = gap >= 2 || enemyTtk <= 3 ? '极高' : gap === 1 || enemyTtk <= 6 ? '高' : gap === 0 ? '中' : '低';
  const warning = gap > 0
    ? `对方高出${gap}个大境，境界压制明显；道统克制、法器与机缘仍可破局。`
    : gap < 0
      ? `你低${-gap}个大境，软压制已生效，仍不可轻视对方术法。`
      : '同境相逢，胜负取决于术法、法器与临阵取舍。';
  return {
    enemyId, enemyName: profile.name, playerRealm, enemyRealm: profile.realm, gap,
    label: pressure.label, playerDamageMultiplier: pressure.dealt,
    enemyDamageMultiplier: pressureOf(profile.realm, playerRealm).dealt,
    playerTtk: { min: Math.max(1, Math.floor(playerTtk * 0.8)), max: Math.ceil(playerTtk * 1.25) },
    enemyTtk: { min: Math.max(1, Math.floor(enemyTtk * 0.8)), max: Math.ceil(enemyTtk * 1.25) },
    threat, warning,
  };
}

/**
 * 无有效攻击技时的本命强攻基数——**固定低值，不随境界放大**。
 *
 * 设计口径：没有成法在身者只能以本命之力硬撼，其威力应低于任何一招正规术法，
 * 否则会出现「空手高境比有术法的同境更强」的反直觉结果（实测：realm8 兜底 21 > 正规首招 4）。
 * 境界战力（`realm.power × 0.3`）本就在公式里对所有人生效，不需要兜底再乘一次倍率。
 */
export function innateStrikeOf(_realm: number): number {
  return 3;
}

/**
 * 生成 NPC 战力快照。
 * @param npcId NPC id
 * @param realmOverride 覆盖境界（默认取运行时，无运行时回退静态卡）
 */
export function npcCombatProfileOf(npcId: string, realmOverride?: number): NpcCombatProfile | null {
  const npc = getNPC(npcId);
  if (!npc) return null;
  const rt = getNPCRuntimes()?.[npcId];
  const realm = realmOverride ?? rt?.realm ?? npc.realm;
  const r = realmOf(realm);

  const attacks: NpcAttack[] = [];
  const supports: NpcSupport[] = [];
  const warnings: string[] = [];

  // ---- 普通术法：① 仅攻击类（非攻击术法不得占敌方行动） ② 按境界过滤（越阶不可用）----
  const declared: string[] = npc.spells || [];
  let filteredByRealm = 0;
  for (const id of declared) {
    const sp = getSpell(id);
    if (!sp) continue;
    if (sp.realm > realm) { filteredByRealm++; continue; }
    const isAttack = (sp.effect?.type || 'damage') === 'damage';
    if (isAttack) {
      attacks.push({ id, name: sp.name, power: sp.power, cd: sp.cd, cost: sp.cost, kind: 'spell' });
    } else if (sp.effect?.type === 'shield' || sp.effect?.type === 'heal') {
      // V3.11：护盾/治疗**已实现真实效果**，才允许进敌方池（此前只写日志）
      supports.push({
        id, name: sp.name,
        kind: sp.effect.type,
        value: sp.effect.value || 0,
        cd: sp.cd,
      });
    }
    // buff / special 仍不入池（无战斗语义）
  }

  // ---- V3.11：紫府以上并入其已证神通（数据来自运行时，非杜撰）----
  for (const stId of rt?.shentong || []) {
    if (!stId) continue;
    const st = getShentong(stId);
    if (!st) continue;
    const bp = battleParamsOf(st);
    const sub = battleEffectOf(st.cat);
    attacks.push({ id: stId, name: st.name, power: bp.value, cd: bp.cd, cost: bp.cost, kind: 'shentong' });
    if (sub === 'shield') {
      supports.push({ id: stId, name: st.name, kind: 'shield', value: bp.subValue, cd: bp.cd });
    } else if (sub === 'recover') {
      supports.push({ id: stId, name: st.name, kind: 'heal', value: bp.subValue, cd: bp.cd });
    }
  }

  const faqi = faqiBonusOf(npc.equipment?.weapon);
  const hasValidAttack = attacks.length > 0;
  if (!hasValidAttack) warnings.push('NO_ATTACK_SPELL');
  if (filteredByRealm > 0) warnings.push(`REALM_FILTERED:${filteredByRealm}`);

  // 高境却只有低阶术法（且未证神通）——境界与招式脱节的典型信号
  const bestSpellPower = attacks.filter(a => a.kind === 'spell').reduce((m, a) => Math.max(m, a.power), 0);
  if (realm >= 9 && attacks.every(a => a.kind === 'spell') && bestSpellPower <= 12) {
    warnings.push('UNDERTIERED_SPELLS');
  }

  const base = hasValidAttack
    ? attacks.reduce((s, a) => s + a.power, 0) / attacks.length
    : innateStrikeOf(realm);
  const expectedDamage = Math.floor((base + r.power * 0.3) * (1 + faqi.spell));

  return {
    npcId, name: npc.name, realm, minor: rt?.minor ?? npc.minor,
    hp: r.vitality, power: r.power,
    attacks, supports, faqi,
    expectedDamage,
    hasValidAttack,
    warnings,
  };
}
