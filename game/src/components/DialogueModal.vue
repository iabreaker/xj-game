<template>
  <div v-if="dialogue && dialogue.data" class="modal">
    <div class="modal-card">
      <span class="modal-close" @click="$emit('close')">×</span>
      <div class="modal-title">
        {{ dialogue.data.npcName }}
        <span style="color:var(--ink-soft);font-size:.85em;margin-left:8px;">
          {{ dialogue.data.npcRealm }} · {{ dialogue.data.relation }}
        </span>
      </div>

      <div class="dialogue">
        <div v-for="(line, i) in dialogue.data.lines" :key="i" class="line" :class="line.speaker">
          <template v-if="line.speaker === 'npc'">{{ dialogue.data.npcName }}：</template>
          <template v-if="line.speaker === 'player'">你：</template>
          {{ line.text }}
        </div>
      </div>

      <div class="options" style="margin-top:16px;">
        <!-- V3.10（NPC-07）：门槛未达的选项灰显 + hint（GDD-10 §4.1），点击仍返回提示而非静默 -->
        <button
          v-for="opt in dialogue.data.options"
          :key="opt.id"
          class="action-btn"
          :class="{ disabled: opt.disabled }"
          :title="opt.hint || ''"
          @click="$emit('select', opt)"
        >
          {{ opt.text }}<span v-if="opt.disabled" class="opt-hint">{{ opt.hint }}</span>
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { Dialogue } from '../engine/dialogue';
import type { DialogueOption } from '../stores/types';

defineProps<{ dialogue: { active: boolean; data: Dialogue | null } }>();
defineEmits<{
  (e: 'select', opt: DialogueOption): void;
  (e: 'close'): void;
}>();
</script>

<style scoped>
/* V3.10（NPC-07）：门槛未达的选项——灰显但**仍可点击**（点了给 hint，不做静默死按钮） */
.action-btn.disabled {
  opacity: .55;
  border-style: dashed;
  display: inline-flex;
  align-items: baseline;
  gap: 6px;
}
.opt-hint {
  font-size: .78em;
  color: var(--ink-dim);
}
</style>
