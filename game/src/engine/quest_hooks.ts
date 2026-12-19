/**
 * engine/quest_hooks.ts — 任务进度事件总线（V2.6 新增）
 * 职责：各系统（移动/对话/战斗/修炼/突破/修镜）向任务系统上报进度事件。
 * 设计：注册器模式，零依赖——任何模块可安全 import 而不产生循环依赖。
 *   任务 store（stores/quest.ts）在 init() 时注册处理器；
 *   上报方（player/world/combat/dialogue/cultivation/组件）只调 notifyQuest。
 */
export type QuestNotifyHandler = (action: string, target?: string) => void;

let handler: QuestNotifyHandler | null = null;

/** 由任务 store 注册（游戏开始时调用一次） */
export function registerQuestNotifier(fn: QuestNotifyHandler): void {
  handler = fn;
}

/** 上报任务进度事件；未注册时静默丢弃（标题界面/测试环境安全） */
export function notifyQuest(action: string, target?: string): void {
  handler?.(action, target);
}
