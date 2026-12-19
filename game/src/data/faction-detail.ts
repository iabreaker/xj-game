/**
 * faction-detail.ts — 势力详设（V3.1，需求4.5）
 * 来源：xjhumanTable/shili/shili.json（青玄/通玄/兜玄势力图谱）
 *      + human/human.json（势力人物·紫府·功法法宝）
 * 补充 factions.ts 缺失的：势力类型（宗门/家族）、传承人（掌门/族长）、势力功法、NPC关系树
 */

export type FactionKind = 'sect' | 'family' | 'special';

export interface FactionLeader {
  name: string;          // 传承人姓名
  title: string;         // 称号（掌门/族长/正果主/真君…）
  realm: string;         // 境界
  note?: string;         // 备注
}

export interface FactionRelation {
  target: string;        // 关联方名称
  kind: '师徒' | '仇敌' | '道侣' | '同盟' | '宿敌';
  note?: string;
}

export interface FactionDetail {
  name: string;          // 匹配 factions.ts 的 name
  type: FactionKind;
  leader: FactionLeader;
  gongfa?: string[];     // 势力功法/法宝（原著）
  relations?: FactionRelation[];  // 关系树
}

/**
 * 核心势力详设（原著权威：shili.json/human.json）
 * 未列出的势力由名称规则推断类型（见 faction.ts typeOfFaction）
 */
export const FACTION_DETAILS: FactionDetail[] = [
  {
    name: '望月湖·李家', type: 'family',
    leader: { name: '李木田', title: '族长', realm: '胎息', note: '八世，越兵战法传家' },
    gongfa: ['太阴吐纳养轮经', '青元养轮法', '上琅养轮法'],
    relations: [
      { target: '青池宗', kind: '宿敌', note: '先为血食压迫，后司元礼掌权转同盟' },
      { target: '落霞山', kind: '仇敌', note: '仙旨诛李氏三脉' },
      { target: '玄岳门', kind: '同盟', note: '联姻之盟' },
      { target: '紫烟门', kind: '同盟', note: '汀兰为李家布阵' },
    ],
  },
  {
    name: '青池宗', type: 'sect',
    leader: { name: '迟尉', title: '掌门真人', realm: '紫府', note: '渌水；后司元礼掌权' },
    gongfa: ['元清御雨诀', '洞泉澈灵诀'],
    relations: [
      { target: '望月湖·李家', kind: '宿敌', note: '迟尉视李家为血食' },
      { target: '镗金门', kind: '仇敌', note: '北方摩擦' },
    ],
  },
  {
    name: '金羽宗', type: 'sect',
    leader: { name: '张元禹', title: '掌门·太元真君', realm: '金丹', note: '掌仙器尊执上青宫' },
    gongfa: ['金一太元上青性', '九门观', '历数心沙'],
    relations: [
      { target: '阳瞝', kind: '仇敌' },
      { target: '衡祝道', kind: '仇敌', note: '两宗不合' },
    ],
  },
  {
    name: '落霞山', type: 'sect',
    leader: { name: '薛畋', title: '虹霞正果主', realm: '道胎', note: '空证虹霞，兼执戊土一闰' },
    gongfa: ['长霞雾', '兔晞束麟索', '岁庚辰'],
    relations: [
      { target: '望月湖·李家', kind: '宿敌', note: '反复转世十九次，仙旨诛李氏三脉' },
    ],
  },
  {
    name: '纯一道', type: 'sect',
    leader: { name: '解逡真人', title: '掌教', realm: '紫府', note: '五神通太阴，湖月秋求金失败' },
    relations: [{ target: '望月湖·李家', kind: '同盟', note: '李家借纯一接触太阴' }],
  },
  {
    name: '紫烟门', type: 'sect',
    leader: { name: '汀兰', title: '阵师', realm: '筑基', note: '紫炁一脉' },
    relations: [{ target: '望月湖·李家', kind: '同盟', note: '关系密切，为李家布阵' }],
  },
  {
    name: '修越宗', type: 'sect',
    leader: { name: '太越真君', title: '掌门', realm: '金丹', note: '占执孛果位，山门紧闭' },
  },
  {
    name: '衡祝道', type: 'sect',
    leader: { name: '太祝', title: '道主', realm: '紫府', note: '衡祝一脉' },
    relations: [{ target: '金羽宗', kind: '仇敌', note: '与金羽不合' }],
  },
  {
    name: '大鸺葵观', type: 'sect',
    leader: { name: '阅览老祖', title: '观主', realm: '紫府', note: '并鸺' },
    gongfa: ['大合奎铜剑'],
    relations: [{ target: '望月湖·李家', kind: '同盟', note: '奎祈助李曦明' }],
  },
  {
    name: '萧初庭·衔忧萧氏', type: 'family',
    leader: { name: '萧初庭', title: '族长', realm: '紫府', note: '坎水；炼丹起家，后为重要盟友' },
    relations: [{ target: '望月湖·李家', kind: '同盟', note: '先敌后友' }],
  },
  {
    name: '玄岳门', type: 'sect',
    leader: { name: '长奚真人', title: '掌门', realm: '紫府', note: '土德；寿尽托付李家' },
    relations: [{ target: '望月湖·李家', kind: '同盟', note: '联姻之盟' }],
  },
  {
    name: '长霄门', type: 'sect',
    leader: { name: '长霄真人', title: '掌门', realm: '紫府', note: '兜玄遗脉，多次追杀李曦明' },
    relations: [{ target: '望月湖·李家', kind: '仇敌', note: '追杀李曦明至东海' }],
  },
  {
    name: '阴司', type: 'special',
    leader: { name: '杨判', title: '判官', realm: '金丹', note: '下仪，持九罗得性布镇压人间' },
    relations: [{ target: '望月湖·李家', kind: '宿敌', note: '帝与神之仇' }],
  },
  {
    name: '龙属·东海蛟宫', type: 'special',
    leader: { name: '真螭龙君', title: '龙君', realm: '真君羽士', note: '合水一脉' },
    relations: [{ target: '望月湖·李家', kind: '宿敌', note: '表面交好实则利用，化血海之局' }],
  },
  {
    name: '北释·七相', type: 'special',
    leader: { name: '摩诃', title: '七相', realm: '法相', note: '贯穿始终，九世摩诃近法相' },
    relations: [{ target: '望月湖·李家', kind: '宿敌', note: '死敌' }],
  },
  {
    name: '赤礁岛', type: 'sect',
    leader: { name: '岛主', title: '岛主', realm: '紫府', note: '寒炁/并火' },
    relations: [{ target: '望月湖·李家', kind: '仇敌', note: '明方天石交易致李曦峻被害' }],
  },
];

export function getFactionDetail(name: string): FactionDetail | undefined {
  return FACTION_DETAILS.find(d => d.name === name);
}

/** 按名称规则推断势力类型（未在 FACTION_DETAILS 中者） */
export function inferFactionType(name: string): FactionKind {
  if (/宗|门|观|道|宫|岛|洞天|教|楼|榭|派$/.test(name)) return 'sect';
  if (/家|氏|族|姓|系$/.test(name)) return 'family';
  return 'special';
}
