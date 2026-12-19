<template>
  <div class="quest-panel">
    <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;">
      <h2 style="margin:0;">📜 任务</h2>
      <!-- V3.4（T-011）：明显返回入口，不遮挡场景动作区 -->
      <button class="action-btn" @click="emit('action', { type: 'goto_page', data: { page: 'scene' } })">← 返回场景</button>
    </div>

    <div v-if="daoNotice" class="scene-card">
      <div class="quest-desc">{{ daoNotice }}</div>
      <button class="action-btn" @click="goCultivate">核对主修</button>
    </div>
    <!-- V3.4（T-004）：当前主线目标 -->
    <div class="scene-card" v-if="quest.mainLine">
      <h3>当前主线</h3>
      <div class="quest-card" style="margin-top:0;border-color:var(--gold);">
        <div class="quest-head">
          <span class="quest-name">{{ quest.mainLine.quest.name }}</span>
          <span class="quest-type" style="background:var(--gold);">主线</span>
        </div>
        <div class="quest-desc">{{ quest.mainLine.quest.desc }}</div>
        <div class="quest-steps">
          <div v-for="(s, i) in quest.mainLine.quest.steps" :key="s.id" class="quest-step" :class="{ done: i < displayIndex, current: i === displayIndex }">
            <span class="step-mark">{{ i < displayIndex ? '✓' : (i === displayIndex ? '▶' : '·') }}</span>
            <span>{{ i === displayIndex ? quest.mainStepDesc : s.desc }}</span>
          </div>
        </div>
        <!-- V3.6：主线关键节点交互项（GDD-09 §5 玩家行动/分支） -->
        <div v-if="curChoices(quest.mainLine.quest, quest.mainLine.stepIdx).length" class="quest-choice">
          <div class="qc-head">抉择 · 须你落定</div>
          <div v-if="curPrompt(quest.mainLine.quest, quest.mainLine.stepIdx)" class="qc-prompt">
            {{ curPrompt(quest.mainLine.quest, quest.mainLine.stepIdx) }}
          </div>
          <button
            v-for="c in curChoices(quest.mainLine.quest, quest.mainLine.stepIdx)"
            :key="c.id"
            class="action-btn qc-btn"
            :disabled="!!quest.choiceBlock(quest.mainLine.quest.id, c.id)"
            @click="pick(quest.mainLine.quest.id, c.id)"
          >
            <b>{{ c.text }}</b>
            <span>{{ quest.choiceBlock(quest.mainLine.quest.id, c.id) || c.consequence }}</span>
          </button>
        </div>
        <button v-if="quest.mainLine.quest.id === 'q3_1'" class="action-btn" @click="goCultivate">去修炼页</button>
        <div class="quest-rewards" v-if="rewardText(quest.mainLine.quest) !== '无'">奖励：{{ rewardText(quest.mainLine.quest) }}</div>
      </div>
    </div>
    <div class="scene-card" v-else-if="!quest.hasFamilyMain">
      <h3>自由历练</h3>
      <div class="quest-desc">可到当前场景探索、拜访当地修士，或从下方选取差事。</div>
      <button class="action-btn" @click="goCultivate">去修炼页</button>
    </div>
    <div class="scene-card" v-else>
      <h3>当前主线</h3>
      <div style="color:var(--ink-dim);font-size:.85em;">主线已尽，江湖仍远。</div>
    </div>

    <!-- 进行中 -->
    <div class="scene-card">
      <h3>其他进行中任务（{{ otherActive.length }}）</h3>
      <div v-if="!otherActive.length" style="color:var(--ink-dim);font-size:.85em;">
        暂无其他进行中的任务。
      </div>
      <div v-for="a in otherActive" :key="a.quest.id" class="quest-card">
        <div class="quest-head">
          <span class="quest-name">{{ a.quest.name }}</span>
          <span class="quest-type">{{ typeLabel(a.quest.type) }}</span>
        </div>
        <div class="quest-desc">{{ a.quest.desc }}</div>
        <div class="quest-steps">
          <div v-for="(s, i) in a.quest.steps" :key="s.id" class="quest-step" :class="{ done: i < a.stepIdx, current: i === a.stepIdx }">
            <span class="step-mark">{{ i < a.stepIdx ? '✓' : (i === a.stepIdx ? '▶' : '·') }}</span>
            <span>{{ s.desc }}</span>
          </div>
        </div>
        <div v-if="curChoices(a.quest, a.stepIdx).length" class="quest-choice">
          <div class="qc-head">抉择 · 须你落定</div>
          <div v-if="curPrompt(a.quest, a.stepIdx)" class="qc-prompt">{{ curPrompt(a.quest, a.stepIdx) }}</div>
          <button
            v-for="c in curChoices(a.quest, a.stepIdx)"
            :key="c.id"
            class="action-btn qc-btn"
            @click="pick(a.quest.id, c.id)"
          >
            <b>{{ c.text }}</b>
            <span>{{ c.consequence }}</span>
          </button>
        </div>
        <div class="quest-rewards">奖励：{{ rewardText(a.quest) }}</div>
      </div>
    </div>

    <!-- 可接取（仅支线，V3.4） -->
    <div class="scene-card">
      <h3>可接取 · 支线（{{ quest.availableList.length }}）</h3>
      <div v-if="!quest.availableList.length" style="color:var(--ink-dim);font-size:.85em;">暂无可接取的支线任务。</div>
      <div v-for="q in quest.availableList" :key="q.id" class="quest-card">
        <div class="quest-head">
          <span class="quest-name">{{ q.name }}</span>
          <span class="quest-type">{{ typeLabel(q.type) }}</span>
        </div>
        <div class="quest-desc">{{ q.desc }}</div>
        <div v-if="q.realmReq !== undefined && q.realmReq > 0" class="quest-req">境界要求：{{ realmNameOf(q.realmReq) }}</div>
        <div class="quest-rewards">奖励：{{ rewardText(q) }}</div>
        <button class="action-btn primary" style="margin-top:6px;" @click="accept(q.id)">接取任务</button>
      </div>
    </div>

    <!-- 已完成 -->
    <div class="scene-card" v-if="quest.completedList.length">
      <h3>已完成（{{ quest.completedList.length }}）</h3>
      <div style="display:flex;flex-wrap:wrap;gap:6px;">
        <span v-for="q in quest.completedList" :key="q.id" class="quest-done-tag">{{ q.name }}</span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { usePlayerStore } from '../stores/player';
import { getGongfa } from '../data/gongfa';
import { useQuestStore } from '../stores/quest';
import { getSpell } from '../data/spells';
import { getItemName } from '../data/items';
import { realmName } from '../data/realms';
import type { Quest } from '../data/quests';

const quest = useQuestStore();
const player = usePlayerStore();
const otherActive = computed(() => quest.activeList.filter(a => a.quest.id !== quest.mainLine?.quest.id));
const displayIndex = computed(() => quest.needsCaiqiRepair ? 1 : quest.mainLine?.stepIdx ?? 0);
const daoNotice = computed(() => {
  const flag = player.worldFlags;
  const chosen = flag?.dao_yuzhen ? 'yuzhen' : flag?.dao_taiyin ? 'taiyin' : null;
  if (!chosen || chosen === player.dao || !player.completedQuests.includes('q1_2')) return '';
  const main = player.gongfa && getGongfa(player.gongfa);
  return '当初请教的是' + (chosen === 'taiyin' ? '太阴' : '玉真') +
    '，当前主修' + (main ? '《' + main.name + '》' : '尚未确定') + '。实际修行以主修功法为准。';
});
const emit = defineEmits<{ (e: 'action', action: any): void }>();

function typeLabel(t: string): string {
  return t === 'main' ? '主线' : t === 'side' ? '支线' : t === 'hidden' ? '隐藏' : '彩蛋';
}

function realmNameOf(level: number): string {
  return realmName(level);
}

function rewardText(q: Quest): string {
  const r = q.rewards || {};
  const parts: string[] = [];
  if (r.yuehua) parts.push(`月华+${r.yuehua}`);
  if (r.lingshi) parts.push(`灵石+${r.lingshi}`);
  if (r.reputation) parts.push(`声望+${r.reputation}`);
  if (r.item) parts.push(`${getItemName(r.item)}×1`);
  if (r.spell) parts.push(`《${getSpell(r.spell)?.name || r.spell}》`);
  return parts.join('、') || '无';
}

function accept(id: string) {
  if (quest.accept(id)) {
    emit('action', { type: 'show_message', data: { title: '接取任务', message: '任务已接取，可于「进行中」查看目标。' } });
  }
}

// ===== V3.6：主线关键节点的前端交互项 =====
function curChoices(q: Quest, idx: number) {
  return q.steps[idx]?.choices || [];
}
function curPrompt(q: Quest, idx: number): string {
  return q.steps[idx]?.prompt || '';
}
function goCultivate() {
  emit('action', { type: 'goto_page', data: { page: 'cultivation' } });
}

function pick(questId: string, choiceId: string) {
  const reason = quest.choiceBlock(questId, choiceId);
  const ok = quest.resolveStepChoice(questId, choiceId);
  if (ok && questId === 'q3_1' && (player.caiqiPlan || player.zhujiPlan)) return goCultivate();
  emit('action', {
    type: 'show_message',
    data: ok
      ? { title: '抉择已定', message: '此择已记入《玄鉴纪事》。' }
      : { title: '提示', message: reason || '该抉择当前不可行。' },
  });
}
</script>

<style scoped>
.quest-panel { padding-bottom: 20px; }
.quest-card { background: var(--panel); border: 1px solid var(--border); border-radius: 6px; padding: 10px; margin-top: 8px; }
.quest-head { display: flex; align-items: center; gap: 8px; }
.quest-name { color: var(--accent); font-weight: 700; }
.quest-type { font-size: .7em; color: var(--bg); background: var(--accent2); border-radius: 3px; padding: 1px 6px; }
.quest-desc { color: var(--ink-soft); font-size: .85em; margin: 4px 0; }
.quest-steps { margin: 6px 0; }
.quest-step { font-size: .82em; color: var(--ink-dim); display: flex; gap: 6px; }
.quest-step.done { color: var(--accent2); text-decoration: line-through; }
.quest-step.current { color: var(--ink); }
.step-mark { flex-shrink: 0; }
.quest-rewards { font-size: .78em; color: var(--gold); }
.quest-req { font-size: .78em; color: var(--ink-dim); margin-top: 2px; }
.quest-done-tag { background: var(--panel); border: 1px solid var(--border); border-radius: 4px; padding: 3px 10px; font-size: .8em; color: var(--accent2); }

/* V3.6：主线关键节点交互项 */
.quest-choice { margin-top: 8px; padding: 10px 12px; border: 1px solid rgba(141,52,48,.35); background: rgba(141,52,48,.06); border-radius: 8px; display: flex; flex-direction: column; gap: 7px; }
.qc-head { font-size: .88em; font-weight: 700; color: var(--red); letter-spacing: .06em; }
.qc-prompt { font-size: .9em; color: var(--ink-soft); line-height: 1.8; }
.qc-btn { display: flex; flex-direction: column; gap: 2px; text-align: left; padding: 8px 12px; }
.qc-btn b { font-size: .98em; color: var(--ink); }
.qc-btn span { font-size: .84em; color: var(--ink-dim); }
.qc-btn:disabled { opacity: .68; cursor: not-allowed; }
.qc-btn:not(:disabled):hover { border-color: var(--red); background: rgba(141,52,48,.05); }
</style>
