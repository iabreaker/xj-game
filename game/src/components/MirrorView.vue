<template>
  <div class="mirror-view">
    <h2>🪞 玄鉴</h2>
    <div class="scene-card">
      <div style="text-align:center;margin:16px 0;">
        <svg width="100" height="100" viewBox="0 0 150 150">
          <defs>
            <radialgradient id="mg" cx="50%" cy="42%" r="60%">
              <stop offset="0%" stop-color="#aeb9bd"></stop>
              <stop offset="55%" stop-color="#6d8386"></stop>
              <stop offset="100%" stop-color="#41575a"></stop>
            </radialgradient>
          </defs>
          <circle cx="75" cy="75" r="66" fill="url(#mg)" stroke="#2f4346" stroke-width="4"></circle>
          <circle cx="75" cy="75" r="52" fill="none" stroke="#e8ecea" stroke-width="1.5" opacity=".5"></circle>
          <circle cx="75" cy="75" r="40" fill="none" stroke="#e8ecea" stroke-width="1" opacity=".35"></circle>
          <path d="M52 40 L84 72 L50 96" stroke="#2f4346" stroke-width="3" fill="none"></path>
          <circle cx="75" cy="40" r="9" fill="#eef2ee" opacity=".95"></circle>
        </svg>
      </div>
      <div style="text-align:center;color:var(--accent2);margin-bottom:12px;">你是<b style="color:var(--accent);">{{ player.name }}</b>，玄鉴符种所开。</div>

      <h3>玄鉴状态</h3>
      <div style="font-size:.85em;color:var(--ink-soft);line-height:1.8;">
        <div>镜面裂痕：{{ unresolvedCracks(player.mirrorCracks) }} / 7 道</div>
        <div>已修复：{{ player.mirrorCracks }} 道</div>
        <div>仙鉴碎片：{{ player.mirrorFrags }} 枚（共需7枚）</div>
      </div>

      <div v-if="player.mirrorFrags > 0 && player.mirrorCracks < 7" style="margin-top:12px;">
        <button class="action-btn primary" @click="restore">修复裂痕（1碎片）</button>
      </div>
    </div>

    <div class="scene-card">
      <h3>果位（59道）</h3>
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(80px,1fr));gap:4px;font-size:.8em;">
        <div v-for="dao in ALL_DAO" :key="dao.id" style="background:var(--panel);padding:4px 6px;border-radius:4px;text-align:center;">
          {{ dao.name }}
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { usePlayerStore } from '../stores/player';
import { ALL_DAO } from '../data/daotong';
import { unresolvedCracks } from '@/engine/daotai';

const player = usePlayerStore();

function restore() {
  if (player.restoreMirrorCrack()) {
    alert('修复成功！');
  }
}
</script>
