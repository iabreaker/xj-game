<template>
  <div class="xuanjian-game">
    <WangyuePanel v-if="!showTitle && player.wangyue" :key="chapterInstance"
      :saved="chapterSaved" @checkpoint="saveChapter" @slots="openSaveSlots"
      @restore="restoreCode" @title="returnTitle" />
    <TopBar v-if="!showTitle && !player.wangyue" @page="onPageChange" />
    <div class="main" v-if="!showTitle && !player.wangyue">
      <SideBar />
      <div class="content">
        <component :is="currentView" @action="onAction" />
      </div>
    </div>
    <BottomNav v-if="!showTitle && !player.wangyue" :page="currentPage" @page="onPageChange" />
    <TitleScreen v-if="showTitle" @start="startGame" @continue="continueGame" @resume="resumeChapter" @restore="restoreCode" />

    <!-- 游戏内Modal弹窗（替代浏览器alert）——V3.4 统一走模态栈，仅栈顶渲染 -->
    <GameModal v-if="modal.show && isTopModal('game')" :title="modal.title" :message="modal.message" :options="modal.options" @close="closeModal" @select="onModalSelect" />

    <!-- 事件弹窗（V3.6.1：待决事件必须始终可处置——栈顶为它，或栈中无更高优先模态时兜底渲染） -->
    <EventModal v-if="showEventModal" :event="event.pendingEvent!" @resolve="onEventResolve" />

    <!-- 对话框 -->
    <DialogueModal v-if="dialogue.active && isTopModal('dialogue')" :dialogue="dialogue" @select="onDialogueSelect" @close="closeDialogue" />

    <!-- 商店弹窗（V2.6） -->
    <ShopModal v-if="shop.show && isTopModal('shop')" :shopId="shop.shopId" :initialTab="shop.tab" @close="closeShop" />

    <!-- 输入框弹窗（V3.4：替代 window.prompt，T-007） -->
    <PromptModal v-if="prompt.show && isTopModal('prompt')" :title="prompt.title" :message="prompt.message" :placeholder="prompt.placeholder" :confirmText="prompt.confirmText" @confirm="onPromptConfirm" @cancel="closePrompt" />

    <!-- V3.5：闭关推演结算页（GDD-11 §4.3） -->
    <FastForwardModal v-if="ff.show && isTopModal('ff')" @close="closeFastForward" />

    <!-- V3.22（A0-2）：本地槽位存档 / 读档面板 -->
    <SaveSlotModal v-if="savePanel.show && isTopModal('save')" @close="closeSaveSlots" />

    <!-- Toast提示 -->
    <ToastBox :toasts="toasts" />

    <!-- V3.9：推演中事件流（右上角——自动流动/闭关推演期间的事件不打断视野） -->
    <AutoFeed v-if="!showTitle && !player.wangyue" />

    <!-- V2.12 开发者修改器（URL ?dev=1 或 localStorage xj_dev=1 开启） -->
    <DevPanel v-if="!player.wangyue" />
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed, onMounted, onUnmounted, watch, defineAsyncComponent } from 'vue';
import TopBar from './components/TopBar.vue';
import SideBar from './components/SideBar.vue';
import BottomNav from './components/BottomNav.vue';
import TitleScreen from './components/TitleScreen.vue';
// V3.26（阶段 D / D1）：世界轨道（默认剧本）
import { DEFAULT_TRACK, type Track } from './engine/track';
import WangyuePanel from './components/WangyuePanel.vue';
import { checkpoint, readChapter } from './engine/chapter_saves';
import { importSaveCode } from './engine/save';
import { applySnapshot } from './engine/snapshot';
import { startNewGame, type Opening } from './engine/new_game';
import DialogueModal from './components/DialogueModal.vue';
import ToastBox from './components/ToastBox.vue';
import GameModal from './components/GameModal.vue';
import EventModal from './components/EventModal.vue';
import SceneView from './components/SceneView.vue';
import EventStreamView from './components/EventStreamView.vue';
import CombatView from './components/CombatView.vue';
import LogPanel from './components/LogPanel.vue';
import CharacterPanel from './components/CharacterPanel.vue';
import QuestPanel from './components/QuestPanel.vue';
import ShopModal from './components/ShopModal.vue';
import PromptModal from './components/PromptModal.vue';
import FastForwardModal from './components/FastForwardModal.vue';
import SaveSlotModal from './components/SaveSlotModal.vue';
import AutoFeed from './components/AutoFeed.vue';

/**
 * V3.30 · 首屏分包：以下面板改为**按需加载**（defineAsyncComponent）。
 *
 * 判据：玩家可能整局都不打开它们，却要为它们付解析成本。以 esbuild 单模块实测，
 * 数据层是包体绝对大头（神通表 + 功法表两块即约主包 39%），而它们只在面板里用。
 * 另有附带收益：`MapView` 用 `?raw` 内联了 64KB 水墨舆图 SVG —— 它一旦懒加载，
 * 这份 SVG 自动移出主包，无需单独改造。
 *
 * ⚠ 保持静态 import 的是**首屏必需**（顶/侧/底栏、标题页、事件流）与**高频交互**（场景、纪事、
 *   角色、任务、战斗、各弹窗）。把它们也拆开只会引入加载闪烁，不换来多少体积。
 * ⚠ 若将来新增面板，请按同一判据决定放哪一组，并同步 `scripts/check-bundle.mjs` 的门槛断言。
 */
const CultivationPanel = defineAsyncComponent(() => import('./components/CultivationPanel.vue'));
const InventoryPanel = defineAsyncComponent(() => import('./components/InventoryPanel.vue'));
const MirrorView = defineAsyncComponent(() => import('./components/MirrorView.vue'));
const MapView = defineAsyncComponent(() => import('./components/MapView.vue'));
const FactionPanel = defineAsyncComponent(() => import('./components/FactionPanel.vue'));
const DevPanel = defineAsyncComponent(() => import('./components/DevPanel.vue'));
import { pushModal, popModal, closeAllModals, isTopModal, topModal } from './engine/modalStack';
import { usePlayerStore } from './stores/player';
import { useCombatStore } from './stores/combat';
import { useTimeStore } from './stores/time';
import { useEventStore, needsModalInterrupt } from './stores/event';
import { useQuestStore } from './stores/quest';
import type { FactionId } from './data/faction-config';
import { getDaoTong } from './data/daotong';
import { continueFromSlot } from './engine/snapshot';
// V3.23（阶段 B · 1.8）：页签解锁表——切页守门与"新开启"播报共用的唯一口径
import { unlockedTabsAt, isTabUnlocked, lockedHintOf } from './data/ui_unlock';
import { generateFirstMeeting, handleDialogueOption, type Dialogue } from './engine/dialogue';
import { getNPCRuntimes, type NPCRuntime } from './engine/npc_ai';
import { cultivate, moonBath } from './engine/cultivation';
import { notifyQuest } from './engine/quest_hooks';
import type { DialogueOption } from './stores/types';

const player = usePlayerStore();
const combat = useCombatStore();
const time = useTimeStore();
const event = useEventStore();
const quest = useQuestStore();

const showTitle = ref(true);
const chapterInstance = ref(0);
const chapterSaved = ref(false);
let chapterKey = '';
function saveChapter() {
  const key = checkpoint(chapterKey);
  chapterSaved.value = !!key;
  if (key) chapterKey = key;
}
function resumeChapter(key: string) {
  const r = applySnapshot(readChapter(key));
  if (!r.ok) return showModal('读档失败', r.msg);
  onSaveLoaded(r.msg, r);
  chapterKey = key;
  chapterSaved.value = true;
}
function restoreCode() {
  showPrompt('恢复存档', '粘贴 XJ1 存档码', code => {
    const snap = importSaveCode(code.trim());
    if (!snap) return showModal('恢复失败', '请检查存档码是否完整。');
    const r = applySnapshot(snap);
    if (!r.ok) return showModal('恢复失败', r.msg);
    onSaveLoaded(r.msg, r);
  }, 'XJ1.…', '恢复');
}
function clearSessionUI() {
  closeAllModals();
  dialogue.active = modal.show = prompt.show = ff.show = shop.show = savePanel.show = false;
  modal.callback = prompt.onConfirm = null;
  currentPage.value = 'stream';
  toasts.length = 0;
  endingShown.value = false;
  chapterKey = '';
  chapterSaved.value = false;
  chapterInstance.value++;
}
function returnTitle() {
  const leave = () => {
    time.pause();
    clearSessionUI();
    event.hydrateRuntime();
    showTitle.value = true;
  };
  if (player.wangyue && !chapterSaved.value) {
    showModal('返回标题', '本局尚未在此设备单独保存。可以先用存档码备份。', [
      { id: 'cancel', text: '留下' }, { id: 'leave', text: '返回标题' },
    ], id => { if (id === 'leave') leave(); });
  } else leave();
}
/**
 * V3.22（A3-3）：**首屏改为事件流**——本作主轴从「场景驱动」切换为「推演驱动」
 * （用户意见 1：走推演 + 支线；1.6：事件页作为主页面）。
 * 场景页**保留且仍可达**（底栏「场景」与事件条目内跳转）——降级 ≠ 移除：
 * `check:auto` §[16] 的玩家可见性闸门要求每个能力仍有 UI 调用点。
 */
const currentPage = ref('stream');
const toasts = reactive<string[]>([]);
const dialogue = reactive<{ active: boolean; data: Dialogue | null }>({ active: false, data: null });

// 商店弹窗（V2.6：功法/丹药/物品购买出售）
const shop = reactive<{ show: boolean; shopId: string; tab: 'buy' | 'sell' }>({ show: false, shopId: 'fangshi', tab: 'buy' });

// 游戏内Modal（替代浏览器alert）
const modal = reactive({
  show: false,
  title: '',
  message: '',
  options: [] as { id: string; text: string }[],
  callback: null as ((id: string) => void) | null,
});

// V3.4：输入框弹窗（替代 window.prompt，T-007）
const prompt = reactive({
  show: false,
  title: '',
  message: '',
  placeholder: '',
  confirmText: '确定',
  onConfirm: null as ((value: string) => void) | null,
});

// V3.5：闭关推演结算页（GDD-11 §4.3）
const ff = reactive({ show: false });

// V3.22（A0-2）：本地槽位存档面板
const savePanel = reactive({ show: false });

function openSaveSlots() {
  savePanel.show = true;
  pushModal('save');
}
function closeSaveSlots() {
  savePanel.show = false;
  popModal('save');
}

/**
 * V3.22（A0-2）：读档成功后的收尾（由 SaveSlotModal 经 `__APP__.onSaveLoaded` 回调）。
 * ⚠ 刻意**不复用 `startGame`**——后者会初始化角色、按出身接取主线并触发开窍，
 *   在已有存档上再跑一遍就是 V3.10 测评 BUG-02（主线并行 / 任务状态污染）的成因。
 */
function onSaveLoaded(msg: string, info?: { legacy: boolean; npcFromArchive: boolean; deferredDropped: string[] }) {
  clearSessionUI();
  // NPC 注册表已由 applySnapshot → restoreNPCRuntime 接管；此处只同步组件侧引用与任务处理器
  npcRuntimes.value = getNPCRuntimes() || {};
  quest.init();
  showTitle.value = false;
  // V3.32（批次1）：读档诊断（旧档兜底 / NPC 重建 / 顺延丢弃）此前只 toast 首行 ⇒ 结构化字段被丢弃。
  //   有诊断信息时展示 applySnapshot 的完整说明（msg 已含全部提示，不另造文案），否则维持首行轻提示。
  const hasDiagnostics = !!info && (info.legacy || !info.npcFromArchive || info.deferredDropped.length > 0);
  if (!player.wangyue && player.realm > 0 && !player.gongfa && player.gongfaLearned.length) {
    showModal('请核对旧档主修', msg + '\n\n存档里有已学功法，缺少主修记录。请到修炼页点选当时的主修功法，核对后再保存。', [
      { id: 'go', text: '去核对' }, { id: 'later', text: '稍后' },
    ], id => { if (id === 'go') onPageChange('cultivation'); });
  } else if (hasDiagnostics) showModal('读档提示', msg);
  else showToast(msg.split('\n')[0]);
}

/** V3.22（A0-2）：标题页「继续修仙」——从本地槽位恢复 */
async function continueGame(slotId: number) {
  const r = await continueFromSlot(slotId);
  if (!r.ok) {
    showModal('读取失败', r.msg);
    return;
  }
  onSaveLoaded(r.msg, { legacy: r.legacy, npcFromArchive: r.npcFromArchive, deferredDropped: r.deferredDropped });
}

// NPC运行时状态
const npcRuntimes = ref<Record<string, NPCRuntime>>({});

const currentView = computed(() => {
  if (combat.inCombat) return CombatView;
  switch (currentPage.value) {
    case 'stream': return EventStreamView;
    case 'scene': return SceneView;
    case 'cultivation': return CultivationPanel;
    case 'inventory': return InventoryPanel;
    case 'mirror': return MirrorView;
    case 'map': return MapView;
    case 'log': return LogPanel;
    case 'character': return CharacterPanel;
    case 'quest': return QuestPanel;
    case 'faction': return FactionPanel;
    // V3.6：历史页取消（内容并入「玄鉴纪事·太古前尘」）；'history' 兜底回纪事
    case 'history': return LogPanel;
    default: return SceneView;
  }
});

function startGame(name: string, faction: FactionId, track: Track = DEFAULT_TRACK, mode: Opening = 'classic') {
  clearSessionUI();
  const opening = startNewGame(name, faction, track, mode);
  if (!opening) {
    showToast('当前出身与世界轨道不符，请重新选择。');
    return;
  }
  npcRuntimes.value = opening.npcRuntimes;
  showTitle.value = false;
  if (player.wangyue) saveChapter();
  else showToast(opening.intro);
}

// V2.4 身陨处理（总纲§7.3：求金不成即死）
watch(() => player.dead, (dead) => {
  if (dead) {
    showModal('身陨', `${player.deathReason || '身死道消'}。\n\n${player.name}的一生止于第${player.year}年，${player.age}岁。\n镜照天地，再无此人。`, [{ id: 'restart', text: '转世重修' }], () => {
      window.location.reload();
    });
  }
});

// V3.4（T-013）：结局分支与回溯——完成最终主线 q6_1 后展示结局回顾
const endingShown = ref(false);
watch(() => player.completedQuests.includes('q6_1'), (done) => {
  if (done && !endingShown.value) {
    endingShown.value = true;
    showEnding();
  }
});

/** V3.4（T-013）：按道统/声望给出结局分支 + 回顾统计 */
function endingBranch(): string {
  const daoMap: Record<string, string> = {
    taiyin: '太阴证道——潜藏之极，避一切灾劫',
    kanshui: '坎水归海——浩瀚无涯，习险而守正',
    duijin: '兑金斩虚——森冷金铁，斩一切虚妄',
    lushui: '渌水浮沉——清浊自分，隔绝灵识',
    ziqi: '紫气东来——修内重德，善百艺而登仙',
    hanqi: '寒炁凝玄——南海极寒，并火相激',
  };
  // V3.17（T12 勘误）：原为「证道飞升——己心代天心」——「以己心代天心」是**金丹**证果的原著口径
  // （孔玉语），用作通用结局兜底会张冠李戴；此处改为中性表述，不借用任一境界的专属法门语。
  let branch = daoMap[player.dao || ''] || '证道飞升——道果自成';
  if (player.reputation >= 200) branch += '（名满天下）';
  else if (player.reputation < 50) branch += '（隐迹江湖）';
  return branch;
}

function showEnding() {
  const eventCount = player.log.filter(l => l.type === 'event' || l.type === 'social' || l.type === 'combat').length;
  const daoName = player.dao ? (getDaoTong(player.dao)?.name || '—') : '—';
  // V3.21（T11）：结局表接入——「道胎证道」等终局条目由 data/endings.ts 统一判定
  //   （此前终章只有道统分支一句，道胎这一路的终局无处落账）
  const ending = player.endingNow();
  const endingLine = `【终局】${ending.name} —— ${ending.text}`;
  showModal('终章 · 问道', `${endingLine}\n\n你以 ${player.age} 岁之龄，历 ${eventCount} 余事，行至道之彼岸。\n\n【道途】${endingBranch()}\n\n——— 镜中回望 ———\n道统：${daoName}\n道号：${player.daoHao || '未立'}\n仙基：${player.xianji || '—'}\n求金席位：${player.goldType || '—'}\n修复玄鉴：${player.mirrorCracks}/7\n\n镜照天地，你行天下。`, [{ id: 'ok', text: '合镜归去' }]);
}

function showToast(msg: string) {
  toasts.push(msg);
  setTimeout(() => {
    const idx = toasts.indexOf(msg);
    if (idx >= 0) toasts.splice(idx, 1);
  }, 4000);
}

// 显示游戏内Modal（替代alert）——V3.4：入栈
function showModal(title: string, message: string, options?: { id: string; text: string }[], callback?: (id: string) => void) {
  modal.title = title;
  modal.message = message;
  modal.options = options || [{ id: 'ok', text: '确定' }];
  modal.callback = callback || null;
  modal.show = true;
  pushModal('game');
}

function closeModal() {
  modal.show = false;
  modal.callback = null;
  popModal('game');
}

// V3.4：输入框弹窗（替代 window.prompt，T-007）
function showPrompt(title: string, message: string, onConfirm: (value: string) => void, placeholder = '', confirmText = '确定') {
  prompt.title = title;
  prompt.message = message;
  prompt.placeholder = placeholder;
  prompt.confirmText = confirmText;
  prompt.onConfirm = onConfirm;
  prompt.show = true;
  pushModal('prompt');
}

function onPromptConfirm(value: string) {
  const cb = prompt.onConfirm;
  closePrompt();
  cb?.(value);
}

function closePrompt() {
  prompt.show = false;
  prompt.onConfirm = null;
  popModal('prompt');
}

// V3.5：闭关推演面板（由侧栏「闭关推演」开启）
function openFastForward() {
  ff.show = true;
  pushModal('ff');
}
function closeFastForward() {
  ff.show = false;
  popModal('ff');
  // V3.7：出关即清结算状态——下次打开回到「择年」，而非上次的结算页
  time.lastAdvance = null;
  time.ffRemaining = 0;
}

function onModalSelect(id: string) {
  const cb = modal.callback;
  closeModal();          // 先出栈再回调，避免回调中新弹窗被误弹出栈
  cb?.(id);
}

// 处理子组件动作（替代alert）
function onAction(action: { type: string; data?: any; callback?: (result: string) => void }) {
  switch (action.type) {
    case 'show_message':
      showModal(action.data?.title || '提示', action.data?.message || '', undefined, action.callback);
      break;
    case 'show_confirm':
      showModal(action.data?.title || '确认', action.data?.message || '',
        [{ id: 'yes', text: '确定' }, { id: 'no', text: '取消' }],
        (id) => action.callback?.(id));
      break;
    case 'cultivate': {
      const r = cultivate();
      if (r.xw > 0) {
        showToast(`修为 +${r.xw}${r.breakthrough ? '，突破成功！' : ''}`);
        action.callback?.('ok');
      } else {
        action.callback?.('fail');
      }
      break;
    }
    case 'moon_bath': {
      const r2 = moonBath();
      if (r2.speed > 0) {
        showToast(`月华灌顶！修为 +${r2.speed}`);
        action.callback?.('ok');
      } else {
        showToast('月华不足');
        action.callback?.('fail');
      }
      break;
    }
    case 'combat':
      closeAllModals();  // V3.4：进入战斗前强制清理所有弹窗（T-006）
      combat.startCombat(action.data?.enemyId || 'gu_lao');
      break;
    case 'open_dialogue':
      openDialogue(action.data?.npcId);
      break;
    case 'open_shop':
      shop.shopId = action.data?.shopId || 'fangshi';
      shop.tab = action.data?.tab || 'buy';
      shop.show = true;
      pushModal('shop');
      break;
    case 'goto_page':
      onPageChange(action.data?.page || 'scene');
      break;
    // V3.22（A2-2/A3-2）：事件流内的待决抉择——与全屏模态走**同一个** resolve 出口
    case 'resolve_pending_event':
      if (action.data?.optionId) onEventResolve(action.data.optionId);
      break;
  }
}

function openDialogue(npcId: string) {
  dialogue.data = generateFirstMeeting(npcId);
  dialogue.active = true;
  pushModal('dialogue');
  notifyQuest('talk', npcId);  // V2.6：任务进度钩子（拜访/交谈类任务）
}

function closeDialogue() {
  dialogue.active = false;
  popModal('dialogue');
}

function closeShop() {
  shop.show = false;
  popModal('shop');
}

function onDialogueSelect(option: DialogueOption) {
  if (!dialogue.data) return;
  if (option.action === 'leave') {
    closeDialogue();
    return;
  }
  dialogue.data = handleDialogueOption(dialogue.data, option.id);
  // V3.10（NPC-06）：交易——按 NPC 身份打开对应铺面（对话框留栈，关店即回对话）
  const shopId = dialogue.data.openShop;
  if (shopId) {
    dialogue.data.openShop = undefined;
    shop.shopId = shopId;
    shop.tab = 'buy';
    shop.show = true;
    pushModal('shop');
    return;
  }
  // V3.10（NPC-05）：切磋——进入非致死战斗；战斗界面接管前台，故先清空弹窗
  const sparId = dialogue.data.sparWith;
  if (sparId) {
    dialogue.data.sparWith = undefined;
    closeDialogue();
    closeAllModals();
    combat.startCombat(sparId, { mode: 'spar' });
  }
}

/**
 * V3.23（阶段 B · 1.8）：切页**唯一守门点**。
 *
 * 未解锁的页签在底栏是灰态可见的（"看得见的门"），但点击一律经过这里 ——
 * 命中未解锁则给明确提示并**不切页**，避免"点了没反应"。
 * 判定口径只有 `isTabUnlocked` 一处（底栏只做灰态渲染，不重复判）。
 */
function onPageChange(page: string) {
  if (player.wangyue) return;
  if (!isTabUnlocked(page, player.realm)) {
    showToast(lockedHintOf(page) || '此界面尚未开启');
    return;
  }
  currentPage.value = page;
}

/**
 * V3.23（1.8 / 1.6）：境界提升时**播报新开启的界面**——让"世界在打开"这件事被感知到。
 * 否则玩家只会发现底栏某一行突然不灰了，却说不出发生了什么。
 */
watch(() => player.realm, (now, before) => {
  const prev = before ?? 0;
  if (now <= prev) return;
  // V3.32（批次1）：门槛比较收敛到 `ui_unlock.unlockedTabsAt`——差集即「本境新开启」，
  //   不再手写 `t.realmMin > prev && t.realmMin <= now`（解锁口径只有一处）。
  for (const t of unlockedTabsAt(now).filter(x => x.realmMin > prev)) {
    showToast(`【新开启】${t.label}——${t.hint || '可随时前往'}`);
  }
});

function onEventResolve(optionId: string) {
  const evt = event.pendingEvent;
  if (!evt) return;
  // 取选项原文须在 resolve 之前（resolveEvent 会清空 pendingEvent）
  const opt = evt.options?.find(o => o.id === optionId);
  const feedback = event.resolveEvent(evt, optionId);
  // V3.6.1：每一次点击都要有可见反馈——优先用动作结果，其次用选项后果文案
  const msg = feedback || (optionId !== 'auto' ? opt?.consequence : '') || '';
  if (msg) showToast(msg);
  // 进入战斗前清空弹窗（与 onAction 'combat' 同规），战斗界面立即接管
  if (combat.inCombat) closeAllModals();
}

/**
 * V3.22（A2-2）：待决事件的**双通道**。
 * 改造前：所有待决事件都入模态栈 ⇒ 事件无法成为"主页面"（用户意见 1.6）。
 * 改造后：只有「不可回头」的关键抉择（danger/warn + 真实分支）才全屏打断，其余在事件流内处置。
 *
 * ⚠ V3.6.1 的防线保留：`topModal() === null` 兜底渲染仍在——否则模态被某处 `closeAllModals`
 *   清出栈后，事件还挂在 `pendingEvent` 上却再无入口，玩家点任何选项都「没反应」。
 */
watch(() => event.pendingEvent, (v) => {
  if (v && needsModalInterrupt(v)) pushModal('event'); else popModal('event');
});

const showEventModal = computed(() =>
  !!event.pendingEvent
  && needsModalInterrupt(event.pendingEvent)
  && (isTopModal('event') || topModal() === null),
);

// V3.4：ESC 统一关闭栈顶模态
function handleEsc() {
  const top = topModal();
  if (!top) return;
  switch (top) {
    case 'game': closeModal(); break;
    case 'event': event.dismissPending(); break;
    case 'dialogue': closeDialogue(); break;
    case 'shop': closeShop(); break;
    case 'prompt': closePrompt(); break;
    case 'ff': closeFastForward(); break;
    case 'save': closeSaveSlots(); break;
  }
}

// 暴露给子组件
defineExpose({ openDialogue, showToast, showModal, showPrompt, currentPage, npcRuntimes, openSaveSlots, onSaveLoaded });

// 全局暴露（供SceneView等调用）
onMounted(() => {
  (window as any).__APP__ = {
    openDialogue, showToast, showModal, showPrompt, currentPage,
    openFastForward, goPage: onPageChange,
    // V3.22（A0-2）：存档面板与读档收尾（TopBar / SaveSlotModal 经全局调用）
    openSaveSlots, onSaveLoaded, returnTitle,
  };
  (window as any).__COMBAT__ = combat;
  window.addEventListener('keydown', onKeydown);
  // V2.6：移除 __NPC_RUNTIMES__ 全局引用（该引用指向陈旧空对象导致NPC不显示，已改读 npc_ai 模块注册表）
});

function onKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape') handleEsc();
}

onUnmounted(() => {
  window.removeEventListener('keydown', onKeydown);
  time.pause();
});
</script>
