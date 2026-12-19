#!/usr/bin/env node
/**
 * audit-scenes.mjs — 场景设计与场景路由审计（静态图分析，非源码镜像测试）
 *
 * 背景：场景层存在「两条并行路由通道」——
 *   ① exits 图（SideBar「可前往」/ MapView「可达场景」）
 *   ② 地图势力 sceneId 直连（MapView 世界舆图点击）
 * 两者互不校验 ⇒ exits 单向、孤岛场景、动作表缺失等问题不会在运行时报错，只会静默降级。
 * 本脚本把这类「配而不用 / 不可达」一次性列出，作为场景增改后的回归检查。
 *
 * 分段：
 *   1 exits 悬空　2 exits 单向　3 死地　4 入口覆盖（含完全不可达）　5 exits BFS 可达
 *   6 动作表覆盖　7 realmReq 合法层　8 NPC 落位　9 任务 enter_scene 目标　10 地图 sceneId
 *   11 子场景 id 跨场景重名　12 子场景动作处理路径　**13 可达性回归（V3.30 新增，门禁）**
 *
 * 【V3.30 强化：从"一次性体检"升级为"回归门禁"】
 * 教训：可达性此前**从未被断言过**，于是 6 个场景（含终局决战地「落霞山」）静默不可达达 8 个版本。
 * 本次把三件事钉死：① 段 4「完全不可达」保持 ERROR；② 段 11 重名从 WARN 升为 **ERROR**；
 * ③ 新增段 13 把「有效可达覆盖率」变成 ERROR 级回归断言。
 *
 * 用法：npm run audit:scenes   （退出码 1 = 存在 ERROR 级问题）
 */
import { build } from 'esbuild';
import { mkdtempSync, writeFileSync, rmSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const P = (r) => join(ROOT, r).replace(/\\/g, '/');

const tmp = mkdtempSync(join(ROOT, '.audit-scenes-'));
const entry = join(tmp, 'entry.ts');
writeFileSync(entry, `
export * as scenes from '${P('src/data/scenes.ts')}';
export * as actions from '${P('src/data/scene_actions.ts')}';
export * as npcs from '${P('src/data/npcs.ts')}';
export * as quests from '${P('src/data/quests.ts')}';
export * as fcfg from '${P('src/data/faction-config.ts')}';
export * as map from '${P('src/data/map.ts')}';
export * as realms from '${P('src/data/realms.ts')}';
export * as shops from '${P('src/data/shops.ts')}';
`);
await build({
  entryPoints: [entry], bundle: true, outfile: join(tmp, 'b.mjs'), format: 'esm',
  platform: 'node', logLevel: 'silent', alias: { '@': P('src') },
});
const M = await import(pathToFileURL(join(tmp, 'b.mjs')).href);

const SCENES = M.scenes.SCENES;
const SCENE_ACTIONS = M.actions.SCENE_ACTIONS;
const NPCS = M.npcs.NPCS;
const MAP_FACTIONS = M.map.MAP_FACTIONS;
const realmName = M.realms.realmName;
const VALID_LEVELS = M.realms.REALMS.map(r => r.level);

const byId = new Map(SCENES.map(s => [s.id, s]));
const ids = new Set(byId.keys());
let ERR = 0, WARN = 0;
const err = (t) => { ERR++; console.log('  ✗ ' + t); };
const warn = (t) => { WARN++; console.log('  ! ' + t); };
const head = (t) => console.log('\n' + '─'.repeat(66) + '\n' + t);

console.log('场景图审计 —— ' + SCENES.length + ' 场景 / ' + Object.keys(SCENE_ACTIONS).length
  + ' 动作表 / ' + NPCS.length + ' NPC');

// ── 1. exits 悬空引用 ────────────────────────────────────────────
head('1. exits 是否指向真实场景');
let n = 0;
for (const s of SCENES) for (const e of s.exits) if (!ids.has(e)) { err(s.id + ' → ' + e + '（不存在）'); n++; }
if (!n) console.log('  ✓ 无悬空引用');

// ── 2. exits 对称性 ─────────────────────────────────────────────
head('2. exits 单向边（A→B 有、B→A 无）');
n = 0;
for (const s of SCENES) for (const e of s.exits) {
  const t = byId.get(e); if (!t) continue;
  if (!t.exits.includes(s.id)) { warn(s.id + '(' + s.name + ') → ' + e + '(' + t.name + ') 无回程'); n++; }
}
console.log(n ? '  共 ' + n + ' 条单向边（SideBar 侧不可逆，地图页可绕）' : '  ✓ 全部双向');

// ── 3. 死地 ─────────────────────────────────────────────────────
head('3. 死地（exits 为空：进入后 SideBar「无路可走」）');
n = 0;
for (const s of SCENES) if (!s.exits.length) { warn(s.id + '（' + s.name + '）realmReq=' + s.realmReq); n++; }
if (!n) console.log('  ✓ 无');

// ── 4/5. 可达性 ─────────────────────────────────────────────────
head('4. 入口覆盖（exits 入边 / 地图 sceneId / 开局出身）');
const indeg = new Map(SCENES.map(s => [s.id, 0]));
for (const s of SCENES) for (const e of s.exits) if (indeg.has(e)) indeg.set(e, indeg.get(e) + 1);
const origins = new Set();
const CFG = M.fcfg.FACTION_CONFIGS || M.fcfg.FACTION_CONFIG || {};
for (const k of Object.keys(CFG)) if (CFG[k]?.location) origins.add(CFG[k].location);
const mapLinked = new Set(MAP_FACTIONS.filter(f => f.sceneId).map(f => f.sceneId));
console.log('  开局出身场景：' + ([...origins].join(', ') || '(未取到)'));
console.log('  地图挂载场景：' + mapLinked.size + ' / ' + SCENES.length);
n = 0;
for (const s of SCENES) {
  if (indeg.get(s.id) > 0 || origins.has(s.id)) continue;
  if (mapLinked.has(s.id)) { warn(s.id + '（' + s.name + '）无 exits 入边，仅地图页可达'); n++; }
  else { err(s.id + '（' + s.name + '）完全不可达：无 exits 入边、未挂地图 sceneId'); n++; }
}
if (!n) console.log('  ✓ 每个场景都有入口');

head('5. exits 图 BFS 可达性（起点 = 望月湖本宅）');
const seen = new Set(['wangyue_home']); const q = ['wangyue_home'];
while (q.length) { const c = q.shift(); for (const e of (byId.get(c)?.exits || [])) if (!seen.has(e) && ids.has(e)) { seen.add(e); q.push(e); } }
console.log('  可达 ' + seen.size + '/' + SCENES.length + '；不可达：'
  + SCENES.filter(s => !seen.has(s.id)).map(s => s.id).join(', '));

// ── 6. 动作表覆盖 ────────────────────────────────────────────────
head('6. 场景动作表覆盖');
const noAct = SCENES.filter(s => !SCENE_ACTIONS[s.id]).map(s => s.id);
console.log(noAct.length ? '  ! 无动作表（进入后仅「修炼/月华灌顶」可用）：' + noAct.join(', ') : '  ✓ 全部有动作表');
if (noAct.length) WARN++;
const orphanAct = Object.keys(SCENE_ACTIONS).filter(k => !ids.has(k));
if (orphanAct.length) err('动作表孤儿：' + orphanAct.join(', '));
else console.log('  ✓ 无动作表孤儿');

/**
 * V3.30：`hasGather` / `hasCombat` 这两个场景标志此前**只被 SceneView 的一句提示条件消费**，
 * 而那句条件本身是错的（会压制提示、造成空壳场景静默留白），修掉之后它们就成了零访问字段。
 * 但它们**有真实信息量**——「声明此处可采集/可战斗，却没有动作表」正是数据不一致。
 * 故此处把它们接成不变量：让标志变成**载荷**，而不是被删掉的孤儿。
 */
const flagNoTable = SCENES
  .filter(s => (s.hasGather || s.hasCombat) && !SCENE_ACTIONS[s.id])
  .map(s => s.id + '(' + [s.hasGather && 'hasGather', s.hasCombat && 'hasCombat'].filter(Boolean).join('+') + ')');
if (flagNoTable.length) {
  warn('声明了可采集/可战斗却无动作表（玩家进去只有「修炼」，属内容缺口）：' + flagNoTable.join(', '));
  WARN++;
} else {
  console.log('  ✓ 声明 hasGather/hasCombat 的场景都有动作表');
}

// ── 7. realmReq 口径 ────────────────────────────────────────────
head('7. realmReq 是否落在合法境界层级 ' + JSON.stringify(VALID_LEVELS));
n = 0;
for (const s of SCENES) if (!VALID_LEVELS.includes(s.realmReq)) {
  err(s.id + ' realmReq=' + s.realmReq + ' 非法层 → 文案显示「' + realmName(s.realmReq)
    + '」，实际门槛等价 realm≥' + s.realmReq + '（即 ' + realmName(Math.max(s.realmReq, 7)) + ' 起）');
  n++;
}
if (!n) console.log('  ✓ 全部合法');

// ── 8. NPC 落位 ─────────────────────────────────────────────────
head('8. NPC.location / lair 是否落在真实场景或子场景');
const subIds = new Set();
for (const s of SCENES) for (const sub of s.subScenes || []) subIds.add(sub.id);
n = 0;
for (const npc of NPCS) for (const k of ['location', 'lair']) {
  const v = npc[k];
  if (v && !ids.has(v) && !subIds.has(v)) { err(npc.id + '(' + npc.name + ') ' + k + '=' + v); n++; }
}
if (!n) console.log('  ✓ 全部合法');

// ── 9. 任务场景目标 ─────────────────────────────────────────────
head('9. 任务 enter_scene 目标合法性');
const ALL_QUESTS = M.quests.ALL_QUESTS || [];
n = 0;
for (const qu of ALL_QUESTS) for (const st of qu.steps || []) {
  const t = st.target || st.sceneId;
  if (t && (st.type === 'enter_scene' || st.type === 'scene') && !ids.has(t)) { err(qu.id + ' step → ' + t); n++; }
}
console.log(n ? '' : '  ✓ 扫描 ' + ALL_QUESTS.length + ' 个任务，目标均存在');

// ── 10. 地图 sceneId 一致性 ─────────────────────────────────────
head('10. 地图势力 sceneId 一致性');
n = 0;
for (const f of MAP_FACTIONS) if (f.sceneId && !ids.has(f.sceneId)) { err(f.id + '(' + f.name + ') → ' + f.sceneId); n++; }
if (!n) console.log('  ✓ 地图 sceneId 全部存在');
const noMap = SCENES.filter(s => !mapLinked.has(s.id)).map(s => s.id);
console.log('  未挂地图的场景（只能经 exits/SideBar 走）：' + (noMap.join(', ') || '无'));

// ── 11. 子场景 id 重名 ──────────────────────────────────────────
head('11. 子场景 id 跨场景重名（enter_scene 钩子按 id 匹配会串台）');
const subOwner = new Map();
for (const s of SCENES) for (const sub of s.subScenes || []) {
  if (!subOwner.has(sub.id)) subOwner.set(sub.id, []);
  subOwner.get(sub.id).push(s.id);
}
n = 0;
for (const [id, owners] of subOwner) if (owners.length > 1) { err(id + ' ← ' + owners.join(' / ')); n++; }
if (!n) console.log('  ✓ 无重名');
else console.log('    ⇒ 重名会让 enter_scene 钩子串台（在任意同名子场景都能满足任务步骤）；修法是子场景 id 全局唯一化');

// ── 12. 子场景动作处理路径 ──────────────────────────────────────
head('12. 子场景动作处理覆盖率');
/**
 * 「拜见X」类动作走 SceneView 的**前缀通用分支**（`action.startsWith('拜见')` → 取本场景最高境界非敌对 NPC）。
 * 本脚本原先不认这条规则，把 6 个「拜见…」误报成"无处理路径"——**审计工具自身的误报**。
 * 这里**读取组件源码来确认该分支仍在**：分支若被删，前缀豁免立即失效（规则不会腐烂）。
 */
// 段 12 的判定**全部从组件源码派生**（手工白名单/手抄映射必然腐烂 —— 本项目已因此误报两轮）
const sceneViewSrc = (() => {
  try { return readFileSync(P('src/components/SceneView.vue'), 'utf8'); } catch { return ''; }
})();
const PREFIX_BRANCH = /startsWith\('拜见'\)/.test(sceneViewSrc) ? '拜见' : null;
if (PREFIX_BRANCH) console.log('  · 已识别「拜见X」前缀通用分支（SceneView 内存在 startsWith 判定）');
else warn('SceneView 的「拜见X」前缀通用分支不见了 —— 各门派场景的「拜见…」动作会变成死按钮');
/**
 * 全局「动作文案 → 动作 id」映射**也从组件源码派生**（原先在本脚本里手抄了一份，
 * 少抄了 V3.17/V3.19 新增的「参悟升阳府」「祀妖」⇒ 又一处误报）。
 * 与 components/SceneView.vue 的 `SUB_TO_SCENE_ACTION` 保持同源，杜绝两份清单漂移。
 */
const SUB_MAP_SRC = (sceneViewSrc.match(/const SUB_TO_SCENE_ACTION[^{]*\{([\s\S]*?)\n\};/) || [])[1] || '';
const SUB_TO_SCENE_ACTION = Object.fromEntries(
  [...SUB_MAP_SRC.matchAll(/'([^']+)':\s*'([^']+)'/g)].map(m => [m[1], m[2]]),
);
if (!Object.keys(SUB_TO_SCENE_ACTION).length) {
  warn('未能从 SceneView 派生出 SUB_TO_SCENE_ACTION（正则可能失效）—— 请先修本脚本');
}
/**
 * 「已处理动作」集合**从 SceneView 源码派生**，不再手工维护白名单。
 *
 * 教训（V3.30）：原先是一串手写常量，结果组件早已实现 37 个 `case`，白名单却只列了一半
 * ⇒ 段 12 报出 24 处"无处理路径"，其中大半是**审计自身的误报**（与「拜见X」同一类病）。
 * 手工白名单必然腐烂，故改为：`doSubAction` 的 case 标签 + 任务类数组 + 商店映射 + 场景动作映射。
 */
const subFnSrc = (sceneViewSrc.match(/function doSubAction[\s\S]*?\n\}/) || [''])[0];
const CASES = new Set([...subFnSrc.matchAll(/case '([^']+)'/g)].map(m => m[1]));
const QUEST_ACTIONS = new Set(
  [...subFnSrc.matchAll(/\[[^\]]*'领取任务'[^\]]*\]/g)]
    .flatMap(m => [...m[0].matchAll(/'([^']+)'/g)].map(x => x[1])),
);
if (CASES.size < 10 || !sceneViewSrc) {
  warn('未能从 SceneView 派生出动作分支（正则可能失效）—— section 12 的结论不可信，请先修本脚本');
}
const HANDLED = new Set([
  ...CASES,
  ...QUEST_ACTIONS,
  ...Object.keys(M.shops.ACTION_TO_SHOP || {}),
  ...Object.keys(SUB_TO_SCENE_ACTION),
]);
console.log('  · 已处理动作集合：由组件源码派生 ' + CASES.size + ' 个 case + '
  + QUEST_ACTIONS.size + ' 个任务类 + 商店 ' + Object.keys(M.shops.ACTION_TO_SHOP || {}).length
  + ' + 场景动作 ' + Object.keys(SUB_TO_SCENE_ACTION).length);
const all = new Map();
for (const s of SCENES) for (const sub of s.subScenes || []) for (const act of sub.actions) {
  if (!all.has(act)) all.set(act, []);
  all.get(act).push(s.id + '/' + sub.id);
}
console.log('  动作字符串 ' + all.size + ' 种 / 共 '
  + [...all.values()].reduce((x, y) => x + y.length, 0) + ' 处');
// V3.30：SceneView 的子场景动作已改为**三段式解析**——
//   ① 本场景动作表里的同名动作 → ② 全局映射但**该 id 必须在本场景存在** → ③ 可读提示
// 本段同步该口径（旧口径会把第 ③ 类一律报成「玩家看到动作不存在」，已不成立），
// 并**另加两条硬不变量**防映射表腐烂。
const localActions = (sid) => SCENE_ACTIONS[sid] || [];
const localHasId = (sid, id) => localActions(sid).some(x => x.id === id);
const localHasName = (sid, name) => localActions(sid).some(x => x.name === name);

// 段 12-a：全局映射的每个 id 必须至少存在于一个场景（否则是腐烂的死 id）
n = 0;
for (const [label, id] of Object.entries(SUB_TO_SCENE_ACTION)) {
  if (!SCENES.some(s => localHasId(s.id, id))) {
    err('SUB_TO_SCENE_ACTION 的「' + label + '」→ ' + id + ' 在任何场景动作表里都不存在（死映射）'); n++;
  }
}
if (!n) console.log('  ✓ 全局映射的 id 均至少在一个场景存在');

// 段 12-b：逐处判定可解析性（③ 类会给出明确提示，故为 WARN，但必须可见 —— 它们是内容缺口清单）
const unresolved = [];
for (const [act, locs] of all) {
  for (const loc of locs) {
    const sid = loc.split('/')[0];
    if (localHasName(sid, act)) continue;                    // ①
    const mapped = SUB_TO_SCENE_ACTION[act];
    if (mapped && localHasId(sid, mapped)) continue;         // ②
    if (PREFIX_BRANCH && act.startsWith(PREFIX_BRANCH)) continue;  // 前缀通用分支
    if (HANDLED.has(act)) continue;                          // 专项/商店/任务分支
    unresolved.push(act + '@' + loc);
  }
}
if (unresolved.length) {
  warn('本场景无对应动作、将给出「此处不宜…」提示（不是死按钮，但属内容缺口，共 '
    + unresolved.length + ' 处）：' + unresolved.join('、'));
} else {
  console.log('  ✓ 所有子场景动作都有落地实现');
}

// ── 13. 可达性回归（V3.30 新增 · 门禁）─────────────────────────
head('13. 可达性回归（门禁）：有效可达覆盖率');
// 有效可达 = exits BFS ∪ 地图 sceneId 直连 ∪ 开局出身场景（三者任一即"玩家到得了"）
const effective = new Set([...seen, ...mapLinked, ...origins]);
const EFFECTIVE_MIN = 24;
console.log('  有效可达 ' + effective.size + ' / ' + SCENES.length
  + '（exits BFS ' + seen.size + ' ｜ 地图直连 ' + mapLinked.size + ' ｜ 开局出身 ' + origins.size + '）');
if (effective.size < EFFECTIVE_MIN) {
  err('有效可达场景仅 ' + effective.size + '/' + SCENES.length + '，低于门槛 ' + EFFECTIVE_MIN
    + ' —— 有场景玩家到不了（可达性此前从未被断言，故曾静默烂掉 8 个版本）');
} else {
  console.log('  ✓ 有效可达 ≥ ' + EFFECTIVE_MIN + '（新增场景请补 exits 入边或地图 sceneId）');
}

// ── 汇总 ────────────────────────────────────────────────────────
console.log('\n' + '═'.repeat(66));
console.log('汇总：ERROR ' + ERR + ' / WARN ' + WARN);
console.log('═'.repeat(66));
try { rmSync(tmp, { recursive: true, force: true }); } catch { /* noop */ }
process.exit(ERR ? 1 : 0);
