/**
 * relation_rules.ts — 好感档位与漂移规则（V3.16 · NPC-18a）
 *
 * 抽成**零依赖的纯常量模块**：`stores/player.ts`（写入时裁上限）、`engine/relationship.ts`
 * （年度漂移 + 档位查询）两头都要用，放在任何一侧都会形成 store ↔ engine 的循环引用。
 *
 * 数据来源：GDD-10 §4.2 关系档位表 + §4.4 交互冷却（冷却口径见 npc_memory.SEASON_LIMITS）。
 */

/** 好感档位（0-100）。`getRelationLevel` 按区间取用，边界为闭区间。 */
export const RELATION_LEVELS = [
  { min: 0, max: 10, name: '仇敌', desc: '主动攻击/拒绝一切交互' },
  { min: 11, max: 25, name: '厌恶', desc: '拒绝交易/切磋/组队' },
  { min: 26, max: 40, name: '疏远', desc: '勉强交互/价格上浮50%' },
  { min: 41, max: 60, name: '普通', desc: '正常交互' },
  { min: 61, max: 80, name: '友善', desc: '价格优惠20%/可组队历练' },
  { min: 81, max: 95, name: '亲密', desc: '可结为道侣/传授术法' },
  { min: 96, max: 100, name: '生死之交', desc: '永久盟约/危急时主动来援' },
] as const;

/** 生死之交档位下限（与 RELATION_LEVELS 的 96 档一致——改档位必须同步改此处） */
export const INTIMATE_MIN = 96;
/** 生死之交同时存在人数上限（GDD-10 §4.2：「亲密名录不超过 5 人」） */
export const INTIMATE_MAX = 5;
/** 名额被裁时回落到该值（即「亲密」档顶格，不直接跌到友善） */
export const INTIMATE_DEMOTE_TO = INTIMATE_MIN - 1;
/** 年度漂移幅度（长期不往来，每年回落 1 点） */
export const RELATION_DRIFT_PER_YEAR = 1;
/**
 * 漂移下限（回到「普通」档顶格即止，不再下滑）。
 *
 * 设计取舍：好感衰减模拟的是**生疏**而非**交恶**——长期不往来会让亲密的人回到普通，
 * 但不会把路人变成仇敌。故 ① ≤ 该值不再衰减（仇敌/厌恶不会因时间更恨）；
 * ② ≥ 100 不再衰减（满值代表铁杆之交）；③ 只有「有过往来记录」的 NPC 才衰减
 * （从未打过交道的静态初始值不动，避免开局几年内全村好感同时下滑）。
 */
export const RELATION_DRIFT_FLOOR = 50;
