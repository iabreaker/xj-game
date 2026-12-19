/**
 * scene_actions.ts — 场景动作数值系统（V2.2新建）
 * 数值rationale：
 *   基准：AP=1 → 期望产出≈6灵石等值（每日4AP→24灵石→年≈8,760灵石，配家族岁入/坊市sinks防通胀）
 *   风险梯度：采集（低风险低报）< 狩猎（中风险中报）< 探索（高风险高报）
 *   境界加成：每高1级成功率+5%（上限+30%）
 *   场景难度：本宅×1.0 / 山脚×1.2 / 深山×1.5（产出与战斗风险同步放大）
 */

export type ActionType = 'gather' | 'hunt' | 'explore' | 'fish' | 'collect';

export interface ActionReward {
  // V3.17（T7）新增 'canzi'（参紫破槛）；V3.19（T10）新增 'xiangong'（仙功）
  type: 'item' | 'lingshi' | 'yuehua' | 'xw' | 'daoxing' | 'reputation' | 'spell' | 'shentong' | 'canzi' | 'xiangong';
  id?: string;            // item/spell id；shentong时为 'seq'（次第传授）或 'random'（机缘）
  min: number;
  max: number;
  chance: number;         // 0-1
  desc: string;           // 反馈文案
}

export interface SceneAction {
  id: string;
  name: string;
  type: ActionType;
  apCost: number;
  successRate: number;     // 基础成功率 0-1
  combatChance: number;    // 遭遇战概率 0-1
  enemyId?: string;        // 遭遇战敌人
  rewards: ActionReward[];
  failText: string;        // 失败文案
  successText: string;     // 成功文案
  lingshiCost?: number;    // V2.5：灵石消耗（寻购类动作）
  /**
   * V3.17（T7）：本道限定——仅当玩家本道 === 此 dao 时该动作可用。
   * 用于「参悟升阳府」这类**必须在本道灵地**进行的动作（判断在消耗行动力之前，
   * 不合则明示原因，不静默失败）。
   */
  dao?: string;
  /**
   * V3.19（T10）：**材料消耗**（如祀妖需妖兽材料）。判定在扣除行动力之前，
   * 不足则明示缺什么（不静默失败）。与 `lingshiCost` 同为"先校验、后扣费"口径。
   */
  itemCost?: { id: string; count: number };
}

// 场景动作库
export const SCENE_ACTIONS: Record<string, SceneAction[]> = {
  // ===== 望月湖·李家本宅 =====
  'wangyue_home': [
    {
      id: 'gather_lake', name: '湖畔采集', type: 'gather', apCost: 1,
      successRate: 0.85, combatChance: 0,
      rewards: [
        { type: 'item', id: 'yueyushi', min: 1, max: 2, chance: 0.6, desc: '月玉石' },
        { type: 'item', id: 'luweijing', min: 2, max: 4, chance: 0.3, desc: '芦苇茎' },
      ],
      failText: '湖边水浅，一无所获。',
      successText: '沿湖畔采集灵材',
    },
    {
      id: 'fish_lake', name: '湖中垂钓', type: 'fish', apCost: 1,
      successRate: 0.7, combatChance: 0,
      rewards: [
        { type: 'item', id: 'qingweiyu', min: 1, max: 3, chance: 0.5, desc: '青尾鱼' },
        { type: 'item', id: 'hexie', min: 1, max: 2, chance: 0.3, desc: '河蟹' },
      ],
      failText: '空竿而归。',
      successText: '在眉尺河中垂钓',
    },
    {
      id: 'explore_reed', name: '芦苇荡探索', type: 'explore', apCost: 1,
      successRate: 0.5, combatChance: 0.1,
      rewards: [
        { type: 'yuehua', min: 5, max: 10, chance: 0.4, desc: '月华' },
        { type: 'lingshi', min: 3, max: 8, chance: 0.3, desc: '灵石' },
      ],
      failText: '芦苇荡中迷了路，只好折返。',
      successText: '在芦苇荡中探索',
    },
    {
      id: 'gather_backhill', name: '后山采药', type: 'gather', apCost: 1,
      successRate: 0.85, combatChance: 0.05,
      enemyId: 'snake_demon',
      rewards: [
        { type: 'item', id: 'sheyuanmu', min: 1, max: 2, chance: 0.4, desc: '蛇元木' },
        { type: 'item', id: 'baozhumu', min: 1, max: 1, chance: 0.3, desc: '宝珠木' },
        { type: 'item', id: 'yeguo', min: 2, max: 3, chance: 0.3, desc: '野果' },
      ],
      failText: '山林静谧，未寻得灵药。',
      successText: '深入后山密林采药',
    },
    {
      id: 'hunt_backhill', name: '后山狩猎', type: 'hunt', apCost: 1,
      successRate: 0.6, combatChance: 0.15,
      enemyId: 'snake_demon',
      rewards: [
        { type: 'lingshi', min: 3, max: 6, chance: 0.5, desc: '灵石（田鼠/野兔售卖）' },
        { type: 'item', id: 'shougu', min: 1, max: 2, chance: 0.3, desc: '兽骨' },
      ],
      failText: '猎物机警，空手而归。',
      successText: '持叉深入后山狩猎',
    },
    // V3.17（T7）：参紫仙槛破槛渠道——**本道灵地**参悟升阳府（软卡关，用户裁决）
    {
      id: 'canzi_wu', name: '参悟升阳府', type: 'collect', apCost: 1,
      successRate: 0.75, combatChance: 0, dao: 'taiyin',
      rewards: [{ type: 'canzi', min: 1, max: 1, chance: 1, desc: '参紫破槛' }],
      failText: '静坐一日，心神不宁，仙槛未动。',
      successText: '借望月湖月华参悟升阳府',
    },
  ],

  // ===== 大黎山·山脚古道 =====
  'dali_shan_foot': [
    {
      id: 'gather_foothill', name: '山脚采药', type: 'gather', apCost: 1,
      successRate: 0.8, combatChance: 0.08,
      enemyId: 'snake_demon',
      rewards: [
        { type: 'item', id: 'lingcao', min: 1, max: 3, chance: 0.5, desc: '低级灵草' },
        { type: 'item', id: 'shougu', min: 1, max: 2, chance: 0.3, desc: '兽骨' },
        { type: 'item', id: 'tiekuang', min: 1, max: 1, chance: 0.2, desc: '铁矿石' },
      ],
      failText: '山脚灵药已被采尽。',
      successText: '在大黎山脚采集灵药',
    },
    {
      id: 'hunt_foothill', name: '山脚狩猎', type: 'hunt', apCost: 1,
      successRate: 0.6, combatChance: 0.2,
      enemyId: 'tiger_demon',
      rewards: [
        { type: 'lingshi', min: 5, max: 10, chance: 0.5, desc: '灵石（山鸡/鹿售卖）' },
        { type: 'item', id: 'shougu', min: 2, max: 3, chance: 0.4, desc: '兽骨' },
        { type: 'item', id: 'shoupi', min: 1, max: 2, chance: 0.3, desc: '兽皮' },
      ],
      failText: '猎物踪迹难寻。',
      successText: '在山脚猎捕野兽',
    },
    {
      id: 'explore_foothill', name: '古道探索', type: 'explore', apCost: 1,
      successRate: 0.5, combatChance: 0.1,
      enemyId: 'bandit',
      rewards: [
        { type: 'lingshi', min: 8, max: 15, chance: 0.3, desc: '灵石袋' },
        { type: 'yuehua', min: 8, max: 15, chance: 0.3, desc: '月华' },
        { type: 'reputation', min: 2, max: 5, chance: 0.2, desc: '声望（救助路人）' },
      ],
      failText: '古道上行人稀少，无所获。',
      successText: '沿古黎道探索',
    },
  ],

  // ===== 大黎山·深山密林 =====
  'dali_shan_deep': [
    {
      id: 'gather_deep', name: '深山采药', type: 'gather', apCost: 2,
      successRate: 0.7, combatChance: 0.15,
      enemyId: 'snake_demon',
      rewards: [
        { type: 'item', id: 'gaojilingyao', min: 1, max: 2, chance: 0.4, desc: '高阶灵药' },
        { type: 'item', id: 'xiyoukuangshi', min: 1, max: 1, chance: 0.3, desc: '稀有矿石' },
        { type: 'item', id: 'yaoshoucailiao', min: 1, max: 2, chance: 0.3, desc: '妖兽材料' },
      ],
      failText: '深山凶险，不敢深入。',
      successText: '深入大黎山密林采药',
    },
    {
      id: 'hunt_deep', name: '深山狩猎', type: 'hunt', apCost: 2,
      successRate: 0.5, combatChance: 0.4,
      enemyId: 'tiger_demon',
      rewards: [
        { type: 'lingshi', min: 10, max: 20, chance: 0.5, desc: '灵石（妖兽材料售卖）' },
        { type: 'item', id: 'yaoshoucailiao', min: 2, max: 3, chance: 0.4, desc: '妖兽材料' },
        { type: 'xw', min: 3, max: 8, chance: 0.3, desc: '修为（实战磨砺）' },
      ],
      failText: '妖兽踪影全无。',
      successText: '在深山猎捕妖兽',
    },
    {
      id: 'explore_deep', name: '深山探索', type: 'explore', apCost: 2,
      successRate: 0.4, combatChance: 0.25,
      enemyId: 'tiger_demon',
      rewards: [
        { type: 'item', id: 'gufacanye', min: 1, max: 1, chance: 0.15, desc: '古法残页' },
        { type: 'item', id: 'xuanjian_frag', min: 1, max: 1, chance: 0.05, desc: '仙鉴碎片（罕见）' },
        { type: 'lingshi', min: 15, max: 25, chance: 0.3, desc: '灵石' },
        { type: 'yuehua', min: 10, max: 20, chance: 0.3, desc: '月华' },
      ],
      failText: '深山迷路，被迫折返。',
      successText: '深入大黎山腹地探索遗迹',
    },
    // V3.17（T7）：参紫破槛——本道灵地参悟（大黎山巅为太阳灵地）
    {
      id: 'canzi_wu', name: '参悟升阳府', type: 'collect', apCost: 1,
      successRate: 0.75, combatChance: 0, dao: 'taiyang',
      rewards: [{ type: 'canzi', min: 1, max: 1, chance: 1, desc: '参紫破槛' }],
      failText: '山风乱了气机，仙槛未动。',
      successText: '借山巅日精参悟升阳府',
    },
  ],

  // ===== 眉尺山洞府 =====
  'meichishan_dongfu': [
    {
      id: 'collect_dongfu', name: '洞府集灵', type: 'collect', apCost: 1,
      successRate: 0.9, combatChance: 0,
      rewards: [
        { type: 'yuehua', min: 8, max: 15, chance: 0.6, desc: '月华（洞府凝聚）' },
        { type: 'xw', min: 2, max: 5, chance: 0.4, desc: '修为（灵脉滋养）' },
      ],
      failText: '洞府灵脉今日沉寂。',
      successText: '在眉尺山洞府凝聚月华',
    },
    // V2.5：洞府遗蜕——神通功法投放渠道（总纲§7.1，机缘随机）
    {
      id: 'explore_yitui', name: '探索遗蜕', type: 'explore', apCost: 2,
      successRate: 0.45, combatChance: 0.1,
      enemyId: 'snake_demon',
      rewards: [
        { type: 'shentong', id: 'random', min: 1, max: 1, chance: 0.28, desc: '洞天遗蜕中的神通功法玉简（机缘）' },
        { type: 'item', id: 'gufacanye', min: 1, max: 2, chance: 0.2, desc: '古法残页' },
        { type: 'yuehua', min: 10, max: 20, chance: 0.3, desc: '月华' },
      ],
      failText: '洞府深处雾气弥漫，遗蜕难寻。',
      successText: '深入洞府探索前人遗蜕',
    },
    // V3.17（T7）：参紫破槛——本道灵地参悟（眉尺山洞府为太阴灵地）
    {
      id: 'canzi_wu', name: '参悟升阳府', type: 'collect', apCost: 1,
      successRate: 0.75, combatChance: 0, dao: 'taiyin',
      rewards: [{ type: 'canzi', min: 1, max: 1, chance: 1, desc: '参紫破槛' }],
      failText: '洞府灵脉沉寂，仙槛未动。',
      successText: '于旧洞府中静参升阳府',
    },
  ],

  // ===== 修越宗 =====
  'xiuyue_zong': [
    {
      id: 'explore_zong', name: '宗门探索', type: 'explore', apCost: 1,
      successRate: 0.6, combatChance: 0,
      rewards: [
        { type: 'yuehua', min: 5, max: 10, chance: 0.3, desc: '月华（宗门灵脉）' },
        { type: 'reputation', min: 3, max: 6, chance: 0.4, desc: '声望（同门交好）' },
        { type: 'lingshi', min: 5, max: 10, chance: 0.3, desc: '灵石（任务奖励）' },
      ],
      failText: '宗门内事务繁忙，无所获。',
      successText: '在修越宗内探索',
    },
    // V2.5：藏经阁研读——神通功法投放渠道（总纲§7.1，次第传授）
    {
      id: 'study_zangjing', name: '藏经阁研读', type: 'explore', apCost: 2,
      successRate: 0.6, combatChance: 0,
      rewards: [
        { type: 'shentong', id: 'seq', min: 1, max: 1, chance: 0.35, desc: '藏经阁神通功法玉简（依道统次第）' },
        { type: 'daoxing', min: 5, max: 15, chance: 0.5, desc: '道行（研读典籍）' },
        { type: 'reputation', min: 2, max: 4, chance: 0.3, desc: '声望（执事赏识）' },
      ],
      failText: '藏经阁典籍浩如烟海，今日所得有限。',
      successText: '在青池宗藏经阁研读神通典籍',
    },
  ],

  // ===== 月华元府 =====
  'yuehua_yuanfu': [
    {
      id: 'collect_yuanfu', name: '月华凝聚', type: 'collect', apCost: 1,
      successRate: 0.95, combatChance: 0,
      rewards: [
        { type: 'yuehua', min: 15, max: 25, chance: 0.8, desc: '月华（元府正脉）' },
        { type: 'xw', min: 5, max: 10, chance: 0.5, desc: '修为（太阴滋养）' },
      ],
      failText: '月华稀薄。',
      successText: '在月华元府凝聚太阴月华',
    },
    // V3.17（T7）：参紫破槛——月华元府（太阴灵地，原著「月华殿：太阴修炼+80%」）
    {
      id: 'canzi_wu', name: '参悟升阳府', type: 'collect', apCost: 1,
      successRate: 0.85, combatChance: 0, dao: 'taiyin',
      rewards: [{ type: 'canzi', min: 1, max: 1, chance: 1, desc: '参紫破槛' }],
      failText: '月华如常，仙槛未动。',
      successText: '借月华元府正脉参悟升阳府',
    },
    // V3.19（T10）：祀妖献祭——仙功的主要产出（原著：以妖兽献祭仙府换仙功）
    // 数值：耗妖兽材料×3，折 30~120 仙功（MVP 校准，登记 SUP-01；珍稀妖兽折算更高属后续细化）
    {
      id: 'si_yao', name: '祀妖献祭', type: 'collect', apCost: 1,
      successRate: 0.9, combatChance: 0,
      itemCost: { id: 'yaoshoucailiao', count: 3 },
      rewards: [{ type: 'xiangong', min: 30, max: 120, chance: 1, desc: '仙功（祀妖所获）' }],
      failText: '妖材料入炉未燃，祭祀不成，材料未动。',
      successText: '于祭坛之上以妖兽骨血祀妖',
    },
  ],

  // ===== 安黎县 =====
  'anli_county': [
    {
      id: 'explore_county', name: '县城探索', type: 'explore', apCost: 1,
      successRate: 0.6, combatChance: 0.05,
      enemyId: 'bandit',
      rewards: [
        { type: 'lingshi', min: 5, max: 12, chance: 0.3, desc: '灵石（拾取）' },
        { type: 'reputation', min: 2, max: 5, chance: 0.4, desc: '声望（路见不平）' },
        { type: 'yuehua', min: 3, max: 8, chance: 0.3, desc: '月华（路过修士）' },
      ],
      failText: '县城繁华，却无所获。',
      successText: '在安黎县城中探索',
    },
    // V2.5：坊市寻购——神通功法投放渠道（总纲§7.1，灵石sink）
    {
      id: 'buy_gongfa', name: '寻购神通玉简', type: 'explore', apCost: 1,
      successRate: 0.75, combatChance: 0, lingshiCost: 250,
      rewards: [
        { type: 'shentong', id: 'random', min: 1, max: 1, chance: 0.5, desc: '薛掌柜秘藏的神通功法玉简' },
        { type: 'item', id: 'gufacanye', min: 1, max: 1, chance: 0.25, desc: '古法残页（添头）' },
      ],
      failText: '薛掌柜今日无货，改日再来。',
      successText: '在坊市寻购神通玉简（-250灵石）',
    },
  ],

  // ===== 镗金门（V2.5新增：北方敌对势力，总纲§5.2） =====
  'tangjin_men': [
    {
      id: 'scout_tangjin', name: '叩边侦察', type: 'explore', apCost: 2,
      successRate: 0.45, combatChance: 0.3,
      enemyId: 'ji_xiushi',
      rewards: [
        { type: 'reputation', min: 5, max: 12, chance: 0.5, desc: '声望（刺探敌情）' },
        { type: 'lingshi', min: 15, max: 30, chance: 0.3, desc: '灵石（缴获）' },
        { type: 'shentong', id: 'random', min: 1, max: 1, chance: 0.08, desc: '汲家秘传神通玉简（罕见）' },
      ],
      failText: '镗金门戒备森严，无功而返。',
      successText: '在镗金门外围侦察汲家动向',
    },
  ],

  // ===== 万家（V2.5新增：友好势力，总纲§5.2） =====
  'wan_jia': [
    {
      id: 'trade_wanjia', name: '万家交易', type: 'explore', apCost: 1,
      successRate: 0.8, combatChance: 0,
      rewards: [
        { type: 'lingshi', min: 10, max: 20, chance: 0.6, desc: '灵石（互市所得）' },
        { type: 'item', id: 'gaojilingyao', min: 1, max: 2, chance: 0.3, desc: '高阶灵药（万家商路）' },
        { type: 'daoxing', min: 3, max: 8, chance: 0.4, desc: '道行（与万天仓论阵法）' },
      ],
      failText: '万家商队未至。',
      successText: '与万家互市交易',
    },
  ],

  // ===== 落霞山 =====
  'luoxia_shan': [
    {
      id: 'explore_luoxia', name: '禁区探索', type: 'explore', apCost: 3,
      successRate: 0.3, combatChance: 0.5,
      enemyId: 'luoxia_dizi',
      rewards: [
        { type: 'lingshi', min: 20, max: 40, chance: 0.4, desc: '灵石（战利品）' },
        { type: 'item', id: 'gufacanye', min: 1, max: 2, chance: 0.2, desc: '古法残页' },
        { type: 'item', id: 'xuanjian_frag', min: 1, max: 1, chance: 0.1, desc: '仙鉴碎片' },
      ],
      failText: '禁区魔气侵蚀，被迫撤退。',
      successText: '冒险潜入落霞山禁区探索',
    },
  ],

  // ===== V3.0：可探索秘境（原著洞天/遗迹——六阶法器与功法获取渠道） =====
  'qingsongguan': [
    {
      id: 'explore_qsg', name: '遗址探索', type: 'explore', apCost: 3,
      successRate: 0.35, combatChance: 0.3,
      enemyId: 'bandit',
      rewards: [
        { type: 'item', id: 'fq3_14', min: 1, max: 1, chance: 0.12, desc: '月白灵罩（古筑基法器·威48）' },
        { type: 'item', id: 'fq3_17', min: 1, max: 1, chance: 0.08, desc: '重明洞玄屏（古法器·威54）' },
        { type: 'item', id: 'fq3_18', min: 1, max: 1, chance: 0.06, desc: '见阳环（筑基法器·威55·镇族之器）' },
        { type: 'shentong', id: 'random', min: 1, max: 1, chance: 0.1, desc: '通真妙诀传承（上古神通）' },
        { type: 'yuehua', min: 30, max: 60, chance: 0.4, desc: '月华（洞天灵机）' },
      ],
      failText: '残殿蜃气幻象重重，只得退出。',
      successText: '深入青松观遗址探索',
    },
  ],
  'shenjing_dongtian': [
    {
      id: 'explore_sjdt', name: '洞天探索', type: 'explore', apCost: 3,
      successRate: 0.3, combatChance: 0.4,
      enemyId: 'tiger_demon',
      rewards: [
        { type: 'item', id: 'fq4_3', min: 1, max: 1, chance: 0.08, desc: '银白玄钟（灵胚·威62）' },
        { type: 'item', id: 'fq3_1', min: 1, max: 1, chance: 0.1, desc: '错香（古筑基储灵法器·威34）' },
        { type: 'item', id: 'fq3_15', min: 1, max: 1, chance: 0.07, desc: '寒廪剑（筑基法器·威52）' },
        { type: 'item', id: 'suiyuan', min: 1, max: 2, chance: 0.25, desc: '遂元丹' },
        { type: 'yuehua', min: 50, max: 100, chance: 0.4, desc: '月华（大能遗蜕灵机）' },
      ],
      failText: '蜃镜幻象化作心魔，险些迷失。',
      successText: '遁入蜃镜洞天探索',
    },
  ],
  'qingchi_gong': [
    {
      id: 'explore_qcg', name: '行宫求宝', type: 'explore', apCost: 4,
      successRate: 0.25, combatChance: 0.35,
      enemyId: 'zhang_yuanyu',
      rewards: [
        { type: 'item', id: 'fq6_1', min: 1, max: 1, chance: 0.04, desc: '辛酉渌泽印（灵宝·威138）' },
        { type: 'item', id: 'fq5_1', min: 1, max: 1, chance: 0.08, desc: '东命瓶（灵器·威84）' },
        { type: 'item', id: 'fq4_4', min: 1, max: 1, chance: 0.1, desc: '密泛剑形灵胚（威64）' },
        { type: 'item', id: 'ziming', min: 1, max: 2, chance: 0.2, desc: '紫明丹（紫府·260灵）' },
        { type: 'yuehua', min: 80, max: 160, chance: 0.4, desc: '月华（宝土灵机）' },
      ],
      failText: '行宫守卫察觉，仓皇退避。',
      successText: '潜入青池·须相行宫求宝',
    },
  ],
  'hunyi_mijing': [
    {
      id: 'explore_hymj', name: '仙壁参悟', type: 'explore', apCost: 5,
      successRate: 0.2, combatChance: 0.3,
      enemyId: 'yang_pan',
      rewards: [
        { type: 'daoxing', min: 30, max: 80, chance: 0.5, desc: '道行（参悟混一仙壁近千万字妙诀）' },
        { type: 'shentong', id: 'random', min: 1, max: 1, chance: 0.15, desc: '混一金丹妙诀感悟（神通）' },
        { type: 'item', id: 'fq6_9', min: 1, max: 1, chance: 0.05, desc: '玄书紫箓（顶级灵宝·威165）' },
        { type: 'yuehua', min: 150, max: 300, chance: 0.5, desc: '月华（仙壁灵机）' },
      ],
      failText: '近千万字仙诀如天书过眼，一无所悟。',
      successText: '于混一仙壁前参悟',
    },
  ],
};

// 获取场景可用动作
export function getSceneActions(sceneId: string): SceneAction[] {
  return SCENE_ACTIONS[sceneId] || [];
}

// 计算成功率（含境界加成）
export function calcSuccessRate(action: SceneAction, playerRealm: number): number {
  const realmBonus = Math.min(0.3, playerRealm * 0.05);  // 每级+5%，上限+30%
  return Math.min(0.95, action.successRate + realmBonus);
}

// 计算遭遇战概率（含境界减伤）
export function calcCombatChance(action: SceneAction, playerRealm: number): number {
  const realmReduction = Math.min(0.3, playerRealm * 0.05);
  return Math.max(0, action.combatChance - realmReduction);
}
