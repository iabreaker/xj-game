/**
 * dao_lines.ts — 道统台词库（V3.12 · NPC-36）
 *
 * 问题：`dialogue.ts` 此前只为 4 个道统手写台词（taiyin/taiyang/duijin/jiandao），
 * 其余 54 果位一律回落到「XX道统，自有其妙。」——与项目 58 果位的道统数据资产严重不匹配。
 *
 * 口径与来源分级（与 DEV_GUIDE 的证据纪律一致）：
 *   · 前半句（道统特质）取自 `daotong.ts` 的 `desc` —— **设定集口径（B 级，非小说原文）**；
 *   · 后半句（体感/劝诫）为**游戏文案层扩写（D 级）**；
 *   · 4 条手写台词保留为 override，来源标 `handwritten`（同为 D 级，**不得冒充原著**）。
 *
 * 纪律：**不得把本文件的台词标注为原著原文**。曾有手写句「太阴者，道藏第一，潜藏第一」——
 * 经原著全文核查**查无此句**（原著中无「道藏第一」四字），故一律按游戏改写对待。
 */
import { getDaoTong, type DaoTong } from './daotong';

/** 台词来源分级：setting=设定集特质 / handwritten=沿用旧手写 / generated=按 desc 生成 */
export type DaoLineSource = 'setting' | 'handwritten' | 'generated';

export interface DaoLine {
  text: string;
  source: DaoLineSource;
}

/**
 * 手写 override（保留既有 4 条，避免存量玩家的熟悉台词被静默替换）。
 * 注意：属**游戏改写**，不得写进标为"原著著录"的字段。
 */
const HANDWRITTEN: Record<string, string> = {
  taiyin: '太阴者，道藏第一，潜藏第一。擅避灾劫，却不擅争锋。想走太阴，便要耐得住寂寞。',
  taiyang: '太阳者，日间第一显，镇压荡魔，克制隐匿遁法。',
  duijin: '兑金者，森冷金铁，喜缺变革，杀伐折毁。惧火，见火则流变。',
  jiandao: '剑道者，斩一切虚妄，唯二道而不可求金。',
};

/**
 * 劝诫尾句（按 11 类道统，各 3 条）——生成器兜底与轮换用。
 * 取原著语感：短句、写物不写心、不解释机制。
 */
const CATEGORY_TAILS: Record<string, string[]> = {
  yin: ['藏得住，才活得久。', '不与天争，天亦无可奈何。', '阴柔不是软，是不肯断。'],
  yang: ['显则无隐可避。', '烈者易折，然不烈不成日。', '光落地，影子才有地方。'],
  metal: ['缺则变，变则利。', '手稳，刃才直。', '金不认主，只认准头。'],
  wood: ['生而不已，方能不朽。', '守得住，根就不散。', '木长得慢，可谁也不催它。'],
  water: ['能屈者自能行远。', '险处见浩瀚。', '水从不争，可石头都被它磨圆了。'],
  fire: ['火要有人守着，才叫炉。', '烧得久，比烧得旺要紧。', '离火者，先离自己的躁。'],
  earth: ['土厚载物，急不得。', '一成不变，也是本事。', '地不挑人，人才挑地。'],
  qi: ['炁无形而有力，养之如养命。', '气足则事成，气散则人亡。', '肉眼看不见的，才最要紧。'],
  thunder: ['雷主断，断则无悔。', '一声落下，便算了结。', '天罚不问远近，只问是非。'],
  ancient: ['古道无碑，走的人多了才有路。', '今人不见古时月，古月照过今人。', '旧法不必全信，却不可全弃。'],
  special: ['此道独行，无人可依。', '世间本无此道，你便是此道。', '无位可依，只好自己做位。'],
};

/**
 * 18 条人工润色的道统台词（覆盖阴阳/五德正位/三雷等高频道统）。
 * 其余按 `desc` 生成 —— 这样既有质感，又不至于把 58 条全写成模板句。
 */
const POLISHED: Record<string, string> = {
  shaoyin: '少阴者，阴中为阳，主寒却藏火，能摄水火于一身。冷到极处，自己便是那点火。',
  jueyin: '厥阴者，群居喜乱。上性修在身，下衍化百邪——同门越多，越要看清自己那一半。',
  mingyang: '明阳者，帝君之道，重上下尊卑，憎弱喜强。此道阳极逆位，跪着的人修不成。',
  gengjin: '庚金者，锐光金煞，喜变革，最不惧火，肃杀春木。一刃落下，草木便没了春。',
  zhengmu: '正木者，甲乙木正位，坚硬如石，死而不朽。木活成石，才谈得上不朽。',
  jimu: '集木者，群佳合归，长寿自愈，擅守擅困。守得住，就赢了一半。',
  kanshui: '坎水者，水德正位。溪流坎坷，习险与浩瀚——先在沟里走明白了，才谈入海。',
  lushui: '渌水者，清浊沉浮，善遁变，隔绝灵识，克制晞炁。天下覆——水能载，也能覆。',
  lihuo: '离火者，火德正位，越烧越盛，焚金煮海。烧得旺不难，难在不烧到自己。',
  wutu: '戊土者，司命伏治万物，无漏令神通齐衰；克制明阳、仙修，镇雷。厚到极处，雷也落不下来。',
  qingqi: '清炁者，诸炁本源，诸灵所诞根基，道德之祖。万道从它来，也归它去。',
  ziqi: '紫炁者，以道行闻名，紫气东来，修内重德，善百艺。德不配位，紫气也压不住人。',
  zhenqi: '真炁者，神威玄明，奉武修真，均平阴阳，最破饰伪，不惧五德正位。照过之处，假的站不住。',
  xuanlei: '玄雷者，敕为天罚，破除抵御，不测之威；最克魔修、集木，最破阴寒。雷落之前，无人知落在哪。',
  yuzhen: '玉真者，仙宫宿卫之道，守中有养，可一路成长。李家《叩庭宿卫诀》即此一脉。',
  xiayi: '下仪者，对应上仪，阴司把持果位。上仪管生，下仪管死——人间两头，都有人守着。',
  hongxia: '虹霞者，虹现霞飞之际证位。落霞山一脉，强克制明阳。霞好看，霞散得也快。',
  shenkui: '身夔者，空证果位——以有证无，本无此位，借或藏而空证得出；异象为木石流泪。',
};

/** 取台词：手写 override > 人工润色 > 按 desc 生成 */
export function lineForDao(daoId?: string): DaoLine {
  if (!daoId) return { text: '我不过凡人，无道可授。', source: 'generated' };
  if (HANDWRITTEN[daoId]) return { text: HANDWRITTEN[daoId], source: 'handwritten' };
  if (POLISHED[daoId]) return { text: POLISHED[daoId], source: 'generated' };

  const dt: DaoTong | undefined = getDaoTong(daoId);
  if (!dt) return { text: '此道无名，自有其妙。', source: 'generated' };

  // desc 已是一句完整特质描述（设定集口径），补一句劝诫即成为台词
  const tails = CATEGORY_TAILS[dt.category] || CATEGORY_TAILS.special;
  const tail = tails[(dt.name.length + dt.desc.length) % tails.length];   // 稳定取一条，避免同一道统每次不同
  const head = dt.desc.endsWith('。') || dt.desc.endsWith('；') ? dt.desc : `${dt.desc}。`;
  return { text: `${dt.name}者，${head}${tail}`, source: 'setting' };
}

/**
 * 覆盖校验（供测试与数据自检使用）：
 * 返回未能产出「以 `{name}者，` 开头」台词的异常道统清单——正常应为空。
 */
export function auditDaoLines(daoIds: string[]): string[] {
  const bad: string[] = [];
  for (const id of daoIds) {
    const dt = getDaoTong(id);
    const line = lineForDao(id).text;
    if (!dt) { bad.push(`${id}:未知道统`); continue; }
    if (!line.includes('者，')) bad.push(`${id}:缺「者，」句式`);
    if (line.length < 12) bad.push(`${id}:过短`);
    if (/[A-Za-z]/.test(line)) bad.push(`${id}:含 ASCII`);
    if (line.includes('undefined')) bad.push(`${id}:含 undefined`);
  }
  return bad;
}
