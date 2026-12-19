/**
 * gongfa.ts — 功法体系数据层（V2.7 新建，原著校准版）
 * 数据来源：玄鉴仙族·家族修仙_files/xiantong.js（XT_GONGS 338部）+ data.js（CLAN_GONGS 李家四部养轮功法）
 *
 * 原著功法结构（三层）：
 *   胎息篇（养轮/入门，仅止胎息或可续修）
 *   筑基篇（修炼主功法；其 target 决定筑基所铸【仙基】——仙基名=对应神通名）
 *   紫府篇（高阶修炼功法，突破紫府「度过幻想」看功法品级：四品以下无缘紫府）
 *
 * 原著铁律：
 *   - 《江河一气诀》为坎水筑基篇功法，修之铸仙基「浩瀚海」（李通崖仙基，古称泾龙王）
 *   - 《太阴吐纳养轮经》通太阴一脉仙基「结璘章」（李家本命）
 *   - 《叩庭宿卫诀》为玉真筑基篇功法，铸仙基「玉中人」
 *   - 品级：一品最低、九品最高；四品以下不能突破紫府
 *   - 仙基一旦铸成，道统锁定不可改
 */

export type GongfaPart = '胎息篇' | '练气篇' | '筑基篇' | '紫府篇';

export interface Gongfa {
  id: string;            // gfa_<dao>_<n>
  name: string;
  tier: number;          // 品级 1-9（数值越高品级越高）
  gradeName: string;     // 品级显示名（一品~九品/不明品级）
  dao: string;           // 道统ID（daotong.ts / shentong.ts daoEn）
  daoCn: string;
  part: GongfaPart;
  target?: string;       // 筑基篇：修之铸此仙基（=对应神通名）
  targetSt?: string;     // 仙基对应神通ID（st_<dao>_<seq>）
  speed: number;         // 修炼速度系数
  brk: number;           // 突破势
  power: number;         // 威力
  price: number;         // 灵石价（GONG_COST 口径：一品10起，每品约×1.9）
  taixiOnly?: boolean;   // 仅止胎息（胎息圆满后须改换上乘功法方可破境）
  clan?: boolean;        // 李家养轮功法（开局免费）
  desc: string;
}

const GRADE_NAMES = ['不明品级', '一品', '二品', '三品', '四品', '五品', '六品', '七品', '八品', '九品'];
export function gradeNameOf(tier: number): string {
  return GRADE_NAMES[Math.max(0, Math.min(9, tier))];
}

import { GONGFA_XT } from './gongfa-xt';

export const GONGFA: Gongfa[] = [
  // ===== 太阴（李家本命道，道藏第一） =====
  {
    id: 'gfa_taiyin_y1', name: '青元养轮法', tier: 1, gradeName: '一品',
    dao: 'taiyin', daoCn: '太阴', part: '胎息篇',
    speed: 1.0, brk: 2, power: 4, price: 0, taixiOnly: true, clan: true,
    desc: '李家传下的养轮入门功法，一品之属，最易上手而进境最缓。仅止于胎息，胎息圆满后须改换上乘功法方可破境。',
  },
  {
    id: 'gfa_taiyin_y2', name: '上琅养轮法', tier: 3, gradeName: '三品',
    dao: 'taiyin', daoCn: '太阴', part: '胎息篇',
    speed: 1.1, brk: 5, power: 10, price: 0, taixiOnly: true, clan: true,
    desc: '上琅一脉的养轮功法，三品之属，进境与威力俱佳。仅止于胎息，胎息圆满后须改换上乘功法方可破境。',
  },
  {
    id: 'gfa_taiyin_y3', name: '太阴吐纳养轮经', tier: 3, gradeName: '不明品级',
    dao: 'taiyin', daoCn: '太阴', part: '胎息篇', target: '结璘章', targetSt: 'st_taiyin_1',
    speed: 1.15, brk: 6, power: 12, price: 0, clan: true,
    desc: '李家本命功法，品级不明（按三品计），四部养轮中最优。通太阴一脉仙基「结璘章」，可一路修行至紫府。',
  },
  {
    id: 'gfa_taiyin_z1', name: '垣下结璾道经', tier: 6, gradeName: '六品',
    dao: 'taiyin', daoCn: '太阴', part: '筑基篇', target: '结璘章', targetSt: 'st_taiyin_1',
    speed: 1.3, brk: 8, power: 15, price: 300,
    desc: '太阴道统筑基篇功法，修之铸仙基「结璘章」。',
  },
  {
    id: 'gfa_taiyin_z2', name: '仪对影', tier: 5, gradeName: '五品',
    dao: 'taiyin', daoCn: '太阴', part: '筑基篇', target: '仪对影', targetSt: 'st_taiyin_2',
    speed: 1.25, brk: 7, power: 13, price: 160,
    desc: '太阴道统筑基篇功法，修之铸仙基「仪对影」。',
  },
  {
    id: 'gfa_taiyin_z3', name: '月湖映秋诀', tier: 5, gradeName: '五品',
    dao: 'taiyin', daoCn: '太阴', part: '筑基篇', target: '湖月秋', targetSt: 'st_taiyin_3',
    speed: 1.25, brk: 7, power: 13, price: 160,
    desc: '太阴道统筑基篇功法，修之铸仙基「湖月秋」。',
  },
  {
    id: 'gfa_taiyin_p1', name: '太阴吐纳练气诀', tier: 8, gradeName: '八品',
    dao: 'taiyin', daoCn: '太阴', part: '紫府篇', target: '结璘章', targetSt: 'st_taiyin_1',
    speed: 1.4, brk: 10, power: 19, price: 1080,
    desc: '太阴道统紫府篇功法，八品之属。玄鉴亲传，李家立族之本。',
  },
  {
    id: 'gfa_taiyin_p2', name: '月华纪要秘旨', tier: 9, gradeName: '九品',
    dao: 'taiyin', daoCn: '太阴', part: '紫府篇', target: '结璘章', targetSt: 'st_taiyin_1',
    speed: 1.45, brk: 11, power: 21, price: 2050,
    desc: '太阴道统紫府篇功法，九品之属，月华元府正脉传承。',
  },
  // ===== V2.10 太阴余下神通功法（紫府后搜集另四道之用） =====
  {
    id: 'gfa_taiyin_z4', name: '诣太素引气经', tier: 5, gradeName: '五品',
    dao: 'taiyin', daoCn: '太阴', part: '筑基篇', target: '诣太素', targetSt: 'st_taiyin_4',
    speed: 1.25, brk: 7, power: 13, price: 160,
    desc: '太阴道统筑基篇功法，修之证「诣太素」一道神通。生机绵长，太素一脉。',
  },
  {
    id: 'gfa_taiyin_z5', name: '玄枢未名经', tier: 4, gradeName: '四品',
    dao: 'taiyin', daoCn: '太阴', part: '筑基篇', target: '太阴·未知神通·一', targetSt: 'st_taiyin_5',
    speed: 1.2, brk: 6, power: 11, price: 85,
    desc: '太阴道统筑基篇功法，通太阴果位第5道神通（原著未载其名，占位）。',
  },

  // ===== 坎水（李通崖道：江河一气诀→浩瀚海/泾龙王） =====
  {
    id: 'gfa_kanshui_z1', name: '江河一气诀', tier: 3, gradeName: '三品',
    dao: 'kanshui', daoCn: '坎水', part: '筑基篇', target: '浩瀚海', targetSt: 'st_kanshui_3',
    speed: 1.15, brk: 5, power: 9, price: 45,
    desc: '坎水道统筑基篇功法，三品之属。李通崖所修，江河一气，滔滔不绝——修之铸仙基「浩瀚海」（古称泾龙王）。',
  },
  {
    id: 'gfa_kanshui_z2', name: '碓冰拓海诀', tier: 4, gradeName: '四品',
    dao: 'kanshui', daoCn: '坎水', part: '筑基篇', target: '浩瀚海', targetSt: 'st_kanshui_3',
    speed: 1.2, brk: 6, power: 11, price: 85,
    desc: '坎水道统筑基篇功法，四品之属，修之铸仙基「浩瀚海」。',
  },
  {
    id: 'gfa_kanshui_z3', name: '江河大陵经', tier: 5, gradeName: '五品',
    dao: 'kanshui', daoCn: '坎水', part: '筑基篇', target: '浩瀚海', targetSt: 'st_kanshui_3',
    speed: 1.25, brk: 7, power: 13, price: 160,
    desc: '坎水道统筑基篇功法，五品之属，修之铸仙基「浩瀚海」。',
  },
  {
    id: 'gfa_kanshui_z4', name: '西峡入海经', tier: 4, gradeName: '四品',
    dao: 'kanshui', daoCn: '坎水', part: '筑基篇', target: '位从险', targetSt: 'st_kanshui_2',
    speed: 1.2, brk: 6, power: 11, price: 85,
    desc: '坎水道统筑基篇功法，修之证「位从险」一道神通。',
  },
  // ===== V2.10 坎水余下神通功法 =====
  {
    id: 'gfa_kanshui_z5', name: '溪上翁钓雪经', tier: 5, gradeName: '五品',
    dao: 'kanshui', daoCn: '坎水', part: '筑基篇', target: '溪上翁', targetSt: 'st_kanshui_1',
    speed: 1.25, brk: 7, power: 13, price: 160,
    desc: '坎水道统筑基篇功法，修之证「溪上翁」一道神通。寒江独钓，坎水正音。',
  },
  {
    id: 'gfa_kanshui_z6', name: '长云暗水诀', tier: 5, gradeName: '五品',
    dao: 'kanshui', daoCn: '坎水', part: '筑基篇', target: '长云暗', targetSt: 'st_kanshui_4',
    speed: 1.25, brk: 7, power: 13, price: 160,
    desc: '坎水道统筑基篇功法，修之证「长云暗」一道神通。',
  },
  {
    id: 'gfa_kanshui_z7', name: '恨江东去经', tier: 6, gradeName: '六品',
    dao: 'kanshui', daoCn: '坎水', part: '筑基篇', target: '恨江去', targetSt: 'st_kanshui_5',
    speed: 1.3, brk: 8, power: 15, price: 300,
    desc: '坎水道统筑基篇功法，修之证「恨江去」一道神通。',
  },

  // ===== 太阳 =====
  {
    id: 'gfa_taiyang_z1', name: '分阳钗', tier: 5, gradeName: '五品',
    dao: 'taiyang', daoCn: '太阳', part: '筑基篇', target: '分阳钗', targetSt: 'st_taiyang_1',
    speed: 1.25, brk: 7, power: 13, price: 160,
    desc: '太阳道统筑基篇功法，修之铸仙基「分阳钗」。',
  },
  {
    id: 'gfa_taiyang_z2', name: '郁仪文', tier: 6, gradeName: '六品',
    dao: 'taiyang', daoCn: '太阳', part: '筑基篇', target: '郁仪文', targetSt: 'st_taiyang_2',
    speed: 1.3, brk: 8, power: 15, price: 300,
    desc: '太阳道统筑基篇功法，修之铸仙基「郁仪文」。',
  },
  {
    id: 'gfa_taiyang_z3', name: '景元池', tier: 5, gradeName: '五品',
    dao: 'taiyang', daoCn: '太阳', part: '筑基篇', target: '景元池', targetSt: 'st_taiyang_3',
    speed: 1.25, brk: 7, power: 13, price: 160,
    desc: '太阳道统筑基篇功法，修之铸仙基「景元池」。',
  },
  {
    id: 'gfa_taiyang_p1', name: '华池饮日服食法', tier: 9, gradeName: '九品',
    dao: 'taiyang', daoCn: '太阳', part: '紫府篇', target: '郁仪文', targetSt: 'st_taiyang_2',
    speed: 1.45, brk: 11, power: 21, price: 2050,
    desc: '太阳道统紫府篇功法，九品之属。日精为引，服食华池。',
  },
  // ===== V2.10 太阳余下神通功法 =====
  {
    id: 'gfa_taiyang_z4', name: '阳明未名章', tier: 4, gradeName: '四品',
    dao: 'taiyang', daoCn: '太阳', part: '筑基篇', target: '太阳·未知神通·一', targetSt: 'st_taiyang_4',
    speed: 1.2, brk: 6, power: 11, price: 85,
    desc: '太阳道统筑基篇功法，通太阳果位第4道神通（原著未载其名，占位）。',
  },
  {
    id: 'gfa_taiyang_z5', name: '赫曦未名经', tier: 4, gradeName: '四品',
    dao: 'taiyang', daoCn: '太阳', part: '筑基篇', target: '太阳·未知神通·二', targetSt: 'st_taiyang_5',
    speed: 1.2, brk: 6, power: 11, price: 85,
    desc: '太阳道统筑基篇功法，通太阳果位第5道神通（原著未载其名，占位）。',
  },

  // ===== 兑金 =====
  {
    id: 'gfa_duijin_z1', name: '金窍心', tier: 5, gradeName: '五品',
    dao: 'duijin', daoCn: '兑金', part: '筑基篇', target: '金窍心', targetSt: 'st_duijin_1',
    speed: 1.25, brk: 7, power: 13, price: 160,
    desc: '兑金道统筑基篇功法，修之铸仙基「金窍心」。',
  },
  {
    id: 'gfa_duijin_z2', name: '位从孚', tier: 5, gradeName: '五品',
    dao: 'duijin', daoCn: '兑金', part: '筑基篇', target: '位从孚', targetSt: 'st_duijin_2',
    speed: 1.25, brk: 7, power: 13, price: 160,
    desc: '兑金道统筑基篇功法，修之铸仙基「位从孚」。',
  },
  {
    id: 'gfa_duijin_z3', name: '君兑隅', tier: 6, gradeName: '六品',
    dao: 'duijin', daoCn: '兑金', part: '筑基篇', target: '君兑隅', targetSt: 'st_duijin_3',
    speed: 1.3, brk: 8, power: 15, price: 300,
    desc: '兑金道统筑基篇功法，修之铸仙基「君兑隅」。',
  },
  {
    id: 'gfa_duijin_p1', name: '金斤断岳诀', tier: 8, gradeName: '八品',
    dao: 'duijin', daoCn: '兑金', part: '紫府篇', target: '不穷锋', targetSt: 'st_duijin_4',
    speed: 1.4, brk: 10, power: 19, price: 1080,
    desc: '兑金道统紫府篇功法，八品之属。金鸣如锋，山岳可断。',
  },
  // ===== V2.10 兑金第5道神通功法 =====
  {
    id: 'gfa_duijin_z4', name: '杀收宫诀', tier: 7, gradeName: '七品',
    dao: 'duijin', daoCn: '兑金', part: '筑基篇', target: '杀收宫', targetSt: 'st_duijin_5',
    speed: 1.35, brk: 9, power: 17, price: 570,
    desc: '兑金道统筑基篇功法，修之证「杀收宫」一道神通。杀伐收宫，万金归一。',
  },

  // ===== 玉真（并古道，可一路成长） =====
  {
    id: 'gfa_yuzhen_y1', name: '《叩庭宿卫诀》附带胎息功法', tier: 2, gradeName: '二品',
    dao: 'yuzhen', daoCn: '玉真', part: '胎息篇',
    speed: 1.05, brk: 3, power: 7, price: 0, clan: true,
    desc: '随叩庭宿卫诀一并传下的胎息法门，二品之属，守中有养。玉真一道，可一路成长。',
  },
  {
    id: 'gfa_yuzhen_z1', name: '叩庭宿卫诀', tier: 2, gradeName: '二品',
    dao: 'yuzhen', daoCn: '玉真', part: '筑基篇', target: '玉中人', targetSt: 'st_yuzhen_1',
    speed: 1.1, brk: 4, power: 7, price: 25,
    desc: '玉真道统筑基篇功法，二品之属，修之铸仙基「玉中人」。',
  },
  // ===== V2.10 玉真余下神通功法 =====
  {
    id: 'gfa_yuzhen_z2', name: '青玉崖观法', tier: 5, gradeName: '五品',
    dao: 'yuzhen', daoCn: '玉真', part: '筑基篇', target: '青玉崖', targetSt: 'st_yuzhen_2',
    speed: 1.25, brk: 7, power: 13, price: 160,
    desc: '玉真道统筑基篇功法，修之证「青玉崖」一道神通。',
  },
  {
    id: 'gfa_yuzhen_z3', name: '道合真章', tier: 6, gradeName: '六品',
    dao: 'yuzhen', daoCn: '玉真', part: '筑基篇', target: '道合真', targetSt: 'st_yuzhen_3',
    speed: 1.3, brk: 8, power: 15, price: 300,
    desc: '玉真道统筑基篇功法，修之证「道合真」一道神通。',
  },
  {
    id: 'gfa_yuzhen_z4', name: '守中未名诀', tier: 4, gradeName: '四品',
    dao: 'yuzhen', daoCn: '玉真', part: '筑基篇', target: '玉真·未知神通·一', targetSt: 'st_yuzhen_4',
    speed: 1.2, brk: 6, power: 11, price: 85,
    desc: '玉真道统筑基篇功法，通玉真果位第4道神通（原著未载其名，占位）。',
  },
  {
    id: 'gfa_yuzhen_z5', name: '含章未名经', tier: 4, gradeName: '四品',
    dao: 'yuzhen', daoCn: '玉真', part: '筑基篇', target: '玉真·未知神通·二', targetSt: 'st_yuzhen_5',
    speed: 1.2, brk: 6, power: 11, price: 85,
    desc: '玉真道统筑基篇功法，通玉真果位第5道神通（原著未载其名，占位）。',
  },
  // ===== 原著全量功法（权威源0913版，生成文件 gongfa-xt.ts） =====
  ...GONGFA_XT,
];

// ===== 查询 =====
export function getGongfa(id: string): Gongfa | undefined {
  // 章节抄本只供主修查询，不进入商店、随机掉落或筑基候选表。
  if (id === 'wy_sky' || id === 'wy_river') {
    const source = GONGFA.find(g => g.id === (id === 'wy_sky' ? 'gfa_xt_g84' : 'gfa_kanshui_z1'));
    if (source) return { ...source, id, part: '练气篇', target: undefined, targetSt: undefined,
      desc: source.name + ' · 练气抄本，尚缺筑基篇。' };
  }
  return GONGFA.find(g => g.id === id);
}

export function getGongfaByName(name: string): Gongfa | undefined {
  return GONGFA.find(g => g.name === name);
}

export function gongfaByDao(dao: string): Gongfa[] {
  return GONGFA.filter(g => g.dao === dao);
}

/** 按品级定价（GONG_COST 口径：一品10/二品25/三品45/四品85/五品160/六品300/七品570/八品1080/九品2050） */
export const GONG_COST: Record<number, { ls: number; yh: number }> = {
  1: { ls: 10, yh: 0 }, 2: { ls: 25, yh: 10 }, 3: { ls: 45, yh: 20 }, 4: { ls: 85, yh: 40 },
  5: { ls: 160, yh: 75 }, 6: { ls: 300, yh: 140 }, 7: { ls: 570, yh: 250 }, 8: { ls: 1080, yh: 450 },
  9: { ls: 2050, yh: 800 },
};

/** 采气耗费：功法品级×15（原著口径，tier*15 下限10） */
export function caiqiCost(g: Gongfa): number {
  return Math.max(10, g.tier * 15);
}
