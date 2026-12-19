/**
 * V3.6.1 事件交互补全 测试
 * 背景（用户反馈）：「推演事件中，妖兽来犯 和 行商交易，点击交互无反应」
 * 根因三处：
 *   ① combat 分支只写一行日志，**从未真正 startCombat**；且 action 写的是 `combat:snake`，
 *      而 NPC 实际 id 是 `snake_demon` —— 即使接上战斗也找不到敌人；
 *   ② trade 分支在灵石不足时静默 `if (canAfford)` 直接跳过，玩家点完什么也没发生；
 *   ③ 交互事件挂到 pendingEvent 后自动推演不暂停，下一个 tick（2s）推进时间并覆盖待决事件；
 *      且 `closeAllModals()` 会把 'event' 清出模态栈，弹窗不再渲染 —— 事件再无入口。
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const SRC = join(__dirname, '..', 'src');
const read = (p) => readFileSync(join(SRC, p), 'utf-8');

const eventStore = read('stores/event.ts');
const appVue = read('App.vue');
const sideBar = read('components/SideBar.vue');
const modalStack = read('engine/modalStack.ts');
const npcs = read('data/npcs.ts');

// ============================================================
// ① 妖兽来犯：真正进入战斗
// ============================================================
test('妖兽来犯：action 指向真实 NPC id（snake_demon），不再是找不到的 snake', () => {
  assert.match(eventStore, /action: 'combat:snake_demon'/);
  assert.doesNotMatch(eventStore, /action: 'combat:snake'/);
  // 该 id 必须真实存在于 npcs.ts
  assert.match(npcs, /id: 'snake_demon'/);
});

test('战斗补全：combat 分支调用 startCombat（不再只写日志）', () => {
  assert.match(eventStore, /import \{ useCombatStore \} from '\.\/combat'/);
  assert.match(eventStore, /useCombatStore\(\)\.startCombat\(enemyId\)/);
  // 旧实现只有日志的写法必须消失
  assert.doesNotMatch(eventStore, /触发战斗（由App\.vue监听）/);
});

test('战斗补全：简名兜底映射 + 敌人不存在/已死时给出反馈而非无声', () => {
  assert.match(eventStore, /const ENEMY_ALIAS: Record<string, string> = \{/);
  for (const alias of ['snake', 'tiger', 'bandit']) {
    assert.match(eventStore, new RegExp(`${alias}: '[a-z_]+'`), `缺简名映射 ${alias}`);
  }
  assert.match(eventStore, /对手未至，此事作罢/);
  assert.match(eventStore, /无人应战/);
});

test('镜像：敌人 id 解析（简名 → 真实 id）', () => {
  const ENEMY_ALIAS = { snake: 'snake_demon', tiger: 'tiger_demon', bandit: 'bandit' };
  const resolve = (t) => ENEMY_ALIAS[t] || t;
  assert.equal(resolve('snake'), 'snake_demon');
  assert.equal(resolve('snake_demon'), 'snake_demon');
  assert.equal(resolve('未知妖兽'), '未知妖兽');
});

// ============================================================
// ② 行商交易：可议价 + 余额不足有反馈 + 真实成交
// ============================================================
test('行商交易：灵石不足时给出明确反馈（不再静默跳过）', () => {
  assert.match(eventStore, /灵石不足：需 \$\{cost\}，你只有 \$\{player\.lingshi\}/);
  assert.doesNotMatch(eventStore, /if \(target === 'sheyuan' && player\.canAfford\(20\)\)/);
});

test('行商交易：价格由物品价推得，并支持 action 内议价（trade:item:cost）', () => {
  assert.match(eventStore, /const \[type, target, arg\] = action\.split\(':'\)/);
  assert.match(eventStore, /const price = item\.price \?\? 20/);
  assert.match(eventStore, /arg !== undefined \? Math\.max\(1, Math\.floor\(Number\(arg\) \|\| price\)\)/);
  // V3.9：行商摊货轮换——选项由 makeMerchantEvent 现抽生成（不再是写死的 trade:sheyuan:14）
  assert.match(eventStore, /export function makeMerchantEvent\(\): GameEvent/);
  assert.match(eventStore, /action: `trade:\$\{g\.id\}`/);                       // 熟客价（八折）
  assert.match(eventStore, /action: `trade:\$\{first\.id\}:\$\{haggleCost\}`/);   // 压价（六折）
  // 镜像议价规则
  const priceOf = (item, arg) => (arg !== undefined ? Math.max(1, Math.floor(Number(arg) || item.price)) : Math.max(1, Math.floor(item.price * 0.8)));
  assert.equal(priceOf({ price: 26 }, undefined), 20);   // 26 × 0.8
  assert.equal(priceOf({ price: 26 }, '14'), 14);
});

test('行商交易：成交写回灵石与物品，主动压价则声望 −1（默认八折不罚）', () => {
  assert.match(eventStore, /player\.spendLingshi\(cost\)/);
  assert.match(eventStore, /player\.addItem\(target, 1\)/);
  assert.match(eventStore, /if \(arg !== undefined && cost < price\) player\.gainReputation\(-1\)/);
  // 镜像：只有显式议价才扣声望
  const repDelta = (arg, cost, price) => (arg !== undefined && cost < price ? -1 : 0);
  assert.equal(repDelta(undefined, 20, 26), 0);   // 熟客价 20：不罚
  assert.equal(repDelta('14', 14, 26), -1);        // 压价 14：声望 −1
});

// ============================================================
// ③ 反馈可见化 + 推演不覆盖待决事件
// ============================================================
test('反馈可见化：handleAction 返回文案、resolveEvent 回传、App 以 Toast 提示', () => {
  assert.match(eventStore, /handleAction\(action: string\): string \| null/);
  assert.match(eventStore, /resolveEvent\(event: GameEvent, optionId: string\): string \| null/);
  assert.match(eventStore, /const feedback = opt\?\.action \? this\.handleAction\(opt\.action\) : null/);
  assert.match(eventStore, /return feedback;/);
  // App：先存选项原文（resolve 会清空 pendingEvent），再回传 Toast
  assert.match(appVue, /const feedback = event\.resolveEvent\(evt, optionId\)/);
  assert.match(appVue, /const msg = feedback \|\| \(optionId !== 'auto' \? opt\?\.consequence : ''\) \|\| ''/);
  assert.match(appVue, /if \(msg\) showToast\(msg\)/);
});

test('进入战斗即清弹窗：事件弹窗不会压在战斗界面上', () => {
  assert.match(appVue, /if \(combat\.inCombat\) closeAllModals\(\)/);
});

test('交互事件挂起即暂停推演（否则下一 tick 覆盖待决事件）', () => {
  assert.match(eventStore, /this\.pendingEvent = event;[\s\S]{0,240}?time\.pause\(\)/);
  assert.match(eventStore, /否则下一个 tick（2s）就会推进时间并覆盖待决事件/);
});

test('待决事件始终可处置：栈顶为 event，或栈中无更高优先模态时兜底渲染', () => {
  assert.match(appVue, /const showEventModal = computed/);
  // V3.22（A2-2）口径修正：待决事件改为**双通道**——关键事件（danger/warn + 真实分支）全屏打断，
  //   其余在事件流内就地处置。此处窗口放宽（允许换行与新增判断），断言本意不变：
  //   「待决事件存在 ⇒ 有确定入口；且模态被清出栈时仍兜底渲染」。
  assert.match(
    appVue,
    /!!event\.pendingEvent[\s\S]{0,160}?needsModalInterrupt\(event\.pendingEvent\)[\s\S]{0,160}?isTopModal\('event'\)\s*\|\|\s*topModal\(\) === null/,
  );
  assert.match(appVue, /<EventModal v-if="showEventModal"/);
});

test('待决事件的另一条通道：非关键事件在事件流内就地处置（入口必然存在）', () => {
  // 与上一条互补：needsModalInterrupt 为假时，事件流主屏的待决区 + 底栏角标共同构成出口。
  // 这条是 V3.6.1「点了没反应」事故防线在推演化改造后的延续。
  const stream = read('components/EventStreamView.vue');
  assert.match(stream, /pendingInline/, '事件流提供待决区');
  assert.match(stream, /EventCardBody/, '待决区复用同一渲染主体');
  const nav = read('components/BottomNav.vue');
  assert.match(nav, /nav-dot/, '底栏「事件」项有待决角标（防止在别的页错过）');
  const eventStore = read('stores/event.ts');
  assert.match(eventStore, /export function needsModalInterrupt/);
});

// ============================================================
// ④ 模态栈：清栈时不得清掉待决事件
// ============================================================
test('模态栈新增 closeAllModalsExcept / hasModal', () => {
  assert.match(modalStack, /export function closeAllModalsExcept\(keep: ModalId\[\]\)/);
  assert.match(modalStack, /export function hasModal\(id: ModalId\): boolean/);
  // 镜像语义：保留指定模态
  const closeAllExcept = (stack, keep) => stack.filter(id => keep.includes(id));
  assert.deepEqual(closeAllExcept(['game', 'event', 'shop'], ['event']), ['event']);
  assert.deepEqual(closeAllExcept(['ff'], ['event']), []);
});

test('侧栏推进时间/打开推演：保留待决事件弹窗', () => {
  assert.match(sideBar, /import \{ closeAllModalsExcept \} from '\.\.\/engine\/modalStack'/);
  const hits = (sideBar.match(/closeAllModalsExcept\(\['event'\]\)/g) || []).length;
  assert.equal(hits, 2, '推进时间与闭关推演两处都应保留待决事件');
  assert.doesNotMatch(sideBar, /closeAllModals\(\)/);
});

test('每日事件内容与后果一致：妖兽/行商两个事件的选项后果描述与实际动作相符', () => {
  assert.match(eventStore, /title: '妖兽犯境'/);
  assert.match(eventStore, /进入战斗（可获妖兽材料）/);
  assert.match(eventStore, /title: '路遇行商'/);
  // V3.9：行商后果文案随摊货现生成（丹药/法器皆可），故断言其结构与口径而非某个写死的物品
  assert.match(eventStore, /consequence: `灵石 −\$\{cost\} · 得\$\{g\.name\}/);
  assert.match(eventStore, /灵石 −\$\{haggleCost\} · 行商不悦（声望 −1）/);
  // 担中之物取自丹药 + 法器两池
  assert.match(eventStore, /i\.category === 'dan' && \(i\.price \?\? 0\) >= 20/);
  assert.match(eventStore, /FAQI_FULL\.filter\(f => f\.tier <= 4/);
});
