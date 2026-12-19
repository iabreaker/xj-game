/**
 * shops.ts — 商店/兑换数据（V2.6 新增，GDD-07 经济落地；V2.7 功法上架）
 * 功法获取闭环：购买（灵石/月华）→ 满足条件（境界/道途/未习得）→ 学习 → 人物状态栏展示。
 * 数值纪律：价格引用 gongfa.ts GONG_COST 口径（一品10…九品2050，每品约×1.9）。
 */
import { MERIT_EXCHANGE } from './merit_exchange';

export interface ShopEntry {
  id: string;            // spellId / itemId / gongfaId / merit 条目 id
  kind: 'spell' | 'item' | 'gongfa' | 'merit';   // V2.7：gongfa=功法（购买即学习）；V3.19：merit=仙功兑换
  price: number;         // 灵石价
  yuehua?: number;       // 月华价（高阶兑换）
  /** V3.19（T10）：仙功价——仙功买「道」（知识/法/指点/情报），与灵石/月华分层 */
  xiangong?: number;
  realmReq?: number;     // 购买/学习所需境界（不传则取默认）
  note?: string;         // 附加说明
}

export interface Shop {
  id: string;
  name: string;
  scene: string;         // 所属场景/子场景
  entries: ShopEntry[];
  buyback: boolean;      // 是否收购玩家物品（坊市类）
}

export const SHOPS: Record<string, Shop> = {
  // ===== 望月湖·族长正院：家族兑换 =====
  zhengyuan: {
    id: 'zhengyuan', name: '族库兑换', scene: 'wangyue_home',
    buyback: false,
    entries: [
      { id: 'jingyi', kind: 'spell', price: 15, note: '净衣术·辅助小术' },
      { id: 'bishui', kind: 'spell', price: 15, note: '避水法·水域通行' },
      { id: 'quxie', kind: 'spell', price: 20, note: '驱邪术·对魔修特效' },
      { id: 'xinluo', kind: 'spell', price: 25, note: '心络术·情报感知' },
      { id: 'shenxing', kind: 'spell', price: 20, note: '神行术·移动增益' },
      { id: 'mingshen', kind: 'item', price: 30 },
      { id: 'sheyuan', kind: 'item', price: 26 },
      { id: 'yangqing', kind: 'item', price: 35 },
      // V2.7 功法上架：族库藏功法（坎水/太阴筑基篇——原著李通崖《江河一气诀》）
      { id: 'gfa_kanshui_z1', kind: 'gongfa', price: 45, note: '江河一气诀·三品坎水→仙基「浩瀚海」（泾龙王）' },
      { id: 'gfa_taiyin_z2', kind: 'gongfa', price: 160, note: '仪对影·五品太阴→仙基「仪对影」' },
      { id: 'gfa_taiyin_z3', kind: 'gongfa', price: 160, note: '月湖映秋诀·五品太阴→仙基「湖月秋」' },
      // V3.0 族藏法器上架（原著李家祠堂藏）
      { id: 'fq1_6', kind: 'item', price: 114, note: '青灵玉符笔·胎息法器（李尺泾换得，符道至宝）' },
      { id: 'fq1_7', kind: 'item', price: 126, note: '青乌弓·胎息法器（李通崖购得，祠堂藏）' },
    ],
  },
  // ===== 望月湖·演武场 =====
  yanwu: {
    id: 'yanwu', name: '演武传艺', scene: 'wangyue_home',
    buyback: false,
    entries: [
      { id: 'jinguang', kind: 'spell', price: 10, note: '金光术·攻伐小术' },
      { id: 'quxie', kind: 'spell', price: 20 },
      { id: 'shenxing', kind: 'spell', price: 20 },
    ],
  },
  // ===== 青池宗·传功殿 =====
  chuangong: {
    id: 'chuangong', name: '传功殿', scene: 'xiuyue_zong',
    buyback: false,
    entries: [
      { id: 'jinguang', kind: 'spell', price: 10 },
      { id: 'jingyi', kind: 'spell', price: 15 },
      { id: 'quxie', kind: 'spell', price: 20 },
      { id: 'xinluo', kind: 'spell', price: 25 },
      { id: 'shenxing', kind: 'spell', price: 20 },
      { id: 'bishui', kind: 'spell', price: 15 },
    ],
  },
  // ===== 青池宗·藏经阁（高阶术法 + 功法（V2.7 上架筑基/紫府篇）） =====
  zangjing: {
    id: 'zangjing', name: '藏经阁', scene: 'xiuyue_zong',
    buyback: false,
    entries: [
      { id: 'yuehua_jian', kind: 'spell', price: 120, note: '月华剑气·练气攻伐' },
      { id: 'taiyin_shield', kind: 'spell', price: 150, note: '太阴玄光盾·练气防御' },
      // V2.7 功法（筑基篇·各道统；筑基前可改道，筑基后锁道统。V3.3：太阴系列已移出——仅李家/月华元府/纯一道可求）
      { id: 'gfa_taiyang_z1', kind: 'gongfa', price: 160, note: '分阳钗·五品太阳→仙基「分阳钗」' },
      { id: 'gfa_taiyang_z2', kind: 'gongfa', price: 300, note: '郁仪文·六品太阳→仙基「郁仪文」' },
      { id: 'gfa_duijin_z1', kind: 'gongfa', price: 160, note: '金窍心·五品兑金→仙基「金窍心」' },
      { id: 'gfa_duijin_z3', kind: 'gongfa', price: 300, note: '君兑隅·六品兑金→仙基「君兑隅」' },
      { id: 'gfa_kanshui_z2', kind: 'gongfa', price: 85, note: '碓冰拓海诀·四品坎水→仙基「浩瀚海」' },
      { id: 'gfa_yuzhen_z1', kind: 'gongfa', price: 25, note: '叩庭宿卫诀·二品玉真→仙基「玉中人」' },
      // 紫府篇（度过幻想看品级——四品以上；V3.3：太阴紫府篇已移出）
      { id: 'gfa_taiyang_p1', kind: 'gongfa', price: 2050, realmReq: 8, yuehua: 800, note: '华池饮日服食法·九品' },
      { id: 'gfa_duijin_p1', kind: 'gongfa', price: 1080, realmReq: 8, yuehua: 450, note: '金斤断岳诀·八品' },
      // V2.10：同道五道神通功法上架（紫府后搜集另四道，藏经阁为主渠道；V3.3：太阴神通功法已移出）
      { id: 'gfa_taiyang_z4', kind: 'gongfa', price: 85, realmReq: 9, note: '阳明未名章·四品太阳（第4道）' },
      { id: 'gfa_taiyang_z5', kind: 'gongfa', price: 85, realmReq: 9, note: '赫曦未名经·四品太阳（第5道）' },
      { id: 'gfa_duijin_z4', kind: 'gongfa', price: 570, realmReq: 9, note: '杀收宫诀·七品兑金（第5道）' },
      { id: 'gfa_kanshui_z5', kind: 'gongfa', price: 160, realmReq: 9, note: '溪上翁钓雪经·五品坎水（第1道）' },
      { id: 'gfa_kanshui_z6', kind: 'gongfa', price: 160, realmReq: 9, note: '长云暗水诀·五品坎水（第4道）' },
      { id: 'gfa_kanshui_z7', kind: 'gongfa', price: 300, realmReq: 9, note: '恨江东去经·六品坎水（第5道）' },
      { id: 'gfa_yuzhen_z2', kind: 'gongfa', price: 160, realmReq: 9, note: '青玉崖观法·五品玉真（第2道）' },
      { id: 'gfa_yuzhen_z3', kind: 'gongfa', price: 300, realmReq: 9, note: '道合真章·六品玉真（第3道）' },
    ],
  },
  // ===== 青池宗·丹鼎阁 =====
  danding: {
    id: 'danding', name: '丹鼎阁', scene: 'xiuyue_zong',
    buyback: false,
    entries: [
      { id: 'mingshen', kind: 'item', price: 30 },
      { id: 'sheyuan', kind: 'item', price: 26 },
      { id: 'yangqing', kind: 'item', price: 35 },
      { id: 'xujiu', kind: 'item', price: 80 },
      { id: 'suiyuan', kind: 'item', price: 200, realmReq: 7, note: '遂元丹·筑基破境' },
      { id: 'jinmie', kind: 'item', price: 240, realmReq: 8, note: '金篾果·紫府丹' },
      // V3.9（需求 4）：丹鼎阁补货——原著丹药体系 29 种中此前只上架 6 种，练气~紫府段几乎无丹可买
      { id: 'mingxin', kind: 'item', price: 20, note: '明心丹·练气辅修（原著练气三丹之一）' },
      { id: 'sanquan_ling', kind: 'item', price: 30, note: '三全破境灵丹·练气破境辅助' },
      { id: 'sanquan_xuan', kind: 'item', price: 50, realmReq: 7, note: '三全破境玄丹·筑基破境辅助' },
      { id: 'tonghua', kind: 'item', price: 70, realmReq: 7, note: '同华散·筑基辅修' },
      { id: 'huanzhen', kind: 'item', price: 80, realmReq: 7, note: '还真丹·伤重时回生' },
      { id: 'qingling_suiyuan', kind: 'item', price: 130, realmReq: 7, note: '清灵遂元丹·遂元丹之上品，铸基更稳' },
      { id: 'xunque_jingxin', kind: 'item', price: 145, realmReq: 8, note: '玄确经心药·紫府辅修' },
      { id: 'mingzhen_heshen', kind: 'item', price: 320, realmReq: 8, note: '明真合神丹·紫府破境（求金前可服）' },
    ],
  },

  // ===== 安黎县·坊市（综合 + 收购） =====
  fangshi: {
    id: 'fangshi', name: '坊市·薛记商行', scene: 'anli_county',
    buyback: true,
    entries: [
      { id: 'yuehua_jian', kind: 'spell', price: 120 },
      { id: 'taiyin_shield', kind: 'spell', price: 150 },
      { id: 'taiyang_lie', kind: 'spell', price: 130, note: '太阳烈光·克太阴' },
      // V2.7 功法：坊市散卖（坎水/兑金筑基篇——坊市寻购渠道；V3.3：太阴系列已移出）
      { id: 'gfa_kanshui_z1', kind: 'gongfa', price: 45, note: '江河一气诀·三品坎水（李通崖旧法）' },
      { id: 'gfa_kanshui_z4', kind: 'gongfa', price: 85, note: '西峡入海经·四品坎水' },
      { id: 'gfa_duijin_z2', kind: 'gongfa', price: 160, note: '位从孚·五品兑金' },
      { id: 'gfa_taiyang_z3', kind: 'gongfa', price: 160, note: '景元池·五品太阳' },
      // V2.10：坊市偶得余下神通功法（搜集渠道之二——坊市寻购；V3.3：太阴神通功法已移出）
      { id: 'gfa_yuzhen_z4', kind: 'gongfa', price: 110, realmReq: 9, note: '守中未名诀·四品玉真（第4道）' },
      { id: 'gfa_yuzhen_z5', kind: 'gongfa', price: 110, realmReq: 9, note: '含章未名经·四品玉真（第5道）' },
      { id: 'qingfeng', kind: 'item', price: 50 },
      { id: 'yuehua', kind: 'item', price: 200, realmReq: 7 },
      { id: 'taiyi', kind: 'item', price: 800, realmReq: 8 },
      { id: 'xujiu', kind: 'item', price: 80 },
      { id: 'suiyuan', kind: 'item', price: 200, realmReq: 7 },
      // V3.17（T7）：参紫仙槛破槛丹（坊市流通；紫府期证三道后可用）
      { id: 'poyan', kind: 'item', price: 120, realmReq: 9, note: '破槛丹·参紫仙槛期松动升阳府（破槛 +1 层，至多 3 层）' },
      // V3.18（T3）：求金法（紫府→金丹的「法」）——坊市流通品；真假不一，须自行鉴别
      { id: 'qiujin_wuxing', kind: 'item', price: 180, realmReq: 9, note: '五行求金法（玉简）·流传极广，然自古正法多不可用——宜先鉴别' },
      { id: 'qiujin_xushi', kind: 'item', price: 320, realmReq: 9, note: '虚实求金法残篇·古传承（阙后半卷）' },
      // V3.19（T5）：道途关系残卷——知识迷雾的「古籍」渠道
      { id: 'dao_rel_juan', kind: 'item', price: 260, realmReq: 8, note: '道途关系残卷·研读可探明 1 条本道可借闰关系' },
      // V3.0 原著法器六阶上架（坊市流通品）
      { id: 'fq1_1', kind: 'item', price: 90, note: '胎息长剑·威5（女修缴获品流通）' },
      { id: 'fq1_4', kind: 'item', price: 102, note: '胎息阵旗·威6（玉京轮妖兽精皮旗面，坊市流通）' },
      { id: 'fq2_3', kind: 'item', price: 344, realmReq: 7, note: '练气制式法剑·威12（散修常用省灵石之选）' },
      { id: 'fq2_6', kind: 'item', price: 388, realmReq: 7, note: '六石云盘·威14（土黄椭圆盾，中品法器）' },
      { id: 'fq2_7', kind: 'item', price: 432, realmReq: 7, note: '湛蓝刃·威16（双刃弯刀一对，弹出淡蓝刃气）' },
      { id: 'fq3_3', kind: 'item', price: 2560, realmReq: 8, note: '筑基制式法剑·威36（如「戌时」）' },
      // V3.9（需求 4）：坊市补货——散修流通的丹药与法器（原有上架之外的选择）
      { id: 'mingxin', kind: 'item', price: 20, note: '明心丹·散修常备' },
      { id: 'sanquan_ling', kind: 'item', price: 30, note: '三全破境灵丹' },
      { id: 'sanquan_xuan', kind: 'item', price: 50, realmReq: 7, note: '三全破境玄丹' },
      { id: 'tonghua', kind: 'item', price: 70, realmReq: 7, note: '同华散' },
      { id: 'huanzhen', kind: 'item', price: 80, realmReq: 7, note: '还真丹·疗伤' },
      { id: 'qingling_suiyuan', kind: 'item', price: 130, realmReq: 7, note: '清灵遂元丹' },
      { id: 'fq1_2', kind: 'item', price: 90, note: '法盾符箓·胎息防御法器' },
      { id: 'fq1_5', kind: 'item', price: 114, note: '青乌刀·胎息法器威7' },
      { id: 'fq2_1', kind: 'item', price: 322, realmReq: 7, note: '碧玉杵臼·练气法器威11' },
      { id: 'fq2_5', kind: 'item', price: 366, realmReq: 7, note: '晚红釉·练气法器威13' },
      { id: 'fq2_8', kind: 'item', price: 498, realmReq: 7, note: '金庚长弓·练气法器威19' },
      { id: 'fq2_12', kind: 'item', price: 718, realmReq: 7, note: '青尺剑·练气法器威29（坊市能买到的上品练气器）' },
      { id: 'fq3_5', kind: 'item', price: 2800, realmReq: 8, note: '定廪锋·筑基法器威40' },
    ],
  },

  // ===== V3.10（NPC-06）：NPC 身份店铺——对话框「交易」按 NPC 打开对应铺面 =====
  // 顾老：山脚搭棚收售灵材（原著「可交易灵材/传授山野常识」）
  gulao_yao: {
    id: 'gulao_yao', name: '顾老药摊', scene: 'dali_shan_foot',
    buyback: true,
    entries: [
      { id: 'lingcao', kind: 'item', price: 8, note: '低级灵草·山脚常见' },
      { id: 'sheyuanmu', kind: 'item', price: 15, note: '蛇元木·炼丹材料' },
      { id: 'baozhumu', kind: 'item', price: 18, note: '宝珠木·炼制阳青丹' },
      { id: 'yueyushi', kind: 'item', price: 20, note: '月玉石·望月湖特产' },
      { id: 'shougu', kind: 'item', price: 5, note: '兽骨·可入药炼器' },
      { id: 'gaojilingyao', kind: 'item', price: 25, realmReq: 3, note: '高阶灵药·深山所得' },
      { id: 'sheyuan', kind: 'item', price: 26, note: '蛇元丹·胎息练气皆可服' },
    ],
  },
  // 万天仓：万家坞堡互市，以阵法传家（阵旗/阵盘）
  wanjia_wushi: {
    id: 'wanjia_wushi', name: '万家坞堡·互市', scene: 'wan_jia',
    buyback: true,
    entries: [
      { id: 'fq1_4', kind: 'item', price: 96, note: '胎息阵旗·玉京轮妖兽精皮旗面' },
      { id: 'fq2_2', kind: 'item', price: 330, realmReq: 7, note: '归元五气阵盘·李通崖攻下安家后收纳' },
      { id: 'fq1_2', kind: 'item', price: 86, note: '法盾符箓·护身退敌' },
      { id: 'lingcao', kind: 'item', price: 9, note: '低级灵草·布阵辅料' },
      { id: 'xiyoukuangshi', kind: 'item', price: 30, realmReq: 3, note: '稀有矿石·炼器上品' },
      { id: 'mingshen', kind: 'item', price: 30, note: '明神散·辅助修炼' },
    ],
  },

  // ===== 月华元府·元府藏珍 =====
  cangzhen: {
    id: 'cangzhen', name: '元府藏珍', scene: 'yuehua_yuanfu',    buyback: false,
    entries: [
      { id: 'yuehua_jian', kind: 'spell', price: 100 },
      { id: 'taiyin_shield', kind: 'spell', price: 120 },
      { id: 'taiyang_lie', kind: 'spell', price: 130 },
      // V2.7：月华元府太阴正脉功法（上琅一脉/太阴紫府篇）
      { id: 'gfa_taiyin_z1', kind: 'gongfa', price: 300, yuehua: 140, note: '垣下结璾道经·六品太阴（正脉）' },
      { id: 'gfa_taiyin_p1', kind: 'gongfa', price: 1080, realmReq: 8, yuehua: 450, note: '太阴吐纳练气诀·八品' },
      { id: 'gfa_taiyin_p2', kind: 'gongfa', price: 2050, realmReq: 8, yuehua: 800, note: '月华纪要秘旨·九品（正脉秘藏）' },
      { id: 'yuehua', kind: 'item', price: 200, realmReq: 7 },
      { id: 'taiyi', kind: 'item', price: 800, realmReq: 8 },
      { id: 'jinmie', kind: 'item', price: 240, realmReq: 8 },
      // V3.9（需求 4）：元府藏珍补入紫府段丹药（原只金篾果一味）
      { id: 'xunque_jingxin', kind: 'item', price: 145, realmReq: 8, note: '玄确经心药' },
      { id: 'shuixuan_daosan', kind: 'item', price: 175, realmReq: 8, note: '水悬道散' },
      { id: 'zishui_xianze', kind: 'item', price: 350, realmReq: 8, note: '紫水仙泽丸·紫府破境' },
      { id: 'ziming', kind: 'item', price: 415, realmReq: 8, note: '紫明丹·紫府上品破境丹' },
    ],
  },
  // ===== V3.19（T10）仙功司：仙功兑「道」（月华元府内，与元府藏珍并列）=====
  // ⚠ 条目正文集中在 `data/merit_exchange.ts MERIT_EXCHANGE`（UI 与门禁共用同一文案来源）
  xianggong_si: {
    id: 'xianggong_si', name: '仙功司', scene: 'yuehua_yuanfu',
    buyback: false,
    entries: MERIT_EXCHANGE.map(m => ({
      id: m.id, kind: 'merit' as const, price: 0, xiangong: m.xiangong, realmReq: m.realmReq, note: m.desc,
    })),
  },

  // ===== 纯一道·藏经堂（V3.3：太阴正脉功法渠道之三——李家曾借纯一接触太阴根本法） =====
  chundao: {
    id: 'chundao', name: '纯一道藏经堂', scene: 'chundao',
    buyback: false,
    entries: [
      { id: 'yuehua_jian', kind: 'spell', price: 100 },
      { id: 'taiyin_shield', kind: 'spell', price: 120 },
      // 太阴系列功法（筑基篇→仙基 / 紫府篇 / 五道神通功法）
      { id: 'gfa_taiyin_z1', kind: 'gongfa', price: 300, yuehua: 140, note: '垣下结璾道经·六品太阴→仙基「结璘章」' },
      { id: 'gfa_taiyin_z2', kind: 'gongfa', price: 160, note: '仪对影·五品太阴→仙基「仪对影」' },
      { id: 'gfa_taiyin_z3', kind: 'gongfa', price: 160, note: '月湖映秋诀·五品太阴→仙基「湖月秋」' },
      { id: 'gfa_taiyin_p1', kind: 'gongfa', price: 1080, realmReq: 8, yuehua: 450, note: '太阴吐纳练气诀·八品' },
      { id: 'gfa_taiyin_p2', kind: 'gongfa', price: 2050, realmReq: 8, yuehua: 800, note: '月华纪要秘旨·九品' },
      { id: 'gfa_taiyin_z4', kind: 'gongfa', price: 160, realmReq: 9, note: '诣太素引气经·五品太阴（第4道神通）' },
      { id: 'gfa_taiyin_z5', kind: 'gongfa', price: 85, realmReq: 9, note: '玄枢未名经·四品太阴（第5道）' },
      { id: 'yuehua', kind: 'item', price: 200, realmReq: 7 },
    ],
  },
};

/** 子场景动作名 → 商店ID（SceneView 接线用） */
export const ACTION_TO_SHOP: Record<string, string> = {
  '兑换功法': 'zhengyuan',
  '兑换丹药': 'danding',
  '学习术法': 'yanwu',
  '学习功法': 'chuangong',
  '观摩': 'chuangong',
  '解锁术法': 'zangjing',
  '购买丹方': 'danding',
  '使用丹炉': 'danding',
  '购买': 'fangshi',
  '出售': 'fangshi',
  '黑市情报': 'fangshi',
  '兑换': 'cangzhen',
  // V3.19（T10）：仙功司（仙功兑「道」：道途关系 / 求金法 / 鉴定 / 功法）
  '仙功司': 'xianggong_si',
  '求法': 'chundao',   // V3.3：纯一道藏经堂
};

export function getShop(id: string): Shop | undefined {
  return SHOPS[id];
}

/** 物品出售价（坊市收购，半价向下取整，最低1） */
export function sellPrice(itemId: string, basePrice?: number): number {
  const p = basePrice ?? 0;
  return Math.max(1, Math.floor(p * 0.5));
}
