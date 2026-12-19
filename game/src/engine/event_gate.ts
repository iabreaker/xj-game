/**
 * engine/event_gate.ts — 事件条件判定器（V3.23 · 阶段 B · 用户意见 1.4）
 *
 * 纯函数层：**不碰任何 store**，上下文由调用方（`stores/event.ts`）装配后传入。
 * 这样做有两个好处：① 门禁可以直接构造"玩家画像"来断言规则可达性，不必把游戏跑起来；
 * ② 随机源以 `rnd` 参数注入，断言可固定序列（项目纪律：随机数只包住"判定那一刻"）。
 *
 * 判定三关（顺序即语义）：
 *   ① 条件是否匹配（`matchesCondition`）
 *   ② 冷却/一次性是否已用尽（`isRuleSpent`）
 *   ③ 池级年度概率 + 池内按权重抽取（`pickRule`）
 */
import type { EventCondition, EventRule, EventPool } from '@/data/event_rules';

/** 判定上下文：一份"玩家画像"（门禁可任意构造） */
export interface EventContext {
  year: number;
  season: number;
  faction?: string;
  dao?: string;
  realm: number;
  /** 世界旗标（`player.worldFlags`） */
  flags?: Record<string, boolean | number>;
  /** 与各人好感（`player.npcRelations`） */
  relations?: Record<string, number>;
  /** 规则留痕（`player.eventRuleLog`）：ruleId → { year, count } */
  log?: Record<string, { year: number; count: number }>;
}

/** 该条件用到了哪些维度（门禁据此断言"每条规则至少一个条件维度"） */
export function conditionDimensions(c: EventCondition | undefined): string[] {
  if (!c) return [];
  const keys: (keyof EventCondition)[] = [
    'faction', 'dao', 'realmMin', 'realmMax', 'yearMin', 'yearMax',
    'flags', 'flagAbsent', 'npcRelation', 'season',
  ];
  return keys.filter(k => c[k] !== undefined);
}

/**
 * 条件匹配。**全部维度之间是与关系**；未填写的维度不参与判定。
 * 数组型维度：玩家只需命中其一（如 `dao: ['taiyin','yuzhen']` 表示"修太阴或玉真皆可"）。
 */
export function matchesCondition(c: EventCondition | undefined, ctx: EventContext): boolean {
  if (!c) return true;                       // 无条件 = 恒真（门禁会拦住这种规则）
  if (c.faction && !(ctx.faction && c.faction.includes(ctx.faction))) return false;
  if (c.dao && !(ctx.dao && c.dao.includes(ctx.dao))) return false;
  if (c.realmMin !== undefined && ctx.realm < c.realmMin) return false;
  if (c.realmMax !== undefined && ctx.realm > c.realmMax) return false;
  if (c.yearMin !== undefined && ctx.year < c.yearMin) return false;
  if (c.yearMax !== undefined && ctx.year > c.yearMax) return false;
  if (c.season && !c.season.includes(ctx.season)) return false;
  if (c.flags?.length) {
    for (const f of c.flags) if (!ctx.flags?.[f]) return false;
  }
  if (c.flagAbsent?.length) {
    for (const f of c.flagAbsent) if (ctx.flags?.[f]) return false;
  }
  if (c.npcRelation) {
    const v = ctx.relations?.[c.npcRelation.id] ?? 0;
    if (c.npcRelation.min !== undefined && v < c.npcRelation.min) return false;
    if (c.npcRelation.max !== undefined && v > c.npcRelation.max) return false;
  }
  return true;
}

/** 冷却 / 一次性是否已用尽（true = 本次不可再触发） */
export function isRuleSpent(rule: EventRule, ctx: EventContext): boolean {
  const rec = ctx.log?.[rule.id];
  if (!rec) return false;
  if (rule.once) return true;
  if (rule.cooldownYears === undefined) return false;
  return ctx.year - rec.year < rule.cooldownYears;
}

/** 条件与冷却都通过的全部候选规则 */
export function candidateRules(rules: EventRule[], ctx: EventContext): EventRule[] {
  return rules.filter(r => matchesCondition(r.condition, ctx) && !isRuleSpent(r, ctx));
}

/**
 * 从池中抽一条规则。
 *
 * @param pool   规则池（条件来自 `pool.rules`，年度概率来自 `pool.annualChance`）
 * @param rnd    随机源（注入以便断言固定序列；**只在此函数内消费**）
 * @returns 命中的规则；未触发（概率未中 / 无候选）时为 null
 */
export function pickRule(pool: EventPool, ctx: EventContext, rnd: () => number): EventRule | null {
  const cands = candidateRules(pool.rules, ctx);
  if (!cands.length) return null;
  if (rnd() >= pool.annualChance) return null;      // 池级年度概率
  const total = cands.reduce((s, r) => s + Math.max(0, r.weight), 0);
  if (total <= 0) return null;
  let x = rnd() * total;                            // 池内按权重抽取
  for (const r of cands) {
    x -= Math.max(0, r.weight);
    if (x <= 0) return r;
  }
  return cands[cands.length - 1];                   // 浮点兜底
}

/** 写留痕（调用方在事件真正触发后调用；返回新对象，避免原地改） */
export function markFired(
  log: Record<string, { year: number; count: number }> | undefined,
  ruleId: string,
  year: number,
): Record<string, { year: number; count: number }> {
  const next = { ...(log || {}) };
  const prev = next[ruleId];
  next[ruleId] = { year, count: (prev?.count || 0) + 1 };
  return next;
}
