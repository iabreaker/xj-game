/**
 * names.ts — 命名规范与字辈谱系（TASK-1 / 需求4.3）
 * 来源：玄鉴仙族原著李家世代 + 玄鉴模拟器 data/names.js 字库结构
 *
 * 李家字辈谱系（八世祖李木田起，逐代取一字，末尾"唯见"对应十余代）：
 *   木 → 长 → 通 → 项 → 尺 → 玄 → 渊 → 曦 → 承 → 遂 → 宁 → 绛 → 阙 → 周 → 唯 → 见
 * 李家姓名格式：李 + 字辈字 + 单字名（如 李玄宣 = 李 + 玄 + 宣）
 */

// ===== 李家字辈谱系 =====
export const LI_GENERATIONS = ['木', '长', '通', '项', '尺', '玄', '渊', '曦', '承', '遂', '宁', '绛', '阙', '周', '唯', '见'];
/** 字辈谱系起始世代（八世祖 = index 0） */
export const LI_GEN_START = 8;

const CN_DIGITS = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九'];

/** 阿拉伯数字 → 中文（1-99） */
function cnNum(n: number): string {
  if (n <= 10) return CN_DIGITS[n] || `${n}`;
  const tens = Math.floor(n / 10), ones = n % 10;
  const t = tens === 1 ? '十' : `${CN_DIGITS[tens]}十`;
  return ones ? `${t}${CN_DIGITS[ones]}` : t;
}

/** 李家世代（字辈index）→ 中文辈分（八世/九世/…） */
export function liGenCn(index: number): string {
  return `${cnNum(LI_GEN_START + index)}世`;
}

// ===== 名尾字库（李+字辈+单字名；取自玄鉴模拟器 names.js givenEnds 精选） =====
export const GIVEN_ENDS = [
  '宣', '锋', '蛟', '泉', '明', '远', '松', '岳', '霜', '鸿', '霁', '岚',
  '渊', '曦', '承', '遂', '宁', '绛', '阙', '周', '云', '川', '澄', '和',
  '衡', '霄', '秋', '元', '真', '彦', '玉', '知', '观', '微', '清', '玄',
  '景', '昭', '怀', '修', '晏', '同', '尘', '舟', '安', '容', '衍', '之',
  '澄', '湛', '泠', '洛', '淮', '湘', '沅', '泽', '霖', '岑', '峻', '磐',
  '兰', '芷', '若', '芝', '蘅', '蕙', '昀', '晞', '曜', '晗', '晟', '晨',
  '皓', '照', '焕', '熙', '祺', '瑞', '嘉', '祐', '坤', '乾', '艮', '兑',
  '诚', '允', '俭', '恭', '端', '正', '朴', '逸', '默', '朗', '皎', '澹',
  '珩', '瑜', '瑾', '琛', '琮', '璋', '璟', '玠', '珞', '琨', '玹', '琰',
  '松', '声', '竹', '影', '月', '白', '雪', '汀', '青', '崖', '苍', '梧',
];

// ===== 通用单字名库（非李家 NPC 用） =====
export const SINGLE_GIVEN = [
  '清', '玄', '景', '昭', '渊', '云', '怀', '明', '同', '岳', '修', '晏',
  '承', '元', '宁', '玉', '知', '崇', '真', '彦', '衡', '霄', '秋', '川',
  '澄', '济', '和', '砚', '朔', '凌', '远', '安', '容', '观', '霁', '湛',
  '宣', '谨', '谦', '衍', '彻', '微', '洛', '淮', '泠', '汀', '沅', '湘',
  '沐', '沂', '泽', '霖', '霜', '岚', '岑', '峻', '嵘', '岫', '嵩', '岩',
  '磐', '竹', '松', '柏', '枫', '柳', '榆', '桐', '槿', '兰', '芷', '若',
];

// ===== 常见姓氏库（玄鉴模拟器 names.js surnames 精选） =====
export const SURNAMES = [
  '李', '王', '张', '刘', '陈', '杨', '黄', '赵', '吴', '周', '徐', '孙',
  '萧', '田', '董', '袁', '蒋', '余', '杜', '叶', '程', '苏', '魏', '吕',
  '任', '沈', '姚', '卢', '姜', '崔', '钟', '谭', '陆', '汪', '范', '金',
  '石', '廖', '贾', '夏', '韦', '傅', '方', '白', '邹', '孟', '熊', '秦',
  '宁', '迟', '楚', '齐', '晋', '申', '闻', '宗', '卓', '凌', '景', '穆',
];

// ===== 随机工具 =====
function pick<T>(arr: T[], rng: () => number): T {
  return arr[Math.floor(rng() * arr.length) % arr.length];
}

/** 李家姓名：李 + 字辈字 + 单字名（字辈 index 越界则取模回卷） */
export function liName(genIndex: number, rng: () => number = Math.random): string {
  const zi = LI_GENERATIONS[((genIndex % LI_GENERATIONS.length) + LI_GENERATIONS.length) % LI_GENERATIONS.length];
  return `李${zi}${pick(GIVEN_ENDS, rng)}`;
}

/** 通用姓名：姓氏 + 单字名（或两字名） */
export function randomName(surname: string, rng: () => number = Math.random): string {
  const given = rng() < 0.5
    ? pick(SINGLE_GIVEN, rng)
    : `${pick(SINGLE_GIVEN, rng)}${pick(GIVEN_ENDS, rng)}`;
  return `${surname}${given}`;
}

/** 随机姓氏 */
export function randomSurname(rng: () => number = Math.random): string {
  return pick(SURNAMES, rng);
}

/**
 * 资质遗传（家族代际：子女天资受父母均值影响，偶有突变）
 * @returns 白毫度 0-4
 */
export function inheritTalent(parentA: number, parentB: number, rng: () => number = Math.random): number {
  const base = (parentA + parentB) / 2;
  const roll = rng();
  let t: number;
  if (roll < 0.08) t = base + 2;         // 天骄突变
  else if (roll < 0.30) t = base + 1;    // 略优于父母
  else if (roll < 0.85) t = base;        // 承袭父母
  else t = base - 1;                     // 略逊
  return Math.max(0, Math.min(4, Math.round(t)));
}

/** 随机天资（白毫度 0-4，分布偏中低） */
export function randomTalent(rng: () => number = Math.random): number {
  const roll = rng();
  if (roll < 0.05) return 4;
  if (roll < 0.18) return 3;
  if (roll < 0.45) return 2;
  if (roll < 0.80) return 1;
  return 0;
}
