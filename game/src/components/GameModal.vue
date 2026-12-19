<template>
  <div class="modal" @click.self="$emit('close')">
    <div class="modal-card">
      <span class="modal-close" @click="$emit('close')">×</span>
      <div class="modal-title">{{ title }}</div>
      <div class="modal-message" style="color:var(--ink-soft);line-height:1.8;margin:12px 0;white-space:pre-wrap;">{{ message }}</div>
      <div class="modal-options" style="display:flex;gap:8px;margin-top:16px;">
        <button v-for="opt in options" :key="opt.id" class="action-btn" :class="{primary: options.length===1}" @click="$emit('select', opt.id)">
          {{ opt.text }}
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
defineProps<{
  title: string;
  message: string;
  options: { id: string; text: string }[];
}>();
defineEmits<{
  (e: 'close'): void;
  (e: 'select', id: string): void;
}>();
</script>
