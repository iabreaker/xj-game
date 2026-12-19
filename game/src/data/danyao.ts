/**
 * danyao.ts — 原著丹药体系（生成文件，勿手改）
 * 由 scripts/gen-danyao.mjs 从 docs/danyaoData.txt 生成
 * 共 29 种：胎息3(可炼3) / 练气3 / 筑基5(可炼2) / 紫府18
 * 炼制口径：成本灵石 + 耗时月 + 成功率（可炼=5种）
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
  {
    id: 'sheyuan', name: '蛇元丹', category: 'dan', realm: 1,
    desc: '胎息·修30%·胎息练气破境辅助｜炼制：6灵/4月·45%',
    effect: { type: 'breakthrough', value: 0.3, desc: '修30%·胎息练气破境辅助' },
    price: 10, craftable: true,
    craft: { cost: 6, months: 4, rate: 45 },
  },
  {
    id: 'yangqing', name: '阳青丹', category: 'dan', realm: 1,
    desc: '胎息·修45%·辅助修炼｜炼制：8灵/5月·45%',
    effect: { type: 'cult_speed', value: 0.45, desc: '修45%·辅助修炼' },
    price: 15, craftable: true,
    craft: { cost: 8, months: 5, rate: 45 },
  },
  {
    id: 'mingshen', name: '明神散', category: 'dan', realm: 1,
    desc: '胎息·修60%·服后可达胎息六层｜炼制：12灵/8月·45%',
    effect: { type: 'cult_speed', value: 0.6, desc: '修60%·服后可达胎息六层' },
    price: 20, craftable: true,
    craft: { cost: 12, months: 8, rate: 45 },
  },
  {
    id: 'mingxin', name: '明心丹', category: 'dan', realm: 7,
    desc: '练气·修50%·练气辅助修炼｜不可炼制（坊市/宝库求购）',
    effect: { type: 'cult_speed', value: 0.5, desc: '修50%·练气辅助修炼' },
    price: 20, craftable: false,
    craft: { cost: 14, months: 9, rate: 0 },
  },
  {
    id: 'sanquan_ling', name: '三全破境灵丹', category: 'dan', realm: 7,
    desc: '练气·破境40%·练气破境辅助｜不可炼制（坊市/宝库求购）',
    effect: { type: 'breakthrough', value: 0.4, desc: '破境40%·练气破境辅助' },
    price: 30, craftable: false,
    craft: { cost: 19, months: 12, rate: 0 },
  },
  {
    id: 'xujiu', name: '续救灵丹二解', category: 'dan', realm: 7,
    desc: '练气·疗伤回生100｜不可炼制（坊市/宝库求购）',
    effect: { type: 'heal', value: 100, desc: '疗伤回生100' },
    price: 40, craftable: false,
    craft: { cost: 25, months: 16, rate: 0 },
  },
  {
    id: 'sanquan_xuan', name: '三全破境玄丹', category: 'dan', realm: 8,
    desc: '筑基·破境50%·筑基破境辅助｜不可炼制（坊市/宝库求购）',
    effect: { type: 'breakthrough', value: 0.5, desc: '破境50%·筑基破境辅助' },
    price: 50, craftable: false,
    craft: { cost: 30, months: 20, rate: 0 },
  },
  {
    id: 'tonghua', name: '同华散', category: 'dan', realm: 8,
    desc: '筑基·修55%·筑基辅助修炼｜不可炼制（坊市/宝库求购）',
    effect: { type: 'cult_speed', value: 0.55, desc: '修55%·筑基辅助修炼' },
    price: 70, craftable: false,
    craft: { cost: 45, months: 30, rate: 0 },
  },
  {
    id: 'huanzhen', name: '还真丹', category: 'dan', realm: 8,
    desc: '筑基·疗伤回生150·还真养元｜不可炼制（坊市/宝库求购）',
    effect: { type: 'heal', value: 150, desc: '疗伤回生150·还真养元' },
    price: 80, craftable: false,
    craft: { cost: 50, months: 35, rate: 0 },
  },
  {
    id: 'suiyuan', name: '遂元丹', category: 'dan', realm: 8,
    desc: '筑基·筑基破境关键丹（服之标记suiyuanUsed）｜炼制：60灵/40月·22%',
    effect: { type: 'breakthrough', value: 0.5, desc: '筑基破境关键丹（服之标记suiyuanUsed）' },
    price: 95, craftable: true,
    craft: { cost: 60, months: 40, rate: 22 },
  },
  {
    id: 'qingling_suiyuan', name: '清灵遂元丹', category: 'dan', realm: 8,
    desc: '筑基·破境65%·遂元丹强化版｜炼制：80灵/50月·22%',
    effect: { type: 'breakthrough', value: 0.65, desc: '破境65%·遂元丹强化版' },
    price: 130, craftable: true,
    craft: { cost: 80, months: 50, rate: 22 },
  },
  {
    id: 'xunque_jingxin', name: '玄确经心药', category: 'dan', realm: 9,
    desc: '紫府·修50%·紫府辅助｜不可炼制（坊市/宝库求购）',
    effect: { type: 'cult_speed', value: 0.5, desc: '修50%·紫府辅助' },
    price: 145, craftable: false,
    craft: { cost: 90, months: 55, rate: 0 },
  },
  {
    id: 'shuixuan_daosan', name: '水悬道散', category: 'dan', realm: 9,
    desc: '紫府·修55%·紫府辅助｜不可炼制（坊市/宝库求购）',
    effect: { type: 'cult_speed', value: 0.55, desc: '修55%·紫府辅助' },
    price: 175, craftable: false,
    craft: { cost: 110, months: 65, rate: 0 },
  },
  {
    id: 'kongxiu_xuandao', name: '空袖玄道散', category: 'dan', realm: 9,
    desc: '紫府·修55%·紫府辅助｜不可炼制（坊市/宝库求购）',
    effect: { type: 'cult_speed', value: 0.55, desc: '修55%·紫府辅助' },
    price: 190, craftable: false,
    craft: { cost: 120, months: 70, rate: 0 },
  },
  {
    id: 'huishui_xuandao', name: '虺水悬道散', category: 'dan', realm: 9,
    desc: '紫府·修60%·紫府辅助｜不可炼制（坊市/宝库求购）',
    effect: { type: 'cult_speed', value: 0.6, desc: '修60%·紫府辅助' },
    price: 225, craftable: false,
    craft: { cost: 140, months: 80, rate: 0 },
  },
  {
    id: 'xunque_yuncui', name: '玄确蕴萃丹', category: 'dan', realm: 9,
    desc: '紫府·修60%·紫府蕴萃｜不可炼制（坊市/宝库求购）',
    effect: { type: 'cult_speed', value: 0.6, desc: '修60%·紫府蕴萃' },
    price: 240, craftable: false,
    craft: { cost: 150, months: 85, rate: 0 },
  },
  {
    id: 'sanzhi_qiuxin', name: '三枝湫心叶丹', category: 'dan', realm: 9,
    desc: '紫府·修60%·紫府辅助｜不可炼制（坊市/宝库求购）',
    effect: { type: 'cult_speed', value: 0.6, desc: '修60%·紫府辅助' },
    price: 255, craftable: false,
    craft: { cost: 160, months: 90, rate: 0 },
  },
  {
    id: 'baihao_yueya', name: '白毫月芽玄丹', category: 'dan', realm: 9,
    desc: '紫府·修62%·白毫月芽｜不可炼制（坊市/宝库求购）',
    effect: { type: 'cult_speed', value: 0.62, desc: '修62%·白毫月芽' },
    price: 270, craftable: false,
    craft: { cost: 170, months: 95, rate: 0 },
  },
  {
    id: 'baoxin_xuanhu', name: '宝心玄鹄丹', category: 'dan', realm: 9,
    desc: '紫府·修62%·宝心玄鹄｜不可炼制（坊市/宝库求购）',
    effect: { type: 'cult_speed', value: 0.62, desc: '修62%·宝心玄鹄' },
    price: 290, craftable: false,
    craft: { cost: 180, months: 100, rate: 0 },
  },
  {
    id: 'baoyu_hexin', name: '抱羽合心丹', category: 'dan', realm: 9,
    desc: '紫府·修65%·抱羽合心｜不可炼制（坊市/宝库求购）',
    effect: { type: 'cult_speed', value: 0.65, desc: '修65%·抱羽合心' },
    price: 305, craftable: false,
    craft: { cost: 190, months: 105, rate: 0 },
  },
  {
    id: 'mingzhen_heshen', name: '明真合神丹', category: 'dan', realm: 9,
    desc: '紫府·破境30%·紫府合神｜不可炼制（坊市/宝库求购）',
    effect: { type: 'breakthrough', value: 0.3, desc: '破境30%·紫府合神' },
    price: 320, craftable: false,
    craft: { cost: 200, months: 110, rate: 0 },
  },
  {
    id: 'yiqi_lingxin', name: '一气凌心丹', category: 'dan', realm: 9,
    desc: '紫府·破境30%·一气凌心｜不可炼制（坊市/宝库求购）',
    effect: { type: 'breakthrough', value: 0.3, desc: '破境30%·一气凌心' },
    price: 320, craftable: false,
    craft: { cost: 200, months: 110, rate: 0 },
  },
  {
    id: 'tianyi_yecui', name: '天一叶萃丹', category: 'dan', realm: 9,
    desc: '紫府·破境35%·天一叶萃｜不可炼制（坊市/宝库求购）',
    effect: { type: 'breakthrough', value: 0.35, desc: '破境35%·天一叶萃' },
    price: 335, craftable: false,
    craft: { cost: 210, months: 115, rate: 0 },
  },
  {
    id: 'zishui_xianze', name: '紫水仙泽丸', category: 'dan', realm: 9,
    desc: '紫府·破境35%·紫水仙泽｜不可炼制（坊市/宝库求购）',
    effect: { type: 'breakthrough', value: 0.35, desc: '破境35%·紫水仙泽' },
    price: 350, craftable: false,
    craft: { cost: 220, months: 120, rate: 0 },
  },
  {
    id: 'jinmie', name: '金篾果', category: 'dan', realm: 9,
    desc: '紫府·破境40%·紫府突破｜不可炼制（坊市/宝库求购）',
    effect: { type: 'breakthrough', value: 0.4, desc: '破境40%·紫府突破' },
    price: 350, craftable: false,
    craft: { cost: 220, months: 120, rate: 0 },
  },
  {
    id: 'jiaomu_chengdan', name: '角木成丹', category: 'dan', realm: 9,
    desc: '紫府·修70%·角木成丹｜不可炼制（坊市/宝库求购）',
    effect: { type: 'cult_speed', value: 0.7, desc: '修70%·角木成丹' },
    price: 370, craftable: false,
    craft: { cost: 230, months: 125, rate: 0 },
  },
  {
    id: 'baoxuan_shenyue', name: '宝宣神岳丹', category: 'dan', realm: 9,
    desc: '紫府·修70%·宝宣神岳｜不可炼制（坊市/宝库求购）',
    effect: { type: 'cult_speed', value: 0.7, desc: '修70%·宝宣神岳' },
    price: 370, craftable: false,
    craft: { cost: 230, months: 125, rate: 0 },
  },
  {
    id: 'tianyi_tucui', name: '天一吐萃丹', category: 'dan', realm: 9,
    desc: '紫府·破境38%·天一吐萃｜不可炼制（坊市/宝库求购）',
    effect: { type: 'breakthrough', value: 0.38, desc: '破境38%·天一吐萃' },
    price: 385, craftable: false,
    craft: { cost: 240, months: 130, rate: 0 },
  },
  {
    id: 'ziming', name: '紫明丹', category: 'dan', realm: 9,
    desc: '紫府·破境42%·紫明丹｜不可炼制（坊市/宝库求购）',
    effect: { type: 'breakthrough', value: 0.42, desc: '破境42%·紫明丹' },
    price: 415, craftable: false,
    craft: { cost: 260, months: 140, rate: 0 },
  },
];

export function getDanyao(id: string): Danyao | undefined {
  return DANYAO.find(d => d.id === id);
}

/** 可炼丹方 */
export function craftableDan(): Danyao[] {
  return DANYAO.filter(d => d.craftable);
}
