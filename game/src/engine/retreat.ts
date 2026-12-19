import { useEventStore } from '../stores/event';
import { usePlayerStore } from '../stores/player';
import { useTimeStore } from '../stores/time';
import { useWorldStore } from '../stores/world';
import { caiqiBlock, zhujiPlanOf } from './quest_actions';

type Stage = 'caiqi' | 'lianqi' | 'zhuji';

// 计划只有在功法、采气地点与抉择均未更改时才能接续。年代仍由 time 统一结算。
function plan(stage: Stage) {
  const p = usePlayerStore();
  const years = stage === 'caiqi' ? 2 : stage === 'lianqi' ? 1 : zhujiPlanOf(p)?.years ?? 2;
  const option = stage === 'caiqi' ? [useWorldStore().currentScene, p.caiqiPlan] : [p.zhujiPlan];
  const key = [stage, p.gongfa, ...option].join('/');
  const remaining = p.retreatProgress?.key === key ? p.retreatProgress.remaining : years;
  return { key, years, remaining };
}

export function remainingYears(stage: Stage) {
  return plan(stage).remaining;
}

/** 真正走完所需年份才通知任务或掷破境结果。若最后一年末出现危险，处置后只结算，不再过年。 */
export function runRetreat(stage: Stage): { ok: boolean; message: string } {
  const p = usePlayerStore();
  const time = useTimeStore();
  const fail = (message: string) => ({ ok: false, message });
  if (p.dead || useEventStore().pendingEvent) return fail('请先处理待决事件。');
  if (stage === 'caiqi') {
    if (p.realm !== 1 || p.caiqi || !p.canBreakthroughMajor) return fail('请先核对胎息修为与定气状态。');
    const reason = caiqiBlock(p, useWorldStore().currentScene);
    if (reason) return fail(reason);
  } else if (stage === 'lianqi') {
    if (p.realm !== 1 || !p.caiqi) return fail('请先完成采气。');
  } else if (p.realm !== 7 || !p.suiyuanUsed) return fail('请先服遂元丹。');

  const { key, years, remaining } = plan(stage);
  let summary = '';
  if (remaining > 0) {
    const result = time.advanceYears(remaining);
    summary = result.summary;
    const left = remaining - result.yearsAdvanced;
    if (result.interrupted || left > 0 || p.dead) {
      p.retreatProgress = { key, remaining: left };
      // 由原动作续行，不能再用通用推演重复走过这些年。
      time.ffRemaining = 0;
      return fail(summary + '。请在处置后回修炼页继续。');
    }
  }
  p.retreatProgress = undefined;
  const ok = stage === 'caiqi' ? p.doCaiqi() : stage === 'lianqi' ? p.biguanLianqi() : p.biguanZhuji(years);
  const message = ok
    ? (stage === 'caiqi' ? '已采气定基。' : '突破成功，现为' + p.realmDisplay + '。')
    : p.log[0]?.text || '此次未成。';
  return { ok, message: [message, summary].filter(Boolean).join('\n') };
}
