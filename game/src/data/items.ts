/**
 * items.ts — 物品/法器/丹药数据
 * 来源：原著小说 + 现有项目data.js + Wiki
 */

export type ItemCategory = 'dan' | 'faqi' | 'lingwu' | 'lingzi' | 'fulu' | 'material' | 'special' | 'gongfa';

export interface Item {
  id: string;
  name: string;
  category: ItemCategory;
  realm: number;       // 品级对应境界
  desc: string;
  effect?: {
    // V3.17（T7）：新增 'canzi'——参紫破槛（紫府证三道后冲第四道时，+1 层破槛回补）
    type: 'cult_speed' | 'breakthrough' | 'heal' | 'combat' | 'special' | 'canzi';
    value: number;
    desc: string;
  };
  price?: number;       // 坊市价格（灵石）
  craftable?: boolean;  // 是否可炼制
}

// 丹药
export const DAN_LIST: Item[] = [
  { id: 'mingshen', name: '明神散', category: 'dan', realm: 1, desc: '辅助修炼，服后可达胎息六层。', effect: { type: 'cult_speed', value: 0.6, desc: '修60%' }, price: 30, craftable: true },
  { id: 'sheyuan', name: '蛇元丹', category: 'dan', realm: 1, desc: '性情温和，辅助突破，胎息与练气皆可服。', effect: { type: 'breakthrough', value: 0.3, desc: '修30%' }, price: 26, craftable: true },
  { id: 'yangqing', name: '阳青丹', category: 'dan', realm: 1, desc: '以宝珠木配皦日三九法炼制，一炉六枚，辅助修炼。', effect: { type: 'cult_speed', value: 0.45, desc: '修45%' }, price: 35, craftable: true },
  { id: 'xujiu', name: '续救灵丹二解', category: 'dan', realm: 7, desc: '疗伤急救，难度高于三全破境丹。', effect: { type: 'heal', value: 100, desc: '伤时回生' }, price: 80, craftable: true },
  { id: 'suiyuan', name: '遂元丹', category: 'dan', realm: 8, desc: '筑基破境关键丹药。', effect: { type: 'breakthrough', value: 0.5, desc: '筑基破境' }, price: 200, craftable: false },
  { id: 'jinmie', name: '金篾果', category: 'dan', realm: 9, desc: '紫府突破辅助丹药。', effect: { type: 'breakthrough', value: 0.4, desc: '紫府丹' }, price: 240, craftable: false },
  // V3.17（T7）【推】（游戏设计，非原著明文）：参紫仙槛破槛丹——紫府证三道后升阳府趋稳、
  // 第四道神通难炼（原著「卡个百年都是寻常事」），此丹助修士在仙槛前多一分把握。
  { id: 'poyan', name: '破槛丹', category: 'dan', realm: 9, desc: '紫府参紫仙槛期服用，颇有些疏通升阳府、松动仙槛的效用。', effect: { type: 'canzi', value: 1, desc: '参紫破槛 +1 层' }, price: 120, craftable: false },
];

// 法器（六阶）
export interface Faqi extends Item {
  power: number;        // 威力
  attackBonus: number;  // 攻击加成（威力×1.6）
  defenseBonus: number; // 防御加成（威力×0.8）
  spellBonus: number;  // 术法伤害加成
}

export const FAQI_LIST: Faqi[] = [
  { id: 'qingfeng', name: '青锋剑', category: 'faqi', realm: 1, desc: '李家初阶法器，寒光凛冽。', power: 1, attackBonus: 1.6, defenseBonus: 0.8, spellBonus: 0.15, price: 50, craftable: true },
  { id: 'yuehua', name: '月华镜', category: 'faqi', realm: 7, desc: '以月华为锋，太阴修士爱用。', power: 3, attackBonus: 4.8, defenseBonus: 2.4, spellBonus: 0.15, price: 200, craftable: true },
  { id: 'taiyi', name: '太一玄光剑', category: 'faqi', realm: 8, desc: '筑基级法器，斩妖除魔。', power: 8, attackBonus: 12.8, defenseBonus: 6.4, spellBonus: 0.15, price: 800, craftable: true },
];

// 灵物
export const LINGWU_LIST: Item[] = [
  { id: 'yueyushi', name: '月玉石', category: 'lingwu', realm: 1, desc: '望月湖特产灵材，太阴月华凝聚。', price: 20 },
  { id: 'sheyuanmu', name: '蛇元木', category: 'lingwu', realm: 1, desc: '蛇蟒妖兽骨血所凝，炼丹材料。', price: 15 },
  { id: 'baozhumu', name: '宝珠木', category: 'lingwu', realm: 1, desc: '炼制阳青丹的灵材。', price: 18 },
];

// V2.2新增：场景动作产出物品（灵物/灵资/材料）
export const ACTION_ITEMS: Item[] = [
  // 望月湖产出
  { id: 'luweijing', name: '芦苇茎', category: 'material', realm: 0, desc: '眉尺河边芦苇，可编织。', price: 2 },
  { id: 'qingweiyu', name: '青尾鱼', category: 'material', realm: 0, desc: '眉尺河特产青尾，鲜美可食。', price: 3 },
  { id: 'hexie', name: '河蟹', category: 'material', realm: 0, desc: '眉尺河蟹，秋季最肥。', price: 4 },
  // 后山产出
  { id: 'yeguo', name: '野果', category: 'material', realm: 0, desc: '后山野生浆果，酸甜可口。', price: 1 },
  { id: 'shougu', name: '兽骨', category: 'material', realm: 0, desc: '野兽骨骼，可入药/炼器。', price: 5 },
  { id: 'shoupi', name: '兽皮', category: 'material', realm: 0, desc: '野兽皮毛，可制衣甲。', price: 6 },
  // 山脚产出
  { id: 'lingcao', name: '低级灵草', category: 'lingwu', realm: 1, desc: '大黎山脚常见灵草，炼丹辅料。', price: 8 },
  { id: 'tiekuang', name: '铁矿石', category: 'material', realm: 0, desc: '普通铁矿石，凡人锻器原料。', price: 4 },
  // 深山产出
  { id: 'gaojilingyao', name: '高阶灵药', category: 'lingwu', realm: 3, desc: '大黎山深处的高阶灵药，炼制中品丹药。', price: 25 },
  { id: 'xiyoukuangshi', name: '稀有矿石', category: 'material', realm: 3, desc: '深山中罕见的矿石，炼器上品。', price: 30 },
  { id: 'yaoshoucailiao', name: '妖兽材料', category: 'lingwu', realm: 3, desc: '妖兽的骨、血、筋，炼丹炼器皆可。', price: 20 },
  // 探索产出
  { id: 'gufacanye', name: '古法残页', category: 'special', realm: 5, desc: '上古术法残页，洞天遗迹中偶得。' },
];

// 特殊物品
export const SPECIAL_ITEMS: Item[] = [
  { id: 'xuanjian', name: '玄鉴', category: 'special', realm: 0, desc: '青灰色铜镜，陆江仙残魂所附。镜面与镜身分离，需收集仙鉴碎片修复。' },
  { id: 'xuanjian_frag', name: '仙鉴碎片', category: 'special', realm: 0, desc: '玄鉴镜身碎片，共7枚，用于修复裂痕。' },
  { id: 'taiyin_jue', name: '太阴吐纳养轮经', category: 'special', realm: 1, desc: '月华元府胎息功法，李家核心传承。' },
  { id: 'xuanzhu_jue', name: '玄珠祀灵术', category: 'special', realm: 0, desc: '玄鉴本命法诀，凝聚玄珠符种。' },
  { id: 'jieyin_fa', name: '接引法', category: 'special', realm: 0, desc: '受种修炼法门，李家修士入门功法。' },
  // V3.18（T3）：求金法玉简——紫府→金丹的「法」。id 约定 `qiujin_<methodId>`（见 player.useBagItem 分派）
  // ⚠ 五行求金法在原著里就是**果位之主坑门下**的假法（「分明是不想两人突破成功」），此处照原著保留其骗局性，
  //   但按用户裁决「均给鉴别手段」：玩家可花代价鉴别后再决定用不用。
  { id: 'qiujin_wuxing', name: '五行求金法（玉简）', category: 'special', realm: 9, desc: '坊间流传极广的求金法玉简，售价不高。上应五星、下合五方——听起来十分堂皇。', price: 180 },
  { id: 'qiujin_xushi', name: '虚实求金法残篇', category: 'special', realm: 9, desc: '古旧残篇，阙了后半卷。以虚证实、以实证虚，取「一实一虚」之数相激成金。', price: 320 },
  // V3.19（T5）：道途关系残卷——研读可探明**一条**本道可借闰关系（知识迷雾的四渠道之一）
  { id: 'dao_rel_juan', name: '道途关系残卷', category: 'special', realm: 8, desc: '不知何人批注的残卷，字迹杂乱，偶有「某道与某道有闰」一类旁注——三宗七门也没有哪本典籍肯明说的事。', price: 260 },
];

// V2.5新增：神通功法玉简（总纲§7.1 五道神通搜集loop）
// id约定 gf_<dao>_<seq> ↔ 神通 st_<dao>_<seq>（见 shentong.ts gongfaItemToShentong）
export const GONGFA_ITEMS: Item[] = [
  { id: 'gf_taiyin_1', name: '《月落星沉》玉简', category: 'gongfa', realm: 9, desc: '太阴第一道神通功法玉简。研读可修成神通。', price: 300 },
  { id: 'gf_taiyin_2', name: '《玄光凝魄》玉简', category: 'gongfa', realm: 9, desc: '太阴第二道神通功法玉简。', price: 350 },
  { id: 'gf_taiyin_3', name: '《玉蟾含烟》玉简', category: 'gongfa', realm: 9, desc: '太阴第三道神通功法玉简。', price: 400 },
  { id: 'gf_taiyin_4', name: '《太阴炼形》玉简', category: 'gongfa', realm: 9, desc: '太阴第四道神通功法玉简。', price: 450 },
  { id: 'gf_taiyin_5', name: '《望舒御月》玉简', category: 'gongfa', realm: 9, desc: '太阴第五道神通功法玉简，五道圆满可启求金。', price: 500 },
  { id: 'gf_taiyang_1', name: '《旭日东升》玉简', category: 'gongfa', realm: 9, desc: '太阳第一道神通功法玉简。', price: 300 },
  { id: 'gf_taiyang_2', name: '《金乌焚野》玉简', category: 'gongfa', realm: 9, desc: '太阳第二道神通功法玉简。', price: 350 },
  { id: 'gf_taiyang_3', name: '《阳关三叠》玉简', category: 'gongfa', realm: 9, desc: '太阳第三道神通功法玉简。', price: 400 },
  { id: 'gf_taiyang_4', name: '《日曜天心》玉简', category: 'gongfa', realm: 9, desc: '太阳第四道神通功法玉简。', price: 450 },
  { id: 'gf_taiyang_5', name: '《骄阳普照》玉简', category: 'gongfa', realm: 9, desc: '太阳第五道神通功法玉简。', price: 500 },
  { id: 'gf_duijin_1', name: '《金风肃杀》玉简', category: 'gongfa', realm: 9, desc: '兑金第一道神通功法玉简。', price: 300 },
  { id: 'gf_duijin_2', name: '《兑金鸣锋》玉简', category: 'gongfa', realm: 9, desc: '兑金第二道神通功法玉简。', price: 350 },
  { id: 'gf_duijin_3', name: '《白刃霜雪》玉简', category: 'gongfa', realm: 9, desc: '兑金第三道神通功法玉简。', price: 400 },
  { id: 'gf_duijin_4', name: '《万刃归一》玉简', category: 'gongfa', realm: 9, desc: '兑金第四道神通功法玉简。', price: 450 },
  { id: 'gf_duijin_5', name: '《金斤断岳》玉简', category: 'gongfa', realm: 9, desc: '兑金第五道神通功法玉简。', price: 500 },
];

// 全部物品合集
import { FAQI_FULL } from './faqi-full';
import { DANYAO } from './danyao';

// V3.0：丹药全量29种并入（与DAN_LIST重名id者以DAN_LIST价格口径优先，craft参数仍由danyao.ts提供）
const _danIds = new Set(DAN_LIST.map(d => d.id));

/** V3.0：原著法器六阶（67件）已符合Item接口，直接并入物品总表 */
export const ALL_ITEMS: Item[] = [
  ...DAN_LIST,
  ...(DANYAO as Item[]).filter(d => !_danIds.has(d.id)),
  ...FAQI_LIST, ...(FAQI_FULL as Item[]),
  ...LINGWU_LIST, ...ACTION_ITEMS, ...SPECIAL_ITEMS, ...GONGFA_ITEMS,
];

// 物品查找
export function getItem(id: string): Item | undefined {
  return ALL_ITEMS.find(i => i.id === id);
}

export function getItemName(id: string): string {
  return getItem(id)?.name || id;
}
