import type { PlayerState } from '../stores/types';
import { getQuest, type QuestChoice } from '../data/quests';
import { getGongfa, caiqiCost } from '../data/gongfa';
import { getScene } from '../data/scenes';

/** 已在第三步的旧档可能只做了文字抉择。仍允许在修炼页补采，不回退进度或重发奖励。 */
export function caiqiStep(p: PlayerState) {
  const step = getQuest('q3_1')?.steps[p.questProgress.q3_1];
  return step?.action === 'caiqi' ? step : undefined;
}

export function caiqiPlanOf(p: PlayerState) {
  return caiqiStep(p)?.choices?.find(c => c.id === p.caiqiPlan);
}

export function zhujiPlanOf(p: PlayerState) {
  const step = getQuest('q3_1')?.steps[p.questProgress.q3_1];
  return step?.target === 'zhuji' ? step.choices?.find(c => c.id === p.zhujiPlan) : undefined;
}

/** 选择和执行共用地点、身份与费用检查。读取现场数据，计划本身不赋予权限。 */
export function caiqiBlock(p: PlayerState, scene: string, plan = caiqiPlanOf(p)): string {
  if (caiqiStep(p)) {
    if (!plan) return '请先在任务页选定采气地点。';
    if (plan.requiresFlag && !p.worldFlags?.[plan.requiresFlag]) return '须拜入青穗峰才能使用宗门静室。';
    if (plan.scenes && !plan.scenes.includes(scene)) {
      return '请先前往' + plan.scenes.map(id => getScene(id)?.name ?? id).join('或') + '。';
    }
  }
  const g = p.gongfa && getGongfa(p.gongfa);
  if (!g || g.taixiOnly) return '须先改修一部可采气的功法。';
  const cost = caiqiCost(g);
  if (p.lingshi < cost) return `采气需要 ${cost} 灵石，还差 ${cost - p.lingshi}。可以到修炼页改修或另筹灵石。`;
  return '';
}

export function equipBlock(p: PlayerState, choice: QuestChoice): string {
  if (!choice.equip) return '';
  const g = getGongfa(choice.equip);
  if (!g || g.dao !== choice.id || !p.gongfaLearned.includes(choice.equip)) return '尚未习得该功法，可先打听阴阳之理，保留主修。';
  if (p.realm >= 8 || p.caiqi) return '已定气或铸基，请选择保留当前主修。';
  return '';
}
