/**
 * dao_imagery.ts — 意象系统数据（V3.20 · T9）
 *
 * 原著依据【A】：「玉庭山有松有雪，意象甚合」（突破选址要看意象）；灵氛转象（石塘一年半载转【甲乙形】）；
 *   道法意象（西晏=【西少阳】）；斗法「占尽阵格意象的优势」。
 *
 * ⚠ 证据分级：
 *   · 【A】「意象影响修行与斗法」这一机制是原著明文。
 *   · 【C 项目实现·推】**具体标签取值**由本项目从「模拟器 `PATHS.imagery` 意象文本 + 原著印象」映射而来，
 *     属游戏改写，**不是原著著录**。每道的 `from` 字段保留其来源摘要，便于回查。
 *
 * ⚠ **封闭词表**是本模块的设计要点：场景意象与道途偏好必须取自**同一套标签**，
 *   否则两者永不相交 ⇒ 地利加成恒为 0 ⇒ 系统变成死代码（这正是本项目反复出现过的「配而不用」）。
 *   因此 `IMAGERY_TAGS` 是唯一词表，门禁会断言：场景标签、道途标签**都必须在词表内**，
 *   且**每一道至少能在某个场景里找到匹配**。
 */

/** 唯一意象词表（场景与道途共用；新增须同时确认有场景/道途使用它） */
export const IMAGERY_TAGS = [
  '月华', '云霞', '冰雪', '水泽', '海', '山林', '松木', '竹', '灵田',
  '金铁', '火', '雷', '山巅', '石土', '洞天', '庙祝', '符箓', '杀气', '星空', '城池',
] as const;

export type ImageryTag = typeof IMAGERY_TAGS[number];

/** 地利加成口径（设计 T9）：契合 1 个标签 +0.05；≥2 个 +0.08 */
export const DILI_BONUS_ONE = 0.05;
export const DILI_BONUS_MANY = 0.08;

export function diliBonusOf(hitCount: number): number {
  if (hitCount <= 0) return 0;
  return hitCount === 1 ? DILI_BONUS_ONE : DILI_BONUS_MANY;
}

export interface DaoImagery {
  dao: string;
  tags: ImageryTag[];
  /** 来源摘要（模拟器意象文本 / 原著印象），供回查，不参与计算 */
  from: string;
}

/**
 * 每道 2~3 个偏好意象（取自 IMAGERY_TAGS）。
 * 映射依据 = 模拟器 `PATHS.imagery` 文本（见 from），按"能否在场景中体现"择优取标签。
 */
export const DAO_IMAGERY: DaoImagery[] = [
  { dao: 'taiyin', tags: ['月华', '冰雪'], from: '模拟器：月光、桂树、玉兔蟾蜍、细雪、宫阙与琉璃' },
  { dao: 'shaoyin', tags: ['冰雪', '月华'], from: '模拟器：羽雀、浮冰、香灰与泥塑；阴中含阳' },
  { dao: 'jueyin', tags: ['云霞', '山林'], from: '模拟器：幽白云雾；群聚与生衍' },
  { dao: 'taiyang', tags: ['山巅', '云霞'], from: '模拟器：太阳、日光、阳符；显露、分化与镇压' },
  { dao: 'shaoyang', tags: ['云霞', '山林'], from: '模拟器：青金光、青芽、昏黄；偏变化与脱身' },
  { dao: 'mingyang', tags: ['庙祝', '云霞', '城池'], from: '模拟器：天光与金红色；帝王、繁衍、尊卑与法统' },
  { dao: 'duijin', tags: ['金铁', '杀气', '冰雪'], from: '模拟器：太白、森白金铁、秋露、折缺与锋刃' },
  { dao: 'kujin', tags: ['石土', '金铁', '洞天'], from: '模拟器：淡银、矿脉、秘藏、凭证与誓约' },
  { dao: 'qijin', tags: ['灵田', '金铁'], from: '模拟器：秋时、收蓄与充盈' },
  { dao: 'xiaojin', tags: ['金铁', '石土'], from: '模拟器：暗金、矿壤、金匮；柔和藏养' },
  { dao: 'gengjin', tags: ['金铁', '杀气'], from: '模拟器：芒金羽兽、秋黄与锐气；李家长庚一脉之敌' },
  { dao: 'jiandao', tags: ['金铁', '杀气', '山巅'], from: '模拟器：剑芒、剑气、剑元、剑意（长庚/剑气）' },
  { dao: 'zhengmu', tags: ['松木', '山林', '灵田'], from: '模拟器：岁星、促织、巽风；木质刚坚而耐朽' },
  { dao: 'baomu', tags: ['灵田', '山林'], from: '模拟器：藏养、收携、丰收与隔绝' },
  { dao: 'jimu', tags: ['山林', '灵田'], from: '模拟器：群鸟栖林、隼与蝗、金绿丛木' },
  { dao: 'jiaomu', tags: ['松木', '山林'], from: '模拟器：玄鸟、枝芽、松桑与春风' },
  { dao: 'gengmu', tags: ['山林', '松木'], from: '模拟器：意象资料有限（明确线索为破阵）——按木德通例取山林松木' },
  { dao: 'kanshui', tags: ['水泽', '海'], from: '模拟器：辰星（水曜）、蛟、蜮、河川峡谷与阴云' },
  { dao: 'fushui', tags: ['水泽', '冰雪'], from: '模拟器：冬季湖泽、白雨、渊水、白鹭与玄鼋' },
  { dao: 'heshui', tags: ['海', '水泽'], from: '模拟器：螭、海潮、深蓝波涛与百川归海' },
  { dao: 'pinshui', tags: ['水泽', '云霞'], from: '模拟器：谷水、云腹、羊水；灰黑而蕴藏未发' },
  { dao: 'lushui', tags: ['水泽', '符箓'], from: '模拟器：羽蛇、青潭池塘、露雨、清浊与符咒；有「天下覆」之损' },
  { dao: 'lihuo', tags: ['火', '云霞'], from: '模拟器：荧惑、赤杏色火焰、重叠光热' },
  { dao: 'zhenhuo', tags: ['火', '云霞'], from: '模拟器：鸟雀、金红深红之焰' },
  { dao: 'binghuo', tags: ['火', '山林'], from: '模拟器：孔雀、灰红黑焰；三阳呼应' },
  { dao: 'muhuo', tags: ['火', '石土'], from: '模拟器：灰焰与外暗内明的火光' },
  { dao: 'honghuo', tags: ['火', '云霞'], from: '模拟器：鸾、淡红火、夏季及灾变（灴火）' },
  { dao: 'gentu', tags: ['山巅', '石土'], from: '模拟器：镇星、棕色山石、大雾与地动' },
  { dao: 'wutu', tags: ['石土', '云霞'], from: '模拟器：黄土、戊光、山与霞雾' },
  { dao: 'guitu', tags: ['石土', '庙祝'], from: '模拟器：灰黄原野、社稷与养鬼' },
  { dao: 'baotu', tags: ['石土', '灵田', '金铁'], from: '模拟器：沃壤、铁石开花、地脉藏养' },
  { dao: 'xuantu', tags: ['庙祝', '石土'], from: '模拟器：牛、朽壤、五色神祇与祭拜' },
  { dao: 'qingxuan', tags: ['山林', '石土'], from: '模拟器：山羊、青纹麋鹿及青金色' },
  { dao: 'qingqi', tags: ['云霞', '洞天'], from: '模拟器：清云、灵窍与灵机' },
  { dao: 'suiqi', tags: ['洞天', '云霞'], from: '模拟器：玄黄、灾业、恶劫与变化之光' },
  { dao: 'ziqi', tags: ['云霞', '庙祝'], from: '模拟器：紫微、紫烟、经文与诵声（紫气东来）' },
  { dao: 'zhenqi', tags: ['庙祝', '星空'], from: '模拟器：修武星、羽氅仙鹤、水火与华盖' },
  { dao: 'hanqi', tags: ['冰雪', '松木'], from: '模拟器：冰雪、白蓝寒霜与松香' },
  { dao: 'xiqi', tags: ['云霞', '石土'], from: '模拟器：晓光、沙烟、热露与青黄烟尘' },
  { dao: 'ruiqi', tags: ['云霞', '灵田'], from: '模拟器：蝙蝠、金白祥云与瑞光' },
  { dao: 'shaqi', tags: ['杀气', '云霞'], from: '模拟器：黑雾、魔煞、冷雪与煞雨（并古·煞炁）' },
  { dao: 'zheqi', tags: ['杀气', '洞天'], from: '模拟器：骸骨幽鬼、灰黑寂暗' },
  { dao: 'huaqi', tags: ['云霞', '庙祝'], from: '模拟器：孔雀、彩光、宝器、香火与众生念' },
  { dao: 'shangyi', tags: ['庙祝', '云霞'], from: '模拟器：银黄、清云白气与礼仪' },
  { dao: 'xiayi', tags: ['庙祝', '洞天'], from: '模拟器：旧录未给出外观——按"下仪"为阴司判官取庙祝与幽暗' },
  { dao: 'xuanlei', tags: ['雷', '云霞'], from: '模拟器：银白、紫金雷光；天罚与破邪' },
  { dao: 'xiaolei', tags: ['雷', '云霞'], from: '模拟器：紫色或乌亮之雷' },
  { dao: 'yuanlei', tags: ['雷', '石土'], from: '模拟器：磁光与柔变雷霆（元雷）' },
  { dao: 'bingxiu', tags: ['山林', '杀气'], from: '模拟器：无外观记录——按鸺葵（鸮类猛禽）取山林与杀气' },
  { dao: 'shangwu', tags: ['庙祝', '杀气'], from: '模拟器：血祭、巫箓、鬼神与隐咒' },
  { dao: 'yuzhen', tags: ['石土', '符箓'], from: '模拟器：玉石、青白光、珠锦与符箓' },
  { dao: 'hengzhu', tags: ['庙祝', '火'], from: '模拟器：祝术与火术（衡祝一脉量灾衡祸）' },
  { dao: 'quandan', tags: ['金铁', '火'], from: '模拟器：铅汞、金银、朱砂与物性变化' },
  { dao: 'zhibo', tags: ['星空', '杀气'], from: '模拟器：李星、兵戈、变乱、灾疫与悖逆（执孛/修越）' },
  { dao: 'sitian', tags: ['星空', '云霞'], from: '模拟器：星光、银光、度算与天序' },
  { dao: 'duwei', tags: ['山巅', '杀气'], from: '模拟器：山精鬼神、悬山、紫水与守山之灵' },
  { dao: 'shenkui', tags: ['洞天', '石土'], from: '模拟器无此道（以渊照替位）——按「空证」取洞天幽玄' },
  { dao: 'hongxia', tags: ['云霞', '海'], from: '模拟器：七十二霞、朝晚云霞、霞鲲蛊雕' },
];

export function daoImageryOf(dao: string | undefined | null): ImageryTag[] {
  if (!dao) return [];
  return DAO_IMAGERY.find(d => d.dao === dao)?.tags || [];
}

/** 场景意象与道途意象的交集数（地利判定的核心） */
export function imageryHitCount(sceneTags: string[] | undefined, dao: string | undefined): number {
  const want = daoImageryOf(dao);
  if (!want.length || !sceneTags?.length) return 0;
  return sceneTags.filter(t => (want as string[]).includes(t)).length;
}
