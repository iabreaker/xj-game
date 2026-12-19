<template>
  <div class="map-view">
    <h2>🗺️ 天下舆图</h2>

    <!-- 世界舆图（水墨 SVG 内联，势力点可点击、按境界渐次开放） -->
    <div class="scene-card">
      <div class="map-tabs">
        <button :class="{ active: currentRegion === null }" @click="currentRegion = null">全图（72）</button>
        <button v-for="r in MAP_REGIONS" :key="r.id" :class="{ active: currentRegion === r.id }" @click="currentRegion = r.id">
          {{ r.cn }}（{{ regionCount(r.id) }}）
        </button>
      </div>
      <div class="map-legend">
        <span class="lg open">● 已开放</span>
        <span class="lg locked">○ 暂无开放</span>
        <span class="lg home">★ 望月李氏</span>
        <span class="lg hint">点击势力前往 / 查看详情</span>
      </div>
      <div ref="mapWrap" class="map-svg-wrap" v-html="worldMapSvg" @click="onMapClick"></div>
      <div class="map-tip">山水舆图 · 卧游天下。南方与海外势力已辟场景，境界精进即可点击前往；未至之境云烟锁。</div>
    </div>

    <!-- 当前位置 + 可达场景（原导航保留） -->
    <div class="scene-card">
      <h3>当前位置</h3>
      <div style="color:var(--accent);font-size:1.1em;font-weight:700;">{{ world.scene?.name || '—' }}</div>
      <div style="color:var(--ink-soft);font-size:.85em;margin:4px 0;">{{ world.scene?.desc || '' }}</div>
    </div>

    <h3 style="margin-top:20px;">可达场景</h3>
    <div v-if="!reachableScenes.length" style="color:var(--ink-dim);">当前位置无路可走</div>
    <div v-else>
      <div v-for="s in reachableScenes" :key="s.id" class="scene-card map-scene-card" @click="tryMove(s.id)">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <div>
            <span style="color:var(--accent);font-weight:700;">{{ s.name }}</span>
            <span style="color:var(--ink-dim);font-size:.8em;margin-left:8px;">{{ typeLabel(s.type) }}</span>
            <span v-if="!canGo(s)" style="color:var(--red);font-size:.8em;margin-left:8px;">境界不足</span>
          </div>
          <div style="color:var(--ink-soft);font-size:.8em;">需{{ realmName(s.realmReq) }} · -{{ s.actionCost }}AP</div>
        </div>
        <div style="color:var(--ink-soft);font-size:.85em;margin-top:4px;">{{ s.desc }}</div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, watch, nextTick } from 'vue';
import { useWorldStore } from '../stores/world';
import { usePlayerStore } from '../stores/player';
import { SCENES, getScene, type SceneType } from '../data/scenes';
import { realmName } from '../data/realms';
import { MAP_REGIONS, MAP_FACTIONS, getMapFaction, isMapFactionOpen, levelNameOf, mapFactionLevelById, LEVEL_REALM, TYPE_COLORS, type MapRegionId } from '../data/map';
import worldMapSvg from '../assets/world_map.svg?raw';

const world = useWorldStore();
const player = usePlayerStore();
const app = (window as any).__APP__;

const currentRegion = ref<MapRegionId | null>(null);
const mapWrap = ref<HTMLElement | null>(null);
const scenes = SCENES;

const regionCount = (id: MapRegionId) => MAP_FACTIONS.filter(f => f.region === id).length;

// SVG data-region（中文名）→ map.ts 区域 id
const REGION_CN_TO_ID: Record<string, MapRegionId> = {
  北部区域: 'north', 西部区域: 'west', 中部区域: 'central', 东部海域: 'east',
};

/** 应用地图状态：按区域筛选 + 境界锁定（未开放置灰） */
function applyMapState() {
  const wrap = mapWrap.value;
  if (!wrap) return;
  const nodes = wrap.querySelectorAll<SVGGElement>('.faction');
  nodes.forEach(el => {
    const id = el.dataset.id || '';
    const mf = getMapFaction(id);
    const regionCn = el.dataset.region || '';
    const regionId = REGION_CN_TO_ID[regionCn];
    // 区域筛选
    const inRegion = currentRegion.value === null || regionId === currentRegion.value;
    // 境界锁定
    const open = mf ? isMapFactionOpen(mf, player.realm) : true;
    const locked = !open;
    el.style.opacity = locked ? '0.32' : '';
    el.style.filter = locked ? 'grayscale(0.8)' : '';
    el.style.display = inRegion ? '' : 'none';
    el.style.cursor = locked ? 'not-allowed' : 'pointer';
  });
}

onMounted(() => nextTick(applyMapState));
watch(currentRegion, () => nextTick(applyMapState));
watch(() => player.realm, () => nextTick(applyMapState));

function onMapClick(e: MouseEvent) {
  const el = (e.target as HTMLElement).closest('.faction') as HTMLElement | null;
  if (!el) return;
  const id = el.dataset.id || '';
  const mf = getMapFaction(id);
  if (!mf) return;
  const open = isMapFactionOpen(mf, player.realm);
  const geo = MAP_REGIONS.find(r => r.id === mf.region)?.cn || '';
  const c = TYPE_COLORS[mf.type];
  const title = mf.name;

  // V3.3：关联场景的势力——点击可前往（地图链接可达）
  const linkedScene = mf.sceneId ? getScene(mf.sceneId) : undefined;
  if (linkedScene) {
    if (!open) {
      app?.showModal?.(`${title} · 境界不足`, `【${mf.type}】${geo}区域 · ${levelNameOf(mf)}\n\n欲往「${linkedScene.name}」，需${realmName(linkedScene.realmReq)}修为（当前${realmName(player.realm)}）。`);
      return;
    }
    app?.showModal?.(`${title} · 可前往`, `${linkedScene.desc}\n\n前往【${linkedScene.name}】需 ${linkedScene.actionCost} AP。`, [
      { id: 'go', text: `前往 ${linkedScene.name}` },
      { id: 'cancel', text: '作罢' },
    ], (choice: string) => {
      if (choice !== 'go') return;
      if (!world.moveTo(mf.sceneId!)) {
        app?.showModal?.('无法前往', '境界不足或行动力不够。');
      }
    });
    return;
  }

  if (!open) {
    app?.showModal?.(`${title} · 暂无开放`, `【${mf.type}】${geo}区域 · ${levelNameOf(mf)}\n\n此势力尚「暂无开放」——待你境界达${levelNameOf(mf)}方可前往。`);
    return;
  }
  const desc = mf.type === '家族' || mf.type === '家族联盟'
    ? '修仙家族，或可与李家通婚结盟。'
    : mf.type === '宗门' ? '修仙宗门，可遣使交好、立约通商。'
    : mf.type === '妖属' ? '妖属盘踞之地，需提防。'
    : mf.type === '海域' || mf.type === '岛屿势力' ? '海外势力，远隔重洋。'
    : mf.type === '国家' ? '凡俗王朝，据一方水土，修士坊市照常开门。'
    : mf.type === '佛寺' ? '释修清净之地，梵音袅袅。'
    : '凡俗势力，据一方水土。';
  app?.showModal?.(`${title} · ${levelNameOf(mf)}`, `【${mf.type}】${geo}区域\n${c ? `色标：${c.text}（${mf.type}）\n` : ''}\n${desc}`);
}

// 可达场景（当前场景的出口）
const reachableScenes = computed(() => {
  if (!world.scene) return [];
  return world.scene.exits
    .map(id => getScene(id))
    .filter((s): s is NonNullable<typeof s> => !!s);
});

function typeLabel(t: SceneType): string {
  const labels: Record<SceneType, string> = {
    home: '本宅', wild: '野外', sect: '宗门', town: '城镇', danger: '危险', special: '特殊'
  };
  return labels[t];
}

function canGo(s: { realmReq: number }): boolean {
  return player.realm >= s.realmReq;
}

function tryMove(id: string) {
  const ok = world.moveTo(id);
  if (!ok) {
    if (app?.showModal) {
      app.showModal('无法前往', '境界不足或行动力不够。');
    }
  }
}
</script>

<style scoped>
.map-view { padding: 12px; }
.map-tabs { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 8px; }
.map-tabs button { padding: 4px 12px; border: 1px solid var(--line); background: var(--paper3); border-radius: 4px; cursor: pointer; font-size: .85em; color: var(--ink-soft); }
.map-tabs button.active { background: var(--accent); color: #fff; border-color: var(--accent); }
.map-legend { display: flex; gap: 12px; font-size: .78em; color: var(--ink-soft); margin-bottom: 6px; flex-wrap: wrap; }
.map-legend .lg.open { color: var(--accent2); }
.map-legend .lg.locked { color: #b0a894; }
.map-legend .lg.home { color: var(--red); }
.map-legend .lg.hint { color: var(--ink-dim); }
.map-svg-wrap { width: 100%; border-radius: 8px; overflow: hidden; border: 1px solid var(--line-strong); box-shadow: 0 8px 24px rgba(17,29,24,.08); background: #e6d5b8; }
.map-svg-wrap :deep(svg) { display: block; width: 100%; height: auto; }
.map-tip { font-size: .78em; color: var(--ink-dim); margin-top: 6px; }
.map-scene-card { cursor: pointer; transition: border-color .2s; }
.map-scene-card:hover { border-color: var(--accent); }
</style>
