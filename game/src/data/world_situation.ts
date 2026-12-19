/**
 * world_situation.ts — 天下态势（V3.5 重构，替代原「势力交际」）
 *
 * 设计口径（需求 4.2）：
 *   1. 势力一览 = 以舆图地点为准（data/map.ts MAP_FACTIONS），与地图中展示的地点严格一致；
 *   2. 剔除「人物型势力」（以真人/真君/娘娘/仙人等个人名号立目的条目）；
 *   3. 以原著关系底本（data/factions.ts + data/faction-detail.ts）按名称补充道统/级别/关系描述；
 *   4. 不再提供任何「势力交互选项」（交好/进贡/通商/联姻/结盟/求援/宝库求宝）——天下态势只做观览与推演；
 *   5. 天下人物 = 紫府级 / 真君级计数，可展开查看具体人物详情（data/world_figures.ts，源自 human.json）。
 */
import {
  MAP_FACTIONS, MAP_REGIONS, mapFactionLevel,
  type MapFaction, type MapRegionId,
} from './map';
import { FACTIONS, LEVEL_NAMES, type Faction, type FactionLevel } from './factions';
import { getFactionDetail } from './faction-detail';
import {
  WORLD_FIGURES, FIGURE_COUNTS, figuresByTier, junFigures, searchFigures,
  type WorldFigure, type FigureTier,
} from './world_figures';

export type { WorldFigure, FigureTier };
export { WORLD_FIGURES, FIGURE_COUNTS, figuresByTier, junFigures, searchFigures };

/** 势力一览条目（与舆图地点一一对应） */
export interface SituationFaction {
  id: string;                 // 稳定键：优先 factions.ts 的 fc_N，否则舆图 fac_xxx
  mapId: string;              // 舆图节点 id（fac_xxx，对应 SVG data-id）
  name: string;               // 名称（与舆图一致）
  category: string;           // 舆图类型：宗门/家族/国家/妖属/海域/…
  level: FactionLevel;
  levelCn: string;
  region: MapRegionId;
  regionCn: string;           // 北方/蜀地/南方/海外
  daoCn?: string;             // 道统（原著）
  desc: string;               // 关系描述（原著口径）
  goodwill: number;           // 原著初始好感
  stanceCn: string;           // 初始关系（中立/同盟/敌对/紧张/友善/交好/亲密）
  hasScene: boolean;          // 是否已辟可前往场景
}

/**
 * 势力名归一（舆图名 ↔ 原著关系底本名）
 * 只解决「同一势力两种写法」，不做跨势力合并。
 */
const NAME_ALIAS: Record<string, string> = {
  大鸱葵观: '大鸺葵观',
  万昱剑门: '剑门·万昱剑门',
  司马氏: '司马家',
  望月李氏: '望月湖·李家',
  白邙都仙道: '白邺都仙道',
};

/** 反查：原著底本名 → 舆图名（名异实同，判「是否上舆图」时用） */
const ALIAS_TO_MAP_NAME: Record<string, string> = Object.fromEntries(
  Object.entries(NAME_ALIAS).map(([mapName, srcName]) => [srcName, mapName]),
);

/** 人物型势力（以个人名号立目，非地理实体）——不计入势力一览 */
export const PERSON_FACTION_PATTERN = /真人|真君|娘娘|老祖|仙人|魔君|龙君|剑仙|司判|大圣|王道$/;

/** 人物型势力的显式名单（名号未含上述通称，但立目者实为人） */
export const PERSON_FACTION_KEYS = ['萧初庭', '杜青', '牝水道', '观化天楼道', '阳瞝'];

/** 是否人物型势力 */
export function isPersonFaction(name: string): boolean {
  return PERSON_FACTION_PATTERN.test(name) || PERSON_FACTION_KEYS.some(k => name.includes(k));
}

/** 被剔除的人物型舆图条目（留档，供面板脚注说明） */
export const DROPPED_PERSON_ENTRIES: string[] = MAP_FACTIONS
  .filter(f => isPersonFaction(f.name))
  .map(f => f.name);

/** 某原著势力是否已见于舆图（含名异实同归一） */
export function isOnMap(factionName: string): boolean {
  const norm = ALIAS_TO_MAP_NAME[factionName] || factionName;
  return MAP_FACTIONS.some(m =>
    m.name === norm || norm.includes(m.name) || m.name.includes(norm),
  );
}

/** 已从「势力交际」移除、且不与舆图地点对应的旧势力（留档，供面板脚注说明） */
export const ORPHAN_FACTIONS: string[] = FACTIONS
  .filter(f => !isPersonFaction(f.name) && !isOnMap(f.name))
  .map(f => f.name);

/**
 * 舆图未载之原著势力（紫府及以上）——「志异」补充区。
 * 舆图（map.xml）成图较早，落霞山/阴司/北释·七相/修越宗等要冲未标节点；
 * 为免叙事信息流失，此类高境势力单列一处，明确标注「未见于舆图」，不与势力一览混列。
 */
export interface OffMapFaction {
  name: string;
  level: FactionLevel;
  levelCn: string;
  daoCn?: string;
  desc: string;
  goodwill: number;
  stanceCn: string;
}

const HIGH_LEVELS: FactionLevel[] = ['daotai', 'jindan', 'zifu'];

export const OFF_MAP_FACTIONS: OffMapFaction[] = FACTIONS
  .filter(f => !isPersonFaction(f.name) && !isOnMap(f.name) && HIGH_LEVELS.includes(f.level))
  .map(f => ({
    name: f.name,
    level: f.level,
    levelCn: LEVEL_NAMES[f.level],
    daoCn: f.daoCn,
    desc: f.desc,
    goodwill: f.goodwill,
    stanceCn: f.stanceCn,
  }));

/** 舆图未载·低境小族（练气及以下）——按「删除多余势力」一并裁剪，不再列出 */
export const PRUNED_MINOR_FACTIONS: string[] = FACTIONS
  .filter(f => !isPersonFaction(f.name) && !isOnMap(f.name) && !HIGH_LEVELS.includes(f.level))
  .map(f => f.name);

const MAP_FA_BY_NAME = new Map<string, MapFaction>(MAP_FACTIONS.map(m => [m.name, m]));
const FACTION_BY_NAME = new Map<string, Faction>(FACTIONS.map(f => [f.name, f]));
const REGION_CN = new Map<MapRegionId, string>(MAP_REGIONS.map(r => [r.id, r.cn]));

/** 在原著关系底本中按名称（含别名归一）查找势力 */
function lookupFaction(mapName: string): Faction | undefined {
  const direct = FACTION_BY_NAME.get(mapName);
  if (direct) return direct;
  const alias = NAME_ALIAS[mapName];
  if (alias) {
    const byAlias = FACTION_BY_NAME.get(alias);
    if (byAlias) return byAlias;
  }
  // 兜底：舆图名被原著长名包含（如「万昱剑门」⊂「剑门·万昱剑门」）
  return FACTIONS.find(f => !isPersonFaction(f.name) && f.name.includes(mapName));
}

function relationDesc(mapName: string): string {
  const detail = getFactionDetail(mapName) || (NAME_ALIAS[mapName] ? getFactionDetail(NAME_ALIAS[mapName]!) : undefined);
  if (detail) {
    const rel = detail.relations?.[0];
    const head = `【${detail.type === 'family' ? '家族' : detail.type === 'sect' ? '宗门' : '特殊'}】${detail.leader.title}·${detail.leader.name}（${detail.leader.realm}）`;
    return rel ? `${head}；${rel.kind}：${rel.note || rel.target}` : head;
  }
  return '';
}

/** 势力一览（舆图口径，已剔除人物型势力） */
export const SITUATION_FACTIONS: SituationFaction[] = MAP_FACTIONS
  .filter(mf => !isPersonFaction(mf.name))
  .map(mf => {
    const base = lookupFaction(mf.name);
    const level = base?.level ?? mapFactionLevel(mf);
    return {
      id: base?.id ?? mf.id,
      mapId: mf.id,
      name: mf.name,
      category: mf.type,
      level,
      levelCn: LEVEL_NAMES[level],
      region: mf.region,
      regionCn: REGION_CN.get(mf.region) || '',
      daoCn: base?.daoCn,
      desc: base?.desc || relationDesc(mf.name) || `${mf.type}，见于舆图。`,
      goodwill: base?.goodwill ?? 0,
      stanceCn: base?.stanceCn ?? '中立',
      hasScene: !!mf.sceneId,
    };
  });

/** 势力一览：按舆图类型分组（含计数，满足「xx家等统计」） */
export interface SituationGroup {
  category: string;
  count: number;
  members: SituationFaction[];
}

/** 类目展示顺序（家族/宗门优先，其余按舆图出现序） */
const CATEGORY_ORDER = ['家族', '家族联盟', '宗门', '佛寺', '妖属', '国家', '王族', '城池', '军镇', '海域', '岛屿势力', '部落', '地区', '势力'];

function categoryRank(c: string): number {
  const i = CATEGORY_ORDER.indexOf(c);
  return i < 0 ? CATEGORY_ORDER.length : i;
}

export function situationGroups(region?: MapRegionId | null): SituationGroup[] {
  const pool = region ? SITUATION_FACTIONS.filter(f => f.region === region) : SITUATION_FACTIONS;
  const byCat = new Map<string, SituationFaction[]>();
  for (const f of pool) {
    const arr = byCat.get(f.category) || [];
    arr.push(f);
    byCat.set(f.category, arr);
  }
  return [...byCat.entries()]
    .map(([category, members]) => ({ category, count: members.length, members }))
    .sort((a, b) => {
      const r = categoryRank(a.category) - categoryRank(b.category);
      return r !== 0 ? r : b.count - a.count;
    });
}

/** 家族系（xx家）一览——舆图中属于家族/家族联盟的地点 */
export function familyFactions(): SituationFaction[] {
  return SITUATION_FACTIONS.filter(f => f.category === '家族' || f.category === '家族联盟');
}

/** 势力级别分布计数（道胎/金丹/紫府/筑基/练气/胎息） */
export function levelStats(): { level: FactionLevel; levelCn: string; count: number }[] {
  const order: FactionLevel[] = ['daotai', 'jindan', 'zifu', 'zhuji', 'lianqi', 'taixi'];
  return order.map(lv => ({
    level: lv,
    levelCn: LEVEL_NAMES[lv],
    count: SITUATION_FACTIONS.filter(f => f.level === lv).length,
  }));
}

/** 区域分布计数 */
export function regionStats(): { region: MapRegionId; regionCn: string; count: number }[] {
  return MAP_REGIONS.map(r => ({
    region: r.id,
    regionCn: r.cn,
    count: SITUATION_FACTIONS.filter(f => f.region === r.id).length,
  }));
}

/** 天下人物：分级计数（紫府级 / 真君级＝金丹＋道胎） */
export function figureStats(): { tier: FigureTier; label: string; count: number; hint: string }[] {
  return [
    { tier: 'zifu', label: '紫府级', count: FIGURE_COUNTS.zifu, hint: '紫府真人（一至五神通）' },
    { tier: 'jindan', label: '真君级 · 金丹', count: FIGURE_COUNTS.jindan, hint: '金丹真君，坐果位者' },
    { tier: 'daotai', label: '真君级 · 道胎', count: FIGURE_COUNTS.daotai, hint: '道胎仙人，一域之祖' },
  ];
}

/** 真君级合计（金丹＋道胎） */
export function junCount(): number {
  return FIGURE_COUNTS.jindan + FIGURE_COUNTS.daotai;
}

/** 汇总脚注（势力一览的口径说明） */
export const SITUATION_FOOTNOTE = {
  total: SITUATION_FACTIONS.length,
  droppedPersons: DROPPED_PERSON_ENTRIES.length,
  orphans: ORPHAN_FACTIONS.length,
  offMapHigh: OFF_MAP_FACTIONS.length,
  prunedMinor: PRUNED_MINOR_FACTIONS.length,
  figureTotal: FIGURE_COUNTS.total,
};
