/**
 * gen-faqi.mjs — 从 docs/faqidata.txt 生成原著法器六阶数据
 * 用法：node scripts/gen-faqi.mjs
 * 输出：src/data/faqi-full.ts
 * 结构：法器六阶（胎息/练气/筑基→灵胚/灵器/灵宝，共67件）+ 神物谱40项
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.resolve(ROOT, 'docs/faqidata.txt');
const OUT = path.resolve(ROOT, 'src/data/faqi-full.ts');

const raw = fs.readFileSync(SRC, 'utf8');
const lines = raw.split(/\r?\n/).filter(l => l.trim() && !l.startsWith('—') && !l.startsWith('神物非常规'));

// ===== 解析常规法器（3行一组：名称行/威力行/描述行） =====
const TIER_MAP = {
  '胎息': { code: 1, name: '胎息法器', realmReq: 1, grade: '法器' },
  '练气': { code: 2, name: '练气法器', realmReq: 7, grade: '法器' },
  '筑基': { code: 3, name: '筑基法器', realmReq: 8, grade: '法器' },
  '灵胚': { code: 4, name: '紫府灵胚', realmReq: 9, grade: '灵胚' },
  '灵器': { code: 5, name: '紫府灵器', realmReq: 9, grade: '灵器' },
  '灵宝': { code: 6, name: '紫府灵宝', realmReq: 10, grade: '灵宝' },
};

function parseFaqi() {
  const items = [];
  let i = 0;
  const counters = {};
  while (i < lines.length) {
    const l = lines[i];
    // 形如：胎息长剑（胎息·剑）[可炼·未得]　女修缴获（无名）
    const m = l.match(/^(.+?)（(.+?)）\[(.+?)\]　(.*)$/);
    if (!m) { i++; continue; }
    const name = m[1].trim();
    const tierRaw = m[2].trim();
    const acquire = m[3].trim();
    const owner = (m[4] || '').trim();
    // 判阶级：前缀优先（"筑基灵器"归筑基），再查紫府三阶，最后特判补丁
    let tierKey = null;
    if (tierRaw.startsWith('胎息')) tierKey = '胎息';
    else if (tierRaw.startsWith('练气')) tierKey = '练气';
    else if (tierRaw.startsWith('筑基')) tierKey = '筑基';
    else if (tierRaw.startsWith('灵胚')) tierKey = '灵胚';
    else if (tierRaw.startsWith('灵器')) tierKey = '灵器';
    else if (tierRaw.startsWith('灵宝')) tierKey = '灵宝';
    // 特判：非标准阶级标注（按原著分类归属）
    else if (name === '大升' || name === '阳离赤雀旗' || name === '重明洞玄屏') tierKey = '筑基';
    else if (tierRaw.includes('筑基')) tierKey = '筑基';  // 古筑基等
    else if (tierRaw.includes('灵胚')) tierKey = '灵胚';  // 府水退化灵胚等
    else if (tierRaw.includes('灵宝')) tierKey = '灵宝';  // 太阴古灵宝/顶级灵宝
    else if (tierRaw.includes('灵器')) tierKey = '灵器';
    if (!tierKey) { i++; continue; }
    // 器型 = 阶级标注去掉阶级词后的余部（如"剑"/"符箓·符箓"/"灵船"）
    const type = tierRaw.replace(/(胎息|练气|筑基|灵胚|灵器|灵宝|古|制式|定制|巅峰|中品|下品|上品|上上品|中极品|巅峰|清炁上品|明阳金性|火德|堪比筑基|太阴古|古魏形制)/g, '').replace(/[（）()·]/g, '').trim() || '通用';
    // 威力行
    const powerLine = lines[i + 1] || '';
    const pm = powerLine.match(/^威(\d+)/);
    const power = pm ? parseInt(pm[1], 10) : 0;
    // 描述行
    const descLine = lines[i + 2] || '';
    const desc = descLine.replace(/　〈.*?〉$/, '').trim();
    if (!power) { i++; continue; }

    const t = TIER_MAP[tierKey];
    counters[t.code] = (counters[t.code] || 0) + 1;
    items.push({
      id: `fq${t.code}_${counters[t.code]}`,
      name, tierCode: t.code, tierName: t.name, grade: t.grade,
      realmReq: t.realmReq, type, power, acquire, owner, desc,
    });
    i += 3;
  }
  return items;
}

// ===== 解析神物谱（2行一组） =====
function parseShenwu() {
  const items = [];
  let idx = 1;
  let i = 0;
  const swStart = lines.findIndex(l => l.includes('命阳白玉剑'));
  for (i = swStart; i < lines.length; i++) {
    const l = lines[i];
    const m = l.match(/^(.+?)　\[(.+?)\]　(.*)$/);
    if (!m) continue;
    const name = m[1].trim();
    const cls = m[2].trim();   // 法宝·玉真 / 位别·真炁 / 灵火·离火 ...
    const owner = (m[3] || '').trim();
    const desc = (lines[i + 1] || '').replace(/　〈.*?〉$/, '').trim() || '（特性未详）';
    items.push({ id: `sw_${idx}`, name, cls, owner, desc });
    idx++;
    i++;
  }
  return items;
}

const faqi = parseFaqi();
const shenwu = parseShenwu();

// ===== 平衡数值：战斗加成（attackBonus = power×0.35；spellBonus 按阶） =====
const SPELL_BONUS = { 1: 0.05, 2: 0.08, 3: 0.12, 4: 0.16, 5: 0.20, 6: 0.25 };
// 价格：胎息~筑基可交易；灵胚以上非卖品（机缘/剧情/宝库求宝）
function priceOf(tierCode, power) {
  if (tierCode === 1) return 30 + power * 12;
  if (tierCode === 2) return 80 + power * 22;
  if (tierCode === 3) return 400 + power * 60;
  return 0; // 非卖品
}
function yuehuaOf(tierCode, power) {
  if (tierCode === 3) return Math.floor(power * 4);
  if (tierCode >= 4) return 0;
  return 0;
}

const esc = s => s.replace(/'/g, "\\'");
const faqiEntries = faqi.map(f => `  {
    id: '${f.id}', name: '${esc(f.name)}', category: 'faqi', realm: ${f.realmReq},
    tier: ${f.tierCode}, tierName: '${f.tierName}', grade: '${f.grade}',
    type: '${esc(f.type)}', realmReq: ${f.realmReq}, power: ${f.power},
    attackBonus: ${(f.power * 0.35).toFixed(1)}, defenseBonus: ${(f.power * 0.18).toFixed(1)},
    spellBonus: ${SPELL_BONUS[f.tierCode]},
    acquire: '${esc(f.acquire)}', owner: '${esc(f.owner)}',
    price: ${priceOf(f.tierCode, f.power)},${yuehuaOf(f.tierCode, f.power) ? ` yuehua: ${yuehuaOf(f.tierCode, f.power)},` : ''}
    desc: '${esc(f.desc)}',
  },`).join('\n');

const swEntries = shenwu.map(s => `  { id: '${s.id}', name: '${esc(s.name)}', cls: '${esc(s.cls)}', owner: '${esc(s.owner)}', desc: '${esc(s.desc)}' },`).join('\n');

const out = `/**
 * faqi-full.ts — 原著法器六阶体系 + 神物谱（生成文件，勿手改）
 * 由 scripts/gen-faqi.mjs 从 docs/faqidata.txt 生成
 * 六阶：法器（胎息/练气/筑基）→ 灵胚 → 灵器 → 灵宝（紫府三阶）
 * 神物谱：法宝/位别/道胎法宝/仙器/灵火灵水/洞天金地——只可由大机缘/剧情事件入族
 * 数值口径：attackBonus=威力×0.35，defenseBonus=威力×0.18，spellBonus按阶5%~25%
 */
import type { Item } from './items';

/** 法器六阶 */
export interface FaqiFull extends Item {
  tier: number;           // 1胎息 2练气 3筑基 4灵胚 5灵器 6灵宝
  tierName: string;
  grade: string;          // 法器/灵胚/灵器/灵宝
  type: string;           // 器型（剑/刀/阵旗/铃/瓶...）
  realmReq: number;       // 佩戴境界要求
  power: number;          // 原著威力值
  attackBonus: number;
  defenseBonus: number;
  spellBonus: number;
  acquire: string;        // [可炼·未得]/[机缘]/[族藏/佩用]
  owner: string;          // 原著流转
  yuehua?: number;        // 月华价（筑基法器需月华）
}

/** 神物谱条目 */
export interface ShenwuItem {
  id: string;
  name: string;
  cls: string;            // 类别·道统（法宝·玉真 / 位别·真炁 / 灵火·离火 ...）
  owner: string;
  desc: string;
}

/** 原著法器（${faqi.length} 件） */
export const FAQI_FULL: FaqiFull[] = [
${faqiEntries}
];

/** 神物谱（${shenwu.length} 项） */
export const SHENWU: ShenwuItem[] = [
${swEntries}
];

export function getFaqiFull(id: string): FaqiFull | undefined {
  return FAQI_FULL.find(f => f.id === id);
}

/** V3.0：装备法器战斗加成（普攻attackBonus/术法spellBonus/防御defenseBonus），兼容旧版三件法器 */
export function faqiBonusOf(weaponId?: string): { attack: number; defense: number; spell: number; name?: string } {
  if (!weaponId) return { attack: 0, defense: 0, spell: 0 };
  const f = getFaqiFull(weaponId);
  if (f) return { attack: f.attackBonus, defense: f.defenseBonus, spell: f.spellBonus, name: f.name };
  const legacy: Record<string, number> = { qingfeng: 4, yuehua: 8, taiyi: 16 };
  return { attack: legacy[weaponId] ?? 0, defense: 0, spell: 0 };
}

/** 按阶查询 */
export function faqiByTier(tier: number): FaqiFull[] {
  return FAQI_FULL.filter(f => f.tier === tier);
}
`;

fs.writeFileSync(OUT, out);
const byTier = {};
faqi.forEach(f => byTier[f.tierName] = (byTier[f.tierName] || 0) + 1);
console.log('✅ 法器六阶:', JSON.stringify(byTier), '共', faqi.length, '件；神物', shenwu.length, '项 →', path.relative(ROOT, OUT));
