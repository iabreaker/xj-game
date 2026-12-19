/**
 * daotong.ts — 道统克制关系系统
 * 来源：玄鉴仙族Wiki道统丨神通丨仙基
 *
 * 阴阳六道 + 五德二十五道 + 十二炁 + 三雷 = 59果位
 */

export type KeChiType = 'strong' | 'weak' | 'mutual' | 'same' | 'none';

export interface KeChiResult {
  type: KeChiType;
  attackBonus: number;  // 攻击加成
  defenseBonus: number; // 防御加成
  hasDebuff: boolean;   // 是否附加道伤
  desc: string;
}

// 道统分类
export type DaoCategory = 'yin' | 'yang' | 'metal' | 'wood' | 'water' | 'fire' | 'earth' | 'qi' | 'thunder' | 'special' | 'ancient';

export interface DaoTong {
  id: string;           // 道统ID
  name: string;         // 道统名
  category: DaoCategory;
  desc: string;         // 描述
  fruit?: string;       // 果位持有者
  cultBonus?: number;   // 修炼速度加成（特定场景）
  alias?: string[];     // 别称（V3.0：原著XT_DAO口径）
}

// 阴阳六道
export const YANG_DAO: DaoTong[] = [
  { id: 'taiyin', name: '太阴', category: 'yin', desc: '道藏第一，潜藏第一，擅避灾劫。损、亏、缺、藏乃太阴仪事。', fruit: '玄鉴中' },
  { id: 'shaoyin', name: '少阴', category: 'yin', desc: '阴中为阳，主寒却有火，控摄水火。', fruit: '道统孱弱' },
  { id: 'jueyin', name: '厥阴', category: 'yin', desc: '群居喜乱，上性修在身，下衍化百邪。', fruit: '无人' },
  { id: 'taiyang', name: '太阳', category: 'yang', desc: '日间第一显，镇压荡魔，克制隐匿遁法。', fruit: '不显' },
  { id: 'shaoyang', name: '少阳', category: 'yang', desc: '阴消阳长，擅走脱，三分变化。', fruit: '盈昃三分' },
  { id: 'mingyang', name: '明阳', category: 'yang', desc: '帝君之道，重上下尊卑，憎弱喜强。阳极逆位。', fruit: '李乾元' },
];

// 五德二十五道
export const METAL_DAO: DaoTong[] = [
  { id: 'duijin', name: '兑金', category: 'metal', desc: '森冷金铁，喜缺变革，杀伐折毁。', fruit: '太元真君' },
  { id: 'xiaojin', name: '逍金', category: 'metal', desc: '金德中最柔和，蕴容均平，擅长隐匿。不惧离火。' },
  { id: 'qijin', name: '齐金', category: 'metal', desc: '收蓄之金，吞而不吐，擅炼器。' },
  { id: 'kujin', name: '库金', category: 'metal', desc: '潜藏之金，启阵法秘藏，气息隐匿。' },
  { id: 'gengjin', name: '庚金', category: 'metal', desc: '锐光金煞，喜变革，最不惧火，肃杀春木。' },
];

export const WOOD_DAO: DaoTong[] = [
  { id: 'zhengmu', name: '正木', category: 'wood', desc: '甲乙木正位，坚硬如石，死而不朽。最不惧火。' },
  { id: 'baomu', name: '保木', category: 'wood', desc: '藏纳滋养，丰收。' },
  { id: 'jimu', name: '集木', category: 'wood', desc: '群佳合归，长寿自愈，擅守擅困。克制少阴。' },
  { id: 'jiaomu', name: '角木', category: 'wood', desc: '资生繁衍，疗愈偏愈人。' },
  { id: 'gengmu', name: '更木', category: 'wood', desc: '善破阵。' },
];

export const WATER_DAO: DaoTong[] = [
  { id: 'kanshui', name: '坎水', category: 'water', desc: '水德正位，溪流坎坷，习险与浩瀚。' },
  { id: 'fushui', name: '府水', category: 'water', desc: '兴泽在湖，驱散法力，克制飞行遁法。' },
  { id: 'heshui', name: '合水', category: 'water', desc: '水脉之主，侵蚀法力、迷乱、封锁。' },
  { id: 'pinshui', name: '牝水', category: 'water', desc: '蕴藏未发，最善疗愈偏自愈。擅治并火之伤。' },
  { id: 'lushui', name: '渌水', category: 'water', desc: '清浊沉浮，善遁变，隔绝灵识。克制晞炁。' },
];

export const FIRE_DAO: DaoTong[] = [
  { id: 'lihuo', name: '离火', category: 'fire', desc: '火德正位，越烧越盛，焚金煮海。' },
  { id: 'zhenhuo', name: '真火', category: 'fire', desc: '先天治命之火，焚化灼烧火德首位，克制隐匿。' },
  { id: 'binghuo', name: '并火', category: 'fire', desc: '焚命去识，附骨之疽，主病痛。克制集木、寒炁。' },
  { id: 'muhuo', name: '牡火', category: 'fire', desc: '受藏之火，玄丹之母擅炼丹。克制少阴。' },
  { id: 'honghuo', name: '灴火', category: 'fire', desc: '腾发升腾流变，变化万千毁灭秩序。' },
];

export const EARTH_DAO: DaoTong[] = [
  { id: 'gentu', name: '艮土', category: 'earth', desc: '土德正位，擅长防守、护佑、搬移。' },
  { id: 'wutu', name: '戊土', category: 'earth', desc: '司命伏治万物，戊土无漏令神通齐衰。克制明阳、仙修。镇雷。' },
  { id: 'guitu', name: '归土', category: 'earth', desc: '养鬼，社稷民生，天下归心。' },
  { id: 'baotu', name: '宝土', category: 'earth', desc: '孳孳生养万物，能疗伤养人养器。' },
  { id: 'xuantu', name: '宣土', category: 'earth', desc: '金刚不摧雷霆不坏，支配众生设立神祇。' },
  { id: 'qingxuan', name: '青宣', category: 'earth', desc: '祝术明神守性，神道敕封治理灵山。克制魔修。' },
];

// 十二炁
export const QI_DAO: DaoTong[] = [
  { id: 'qingqi', name: '清炁', category: 'qi', desc: '诸炁本源，诸灵所诞根基，道德祖。' },
  { id: 'suiqi', name: '邃炁', category: 'qi', desc: '十二炁之太始魔道，为灾为劫，诸法不侵。克制晞炁、煞炁。' },
  { id: 'ziqi', name: '紫炁', category: 'qi', desc: '以道行闻名，紫气东来，修内重德，善百艺。' },
  { id: 'zhenqi', name: '真炁', category: 'qi', desc: '神威玄明，奉武修真，均平阴阳，最破饰伪。不惧五德正位。' },
  { id: 'hanqi', name: '寒炁', category: 'qi', desc: '三阴生寒，号为佐使。' },
  { id: 'xiqi', name: '晞炁', category: 'qi', desc: '三阳驭晞，太阳初升，渡阴代夜。克制明阳、寒炁。' },
  { id: 'ruiqi', name: '瑞炁', category: 'qi', desc: '感应福祸，加持鸿运，可助炼丹炼器功成。' },
  { id: 'shaqi', name: '煞炁', category: 'qi', desc: '侵蚀皮肉，法躯聚散随心。金从煞中出。被离火、邃炁克制。' },
  { id: 'zheqi', name: '谪炁', category: 'qi', desc: '杳暝沉暗之主，生死寂灭，拘束转世。擅守不擅攻。' },
  { id: 'huaqi', name: '华炁', category: 'qi', desc: '华光五彩宝光，香火众生之念。克制都卫。' },
  { id: 'shangyi', name: '上仪', category: 'qi', desc: '超凡脱俗光明玄业，晚兴早匿，擅守不擅攻。克制执孛。' },
  { id: 'xiayi', name: '下仪', category: 'qi', desc: '对应上仪，阴司把持果位。' },
];

// 三雷
export const THUNDER_DAO: DaoTong[] = [
  { id: 'xuanlei', name: '玄雷', category: 'thunder', desc: '敕为天罚，破除抵御，不测之威。最克魔修、集木。最破阴寒。' },
  { id: 'xiaolei', name: '霄雷', category: 'thunder', desc: '与玄雷为阴阳二雷，对元雷为偶。' },
  { id: 'yuanlei', name: '元雷', category: 'thunder', desc: '去金承土。' },
];

// 并古八道（V3.0 补全：原著58果位之48-55）
export const ANCIENT_DAO: DaoTong[] = [
  { id: 'bingxiu', name: '并鸺', category: 'ancient', desc: '并古鬼神之道，渡阴御鬼，鸺葵月华分府一脉。仙基「飓鬼阴」「枭逐狸」。被太阳、明阳克制。', alias: ['鸺葵'] },
  { id: 'shangwu', name: '上巫', category: 'ancient', desc: '巫祝之道，驱鬼避查，槐荫蔽宅。仙基「槐荫鬼」「勿查我」「应帝王」。被太阳、明阳克制。' },
  { id: 'yuzhen', name: '玉真', category: 'ancient', desc: '仙宫宿卫之道，守中有养，可一路成长。仙基「玉中人」「青玉崖」「道合真」。李家《叩庭宿卫诀》一脉。' },
  { id: 'hengzhu', name: '衡祝', category: 'ancient', desc: '祝术祭祀之道，量灾衡祸。仙基「殿阳虎」「斛量灾」。衡祝道一脉。' },
  { id: 'quandan', name: '全丹', category: 'ancient', desc: '丹道至道，融汞归铅，养汞饵铅。仙基「浥铅华」「金书序」。强克制坎水；被合水克制。' },
  { id: 'zhibo', name: '执孛', category: 'ancient', desc: '孛星之道，形渡阡陌。仙基「形渡阡」「相离绝」。别称「修越」（原著无修越宗，修越宗系旧版杜撰名）。', alias: ['修越'] },
  { id: 'sitian', name: '司天', category: 'ancient', desc: '司天监世之道，布序斗衡。仙基「听醒辰」「神布序」「斗衡玄」。' },
  { id: 'duwei', name: '都卫', category: 'ancient', desc: '四方戍卫之道，戍守边域。仙基「降魂闻」「东羽山」「北漠庭」。白邺都仙道一脉。被太阳克制。' },
];

// 特殊道统（V3.0 补全：空证/虹霞/长庚）
export const SPECIAL_DAO: DaoTong[] = [
  { id: 'shenkui', name: '身夔', category: 'special', desc: '空证果位：以有证无，本无此位，借或藏而空证得出。异象为木石流泪等灵异。' },
  { id: 'hongxia', name: '虹霞', category: 'special', desc: '虹霞之道（别称霞光），虹现霞飞之际证位。仙基「长霞雾」「晚据川」。落霞山一脉，强克制明阳。', alias: ['霞光'] },
  { id: 'jiandao', name: '长庚', category: 'special', desc: '剑道正名（太白长庚星），仅2道神通，不可求金。剑门一脉，强克制集木、更木。', alias: ['剑道'] },
];

// 所有道统合集（58果位全集）
export const ALL_DAO: DaoTong[] = [
  ...YANG_DAO, ...METAL_DAO, ...WOOD_DAO, ...WATER_DAO, ...FIRE_DAO, ...EARTH_DAO, ...QI_DAO, ...THUNDER_DAO,
  ...ANCIENT_DAO, ...SPECIAL_DAO,
];

// 道统查找
export function getDaoTong(id: string): DaoTong | undefined {
  return ALL_DAO.find(d => d.id === id);
}

/**
 * 克制关系判定
 * 强克制: +40%攻击 +30%防御 附加道伤
 * 弱克制: +20%攻击 +15%防御
 * 互克: +30%攻击 -15%防御 双方增伤
 * 同道: -10%攻击 +20%防御
 */
export function getKeChi(attackerDao: string, defenderDao: string): KeChiResult {
  if (attackerDao === defenderDao) {
    return { type: 'same', attackBonus: -0.10, defenseBonus: 0.20, hasDebuff: false, desc: '同道统，互相了解' };
  }

  const a = getDaoTong(attackerDao);
  const d = getDaoTong(defenderDao);
  if (!a || !d) {
    return { type: 'none', attackBonus: 0, defenseBonus: 0, hasDebuff: false, desc: '无特殊关系' };
  }

  // 强克制表（攻击方克制防守方）
  const strongKe: Record<string, string[]> = {
    // 阴阳互克（此重彼轻型）；taiyang含V3.0扩展见下方
    'taiyin': ['taiyang'],
    // 火克金
    'lihuo': ['duijin', 'qijin', 'kujin', 'jiaomu', 'shaqi'],
    'zhenhuo': ['duijin', 'xiaojin', 'qijin', 'kujin', 'suiqi'],
    // 金克木
    'gengjin': ['zhengmu', 'jimu', 'jiaomu', 'gengmu'],
    'duijin': ['zhengmu', 'jimu', 'jiaomu'],
    // 土克水
    'wutu': ['kanshui', 'fushui', 'lushui'],
    'gentu': ['kanshui'],
    // 水克火
    'pinshui': ['binghuo'],
    // 雷克魔
    'xuanlei': ['suiqi', 'jimu', 'hanqi'],
    // 晞炁克制
    'xiqi': ['mingyang', 'hanqi'],
    // 渌水克晞炁
    'lushui': ['xiqi'],
    // 邃炁克制
    'suiqi': ['xiqi', 'shaqi'],
    // 青宣克魔
    'qingxuan': ['suiqi', 'shaqi'],
    // 牡火克少阴
    'muhuo': ['shaoyin'],
    // 并火克集木寒炁
    'binghuo': ['jimu', 'hanqi'],
    // ===== V3.0 新增（并古/空证/虹霞/长庚，kechi.js权重+2口径） =====
    // 全丹克坎水（丹道化水）
    'quandan': ['kanshui'],
    // 太阳克并鸺/上巫/都卫（日破鬼神）
    'taiyang': ['taiyin', 'bingxiu', 'shangwu', 'duwei'],
    // 明阳克并鸺/上巫
    'mingyang': ['bingxiu', 'shangwu'],
    // 虹霞克明阳（霞光蚀帝）
    'hongxia': ['mingyang'],
    // 长庚（剑道）克集木/更木（金肃春木）
    'jiandao': ['jimu', 'gengmu'],
    // 合水克全丹（水漫丹炉）
    'heshui': ['binghuo', 'honghuo', 'quandan'],
  };

  // 互克关系（双方均增伤）
  const mutualKe: [string, string][] = [
    ['mingyang', 'jueyin'],  // 明阳↔厥阴，强者愈强
  ];

  // 弱克制（攻击方略克制防守方）
  const weakKe: Record<string, string[]> = {
    'kanshui': ['binghuo'],
    'heshui': ['lihuo'],
    'gengmu': ['wutu'],  // 更木善破阵（弱）
    'zhengmu': ['wutu'], // 正木克戊土（仅一道术）
  };

  if (strongKe[attackerDao]?.includes(defenderDao)) {
    return { type: 'strong', attackBonus: 0.40, defenseBonus: 0.30, hasDebuff: true, desc: `${a.name}强克制${d.name}` };
  }
  if (strongKe[defenderDao]?.includes(attackerDao)) {
    // 被克制方反而减伤
    return { type: 'weak', attackBonus: -0.20, defenseBonus: 0.30, hasDebuff: false, desc: `${d.name}克制${a.name}，攻方受制` };
  }
  if (mutualKe.some(([x, y]) => (x === attackerDao && y === defenderDao) || (y === attackerDao && x === defenderDao))) {
    return { type: 'mutual', attackBonus: 0.30, defenseBonus: -0.15, hasDebuff: true, desc: `${a.name}与${d.name}互克，双方均增伤` };
  }
  if (weakKe[attackerDao]?.includes(defenderDao)) {
    return { type: 'weak', attackBonus: 0.20, defenseBonus: 0.15, hasDebuff: false, desc: `${a.name}弱克制${d.name}` };
  }

  return { type: 'none', attackBonus: 0, defenseBonus: 0, hasDebuff: false, desc: '无特殊关系' };
}

// ===== V3.1 道途关系体系（需求4.6：紫府禁学相冲神通 / 求金闰位借道） =====

export type DaoRelation = '无' | '近邻' | '对炁' | '同根远亲' | '五德映照';

/** 道统分组（五德/三阳/三阴/十二炁/三雷/并古/特殊）——用于关系判定 */
const DAO_GROUP: Record<string, string> = {
  // 三阴三阳
  taiyin: '三阴', shaoyin: '三阴', jueyin: '三阴',
  taiyang: '三阳', shaoyang: '三阳', mingyang: '三阳',
  // 五德
  duijin: '金德', xiaojin: '金德', qijin: '金德', kujin: '金德', gengjin: '金德',
  zhengmu: '木德', baomu: '木德', jimu: '木德', jiaomu: '木德', gengmu: '木德',
  kanshui: '水德', fushui: '水德', heshui: '水德', pinshui: '水德', lushui: '水德',
  lihuo: '火德', zhenhuo: '火德', binghuo: '火德', muhuo: '火德', honghuo: '火德',
  gentu: '土德', wutu: '土德', guitu: '土德', baotu: '土德', xuantu: '土德', qingxuan: '土德',
  // 十二炁
  qingqi: '十二炁', suiqi: '十二炁', ziqi: '十二炁', zhenqi: '十二炁', hanqi: '十二炁',
  xiqi: '十二炁', ruiqi: '十二炁', shaqi: '十二炁', zheqi: '十二炁', huaqi: '十二炁',
  shangyi: '十二炁', xiayi: '十二炁',
  // 三雷
  xuanlei: '三雷', xiaolei: '三雷', yuanlei: '三雷',
  // 并古
  bingxiu: '并古', shangwu: '并古', yuzhen: '并古', hengzhu: '并古', quandan: '并古',
  zhibo: '并古', sitian: '并古', duwei: '并古',
  // 特殊
  shenkui: '特殊', hongxia: '特殊', jiandao: '特殊',
};

/** 对炁表（十二炁两两相对） */
const QI_COUNTERPART: Record<string, string> = {
  qingqi: 'suiqi', suiqi: 'qingqi', xiqi: 'hanqi', hanqi: 'xiqi',
  huaqi: 'zheqi', zheqi: 'huaqi', zhenqi: 'ziqi', ziqi: 'zhenqi',
  shaqi: 'ruiqi', ruiqi: 'shaqi', xiayi: 'shangyi', shangyi: 'xiayi',
};

/** 五德映照表（三雷/并古 → 五德组） */
const AFFINITY_GROUP: Record<string, string> = {
  xiaolei: '水德', yuanlei: '土德', xuanlei: '火德',
  bingxiu: '水德', shangwu: '木德', yuzhen: '金德', hengzhu: '火德', qingxuan: '土德',
};

/** 道途关系判定（relationKind 原著口径） */
export function relationKind(source: string, target: string): DaoRelation {
  if (!source || !target || source === target) return '无';
  const gs = DAO_GROUP[source], gt = DAO_GROUP[target];
  if (!gs || !gt) return '无';
  if (QI_COUNTERPART[source] === target) return '对炁';
  // 同根远亲：同属一个五德组（金德↔金德）或同为十二炁
  const fiveDe = ['金德', '木德', '水德', '火德', '土德'];
  if ((fiveDe.includes(gs) || gs === '十二炁') && gs === gt) return '同根远亲';
  if (AFFINITY_GROUP[source] === gt || AFFINITY_GROUP[target] === gs) return '五德映照';
  return '无';
}

/** 禁止互闰判定（原著 isForbiddenIntercalary 口径：水德不可借三阳、火德不可借三阴；虹霞仅借戊土） */
export function isForbiddenIntercalary(source: string, target: string): boolean {
  const gs = DAO_GROUP[source], gt = DAO_GROUP[target];
  if (gs === '水德' && gt === '三阳') return true;
  if (gs === '火德' && gt === '三阴') return true;
  if (source === 'hongxia') return target !== 'wutu';
  if (target === 'hongxia') return source !== 'wutu';
  return false;
}

/** 是否可借闰（本道 + 他道可显闰位）：关系 ∈ {对炁/同根远亲/五德映照} 且不禁止 */
export function canIntercalary(source: string, target: string): boolean {
  if (isForbiddenIntercalary(source, target) || isForbiddenIntercalary(target, source)) return false;
  return ['对炁', '同根远亲', '五德映照'].includes(relationKind(source, target));
}

/** 紫府修神通合法性：本道任意；他道须「可借闰」（不冲）——需求4.6「紫府不能学习相互冲道途的神通」 */
export function canLearnShentong(selfDao: string, targetDao: string): boolean {
  if (selfDao === targetDao) return true;
  return canIntercalary(selfDao, targetDao);
}
