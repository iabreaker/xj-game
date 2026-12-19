/**
 * engine/scene_action.ts — 场景动作执行引擎（V2.2）
 */
import { usePlayerStore } from '@/stores/player';
import { getItemName } from '@/data/items';
import { pickShentongFor } from '@/data/shentong';
import { GONGFA } from '@/data/gongfa';
import { notifyQuest } from '@/engine/quest_hooks';
import {
  getSceneActions, calcSuccessRate, calcCombatChance,
  type SceneAction, type ActionReward,
} from '@/data/scene_actions';

export interface ActionResult {
  ok: boolean;
  actionName: string;
  message: string;           // 反馈文案
  rewards: { type: string; desc: string; amount: number }[];
  combatTriggered: boolean;
  enemyId?: string;
}

// 随机数 [min, max]
function rand(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

// 执行场景动作
export function executeSceneAction(sceneId: string, actionId: string): ActionResult {
  const player = usePlayerStore();
  const actions = getSceneActions(sceneId);
  const action = actions.find(a => a.id === actionId);

  if (!action) {
    return { ok: false, actionName: actionId, message: '动作不存在', rewards: [], combatTriggered: false };
  }

  // V3.17（T7）：本道限定动作（如「参悟升阳府」须在本道灵地）——先判定再扣行动力，且必须给可见反馈
  if (action.dao && action.dao !== player.dao) {
    return {
      ok: false, actionName: action.name,
      message: `此地灵炁与你本道不合，难以借此参悟升阳府（须在本道灵地）。`,
      rewards: [], combatTriggered: false,
    };
  }
  // V3.19（T10）：材料消耗（如祀妖需妖兽材料）——同样先校验再扣行动力，不足则明说缺什么
  if (action.itemCost) {
    const have = player.inventory.find(i => i.itemId === action.itemCost!.id)?.count || 0;
    if (have < action.itemCost.count) {
      return {
        ok: false, actionName: action.name,
        message: `材料不足：需 ${getItemName(action.itemCost.id)} ×${action.itemCost.count}（现有 ${have}）。`,
        rewards: [], combatTriggered: false,
      };
    }
  }

  // 消耗行动力
  if (!player.spendAp(action.apCost)) {
    return { ok: false, actionName: action.name, message: `行动力不足（需${action.apCost}AP）`, rewards: [], combatTriggered: false };
  }

  // V2.5：灵石消耗（寻购类动作）
  if (action.lingshiCost && player.lingshi < action.lingshiCost) {
    player.ap += action.apCost;  // 退还行动力
    return { ok: false, actionName: action.name, message: `灵石不足（需${action.lingshiCost}灵石）`, rewards: [], combatTriggered: false };
  }
  if (action.lingshiCost) player.lingshi -= action.lingshiCost;

  const rewards: ActionResult['rewards'] = [];
  const resultLines: string[] = [action.successText + '……'];

  // 判定遭遇战（优先于普通产出，高风险先判定）
  const combatChance = calcCombatChance(action, player.realm);
  const combatTriggered = Math.random() < combatChance;

  // 判定成功/失败
  const successRate = calcSuccessRate(action, player.realm);
  const success = Math.random() < successRate;

  if (!success && !combatTriggered) {
    return {
      ok: false, actionName: action.name,
      message: action.failText, rewards: [], combatTriggered: false,
    };
  }

  // V3.19（T10）：材料消耗在**确定执行**时扣除（成功判定失败则"材料未动"，与 failText 一致——
  //   试一次耗的是行动力，不是材料）
  if (action.itemCost) player.removeItem(action.itemCost.id, action.itemCost.count);

  // 结算产出（成功后逐项按概率掉落）
  for (const r of action.rewards) {
    if (Math.random() > r.chance) continue;
    const amount = rand(r.min, r.max);
    if (amount <= 0) continue;

    switch (r.type) {
      case 'item':
        player.addItem(r.id!, amount);
        rewards.push({ type: 'item', desc: `${r.desc} ×${amount}`, amount });
        break;
      case 'lingshi':
        player.gainLingshi(amount);
        rewards.push({ type: 'lingshi', desc: `灵石 +${amount}`, amount });
        break;
      case 'yuehua':
        player.gainYuehua(amount);
        rewards.push({ type: 'yuehua', desc: `月华 +${amount}`, amount });
        break;
      case 'xw':
        player.gainXw(amount);
        rewards.push({ type: 'xw', desc: `修为 +${amount}`, amount });
        break;
      case 'daoxing':
        player.gainDaoxing(amount);
        rewards.push({ type: 'daoxing', desc: `道行 +${amount}`, amount });
        break;
      case 'reputation':
        player.gainReputation(amount);
        rewards.push({ type: 'reputation', desc: `声望 +${amount}`, amount });
        break;
      case 'spell':
        player.learnSpell(r.id!);
        rewards.push({ type: 'spell', desc: `习得 ${r.desc}`, amount: 1 });
        break;
      // V2.5/V2.7：神通功法投放（总纲§7.1 五道神通搜集loop）——研读即修成神通，并记入功法图鉴
      case 'shentong': {
        const mode = r.id === 'random' ? 'random' : 'seq';
        const st = pickShentongFor(player.dao, player.shentong, mode);
        if (st) {
          // V2.7：联动功法体系——修成神通的同时记入对应筑基篇功法（功法→仙基→神通一条线）
          const gf = GONGFA.find(g => g.targetSt === st.id) || GONGFA.find(g => g.dao === st.dao && g.part === '筑基篇');
          if (gf) player.learnGongfa(gf.id);
          player.learnShentong(st.id);
          rewards.push({ type: 'shentong', desc: `研得《${st.name}》神通${gf ? `（功法《${gf.name}》入囊）` : ''}（${st.daoName}·第${st.seq}道）`, amount: 1 });
        } else {
          rewards.push({ type: 'shentong', desc: '神通已圆满，再无所求', amount: 0 });
        }
        break;
      }
      // V3.17（T7）：参紫破槛——灵地参悟（软卡关的破槛渠道之一）
      case 'canzi': {
        const before = player.canziEase ?? 0;
        const gained = player.gainCanziEase('灵地参悟');
        rewards.push({
          type: 'canzi',
          desc: gained ? `参悟升阳府，仙槛松动（破槛 ${before + 1}/3）` : '仙槛未动（或已松动三层，或尚未证满三道）',
          amount: gained ? 1 : 0,
        });
        break;
      }
      // V3.19（T10）：仙功（祀妖献祭等高层产出）
      case 'xiangong': {
        player.gainXiangong(amount, action.name);
        rewards.push({ type: 'xiangong', desc: `仙功 +${amount}`, amount });
        break;
      }
    }
  }

  if (rewards.length === 0 && !combatTriggered) {
    // 成功但什么都没掉（稀有）
    resultLines.push('虽有所获，但收获甚微。');
    rewards.push({ type: 'nothing', desc: '收获甚微', amount: 0 });
  }

  // 遭遇战文案
  if (combatTriggered) {
    resultLines.push(`⚔️ 遭遇${action.enemyId === 'snake_demon' ? '蛇妖' : action.enemyId === 'tiger_demon' ? '虎妖' : action.enemyId === 'bandit' ? '劫修' : action.enemyId === 'ji_xiushi' ? '汲家修士' : '落霞弟子'}！`);
  }

  // 写日志
  player.addLog(`【${action.name}】${rewards.map(r => r.desc).join('，') || '无收获'}${combatTriggered ? '（遭遇战斗）' : ''}`, 'event');

  // V2.6：任务进度钩子（采集/收集/垂钓类动作计入任务，如「湖畔采集令」）
  if (['gather', 'collect', 'fish'].includes(action.type)) {
    notifyQuest('gather', action.id);
  }

  return {
    ok: true,
    actionName: action.name,
    message: resultLines.join('\n'),
    rewards,
    combatTriggered,
    enemyId: combatTriggered ? action.enemyId : undefined,
  };
}

// 获取场景动作列表（供UI渲染）
export function getAvailableActions(sceneId: string, playerRealm: number): SceneAction[] {
  const actions = getSceneActions(sceneId);
  // 按境界过滤（高难度动作隐藏）
  return actions.filter(a => {
    if (a.id.includes('deep') || sceneId === 'luoxia_shan') return playerRealm >= 3;
    return true;
  });
}
