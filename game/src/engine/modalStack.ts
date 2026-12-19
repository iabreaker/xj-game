/**
 * modalStack.ts — 统一模态栈（V3.4 新增，T-001/T-006/T-007）
 * 职责：所有弹窗（游戏内消息 / 事件 / 对话 / 商店 / 输入框）统一入栈出栈，
 *   同一时刻仅「栈顶」模态接收交互，杜绝弹窗无限叠加、z-index 混乱、无法关闭。
 * 设计：独立响应式单例，无任何依赖，可被 store / 组件 / engine 安全 import。
 */
import { reactive } from 'vue';

export type ModalId = 'game' | 'event' | 'dialogue' | 'shop' | 'prompt' | 'ff' | 'save';

const state = reactive({ stack: [] as ModalId[] });

/** 入栈：同类型弹窗先移除旧记录再压栈（避免重复），栈顶为当前前台模态 */
export function pushModal(id: ModalId) {
  const i = state.stack.indexOf(id);
  if (i >= 0) state.stack.splice(i, 1);
  state.stack.push(id);
}

/** 出栈：关闭指定类型弹窗 */
export function popModal(id: ModalId) {
  const i = state.stack.indexOf(id);
  if (i >= 0) state.stack.splice(i, 1);
}

/** 清空整栈（切换场景/进入战斗/推进时间/读档/任务结算时强制调用） */
export function closeAllModals() {
  state.stack.splice(0, state.stack.length);
}

/**
 * V3.6.1：清空整栈但保留指定模态。
 * 用途：推进时间/切页面前清弹窗时，**不能把待决事件弹窗一起清掉**——
 *      待决事件仍挂在 event.pendingEvent 上，但模态从栈里被移除后 watch 不会重推，
 *      弹窗从此不再渲染，玩家点任何选项都「没反应」。
 */
export function closeAllModalsExcept(keep: ModalId[]) {
  const kept = state.stack.filter(id => keep.includes(id));
  state.stack.splice(0, state.stack.length, ...kept);
}

/** 该模态是否在栈中（不限栈顶） */
export function hasModal(id: ModalId): boolean {
  return state.stack.includes(id);
}

/** 该类型弹窗是否为当前前台模态 */
export function isTopModal(id: ModalId): boolean {
  return state.stack.length > 0 && state.stack[state.stack.length - 1] === id;
}

/** 当前栈顶模态类型（无则为 null） */
export function topModal(): ModalId | null {
  return state.stack.length ? state.stack[state.stack.length - 1] : null;
}

/** 当前栈深度（供调试/回归验证） */
export function modalDepth(): number {
  return state.stack.length;
}
