/**
 * gen-danyao.mjs — 从 docs/danyaoData.txt 生成丹药体系数据
 * 用法：node scripts/gen-danyao.mjs
 * 输出：src/data/danyao.ts（29种丹药：炼制成本/耗时/成功率/效果）
 * 效果口径：沿用 items.ts（cult_speed=修炼丹 / breakthrough=破境丹 / heal=疗伤丹）
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.resolve(ROOT, 'docs/danyaoData.txt');
const OUT = path.resolve(ROOT, 'src/data/danyao.ts');

const raw = fs.readFileSync(SRC, 'utf8');
const opts = [...raw.matchAll(/<option value="([^"]+)"([^>]*)>([^<]+)<\/option>/g)];

// 丹药效果映射（原著口径：辅助修炼/破境/疗伤）
const EFFECTS = {
  sheyuan: { type: 'breakthrough', value: 0.30, desc: '修30%·胎息练气破境辅助' },
  yangqing: { type: 'cult_speed', value: 0.45, desc: '修45%·辅助修炼' },
  mingshen: { type: 'cult_speed', value: 0.60, desc: '修60%·服后可达胎息六层' },
  mingxin: { type: 'cult_speed', value: 0.50, desc: '修50%·练气辅助修炼' },
  sanquan_ling: { type: 'breakthrough', value: 0.40, desc: '破境40%·练气破境辅助' },
  xujiu: { type: 'heal', value: 100, desc: '疗伤回生100' },
  sanquan_xuan: { type: 'breakthrough', value: 0.50, desc: '破境50%·筑基破境辅助' },
  tonghua: { type: 'cult_speed', value: 0.55, desc: '修55%·筑基辅助修炼' },
  huanzhen: { type: 'heal', value: 150, desc: '疗伤回生150·还真养元' },
  suiyuan: { type: 'breakthrough', value: 0.50, desc: '筑基破境关键丹（服之标记suiyuanUsed）' },
  qingling_suiyuan: { type: 'breakthrough', value: 0.65, desc: '破境65%·遂元丹强化版' },
  xunque_jingxin: { type: 'cult_speed', value: 0.50, desc: '修50%·紫府辅助' },
  shuixuan_daosan: { type: 'cult_speed', value: 0.55, desc: '修55%·紫府辅助' },
  kongxiu_xuandao: { type: 'cult_speed', value: 0.55, desc: '修55%·紫府辅助' },
  huishui_xuandao: { type: 'cult_speed', value: 0.60, desc: '修60%·紫府辅助' },
  xunque_yuncui: { type: 'cult_speed', value: 0.60, desc: '修60%·紫府蕴萃' },
  sanzhi_qiuxin: { type: 'cult_speed', value: 0.60, desc: '修60%·紫府辅助' },
  baihao_yueya: { type: 'cult_speed', value: 0.62, desc: '修62%·白毫月芽' },
  baoxin_xuanhu: { type: 'cult_speed', value: 0.62, desc: '修62%·宝心玄鹄' },
  baoyu_hexin: { type: 'cult_speed', value: 0.65, desc: '修65%·抱羽合心' },
  mingzhen_heshen: { type: 'breakthrough', value: 0.30, desc: '破境30%·紫府合神' },
  yiqi_lingxin: { type: 'breakthrough', value: 0.30, desc: '破境30%·一气凌心' },
  tianyi_yecui: { type: 'breakthrough', value: 0.35, desc: '破境35%·天一叶萃' },
  zishui_xianze: { type: 'breakthrough', value: 0.35, desc: '破境35%·紫水仙泽' },
  jinmie: { type: 'breakthrough', value: 0.40, desc: '破境40%·紫府突破' },
  jiaomu_chengdan: { type: 'cult_speed', value: 0.70, desc: '修70%·角木成丹' },
  baoxuan_shenyue: { type: 'cult_speed', value: 0.70, desc: '修70%·宝宣神岳' },
  tianyi_tucui: { type: 'breakthrough', value: 0.38, desc: '破境38%·天一吐萃' },
  ziming: { type: 'breakthrough', value: 0.42, desc: '破境42%·紫明丹' },
};

const REALM_MAP = { '胎息': 1, '练气': 7, '筑基': 8, '紫府': 9 };

const items = opts.map(m => {
  const id = m[1];
  const disabled = m[2].includes('disabled');
  const label = m[3];
  // 两种格式：胎息·蛇元丹（6灵/4月 · 45%） / 练气·明心丹（14灵/9月 · 不可炼）
  const lm = label.match(/^(胎息|练气|筑基|紫府)·(.+?)（(\d+)灵\/(\d+)月\s*·\s*(?:(\d+)%|不可炼)/);
  if (!lm) return null;
  const [, realmCn, name, cost, months, rateStr] = lm;
  const rate = rateStr ? parseInt(rateStr, 10) : 0;
  const eff = EFFECTS[id];
  if (!eff) return null;
  return {
    id, name, realm: REALM_MAP[realmCn], realmCn,
    cost: parseInt(cost, 10), months: parseInt(months, 10),
    rate, craftable: !disabled,
    effect: eff,
    sellPrice: Math.round(parseInt(cost, 10) * 1.6 / 5) * 5,  // 坊市售价≈成本×1.6取整到5
  };
}).filter(Boolean);

const esc = s => s.replace(/'/g, "\\'");
const entries = items.map(d => {
  const craftNote = d.craftable
    ? `｜炼制：${d.cost}灵/${d.months}月·${d.rate}%`
    : '｜不可炼制（坊市/宝库求购）';
  return `  {
    id: '${d.id}', name: '${esc(d.name)}', category: 'dan', realm: ${d.realm},
    desc: '${d.realmCn}·${esc(d.effect.desc)}${craftNote}',
    effect: { type: '${d.effect.type}', value: ${d.effect.value}, desc: '${esc(d.effect.desc)}' },
    price: ${d.sellPrice}, craftable: ${d.craftable},
    craft: { cost: ${d.cost}, months: ${d.months}, rate: ${d.rate} },
  },`;
}).join('\n');

const out = `/**
 * danyao.ts — 原著丹药体系（生成文件，勿手改）
 * 由 scripts/gen-danyao.mjs 从 docs/danyaoData.txt 生成
 * 共 ${items.length} 种：胎息3(可炼3) / 练气3 / 筑基5(可炼2) / 紫府18
 * 炼制口径：成本灵石 + 耗时月 + 成功率（可炼=${items.filter(d=>d.craftable).length}种）
 */
import type { Item } from './items';

/** 丹药（含炼制参数） */
export interface Danyao extends Item {
  craft: {
    cost: number;    // 炼制灵石成本
    months: number;  // 炼制耗时（月）
    rate: number;    // 成功率%
  };
}

/** 原著丹药全集 */
export const DANYAO: Danyao[] = [
${entries}
];

export function getDanyao(id: string): Danyao | undefined {
  return DANYAO.find(d => d.id === id);
}

/** 可炼丹方 */
export function craftableDan(): Danyao[] {
  return DANYAO.filter(d => d.craftable);
}
`;

fs.writeFileSync(OUT, out);
const byRealm = {};
items.forEach(d => byRealm[d.realmCn] = (byRealm[d.realmCn] || 0) + 1);
console.log('✅ 丹药:', JSON.stringify(byRealm), '共', items.length, `种（可炼${items.filter(d=>d.craftable).length}）→`, path.relative(ROOT, OUT));
