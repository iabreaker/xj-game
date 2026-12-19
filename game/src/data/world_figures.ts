/**
 * world_figures.ts — 天下人物图鉴（生成文件，勿手改）
 * 由 scripts/gen-world-figures.mjs 从 xjhumanTable/human/human.json 生成
 * 共 177 位：紫府级 136 · 金丹真君 39 · 道胎 2
 * 另有 14 条原著未具名记录（'?' 占位）未计入
 * 分级：紫府→紫府级；金丹/道胎→真君级（原著：紫府称真人，金丹称真君）
 */

export type FigureTier = 'zifu' | 'jindan' | 'daotai';

export interface WorldFigure {
  name: string;            // 姓名（含道号，如「李曦明 昭景真人」）
  tier: FigureTier;        // 分级
  tierCn: string;          // 分级中文（紫府级/真君级/道胎级）
  realmCn: string;         // 原著境界键（紫府/金丹/道胎）
  detail: string;          // 神通或境界描述
  note: string;            // 原著备注
  places: string[];        // 所属领地/势力（可能多处）
  regions: string[];       // 活动区域
}

export const WORLD_FIGURES: WorldFigure[] = [
  {
    name: '白子羽 邙松真人', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '三神通【都卫】', note: '南惆水 西天塬 东羽山 上进真人',
    places: ['白邙都仙道'], regions: ['徐国'],
  },
  {
    name: '毕成郢 南樽真人', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '单神通【? ?】', note: '你要不也炼个啥',
    places: ['衡祝道门'], regions: ['越国南部'],
  },
  {
    name: '毕衡星 衡星真人', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '? 神通【衡祝】', note: '炼丹师',
    places: ['衡祝道门'], regions: ['越国南部'],
  },
  {
    name: '参渌馥 碧馥山主', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '五神通【渌水】', note: '南疆',
    places: ['其他妖属'], regions: [],
  },
  {
    name: '曹惜 言茶渡真人', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '三神通【? ?】', note: '',
    places: ['九邱山'], regions: ['东海外海·孔雀海'],
  },
  {
    name: '陈王', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '? 神通【? ?】', note: '',
    places: ['北漠燕赵诸道'], regions: [],
  },
  {
    name: '陈玄礼', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '? 神通【? ?】', note: '陵峪门',
    places: ['越国诸道'], regions: [],
  },
  {
    name: '陈玄祥', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '? 神通【? ?】', note: '陵峪门',
    places: ['越国诸道'], regions: [],
  },
  {
    name: '陈胤 豫水真人', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '双神通【府水】', note: '豫阳陈氏',
    places: ['越国诸道'], regions: [],
  },
  {
    name: '成言真人', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '单神通【戌土】', note: '家里蹲 爱姐姐',
    places: ['长霄门'], regions: ['越国南'],
  },
  {
    name: '程久问 久问真人', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '? 神通【兑金?】', note: '中间派',
    places: ['万昱剑门'], regions: ['越国东北'],
  },
  {
    name: '程留行', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '? 神通【兑金?】', note: '',
    places: ['万昱剑门'], regions: ['越国东北'],
  },
  {
    name: '迟步梓 步梓真人', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '四神通【渌水】', note: '如重浊 洞泉声 清夕雨 丑葵藏【府水】 陆步梓',
    places: ['青池宗'], regions: ['越国'],
  },
  {
    name: '迟瑞', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '五神通【渌水】', note: '如重浊 洞泉声 清夕雨 求金失败',
    places: ['青池宗'], regions: ['越国'],
  },
  {
    name: '迟尉', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '五神通【渌水】', note: '如重浊 洞泉声 清夕雨 丑葵藏【角木】余养性 求金失败',
    places: ['青池宗'], regions: ['越国'],
  },
  {
    name: '持广真人', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '? 神通【? ?】', note: '',
    places: ['北漠燕赵诸道'], regions: [],
  },
  {
    name: '冲和真人', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '三神通【? ?】', note: '戊竹门',
    places: ['越国诸道'], regions: [],
  },
  {
    name: '崔? ? 阳崖真人', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '? 神通【阴阳】', note: '“太阳神” 西海',
    places: ['其他'], regions: [],
  },
  {
    name: '崔幕 东离真人', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '五神通【? ?】', note: '东离宗',
    places: ['越国诸道'], regions: [],
  },
  {
    name: '代王', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '四神通【? ?】', note: '盛乐拓跋',
    places: ['北漠燕赵诸道'], regions: [],
  },
  {
    name: '澹台灵铣 元道真人', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '五神通【? ?】', note: '',
    places: ['九邱山'], regions: ['东海外海·孔雀海'],
  },
  {
    name: '滇兴真人', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '? 神通【? ?】', note: '蓬莱·藻海宗',
    places: ['东海诸道'], regions: [],
  },
  {
    name: '定阳子', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '? 神通【上巫】', note: '漆泽·拜阳山',
    places: ['吴国诸道'], regions: [],
  },
  {
    name: '东方合云', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '? 神通【? ?】', note: '灵修 螭属之云',
    places: ['东海蛟宫'], regions: ['东海'],
  },
  {
    name: '东方烈云 备海龙王', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '五神通【? ?】', note: '白龙桃之主',
    places: ['东海蛟宫'], regions: ['东海'],
  },
  {
    name: '东方游', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '五神通【合水】', note: '求金失败',
    places: ['东海蛟宫'], regions: ['东海'],
  },
  {
    name: '东方长穆 修海龙王', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '? 神通【? ?】', note: '北嘉之子',
    places: ['东海蛟宫'], regions: ['东海'],
  },
  {
    name: '东火真人', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '五神通【? ?】', note: '东离宗',
    places: ['越国诸道'], regions: [],
  },
  {
    name: '东岭王 衔蝉真人', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '? 神通【寒炁】', note: '南疆·沙黄国',
    places: ['其他妖属'], regions: [],
  },
  {
    name: '堵水妖王', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '? 神通【? ?】', note: '',
    places: ['其他妖属'], regions: [],
  },
  {
    name: '端木奎', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '五神通【上巫】', note: '饮民血 地巫祝 勿查我 槐荫鬼【艮土】恳赴山 巫山',
    places: ['越国诸道'], regions: [],
  },
  {
    name: '碓海龙王', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '四神通【寒炁】', note: '黑龙桃',
    places: ['东海蛟宫'], regions: ['东海'],
  },
  {
    name: '复勋 大婆娑王', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '前期【瑞炁】', note: '好功策 西婆国',
    places: ['婆罗埵 诸妖国妖洞'], regions: [],
  },
  {
    name: '高(是楼)方景', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '单神通【真火】', note: '景渤高氏',
    places: ['北漠燕赵诸道'], regions: [],
  },
  {
    name: '高(是楼)服 渤烈王', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '三神通【真火】', note: '景渤高氏',
    places: ['北漠燕赵诸道'], regions: [],
  },
  {
    name: '官雪真人', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '? 神通【? ?】', note: '鸿雪门',
    places: ['越国诸道'], regions: [],
  },
  {
    name: '广篌真人', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '? 神通【府水】', note: '',
    places: ['纯一道'], regions: ['分蒯海'],
  },
  {
    name: '赫连? ?', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '? 神通【? ?】', note: '铁弗国',
    places: ['北漠燕赵诸道'], regions: [],
  },
  {
    name: '赫连无疆 铁弗王', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '三神通【煞炁】', note: '不空劫 千百身 罗刹海 铁弗国',
    places: ['北漠燕赵诸道'], regions: [],
  },
  {
    name: '赫连兀猛', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '前期【煞炁】', note: '千百身 铁弗国',
    places: ['北漠燕赵诸道'], regions: [],
  },
  {
    name: '衡离真人', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '三神通【离火】', note: '炼器师',
    places: ['衡祝道门'], regions: ['越国南部'],
  },
  {
    name: '翃岩真人', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '? 神通【? ?】', note: '吴国倪氏',
    places: ['吴国诸道'], regions: [],
  },
  {
    name: '祸阳', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '单神通【离火】', note: '朱罗国',
    places: ['婆罗埵 诸妖国妖洞'], regions: [],
  },
  {
    name: '祸阳之父', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '五神通【真火】', note: '求金失败 朱罗国',
    places: ['婆罗埵 诸妖国妖洞'], regions: [],
  },
  {
    name: '祸阳之兄', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '? 神通【真火】', note: '',
    places: ['婆罗埵 诸妖国妖洞'], regions: [],
  },
  {
    name: '江伯清', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '【上巫】', note: '紫金道→巫箓道→求金→剩一缕金性→亡',
    places: ['越国诸道'], regions: [],
  },
  {
    name: '解逡真人', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '五神通【太阴】', note: '湖月秋 求金失败',
    places: ['纯一道'], regions: ['分蒯海'],
  },
  {
    name: '津海龙王', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '? 神通【? ?】', note: '',
    places: ['东海蛟宫'], regions: ['东海'],
  },
  {
    name: '阚清昼 紫深真人', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '五神通【紫炁】', note: '绕东山 最有希望的一集',
    places: ['紫烟门'], regions: ['越国中部'],
  },
  {
    name: '阚絮雨 紫霈真人', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '五神通【紫炁】', note: '绕东山 最纯情的一集',
    places: ['紫烟门'], regions: ['越国中部'],
  },
  {
    name: '阚紫玉 文清真人', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '单神通【紫炁】', note: '最年轻的一集',
    places: ['紫烟门'], regions: ['越国中部'],
  },
  {
    name: '孔婷云', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '单神通【艮土】', note: '恳赴山 CPU高速运转中',
    places: ['玄岳门'], regions: ['越国北'],
  },
  {
    name: '孔燕谿 长奚真人', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '单神通【艮土】', note: '恳赴山 后手奚 经典土德……',
    places: ['玄岳门'], regions: ['越国北'],
  },
  {
    name: '况雨真人', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '? 神通【? 水】', note: '再说一遍我不姓陈',
    places: ['越国诸道'], regions: [],
  },
  {
    name: '李江群 洞骅真人', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '五神通【太阴】', note: '湖月秋仪对影 致敬——玄鉴天团团长',
    places: ['月华元府'], regions: ['越国'],
  },
  {
    name: '李陵剑仙', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '? 神通【? ?】', note: '漆泽',
    places: ['吴国诸道'], regions: [],
  },
  {
    name: '李袂 凌袂真人', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '三神通【兑金?】', note: '入世派',
    places: ['万昱剑门'], regions: ['越国东北'],
  },
  {
    name: '李清虹 列海龙王', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '单神通【霄雷】', note: '灵修 龙属之雷',
    places: ['东海蛟宫'], regions: ['东海'],
  },
  {
    name: '李曦明 昭景真人', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '单神通【阳明】', note: '谒天门 著名寻宝人',
    places: ['望月李氏'], regions: ['越国北部'],
  },
  {
    name: '李悬', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '? 神通【阴阳】', note: '魏李',
    places: ['北方仙朝'], regions: ['魏→齐→梁→赵燕'],
  },
  {
    name: '李勋全', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '? 神通【阴阳】', note: '魏太子',
    places: ['北方仙朝'], regions: ['魏→齐→梁→赵燕'],
  },
  {
    name: '李周巍 明煌真人', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '单神通【阳明】', note: '谒天门 著名锐评人',
    places: ['望月李氏'], regions: ['越国北部'],
  },
  {
    name: '林见祈 奎祈真人', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '三神通【并鸺】', note: '狐逐狸魍鬼阴',
    places: ['大鸺葵观'], regions: ['越国东部'],
  },
  {
    name: '林渭 后绵真人', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '单神通【并鸺】', note: '',
    places: ['大鸺葵观'], regions: ['越国东部'],
  },
  {
    name: '刘? ? 竺生真人', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '双神通【玉真】', note: '沙黄国',
    places: ['南疆诸道'], regions: [],
  },
  {
    name: '刘长迭 远变真人', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '单神通【库金】', note: '帑梁钺 齐库抱锁 进境难觅',
    places: ['南疆诸道'], regions: [],
  },
  {
    name: '娄行真人', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '四神通【并鸺】', note: '剑仙',
    places: ['大鸺葵观'], regions: ['越国东部'],
  },
  {
    name: '吕稗', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '五神通【艮土】', note: '工具背景板',
    places: ['通玄宫'], regions: ['蜀地'],
  },
  {
    name: '罗真人', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '双神通【集木】', note: '为何我不配拥有道号？',
    places: ['南疆诸道'], regions: [],
  },
  {
    name: '苗杜山', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '? 神通【玄雷?】', note: '玄雷魔修 南海·听雷岛',
    places: ['其他'], regions: [],
  },
  {
    name: '明赞真人', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '? 神通【阳明】', note: '崇州崔氏',
    places: ['东海诸道'], regions: [],
  },
  {
    name: '慕容得常', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '? 神通【? ?】', note: '燕王',
    places: ['北方仙朝'], regions: ['魏→齐→梁→赵燕'],
  },
  {
    name: '慕容颜', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '双神通【北水】', note: '侯元晟 燕国·慕容氏',
    places: ['北漠燕赵诸道'], regions: [],
  },
  {
    name: '年? ? 洞台真人', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '', note: '',
    places: ['修越宗'], regions: ['徐越'],
  },
  {
    name: '宁迢宵 元素真人', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '单神通【渌水】', note: '洞泉声 不敢恨',
    places: ['青池宗'], regions: ['越国'],
  },
  {
    name: '宁婉 秋湖真人', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '单神通【寒炁】', note: '入清听 玉足！',
    places: ['青池宗'], regions: ['越国'],
  },
  {
    name: '宁闻月', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '? 神通【太阴】', note: '湖月秋 难道我第一章就出场了？',
    places: ['青池宗'], regions: ['越国'],
  },
  {
    name: '濮羽真人', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '? 神通【? ?】', note: '蓬莱·藻海宗',
    places: ['东海诸道'], regions: [],
  },
  {
    name: '戚览堰', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '', note: '',
    places: ['观化天楼道 与 治玄榭'], regions: ['稷中·赵国'],
  },
  {
    name: '齐? ? 素免真人', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '单神通【宝土】', note: '藏纳宫 经典土德单神通垫底真人',
    places: ['玄妙观'], regions: ['徐国'],
  },
  {
    name: '其安真人', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '三神通【离火】', note: '绛迁的紫府经验包',
    places: ['其他'], regions: [],
  },
  {
    name: '青衍妖王', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '? 神通【青宣】', note: '上岩神 大食',
    places: ['婆罗埵 诸妖国妖洞'], regions: [],
  },
  {
    name: '青谕遣 听府妖王', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '三神通【听醒】', note: '听醒辰',
    places: ['大黎山'], regions: ['越国中部'],
  },
  {
    name: '庆济方', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '三神通【? ?】', note: '',
    places: ['长怀山'], regions: ['吴国'],
  },
  {
    name: '庆棠因', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '五神通【? ?】', note: '求金失败, 疑似转世',
    places: ['长怀山'], regions: ['吴国'],
  },
  {
    name: '瞿? ? 玄怡真人', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '? 神通【? ?】', note: '静怡山',
    places: ['东海诸道'], regions: [],
  },
  {
    name: '缺琉真人', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '? 神通【? ?】', note: '盒饭真香匿了',
    places: ['越国诸道'], regions: [],
  },
  {
    name: '善柏真人', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '三神通【角木】', note: '',
    places: ['徐国诸道'], regions: [],
  },
  {
    name: '上元真君 (紫府时期)', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '五神通【玉真】', note: '白玉盘 青玉崖 问道锦 玉中人 道合真 剑仙',
    places: ['修越宗'], regions: ['徐越'],
  },
  {
    name: '是楼威', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '? 神通【? ?】', note: '景渤高氏',
    places: ['北漠燕赵诸道'], regions: [],
  },
  {
    name: '是楼营阔', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '三神通【真火】', note: '景渤高氏',
    places: ['北漠燕赵诸道'], regions: [],
  },
  {
    name: '司伯休 元修真人', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '五神通【正木】', note: '木成方 背南行 位从专 见查语【集木】隼就栖 既从专位 求问何为',
    places: ['青池宗'], regions: ['越国'],
  },
  {
    name: '司徒霍', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '? 神通【庚金】', note: '徐国·镗金门',
    places: ['徐国诸道'], regions: [],
  },
  {
    name: '司徒镗', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '? 神通【庚金】', note: '徐国·镗金门',
    places: ['徐国诸道'], regions: [],
  },
  {
    name: '司徒鹜', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '三神通【庚金】', note: '徐国·镗金门',
    places: ['徐国诸道'], regions: [],
  },
  {
    name: '隋观真人', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '五神通【渌水】', note: '如重浊 洞泉声 清夕雨 丑葵藏 洗劫露 不似人',
    places: ['青池宗'], regions: ['越国'],
  },
  {
    name: '拓跋赐', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '三神通【邃炁】', note: '盛乐拓跋',
    places: ['北漠燕赵诸道'], regions: [],
  },
  {
    name: '拓渡妖王', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '单神通【煞炁】', note: '南海·嗣海',
    places: ['其他妖属'], regions: [],
  },
  {
    name: '檀云真人', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '? 神通【并火】', note: '鼠鼠的主人不见了',
    places: ['赤礁岛'], regions: ['越东+近海'],
  },
  {
    name: '唐元乌 元乌真人', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '三神通【? 金】', note: '三元！',
    places: ['青池宗'], regions: ['越国'],
  },
  {
    name: '天霍真人', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '前期【? ?】', note: '',
    places: ['金羽宗'], regions: ['吴越'],
  },
  {
    name: '天炯真人', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '? 神通【? ?】', note: '神秘的天团成员',
    places: ['越国诸道'], regions: [],
  },
  {
    name: '天炔真人', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '前期【? ?】', note: '',
    places: ['金羽宗'], regions: ['吴越'],
  },
  {
    name: '天宛真人', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '四神通【寒炁】', note: '入清听 开局转世赤礁面见天宛',
    places: ['赤礁岛'], regions: ['越东+近海'],
  },
  {
    name: '屠龙蹇 钧寒真人', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '单神通【牡火】', note: '牡煞火 屠钧门',
    places: ['越国诸道'], regions: [],
  },
  {
    name: '王景略 颜原真人', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '五神通【齐金?】', note: '我是中王',
    places: ['颜华王氏'], regions: ['赵国·颜华郡'],
  },
  {
    name: '王寻', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '? 神通【? ?】', note: '养青冥 我是小王',
    places: ['颜华王氏'], regions: ['赵国·颜华郡'],
  },
  {
    name: '危好 虹鸾之子', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '? 神通【虹火】', note: '',
    places: ['太室山·同心樗'], regions: [],
  },
  {
    name: '卫悬因', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '四神通【厥阴】', note: '大赵国师',
    places: ['观化天楼道 与 治玄榭'], regions: ['稷中·赵国'],
  },
  {
    name: '邬神通', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '? 神通【并火】', note: '我修并火的',
    places: ['赤礁岛'], regions: ['越东+近海'],
  },
  {
    name: '湘淳道姑', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '三神通【北水】', note: '长流山',
    places: ['东海诸道'], regions: [],
  },
  {
    name: '萧初庭 初庭真人', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '? 神通【坎水】', note: '溪上翁 据岭中 长云暗 黎夏萧氏',
    places: ['越国诸道'], regions: [],
  },
  {
    name: '萧锦州 衔忧真人', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '单神通【坎水】', note: '浩瀚海 陵峪门 黎夏萧氏',
    places: ['越国诸道'], regions: [],
  },
  {
    name: '玄角宝德松 天角真人', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '五神通【角木】', note: '先睡一觉派',
    places: ['万昱剑门'], regions: ['越国东北'],
  },
  {
    name: '薛殃', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '五神通【虹霞】', note: '长霞雾',
    places: ['落霞山'], regions: [],
  },
  {
    name: '延黔真人', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '单神通【阴阳】', note: '天下明 最想细说的一集',
    places: ['紫烟门'], regions: ['越国中部'],
  },
  {
    name: '颜见霄 长霄真人', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '四神通【? ?】', note: '太阳? 润了',
    places: ['长霄门'], regions: ['越国南'],
  },
  {
    name: '衍确真人', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '? 神通【衡祝】', note: '殷阳虎 炼丹师',
    places: ['衡祝道门'], regions: ['越国南部'],
  },
  {
    name: '燕渡水 临易真人', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '单神通【? ?】', note: '西帝海·全景仙门',
    places: ['东海诸道'], regions: [],
  },
  {
    name: '杨天衙 官玄真人', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '? 神通【? 土】', note: '隋观？你不准用隋字！',
    places: ['青池宗'], regions: ['越国'],
  },
  {
    name: '姚贯夷', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '', note: '',
    places: ['落霞山'], regions: [],
  },
  {
    name: '移君妖王', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '? 神通【? ?】', note: '边燕山→大黎山',
    places: ['大黎山'], regions: ['越国中部'],
  },
  {
    name: '易珠袖 汀兰真人', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '单神通【紫炁】', note: '最可爱的一集',
    places: ['紫烟门'], regions: ['越国中部'],
  },
  {
    name: '玉鸣真人', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '? 神通【? 雷】', note: '江北沈氏 雷道虽然不显，却还有谢家和北寰宗——894',
    places: ['北宫三雷及承续'], regions: ['三雷一道，上承北宫，分属兜玄'],
  },
  {
    name: '郁常 澈鸿真人', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '单神通【太阴】', note: '',
    places: ['纯一道'], regions: ['分蒯海'],
  },
  {
    name: '郁灵雕 扶玹真人', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '三神通【太阴】', note: '湖月秋',
    places: ['纯一道'], regions: ['分蒯海'],
  },
  {
    name: '堉孚剑仙', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '单神通【太阳】', note: '解羽地·北府剑道',
    places: ['北海诸道'], regions: [],
  },
  {
    name: '元径真人', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '? 神通【? ?】', note: '最想吐血的一集',
    places: ['紫烟门'], regions: ['越国中部'],
  },
  {
    name: '元商真人', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '五神通【太阴】', note: '湖月秋',
    places: ['纯一道'], regions: ['分蒯海'],
  },
  {
    name: '阅览老祖', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '? 神通【并鸺】', note: '',
    places: ['大鸺葵观'], regions: ['越国东部'],
  },
  {
    name: '张秋水 秋水真人', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '五神通【全丹】', note: '泥铅华 秘白汞 候神殊',
    places: ['金羽宗'], regions: ['吴越'],
  },
  {
    name: '张天元 天元真人', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '? 神通【? 金】', note: '簇庵的生 静谧的死',
    places: ['金羽宗'], regions: ['吴越'],
  },
  {
    name: '张允 常昀真人', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '单神通【庚金】', note: '假面真人',
    places: ['称昀门'], regions: ['徐国'],
  },
  {
    name: '朱宫真人', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '单神通【戊土】', note: '受抚顶 经典土德单神通垫底真人',
    places: ['沐券门'], regions: ['越国北'],
  },
  {
    name: '朱鸟妖属', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '? 神通【? ?】', note: '百鸾国',
    places: ['婆罗埵 诸妖国妖洞'], regions: [],
  },
  {
    name: '烛魁', tier: 'zifu', tierCn: '紫府级', realmCn: '紫府',
    detail: '? 神通【? ?】', note: '',
    places: ['北漠燕赵诸道'], regions: [],
  },
  {
    name: '北曜娘娘', tier: 'jindan', tierCn: '真君级', realmCn: '金丹',
    detail: '【少阳】', note: '北溟殿',
    places: ['北海诸道'], regions: [],
  },
  {
    name: '参堰子', tier: 'jindan', tierCn: '真君级', realmCn: '金丹',
    detail: '【青堰神岳伏元性】【青宣】', note: '堰羊寺宫',
    places: ['暂未归类'], regions: ['道胎->堰羊寺宫->雷云寺'],
  },
  {
    name: '崔? ?', tier: 'jindan', tierCn: '真君级', realmCn: '金丹',
    detail: '【? ?】', note: '',
    places: ['北方仙朝'], regions: ['魏→齐→梁→赵燕'],
  },
  {
    name: '崔彦 上曜真君', tier: 'jindan', tierCn: '真君级', realmCn: '金丹',
    detail: '【阴阳】上曜余位', note: '昭元仙府',
    places: ['北方仙朝'], regions: ['魏→齐→梁→赵燕'],
  },
  {
    name: '道金真君', tier: 'jindan', tierCn: '真君级', realmCn: '金丹',
    detail: '【道金】果位', note: '三金之首 我是大王',
    places: ['颜华王氏'], regions: ['赵国·颜华郡'],
  },
  {
    name: '杜青 太青真君', tier: 'jindan', tierCn: '真君级', realmCn: '金丹',
    detail: '前期', note: '【渌水】果位【渌水午元符语性】',
    places: ['青池宗'], regions: ['越国'],
  },
  {
    name: '兑金真君', tier: 'jindan', tierCn: '真君级', realmCn: '金丹',
    detail: '', note: '死于少阳魔君',
    places: ['青松观'], regions: ['越国东部'],
  },
  {
    name: '凤麟', tier: 'jindan', tierCn: '真君级', realmCn: '金丹',
    detail: '【弱水】', note: '(府水古称) 拓跋玄郯杀龙斩凤',
    places: ['其他妖属'], regions: [],
  },
  {
    name: '府水真君', tier: 'jindan', tierCn: '真君级', realmCn: '金丹',
    detail: '【府水】', note: '西海',
    places: ['其他'], regions: [],
  },
  {
    name: '父戚延', tier: 'jindan', tierCn: '真君级', realmCn: '金丹',
    detail: '【身夔】果位', note: '赵昭武帝',
    places: ['北方仙朝'], regions: ['魏→齐→梁→赵燕'],
  },
  {
    name: '虹鸾', tier: 'jindan', tierCn: '真君级', realmCn: '金丹',
    detail: '【虹火】果位', note: '鸾雀掌火 虹火为尊',
    places: ['太室山·同心樗'], regions: [],
  },
  {
    name: '火德真君', tier: 'jindan', tierCn: '真君级', realmCn: '金丹',
    detail: '', note: '记载不详',
    places: ['青松观'], regions: ['越国东部'],
  },
  {
    name: '雷云寺开派祖师', tier: 'jindan', tierCn: '真君级', realmCn: '金丹',
    detail: '', note: '堰羊寺宫 雷云寺',
    places: ['暂未归类'], regions: ['道胎->堰羊寺宫->雷云寺'],
  },
  {
    name: '李? ?', tier: 'jindan', tierCn: '真君级', realmCn: '金丹',
    detail: '【? ?】', note: '魏元帝',
    places: ['北方仙朝'], regions: ['魏→齐→梁→赵燕'],
  },
  {
    name: '李乾元 御世帝君', tier: 'jindan', tierCn: '真君级', realmCn: '金丹',
    detail: '金丹巅峰【明华煌阳御交性】【阴阳】果位', note: '魏太祖',
    places: ['北方仙朝'], regions: ['魏→齐→梁→赵燕'],
  },
  {
    name: '妙道化生真君', tier: 'jindan', tierCn: '真君级', realmCn: '金丹',
    detail: '【北水】果位', note: '世脐',
    places: ['东海诸道'], regions: [],
  },
  {
    name: '慕容解', tier: 'jindan', tierCn: '真君级', realmCn: '金丹',
    detail: '', note: '燕宣帝',
    places: ['北方仙朝'], regions: ['魏→齐→梁→赵燕'],
  },
  {
    name: '庆长怀 太益真君', tier: 'jindan', tierCn: '真君级', realmCn: '金丹',
    detail: '金丹后期', note: '',
    places: ['长怀山'], regions: ['吴国'],
  },
  {
    name: '上元真君', tier: 'jindan', tierCn: '真君级', realmCn: '金丹',
    detail: '前期', note: '【玉真】果位【玉真六九合虚性】 杜青道友不必等了',
    places: ['合真道'], regions: ['北海'],
  },
  {
    name: '石苌 (乞冀叹罗)', tier: 'jindan', tierCn: '真君级', realmCn: '金丹',
    detail: '【晞炁】', note: '齐高祖',
    places: ['北方仙朝'], regions: ['魏→齐→梁→赵燕'],
  },
  {
    name: '拓跋玄郯 天成真君', tier: 'jindan', tierCn: '真君级', realmCn: '金丹',
    detail: '【天成邃炁密玄性】【邃炁】', note: '梁武帝',
    places: ['北方仙朝'], regions: ['魏→齐→梁→赵燕'],
  },
  {
    name: '太栩真君', tier: 'jindan', tierCn: '真君级', realmCn: '金丹',
    detail: '【紫炁】果位', note: '【天修紫炁仙元性】',
    places: ['紫烟门'], regions: ['越国中部'],
  },
  {
    name: '太昱真君', tier: 'jindan', tierCn: '真君级', realmCn: '金丹',
    detail: '【兑金?】', note: '',
    places: ['万昱剑门'], regions: ['越国东北'],
  },
  {
    name: '太越真君', tier: 'jindan', tierCn: '真君级', realmCn: '金丹',
    detail: '中期', note: '【修越】果位',
    places: ['修越宗'], regions: ['徐越'],
  },
  {
    name: '太祝真君', tier: 'jindan', tierCn: '真君级', realmCn: '金丹',
    detail: '【衡祝】果位', note: '',
    places: ['衡祝道门'], regions: ['越国南部'],
  },
  {
    name: '天武真君', tier: 'jindan', tierCn: '真君级', realmCn: '金丹',
    detail: '【真炁】果位【天武真炁神煞性】', note: '宁国',
    places: ['徐国诸道'], regions: [],
  },
  {
    name: '天一真君', tier: 'jindan', tierCn: '真君级', realmCn: '金丹',
    detail: '【北水】果位', note: '紫府别来碰瓷会死的',
    places: ['东海诸道'], regions: [],
  },
  {
    name: '听鸣尊者', tier: 'jindan', tierCn: '真君级', realmCn: '金丹',
    detail: '【玄雷】听鸣余位', note: '残电落于金 雷云寺',
    places: ['暂未归类'], regions: ['道胎->堰羊寺宫->雷云寺'],
  },
  {
    name: '西晏魔君', tier: 'jindan', tierCn: '真君级', realmCn: '金丹',
    detail: '【少阳】', note: '西晏胜白晏真君 西/右少阳',
    places: ['胜白道/象雄国'], regions: ['大西塬全境'],
  },
  {
    name: '晞阳龙君', tier: 'jindan', tierCn: '真君级', realmCn: '金丹',
    detail: '【少阳】', note: '三位少阳之一',
    places: ['东海蛟宫'], regions: ['东海'],
  },
  {
    name: '须相真君', tier: 'jindan', tierCn: '真君级', realmCn: '金丹',
    detail: '【宝土】果位', note: '',
    places: ['通玄宫'], regions: ['蜀地'],
  },
  {
    name: '杨金新 幽阴司判', tier: 'jindan', tierCn: '真君级', realmCn: '金丹',
    detail: '', note: '',
    places: ['阴司'], regions: [],
  },
  {
    name: '张元禹 太元真君', tier: 'jindan', tierCn: '真君级', realmCn: '金丹',
    detail: '前期【兑金】果位【金一太元上青性】', note: '金曰从革',
    places: ['金羽宗'], regions: ['吴越'],
  },
  {
    name: '真螭第?子·? ? 龙君', tier: 'jindan', tierCn: '真君级', realmCn: '金丹',
    detail: '【渌/合水】', note: '不明状态',
    places: ['东海蛟宫'], regions: ['东海'],
  },
  {
    name: '真螭第?子·北嘉龙君', tier: 'jindan', tierCn: '真君级', realmCn: '金丹',
    detail: '金丹后期【合水】果位', note: '欲求【真龙】',
    places: ['东海蛟宫'], regions: ['东海'],
  },
  {
    name: '真螭第八子', tier: 'jindan', tierCn: '真君级', realmCn: '金丹',
    detail: '【渌水】', note: '弑母罪亡于朱渌海',
    places: ['东海蛟宫'], regions: ['东海'],
  },
  {
    name: '真螭第七子·东方填业', tier: 'jindan', tierCn: '真君级', realmCn: '金丹',
    detail: '【合水】', note: '拓跋玄郯杀龙斩凤',
    places: ['东海蛟宫'], regions: ['东海'],
  },
  {
    name: '真螭第四子', tier: 'jindan', tierCn: '真君级', realmCn: '金丹',
    detail: '【合水】', note: '受雷而亡水降雷升',
    places: ['东海蛟宫'], regions: ['东海'],
  },
  {
    name: '重明殿六子', tier: 'jindan', tierCn: '真君级', realmCn: '金丹',
    detail: '', note: '太越 太益 太祝 太昱 太相 太青',
    places: ['青松观'], regions: ['越国东部'],
  },
  {
    name: '剡离 少阳魔君', tier: 'daotai', tierCn: '道胎级', realmCn: '道胎',
    detail: '【少阳】果位', note: '三分少阳',
    places: ['紫台玄榭宗'], regions: [],
  },
  {
    name: '真螭', tier: 'daotai', tierCn: '道胎级', realmCn: '道胎',
    detail: '道胎巅峰【合水】果位【渌水】果位', note: '渌解合水',
    places: ['东海蛟宫'], regions: ['东海'],
  },
];

/** 图鉴分级 → 计数（紫府级 / 真君级） */
export const FIGURE_COUNTS = {
  zifu: 136, jindan: 39, daotai: 2,
  total: 177, anonymous: 14,
};

/** 按分级取人物 */
export function figuresByTier(tier: FigureTier): WorldFigure[] {
  return WORLD_FIGURES.filter(f => f.tier === tier);
}

/** 真君级 = 金丹 + 道胎（合计数） */
export function junFigures(): WorldFigure[] {
  return WORLD_FIGURES.filter(f => f.tier === 'jindan' || f.tier === 'daotai');
}

/** 模糊搜索（姓名/道号/领地/区域/神通） */
export function searchFigures(kw: string): WorldFigure[] {
  const q = kw.trim();
  if (!q) return WORLD_FIGURES;
  return WORLD_FIGURES.filter(f =>
    f.name.includes(q) || f.detail.includes(q) || f.note.includes(q) ||
    f.places.some(p => p.includes(q)) || f.regions.some(r => r.includes(q)));
}
