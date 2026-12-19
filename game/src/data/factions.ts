/**
 * factions.ts — 原著可交互势力体系（生成文件，勿手改）
 * 由 scripts/gen-factions.mjs 从 docs/shili和人物Data.txt 生成
 * 共 59 方势力（道胎→胎息六级），基础交互：交好15灵/进贡25灵/疏远/宝库求宝
 * 高级外交（结盟/通商/联姻/求援）为通用动作，不受 actions 限制，由好感门槛控制（见 stores/faction.ts）
 * 交互标签：jiaohao=交好(15灵) jingong=进贡(25灵) shuyuan=疏远 baoku=宝库求宝(需好感≥10)
 */
import type { Item } from './items';

export type FactionLevel = 'daotai' | 'jindan' | 'zifu' | 'zhuji' | 'lianqi' | 'taixi';
export type FactionAction = 'jiaohao' | 'jingong' | 'shuyuan' | 'baoku';

export interface Faction {
  id: string;
  name: string;
  dao?: string;          // 主道统ID
  daoCn?: string;
  level: FactionLevel;   // 势力级别
  realm: number;         // 对应境界数值
  tribute: number;       // 盟约岁贡（灵石/年，结盟后入账）
  goodwill: number;      // 初始好感
  stanceCn: string;      // 初始关系（中立/同盟/敌对/紧张/友善/交好/亲密）
  desc: string;          // 原著关系描述
  actions: FactionAction[];
}

export const FACTIONS: Faction[] = [
  {
    id: 'fc_1', name: '落霞山', dao: 'hongxia', daoCn: '虹霞/戊土',
    level: 'daotai', realm: 11, tribute: 80,
    goodwill: 0, stanceCn: '中立',
    desc: '反复转世十九次，仙旨诛李氏三脉（东戊门下，铲除后「东戊天残存来袭」亦不再犯境）',
    actions: ['jiaohao', 'jingong', 'shuyuan'],
  },
  {
    id: 'fc_2', name: '妙繁天·须相仙人', dao: 'baotu', daoCn: '宝土/灵宝',
    level: 'daotai', realm: 11, tribute: 80,
    goodwill: 0, stanceCn: '中立',
    desc: '灵宝道统，坐镇宝土正果（求宝土余/闰需其好感=10）',
    actions: ['jiaohao', 'jingong', 'shuyuan'],
  },
  {
    id: 'fc_3', name: '阴司',
    level: 'daotai', realm: 11, tribute: 80,
    goodwill: 0, stanceCn: '中立',
    desc: '"帝与神"之仇，推波助澜使李乾元身陨',
    actions: ['jiaohao', 'jingong', 'shuyuan'],
  },
  {
    id: 'fc_4', name: '观化天楼道',
    level: 'daotai', realm: 11, tribute: 80,
    goodwill: 0, stanceCn: '中立',
    desc: '观化真君道场（疑似道胎）',
    actions: ['jiaohao', 'jingong', 'shuyuan'],
  },
  {
    id: 'fc_5', name: '北释·七相',
    level: 'jindan', realm: 10, tribute: 50,
    goodwill: 8, stanceCn: '同盟',
    desc: '贯穿始终，九世摩诃近法相',
    actions: ['jiaohao', 'jingong', 'baoku', 'shuyuan'],
  },
  {
    id: 'fc_6', name: '金羽宗', dao: 'mingyang', daoCn: '明阳/离火/金德',
    level: 'jindan', realm: 10, tribute: 50,
    goodwill: 15, stanceCn: '同盟',
    desc: '话事人·太元真君张元禹，顶级金丹、掌仙器「尊执上青宫」威势近道胎。越国霸主，觊觎玄鉴屡试探',
    actions: ['jiaohao', 'jingong', 'baoku', 'shuyuan'],
  },
  {
    id: 'fc_7', name: '龙属·东海蛟宫', dao: 'heshui', daoCn: '合水/龙属',
    level: 'jindan', realm: 10, tribute: 50,
    goodwill: 0, stanceCn: '中立',
    desc: '表面交好实则利用，望月湖化血海之局（北嘉冲真龙级大妖，铲除后「真龙压境」亦不再犯境）',
    actions: ['jiaohao', 'jingong', 'shuyuan'],
  },
  {
    id: 'fc_8', name: '渌水真君·杜青', dao: 'lushui', daoCn: '渌水',
    level: 'jindan', realm: 10, tribute: 50,
    goodwill: 0, stanceCn: '中立',
    desc: '渌水有"天下覆"之损故偏阴',
    actions: ['jiaohao', 'jingong', 'shuyuan'],
  },
  {
    id: 'fc_9', name: '南海雷道余孽',
    level: 'jindan', realm: 10, tribute: 50,
    goodwill: 0, stanceCn: '中立',
    desc: '雷宫破灭后遁入南海',
    actions: ['jiaohao', 'jingong', 'shuyuan'],
  },
  {
    id: 'fc_10', name: '修越宗', dao: 'zhibo', daoCn: '修越',
    level: 'jindan', realm: 10, tribute: 50,
    goodwill: 0, stanceCn: '中立',
    desc: '太越真君坐镇，占修越果位——山门紧闭不预纷争（注：长怀山与修越宗不同，太益真君居长怀山，仅占归土闰位）',
    actions: ['jiaohao', 'jingong', 'shuyuan'],
  },
  {
    id: 'fc_11', name: '玄女·牝水道', dao: 'pinshui', daoCn: '牝水',
    level: 'jindan', realm: 10, tribute: 50,
    goodwill: 0, stanceCn: '中立',
    desc: '玄号「胎息大脏玄牝」，坐镇牝水正果（求牝水余/闰需其好感=10）',
    actions: ['jiaohao', 'jingong', 'shuyuan'],
  },
  {
    id: 'fc_12', name: '阳瞝',
    level: 'jindan', realm: 10, tribute: 50,
    goodwill: 0, stanceCn: '中立',
    desc: '李乾元之伤为其所留',
    actions: ['jiaohao', 'jingong', 'shuyuan'],
  },
  {
    id: 'fc_13', name: '白邺都仙道', dao: 'duwei', daoCn: '都卫/南惆水',
    level: 'zifu', realm: 9, tribute: 30,
    goodwill: -1, stanceCn: '紧张',
    desc: '江北海外归来',
    actions: ['jiaohao', 'jingong', 'shuyuan'],
  },
  {
    id: 'fc_14', name: '称昀门',
    level: 'zifu', realm: 9, tribute: 30,
    goodwill: 0, stanceCn: '中立',
    desc: '曾送白影金扣贺礼，后改属淮江道',
    actions: ['jiaohao', 'jingong', 'shuyuan'],
  },
  {
    id: 'fc_15', name: '赤礁岛', dao: 'hanqi', daoCn: '寒炁/并火',
    level: 'zifu', realm: 9, tribute: 30,
    goodwill: -1, stanceCn: '紧张',
    desc: '明方天石交易致李曦峻被害',
    actions: ['jiaohao', 'jingong', 'shuyuan'],
  },
  {
    id: 'fc_16', name: '纯一道', dao: 'taiyin', daoCn: '太阴',
    level: 'zifu', realm: 9, tribute: 30,
    goodwill: 1, stanceCn: '友善',
    desc: '李家借纯一接触太阴，根本法结璘章',
    actions: ['jiaohao', 'jingong', 'baoku', 'shuyuan'],
  },
  {
    id: 'fc_17', name: '大黎山妖洞',
    level: 'zifu', realm: 9, tribute: 30,
    goodwill: 0, stanceCn: '中立',
    desc: '有紫府狐妖与四神通妖王',
    actions: ['jiaohao', 'jingong', 'shuyuan'],
  },
  {
    id: 'fc_18', name: '大鸺葵观',
    level: 'zifu', realm: 9, tribute: 30,
    goodwill: 2, stanceCn: '交好',
    desc: '奎祈帮助李曦明，山门太行平海',
    actions: ['jiaohao', 'jingong', 'baoku', 'shuyuan'],
  },
  {
    id: 'fc_19', name: '衡祝道',
    level: 'zifu', realm: 9, tribute: 30,
    goodwill: 3, stanceCn: '亲密',
    desc: '先友好后紧张，与金羽不合',
    actions: ['jiaohao', 'jingong', 'baoku', 'shuyuan'],
  },
  {
    id: 'fc_20', name: '剑门·万昱剑门',
    level: 'zifu', realm: 9, tribute: 30,
    goodwill: 3, stanceCn: '亲密',
    desc: '李尺泾曾入剑门，李家剑意录于剑书',
    actions: ['jiaohao', 'jingong', 'baoku', 'shuyuan'],
  },
  {
    id: 'fc_21', name: '静怡山',
    level: 'zifu', realm: 9, tribute: 30,
    goodwill: 2, stanceCn: '交好',
    desc: '玄岳长奚交好，嫡系拜其门下',
    actions: ['jiaohao', 'jingong', 'baoku', 'shuyuan'],
  },
  {
    id: 'fc_22', name: '九邱道统', dao: 'taiyin', daoCn: '太阴',
    level: 'zifu', realm: 9, tribute: 30,
    goodwill: 0, stanceCn: '中立',
    desc: '李曦明曾赴九邱仙山（孔雀海）',
    actions: ['jiaohao', 'jingong', 'shuyuan'],
  },
  {
    id: 'fc_23', name: '沐券门',
    level: 'zifu', realm: 9, tribute: 30,
    goodwill: 0, stanceCn: '中立',
    desc: '辅钺子坐镇',
    actions: ['jiaohao', 'jingong', 'shuyuan'],
  },
  {
    id: 'fc_24', name: '青池宗', dao: 'lushui', daoCn: '渌水/水德',
    level: 'zifu', realm: 9, tribute: 30,
    goodwill: 76, stanceCn: '同盟',
    desc: '迟尉视李家为血食，后司元礼掌权缓和',
    actions: ['jiaohao', 'jingong', 'baoku', 'shuyuan'],
  },
  {
    id: 'fc_25', name: '镗金门',
    level: 'zifu', realm: 9, tribute: 30,
    goodwill: -1, stanceCn: '紧张',
    desc: '司徒末与李家冲突，有金羽影子',
    actions: ['jiaohao', 'jingong', 'shuyuan'],
  },
  {
    id: 'fc_26', name: '屠钧门', dao: 'hanqi', daoCn: '寒炁/少阳',
    level: 'zifu', realm: 9, tribute: 30,
    goodwill: 0, stanceCn: '中立',
    desc: '剑修皋玄子寒炁一脉',
    actions: ['jiaohao', 'jingong', 'shuyuan'],
  },
  {
    id: 'fc_27', name: '萧初庭·衔忧萧氏', dao: 'kanshui', daoCn: '坎水',
    level: 'zifu', realm: 9, tribute: 30,
    goodwill: 0, stanceCn: '中立',
    desc: '萧家以炼丹起家，后为重要盟友。萧初庭求金遭神雷玄音鼓所伤、真灵藏匿登名石，坎水空悬（未证位）',
    actions: ['jiaohao', 'jingong', 'shuyuan'],
  },
  {
    id: 'fc_28', name: '玄妙观',
    level: 'zifu', realm: 9, tribute: 30,
    goodwill: 0, stanceCn: '中立',
    desc: '江北宗门封闭阵法，有封山之意',
    actions: ['jiaohao', 'jingong', 'shuyuan'],
  },
  {
    id: 'fc_29', name: '玄岳门',
    level: 'zifu', realm: 9, tribute: 30,
    goodwill: 2, stanceCn: '交好',
    desc: '与李家联姻，长奚真人寿尽托付',
    actions: ['jiaohao', 'jingong', 'baoku', 'shuyuan'],
  },
  {
    id: 'fc_30', name: '雪冀门',
    level: 'zifu', realm: 9, tribute: 30,
    goodwill: 0, stanceCn: '中立',
    desc: '数百年不入世',
    actions: ['jiaohao', 'jingong', 'shuyuan'],
  },
  {
    id: 'fc_31', name: '豫阳陈氏',
    level: 'zifu', realm: 9, tribute: 30,
    goodwill: 0, stanceCn: '中立',
    desc: '低调的紫府仙族',
    actions: ['jiaohao', 'jingong', 'shuyuan'],
  },
  {
    id: 'fc_32', name: '长霄门',
    level: 'zifu', realm: 9, tribute: 30,
    goodwill: -2, stanceCn: '敌对',
    desc: '长霄真人多次追杀李曦明至东海',
    actions: ['jiaohao', 'jingong', 'shuyuan'],
  },
  {
    id: 'fc_33', name: '治玄榭', dao: 'jueyin', daoCn: '厥阴/威显王信仰',
    level: 'zifu', realm: 9, tribute: 30,
    goodwill: -2, stanceCn: '敌对',
    desc: '杀李玄楼攻破宋境（卫悬因除外）',
    actions: ['jiaohao', 'jingong', 'shuyuan'],
  },
  {
    id: 'fc_34', name: '紫烟门', dao: 'ziqi', daoCn: '紫炁',
    level: 'zifu', realm: 9, tribute: 30,
    goodwill: 2, stanceCn: '交好',
    desc: '与李家关系密切，汀兰为李家布阵',
    actions: ['jiaohao', 'jingong', 'baoku', 'shuyuan'],
  },
  {
    id: 'fc_35', name: '安家',
    level: 'zhuji', realm: 8, tribute: 10,
    goodwill: -1, stanceCn: '紧张',
    desc: '安鹧言降李家成重要附庸',
    actions: ['jiaohao', 'jingong', 'shuyuan'],
  },
  {
    id: 'fc_36', name: '费家',
    level: 'zhuji', realm: 8, tribute: 10,
    goodwill: 0, stanceCn: '中立',
    desc: '寒云峰，曾为盟友后背叛',
    actions: ['jiaohao', 'jingong', 'shuyuan'],
  },
  {
    id: 'fc_37', name: '韩家',
    level: 'zhuji', realm: 8, tribute: 10,
    goodwill: 2, stanceCn: '交好',
    desc: '与李家合作（东硫）',
    actions: ['jiaohao', 'jingong', 'baoku', 'shuyuan'],
  },
  {
    id: 'fc_38', name: '密汎三宗', dao: 'heshui', daoCn: '合水',
    level: 'zhuji', realm: 8, tribute: 10,
    goodwill: 46, stanceCn: '同盟',
    desc: '合水道统三宗合流（密云洞为首），觊觎李家灵产，亦有矿脉通商之利（原著 txt_88 密泛观一脉）',
    actions: ['jiaohao', 'jingong', 'baoku', 'shuyuan'],
  },
  {
    id: 'fc_39', name: '宁家', dao: 'lushui', daoCn: '渌水',
    level: 'zhuji', realm: 8, tribute: 10,
    goodwill: 3, stanceCn: '亲密',
    desc: '秋湖仙子宁婉一脉',
    actions: ['jiaohao', 'jingong', 'baoku', 'shuyuan'],
  },
  {
    id: 'fc_40', name: '司马家',
    level: 'zhuji', realm: 8, tribute: 10,
    goodwill: 3, stanceCn: '亲密',
    desc: '司马元礼入长霄门，有联姻',
    actions: ['jiaohao', 'jingong', 'baoku', 'shuyuan'],
  },
  {
    id: 'fc_41', name: '田家',
    level: 'zhuji', realm: 8, tribute: 10,
    goodwill: 3, stanceCn: '亲密',
    desc: '李家外姓第一（玄锋母舅家）',
    actions: ['jiaohao', 'jingong', 'baoku', 'shuyuan'],
  },
  {
    id: 'fc_42', name: '郁家',
    level: 'zhuji', realm: 8, tribute: 10,
    goodwill: -2, stanceCn: '敌对',
    desc: '望月湖东岸霸主，与李家血仇',
    actions: ['jiaohao', 'jingong', 'shuyuan'],
  },
  {
    id: 'fc_43', name: '袁家', dao: 'qingxuan', daoCn: '青宣',
    level: 'zhuji', realm: 8, tribute: 10,
    goodwill: -1, stanceCn: '紧张',
    desc: '蕈林原，与李家联姻',
    actions: ['jiaohao', 'jingong', 'shuyuan'],
  },
  {
    id: 'fc_44', name: '陈冬河系',
    level: 'lianqi', realm: 7, tribute: 5,
    goodwill: 2, stanceCn: '交好',
    desc: '陈冬河娶李景恬，李家外姓客卿',
    actions: ['jiaohao', 'jingong', 'baoku', 'shuyuan'],
  },
  {
    id: 'fc_45', name: '汲家',
    level: 'lianqi', realm: 7, tribute: 5,
    goodwill: -1, stanceCn: '紧张',
    desc: '汲登齐设伏对付李项平',
    actions: ['jiaohao', 'jingong', 'shuyuan'],
  },
  {
    id: 'fc_46', name: '蒋家', dao: 'yuzhen', daoCn: '玉真',
    level: 'lianqi', realm: 7, tribute: 5,
    goodwill: -1, stanceCn: '紧张',
    desc: '望月湖前霸主，已灭族余孽',
    actions: ['jiaohao', 'jingong', 'shuyuan'],
  },
  {
    id: 'fc_47', name: '柳家',
    level: 'lianqi', realm: 7, tribute: 5,
    goodwill: 2, stanceCn: '交好',
    desc: '黎泾村四大姓，曾辉煌已落魄',
    actions: ['jiaohao', 'jingong', 'baoku', 'shuyuan'],
  },
  {
    id: 'fc_48', name: '卢家',
    level: 'lianqi', realm: 7, tribute: 5,
    goodwill: -1, stanceCn: '紧张',
    desc: '华芊山落李家',
    actions: ['jiaohao', 'jingong', 'shuyuan'],
  },
  {
    id: 'fc_49', name: '全氏',
    level: 'lianqi', realm: 7, tribute: 5,
    goodwill: 2, stanceCn: '交好',
    desc: '李曦治收全玉缎为徒，照料其老母',
    actions: ['jiaohao', 'jingong', 'baoku', 'shuyuan'],
  },
  {
    id: 'fc_50', name: '芮家/濮家',
    level: 'lianqi', realm: 7, tribute: 5,
    goodwill: -1, stanceCn: '紧张',
    desc: '黎夏郡',
    actions: ['jiaohao', 'jingong', 'shuyuan'],
  },
  {
    id: 'fc_51', name: '万家',
    level: 'lianqi', realm: 7, tribute: 5,
    goodwill: 1, stanceCn: '友善',
    desc: '投靠李家后被汲家与郁家所灭',
    actions: ['jiaohao', 'jingong', 'baoku', 'shuyuan'],
  },
  {
    id: 'fc_52', name: '许家',
    level: 'lianqi', realm: 7, tribute: 5,
    goodwill: 1, stanceCn: '友善',
    desc: '许五郎与柳凌真事，对抗李家大公子',
    actions: ['jiaohao', 'jingong', 'baoku', 'shuyuan'],
  },
  {
    id: 'fc_53', name: '北山越',
    level: 'taixi', realm: 1, tribute: 2,
    goodwill: -1, stanceCn: '紧张',
    desc: '被李家攻灭，狄黎由解为新王',
    actions: ['jiaohao', 'jingong', 'shuyuan'],
  },
  {
    id: 'fc_54', name: '东山越',
    level: 'taixi', realm: 1, tribute: 2,
    goodwill: -1, stanceCn: '紧张',
    desc: '李家实控，沙摩里为傀儡王',
    actions: ['jiaohao', 'jingong', 'shuyuan'],
  },
  {
    id: 'fc_55', name: '伽泥奚',
    level: 'taixi', realm: 1, tribute: 2,
    goodwill: -2, stanceCn: '敌对',
    desc: '北麓山越霸主，被李通崖斩杀',
    actions: ['jiaohao', 'jingong', 'shuyuan'],
  },
  {
    id: 'fc_56', name: '黎泾四大姓',
    level: 'taixi', realm: 1, tribute: 2,
    goodwill: 0, stanceCn: '中立',
    desc: '叶田李柳四姓，偶出灵窍',
    actions: ['jiaohao', 'jingong', 'shuyuan'],
  },
  {
    id: 'fc_57', name: '魔修群',
    level: 'taixi', realm: 1, tribute: 2,
    goodwill: -2, stanceCn: '敌对',
    desc: '多次被李家剿灭（裘籍血仇）',
    actions: ['jiaohao', 'jingong', 'shuyuan'],
  },
  {
    id: 'fc_58', name: '散修客卿·小族',
    level: 'taixi', realm: 1, tribute: 2,
    goodwill: 0, stanceCn: '中立',
    desc: '陈柳许任诸氏皆出灵窍子',
    actions: ['jiaohao', 'jingong', 'shuyuan'],
  },
  {
    id: 'fc_59', name: '巫山',
    level: 'taixi', realm: 1, tribute: 2,
    goodwill: -1, stanceCn: '紧张',
    desc: '端木奎金丹失败，山门被瓜分',
    actions: ['jiaohao', 'jingong', 'shuyuan'],
  },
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
