<template>
  <div class="toast-box">
    <div v-for="(t, i) in toasts" :key="i" class="toast">{{ t }}</div>
  </div>
</template>

<script setup lang="ts">
defineProps<{ toasts: string[] }>();
</script>
