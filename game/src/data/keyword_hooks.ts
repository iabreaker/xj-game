/**
 * keyword_hooks.ts — 关键词支线钩子（V3.14 · NPC-27）
 *
 * 规格：GDD-10 §4.5「NPC 卡上的 keywords 字段 + 对话选项中的关键词 → 触发隐藏内容。
 * 这是"世界有记忆"的入口」。此前 26 张卡共 58 个 keywords **全库零消费**。
 *
 * 机制：
 *   ① 对话中若该 NPC 有可达的未揭示关键词，出现「问及某事」选项；
 *   ② 选项列出候选词（**点选而非自由输入**——避免错别字误触与拼音输入问题）；
 *   ③ 揭示文本 + 记 `kw_<词>` 记忆；同一词只揭示一次，**重复触发不再加好感**（防刷）。
 *
 * 纪律：
 *   · 关键词文案见 `RRdoc/NPC系统设定扩写与文案补全-V1.md` §七（含原著锚点标注）；
 *   · 每张卡的 keywords 必须**全部**有 hook，或在 `AMBIENT_KEYWORDS` 里显式标注为"氛围用语"，
 *     否则 `check:npc` 第 [20] 段判失败（防"配而不用"）；
 *   · 揭示文案不得写进标为"原著著录"的字段。
 */
import { cardMetaOf } from '@/data/npc_cards';

export interface KeywordHook {
  npcId: string;
  keyword: string;
  /** 触发所需好感 */
  requireRel: number;
  /** 揭示文本 */
  text: string;
  /** 可选：关联任务（命中后推进该任务钩子） */
  questId?: string;
}

/** 显式标注为「仅氛围用语、不做揭示」的关键词（仍会被审计通过，但不得有揭示文本） */
export const AMBIENT_KEYWORDS: string[] = [];

export const KEYWORD_HOOKS: KeywordHook[] = [
  // ===== 李木田 =====
  { npcId: 'li_mutian', keyword: '越兵战法', requireRel: 60, text: '「练武不是练招，是练令行禁止。你先学会站着不动。」' },
  { npcId: 'li_mutian', keyword: '羊肉粉', requireRel: 75, text: '他说起父亲李根水亲手煮的那一碗羊肉粉，说到一半停了：「四十多年了。」' },
  { npcId: 'li_mutian', keyword: '族长', requireRel: 70, text: '「族长这把椅子，坐着的人先想的是明年，不是自己。」' },
  // ===== 李长湖 =====
  { npcId: 'li_changhu', keyword: '坊市', requireRel: 50, text: '「坊市里最贵的东西不是灵石，是消息。你先得学会听。」' },
  { npcId: 'li_changhu', keyword: '遗腹子', requireRel: 80, text: '他摸了摸新妇绣的荷包，只说：「总得给李家留个后。」' },
  // ===== 李通崖 =====
  { npcId: 'li_tongya', keyword: '浩瀚海', requireRel: 65, text: '「江河一气诀，练到极处是海。海不争高低，可谁都翻不过它。」' },
  { npcId: 'li_tongya', keyword: '长鲸', requireRel: 75, text: '「长鲸出海的时候，天是黑的。它一翻身，浪能拍到后山去。」' },
  { npcId: 'li_tongya', keyword: '家主', requireRel: 80, text: '「家主不好当。当年祖爷爷说过：族里有事，先想族人；族里没事，先想来年。」' },
  // ===== 李项平（捞镜线）=====
  {
    npcId: 'li_xiangping', keyword: '捞镜', requireRel: 60,
    text: '他把茶碗扣在桌上：「那夜我捞上来的不是鱼。河水凉，镜子更凉——它照得见人，照不见自己。」',
    questId: 'h_pickmirror',
  },
  { npcId: 'li_xiangping', keyword: '眉尺河', requireRel: 55, text: '「眉尺河看着温顺。可你见过涨水么？一夜能吞掉半座滩涂。」' },
  { npcId: 'li_xiangping', keyword: '符箓', requireRel: 65, text: '「符是写给天看的字。你写得歪，天就不认。」' },
  // ===== 李尺泾 =====
  { npcId: 'li_chijing', keyword: '道统', requireRel: 60, text: '「道统不是选来的，是走出来的。你走歪一步，往后十年都在补。」' },
  { npcId: 'li_chijing', keyword: '青穗', requireRel: 65, text: '「青穗峰的雨，下了三百年。人换了几茬，雨还是那场雨。」' },
  { npcId: 'li_chijing', keyword: '剑仙', requireRel: 70, text: '「剑仙不是不杀人，是杀得让人记住。」' },
  // ===== 韩文许（仙缘彩蛋）=====
  {
    npcId: 'han_wenxu', keyword: '仙缘', requireRel: 90,
    text: '韩文许停了很久：「十二岁那年我见过仙人。他没看我，我却知道他在看我。就那一眼，我记了四十年。」',
  },
  { npcId: 'han_wenxu', keyword: '讲古', requireRel: 60, text: '「村里人爱听我讲古。可他们爱听的是仙，不是理。」' },
  // ===== 顾老 =====
  { npcId: 'gu_lao', keyword: '搭棚', requireRel: 40, text: '「棚子搭在山脚，山就不会记恨你。你要住山里，山是要收费的。」' },
  { npcId: 'gu_lao', keyword: '老修士', requireRel: 55, text: '「我在这山脚坐了三十年。见过三个筑基的从这儿上山，两个没下来。」' },
  // ===== 薛掌柜 =====
  { npcId: 'xue_zhanggui', keyword: '坊市', requireRel: 45, text: '「坊市里没有秘密，只有价钱。你出得起，我就说。」' },
  { npcId: 'xue_zhanggui', keyword: '行情', requireRel: 45, text: '「这三日价翻倍，不是缺货，是有人囤。囤货的人，你要不要见？」' },
  // ===== 司元白 =====
  { npcId: 'si_yuanbai', keyword: '青穗峰', requireRel: 50, text: '「峰上风大。站得高的人，衣裳都被吹得响。」' },
  { npcId: 'si_yuanbai', keyword: '拜师', requireRel: 55, text: '「拜我为师，先答我一句——你学道，是想长生，还是想不死？」', questId: 'q2_1' },
  { npcId: 'si_yuanbai', keyword: '元清御雨诀', requireRel: 70, text: '他念了头两句，不解释：「记着。剩下的，等你淋够了雨自然懂。」' },
  // ===== 迟尉（压迫线）=====
  { npcId: 'chi_wei', keyword: '血食', requireRel: 40, text: '「青池宗养着越国这几家，是要收租的。租是什么？是命。」' },
  { npcId: 'chi_wei', keyword: '岁贡', requireRel: 45, text: '「贡上来的东西，我未必用。可你们必须交。」' },
  // ===== 万家 / 汀兰 / 萧初庭 / 张元禹 等 =====
  { npcId: 'wan_tiancang', keyword: '阵法玉简', requireRel: 55, text: '「阵图我看过，你们李家的阵稳，稳在守，缺在变。」' },
  { npcId: 'wan_tiancang', keyword: '互市', requireRel: 50, text: '「坞堡互市开的这三日，谁都能来。第四日关门，价就由我说。」' },
  { npcId: 'ting_lan', keyword: '布阵', requireRel: 55, text: '「阵不怕小，怕漏。一处漏，全盘皆输。」' },
  { npcId: 'ting_lan', keyword: '紫炁', requireRel: 60, text: '「紫气东来，是德先到，气才到。反过来的，都散了。」' },
  { npcId: 'ting_lan', keyword: '阵师', requireRel: 65, text: '「阵师最要紧的不是手，是忍。忍得住不把最后一道阵眼补上。」' },
  { npcId: 'xiao_chuting', keyword: '炼丹', requireRel: 55, text: '「丹成于火，败于急。急一步，全炉成渣。」' },
  { npcId: 'xiao_chuting', keyword: '坎水', requireRel: 60, text: '「坎水就下，遇险则转。我求金那一日，偏偏没转。」' },
  { npcId: 'xiao_chuting', keyword: '登名石', requireRel: 70, text: '「真灵藏进石头里，是我最后一点余地。这事别说出去。」' },
  { npcId: 'ziyan_zhangmen', keyword: '紫气东来', requireRel: 50, text: '「东来者不必争西去，时到了，气自来。」' },
  { npcId: 'ziyan_zhangmen', keyword: '善百艺', requireRel: 55, text: '「百艺不必精，紧要时有用，就够了。」' },
  { npcId: 'chijiao_daozhu', keyword: '明方天石', requireRel: 50, text: '「明方天石那笔账，赤礁岛记了三代。你可以问，别劝我放。」' },
  { npcId: 'chijiao_daozhu', keyword: '寒炁', requireRel: 55, text: '「寒者使也。使不好，先寒的是自己。」' },
  { npcId: 'chijiao_daozhu', keyword: '宿仇', requireRel: 60, text: '「宿仇不必天天提。你只要记得，就够了。」' },
  { npcId: 'chang_xiao', keyword: '兜玄遗脉', requireRel: 55, text: '「兜玄一脉所剩不多。剩下的每个，都在追自己那点东西。」' },
  { npcId: 'chang_xiao', keyword: '追杀', requireRel: 60, text: '「我追了半生。追到最后，倒是他先老了。」' },
  { npcId: 'luoxia_dizi', keyword: '落霞山', requireRel: 35, text: '「落霞山的仙旨下来了。你们李家，自己掂量。」' },
  { npcId: 'luoxia_dizi', keyword: '仙旨', requireRel: 45, text: '「仙旨诛李。我一个守山门的，只负责传话。」' },
  { npcId: 'ji_xiushi', keyword: '镗金门', requireRel: 30, text: '「北方的金气养人，也杀人。你们越国修士最好记着这句话。」' },
  { npcId: 'ji_xiushi', keyword: '金气', requireRel: 40, text: '「金气冲霄的时候，就该知道有人要动手了。」' },
  { npcId: 'snake_demon', keyword: '后山', requireRel: 0, text: '（蛇妖不与人言，只在后山密林盘着。）' },
  { npcId: 'snake_demon', keyword: '蛇蟒', requireRel: 0, text: '（鳞甲蹭过石面，留下一道湿痕。）' },
  { npcId: 'tiger_demon', keyword: '大黎山', requireRel: 0, text: '（虎妖立在山脊上，一动不动地看你。）' },
  { npcId: 'tiger_demon', keyword: '虎妖', requireRel: 0, text: '（它张口，吐出的气是热的。）' },
  { npcId: 'bandit', keyword: '古黎道', requireRel: 30, text: '「古黎道这条上来往的商队，归我管。你若要过，先留下买路钱。」' },
  { npcId: 'bandit', keyword: '劫修', requireRel: 35, text: '「劫修就劫修，不体面，可活得实在。」' },
  // ===== 田芸（凡人）=====
  { npcId: 'tian_yun', keyword: '李项平', requireRel: 55, text: '「他总说河里的东西捞不完。我说他，捞上来的东西，也会自己走。」' },
  { npcId: 'tian_yun', keyword: '田家', requireRel: 50, text: '「田家在这村里算不得大姓。嫁过来那日，一双新鞋走了半里泥路。」' },
  // ===== 张元禹（越国霸主·金丹）=====
  { npcId: 'zhang_yuanyu', keyword: '尊执上青宫', requireRel: 40, text: '「尊执上青宫在我手里。越国修士抬头看见的那片天，归我管。」' },
  { npcId: 'zhang_yuanyu', keyword: '金一太元上青性', requireRel: 45, text: '「记不住就罢了。你只需记得：这个名字前面，站着一个真君。」' },
  { npcId: 'zhang_yuanyu', keyword: '越国', requireRel: 40, text: '「越国这盘棋，子都是我摆的。你们李家，也是子。」' },
  // ===== 落霞仙人（终局宿敌）=====
  { npcId: 'luoxia_xianren', keyword: '十九次转世', requireRel: 30, text: '「十九次了。你不必替我数——反正每一次，我都记不全。」' },
  { npcId: 'luoxia_xianren', keyword: '仙旨诛李', requireRel: 35, text: '「仙旨诛李氏三脉。这道旨不是我要下的，是我必须执行的。」' },
  // ===== 杨判（阴司判官）=====
  { npcId: 'yang_pan', keyword: '帝与神', requireRel: 30, text: '「帝与神之间那点旧账，人间早就忘了。簿上没忘。」' },
  { npcId: 'yang_pan', keyword: '九罗得性布', requireRel: 35, text: '「九罗得性布镇着人间。我拿着它，就得替它认账。」' },
  { npcId: 'yang_pan', keyword: '阴司', requireRel: 30, text: '「阴司不问善恶，只问该不该。你今日活着，是我没划。」' },
  // ===== 杜青（渌水真君）=====
  { npcId: 'du_qing', keyword: '天下覆', requireRel: 35, text: '「渌水有『天下覆』之损，故其性偏阴。你要修，先认下这个损。」' },
  { npcId: 'du_qing', keyword: '渌水', requireRel: 30, text: '「渌水清浊沉浮。看得清的人，往往最先沉下去。」' },
];

/** 取某 NPC 的钩子 */
export function hooksOf(npcId: string): KeywordHook[] {
  return KEYWORD_HOOKS.filter(h => h.npcId === npcId);
}

/** 按关键词定位钩子（唯一命中：同 npc + 同词只有一条） */
export function hookFor(npcId: string, keyword: string): KeywordHook | undefined {
  return KEYWORD_HOOKS.find(h => h.npcId === npcId && h.keyword === keyword);
}

/**
 * 审计关键词覆盖：返回**既无 hook 也未登记为氛围用语**的关键词（正常应为空）。
 * @param year 若给定，同时计入 appearWindow（不过滤，仅用于报告）
 */
export function auditKeywordCoverage(): string[] {
  const uncovered: string[] = [];
  for (const [npcId, meta] of Object.entries(cardMetaOfAll())) {
    for (const kw of meta.keywords || []) {
      if (AMBIENT_KEYWORDS.includes(`${npcId}:${kw}`)) continue;
      if (!hookFor(npcId, kw)) uncovered.push(`${npcId}:${kw}`);
    }
  }
  return uncovered;
}

/** 取全部人物卡元数据（仅供审计用） */
function cardMetaOfAll(): Record<string, { keywords?: string[] }> {
  // cardMetaOf 是单卡查询，这里用其内部表；为避免额外导出，走一个 NPC id 全集遍历
  const out: Record<string, { keywords?: string[] }> = {};
  for (const id of ALL_CARD_IDS) out[id] = cardMetaOf(id);
  return out;
}

/** 人物卡 id 全集（与 npc_cards.ts 的 NPC_CARD_META 键一致） */
const ALL_CARD_IDS = [
  'li_mutian', 'li_changhu', 'li_tongya', 'li_xiangping', 'li_chijing',
  'han_wenxu', 'tian_yun', 'gu_lao', 'xue_zhanggui',
  'si_yuanbai', 'chi_wei', 'zhang_yuanyu', 'luoxia_xianren', 'luoxia_dizi',
  'yang_pan', 'chang_xiao', 'du_qing', 'ting_lan', 'xiao_chuting',
  'chijiao_daozhu', 'ziyan_zhangmen', 'wan_tiancang', 'ji_xiushi',
  'snake_demon', 'tiger_demon', 'bandit',
];
