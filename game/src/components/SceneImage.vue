<template>
  <div class="scene-image">
    <!-- 高质量场景图（Vite import加载） -->
    <img v-if="sceneImg" :src="sceneImg" :alt="sceneId" loading="lazy" />
    <!-- 降级：Canvas简笔绘制 -->
    <canvas v-else ref="canvasRef" :width="canvasW" :height="canvasH" style="display:block;width:100%;"></canvas>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, watch, nextTick } from 'vue';

// 静态导入所有场景图（Vite构建时处理）
// ⚠ V3.30 起为 WebP（源 PNG 存 src/assets/scenes/_originals/，供回滚与再生成）。
//   换格式必须同步 scripts/build-offline.mjs 与 scripts/check-offline.mjs 的扩展名正则，
//   否则离线包门禁会红（那两处是按扩展名反查图片的）。
import wangyueImg from '../assets/scenes/wangyue_home.webp';
import daliImg from '../assets/scenes/dali_shan.webp';
import xiuyueImg from '../assets/scenes/xiuyue_zong.webp';
import anliImg from '../assets/scenes/anli_county.webp';
import luoxiaImg from '../assets/scenes/luoxia_shan.webp';

const props = defineProps<{
  sceneId: string;
  subId?: string | null;
  season: string;
  timeOfDay: string;
}>();

// 场景图映射
const SCENE_IMAGES: Record<string, string> = {
  wangyue_home: wangyueImg,
  dali_shan_foot: daliImg,
  dali_shan_deep: daliImg,
  meichishan_dongfu: daliImg,
  xiuyue_zong: xiuyueImg,
  yuehua_yuanfu: xiuyueImg,
  anli_county: anliImg,
  luoxia_shan: luoxiaImg,
};

const sceneImg = computed(() => SCENE_IMAGES[props.sceneId] || null);

// ===== Canvas降级绘制 =====
const canvasRef = ref<HTMLCanvasElement | null>(null);
const canvasW = 600;
const canvasH = 180;

function getColors() {
  const isNight = props.timeOfDay === '深夜';
  const isEvening = props.timeOfDay === '傍晚';
  let skyTop, skyBottom, ground, accent;
  if (isNight) { skyTop = '#1a1a2e'; skyBottom = '#16213e'; ground = '#0f1c2e'; accent = '#e8e8e8'; }
  else if (isEvening) { skyTop = '#c45c3a'; skyBottom = '#e8a060'; ground = '#3a2a1a'; accent = '#f0d090'; }
  else {
    if (props.season === '春') { skyTop = '#7ec8e3'; skyBottom = '#c8e6c9'; ground = '#4a7c4a'; accent = '#f0f0c0'; }
    else if (props.season === '夏') { skyTop = '#4fc3f7'; skyBottom = '#b3e5fc'; ground = '#2e7d32'; accent = '#fff9c4'; }
    else if (props.season === '秋') { skyTop = '#ffa726'; skyBottom = '#ffe0b2'; ground = '#8d6e63'; accent = '#d4a843'; }
    else { skyTop = '#b0bec5'; skyBottom = '#eceff1'; ground = '#546e7a'; accent = '#cfd8dc'; }
  }
  return { skyTop, skyBottom, ground, accent };
}

function drawScene() {
  if (sceneImg.value) return;  // 有图片不绘制
  const canvas = canvasRef.value;
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const { skyTop, skyBottom, ground, accent } = getColors();
  const h = canvasH, w = canvasW;

  const skyGrad = ctx.createLinearGradient(0, 0, 0, h * 0.7);
  skyGrad.addColorStop(0, skyTop);
  skyGrad.addColorStop(1, skyBottom);
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, w, h * 0.7);
  ctx.fillStyle = ground;
  ctx.fillRect(0, h * 0.7, w, h * 0.3);

  if (props.timeOfDay === '深夜') {
    ctx.fillStyle = accent;
    ctx.beginPath(); ctx.arc(w * 0.75, h * 0.2, 22, 0, Math.PI * 2); ctx.fill();
  } else if (props.timeOfDay === '正午' || props.timeOfDay === '清晨') {
    ctx.fillStyle = accent;
    ctx.beginPath(); ctx.arc(w * 0.8, h * 0.15, 18, 0, Math.PI * 2); ctx.fill();
  }

  // 山脉
  ctx.fillStyle = '#3a4a3a';
  ctx.beginPath();
  ctx.moveTo(0, h * 0.7);
  ctx.lineTo(w * 0.2, h * 0.3);
  ctx.lineTo(w * 0.4, h * 0.5);
  ctx.lineTo(w * 0.6, h * 0.2);
  ctx.lineTo(w * 0.8, h * 0.4);
  ctx.lineTo(w, h * 0.6);
  ctx.lineTo(w, h); ctx.lineTo(0, h);
  ctx.fill();
}

onMounted(() => {
  if (!sceneImg.value) {
    nextTick(() => drawScene());
  }
});

watch(() => [props.sceneId, props.timeOfDay, props.season], () => {
  if (!sceneImg.value) {
    nextTick(() => drawScene());
  }
});
</script>
