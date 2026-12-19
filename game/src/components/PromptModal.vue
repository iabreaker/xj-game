<template>
  <div class="modal" @click.self="$emit('cancel')">
    <div class="modal-card">
      <span class="modal-close" @click="$emit('cancel')">×</span>
      <div class="modal-title">{{ title }}</div>
      <div class="modal-message" style="color:var(--ink-soft);line-height:1.8;margin:12px 0;white-space:pre-wrap;">{{ message }}</div>
      <input
        ref="inputEl"
        v-model="value"
        class="prompt-input"
        :placeholder="placeholder"
        @keyup.enter="$emit('confirm', value)"
        @keyup.esc="$emit('cancel')"
      />
      <div class="modal-options" style="display:flex;gap:8px;margin-top:16px;">
        <button class="action-btn primary" @click="$emit('confirm', value)">{{ confirmText }}</button>
        <button class="action-btn" @click="$emit('cancel')">取消</button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue';

const props = defineProps<{
  title: string;
  message?: string;
  placeholder?: string;
  confirmText?: string;
  initialValue?: string;
}>();

defineEmits<{
  (e: 'confirm', value: string): void;
  (e: 'cancel'): void;
}>();

const value = ref(props.initialValue || '');
const inputEl = ref<HTMLInputElement | null>(null);

onMounted(() => {
  // 自动聚焦，避免 JS 线程阻塞；移动端友好
  setTimeout(() => inputEl.value?.focus(), 50);
});
</script>

<style scoped>
.prompt-input {
  width: 100%;
  box-sizing: border-box;
  background: var(--card);
  color: var(--ink);
  border: 1px solid var(--border);
  border-radius: 6px;
  padding: 8px 12px;
  font-size: 1em;
}
.prompt-input:focus { outline: none; border-color: var(--accent); }
</style>
