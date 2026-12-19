<template>
  <div class="character-panel">
    <h2>👤 角色面板</h2>

    <!-- 基本信息 -->
    <div class="scene-card">
      <h3>基本信息</h3>
      <div class="info-grid">
        <div><span class="label">姓名</span><span class="value">{{ player.name }}</span></div>
        <div><span class="label">势力</span><span class="value">{{ factionName }}</span></div>
        <div><span class="label">道号</span><span class="value" style="color:var(--gold);">{{ hasTitle ? player.titleDisplay : '未授号' }}</span></div>
        <div><span class="label">年龄</span><span class="value">{{ player.age }}岁</span></div>
        <div><span class="label">境界</span><span class="value" style="color:var(--accent);">{{ player.realmDisplay }}</span></div>
        <div><span class="label">道途</span><span class="value">{{ player.daoPath === 'zijin' ? '紫金道' : '服气养性道' }}</span></div>
        <div><span class="label">道统</span><span class="value">{{ daoName }}</span></div>
      </div>
    </div>

    <!-- 属性 -->
    <div class="scene-card">
      <h3>资质属性</h3>
      <div class="info-grid">
        <div><span class="label">白毫</span><span class="value">{{ talentName }}</span></div>
        <div><span class="label">道慧</span><span class="value">{{ daohuiName }}</span></div>
        <div><span class="label">命数</span><span class="value">{{ player.mingshu || '无' }}</span></div>
        <div><span class="label">道行</span><span class="value">{{ player.daoxing }}</span></div>
        <div><span class="label">战力</span><span class="value">{{ player.power }}</span></div>
        <div><span class="label">生机</span><span class="value">{{ player.maxHp }}</span></div>
      </div>
      <!-- V3.1（4.8）：出生命格词条 -->
      <div v-if="player.traits?.length" class="traits-box">
        <div class="traits-title">命中词条</div>
        <span v-for="t in player.traits" :key="t.name" class="trait-chip" :class="'tq-' + t.quality">{{ t.quality }}·{{ t.name }}</span>
      </div>
    </div>

    <!-- 修为进度（V3.7 bugfix：突破入口仅保留在「修炼」页，此处只作状态展示） -->
    <div class="scene-card">
      <h3>修为进度</h3>
      <div style="font-size:.85em;color:var(--ink-soft);">
        {{ player.xw }} / {{ player.nextGate === Infinity ? '∞' : player.nextGate }}
      </div>
      <div class="cult-bar"><div class="cult-fill" :style="{width: cultPct}"></div></div>
      <div v-if="player.canBreakthroughMajor"
           style="font-size:.78em;color:var(--ink-dim);margin-top:6px;">
        大境已圆满，可往「修炼」页行突破之事（小境自会水到渠成，无须劳你动手）。
      </div>
    </div>

    <!-- 功法 -->
    <div class="scene-card">
      <h3>功法（{{ player.spells.length }}）</h3>
      <div v-if="!player.spells.length" style="color:var(--ink-dim);">尚未习得任何功法</div>
      <div v-else class="spell-list">
        <div v-for="id in player.spells" :key="id" class="spell-item">
          <span class="spell-name">{{ getSpell(id)?.name }}</span>
          <span class="spell-desc">{{ getSpell(id)?.desc }}</span>
        </div>
      </div>
      <div style="font-size:.78em;color:var(--ink-dim);margin-top:6px;">功法获取：族长正院兑换 / 传功殿·藏经阁 / 坊市寻购</div>
    </div>

    <!-- 神通（V2.6：人物状态栏展示；V2.10：本道途五道全列——已得金色/未得灰，收集进度可视化） -->
    <div class="scene-card">
      <h3>神通 · {{ daoCnOf(player.dao) }}道五果（{{ player.shentong.filter(s => sameDao(s)).length }}/5）</h3>
      <!-- V3.17（T1）露出补齐：此前上位/下位只存在于数据与引擎判定里，玩家在界面上看不见 -->
      <div style="font-size:.8em;color:var(--ink-dim);margin:2px 0 6px;line-height:1.6;">
        位阶：<span style="color:var(--gold);">上位</span>为求金正道之根（五道皆上位 ⇒ 落<b>正位</b>）；
        <span style="color:var(--blue);">下位</span>为<b>余位</b>之根，须待前三道本道上位证就后方可修入。
      </div>
      <div class="spell-list">
        <div v-for="st in daoShentongs" :key="st.id" class="spell-item" :class="{ obtained: player.shentong.includes(st.id) }">
          <span class="spell-name" :style="{color: player.shentong.includes(st.id) ? 'var(--gold)' : 'var(--ink-dim)'}">
            {{ player.shentong.includes(st.id) ? '✦' : '◇' }} {{ st.name }}（第{{ st.seq }}道·{{ st.cat }}类·<b :style="{color: st.tier === 'upper' ? 'var(--gold)' : 'var(--blue)'}">{{ st.tier === 'upper' ? '上位' : '下位' }}</b>）
          </span>
          <span class="spell-desc">{{ player.shentong.includes(st.id) ? st.desc : `未修成——可于藏经阁/坊市/对战/任务获取功法` }}</span>
        </div>
      </div>
      <div v-if="extraDaoShentongs.length" style="margin-top:6px;">
        <div style="font-size:.78em;color:var(--accent2);margin-bottom:2px;">异道神通（机缘所得）：</div>
        <div class="spell-list">
          <div v-for="st in extraDaoShentongs" :key="st.id" class="spell-item">
            <span class="spell-name" style="color:var(--accent2);">✦ {{ st.name }}（{{ st.daoName }}·第{{ st.seq }}道）</span>
          </div>
        </div>
      </div>
      <div style="font-size:.78em;color:var(--ink-dim);margin-top:6px;">获取渠道：藏经阁研读 / 坊市寻购 / 对战缴获 / 神通寻访任务 / 月华元府求法</div>
    </div>

    <!-- 装备 -->
    <div class="scene-card">
      <h3>装备</h3>
      <div class="equip-grid">
        <div class="equip-slot" :class="{empty: !player.equipment.weapon}" @click="unequip('weapon')">
          <div class="slot-label">武器</div>
          <div class="slot-item">{{ player.equipment.weapon ? getItemName(player.equipment.weapon) : '无' }}</div>
        </div>
        <div class="equip-slot" :class="{empty: !player.equipment.armor}" @click="unequip('armor')">
          <div class="slot-label">护甲</div>
          <div class="slot-item">{{ player.equipment.armor ? getItemName(player.equipment.armor) : '无' }}</div>
        </div>
      </div>
    </div>

    <!-- 丹药服用（V3.8：只有修为增益丹可当场服；破境/疗伤丹各有其作用点，此处只作说明） -->
    <div class="scene-card">
      <h3>丹药</h3>
      <div v-if="!danItems.length" style="color:var(--ink-dim);">无丹药可用</div>
      <div v-else class="dan-list">
        <div v-for="item in danItems" :key="item.itemId" class="dan-item">
          <span class="dan-name">{{ getItemName(item.itemId) }} ×{{ item.count }}</span>
          <button v-if="danUsableHere(item.itemId)" class="action-btn" style="font-size:.8em;padding:2px 8px;" @click="useDan(item.itemId)">服用</button>
          <span v-else style="font-size:.75em;color:var(--ink-dim);">{{ danHint(item.itemId) }}</span>
        </div>
      </div>
    </div>

    <!-- 静坐修炼 -->
    <div class="scene-card">
      <h3>静坐修炼</h3>
      <div style="font-size:.85em;color:var(--ink-soft);margin-bottom:8px;">消耗1行动力进行修炼，修为+{{ speedEstimate }}</div>
      <button class="action-btn primary" @click="onCultivate">🧘 静坐修炼（1 行动力）</button>
      <button class="action-btn" style="margin-left:8px;" @click="onMoonBath">🌙 月华灌顶（10月华）</button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { usePlayerStore } from '../stores/player';
import { getSpell } from '../data/spells';
import { getItem, getItemName } from '../data/items';
import { getDaoTong } from '../data/daotong';
import { titleRankOf } from '../data/titles';
import { getShentong, getShentongsByDao } from '../data/shentong';
import { getFactionConfig, normalizeFactionId } from '../data/faction-config';
import { cultivate, moonBath, cultSpeed } from '../engine/cultivation';
import type { PlayerState } from '../stores/types';

const player = usePlayerStore();
const emit = defineEmits<{ (e: 'action', action: any): void }>();

const factionName = computed(() => getFactionConfig(normalizeFactionId(player.faction))?.name || '散修');

const hasTitle = computed(() => titleRankOf(player.realm, player.minor) > 0);

const daoName = computed(() => player.dao ? (getDaoTong(player.dao)?.name || '—') : '—');
const talentName = computed(() => ['无白毫','白毫二寸','白毫四寸','白毫六寸','白毫九寸'][player.talent]);
const daohuiName = computed(() => ['','末等','中等','上等','修道奇才'][player.daohui]);

// ===== V2.10：本道途五道神通全列（已得/未得） =====
function daoCnOf(dao?: string): string {
  if (!dao) return '未定';
  return getDaoTong(dao)?.name || dao;
}
const daoShentongs = computed(() => getShentongsByDao(player.dao || 'taiyin'));
function sameDao(stId: string): boolean {
  return daoShentongs.value.some(s => s.id === stId);
}
const extraDaoShentongs = computed(() =>
  player.shentong
    .map(id => getShentong(id))
    .filter((s): s is NonNullable<typeof s> => !!s && s.dao !== (player.dao || 'taiyin'))
);

const cultPct = computed(() => {
  if (player.nextGate === Infinity || player.nextGate === 0) return '100%';
  return `${Math.min(100, (player.xw / player.nextGate) * 100)}%`;
});

const speedEstimate = computed(() => cultSpeed(player as unknown as PlayerState));

const danItems = computed(() => player.inventory.filter(i => {
  const item = getItem(i.itemId);
  return item?.category === 'dan';
}));

function onCultivate() {
  // V2.2兜底：凡人自动开窍
  if (player.realm === 0) {
    player.openLingQiao(true);
    emit('action', { type: 'show_message', data: { title: '灵窍开启', message: '玄珠符种降入丹田，你现为 胎息·玄景。' } });
    return;
  }
  emit('action', { type: 'cultivate', callback: (r: string) => {
    if (r === 'ok') emit('action', { type: 'show_message', data: { title: '修炼', message: '修炼完成，修为有所增长。' } });
  }});
}

function onMoonBath() {
  emit('action', { type: 'moon_bath', callback: (r: string) => {
    if (r === 'fail') emit('action', { type: 'show_message', data: { title: '提示', message: '月华不足，需要10点月华。' } });
  }});
}

function useDan(itemId: string) {
  const r = player.useDan(itemId);
  emit('action', { type: 'show_message', data: { title: r.ok ? '服用丹药' : '提示', message: r.msg } });
}

/** 修为增益丹方可当场服用；破境丹与疗伤丹各有唯一作用点 */
function danUsableHere(itemId: string): boolean {
  return getItem(itemId)?.effect?.type === 'cult_speed';
}
function danHint(itemId: string): string {
  const t = getItem(itemId)?.effect?.type;
  if (t === 'breakthrough') return '破境用丹 · 于修炼页突破时消耗';
  if (t === 'heal') return '伤时回生 · 于战斗中服用';
  return '暂无可施用之处';
}

function unequip(slot: 'weapon' | 'armor') {
  const r = player.unequipFaqi(slot);
  if (r.ok) emit('action', { type: 'show_message', data: { title: '卸下装备', message: r.msg } });
}
</script>

<style scoped>
.character-panel { padding-bottom: 20px; }
.info-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; font-size: .9em; }
.info-grid .label { color: var(--ink-dim); display: inline-block; width: 60px; }
.info-grid .value { color: var(--ink); }
.spell-list { display: flex; flex-direction: column; gap: 8px; }
.spell-item { background: var(--panel); padding: 8px; border-radius: 6px; }
.spell-name { color: var(--accent); font-weight: 700; margin-right: 8px; }
.spell-desc { color: var(--ink-soft); font-size: .85em; }
.equip-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }.equip-slot { background: var(--panel); border: 1px solid var(--border); border-radius: 6px; padding: 12px; text-align: center; cursor: pointer; }
.equip-slot.empty { border-style: dashed; }
.equip-slot:hover { border-color: var(--accent); }
.slot-label { color: var(--ink-dim); font-size: .8em; }
.slot-item { color: var(--accent); font-weight: 700; margin-top: 4px; }
.dan-list { display: flex; flex-direction: column; gap: 6px; }
.dan-item { display: flex; justify-content: space-between; align-items: center; background: var(--panel); padding: 6px 12px; border-radius: 6px; }
.dan-name { color: var(--accent); font-size: .9em; }
.traits-box { margin-top: 10px; padding: 8px 10px; background: var(--paper-dim, #f3ecdd); border-radius: 6px; }
.traits-title { font-size: .78em; color: var(--ink-dim); margin-bottom: 4px; }
.trait-chip { display: inline-block; font-size: .75em; padding: 1px 8px; border-radius: 10px; margin: 2px 4px 2px 0; border: 1px solid var(--line, #d8d0c0); }
.tq-凡品 { background: #eee; color: #666; }
.tq-良品 { background: #e8f3e8; color: #2c6e2c; }
.tq-上品 { background: #e8f0f8; color: #2c5c8e; }
.tq-奇珍 { background: #f8eef8; color: #8e2c8e; }
.tq-天命 { background: #f8eede; color: #b8860b; }
</style>
