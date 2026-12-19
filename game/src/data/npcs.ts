/**
 * npcs.ts — NPC定义
 * 来源：原著人物 + Wiki
 */

import type { DaoTong } from './daotong';
import { NPC_CARD_META } from './npc_cards';

export type Personality = '刚直' | '温和' | '果决' | '狡黠' | '孤傲' | '忠厚';
export type Stance = 'ally' | 'friend' | 'neutral' | 'rival' | 'enemy';

export interface NPC {
  id: string;
  name: string;
  gen?: string;            // 辈分
  role: string;            // 身份
  gender?: '男' | '女';     // 性别（V2.4：婚育系统需要）
  realm: number;           // 境界
  minor: number;           // 小境
  dao?: string;            // 道统ID
  daoName?: string;        // 道统名
  talent: number;          // 白毫度 0-4
  daohui: number;           // 道慧 1-4
  mingshu?: string;         // 命数
  personality: Personality;
  likes: string[];
  dislikes: string[];
  relationship: number;     // 初始好感度 0-100
  stance: Stance;
  location: string;         // 所在场景ID
  /** 固定巢穴/常驻场景；仅填写 scenes.ts 中明确存在的场景 ID */
  lair?: string;
  spouse?: string;          // 道侣ID
  relations?: { target: string; kind: '师徒' | '仇敌' | '道侣' | '同盟' }[];  // V3.1：关系树
  schedule?: {               // 日程
    morning: string;
    noon: string;
    evening: string;
    night: string;
  };
  spells?: string[];        // 已学术法
  equipment?: { weapon?: string; armor?: string };
  /** V3.10（NPC-06）：该 NPC 的商路（shops.ts 的 id）——对话框「交易」据此打开对应铺面 */
  shopId?: string;
  desc: string;
  // 可触发事件
  events?: string[];

  // ── V3.6（GDD-10 §1.1）：人物卡元数据（由 data/npc_cards.ts 并入，见文件末尾）──
  birthYear?: number;        // 玄鉴纪年出生年
  deathYear?: number;        // 玄鉴纪年死亡年（原著硬性）
  /** V3.9：本命境界上限——原著著录者即其原著境界；未著录者可显式指定，缺省按资质推 */
  realmCap?: number;
  deathChapter?: string;     // 原著章号（P1 可回查）
  appearWindow?: { from: number; to?: number };  // 可交互年份窗口
  track?: 'A' | 'B' | 'C';   // P5 轨道
  rewrite?: 'none' | 'process' | 'fate';         // 可改写等级（红线，GDD-10 §1.2）
  faction?: string;          // 势力 ID
  quests?: string[];         // 关联任务 ID
  keywords?: string[];       // 对话关键词 → 触发支线
  giftTaste?: { like: string[]; hate: string[] }; // 赠礼偏好
  deathHandling?: {          // 死亡处置矩阵（GDD-10 §5）
    inheritTo?: string;
    fallback: 'inherit' | 'decay' | 'revenge';
    obituary: string;
  };
}


export const NPCS: NPC[] = [
  // ===== 李家核心 =====
  // 原著第 7 章：李根水收留逃至黎泾村的陈二牛，并租田让其活命；李木田之父。
  {
    id: 'li_genshui', name: '李根水', gen: '七世', role: '李木田之父', gender: '男',
    realm: 0, minor: 0, talent: 0, daohui: 1,
    personality: '忠厚', likes: [], dislikes: [],
    relationship: 40, stance: 'ally', location: 'wangyue_home',
    desc: '黎泾村农户，曾收留逃荒而来的陈二牛并租田相助；精明能干，晚年嫡亲小儿先一步暴毙。',
    events: []
  },
  {
    id: 'li_mutian', name: '李木田', gen: '八世', role: '族长', gender: '男',
    realm: 0, minor: 0, talent: 0, daohui: 2,
    personality: '果决', likes: ['战斗', '谋略'], dislikes: ['欺骗', '游手好闲'],
    relationship: 80, stance: 'ally', location: 'wangyue_home',
    schedule: { morning: '田上巡视', noon: '院中议事', evening: '祠堂沉思', night: '安歇' },
    desc: '深沉果决，从军二十年归来，一刀砍死吃里扒外的管家。黎泾村唯一出过远门的人，传李家越兵战法。',
    events: ['teach_warfa', 'recall_war']
  },
  {
    id: 'li_changhu', name: '李长湖', gen: '九世', role: '长子',
    realm: 1, minor: 0, dao: 'taiyin', daoName: '太阴', talent: 1, daohui: 2, mingshu: 'po',
    personality: '温和', likes: ['交易', '协调'], dislikes: ['争斗', '失礼'],
    relationship: 75, stance: 'ally', location: 'wangyue_home',
    schedule: { morning: '族务处理', noon: '田头巡视', evening: '院中议事', night: '修炼' },
    spells: ['jinguang'],
    // V3.15（NPC-34 补阙）：`npc_event_map.ts` 把 `trade_aid` 登记为「商路（族务代购）→ dialogue.trade」，
    // 而 dialogue.trade 的唯一出口是 `NPC.shopId`——缺此字段则该事件是「配而不用」的死登记
    // （由 check:npc 第 [24] 段审计表抓出）。李长湖为族务/对外事务掌事人，故挂族长正院的族库兑换。
    shopId: 'zhengyuan',
    desc: '温和圆滑，处事得体。娶任家次女，是李家对外事务的掌事人。',
    events: ['trade_aid', 'clan_matter']
  },
  {
    id: 'li_tongya', name: '李通崖', gen: '九世', role: '次子', gender: '男',
    realm: 1, minor: 1, dao: 'taiyin', daoName: '太阴', talent: 2, daohui: 3, mingshu: 'po',
    personality: '刚直', likes: ['战斗', '武道'], dislikes: ['懦弱', '背叛'],
    relationship: 70, stance: 'ally', location: 'wangyue_home',
    schedule: { morning: '演武场练功', noon: '切磋', evening: '巡山', night: '修炼' },
    spells: ['jinguang', 'quxie'],
    equipment: { weapon: 'qingfeng' },
    desc: '勇猛果断，敢打敢拼。越兵战法修至大成，是李家武道第一人。',
    events: ['spar', 'teach_warfa']
  },
  {
    id: 'li_xiangping', name: '李项平', gen: '九世', role: '三子', gender: '男',
    realm: 1, minor: 0, dao: 'taiyin', daoName: '太阴', talent: 1, daohui: 2,
    personality: '狡黠', likes: ['情报', '商业'], dislikes: ['被骗', '失算'],
    relationship: 70, stance: 'ally', location: 'wangyue_home',
    spouse: 'tian_yun',
    schedule: { morning: '河边采买', noon: '坊市打听', evening: '院中议事', night: '修炼' },
    spells: ['xinluo', 'shenxing'],
    equipment: { weapon: 'fq1_7' },   // V3.11（NPC-21）：原著「青乌弓」流转链首任持有者（李通崖购得→李项平）
    desc: '机敏灵巧，眉尺河捞镜之人。情报网络遍布周边。',
    events: ['secret_mirror', 'trade_info']
  },
  {
    id: 'li_chijing', name: '李尺泾', gen: '九世', role: '四子', gender: '男',
    realm: 1, minor: 2, dao: 'taiyin', daoName: '太阴', talent: 3, daohui: 4, mingshu: 'po',
    personality: '孤傲', likes: ['功法', '道统'], dislikes: ['俗务', '啰嗦'],
    relationship: 65, stance: 'ally', location: 'wangyue_home',
    relations: [{ target: '司元白', kind: '师徒' }],
    schedule: { morning: '书房读书', noon: '闭关', evening: '论道', night: '修炼' },
    spells: ['jinguang', 'jieyin', 'xinluo'],
    equipment: { weapon: 'fq1_6' },   // V3.11（NPC-21）：原著「青灵玉符笔」（李尺泾换得，符道至宝）
    desc: '聪慧俊美，白毫八寸，读书最多。未来可至紫府的李家天才。',
    events: ['discuss_dao', 'teach_spell']
  },
  {
    id: 'han_wenxu', name: '韩文许', gen: '凡人', role: '村中先生', gender: '男',
    realm: 0, minor: 0, talent: 0, daohui: 2,
    personality: '忠厚', likes: ['读书', '闲谈'], dislikes: ['无知', '无礼'],
    relationship: 60, stance: 'friend', location: 'wangyue_home',
    schedule: { morning: '授课', noon: '午休', evening: '闲谈', night: '安歇' },
    desc: '黎泾村先生，十二岁那年见过仙人。开蒙识字，讲述越国风土人情。',
    events: ['tell_xianyuan', 'teach_literacy']
  },
  {
    id: 'tian_yun', name: '田芸', gen: '凡人', role: '李项平之妻', gender: '女',
    realm: 0, minor: 0, talent: 0, daohui: 1,
    personality: '温和', likes: ['照顾', '闲谈'], dislikes: ['争斗', '冷漠'],
    relationship: 55, stance: 'friend', location: 'wangyue_home',
    spouse: 'li_xiangping',
    schedule: { morning: '做饭', noon: '家务', evening: '闲谈', night: '安歇' },
    desc: '脸蛋圆圆，五官平凡，笑容满面。十一岁出嫁，心属李项平。',
    events: ['village_gossip']
  },
  // ===== 外部NPC =====
  {
    id: 'gu_lao', name: '顾老', gen: '散修', role: '山脚搭棚老修士', gender: '男',
    realm: 1, minor: 4, dao: 'taiyin', daoName: '太阴', talent: 2, daohui: 2,
    personality: '孤傲', likes: ['清静', '交易'], dislikes: ['打扰', '强买强卖'],
    relationship: 40, stance: 'neutral', location: 'dali_shan_foot',
    schedule: { morning: '采药', noon: '棚内打坐', evening: '交易', night: '修炼' },
    spells: ['jinguang', 'bishui', 'xinluo'],
    shopId: 'gulao_yao',
    desc: '胎息后期的散修，搭棚于大黎山脚。可交易灵材/传授山野常识。',
    events: ['trade_herbs', 'teach_survival']
  },
  {
    id: 'xue_zhanggui', name: '薛掌柜', gen: '坊市', role: '安黎县坊市商人', gender: '男',
    realm: 7, minor: 3, dao: 'duijin', daoName: '兑金', talent: 2, daohui: 3,
    personality: '狡黠', likes: ['灵石', '稀有物'], dislikes: ['赊账', '欺骗'],
    relationship: 50, stance: 'neutral', location: 'anli_county',
    schedule: { morning: '开铺', noon: '交易', evening: '盘点', night: '闭关' },
    spells: ['jinguang', 'yuehua_jian'],
    shopId: 'fangshi',
    desc: '练气修士伪装的坊市商人，暗中交易修士物资。情报灵通。',
    events: ['trade_items', 'blackmarket_info']
  },
  // ===== 青池宗（V2.4 校准：原著治下宗门，原"修越宗"为杜撰名） =====
  {
    id: 'si_yuanbai', name: '司元白', gen: '青池宗', role: '青池宗·青穗峰主', gender: '男',
    realm: 8, minor: 2, dao: 'lushui', daoName: '渌水', talent: 3, daohui: 3,
    personality: '温和', likes: ['授徒', '论道'], dislikes: ['魔修', '背信'],
    relationship: 50, stance: 'neutral', location: 'xiuyue_zong',
    schedule: { morning: '青穗峰授课', noon: '藏经阁研读', evening: '会客', night: '修炼' },
    spells: ['jinguang', 'yuehua_jian', 'taiyin_shield'],
    desc: '青池宗青穗峰主，筑基修士，《元清御雨诀》传人。第8年春来访，收李尺泾为徒。',
    events: ['accept_disciple', 'teach_yuanqing']
  },
  // ===== V2.5 新增：万家（友好，交换阵法传承） =====
  {
    id: 'wan_tiancang', name: '万天仓', gen: '万家', role: '万家坞堡之主', gender: '男',
    realm: 8, minor: 0, dao: 'kujin', daoName: '库金', talent: 2, daohui: 3,
    personality: '果决', likes: ['阵法', '交易'], dislikes: ['背信', '劫掠'],
    relationship: 60, stance: 'friend', location: 'wan_jia',
    schedule: { morning: '巡视坞堡', noon: '演武场督阵', evening: '账房议事', night: '修炼' },
    spells: ['jinguang', 'taiyin_shield'],
    shopId: 'wanjia_wushi',
    desc: '万家之主，筑基修士，阵法传家。曾求援李家，两家交换阵法传承，交情深厚。',
    events: ['trade_faqi', 'exchange_zhenfa']
  },
  // ===== V2.5 新增：镗金门（北方敌对，汲家） =====
  {
    id: 'ji_xiushi', name: '汲家修士', gen: '镗金门', role: '镗金门巡山修士', gender: '男',
    realm: 8, minor: 1, dao: 'duijin', daoName: '兑金', talent: 2, daohui: 2,
    personality: '孤傲', likes: ['金铁', '胜过青池宗'], dislikes: ['青池宗', '越国修士'],
    relationship: 0, stance: 'enemy', location: 'tangjin_men', lair: 'tangjin_men',
    spells: ['jinguang', 'yuehua_jian'],
    desc: '镗金门汲家巡山修士，森冷金铁之相。对越国李家修士素来不客气。',
    events: []
  },
  // ===== V2.2 遭遇战敌人 =====
  {
    id: 'snake_demon', name: '蛇妖', gen: '妖兽', role: '后山密林蛇蟒', gender: '男',
    realm: 1, minor: 2, dao: undefined, daoName: undefined, talent: 1, daohui: 1,
    personality: '刚直', likes: ['血肉'], dislikes: ['火焰'],
    relationship: 0, stance: 'enemy', location: 'houshan', lair: 'houshan',
    spells: ['jinguang'],
    desc: '盘踞后山密林的蛇蟒成精，常袭扰采药村人（任务「后山除患」所指之患）。',
    events: []
  },
  {
    id: 'tiger_demon', name: '虎妖', gen: '妖兽', role: '大黎山虎妖', gender: '男',
    realm: 7, minor: 3, dao: undefined, daoName: undefined, talent: 2, daohui: 1,
    personality: '刚直', likes: ['血肉'], dislikes: ['雷'],
    relationship: 0, stance: 'enemy', location: 'dali_shan_deep', lair: 'dali_shan_deep',
    spells: ['jinguang', 'yuehua_jian'],
    desc: '大黎山深山中成精的虎妖，力大无穷。',
    events: []
  },
  {
    id: 'bandit', name: '劫修', gen: '散修', role: '古黎道劫修', gender: '男',
    realm: 7, minor: 1, dao: 'shaqi', daoName: '煞炁', talent: 2, daohui: 2,
    personality: '狡黠', likes: ['灵石', '宝物'], dislikes: ['官府', '正道'],
    relationship: 0, stance: 'enemy', location: 'dali_shan_foot', lair: 'dali_shan_foot',
    spells: ['jinguang', 'yuehua_jian'],
    desc: '盘踞古黎道的劫修，专劫过往行商。',
    events: []
  },
  {
    id: 'luoxia_dizi', name: '落霞弟子', gen: '落霞山', role: '落霞山弟子', gender: '男',
    realm: 8, minor: 1, dao: 'wutu', daoName: '戊土', talent: 3, daohui: 3,
    personality: '孤傲', likes: ['落霞'], dislikes: ['李家', '太阴'],
    relationship: 0, stance: 'enemy', location: 'luoxia_shan', lair: 'luoxia_shan',
    spells: ['jinguang', 'yuehua_jian', 'taiyin_shield'],
    desc: '落霞山弟子，守卫禁区，对李家怀有敌意。',
    events: []
  },

  // ===== V3.0 新增：势力首领/大能 NPC（docs/shili和人物Data 口径） =====
  {
    id: 'luoxia_xianren', name: '落霞仙人', gen: '落霞山', role: '最终宿敌·十九次转世之身', gender: '男',
    realm: 11, minor: 3, dao: 'hongxia', daoName: '虹霞', talent: 4, daohui: 4, mingshu: 'po',
    personality: '孤傲', likes: ['天命', '霞光'], dislikes: ['李家', '太阴', '玄鉴'],
    relationship: 0, stance: 'enemy', location: 'luoxia_shan', lair: 'luoxia_shan',
    spells: ['jinguang', 'yuehua_jian', 'taiyin_shield'],
    desc: '最终宿敌——反复转世十九次，仙旨诛李氏三脉。东戊门下，虹霞果位之主。',
    events: []
  },
  {
    id: 'zhang_yuanyu', name: '张元禹', gen: '金羽宗', role: '金羽宗话事人·太元真君', gender: '男',
    // V3.18 数据纠偏：原 dao 写为 'mingyang'/明阳，与权威源冲突——
    //   世界人物表（由 human.json 生成）记「张元禹 太元真君 · 前期【兑金】果位【金一太元上青性】」，
    //   且 GDD-03 §3.3 明写「兑金（杀伐/太元真君被占）」。故按兑金更正（其 desc 中的仙器
    //   「尊执上青宫」亦属兑金一脉）。门禁已加断言：占位者的 NPC.dao 必须与席位所属道途一致。
    realm: 10, minor: 2, dao: 'duijin', daoName: '兑金', talent: 4, daohui: 4,
    personality: '刚直', likes: ['玄鉴', '权势'], dislikes: ['阳瞝', '阴司'],
    relationship: 15, stance: 'friend', location: 'qingchi_gong',
    schedule: { morning: '议政', noon: '炼器', evening: '清修', night: '祭炼法宝' },
    spells: ['jinguang', 'yuehua_jian', 'taiyin_shield'],
    desc: '顶级金丹、掌仙器「尊执上青宫」，威势近道胎。越国霸主，觊觎玄鉴屡屡试探。',
    events: []
  },
  {
    id: 'yang_pan', name: '杨判', gen: '阴司', role: '阴司判官', gender: '男',
    realm: 10, minor: 0, dao: 'xiayi', daoName: '下仪', talent: 4, daohui: 4,
    personality: '狡黠', likes: ['位格', '因果'], dislikes: ['仙修', '太阴'],
    relationship: 0, stance: 'rival', location: 'hunyi_mijing',
    spells: ['jinguang', 'yuehua_jian'],
    desc: '阴司把持下仪果位，持九罗得性布镇压人间。「帝与神」之仇的推手之一。',
    events: []
  },
  {
    id: 'chi_wei', name: '迟尉', gen: '青池宗', role: '青池宗掌权真人', gender: '男',
    realm: 9, minor: 0, dao: 'lushui', daoName: '渌水', talent: 3, daohui: 2,
    personality: '孤傲', likes: ['血食', '威权'], dislikes: ['李家', '司元礼'],
    relationship: -10, stance: 'enemy', location: 'xiuyue_zong', lair: 'xiuyue_zong',
    schedule: { morning: '掌宗务', noon: '议血食', evening: '清修', night: '祭炼' },
    spells: ['jinguang', 'yuehua_jian'],
    desc: '青池宗初始掌权真人，渌水一脉。视李家为血食，压迫盘剥，李家早期大敌。后司元礼掌权方缓和。',
    events: []
  },
  {
    id: 'chang_xiao', name: '长霄真人', gen: '长霄门', role: '长霄门门主·兜玄遗脉', gender: '男',
    realm: 9, minor: 2, dao: 'duwei', daoName: '都卫', talent: 3, daohui: 3,
    personality: '果决', likes: ['追杀', '功法'], dislikes: ['李曦明', '李家'],
    relationship: -20, stance: 'enemy', location: 'hunyi_mijing', lair: 'hunyi_mijing',
    spells: ['jinguang', 'yuehua_jian', 'taiyin_shield'],
    desc: '多次追杀李曦明至东海的死敌。兜玄遗脉，都卫一脉修士。',
    events: []
  },
  {
    id: 'ting_lan', name: '汀兰', gen: '紫烟门', role: '紫烟门阵师', gender: '女',
    realm: 8, minor: 2, dao: 'ziqi', daoName: '紫炁', talent: 3, daohui: 3,
    personality: '温和', likes: ['阵法', '紫气'], dislikes: ['粗鄙'],
    relationship: 40, stance: 'friend', location: 'ziyan_men',
    schedule: { morning: '布阵', noon: '推演', evening: '论道', night: '修炼' },
    spells: ['jinguang', 'taiyin_shield'],
    desc: '紫烟门与李家关系密切，曾为李家布阵。紫炁一脉阵师。',
    events: []
  },
  {
    id: 'du_qing', name: '杜青', gen: '渌水', role: '渌水真君', gender: '男',
    realm: 10, minor: 1, dao: 'lushui', daoName: '渌水', talent: 4, daohui: 4,
    personality: '孤傲', likes: ['渌水', '独行'], dislikes: ['纠缠'],
    relationship: 0, stance: 'neutral', location: 'qingchi_gong',
    spells: ['jinguang', 'yuehua_jian', 'taiyin_shield'],
    desc: '渌水真君，持金桥锁与渌台醒心剑。渌水有「天下覆」之损故偏阴。',
    events: []
  },

  // ===== V3.1 新增：五势力出身NPC（需求4.2：势力人物符合原著） =====
  {
    id: 'chijiao_daozhu', name: '赤礁岛主', gen: '赤礁岛', role: '赤礁岛岛主', gender: '男',
    realm: 9, minor: 0, dao: 'hanqi', daoName: '寒炁', talent: 3, daohui: 3,
    personality: '果决', likes: ['海礁', '寒火'], dislikes: ['望月李家'],
    relationship: -10, stance: 'rival', location: 'chijiao_dao',
    schedule: { morning: '巡岛', noon: '议事', evening: '炼气', night: '闭关' },
    spells: ['jinguang', 'yuehua_jian'],
    desc: '赤礁岛岛主，寒炁/并火一脉。与望月李家有明方天石之仇（李曦峻被害之由）。',
    events: []
  },
  {
    id: 'xiao_chuting', name: '萧初庭', gen: '萧氏', role: '萧氏族长', gender: '男',
    realm: 9, minor: 1, dao: 'kanshui', daoName: '坎水', talent: 3, daohui: 4,
    personality: '温和', likes: ['炼丹', '坎水'], dislikes: ['神雷'],
    relationship: 30, stance: 'friend', location: 'xiaoshi_bu',
    schedule: { morning: '炼丹', noon: '议事', evening: '清修', night: '闭关' },
    spells: ['jinguang', 'taiyin_shield'],
    desc: '衔忧萧氏族长，炼丹起家。求金遭神雷玄音鼓所伤，真灵藏匿登名石，坎水果位空悬。',
    events: []
  },
  {
    id: 'ziyan_zhangmen', name: '紫烟掌门', gen: '紫烟门', role: '紫烟门掌门', gender: '男',
    realm: 9, minor: 0, dao: 'ziqi', daoName: '紫炁', talent: 3, daohui: 3,
    personality: '果决', likes: ['紫气', '阵法'], dislikes: ['魔修'],
    relationship: 30, stance: 'friend', location: 'ziyan_men',
    schedule: { morning: '讲法', noon: '议事', evening: '推演', night: '修炼' },
    spells: ['jinguang', 'yuehua_jian'],
    desc: '紫烟门掌门，紫炁道统（紫气东来·善百艺）。与望月李家关系密切。',
    events: []
  },
  {
    // V3.18（T4 补全 · 用户裁决「只补越国本地两位」）
    // 原著依据：「太越、太益、太昱昭昭于前，太栩、太祝、太青升于其后，青松道统，焕乎近古」；
    //   「一门六真君……其中三位至今在位，有行走世间的痕迹，太栩太昱陨落，余下最不起眼的就是这位太祝真君」；
    //   「只有这一位太祝真君从头到尾毫无声息，似乎从来没有出手」。
    // ⇒ 太栩已陨落（另见 seats.ts 的紫炁正位空悬），太祝**在世但深居不出**——故此人可交互、但长年坐镇不出。
    id: 'tai_zhu', name: '太祝', gen: '衡祝道', role: '衡祝道主·太祝真君', gender: '男',
    realm: 10, minor: 2, dao: 'hengzhu', daoName: '衡祝', talent: 4, daohui: 4,
    personality: '孤傲', likes: ['祝术', '观星量灾'], dislikes: ['纷争', '金羽宗'],
    relationship: 5, stance: 'neutral', location: 'hengzhu_dao', lair: 'hengzhu_dao',
    schedule: { morning: '观礼', noon: '量灾', evening: '默坐', night: '祝祭' },
    spells: ['jinguang', 'taiyin_shield'],
    desc: '衡祝道主，衡祝果位之主。衡祝一脉善于用火术与祝术，量灾衡祸。"从头到尾毫无声息，似乎从来没有出手"——他坐镇越国南部的祝祭坛，与金羽宗不合。',
    events: []
  },
];

/**
 * V3.9 性能：NPC 索引（原先每次 getNPC 都线性 find，NPC AI 年度推进里被调用上万次）
 * 注册新 NPC 时同步写索引。
 */
const NPC_INDEX = new Map<string, NPC>();
for (const n of NPCS) NPC_INDEX.set(n.id, n);

/** V3.9：静态名录 id 集合——用于判定「原著人物」（其境界即原著境界，见 npc_ai.realmCapOf） */
const STATIC_NPC_IDS = new Set(NPCS.map(n => n.id));

/** 是否为开局静态名录中的原著人物（区别于婚育/剧情新生的动态 NPC） */
export function isCanonNPC(id: string): boolean {
  return STATIC_NPC_IDS.has(id);
}

export function getNPC(id: string): NPC | undefined {
  return NPC_INDEX.get(id);
}

export function getNPCsByLocation(locationId: string): NPC[] {
  return NPCS.filter(n => n.location === locationId);
}

/**
 * 动态注册NPC（V2.4：NPC婚育系统的新生代、剧情诞生的李玄宣等）
 * 原著依据：第82章李长湖遗腹子李玄宣、后期李渊蛟等新一代
 */
export function clearDynamicNPCs() {
  for (let i = NPCS.length - 1; i >= 0; i--) {
    if (isCanonNPC(NPCS[i].id)) continue;
    NPC_INDEX.delete(NPCS[i].id);
    NPCS.splice(i, 1);
  }
}

export function registerDynamicNPC(npc: NPC): void {
  if (!NPC_INDEX.has(npc.id)) { NPCS.push(npc); NPC_INDEX.set(npc.id, npc); }
}

// ============================================================================
// V3.6（GDD-10 §1.1）：并入「人物卡元数据」
//   静态口径（生卒年 / P5 轨道 / 可改写等级 / 死亡处置）来自 data/npc_cards.ts，
//   在此读时并入——运行态（境界/位置/生死）仍由 NPC AI 改写，二者互不污染。
// ============================================================================
for (const n of NPCS) {
  const meta = NPC_CARD_META[n.id];
  if (meta) Object.assign(n, meta);
}
