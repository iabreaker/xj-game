/**
 * scenes.ts — 场景定义
 * 来源：原著地理设定
 */

export type SceneType = 'home' | 'wild' | 'sect' | 'town' | 'danger' | 'special';

export interface Scene {
  id: string;
  name: string;
  type: SceneType;
  desc: string;
  realmReq: number;          // 进入所需最低境界
  actionCost: number;        // 进入消耗行动力
  daoBonus?: {               // 修炼加成
    dao: string;
    bonus: number;
    time?: 'day' | 'night' | 'fullmoon';
    desc: string;
  };
  subScenes?: SubScene[];
  exits: string[];           // 可前往的场景ID
  hasCombat?: boolean;       // 是否会触发战斗
  hasGather?: boolean;       // 是否可采集
  /**
   * V3.20（T9）：场景意象标签（**取自 `dao_imagery.ts IMAGERY_TAGS` 的封闭词表**）。
   * 原著「玉庭山有松有雪，意象甚合」——突破/求金选址看意象是否与本道相合。
   * ⚠ 只认**显式数据**：不得据 desc 文案反推意象（铁律 12 同精神）。
   */
  imagery?: string[];
}

export interface SubScene {
  id: string;
  name: string;
  desc: string;
  actions: string[];         // 可执行动作
}

export const SCENES: Scene[] = [
  {
    id: 'wangyue_home',
    name: '望月湖 · 李家本宅',
    type: 'home',
    desc: '波光粼粼的弯月型湖泊旁，李家宅院坐落。鸥鹭栖息，芦苇摇曳。祠堂密室中供奉着青灰铜镜——玄鉴。',
    realmReq: 0, actionCost: 0,
    imagery: ['水泽', '月华', '灵田'],
    daoBonus: { dao: 'taiyin', bonus: 0.5, time: 'night', desc: '月夜望月湖畔：太阴修炼+50%' },
    subScenes: [
      // V3.22（P0-③）：「对玄鉴说话」为彩蛋 e_bainiao 的 speak 步骤提供唯一触发源
      // V3.30：子场景 id 全局唯一（原为 'citang'，与萧氏/陈氏祠堂重名 ⇒ 任务串台）
      { id: 'citang_wangyue', name: '祠堂密室', desc: '月光汇聚之地，玄鉴供奉于此。', actions: ['请法', '修复裂痕', '凝聚符种', '对玄鉴说话'] },
      { id: 'zhengyuan', name: '族长正院', desc: '李家当权者居所，家族决策之地。', actions: ['领取任务', '兑换功法', '兑换丹药'] },
      { id: 'yanwu', name: '演武场', desc: '石砖铺地，石锁整齐，修士切磋之处。', actions: ['切磋', '学习术法'] },
      { id: 'baiyi', name: '百艺坊', desc: '炼丹炉、炼器台所在。', actions: ['炼丹', '炼器', '修复法器'] },
      { id: 'hupan', name: '望月湖畔', desc: '波光粼粼，鸥鹭栖息。', actions: ['采集', '修炼', '钓鱼'] },
      { id: 'huzhong', name: '湖中洲', desc: '禁断大阵遗址，李家新宅。', actions: ['探索', '触发阵法'] },
      { id: 'houshan', name: '后山密林', desc: '大黎山余脉，灵药与妖兽出没。', actions: ['采药', '狩猎', '偶遇'] },
      { id: 'luweidang', name: '芦苇荡', desc: '眉尺河边绵延芦苇。', actions: ['隐匿', '追踪', '发现路径'] },
    ],
    exits: ['dali_shan_foot', 'anli_county'],
  },
  {
    id: 'dali_shan_foot',
    name: '大黎山 · 山脚古道',
    type: 'wild',
    desc: '古黎道入口，越国通往北方的咽喉。山脚散修搭棚，行商往来。',
    realmReq: 1, actionCost: 1,
    imagery: ['山林', '山巅'],
    // V3.30：补齐回程边（此前单向，地图页可绕但 SideBar「可前往」不可逆）
    exits: ['wangyue_home', 'dali_shan_deep', 'xiuyue_zong', 'anli_county', 'tangjin_men',
      'hengzhu_dao', 'wanyu_jianmen', 'xuanyue_men'],
    hasCombat: true, hasGather: true,
  },
  {
    id: 'dali_shan_deep',
    name: '大黎山 · 深山密林',
    type: 'danger',
    desc: '凶险难测，妖兽横行。仙人斗法遗物散落各处。',
    // V3.30：① realmReq 3→1 —— `3` 不在合法境界层 [0,1,7,8,9,10,11,12,13,14] 内，
    //          原值让 UI 显示「胎息」而判定等价练气（门槛与显示不一致）；
    //          「深山密林」应高于「山脚古道」，取最低合法层之上的一档。
    //        ② 补齐四座秘境/遗址的**入边**（此前它们只有出边、无路可进 ⇒ 完全不可达）
    realmReq: 1, actionCost: 2,
    imagery: ['山林', '山巅', '杀气', '雷'],
    daoBonus: { dao: 'taiyang', bonus: 0.3, time: 'day', desc: '山巅日出：太阳修炼+30%' },
    exits: ['dali_shan_foot', 'meichishan_dongfu', 'qingsongguan', 'shenjing_dongtian',
      'dalishan_yaodong', 'hunyi_mijing'],
    hasCombat: true, hasGather: true,
  },
  {
    id: 'meichishan_dongfu',
    name: '眉尺山洞府',
    type: 'special',
    desc: '李家最早探索的遗迹，改造为闭关密室。',
    realmReq: 1, actionCost: 1,
    imagery: ['洞天', '月华', '石土'],
    exits: ['dali_shan_deep'],
    daoBonus: { dao: 'taiyin', bonus: 0.2, time: 'night', desc: '洞府月华：太阴+20%' },
  },
  {
    id: 'xiuyue_zong',
    name: '青池宗',
    type: 'sect',
    desc: '渌水道统，李家治下宗门。巍峨牌坊临青池而立，青穗峰云雾缭绕，峰主司元白坐镇于此。',
    realmReq: 1, actionCost: 2,
    imagery: ['水泽', '竹', '山林'],
    // V3.30：补 qingchi_gong 的入边（须相行宫在该宗后山方向，此前只有出边）
    exits: ['dali_shan_foot', 'yuehua_yuanfu', 'qingchi_gong'],
    subScenes: [
      { id: 'shanmen', name: '山门', desc: '巍峨牌坊，弟子守卫。', actions: ['拜师入门', '访客登记'] },
      { id: 'qingsui', name: '青穗峰', desc: '峰主司元白居所，雨雾炼诀之地。', actions: ['拜师', '请教师尊', '领取宗门任务'] },
      { id: 'waichu', name: '外门弟子居', desc: '简朴洞府。', actions: ['领取任务', '交流'] },
      { id: 'chuangong', name: '传功殿', desc: '功法玉简陈列。', actions: ['学习功法', '观摩'] },
      { id: 'danding', name: '丹鼎阁', desc: '宗门炼丹处。', actions: ['使用丹炉', '购买丹方'] },
      { id: 'zangjing', name: '藏经阁', desc: '宗门典籍。', actions: ['研读', '解锁术法'] },
      { id: 'zongzhu', name: '宗主殿', desc: '宗门决策之地。', actions: ['核心任务', '宗门决策'] },
      { id: 'shilian', name: '试炼场', desc: '弟子比武。', actions: ['排位赛', '切磋'] },
    ],
  },
  {
    id: 'yuehua_yuanfu',
    name: '月华元府',
    type: 'sect',
    desc: '太阴月华汇聚之地，太阴道统正脉。',
    realmReq: 8, actionCost: 3,
    imagery: ['月华', '洞天', '水泽'],
    daoBonus: { dao: 'taiyin', bonus: 0.8, desc: '月华殿：太阴修炼+80%' },
    exits: ['xiuyue_zong'],
    subScenes: [
      { id: 'yuehua_dian', name: '月华殿', desc: '太阴月华汇聚之地。', actions: ['修炼', '月华灌顶', '参悟升阳府'] },
      { id: 'fuzhong_dian', name: '符种殿', desc: '玄珠符种修炼之处。', actions: ['凝聚符种', '修复裂痕'] },
      { id: 'cangzhen', name: '元府藏珍', desc: '太阴道统法宝/功法。', actions: ['兑换', '仙功司'] },
      { id: 'shengyang', name: '升阳阁', desc: '胎息五轮六轮修炼处。', actions: ['加速修炼', '祀妖'] },
    ],
  },
  {
    id: 'anli_county',
    name: '安黎县',
    type: 'town',
    desc: '越国安黎县，修士与凡人交汇之地。县衙、坊市、客栈俱全。',
    realmReq: 0, actionCost: 2,
    imagery: ['城池', '灵田'],
    // V3.30：安黎县是中部枢纽，补齐十余处「有去无回」势力的回程边
    // （此前它们只能单向进县，SideBar「可前往」不可逆，属体验断点）
    //  另新增 luoxia_shan（落霞山·终局决战地）与 xiaoshi_bu（萧氏坞堡）入边 —— 二者此前完全不可达
    exits: ['wangyue_home', 'dali_shan_foot', 'wan_jia',
      'luoxia_shan', 'xiaoshi_bu', 'chijiao_dao', 'ziyan_men',
      'hengzhu_dao', 'wanyu_jianmen', 'xuanyue_men',
      'yuyang_chenshi', 'sima_shi', 'chundao'],
    subScenes: [
      { id: 'xianya', name: '县衙', desc: '官府所在。', actions: ['了解朝廷动向', '魏朝情报'] },
      { id: 'fangshi', name: '坊市', desc: '修士交易市场。', actions: ['购买', '出售', '黑市情报'] },
      { id: 'kezhan', name: '客栈', desc: '行人歇脚。', actions: ['休息', '听闻传闻', '结交'] },
      { id: 'tiejiang', name: '铁匠铺', desc: '凡人锻器。', actions: ['修理凡器', '定制兵器'] },
    ],
  },

  // ===== V2.5 新增：镗金门（北方敌对，汲家，总纲§5.2） =====
  {
    id: 'tangjin_men',
    name: '镗金门',
    type: 'danger',
    desc: '越国以北，镗金门山门。汲家治所，金气冲霄，与青池宗摩擦不断。凡李家修士，皆须谨慎。',
    realmReq: 7, actionCost: 3,
    imagery: ['金铁', '火', '杀气'],
    hasCombat: true,
    exits: ['dali_shan_foot'],
  },

  // ===== V2.5 新增：万家（友好势力，万天仓，总纲§5.2） =====
  {
    id: 'wan_jia',
    name: '万家坞堡',
    type: 'town',
    desc: '安黎县外万家坞堡，万天仓治所。万家以阵法传家，与李家交好，常遣商队互市。',
    realmReq: 0, actionCost: 1,
    imagery: ['城池', '石土'],
    exits: ['anli_county'],
  },
  {
    id: 'luoxia_shan',
    name: '落霞山',
    type: 'danger',
    desc: '最终宿敌。落霞仙人十九次转世，仙旨诛李氏三脉。虹霞宫、戊土大阵所在。',
    realmReq: 9, actionCost: 5,
    imagery: ['云霞', '杀气', '山巅'],
    // V3.30：此前 exits 为空且未挂地图 sceneId ⇒ **完全不可达**（终局决战地玩家永远到不了）。
    // 现经安黎县入山（realmReq=9 已构成门槛）。
    // ⚠ 遗留：本场景在 quests.ts 中仍**零引用** —— 即"到得了但没理由去"，
    //    终局剧情线缺口已登记进 agent-tasks.md，属内容任务，不在本次优化范围。
    exits: ['anli_county'],
    subScenes: [
      { id: 'qinjing', name: '山脚禁区', desc: '落霞山外围。', actions: ['侦察', '潜入', '遭遇'] },
      { id: 'hongxia_gong', name: '虹霞宫', desc: '落霞仙人所在。', actions: ['决战'] },
      { id: 'wutu_zhen', name: '戊土大阵', desc: '护山大阵。', actions: ['破阵', '被困'] },
    ],
  },

  // ===== V3.1 新增：五势力出身场景（需求4.2，原著地点） =====
  {
    id: 'chijiao_dao',
    name: '赤礁岛',
    type: 'sect',
    desc: '南海赤礁岛，寒炁/并火一脉。岛礁灵产富足，然与望月李家有明方天石之仇（李曦峻被害之由）。',
    realmReq: 0, actionCost: 1,
    imagery: ['海', '火', '杀气'],
    exits: ['anli_county'],
    subScenes: [
      { id: 'haijiao', name: '海礁', desc: '礁石嶙峋，并火寒炁相激。', actions: ['采集', '修炼'] },
      { id: 'daozhu', name: '岛主殿', desc: '岛主居所。', actions: ['拜见岛主', '领取任务'] },
      { id: 'danfang', name: '礁岩丹房', desc: '寒炁炼丹处。', actions: ['使用丹炉', '购买丹方'] },
    ],
  },
  {
    id: 'ziyan_men',
    name: '紫烟门',
    type: 'sect',
    desc: '紫烟门，紫炁道统（紫气东来·修内重德·善百艺）。与望月李家交好，阵师汀兰常为李家布阵。',
    realmReq: 0, actionCost: 1,
    imagery: ['云霞', '山巅', '竹'],
    exits: ['anli_county'],
    subScenes: [
      { id: 'ziqi_feng', name: '紫气峰', desc: '紫气东来，山门巍峨。', actions: ['修炼', '论道'] },
      { id: 'zhenge', name: '阵阁', desc: '阵法传承之地。', actions: ['研习阵法', '领取任务'] },
      { id: 'zhangmen_ziyan', name: '掌门殿', desc: '紫烟门主事处。', actions: ['拜见掌门', '核心任务'] },
    ],
  },
  {
    id: 'xiaoshi_bu',
    name: '萧氏坞堡',
    type: 'town',
    desc: '衔忧萧氏坞堡，坎水·炼丹世家。萧初庭求金遭神雷玄音鼓所伤，坎水果位空悬，然炼丹底蕴犹厚。',
    realmReq: 0, actionCost: 1,
    imagery: ['城池', '水泽'],
    exits: ['anli_county'],
    subScenes: [
      { id: 'danlu', name: '丹炉院', desc: '萧家丹炉常燃。', actions: ['使用丹炉', '购买丹方'] },
      { id: 'citang_xiaoshi', name: '萧氏祠堂', desc: '炼丹世家祭祖处。', actions: ['祭祖', '请法'] },
      { id: 'zhangyuan', name: '掌院', desc: '萧氏族长议事处。', actions: ['拜见族长', '领取任务'] },
    ],
  },

  // ===== V3.0 新增：可探索秘境（原著洞天/遗迹，势力与法器获取渠道） =====
  {
    id: 'qingsongguan',
    name: '青松观遗址',
    type: 'danger',
    desc: '金一道统废弃洞天（青玄天遗脉）。重明殿不语钟蒙尘，三鼓壁内含【通真妙诀】等上古道统传承。古法器偶现于断壁之间。',
    realmReq: 8, actionCost: 4,
    imagery: ['松木', '冰雪', '庙祝'],
    hasCombat: true,
    exits: ['dali_shan_deep'],
    subScenes: [
      { id: 'chongming_dian', name: '重明殿', desc: '法宝不语钟所在，可大时如山，小时如铃。', actions: ['探索'] },
      { id: 'sangu_bi', name: '三鼓壁', desc: '上古道统传承刻壁，通真妙诀沉眠其中。', actions: ['探索', '研读'] },
    ],
  },
  {
    id: 'shenjing_dongtian',
    name: '蜃镜洞天',
    type: 'danger',
    desc: '古修洞天，蜃气化镜幻象丛生。月白灵罩等古筑基法器出土之地，深处有大能遗蜕。',
    realmReq: 9, actionCost: 4,
    imagery: ['洞天', '云霞', '石土'],
    hasCombat: true,
    exits: ['dali_shan_deep'],
  },
  {
    id: 'qingchi_gong',
    name: '青池·须相行宫',
    type: 'danger',
    desc: '妙繁天须相仙人行宫投影，坐镇宝土正果。以宝土受藏之土为根基，饮妙藏资布亦藏于此。',
    realmReq: 10, actionCost: 5,
    imagery: ['水泽', '竹', '符箓'],
    hasCombat: true,
    exits: ['xiuyue_zong'],
  },
  {
    id: 'hunyi_mijing',
    name: '混一秘境',
    type: 'danger',
    desc: '混一仙壁所在——记载仙道求化混一金丹无上妙诀，近千万字。混一仙壁非法宝能比，兴许称作仙器。',
    realmReq: 11, actionCost: 5,
    imagery: ['洞天', '云霞', '杀气'],
    hasCombat: true,
    // V3.30：此前 exits 为空且未挂地图 ⇒ 完全不可达。现经大黎山深处入秘境。
    exits: ['dali_shan_deep'],
  },

  // ===== V3.3 新增：南方势力场景（中部区域·越国核心，地图链接可达） =====
  {
    id: 'hengzhu_dao',
    name: '衡祝道',
    type: 'sect',
    desc: '衡祝道山门，祝术祭祀之道，量灾衡祸。道主太祝坐镇，与金羽宗不合，宗门上下戒备。',
    realmReq: 7, actionCost: 2,
    imagery: ['庙祝', '火', '山巅'],
    exits: ['anli_county', 'dali_shan_foot'],
    subScenes: [
      { id: 'zhuji_tan', name: '祝祭坛', desc: '衡祝一脉量灾衡祸之所。', actions: ['修炼', '观礼'] },
      { id: 'daozhu_dian', name: '道主殿', desc: '太祝道主居所。', actions: ['拜见道主', '领取任务'] },
    ],
  },
  {
    id: 'wanyu_jianmen',
    name: '万昱剑门',
    type: 'sect',
    desc: '剑门山门，剑气冲霄。李尺泾曾入此门，李家剑意录于剑书，与望月李氏颇有渊源。',
    realmReq: 7, actionCost: 2,
    imagery: ['金铁', '山巅', '竹'],
    exits: ['anli_county', 'dali_shan_foot'],
    subScenes: [
      { id: 'jianping', name: '剑坪', desc: '弟子练剑之地。', actions: ['修炼', '观剑'] },
      { id: 'jianlu', name: '剑庐', desc: '藏剑之庐，剑意录于其中。', actions: ['研读', '拜见剑主'] },
    ],
  },
  {
    id: 'xuanyue_men',
    name: '玄岳门',
    type: 'sect',
    desc: '玄岳门山门，土德一脉。掌门长奚真人与李家联姻，寿尽托付，门风与望月李氏亲厚。',
    realmReq: 7, actionCost: 2,
    imagery: ['山巅', '冰雪', '星空', '石土'],
    exits: ['anli_county', 'dali_shan_foot'],
    subScenes: [
      { id: 'tude_dian', name: '土德殿', desc: '土德正脉传承之地。', actions: ['修炼', '论道'] },
      { id: 'zhangmen_xuanyue', name: '掌门院', desc: '长奚真人居所。', actions: ['拜见掌门', '领取任务'] },
    ],
  },
  {
    id: 'dalishan_yaodong',
    name: '大黎山 · 妖洞',
    type: 'danger',
    desc: '大黎山妖洞，紫府狐妖与四神通妖王盘踞之所。妖气森森，寻常修士不敢轻入。',
    realmReq: 8, actionCost: 3,
    imagery: ['杀气', '洞天', '山林'],
    hasCombat: true, hasGather: true,
    exits: ['dali_shan_deep'],
  },
  {
    id: 'yuyang_chenshi',
    name: '豫阳陈氏',
    type: 'town',
    desc: '豫阳陈氏坞堡，低调的紫府仙族。门庭不显而底蕴深厚，与各方势力若即若离。',
    realmReq: 7, actionCost: 1,
    imagery: ['城池', '灵田'],
    exits: ['anli_county'],
    subScenes: [
      { id: 'citang_yuyang', name: '陈氏祠堂', desc: '豫阳陈氏祭祖处。', actions: ['祭祖', '请法'] },
      { id: 'zhengting_yuyang', name: '正厅', desc: '陈氏族中议事处。', actions: ['拜见族长', '领取任务'] },
    ],
  },
  {
    id: 'sima_shi',
    name: '司马氏',
    type: 'town',
    desc: '司马氏坞堡。司马元礼入长霄门，与李家有联姻之谊，往来频繁。',
    realmReq: 7, actionCost: 1,
    imagery: ['城池', '灵田'],
    exits: ['anli_county'],
    subScenes: [
      { id: 'zhengting_sima', name: '司马正厅', desc: '族中议事处。', actions: ['拜见族长', '领取任务'] },
    ],
  },

  // ===== V3.3 新增：海外势力场景（东部海域·东海诸岛，地图链接可达） =====
  {
    id: 'chundao',
    name: '纯一道',
    type: 'sect',
    desc: '海外纯一道，太阴正脉。掌教解逡真人五神通太阴，湖月秋求金失败而隐。李家曾借纯一接触太阴根本法。',
    realmReq: 7, actionCost: 3,
    imagery: ['云霞', '庙祝'],
    daoBonus: { dao: 'taiyin', bonus: 0.5, time: 'night', desc: '纯一道月华：太阴修炼+50%' },
    exits: ['jingyi_shan', 'liubo_caochi', 'anli_county'],
    subScenes: [
      { id: 'chundao_dian', name: '纯一殿', desc: '太阴根本法结璘章传承之地。', actions: ['修炼', '拜见掌教'] },
      { id: 'chundao_zang', name: '藏经堂', desc: '太阴一脉功法陈列。', actions: ['求法'] },
    ],
  },
  {
    id: 'jingyi_shan',
    name: '静怡山',
    type: 'sect',
    desc: '海外静怡山，玄岳长奚交好之地。嫡系子弟拜于其门下，山水清幽，与世无争。',
    realmReq: 7, actionCost: 2,
    imagery: ['山林', '月华'],
    exits: ['chundao', 'yuhang_dao'],
    subScenes: [
      { id: 'shanjing', name: '山静院', desc: '静修之地。', actions: ['修炼', '论道'] },
    ],
  },
  {
    id: 'liubo_caochi',
    name: '流波岛 · 曹池',
    type: 'town',
    desc: '东海流波岛，曹池一脉所据。海岛灵产往来，四方修士云集。',
    realmReq: 7, actionCost: 2,
    imagery: ['海', '水泽'],
    exits: ['chundao', 'yuhang_dao', 'beiming_dian'],
    subScenes: [
      { id: 'haigang', name: '海港', desc: '舟楫往来之处。', actions: ['打听', '采集'] },
    ],
  },
  {
    id: 'yuhang_dao',
    name: '余杭岛 · 李氏',
    type: 'town',
    desc: '东海余杭岛，李家海外一脉。虽远隔重洋，仍与望月本家书信相通、血脉相系。',
    realmReq: 7, actionCost: 2,
    imagery: ['海', '灵田'],
    exits: ['jingyi_shan', 'liubo_caochi', 'beiming_dian'],
    subScenes: [
      { id: 'zhengting_yuhang', name: '余杭正厅', desc: '海外李氏议事处。', actions: ['拜见族老', '领取任务'] },
    ],
  },
  {
    id: 'beiming_dian',
    name: '北溟殿',
    type: 'danger',
    desc: '北溟殿，北曜娘娘坐镇。极北苦寒，殿宇幽深，非练气有成的修士难以前往。',
    realmReq: 8, actionCost: 3,
    imagery: ['海', '冰雪', '杀气'],
    hasCombat: true,
    exits: ['liubo_caochi', 'yuhang_dao', 'taixuan_haisi'],
  },
  {
    id: 'taixuan_haisi',
    name: '太玄海寺',
    type: 'sect',
    desc: '海外太玄海寺，白象镇寺。梵音袅袅，释修清净之地，与中土仙门不相往来。',
    realmReq: 7, actionCost: 2,
    imagery: ['海', '庙祝'],
    exits: ['beiming_dian', 'nanshun_luoge'],
    subScenes: [
      { id: 'fodian', name: '佛殿', desc: '白象护法，梵音不绝。', actions: ['听经', '修炼'] },
    ],
  },
  {
    id: 'nanshun_luoge',
    name: '南顺罗阁',
    type: 'sect',
    desc: '南洋南顺罗阁，远在朱罗海之南。异域道统，与中土功法迥异。',
    realmReq: 8, actionCost: 3,
    imagery: ['城池', '山林'],
    exits: ['taixuan_haisi'],
    subScenes: [
      { id: 'luoge_dian', name: '罗阁殿', desc: '南洋道统传承之地。', actions: ['修炼', '论道'] },
    ],
  },
];

export function getScene(id: string): Scene | undefined {
  return SCENES.find(s => s.id === id);
}

export function canEnter(sceneId: string, playerRealm: number): boolean {
  const s = getScene(sceneId);
  if (!s) return false;
  return playerRealm >= s.realmReq;
}

/**
 * 旧档子场景 id 归一化（V3.30）
 *
 * 【为什么需要】
 * V3.30 之前子场景 id **不是全局唯一**：`'citang'` 同时存在于望月本宅 / 萧氏坞堡 / 豫阳陈氏，
 * 而 `world.enterSubScene()` 只把裸 subId 交给任务钩子（`notifyQuest('enter_scene', subId)`），
 * 于是**走到任意一座同名祠堂都能满足 `target:'citang'` 的任务步骤**——
 * 玩家在地图可达的豫阳陈氏进「陈氏祠堂」，主线「前往祠堂密室」当场判完成（玄鉴并不在那儿）。
 * 修法是**子场景 id 全局唯一化**（`citang_wangyue` / `citang_xiaoshi` / …）。
 *
 * 【为什么必须归一化】
 * `world.currentSubScene` **会入档**（见 `engine/snapshot.ts` 的 world 段）。
 * 旧档里可能仍是裸 id，若不归一化，读档后 `scene.subScenes.find(...)` 找不到 ⇒ 子场景静默丢失。
 *
 * 【口径】
 * 裸 id 属于哪个场景是**确定的**（见下表），故按「当前场景 + 裸 id」精确还原；
 * 还原不到时**安全落回 null**（退化为「无子场景」，玩家仍在主场景），**不抛错**（旧档不能崩）。
 */
const LEGACY_SUBSCENE_ALIAS: Record<string, Record<string, string>> = {
  wangyue_home: { citang: 'citang_wangyue' },
  xiaoshi_bu: { citang: 'citang_xiaoshi' },
  yuyang_chenshi: { citang: 'citang_yuyang', zhengting: 'zhengting_yuyang' },
  ziyan_men: { zhangmen: 'zhangmen_ziyan' },
  xuanyue_men: { zhangmen: 'zhangmen_xuanyue' },
  sima_shi: { zhengting: 'zhengting_sima' },
  yuhang_dao: { zhengting: 'zhengting_yuhang' },
};

export function normalizeSubSceneId(subId: string | null | undefined, sceneId: string): string | null {
  if (!subId) return null;
  const subs = getScene(sceneId)?.subScenes || [];
  if (subs.some(s => s.id === subId)) return subId;            // 已是新 id（或本就唯一）⇒ 原样保留
  const mapped = LEGACY_SUBSCENE_ALIAS[sceneId]?.[subId];
  if (mapped && subs.some(s => s.id === mapped)) return mapped; // 旧裸 id ⇒ 按所属场景还原
  return null;                                                  // 归属不明 ⇒ 安全落回「无子场景」
}
