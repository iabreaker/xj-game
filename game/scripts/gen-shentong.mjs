/**
 * gen-shentong.mjs — 生成权威神通数据（V3.17 T1：新增上/下位维度）
 * 用法：node scripts/gen-shentong.mjs
 * 输出：src/data/shentong-full.ts
 *
 * 数据源（两路，证据分级）：
 *   ① xjhumanTable/daotu/daotu.json —— 《玄鉴仙族_道统与神通设定集》（用户手工转 JSON，B 级权威）
 *      → 提供「仙基/神通」位别、类型（命/身/术）、功法、特征描述
 *   ② xjhumanTable/玄鉴模拟器/*.html 的 `const PATHS=[...]` —— 模拟器资料库（B 级，标【推】）
 *      → 提供每道 **上位 5 名 / 下位 5 名** 的真实名单（daotu.json 未收录 tier 维度）
 *
 * 纪律：
 *   · **禁止编造神通名**。名单缺失一律走占位（isPlaceholder: true）。
 *   · **既有 id（st_<dao>_<seq>）是存档键，严禁改动**；下位使用独立 id 空间 st_<dao>_l<k>。
 *   · 上位每道固定 5 条（保持求金「五门结构」不变量）；个别道在资料库中 >5（坎水/玄雷），
 *     多出的上位名记入 DAO_EXTRA_UPPER 供后续「坎水求金需 6 道」专项使用，不混入主表。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
// V3.20：模拟器道名对照表（与 gen-authorities.mjs 共用；JSON 无法直接 import 于 .mjs 时用 assert 语法）
import SIM_NAME_MAP from './dao-name-map.json' with { type: 'json' };

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.resolve(ROOT, '../xjhumanTable/daotu/daotu.json');
const SIM_DIR = path.resolve(ROOT, '../xjhumanTable/玄鉴模拟器');
const OUT = path.resolve(ROOT, 'src/data/shentong-full.ts');

// ============ ① 设定集（daotu.json） ============
const raw = JSON.parse(fs.readFileSync(SRC, 'utf-8'));
const set = raw['玄鉴仙族_道统与神通设定集'];

// 道统名 → game daotong.ts id 映射
const DAO_MAP = {
  '太阴': 'taiyin', '少阴': 'shaoyin', '厥阴': 'jueyin', '太阳': 'taiyang', '少阳': 'shaoyang',
  '阳明': 'mingyang',  // daotu 用"阳明"，game 用"明阳"
  '兑金': 'duijin', '库金': 'kujin', '齐金': 'qijin', '逍金': 'xiaojin', '庚金': 'gengjin',
  '正木': 'zhengmu', '集木': 'jimu', '角木': 'jiaomu',
  '坎水': 'kanshui', '府水': 'fushui', '合水': 'heshui', '牝水': 'pinshui', '渌水': 'lushui',
  '离火': 'lihuo', '真火': 'zhenhuo', '并火': 'binghuo', '牡火': 'muhuo', '灯火': 'honghuo',  // 灯火=灴火
  '艮土': 'gentu', '戊土': 'wutu', '宝土': 'baotu', '青宣': 'qingxuan',
  '清炁': 'qingqi', '邃炁': 'suiqi', '紫炁': 'ziqi', '真炁': 'zhenqi', '寒炁': 'hanqi', '晞炁': 'xiqi',
  '瑞炁': 'ruiqi', '煞炁': 'shaqi', '华炁': 'huaqi',
  '玄雷': 'xuanlei', '霄雷': 'xiaolei', '元磁': 'yuanlei',  // 元磁=元雷
  '并鸺': 'bingxiu', '上巫': 'shangwu', '玉真': 'yuzhen',
  '衡祝': 'hengzhu',
  '全丹': 'quandan', '修越': 'zhibo',  // 修越=执孛
  '司天': 'sitian', '都卫': 'duwei', '身夔': 'shenkui',
  '虹霞': 'hongxia',
  '剑气': 'jiandao',  // 剑气=长庚(剑道)
};

// ============ ② 模拟器 PATHS（上位/下位名单） ============
// V3.20：对照表抽到 `scripts/dao-name-map.json`，与 gen-authorities.mjs **共用同一口径**
//   （原先各写一份，改一处漏一处即口径漂移）。DAO_MAP 在前、JSON 在后 ⇒ 行为与原先一致。
const PATH_MAP = { ...DAO_MAP, ...SIM_NAME_MAP };

/** 从模拟器 HTML 中提取 `const PATHS=[...]`（内容是合法 JSON：键与值均双引号） */
function parseSimPaths() {
  const files = fs.readdirSync(SIM_DIR).filter(f => f.endsWith('.html'));
  if (!files.length) return null;
  const t = fs.readFileSync(path.join(SIM_DIR, files[0]), 'utf-8');
  const anchor = t.indexOf('const PATHS=[');
  if (anchor < 0) return null;
  const start = t.indexOf('[', anchor);
  let depth = 0, inStr = false, esc = false, end = -1;
  for (let j = start; j < t.length; j++) {
    const c = t[j];
    if (inStr) {
      if (esc) esc = false;
      else if (c === '\\') esc = true;
      else if (c === '"') inStr = false;
      continue;
    }
    if (c === '"') inStr = true;
    else if (c === '[') depth++;
    else if (c === ']') { depth--; if (depth === 0) { end = j + 1; break; } }
  }
  if (end < 0) return null;
  try { return JSON.parse(t.slice(start, end)); } catch { return null; }
}

const simPaths = parseSimPaths();
/** daoId → { upper: string[], lower: string[] } */
const TIER_BY_DAO = new Map();
if (simPaths) {
  for (const p of simPaths) {
    const id = PATH_MAP[p.name];
    if (!id) continue;
    TIER_BY_DAO.set(id, {
      upper: Array.isArray(p.upper) ? p.upper : [],
      lower: Array.isArray(p.lower) ? p.lower : [],
    });
  }
}

// ============ 收集（daotu.json 扁平化） ============
const collected = [];  // { dao, daoCn, name, cat, wei, gongfa, desc }
for (const [group, sub] of Object.entries(set)) {
  if (!sub || typeof sub !== 'object') continue;
  for (const [subKey, subVal] of Object.entries(sub)) {
    if (Array.isArray(subVal) && subVal.length && subVal[0] && typeof subVal[0] === 'object' && '神通' in subVal[0]) {
      for (const st of subVal) {
        collected.push({
          dao: DAO_MAP[subKey] || null,
          daoCn: subKey,
          name: st['神通'] || '',
          cat: st['类型'] || '术',  // 空缺默认术(攻击)
          wei: st['位别'] || '神通',
          gongfa: st['功法'] || '',
          desc: st['特征'] || '',
        });
      }
    } else if (subVal && typeof subVal === 'object') {
      for (const [k2, v2] of Object.entries(subVal)) {
        if (Array.isArray(v2) && v2.length && v2[0] && typeof v2[0] === 'object' && '神通' in v2[0]) {
          for (const st of v2) {
            collected.push({
              dao: DAO_MAP[k2] || null,
              daoCn: k2,
              name: st['神通'] || '',
              cat: st['类型'] || '术',
              wei: st['位别'] || '神通',
              gongfa: st['功法'] || '',
              desc: st['特征'] || '',
            });
          }
        }
      }
    }
  }
}

// 按道统分组，去重（同名同道去重）
const byDao = new Map();
for (const c of collected) {
  if (!c.dao || !c.name) continue;
  if (!byDao.has(c.dao)) byDao.set(c.dao, []);
  const list = byDao.get(c.dao);
  if (!list.some(x => x.name === c.name)) list.push(c);
}

/**
 * 设定集未收录、但模拟器资料库有道统名的道统 —— 仍按「原著未全载」补占位。
 * 纪律：**禁止编造神通名**。名单缺失一律 isPlaceholder: true。
 */
const SUPPLEMENT_DAO = [
  { cn: '保木', id: 'baomu' },
  { cn: '更木', id: 'gengmu' },
  { cn: '归土', id: 'guitu' },
  { cn: '宣土', id: 'xuantu' },
  { cn: '谪炁', id: 'zheqi' },
  { cn: '上仪', id: 'shangyi' },
  { cn: '下仪', id: 'xiayi' },
];
for (const s of SUPPLEMENT_DAO) {
  if (!byDao.has(s.id)) byDao.set(s.id, []);   // 无权威条目 → 整道走占位
  else if (!byDao.get(s.id).some(x => x.daoCn)) byDao.get(s.id).forEach(x => { x.daoCn = s.cn; });
}
const supplementCn = new Map(SUPPLEMENT_DAO.map(s => [s.id, s.cn]));

const esc = s => String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'");

// ============ 生成（每道：上位 1..5 + 下位 l1..l5） ============
const entries = [];
const extraUpper = [];        // 资料库中超过 5 道的上位（坎水/玄雷），另记不混入主表
let upperCount = 0, lowerCount = 0, placeholderCount = 0;

for (const [dao, list] of [...byDao.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
  const daoCn = list[0]?.daoCn || supplementCn.get(dao) || dao;
  const tiers = TIER_BY_DAO.get(dao);
  const usedNames = new Set(list.map(x => x.name));

  // ---- 上位：优先保留设定集真实条目；空位用资料库上位名单补真名；仍缺则占位 ----
  const upperSlots = [];
  for (let seq = 1; seq <= 5; seq++) {
    const existing = list[seq - 1];
    if (existing) { upperSlots.push({ ...existing, seq }); usedNames.add(existing.name); continue; }
    upperSlots.push(null);
  }
  const fillPool = (tiers?.upper || []).filter(n => n && !usedNames.has(n));
  for (let i = 0; i < 5; i++) {
    if (upperSlots[i]) continue;
    const nm = fillPool.shift();
    if (nm) { upperSlots[i] = { dao, daoCn, name: nm, cat: '术', wei: '神通', gongfa: '', desc: '本道上位神通（模拟器资料库补录，原作设定集未收录）。', fromSim: true }; usedNames.add(nm); }
  }
  const extraPool = (tiers?.upper || []).filter(n => n && !usedNames.has(n));
  if (extraPool.length) extraUpper.push({ dao, daoCn, names: extraPool });

  const upperReal = upperSlots.filter(Boolean).length;
  entries.push(`  // ===== ${daoCn}（上位 5${upperReal < 5 ? ` · 其中 ${5 - upperReal} 条占位` : ''}） =====`);
  for (let i = 0; i < 5; i++) {
    const seq = i + 1;
    const st = upperSlots[i];
    if (st) {
      const ph = st.isPlaceholder || false;
      if (ph) placeholderCount++;
      entries.push(`  { id: 'st_${dao}_${seq}', name: '${esc(st.name)}', dao: '${dao}', daoName: '${esc(daoCn)}', seq: ${seq}, tier: 'upper', cat: '${st.cat}', wei: '${esc(st.wei)}', gongfa: '${esc(st.gongfa)}', desc: '${esc(st.desc)}'${ph ? ', isPlaceholder: true' : ''} },`);
    } else {
      placeholderCount++;
      entries.push(`  { id: 'st_${dao}_${seq}', name: '${esc(daoCn)}·未名神通·${seq}', dao: '${dao}', daoName: '${esc(daoCn)}', seq: ${seq}, tier: 'upper', cat: '术', wei: '神通', gongfa: '', isPlaceholder: true, desc: '${esc(daoCn)}果位第${seq}道上位神通（原著未全载，占位）。' },`);
    }
    upperCount++;
  }

  // ---- 下位：独立 id 空间 st_<dao>_l<k>，名单取自资料库（【推】），缺失不编造 ----
  const lowers = (tiers?.lower || []).filter(n => n && !usedNames.has(n));
  lowers.slice(0, 5).forEach((nm, k) => {
    entries.push(`  { id: 'st_${dao}_l${k + 1}', name: '${esc(nm)}', dao: '${dao}', daoName: '${esc(daoCn)}', seq: ${k + 1}, tier: 'lower', cat: '术', wei: '神通', gongfa: '', desc: '本道下位神通（模拟器资料库，非原作设定集明文）。' },`);
    lowerCount++;
  });
}

const extraBlock = extraUpper.length
  ? `\n/**\n * 资料库中超过 5 道的本道上位神通（【推】）。\n * 原著口径：坎水果位有缺、求金须 6 道（GDD-03 §3.3）；本表暂不并入主表以保「五门结构」不变量，\n * 留待「坎水求金需 6 道」专项消费。\n */\nexport const DAO_EXTRA_UPPER: Record<string, string[]> = {\n${extraUpper.map(x => `  ${x.dao}: [${x.names.map(n => `'${esc(n)}'`).join(', ')}],  // ${x.daoCn}`).join('\n')}\n};\n`
  : '';

const out = `/**
 * shentong-full.ts — 原著神通权威数据（生成文件，勿手改）
 * 由 scripts/gen-shentong.mjs 生成 —— 见该脚本头部注释的数据源与证据分级说明
 * 共 ${upperCount + lowerCount} 道神通 / ${byDao.size} 道统（上位 ${upperCount}${lowerCount ? ` + 下位 ${lowerCount}` : ''}）
 * 类型：命=恢复灵力体力 / 身=护甲 / 术=额外攻击（需求2：每道神通均具攻击属性，按类型附加不同效果）
 * 位别：仙基（第1道，铸基所得）/ 神通（后续）
 * 位阶 tier：upper=本道上位（求金「根」，5 道⇒正位）/ lower=本道下位（可拼「余位」）
 * 说明：下位名单来自模拟器资料库（B 级，标【推】），且**只能在紫府第 4、5 门出现**（原著机制）。
 */
import type { ShentongCat } from './shentong';

export interface ShentongFull {
  id: string;
  name: string;
  dao: string;
  daoName: string;
  seq: number;
  /** V3.17（T1）：位阶——上位=本道正法之根；下位=本道旁支，可参与余位结构 */
  tier: 'upper' | 'lower';
  cat: ShentongCat;
  wei: string;          // 位别：仙基/神通
  gongfa: string;       // 对应功法（原著）
  isPlaceholder?: boolean;
  desc: string;         // 特征（原著）
}

export const SHENTONG_FULL: ShentongFull[] = [
${entries.join('\n')}
];
${extraBlock}
export function getShentongFull(id: string): ShentongFull | undefined {
  return SHENTONG_FULL.find(s => s.id === id);
}

/** 按道统查神通 */
export function shentongFullByDao(dao: string): ShentongFull[] {
  return SHENTONG_FULL.filter(s => s.dao === dao);
}

/** 按道统 + 位阶查神通（V3.17 T2：求金结构判定用） */
export function shentongFullByDaoTier(dao: string, tier: 'upper' | 'lower'): ShentongFull[] {
  return SHENTONG_FULL.filter(s => s.dao === dao && s.tier === tier);
}
`;

fs.writeFileSync(OUT, out);
console.log(`✅ 生成 ${upperCount + lowerCount} 道神通（上位 ${upperCount} / 下位 ${lowerCount}，占位 ${placeholderCount}）/ ${byDao.size} 道统`)
  + (simPaths ? `；资料库覆盖 ${TIER_BY_DAO.size} 道` : `；⚠ 未找到模拟器 PATHS，下位为空`);
