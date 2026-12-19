/**
 * map.ts — 世界地图数据（TASK-2 / 需求4.7）
 * 来源：xjhumanTable/map.xml（4 大区域 72 势力，含类型/坐标）
 * 分区→地理语义：北部区域→北方；西部区域→蜀地；中部区域→南方（含越国核心）；东部海域→海外
 */
import type { FactionLevel } from './factions';
import { LEVEL_NAMES } from './factions';
import { getScene } from './scenes';

export type MapRegionId = 'north' | 'west' | 'central' | 'east';

export interface MapRegion {
  id: MapRegionId;
  name: string;      // 原始区域名（北部区域）
  cn: string;        // 地理语义（北方/蜀地/南方/海外）
  desc: string;
  color: string;     // 区域主题色（SVG 点用）
}

export interface MapFaction {
  id: string;
  name: string;
  type: string;      // 国家/宗门/家族/妖属/海域/岛屿势力/佛寺/部落/城池/…
  x: number;
  y: number;
  region: MapRegionId;
  sceneId?: string;  // V3.3：关联可前往的场景ID（地图链接可达）
}

export const MAP_REGIONS: MapRegion[] = [
  { id: 'north', name: '北部区域', cn: '北方', desc: '草原、燕赵、铁弗', color: '#8a9a5b' },
  { id: 'west', name: '西部区域', cn: '蜀地', desc: '蜀国、长怀山、南疆', color: '#b05a3a' },
  { id: 'central', name: '中部区域', cn: '南方', desc: '越国、徐国、宋国等中原核心', color: '#3a6ea5' },
  { id: 'east', name: '东部海域', cn: '海外', desc: '东海诸岛与海域势力', color: '#2e8b8b' },
];

export const MAP_FACTIONS: MapFaction[] = [
  // ===== 北部区域（北方）=====
  { id: 'fac_caoyuan', name: '草原诸部', type: '部落', x: 15, y: 10, region: 'north' },
  { id: 'fac_tiefo', name: '铁弗国', type: '国家', x: 5, y: 20, region: 'north' },
  { id: 'fac_liangqiang', name: '凉羌', type: '部落', x: 8, y: 35, region: 'north' },
  { id: 'fac_zhaoguo', name: '赵国', type: '国家', x: 25, y: 30, region: 'north' },
  { id: 'fac_yanguo', name: '燕国', type: '国家', x: 50, y: 15, region: 'north' },
  { id: 'fac_qiwang', name: '齐王-高氏（是楼）', type: '王族', x: 55, y: 20, region: 'north' },
  { id: 'fac_cangzhou', name: '沧州', type: '城池', x: 80, y: 10, region: 'north' },
  { id: 'fac_xuanxuan', name: '玄玄山', type: '宗门', x: 40, y: 10, region: 'north' },
  { id: 'fac_dayang', name: '大羊山', type: '宗门', x: 25, y: 22, region: 'north' },
  { id: 'fac_kongwu', name: '空无道', type: '宗门', x: 10, y: 25, region: 'north' },
  { id: 'fac_dayu', name: '大欲道', type: '宗门', x: 25, y: 33, region: 'north' },
  { id: 'fac_cibei', name: '慈悲极乐', type: '佛寺', x: 42, y: 15, region: 'north' },
  { id: 'fac_jushe', name: '俱舍宗寺', type: '佛寺', x: 58, y: 12, region: 'north' },
  // ===== 西部区域（蜀地）=====
  { id: 'fac_shuguo', name: '蜀国', type: '国家', x: 10, y: 55, region: 'west' },
  { id: 'fac_changhuai', name: '长怀山', type: '宗门', x: 5, y: 60, region: 'west' },
  { id: 'fac_shengbai', name: '胜白殿', type: '宗门', x: 5, y: 70, region: 'west' },
  { id: 'fac_daxiyuan', name: '大西塬', type: '势力', x: 2, y: 75, region: 'west' },
  { id: 'fac_baiman', name: '百蛮国', type: '国家', x: 2, y: 85, region: 'west' },
  { id: 'fac_nanjiang', name: '南疆密林', type: '妖属', x: 15, y: 75, region: 'west' },
  { id: 'fac_huangguo', name: '黄国（交趾）', type: '国家', x: 28, y: 90, region: 'west' },
  { id: 'fac_bixia', name: '碧霞山-参溪谷', type: '宗门', x: 25, y: 85, region: 'west' },
  // ===== 中部区域（南方）=====
  { id: 'fac_yueguo', name: '越国', type: '国家', x: 45, y: 45, region: 'central' },
  { id: 'fac_xuguo', name: '徐国', type: '国家', x: 35, y: 40, region: 'central' },
  { id: 'fac_songguo', name: '宋国', type: '国家', x: 50, y: 55, region: 'central' },
  { id: 'fac_wuguo', name: '吴国', type: '国家', x: 25, y: 55, region: 'central' },
  { id: 'fac_xiaoshi', name: '小室山/蜀', type: '宗门', x: 22, y: 48, region: 'central' },
  { id: 'fac_tingzhou', name: '庭州', type: '城池', x: 32, y: 48, region: 'central' },
  { id: 'fac_wangyue_li', name: '望月李氏', type: '家族', x: 32, y: 52, region: 'central', sceneId: 'wangyue_home' },
  { id: 'fac_dalishan', name: '大黎山妖洞', type: '妖属', x: 30, y: 58, region: 'central', sceneId: 'dalishan_yaodong' },
  { id: 'fac_gaozhou', name: '郜州', type: '城池', x: 45, y: 58, region: 'central' },
  { id: 'fac_shudi', name: '蜀地', type: '地区', x: 35, y: 60, region: 'central' },
  { id: 'fac_wuguo_jiuxing', name: '吴国九姓', type: '家族联盟', x: 28, y: 62, region: 'central' },
  { id: 'fac_yuyang_chen', name: '豫阳陈氏', type: '家族', x: 38, y: 62, region: 'central', sceneId: 'yuyang_chenshi' },
  { id: 'fac_sima', name: '司马氏', type: '家族', x: 42, y: 60, region: 'central', sceneId: 'sima_shi' },
  { id: 'fac_hengzhu', name: '衡祝道', type: '宗门', x: 35, y: 68, region: 'central', sceneId: 'hengzhu_dao' },
  { id: 'fac_qingchi', name: '青池宗', type: '宗门', x: 48, y: 62, region: 'central', sceneId: 'xiuyue_zong' },
  { id: 'fac_ziyan', name: '紫烟门', type: '宗门', x: 55, y: 58, region: 'central', sceneId: 'ziyan_men' },
  { id: 'fac_dachikui', name: '大鸱葵观', type: '宗门', x: 52, y: 58, region: 'central' },
  { id: 'fac_wanyu', name: '万昱剑门', type: '宗门', x: 62, y: 48, region: 'central', sceneId: 'wanyu_jianmen' },
  { id: 'fac_songguo_weirong', name: '宋国围戎', type: '军镇', x: 55, y: 45, region: 'central' },
  { id: 'fac_xuanzhen', name: '宣真门', type: '宗门', x: 60, y: 52, region: 'central' },
  { id: 'fac_chijiao', name: '赤礁岛', type: '宗门', x: 70, y: 52, region: 'central', sceneId: 'chijiao_dao' },
  { id: 'fac_baimang', name: '白邙都仙道', type: '宗门', x: 48, y: 35, region: 'central' },
  { id: 'fac_chengyun', name: '称昀门', type: '宗门', x: 35, y: 35, region: 'central' },
  { id: 'fac_xuanmiao', name: '玄妙观', type: '宗门', x: 50, y: 38, region: 'central' },
  { id: 'fac_dayuan', name: '大元光隐山（金羽/宋）', type: '宗门', x: 25, y: 40, region: 'central' },
  { id: 'fac_jinyu', name: '金羽宗', type: '宗门', x: 15, y: 48, region: 'central' },
  { id: 'fac_yinshan', name: '阴山', type: '妖属', x: 20, y: 35, region: 'central' },
  { id: 'fac_xuanyue', name: '玄岳门', type: '宗门', x: 25, y: 70, region: 'central', sceneId: 'xuanyue_men' },
  // ===== 东部海域（海外）=====
  { id: 'fac_hetianhai', name: '合天海', type: '海域', x: 75, y: 20, region: 'east' },
  { id: 'fac_beihai', name: '备海', type: '海域', x: 80, y: 30, region: 'east' },
  { id: 'fac_jiaohai', name: '礁海', type: '海域', x: 85, y: 40, region: 'east' },
  { id: 'fac_zhulu', name: '朱渌海', type: '海域', x: 90, y: 50, region: 'east' },
  { id: 'fac_jinhai', name: '近海', type: '海域', x: 70, y: 55, region: 'east' },
  { id: 'fac_sihai', name: '嗣海', type: '海域', x: 75, y: 75, region: 'east' },
  { id: 'fac_nanhai', name: '南海', type: '海域', x: 55, y: 95, region: 'east' },
  { id: 'fac_donghai', name: '东海', type: '海域', x: 95, y: 15, region: 'east' },
  { id: 'fac_liubo_caochi', name: '流波岛-曹池', type: '岛屿势力', x: 82, y: 28, region: 'east', sceneId: 'liubo_caochi' },
  { id: 'fac_cuishan', name: '翠山（濮治）流山', type: '岛屿势力', x: 85, y: 32, region: 'east' },
  { id: 'fac_chundao', name: '纯一道', type: '宗门', x: 78, y: 35, region: 'east', sceneId: 'chundao' },
  { id: 'fac_jingyi', name: '静怡山', type: '岛屿势力', x: 86, y: 45, region: 'east', sceneId: 'jingyi_shan' },
  { id: 'fac_beiming', name: '北溟殿-北曜娘娘', type: '岛屿势力', x: 92, y: 10, region: 'east', sceneId: 'beiming_dian' },
  { id: 'fac_liubo_qinghong', name: '流波岛-清虹', type: '岛屿势力', x: 88, y: 25, region: 'east' },
  { id: 'fac_quanliu', name: '泉流岛-未知', type: '岛屿势力', x: 90, y: 35, region: 'east' },
  { id: 'fac_cuiguang', name: '翠光岛-未知', type: '岛屿势力', x: 91, y: 48, region: 'east' },
  { id: 'fac_yuhang', name: '余杭岛-李', type: '岛屿势力', x: 89, y: 55, region: 'east', sceneId: 'yuhang_dao' },
  { id: 'fac_taixuan', name: '太玄海寺-白象', type: '佛寺', x: 80, y: 75, region: 'east', sceneId: 'taixuan_haisi' },
  { id: 'fac_nanshun', name: '南顺罗阁', type: '宗门', x: 60, y: 92, region: 'east', sceneId: 'nanshun_luoge' },
  { id: 'fac_zhuluo', name: '朱罗国', type: '国家', x: 45, y: 98, region: 'east' },
  { id: 'fac_lvfang', name: '吕芳', type: '岛屿势力', x: 55, y: 85, region: 'east' },
  { id: 'fac_danrong', name: '丹戎武啰', type: '岛屿势力', x: 55, y: 88, region: 'east' },
  { id: 'fac_shitang', name: '石塘', type: '地区', x: 40, y: 90, region: 'east' },
];

export const MAP_SIZE = { width: 100, height: 100 };

/** 势力类型 → 显示色（取自 map_data.json typeColors，用于图例/兜底渲染） */
export const TYPE_COLORS: Record<string, { fill: string; stroke: string; text: string }> = {
  国家: { fill: '#9e2b25', stroke: '#5e1713', text: '#ffffff' },
  王族: { fill: '#7d3c98', stroke: '#4a235a', text: '#ffffff' },
  部落: { fill: '#b9770e', stroke: '#7e5109', text: '#ffffff' },
  城池: { fill: '#5d5142', stroke: '#3a332a', text: '#ffffff' },
  宗门: { fill: '#fdf6e3', stroke: '#a67c00', text: '#5a4500' },
  佛寺: { fill: '#fbedc4', stroke: '#b8860b', text: '#7a5901' },
  家族: { fill: '#ffffff', stroke: '#9e2b25', text: '#9e2b25' },
  家族联盟: { fill: '#ffffff', stroke: '#9e2b25', text: '#9e2b25' },
  妖属: { fill: '#2f3e46', stroke: '#16a085', text: '#a3e4d7' },
  岛屿势力: { fill: '#eaf6f6', stroke: '#1f8a8a', text: '#146464' },
  军镇: { fill: '#a04000', stroke: '#6e2c00', text: '#ffffff' },
  势力: { fill: '#7e5109', stroke: '#5d4106', text: '#ffffff' },
  地区: { fill: '#e3d3a8', stroke: '#8a7340', text: '#5c4a1e' },
};

/** 地形（mapNew.xml Terrain 段：山脉/森林/河流，供地图氛围展示） */
export interface TerrainFeature {
  kind: 'mountain' | 'forest' | 'river';
  name: string;
  x?: number;
  y?: number;
  prompt: string;
}
export const TERRAIN: TerrainFeature[] = [
  { kind: 'mountain', name: '大黎山', x: 30, y: 58, prompt: '水墨画风，陡峭山峰，黑灰色调，妖气缭绕' },
  { kind: 'mountain', name: '长怀山', x: 5, y: 60, prompt: '水墨画风，连绵山脉，青绿色调，仙家福地' },
  { kind: 'mountain', name: '阴山', x: 20, y: 35, prompt: '水墨画风，阴冷山脉，苍凉，常有阴风阵阵' },
  { kind: 'forest', name: '南疆密林', x: 15, y: 75, prompt: '暗绿色调，茂密毒瘴森林，神秘，藤蔓交织' },
  { kind: 'river', name: '大江', prompt: '淡蓝色水波，蜿蜒开阔，雾气弥漫' },
];

/** 势力类型 → 默认修仙级别（未在 factions.ts 收录的按类型推定） */
function defaultLevelFor(type: string): FactionLevel {
  if (type === '宗门' || type === '佛寺') return 'zifu';
  if (type === '家族' || type === '妖属' || type === '家族联盟') return 'zhuji';
  if (type === '部落') return 'taixi';
  if (type === '海域' || type === '岛屿势力') return 'lianqi';
  // 国家/王族/城池/军镇/地区/势力
  return 'lianqi';
}

/** 名称 → 级别覆盖（与 factions.ts 核心势力对齐，其余按类型推定） */
const LEVEL_OVERRIDES: Record<string, FactionLevel> = {
  金羽宗: 'jindan',
  长怀山: 'jindan',
  青池宗: 'zifu', 紫烟门: 'zifu', 衡祝道: 'zifu', 赤礁岛: 'zifu', 玄岳门: 'zifu',
  纯一道: 'zifu', 豫阳陈氏: 'zifu', 大黎山妖洞: 'zifu', 大鸱葵观: 'zifu',
  万昱剑门: 'zifu', 称昀门: 'zifu', 玄妙观: 'zifu', 白邙都仙道: 'zifu', 静怡山: 'zifu',
  司马氏: 'zhuji', 阴山: 'zhuji', 南疆密林: 'zhuji',
  望月李氏: 'zifu',
};

/** 地图势力 → 修仙级别（含对应 realm 数值） */
export function mapFactionLevel(mf: MapFaction): FactionLevel {
  return LEVEL_OVERRIDES[mf.name] || defaultLevelFor(mf.type);
}

/** 级别 → realm 数值（与 factions.ts LEVEL_NAMES 对应） */
export const LEVEL_REALM: Record<FactionLevel, number> = {
  daotai: 11, jindan: 10, zifu: 9, zhuji: 8, lianqi: 7, taixi: 1,
};

/** 地图势力是否已开放（玩家境界达标即开放；望月李氏本家恒开放）
 *  V3.3：关联场景的势力按场景门槛开放（更低、更直观的探索门槛） */
export function isMapFactionOpen(mf: MapFaction, playerRealm: number): boolean {
  if (mf.name === '望月李氏') return true;
  if (mf.sceneId) {
    const s = getScene(mf.sceneId);
    if (s) return playerRealm >= s.realmReq;
  }
  return playerRealm >= LEVEL_REALM[mapFactionLevel(mf)];
}

export function levelNameOf(mf: MapFaction): string {
  return LEVEL_NAMES[mapFactionLevel(mf)];
}

/** 按 id（fac_xxx，对应 SVG data-id）查找地图势力 */
export function getMapFaction(id: string): MapFaction | undefined {
  return MAP_FACTIONS.find(f => f.id === id);
}

/** 按 id 查级别（SVG 节点 level 门槛用） */
export function mapFactionLevelById(id: string): FactionLevel {
  const mf = getMapFaction(id);
  return mf ? mapFactionLevel(mf) : 'lianqi';
}
