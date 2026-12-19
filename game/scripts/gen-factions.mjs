/**
 * gen-factions.mjs — 从 docs/shili和人物Data.txt 生成势力体系数据
 * 用法：node scripts/gen-factions.mjs
 * 输出：src/data/factions.ts（59方可交互势力：道胎→胎息六级）
 * 交互选项：交好15灵/进贡25灵/疏远/铲除/太阴大炮/宝库求宝
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.resolve(ROOT, 'docs/shili和人物Data.txt');
const OUT = path.resolve(ROOT, 'src/data/factions.ts');

const raw = fs.readFileSync(SRC, 'utf8');
const lines = raw.split(/\r?\n/).map(l => l.trim()).filter(Boolean);

// 道统中文名→id（daotong.ts 口径）
const DAO_CN2ID = {
  '太阴': 'taiyin', '少阴': 'shaoyin', '厥阴': 'jueyin', '太阳': 'taiyang', '少阳': 'shaoyang', '明阳': 'mingyang',
  '兑金': 'duijin', '逍金': 'xiaojin', '齐金': 'qijin', '库金': 'kujin', '庚金': 'gengjin',
  '正木': 'zhengmu', '保木': 'baomu', '集木': 'jimu', '角木': 'jiaomu', '更木': 'gengmu',
  '坎水': 'kanshui', '府水': 'fushui', '合水': 'heshui', '牝水': 'pinshui', '渌水': 'lushui',
  '离火': 'lihuo', '真火': 'zhenhuo', '并火': 'binghuo', '牡火': 'muhuo', '灴火': 'honghuo',
  '艮土': 'gentu', '戊土': 'wutu', '归土': 'guitu', '宝土': 'baotu', '宣土': 'xuantu', '青宣': 'qingxuan',
  '清炁': 'qingqi', '邃炁': 'suiqi', '紫炁': 'ziqi', '真炁': 'zhenqi', '寒炁': 'hanqi', '晞炁': 'xiqi',
  '瑞炁': 'ruiqi', '煞炁': 'shaqi', '谪炁': 'zheqi', '华炁': 'huaqi', '上仪': 'shangyi', '下仪': 'xiayi',
  '玄雷': 'xuanlei', '霄雷': 'xiaolei', '元雷': 'yuanlei',
  '并鸺': 'bingxiu', '上巫': 'shangwu', '玉真': 'yuzhen', '衡祝': 'hengzhu', '全丹': 'quandan',
  '执孛': 'zhibo', '司天': 'sitian', '都卫': 'duwei', '身夔': 'shenkui', '虹霞': 'hongxia', '长庚': 'jiandao',
  // 别称（原著XT_DAO alias口径）
  '修越': 'zhibo', '鸺葵': 'bingxiu', '霞光': 'hongxia', '剑道': 'jiandao', '元磁': 'yuanlei', '神雷': 'xuanlei',
};

const LEVEL_MAP = {
  '道胎级': { code: 'daotai', realm: 11 },
  '金丹级': { code: 'jindan', realm: 10 },
  '紫府级': { code: 'zifu', realm: 9 },
  '筑基级': { code: 'zhuji', realm: 8 },
  '练气级': { code: 'lianqi', realm: 7 },
  '胎息级': { code: 'taixi', realm: 1 },
};

const ACTION_MAP = {
  '交好·15灵': 'jiaohao', '进贡·25灵': 'jingong', '疏远': 'shuyuan',
  '铲除': 'lanchu', '太阴大炮': 'taiyin_pao', '宝库求宝': 'baoku',
};

const isLevelLine = l => /^(道胎级|金丹级|紫府级|筑基级|练气级|胎息级) · 铲除岁贡\+\d+\/年/.test(l);
const isGoodwillLine = l => /^好感 -?\d+（.+）$/.test(l);
const isActionLine = l => ACTION_MAP[l] !== undefined;
const isDaoLine = l => /^[^·／/]{2,8}(\/[^·／/]{2,8})*$/.test(l) && l.split('/').every(x => DAO_CN2ID[x]);

// 以「级别行」为锚点切块（李乾元先祖灵位等无级别行/好感行的块自动跳过——不可交互）
// 块结构：[名称, (道统)?, 级别行, 好感行, 描述行, 选项*]
const factions = [];
let i = 0;
while (i < lines.length) {
  if (!isLevelLine(lines[i])) { i++; continue; }
  const lm = lines[i].match(/^(.+?) · 铲除岁贡\+(\d+)\/年$/);
  const levelInfo = { ...LEVEL_MAP[lm[1]], tribute: parseInt(lm[2], 10) };
  // 名称与道统：级别行往前最多回溯2行
  // 道统行特征：含'/'或'·'或为'—'或短词（≤4字非数字）或含'（'——按原著块结构 [名称, 道统?, 级别行]
  const looksLikeDao = (l) => !!(l && (l.includes('/') || l.includes('·') || l === '—' || l.includes('（') || (l.length <= 4 && !/\d/.test(l))));
  let name = null, daoCn = null;
  const prev = lines[i - 1] || '';
  const prev2 = lines[i - 2] || '';
  if (looksLikeDao(prev)) {
    daoCn = prev;
    name = prev2;
  } else {
    name = prev;
  }
  // 好感行 = 级别行+1
  const gwLine = lines[i + 1] || '';
  const goodwillM = gwLine.match(/^好感 (-?\d+)（(.+?)）$/);
  if (!name || !goodwillM) { i++; continue; }
  // 描述行 = 好感行+1（非选项行）
  let desc = '';
  let j = i + 2;
  if (j < lines.length && !isActionLine(lines[j])) { desc = lines[j]; j++; }
  // 选项行
  const actions = [];
  while (j < lines.length && isActionLine(lines[j])) {
    const a = ACTION_MAP[lines[j]];
    if (!actions.includes(a)) actions.push(a);
    j++;
  }
  const dao = daoCn && daoCn !== '—' ? (DAO_CN2ID[daoCn.split('/')[0]] || undefined) : undefined;
  factions.push({
    name, daoCn: daoCn && daoCn !== '—' ? daoCn : undefined, dao,
    level: levelInfo.code, realm: levelInfo.realm, tribute: levelInfo.tribute,
    goodwill: parseInt(goodwillM[1], 10), stanceCn: goodwillM[2],
    desc: desc.replace(/^.{2,6}?——/, '').trim(), actions,
  });
  i = j;
}

const esc = s => s.replace(/'/g, "\\'");
const entries = factions.map((f, idx) => `  {
    id: 'fc_${idx + 1}', name: '${esc(f.name)}',${f.dao ? ` dao: '${f.dao}', daoCn: '${esc(f.daoCn)}',` : ''}
    level: '${f.level}', realm: ${f.realm}, tribute: ${f.tribute},
    goodwill: ${f.goodwill}, stanceCn: '${esc(f.stanceCn)}',
    desc: '${esc(f.desc)}',
    actions: [${f.actions.map(a => `'${a}'`).join(', ')}],
  },`).join('\n');

const out = `/**
 * factions.ts — 原著可交互势力体系（生成文件，勿手改）
 * 由 scripts/gen-factions.mjs 从 docs/shili和人物Data.txt 生成
 * 共 ${factions.length} 方势力（道胎→胎息六级），交互：交好15灵/进贡25灵/疏远/铲除/太阴大炮/宝库求宝
 * 交互标签：jiaohao=交好(15灵) jingong=进贡(25灵) shuyuan=疏远 lanchu=铲除
 *          taiyin_pao=太阴大炮(需太阴玄光≥3) baoku=宝库求宝(需好感≥10)
 */
import type { Item } from './items';

export type FactionLevel = 'daotai' | 'jindan' | 'zifu' | 'zhuji' | 'lianqi' | 'taixi';
export type FactionAction = 'jiaohao' | 'jingong' | 'shuyuan' | 'lanchu' | 'taiyin_pao' | 'baoku';

export interface Faction {
  id: string;
  name: string;
  dao?: string;          // 主道统ID
  daoCn?: string;
  level: FactionLevel;   // 势力级别
  realm: number;         // 对应境界数值
  tribute: number;       // 铲除后岁贡（灵石/年）
  goodwill: number;      // 初始好感
  stanceCn: string;      // 初始关系（中立/同盟/敌对/紧张/友善/交好/亲密）
  desc: string;          // 原著关系描述
  actions: FactionAction[];
}

export const FACTIONS: Faction[] = [
${entries}
];

export const LEVEL_NAMES: Record<FactionLevel, string> = {
  daotai: '道胎级', jindan: '金丹级', zifu: '紫府级', zhuji: '筑基级', lianqi: '练气级', taixi: '胎息级',
};

export function getFaction(id: string): Faction | undefined {
  return FACTIONS.find(f => f.id === id);
}

export function factionsByLevel(level: FactionLevel): Faction[] {
  return FACTIONS.filter(f => f.level === level);
}

/** 宝库求宝奖池（按原著宝库流通法器；势力宝库=中高阶法器） */
export function baokuPool(_f: Faction): string[] {
  // 宝库奖池：筑基至灵宝阶精选（fq3/fq4/fq5系）
  return ['fq3_3', 'fq3_5', 'fq3_6', 'fq3_12', 'fq3_15', 'fq3_16', 'fq4_1', 'fq4_3', 'fq4_4', 'fq5_2', 'fq5_3'];
}
`;

fs.writeFileSync(OUT, out);
const byLevel = {};
factions.forEach(f => byLevel[f.level] = (byLevel[f.level] || 0) + 1);
console.log('✅ 势力:', factions.length, '方', JSON.stringify(byLevel), '→', path.relative(ROOT, OUT));
