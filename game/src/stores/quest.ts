/**
 * stores/quest.ts — 任务系统（V2.6 新建，GDD-04 落地）
 * 闭环：接取 → 任务列表 → 进度推进（四维事件钩子）→ 完成 → 奖励结算。
 * 状态持久化：进度存于 player.questProgress / completedQuests（随存档序列化），本 store 无自有状态。
 * 进度事件：通过 engine/quest_hooks 总线接入——
 *   enter_scene（含子场景）/ talk / combat / cultivate / breakthrough / interact_mirror / mirror_restore / join_sect / choose_dao / gather
 */
import { defineStore } from 'pinia';
import { usePlayerStore } from './player';
import { useEventStore } from './event';
import { useTimeStore } from './time';
// V3.22（P0-②③）：隐藏任务触发判定需读当前场景（月圆夜望月湖修炼）
import { useWorldStore } from './world';
// V3.26（阶段 D / D2）：轨道分流判据（纯函数，无 store 依赖）
import { hasFamilyMain } from '@/engine/track';
import { caiqiBlock, caiqiPlanOf, equipBlock, zhujiPlanOf } from '@/engine/quest_actions';
import { ALL_QUESTS, MAIN_QUESTS, getQuest, type Quest, type QuestStep } from '@/data/quests';
import { registerQuestNotifier } from '@/engine/quest_hooks';
import { getSpell } from '@/data/spells';
import { getItemName } from '@/data/items';
import { getNPCRuntimes } from '@/engine/npc_ai';
import { resolveNpcTarget, isNpcOrSuccessor } from '@/engine/succession';
import { collectCommissionReward } from '@/engine/commission';
import { getNPC } from '@/data/npcs';
import { getScene } from '@/data/scenes';
import { getGongfa } from '@/data/gongfa';

/** 场景显示名（含子场景） */
function sceneNameOf(sceneId: string): string {
  const s = getScene(sceneId);
  return s?.name || sceneId;
}

/** 条件类步骤：无需显式动作，任一进度事件到来时重估（如境界里程碑/好感/收集计数） */
/**
 * V3.22（P0-②）：隐藏支线 / 彩蛋的**接取触发条件**判定。
 * 全部条件（若有）都满足才算触发；无 `trigger` 的隐藏类视为不可接（避免"白给"）。
 */
export function questTriggerMet(q: Quest): boolean {
  const t = q.trigger;
  if (!t) return false;
  const player = usePlayerStore();
  if (t.fullmoon && !useTimeStore().isFullMoon) return false;
  if (t.scene) {
    const w = useWorldStore();
    const inScene = w.currentScene === t.scene;
    const inSub = !!w.currentSubScene && getScene(t.scene)?.subScenes?.some(s => s.id === w.currentSubScene);
    if (!inScene && !inSub) return false;
  }
  if (t.flag && !player.worldFlags?.[t.flag]) return false;
  if (t.relation && player.getNPCRelation(t.relation.npc) < t.relation.min) return false;
  return true;
}

// 只有 undefined 表示动作步骤。条件尚未满足时返回 false，不能用同名通知绕过。
function checkConditionalStep(step: QuestStep): boolean | undefined {
  const player = usePlayerStore();
  const t = step.target || '';
  const key = `${step.action}:${t}`;
  switch (key) {
    case 'cultivate:taixi_full':   return player.realm > 1 || (player.realm === 1 && player.canBreakthroughMajor);
    case 'cultivate:zhuji_peak':   return player.realm > 8 || (player.realm === 8 && player.minor >= 3);
    case 'cultivate:zifu_5':       return player.realm > 9 || (player.realm === 9 && player.minor >= 4);
    case 'cultivate:lianqi_full':  return player.realm > 7 || (player.realm === 7 && player.canBreakthroughMajor);  // V3.4：练气九层圆满
    case 'caiqi:done':             return player.realm >= 7 || !!player.caiqi;       // V3.4：已采气定基
    case 'suiyuan:done':           return player.realm >= 8 || !!player.suiyuanUsed; // V3.4：已服遂元丹
    case 'breakthrough:lianqi':    return player.realm >= 7;
    case 'breakthrough:zhuji':     return player.realm >= 8;
    case 'breakthrough:zifu_1':    return player.realm >= 9;
    case 'breakthrough:jindan':    return player.realm >= 10;
    case 'breakthrough:daotai':    return player.realm >= 11;
    case 'mirror_restore:full':    return player.mirrorCracks >= 7;
    // V3.22（P0-③）：h_dream s1 此前无判定 ⇒ 死步骤。口径 = 月圆之夜身处望月湖（含祠堂密室）
    case 'cultivate:wangyue_fullmoon': {
      const w = useWorldStore();
      const inSub = !!w.currentSubScene && !!getScene('wangyue_home')?.subScenes?.some(s => s.id === w.currentSubScene);
      return !!useTimeStore().isFullMoon && (w.currentScene === 'wangyue_home' || inSub);
    }
  }
  // relationship:<npcId>:<好感值>
  if (step.action === 'relationship' && t.includes(':')) {
    const [npcId, val] = t.split(':');
    return player.getNPCRelation(npcId) >= parseInt(val, 10);
  }
  // gather:<itemId>:<数量>（如河蟹100只彩蛋）
  if (step.action === 'gather' && t.includes(':')) {
    const [itemId, val] = t.split(':');
    const inv = player.inventory.find(i => i.itemId === itemId);
    return (inv?.count || 0) >= parseInt(val, 10);
  }
  return undefined;
}

export const useQuestStore = defineStore('quest', {
  getters: {
    hasFamilyMain(): boolean {
      return !usePlayerStore().wangyue && hasFamilyMain(useWorldStore().track, usePlayerStore().faction ?? 'lijia');
    },
    /** 进行中任务（含当前步骤索引） */
    activeList(): { quest: Quest; stepIdx: number }[] {
      const player = usePlayerStore();
      return Object.keys(player.questProgress)
        .map(id => ({ quest: getQuest(id)!, stepIdx: player.questProgress[id] }))
        .filter(x => !!x.quest);
    },
    /** 可接取任务：仅支线（主线自动接取，不混入手动列表；隐藏/彩蛋不进入） */
    availableList(): Quest[] {
      const player = usePlayerStore();
      if (player.wangyue) return [];
      return ALL_QUESTS.filter(q => {
        // V3.22（P0-②）：隐藏支线 / 彩蛋也可接——但**必须满足触发条件**（白给不算隐藏）。
        //   此前只放 `type==='side'` ⇒ 隐藏类虽在 ALL_QUESTS 里却永不可接（已第五次「配而不用」）。
        if (q.type === 'side') {
          // 支线无条件（原有口径不变）
        } else if (q.type === 'hidden' || q.type === 'easter_egg') {
          if (!questTriggerMet(q)) return false;
        } else {
          return false;   // 主线走 mainLine() 自动接取
        }
        if (player.completedQuests.includes(q.id)) return false;
        if (q.id in player.questProgress) return false;
        if (q.realmReq !== undefined && player.realm < q.realmReq) return false;
        if (q.prereq && !q.prereq.every(p => player.completedQuests.includes(p))) return false;
        return true;
      });
    },
    /** V3.4（T-004）：当前主线目标（进行中的主线任务，或按篇章顺序下一个待接主线） */
    mainLine(): { quest: Quest; stepIdx: number } | null {
      const player = usePlayerStore();
      if (player.wangyue) return null;
      // 进行中的主线
      for (const qid of Object.keys(player.questProgress)) {
        const q = getQuest(qid);
        if (q && q.type === 'main') return { quest: q, stepIdx: player.questProgress[qid] };
      }
      // 旧档已经接取的主线仍可继续，自由历练不再推荐新的家族任务。
      if (!this.hasFamilyMain) return null;
      // 下一个待接主线（前置满足即可）
      for (const q of MAIN_QUESTS) {
        if (player.completedQuests.includes(q.id)) continue;
        if (q.id in player.questProgress) continue;
        if (q.realmReq !== undefined && player.realm < q.realmReq) continue;
        if (q.prereq && !q.prereq.every(p => player.completedQuests.includes(p))) continue;
        return { quest: q, stepIdx: 0 };
      }
      return null;
    },
    // 历史存档可能已选地点却尚未采气，保留原进度，只修正玩家看到的当前目标。
    needsCaiqiRepair(): boolean {
      const p = usePlayerStore();
      return p.questProgress.q3_1 === 2 && p.realm === 1 && !p.caiqi;
    },
    mainStepDesc(): string {
      if (!this.mainLine) return '';
      const {quest, stepIdx} = this.mainLine;
      if (quest.id === 'q3_1' && this.needsCaiqiRepair) return '旧档尚未定气，请到修炼页补采';
      const plan = caiqiPlanOf(usePlayerStore()) || zhujiPlanOf(usePlayerStore());
      if (quest.id === 'q3_1' && plan) return plan.text + ' · 去修炼页确认';
      return quest.steps[stepIdx]?.desc ?? '';
    },
    completedList(): Quest[] {
      const player = usePlayerStore();
      return player.completedQuests.map(id => getQuest(id)!).filter(Boolean);
    },
  },

  actions: {
    /** 初始化：注册进度事件处理器（游戏开始时调用一次） */
    init() {
      registerQuestNotifier((action, target) => this.notify(action, target));
    },

    /** V2.7：NPC 当前可谈的任务话题（进行中任务的当前步骤为 talk 且目标为此NPC）
     *  V3.16（NPC-32）：目标经继承链解析——司元白殁后，与继任者迟尉交谈同样能推进该步骤，
     *  否则原著人物一死，指向他的任务步骤就永久卡死（死链任务）。
     */
    questTopicFor(npcId: string): Quest | null {
      const player = usePlayerStore();
      for (const qid of Object.keys(player.questProgress)) {
        const quest = getQuest(qid);
        if (!quest) continue;
        const idx = player.questProgress[qid];
        const step = quest.steps[idx];
        if (step && step.action === 'talk' && step.target && isNpcOrSuccessor(step.target, npcId)) return quest;
      }
      return null;
    },

    /** 接取任务 */
    accept(questId: string): boolean {
      if (usePlayerStore().wangyue) return false;
      const player = usePlayerStore();
      const quest = getQuest(questId);
      if (!quest) return false;
      if (quest.type === 'main' && !this.hasFamilyMain) return false;
      if (player.completedQuests.includes(questId) || questId in player.questProgress) return false;
      player.questProgress[questId] = 0;
      player.addLog(`【接取任务】${quest.name}——${quest.desc}`, 'quest');
      // V2.7：任务NPC落位——战斗目标NPC移到任务所述地点（如妖兽入侵→蛇妖进后山密林）
      this.placeQuestNPCs(quest);
      // 接取即评估条件类步骤（如已达成的境界里程碑）
      this.tryAdvance(questId);
      return true;
    },

    /**
     * V3.4（T-004）：主线自动接取 + 自动追踪。
     * 依篇章顺序，将「前置已满足、境界达标、未接未完成」的主线依次接取；
     * 使新玩家从开局到筑基全程主线不断线、无需手动接取。
     */
    autoAcceptMain() {
      const player = usePlayerStore();
      if (!this.hasFamilyMain) return;
      for (const q of MAIN_QUESTS) {
        if (player.completedQuests.includes(q.id)) continue;
        if (q.id in player.questProgress) continue;
        if (q.realmReq !== undefined && player.realm < q.realmReq) continue;
        if (q.prereq && !q.prereq.every(p => player.completedQuests.includes(p))) continue;
        this.accept(q.id);
      }
    },

    /**
     * V2.7 任务NPC落位：combat 步骤的目标NPC（如 snake_demon）须出现在任务地点。
     * 地点取 combat 步之前最近的 enter_scene 目标（如 sq_hunt：先到后山密林，蛇妖就在那里）。
     */
    placeQuestNPCs(quest: Quest) {
      const runtimes = getNPCRuntimes();
      if (!runtimes) return;
      let lastScene: string | null = null;
      for (const step of quest.steps) {
        if (step.action === 'enter_scene' && step.target) {
          lastScene = step.target;
        } else if (step.action === 'combat' && step.target && lastScene) {
          // V3.16（NPC-32）：目标经继承链解析（继任者须落到任务地点，否则任务无解）
          const targetId = resolveNpcTarget(step.target);
          const rt = runtimes[targetId];
          if (rt && rt.alive && rt.location !== lastScene) {
            rt.location = lastScene;
            // 任务落位是唯一允许敌对 NPC/妖兽离巢的显式授权；下次年度推进到期后回巢。
            rt.locationUntil = Math.max(rt.locationUntil, useTimeStore().year + 1);
            const npc = getNPC(targetId);
            if (npc) {
              usePlayerStore().addLog(`【风声】${npc.name}出没于${sceneNameOf(lastScene)}——正是任务所指之地。`, 'quest');
            }
          }
        }
      }
    },

    /** 进度事件入口（quest_hooks 总线回调） */
    notify(action: string, target?: string) {
      const player = usePlayerStore();
      for (const qid of Object.keys(player.questProgress)) {
        this.tryAdvance(qid, action, target);
      }
      // 旧档可能已办完上一章，直至破境才够资格接下一章。
      if (action === 'breakthrough' && this.mainLine && !(this.mainLine.quest.id in player.questProgress)) this.autoAcceptMain();
    },

    /** 尝试推进某任务（可连续完成多个步骤） */
    tryAdvance(questId: string, action?: string, target?: string) {
      const player = usePlayerStore();
      const quest = getQuest(questId);
      if (!quest) return;
      let idx = player.questProgress[questId];
      if (idx === undefined) return;
      let guard = 0;
      while (idx < quest.steps.length && guard++ < 10) {
        const step = quest.steps[idx];
        if (!this.stepDone(step, action, target)) break;
        // 先提交进度，再发效果。同步通知重入时不会再次领取同一份奖励。
        const collecting = step.action === 'caiqi';
        const building = step.action === 'breakthrough' && step.target === 'zhuji';
        const plan = collecting && player.caiqi ? caiqiPlanOf(player)
          : building ? zhujiPlanOf(player) : undefined;
        idx++;
        player.questProgress[questId] = idx;
        if (collecting) player.caiqiPlan = undefined;
        if (building) player.zhujiPlan = undefined;
        if (plan) useEventStore().applyEffect(plan.effect, plan.text);
        player.addLog(`【任务进展】${quest.name}：${step.desc} ✓`, 'quest');
      }
      if (idx >= quest.steps.length) this.complete(questId);
    },

    /** 单步骤判定：条件类优先，其次动作+目标匹配 */
    stepDone(step: QuestStep, action?: string, target?: string): boolean {
      // 采气提议不是结果。允许已经实际采气或已越境者接续，不能再补发地点奖励。
      if (step.action === 'caiqi' || (step.action === 'breakthrough' && step.target === 'zhuji')) {
        return checkConditionalStep(step) === true;
      }
      if (step.choices?.length) return false;
      const met = checkConditionalStep(step);
      if (met !== undefined) return met;
      if (!action || step.action !== action) return false;
      if (!step.target) return true;
      if (step.action === 'cultivate') return step.target === 'taiyin_jue'; // 仅入门教学接受通用修炼通知
      if (target === undefined) return false;
      // V3.16（NPC-32）：目标匹配经继承链解析（原目标已由继任者接位时同样算达成）
      return isNpcOrSuccessor(step.target, target);
    },

    /**
     * V3.6（GDD-09 §5）：主线关键节点的交互项。
     * 当前步骤若带 choices，则由玩家择一——后果结构化写回（复用事件系统的 applyEffect），
     * 随后推进该步骤，并在《玄鉴纪事》留下「抉择」条目。
     */
    choiceBlock(questId: string, choiceId: string): string {
      const player = usePlayerStore();
      const step = getQuest(questId)?.steps[player.questProgress[questId]];
      const choice = step?.choices?.find(c => c.id === choiceId);
      if (!step || !choice) return '这一步已经结束或尚未接取。';
      if (step.action === 'caiqi') {
        if (player.realm !== 1 || !player.canBreakthroughMajor || player.caiqi) return '须先胎息六轮圆满且尚未定气。';
        const reason = caiqiBlock(player, useWorldStore().currentScene, choice);
        if (reason) return reason;
        if (player.caiqiPlan === choice.id) return '已选定，去修炼页确认采气。';
      }
      if (choice.years) {
        if (player.realm !== 7 || !player.suiyuanUsed) return '请先服遂元丹。';
        if (player.zhujiPlan === choice.id) return '已选定，去修炼页确认铸基。';
      }
      return equipBlock(player, choice);
    },

    resolveStepChoice(questId: string, choiceId: string): boolean {
      const player = usePlayerStore();
      const quest = getQuest(questId);
      if (!quest) return false;
      const idx = player.questProgress[questId];
      if (idx === undefined) return false;
      const step = quest.steps[idx];
      if (!step?.choices?.length) return false;
      const choice = step.choices.find(c => c.id === choiceId);
      if (!choice || this.choiceBlock(questId, choiceId)) return false;
      if (step.action === 'caiqi') {
        player.caiqiPlan = choice.id;
        return true;
      }
      if (choice.years) {
        player.zhujiPlan = choice.id;
        return true;
      }
      if (choice.equip && !player.equipGongfa(choice.equip)) return false;
      player.questProgress[questId] = idx + 1;

      // 走事件系统的后果写回（数值 / 好感 / 旗标 / 寿元）
      useEventStore().applyEffect(choice.effect, choice.text);

      player.addLog(`【抉择】${quest.name}·${step.desc} → ${choice.text}`, 'main');
      player.addLog(`【任务进展】${quest.name}：${step.desc} ✓`, 'quest');
      this.tryAdvance(questId);
      return true;
    },

    /** 完成任务：结算奖励 */
    complete(questId: string) {
      const player = usePlayerStore();
      const quest = getQuest(questId);
      if (!quest) return;
      if (!(questId in player.questProgress) || player.completedQuests.includes(questId)) return;
      delete player.questProgress[questId];
      if (!player.completedQuests.includes(questId)) player.completedQuests.push(questId);
      player.activeQuest = null;

      const r = quest.rewards || {};
      const parts: string[] = [];
      if (r.yuehua) { player.gainYuehua(r.yuehua); parts.push(`月华+${r.yuehua}`); }
      if (r.lingshi) { player.gainLingshi(r.lingshi); parts.push(`灵石+${r.lingshi}`); }
      if (r.reputation) { player.gainReputation(r.reputation); parts.push(`声望+${r.reputation}`); }
      if (r.item) { player.addItem(r.item, 1); parts.push(`${getItemName(r.item)}×1`); }
      if (r.spell) {
        if (player.learnSpell(r.spell)) {
          parts.push(`习得《${getSpell(r.spell)?.name || r.spell}》`);
        }
      }
      // V2.10：功法奖励（神通寻访任务）——学功法并联动修成对应神通
      if (r.gongfa) {
        if (player.learnGongfa(r.gongfa)) {
          const gf = getGongfa(r.gongfa);
          parts.push(`功法《${gf?.name}》`);
          if (gf?.targetSt && player.realm >= 9) {
            player.learnShentong(gf.targetSt);
          }
        }
      }
      player.addLog(`【任务完成】${quest.name}！奖励：${parts.join('、') || '无'}`, 'quest');
      // V3.16（NPC-31）：NPC 委托完成 → 好感 + 人情账本（亲密者可在求金前兑现一次灵宝）
      //   此前 `relationship.completeFavor` 全库零调用，此处把它接上真实出口。
      if (quest.issuer) {
        const r2 = collectCommissionReward(quest.issuer, useTimeStore().year);
        if (r2.msg) player.addLog(`【委托了结】${r2.msg}`, 'social');
      }
      // V3.4（T-004）：完成主线/支线后自动接取下一段主线
      this.autoAcceptMain();
    },
  },
});
