/**
 * dialogues.ts — 对话节点树（V3.16 · NPC-25，落地 GDD-10 §4.1 的 DialogueNode/DialogueOption）
 *
 * 问题：`engine/dialogue.ts` 此前只有「一次问候 + 六个固定选项」，任何 NPC 都是同一套。
 * GDD-10 §4.1 定义的 `requires{rel,realm,dao,flags}` / `effects` / `hidden` / `hint` / `to`
 * 一个都没实现 ⇒ 核心人物与路人对话无差别。
 *
 * 设计：**只有核心卡有树**（首批 7 张），其余 NPC 完全走原有性格池兜底——旧行为一字不改。
 *   · 节点 = 一段开场白 + 若干选项；
 *   · 选项可带门槛（不满足则灰显给 hint，或 `hidden` 直接不出现）；
 *   · 选项后果结构化声明（好感 / 旗标 / 道行 / 物什），由引擎统一写回；
 *   · `to` 指向下一节点，缺省则本话题终结、回到常规选项（不留死角）。
 *
 * 纪律（防死数据）：
 *   ① 树内旗标全部登记在 `DIALOGUE_FLAGS`，且**每个旗标既有写入者又有消费点**（auditDialogueTrees 断言）；
 *   ② `effects.items` 的 id 必须在 items.ts 真实存在；
 *   ③ 每个节点从 entry 可达、每个节点都有选项（无死角、无死链）；
 *   ④ 文案一律古风，禁现代用语（禁「兵解」作死法、「尸解」）。
 */
import { getItem } from './items';

export interface DhLine {
  speaker: 'npc' | 'player' | 'system';
  text: string;
}

/** 选项门槛：好感 / 境界 / 道统 / 旗标 */
export interface DhRequires {
  rel?: number;
  realm?: number;
  /** 玩家道统（player.dao）须等于此值 */
  dao?: string;
  /** 须已持有全部旗标（写自 `effects.flags` 或关键词记忆） */
  flags?: string[];
}

/** 选项后果：由引擎统一写回，数据层不做副作用 */
export interface DhEffects {
  rel?: number;
  flags?: string[];
  daoxing?: number;
  lingshi?: number;
  items?: { id: string; count: number }[];
}

export interface DhOption {
  id: string;
  text: string;
  requires?: DhRequires;
  effects?: DhEffects;
  /** true = 门槛未达时**不显示**（而非灰显）。用于"你还不知道有这回事"的隐藏话题 */
  hidden?: boolean;
  /** 门槛提示（缺省由引擎按 requires 自动生成） */
  hint?: string;
  /** 跳转节点 id；缺省 = 本话题终结，回到常规选项 */
  to?: string;
  /** 选择后 NPC 的应答（在跳转之前输出） */
  lines?: DhLine[];
}

export interface DhNode {
  id: string;
  /** 进入该节点时的开场白 */
  opening: DhLine[];
  options: DhOption[];
}

export interface DialogueTree {
  entry: string;
  nodes: Record<string, DhNode>;
}

/**
 * 树内旗标登记表（写入者与消费点必须成对，见 auditDialogueTrees）。
 * 与 `engine/npc_memory.ts` 的 MEMORY_FLAGS 分开：这里是**具体某场谈话**的进度旗标，
 * 不是通用交互旗标，混在一起会让"他记得你做过什么"的语义被稀释。
 */
export const DIALOGUE_FLAGS = [
  'dh_mutian_war',
  'dh_chijing_sword',
  'dh_yuanbai_rain',
  'dh_tongya_sea',
  'dh_xue_debt',
  'dh_wan_array',
  'dh_xiao_dan',
] as const;
export type DialogueFlag = typeof DIALOGUE_FLAGS[number];

/**
 * 首批核心卡的对话树（7 张：李木田 / 李尺泾 / 李通崖 / 司元白 / 薛掌柜 / 万天仓 / 萧初庭）。
 * 选人口径：玩家前二十年内真会反复对话、且原著有可考话题的人物。
 */
export const DIALOGUE_TREES: Record<string, DialogueTree> = {
  // ===== 李木田（八世族长 · 越兵战法）=====
  li_mutian: {
    entry: 'root',
    nodes: {
      root: {
        id: 'root',
        opening: [{ speaker: 'npc', text: '族长李木田正在院中磨刀，刀身在井台上磕出闷响。' }],
        options: [
          {
            id: 'war', text: '请教越兵战法',
            lines: [
              { speaker: 'player', text: '族长这刀法，是从越兵营里带回来的？' },
              { speaker: 'npc', text: '「越兵阵列，讲的是一个‘齐’字。单人再快，快不过一排枪。」' },
            ],
            to: 'war',
          },
          {
            id: 'sheep', text: '问起羊肉粉',
            lines: [
              { speaker: 'player', text: '听说族长爱吃羊肉粉？' },
              { speaker: 'npc', text: '「从军二十年，就惦记这一口。你若有心，替我带一碗来。」' },
            ],
            effects: { rel: 3 },
          },
          {
            id: 'clan', text: '问族中旧事',
            hidden: true,
            requires: { flags: ['dh_mutian_war'] },
            lines: [
              { speaker: 'npc', text: '「你也练过几日了。族里的事，该让你知道一二——你曾祖李根水，当年在这村里收留过一个逃荒人。」' },
            ],
            effects: { rel: 4, daoxing: 2 },
          },
        ],
      },
      war: {
        id: 'war',
        opening: [
          { speaker: 'npc', text: '「习武不是看两遍就会的。你若真想学，先站三个月的桩。」' },
        ],
        options: [
          {
            id: 'pledge', text: '愿随族长习武',
            lines: [
              { speaker: 'player', text: '愿站。' },
              { speaker: 'npc', text: '「好。记住——快刀易折，慢刀才杀人。」' },
              { speaker: 'system', text: '（李木田传你越兵战法的入门桩功，道行微增。）' },
            ],
            effects: { rel: 6, daoxing: 3, flags: ['dh_mutian_war'] },
          },
          {
            id: 'back', text: '再想想',
            lines: [{ speaker: 'npc', text: '「想清楚再来。刀不等人。」' }],
          },
        ],
      },
    },
  },

  // ===== 李尺泾（青穗剑仙 · 道统与剑理）=====
  li_chijing: {
    entry: 'root',
    nodes: {
      root: {
        id: 'root',
        opening: [{ speaker: 'npc', text: '李尺泾正在檐下擦剑，剑身上一道细痕从锋口直贯到鞘。' }],
        options: [
          {
            id: 'sword', text: '请论剑理',
            requires: { rel: 61 },
            lines: [{ speaker: 'npc', text: '「剑理不在招式，在你肯不肯收手。」' }],
            to: 'sword',
          },
          {
            id: 'sect', text: '问青穗峰',
            hidden: true,
            requires: { flags: ['dh_chijing_sword'] },
            lines: [
              { speaker: 'npc', text: '「青池宗九峰，青穗最不惹事——峰主司元白，是个肯教人的。」' },
              { speaker: 'npc', text: '「你若想去，我可以写一封荐书。」' },
            ],
            effects: { rel: 5, flags: ['dh_chijing_sword'] },
          },
          {
            id: 'dao', text: '请教太阴之道',
            requires: { dao: 'taiyin' },
            lines: [
              { speaker: 'npc', text: '「你既走太阴，就别在人前争月华。月是借来的，借来的东西，收着用。」' },
            ],
            effects: { daoxing: 3, rel: 3 },
          },
        ],
      },
      sword: {
        id: 'sword',
        opening: [
          { speaker: 'npc', text: '「出剑有三层。第一层，手中有剑；第二层，心中有剑；第三层——剑不在，手还在。」' },
        ],
        options: [
          {
            id: 'accept', text: '受教',
            lines: [
              { speaker: 'player', text: '第三层，晚辈听不懂。' },
              { speaker: 'npc', text: '「听不懂就对了。听得懂的，都是拿命换的。」' },
            ],
            effects: { rel: 4, daoxing: 4, flags: ['dh_chijing_sword'] },
          },
          {
            id: 'back', text: '改日再来',
            lines: [{ speaker: 'npc', text: '「去吧。」' }],
          },
        ],
      },
    },
  },

  // ===== 李通崖（家主 · 浩瀚海 / 长鲸）=====
  li_tongya: {
    entry: 'root',
    nodes: {
      root: {
        id: 'root',
        opening: [{ speaker: 'npc', text: '李通崖立在望月湖石上，腰间那把刀举了二十年，刀鞘已磨得发白。' }],
        options: [
          {
            id: 'sea', text: '问浩瀚海',
            requires: { rel: 61 },
            lines: [{ speaker: 'npc', text: '「浩瀚海不是海，是气。气够宽，刀就够长。」' }],
            to: 'sea',
          },
          {
            id: 'blade', text: '请观长鲸刀',
            hidden: true,
            requires: { flags: ['dh_tongya_sea'] },
            lines: [
              { speaker: 'npc', text: '「看可以。别摸——它认人。」' },
            ],
            effects: { rel: 4, daoxing: 2 },
          },
          {
            id: 'family', text: '问李家将来',
            lines: [
              { speaker: 'npc', text: '「我这一辈把路趟出来，你们这一辈把路守住。守住比趟出来难。」' },
            ],
            effects: { rel: 3 },
          },
        ],
      },
      sea: {
        id: 'sea',
        opening: [
          { speaker: 'npc', text: '「你祖上那面镜子，是从这湖里捞上来的。捞上来那日，湖上无风。」' },
        ],
        options: [
          {
            id: 'remember', text: '记下此事',
            lines: [
              { speaker: 'system', text: '（你把这句话记在心里，隐隐觉得与玄鉴有关。）' },
            ],
            effects: { rel: 4, daoxing: 4, flags: ['dh_tongya_sea'] },
          },
          {
            id: 'back', text: '不提这个了',
            lines: [{ speaker: 'npc', text: '「不提也好。」' }],
          },
        ],
      },
    },
  },

  // ===== 司元白（青穗峰主 · 元清御雨诀）=====
  si_yuanbai: {
    entry: 'root',
    nodes: {
      root: {
        id: 'root',
        opening: [{ speaker: 'npc', text: '司元白立在青穗峰阶前，山雨欲来，他袖口却半点未湿。' }],
        options: [
          {
            id: 'rain', text: '请教元清御雨诀',
            requires: { rel: 61 },
            lines: [{ speaker: 'npc', text: '「御雨不是唤雨，是让雨自己愿意落。」' }],
            to: 'rain',
          },
          {
            id: 'zifu', text: '问紫府气象',
            requires: { realm: 9, rel: 61 },
            lines: [
              { speaker: 'npc', text: '「紫府讲气象。气象不是威压，是你站在那儿，别人就不敢先动手。」' },
            ],
            effects: { rel: 4, daoxing: 5 },
          },
          {
            id: 'refer', text: '求一封入藏经阁的帖子',
            hidden: true,
            requires: { flags: ['dh_yuanbai_rain'] },
            lines: [
              { speaker: 'npc', text: '「既学过御雨，藏经阁的三层你进得。帖子我写，你自己去找书。」' },
            ],
            effects: { rel: 6, daoxing: 3, flags: ['dh_yuanbai_rain'] },
          },
        ],
      },
      rain: {
        id: 'rain',
        opening: [
          { speaker: 'npc', text: '「你且看这雨——它落在石上，石不躲；落在草上，草不迎。御雨诀的根，就在这里。」' },
        ],
        options: [
          {
            id: 'accept', text: '受教',
            lines: [
              { speaker: 'system', text: '（司元白当面演了一遍御雨诀。雨在他指前半寸处停了一瞬。）' },
            ],
            effects: { rel: 5, daoxing: 5, flags: ['dh_yuanbai_rain'] },
          },
          {
            id: 'back', text: '改日再来',
            lines: [{ speaker: 'npc', text: '「雨不等人，你自便。」' }],
          },
        ],
      },
    },
  },

  // ===== 薛掌柜（坊市 · 行情）=====
  xue_zhanggui: {
    entry: 'root',
    nodes: {
      root: {
        id: 'root',
        opening: [{ speaker: 'npc', text: '薛掌柜扒着算盘，眼睛却没离开门口进来的你。' }],
        options: [
          {
            id: 'market', text: '问坊市行情',
            requires: { rel: 41 },
            lines: [
              { speaker: 'npc', text: '「近来灵草紧，丹药松。你若有草，趁这几天出手。」' },
            ],
            to: 'market',
          },
          {
            id: 'credit', text: '求赊一笔账',
            requires: { rel: 61 },
            lines: [
              { speaker: 'npc', text: '「赊可以。记你名下，三分利——仙门里管这叫因果，我这里叫账。」' },
            ],
            effects: { rel: -2, flags: ['dh_xue_debt'] },
          },
          {
            id: 'settle', text: '还旧账',
            hidden: true,
            requires: { flags: ['dh_xue_debt'], rel: 41 },
            lines: [
              { speaker: 'player', text: '旧账，连本带利，今日清了。' },
              { speaker: 'npc', text: '「痛快。以后你开口，我先给你留货。」' },
            ],
            effects: { rel: 6, lingshi: -10 },
          },
        ],
      },
      market: {
        id: 'market',
        opening: [
          { speaker: 'npc', text: '「坊市就一条规矩：不懂行的，先交一次学费。」' },
        ],
        options: [
          {
            id: 'learn', text: '讨教看货的门道',
            lines: [
              { speaker: 'npc', text: '「看丹药先看火气，看法器先看缺口。缺口是自己崩的，还是别人砍的，差的是一世修为。」' },
            ],
            effects: { rel: 4, daoxing: 2 },
          },
          {
            id: 'back', text: '先看看货',
            lines: [{ speaker: 'npc', text: '「慢慢看。」' }],
          },
        ],
      },
    },
  },

  // ===== 万天仓（万家坞堡 · 阵法玉简 / 互市）=====
  wan_tiancang: {
    entry: 'root',
    nodes: {
      root: {
        id: 'root',
        opening: [{ speaker: 'npc', text: '万天仓摊开一卷阵图，坞堡外的风声一到墙上就散了。' }],
        options: [
          {
            id: 'array', text: '问阵法玉简',
            requires: { rel: 61 },
            lines: [{ speaker: 'npc', text: '「阵是好东西。人少的时候，阵替你站岗。」' }],
            to: 'array',
          },
          {
            id: 'trade_road', text: '讨教互市门道',
            hidden: true,
            requires: { flags: ['dh_wan_array'] },
            lines: [
              { speaker: 'npc', text: '「互市最要紧的不是货，是路。路断了，价钱再公道也没用。」' },
            ],
            effects: { rel: 5, daoxing: 2 },
          },
        ],
      },
      array: {
        id: 'array',
        opening: [
          { speaker: 'npc', text: '「这卷是坞堡的守阵。你看这三处节点——一处错，全阵空转。」' },
        ],
        options: [
          {
            id: 'accept', text: '请他指认节点',
            lines: [
              { speaker: 'system', text: '（万天仓逐一点过三处节点，你方才看出门道。）' },
            ],
            effects: { rel: 5, daoxing: 3, flags: ['dh_wan_array'] },
          },
          {
            id: 'back', text: '改日再来',
            lines: [{ speaker: 'npc', text: '「阵图不外借，人随时来。」' }],
          },
        ],
      },
    },
  },

  // ===== 萧初庭（炼丹 / 坎水 / 登名石）=====
  xiao_chuting: {
    entry: 'root',
    nodes: {
      root: {
        id: 'root',
        opening: [{ speaker: 'npc', text: '萧初庭守在丹炉旁，炉火不旺，丹香却极稳。' }],
        options: [
          {
            id: 'dan', text: '请教炼丹',
            requires: { rel: 61 },
            lines: [{ speaker: 'npc', text: '「炼丹先炼火候。火候急了，药性就散。」' }],
            to: 'dan',
          },
          {
            id: 'stone', text: '问登名石',
            hidden: true,
            requires: { flags: ['dh_xiao_dan'] },
            lines: [
              { speaker: 'npc', text: '「登名石上雷音滚滚。名字刻上去容易，想下来，得拿金性去换。」' },
            ],
            effects: { rel: 4, daoxing: 5 },
          },
        ],
      },
      dan: {
        id: 'dan',
        opening: [
          { speaker: 'npc', text: '「这一炉是坎水丹。水至柔，却能磨石——你要学的不是方子，是等。」' },
        ],
        options: [
          {
            id: 'accept', text: '守着看他开炉',
            lines: [
              { speaker: 'system', text: '（你守着炉子看了大半日。开炉时丹色清亮，一颗未碎。）' },
            ],
            effects: { rel: 5, daoxing: 3, flags: ['dh_xiao_dan'] },
          },
          {
            id: 'back', text: '不打扰了',
            lines: [{ speaker: 'npc', text: '「炼丹最忌人多。走吧。」' }],
          },
        ],
      },
    },
  },
};

/** 取某 NPC 的对话树（无则返回 undefined，调用方走原有性格池兜底） */
export function treeOf(npcId: string): DialogueTree | undefined {
  return DIALOGUE_TREES[npcId];
}

/** 取树内节点 */
export function nodeOf(npcId: string, nodeId: string): DhNode | undefined {
  return DIALOGUE_TREES[npcId]?.nodes[nodeId];
}

/**
 * 数据自检（供 check:npc / tests 调用）：结构完整性 + 旗标读写成对 + 物品真实存在。
 * @returns 错误清单（空数组 = 通过）
 */
export function auditDialogueTrees(): string[] {
  const errs: string[] = [];
  const writers = new Set<string>();
  const readers = new Set<string>();
  const registered = new Set<string>(DIALOGUE_FLAGS);

  for (const npcId of Object.keys(DIALOGUE_TREES)) {
    const tree = DIALOGUE_TREES[npcId];
    if (!tree.nodes[tree.entry]) {
      errs.push(`${npcId}: entry「${tree.entry}」不存在`);
      continue;
    }
    // 可达性（BFS）
    const reachable = new Set<string>([tree.entry]);
    const queue = [tree.entry];
    while (queue.length) {
      const node = tree.nodes[queue.shift()!];
      if (!node) continue;
      for (const o of node.options) {
        if (o.to && tree.nodes[o.to] && !reachable.has(o.to)) {
          reachable.add(o.to);
          queue.push(o.to);
        }
      }
    }
    for (const nodeId of Object.keys(tree.nodes)) {
      const node = tree.nodes[nodeId];
      if (node.id !== nodeId) errs.push(`${npcId}:${nodeId} 节点 id 与键名不一致（${node.id}）`);
      if (!reachable.has(nodeId)) errs.push(`${npcId}:${nodeId} 从 entry 不可达（死节点）`);
      if (!node.options.length) errs.push(`${npcId}:${nodeId} 无任何选项（死角）`);
      if (!node.opening.length) errs.push(`${npcId}:${nodeId} 无开场白`);
      for (const o of node.options) {
        const where = `${npcId}:${nodeId}:${o.id}`;
        if (!o.text) errs.push(`${where} 缺选项文案`);
        if (o.to && !tree.nodes[o.to]) errs.push(`${where} 指向不存在的节点「${o.to}」（死链）`);
        for (const f of o.effects?.flags || []) {
          if (!registered.has(f)) errs.push(`${where} 写出未登记旗标「${f}」`);
          writers.add(f);
        }
        for (const f of o.requires?.flags || []) readers.add(f);
        for (const it of o.effects?.items || []) {
          if (!getItem(it.id)) errs.push(`${where} 发放不存在的物品「${it.id}」`);
          if (!it.count || it.count <= 0) errs.push(`${where} 物品「${it.id}」数量非正`);
        }
        // 隐藏选项若永远不可达（无任何旗标写入）则等同死数据
        if (o.hidden && !o.requires?.flags?.length && !o.requires?.rel && !o.requires?.realm && !o.requires?.dao) {
          errs.push(`${where} 标为 hidden 却无任何门槛（永不可见）`);
        }
      }
    }
  }
  for (const f of writers) if (!readers.has(f)) errs.push(`旗标「${f}」有写入者、无消费点（配而不用）`);
  for (const f of readers) if (!writers.has(f)) errs.push(`旗标「${f}」有消费点、无写入者（永不可达）`);
  for (const f of writers) if (!registered.has(f)) errs.push(`旗标「${f}」未登记在 DIALOGUE_FLAGS`);
  return errs;
}

/** 该树覆盖的 NPC id 清单（供文档/断言统计） */
export function dialogueTreeIds(): string[] {
  return Object.keys(DIALOGUE_TREES);
}
