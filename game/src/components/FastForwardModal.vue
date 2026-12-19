<template>
  <div class="modal" @click.self="$emit('close')">
    <div class="modal-card ff-card">
      <div class="modal-title">
        闭关推演
        <span class="modal-close" @click="$emit('close')">×</span>
      </div>

      <!-- 阶段一：择年 -->
      <template v-if="phase === 'pick'">
        <div class="ff-note">
          推演以「年」为单位结算：世界照常运转，他人破境、离世、势力起落、大势推移皆记入结算页。<br />
          若窗口内出现需你抉择的凶险之事，推演会停在其前一年，等你处置后可继续推演余下年份。
        </div>
        <div class="year-row">
          <button
            v-for="y in presetYears"
            :key="y"
            class="year-btn"
            :class="{ picked: years === y }"
            @click="years = y"
          >
            {{ y }} 年
          </button>
        </div>
        <div class="year-row">
          <span class="custom-label">自定：</span>
          <input v-model.number="customYears" class="year-input" type="number" min="1" max="200" />
          <button class="year-btn" :class="{ picked: years === customYears }" @click="years = customYears">年</button>
        </div>
        <div class="ff-meta">
          当前：第 {{ time.year }} 年 · {{ time.seasonName }}季 · 你 {{ player.age }} 岁 · {{ player.realmDisplay }} ·
          寿元上限 {{ player.realmInfo.life === Infinity ? '∞' : player.realmInfo.life + ' 岁' }} ·
          行动力 {{ player.ap }}/{{ player.maxAp }}（每季 +{{ quarterRecover }}）
        </div>
        <div class="modal-options">
          <button class="action-btn primary" @click="run(years)">开始推演</button>
          <button class="action-btn" @click="$emit('close')">再等一等</button>
        </div>
      </template>

      <!-- 阶段二：结算页 -->
      <template v-else>
        <div class="ff-summary">{{ result?.summary }}</div>

        <div v-if="result?.interrupted" class="ff-interrupt">
          <b>推演中断</b>
          <div v-if="result.interruptEvent">
            第 {{ result.interruptEvent.year }} 年 · {{ result.interruptEvent.title }}——{{ result.interruptEvent.desc }}
            <div class="ff-interrupt-hint">
              {{ event.lastChoice ? '此事已由你亲决，结果如下。' : '此事务须你亲自处置，已为你揭开。' }}
            </div>
          </div>
          <div v-else>寿元已尽，推演到此为止。</div>
        </div>

        <!-- V3.7：中断事件的处置结果（原先处置后回到本页，看不到自己选了什么） -->
        <div v-if="event.lastChoice" class="ff-choice">
          <div class="ff-choice-head">
            <b>你的处置</b>
            <span>第 {{ event.lastChoice.year }} 年 · {{ event.lastChoice.title }}</span>
          </div>
          <div class="ff-choice-text">→ {{ event.lastChoice.text }}</div>
          <div v-if="event.lastChoice.result" class="ff-choice-result">{{ event.lastChoice.result }}</div>
        </div>

        <div v-if="!result?.changes.length" class="ff-empty">山中无事，岁月静好。</div>

        <div v-for="sec in result?.grouped || []" :key="sec.kind" class="ff-section">
          <div class="ff-sec-head">
            <span class="ff-sec-name">{{ sec.label }}</span>
            <span class="ff-sec-count">{{ sec.items.length }}</span>
          </div>
          <div class="ff-items">
            <div v-for="(c, i) in sec.items.slice(0, shown[sec.kind] ?? 12)" :key="i" class="ff-item" :class="'sev-' + c.severity">
              <span class="ff-year">第{{ c.year }}年</span>
              <span class="ff-text">{{ c.text }}</span>
            </div>
          </div>
          <button v-if="sec.items.length > (shown[sec.kind] ?? 12)" class="ff-more" @click="more(sec.kind, sec.items.length)">
            展开全部（余 {{ sec.items.length - (shown[sec.kind] ?? 12) }} 条）
          </button>
        </div>

        <div class="modal-options">
          <button class="action-btn primary" @click="$emit('close')">出关</button>
          <button v-if="time.ffRemaining > 0" class="action-btn" @click="run(time.ffRemaining)">
            继续推演（余 {{ time.ffRemaining }} 年）
          </button>
          <button class="action-btn" @click="phase = 'pick'">另择年数</button>
        </div>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed } from 'vue';
import { useTimeStore } from '../stores/time';
import { usePlayerStore, actionPointsOf } from '../stores/player';
import { useEventStore } from '../stores/event';
import type { ChangeKind } from '../engine/time_advance';

defineEmits<{ (e: 'close'): void }>();

const time = useTimeStore();
const player = usePlayerStore();
const event = useEventStore();

const presetYears = [1, 3, 5, 10, 30];
const years = ref(5);
const customYears = ref(5);
const shown = reactive<Partial<Record<ChangeKind, number>>>({});

const quarterRecover = computed(() => actionPointsOf(player.realm).quarter);

/**
 * V3.7 关键修复：结算结果取自 store（time.lastAdvance），而非组件本地状态。
 * 中断时事件弹窗会压在推演弹窗之上 → 本组件被卸载；此前的本地 result/phase 随之丢失，
 * 事件处置完弹窗重挂载后便「跳回择年窗口」。改用 store 状态后，重挂载即回到结算页。
 */
const phase = ref<'pick' | 'result'>(time.lastAdvance ? 'result' : 'pick');
const result = computed(() => time.lastAdvance);

function run(n: number) {
  const count = Math.max(1, Math.min(200, Math.floor(n || 1)));
  time.advanceYears(count);
  phase.value = 'result';
}

function more(kind: ChangeKind, total: number) {
  shown[kind] = total;
}
</script>

<style scoped>
.ff-card { max-width: 620px; width: 92vw; }
.ff-note { font-size: .95em; color: var(--ink-soft); line-height: 1.85; }
.year-row { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-top: 12px; }
.year-btn {
  background: var(--paper3); border: 1px solid var(--line); color: var(--ink);
  border-radius: 8px; padding: 7px 14px; cursor: pointer; font-size: 1em; font-family: inherit;
}
.year-btn.picked { background: var(--accent); border-color: var(--accent); color: #fff; font-weight: 700; }
.custom-label { font-size: .95em; color: var(--ink-soft); }
.year-input {
  width: 84px; background: var(--bg); border: 1px solid var(--border); color: var(--ink);
  border-radius: 6px; padding: 7px 10px; font-size: 1em; font-family: inherit;
}
.ff-meta { margin-top: 12px; font-size: .9em; color: var(--ink-dim); line-height: 1.7; }

.ff-summary {
  margin: 10px 0; padding: 10px 12px; border-radius: 8px;
  background: var(--paper-dim); color: var(--accent); font-weight: 700; font-size: 1.02em;
}
.ff-interrupt {
  border: 1px solid var(--red); background: rgba(141,52,48,.07); border-radius: 8px;
  padding: 10px 12px; font-size: .95em; color: var(--ink); line-height: 1.8;
}
.ff-interrupt b { color: var(--red); }
.ff-interrupt-hint { color: var(--red); font-size: .9em; margin-top: 4px; }

/* V3.7：处置结果 */
.ff-choice {
  margin-top: 10px; padding: 10px 12px; border-radius: 8px;
  background: rgba(30,95,85,.07); border: 1px solid rgba(30,95,85,.22);
}
.ff-choice-head { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; flex-wrap: wrap; }
.ff-choice-head b { color: var(--accent); font-size: .95em; }
.ff-choice-head span { color: var(--ink-dim); font-size: .84em; }
.ff-choice-text { font-size: 1em; color: var(--ink); margin-top: 4px; }
.ff-choice-result { font-size: .92em; color: var(--ink-soft); line-height: 1.8; margin-top: 3px; }

.ff-empty { color: var(--ink-dim); padding: 14px 0; text-align: center; }

.ff-section { margin-top: 12px; }
.ff-sec-head { display: flex; align-items: baseline; gap: 8px; border-bottom: 1px solid var(--line); padding-bottom: 4px; }
.ff-sec-name { color: var(--accent); font-weight: 700; font-size: 1.02em; }
.ff-sec-count { color: var(--ink-dim); font-size: .9em; }
.ff-items { display: flex; flex-direction: column; }
.ff-item { display: flex; gap: 8px; padding: 5px 0; font-size: .95em; border-bottom: 1px dashed var(--line); }
.ff-item:last-child { border-bottom: none; }
.ff-year { color: var(--ink-dim); flex-shrink: 0; }
.ff-text { color: var(--ink-soft); line-height: 1.7; }
.sev-good .ff-text { color: var(--green); }
.sev-warn .ff-text { color: var(--gold3); }
.sev-danger .ff-text { color: var(--red); }
.ff-more {
  margin-top: 6px; background: transparent; border: 1px dashed var(--line);
  color: var(--accent); border-radius: 6px; padding: 5px 12px; cursor: pointer; font-size: .9em; font-family: inherit;
}
</style>
