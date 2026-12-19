<template>
  <div class="situation-panel">
    <div class="panel-header">
      <h2>天下态势</h2>
      <div class="head-stats">
        <span class="hs"><b>{{ SITUATION_FOOTNOTE.total }}</b> 舆图据点</span>
        <span class="hs"><b>{{ familyFactions().length }}</b> 家族</span>
        <span class="hs"><b>{{ livingFigures.length }}</b> 在世人物</span>
        <span class="hs gold"><b>{{ highCount }}</b> 紫府以上</span>
      </div>
    </div>

    <div class="tabs">
      <button :class="{ active: tab === 'faction' }" @click="tab = 'faction'">势力一览</button>
      <button :class="{ active: tab === 'figure' }" @click="tab = 'figure'">天下人物</button>
    </div>

    <!-- ================= 势力一览 ================= -->
    <template v-if="tab === 'faction'">
      <div class="sub-note">
        与「天下舆图」地点一一对应，只作观览；往来诸事已从简，不复旧日门路。
      </div>

      <div class="region-tabs">
        <button :class="{ active: region === null }" @click="region = null">全图（{{ SITUATION_FOOTNOTE.total }}）</button>
        <button v-for="r in regionStats()" :key="r.region" :class="{ active: region === r.region }" @click="region = r.region">
          {{ r.regionCn }}（{{ r.count }}）
        </button>
      </div>

      <div class="level-strip">
        <span v-for="s in levelStats()" :key="s.level" class="lv-chip">
          {{ s.levelCn }} <b>{{ s.count }}</b>
        </span>
      </div>

      <div class="groups">
        <div v-for="g in groups" :key="g.category" class="group">
          <div class="group-head" @click="toggleGroup(g.category)">
            <span class="caret">{{ openGroups.has(g.category) ? '▾' : '▸' }}</span>
            <span class="group-name">{{ g.category }}</span>
            <span class="group-count">{{ g.count }}</span>
          </div>
          <div v-show="openGroups.has(g.category)" class="group-body">
            <div v-for="f in g.members" :key="f.mapId" class="fac-row">
              <div class="fac-line">
                <span class="fac-name">{{ f.name }}</span>
                <span class="fac-lv">{{ f.levelCn }}</span>
                <span class="fac-stance" :class="stanceClass(f.goodwill)">{{ f.stanceCn }}</span>
                <span v-if="f.hasScene" class="fac-scene">可前往</span>
                <span v-if="f.daoCn" class="fac-dao">道统：{{ f.daoCn }}</span>
              </div>
              <div class="fac-desc">{{ f.desc }}</div>
            </div>
          </div>
        </div>
      </div>

      <div class="group offmap-group">
        <div class="group-head" @click="showOffMap = !showOffMap">
          <span class="caret">{{ showOffMap ? '▾' : '▸' }}</span>
          <span class="group-name">舆图未载 · 原著高境势力</span>
          <span class="group-count">{{ OFF_MAP_FACTIONS.length }}</span>
        </div>
        <div v-show="showOffMap" class="group-body">
          <div class="sub-note" style="margin:2px 0 6px;">
            舆图成图较早，以下要冲未标节点，故单列于此（不与势力一览混列）。
          </div>
          <div v-for="f in OFF_MAP_FACTIONS" :key="f.name" class="fac-row">
            <div class="fac-line">
              <span class="fac-name">{{ f.name }}</span>
              <span class="fac-lv">{{ f.levelCn }}</span>
              <span class="fac-stance" :class="stanceClass(f.goodwill)">{{ f.stanceCn }}</span>
              <span v-if="f.daoCn" class="fac-dao">道统：{{ f.daoCn }}</span>
            </div>
            <div class="fac-desc">{{ f.desc }}</div>
          </div>
        </div>
      </div>

      <div class="footnote">
        口径：以舆图地点为准（{{ SITUATION_FOOTNOTE.total }} 处），已剔除人物型条目 {{ SITUATION_FOOTNOTE.droppedPersons }} 处（{{ DROPPED_PERSON_ENTRIES.join('、') || '无' }}）；
        旧「势力交际」中不与舆图对应者 {{ SITUATION_FOOTNOTE.orphans }} 处，其中高境者入上方志异区（{{ SITUATION_FOOTNOTE.offMapHigh }} 处），
        低境小族 {{ SITUATION_FOOTNOTE.prunedMinor }} 处按「删多余」一并裁剪。
      </div>
    </template>

    <!-- ================= 天下人物（V3.9：只列此世已入局者，按境界排列） ================= -->
    <template v-else>
      <div class="sub-note">
        此处只列「此世已经入局」的人：在世者按其本境高下排列，同境以修为深浅、年齿为次。
        原著图鉴中尚未露面者不在其内。
      </div>
      <!-- V3.26（D6 · 1.10）：紫府之前只见"你认识的人"；紫府起天下人物全貌开放 -->
      <div v-if="!rosterUnlocked" class="sub-note roster-locked">
        你此刻只看得到**打过照面的人**（{{ figureSource.length }} 位）。
        待入紫府、心镜通明之后，天下人物的名姓行止才会在你眼前铺开。
      </div>

      <div class="figure-stats">
        <div
          v-for="s in realmStats"
          :key="s.realm"
          class="fs-card"
          :class="{ active: realmPick === s.realm }"
          @click="toggleRealm(s.realm)"
        >
          <div class="fs-count">{{ s.count }}</div>
          <div class="fs-label">{{ s.label }}</div>
          <div class="fs-hint">{{ s.hint }}</div>
        </div>
      </div>

      <div class="figure-tools">
        <input v-model="keyword" class="search" placeholder="搜姓名 / 道号 / 身份 / 所在…" />
        <button class="clear-tier" :class="{ active: showDead }" @click="showDead = !showDead">
          {{ showDead ? '含已故' : '仅在世' }}
        </button>
        <button v-if="realmPick !== null" class="clear-tier" @click="realmPick = null">返回全部（{{ livingFigures.length }}）</button>
      </div>

      <div class="figure-list">
        <div v-for="f in visibleFigures" :key="f.id" class="fig-row" :class="{ dead: !f.alive }">
          <div class="fig-line">
            <span class="fig-name">{{ f.name }}</span>
            <span v-if="f.daoHao" class="fig-hao">「{{ f.daoHao }}」</span>
            <span class="fig-tier" :class="'t-' + f.tierKey">{{ f.realmText }}</span>
            <span v-if="f.reachedCap" class="fig-cap" title="原著既定的境界上限——此身已至本命之极">本命之极</span>
            <span v-if="!f.alive" class="fig-dead">{{ f.deathReason || '已故' }}</span>
          </div>
          <div class="fig-meta">
            <span v-if="f.role">{{ f.role }}</span>
            <span v-if="f.place">所在：{{ f.place }}</span>
            <span v-if="f.gongfa">主修：{{ f.gongfa }}</span>
          </div>
          <div class="fig-meta">
            <span v-if="f.shentong.length">神通：{{ f.shentong.join('、') }}</span>
            <span class="fig-rel">好感 {{ f.relation }}</span>
          </div>
        </div>
        <div v-if="!visibleFigures.length" class="empty">此世暂无合于所择者</div>
      </div>

      <div v-if="filteredFigures.length > showLimit" class="more">
        <button class="action-btn" @click="showLimit += 40">展开更多（余 {{ filteredFigures.length - showLimit }} 位）</button>
      </div>

      <div class="footnote">
        共 {{ showDead ? totalFigures : livingFigures.length }} 位入列（在世 {{ livingFigures.length }} 位 · 紫府以上 {{ highCount }} 位）。
        妖兽不列于人表；本世新生之丁随年岁渐长自会现身。
      </div>

      <!-- 原著图鉴保留为参考：未入此世者不混入人物表 -->
      <div v-if="showAtlas" class="figure-list" style="margin-top:10px;opacity:.85;">
        <div class="fig-row" v-for="f in atlasPreview" :key="'atlas-' + f.name">
          <div class="fig-line">
            <span class="fig-name">{{ f.name }}</span>
            <span class="fig-tier">{{ f.realmCn }}</span>
            <span class="fig-detail">{{ f.detail }}</span>
          </div>
          <div class="fig-meta">
            <span v-if="f.places.length">领地：{{ f.places.join('、') }}</span>
            <span v-if="f.regions.length">区域：{{ f.regions.join('、') }}</span>
          </div>
        </div>
      </div>
      <div class="more">
        <button class="action-btn" @click="showAtlas = !showAtlas">
          {{ showAtlas ? '收起' : '查看' }}原著人物图鉴（{{ FIGURE_COUNTS.total }} 位 · 尚未入此世者）
        </button>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue';
import {
  SITUATION_FOOTNOTE, DROPPED_PERSON_ENTRIES, OFF_MAP_FACTIONS,
  situationGroups, familyFactions, levelStats, regionStats,
  FIGURE_COUNTS, WORLD_FIGURES,
} from '../data/world_situation';
import type { MapRegionId } from '../data/map';
import { getNPCRuntimes } from '../engine/npc_ai';
import { getNPC } from '../data/npcs';
import { SCENES } from '../data/scenes';
import { realmOf } from '../data/realms';
import { getGongfa } from '../data/gongfa';
import { getShentong } from '../data/shentong';
// V3.26（D6 · 1.10）：信息分级（紫府开放天下人物全貌）+ 记忆判据（谁与你打过照面）
import { worldRosterUnlocked } from '../data/npc_visibility';
import { memoryToneOf } from '../engine/npc_memory';
import { usePlayerStore } from '../stores/player';

const player = usePlayerStore();

type Tab = 'faction' | 'figure';

const tab = ref<Tab>('faction');

// ---- 势力一览 ----
const region = ref<MapRegionId | null>(null);
const groups = computed(() => situationGroups(region.value));
const openGroups = ref(new Set<string>(['家族', '家族联盟', '宗门']));
const showOffMap = ref(false);

function toggleGroup(cat: string) {
  const s = new Set(openGroups.value);
  if (s.has(cat)) s.delete(cat); else s.add(cat);
  openGroups.value = s;
}

function stanceClass(gw: number): string {
  if (gw >= 8) return 's-ally';
  if (gw >= 2) return 's-friend';
  if (gw >= 0) return 's-neutral';
  if (gw >= -1) return 's-tense';
  return 's-enemy';
}

// ---- 天下人物（V3.9：**运行时驱动**——只列此世已入局者，按境界排列） ----
/**
 * 旧实现直接铺开原著图鉴（177 位紫府以上的纸面人物），其中绝大多数从未在此世现身——
 * 玩家看到的名录与「天下态势」的世界状态毫无关系。
 * 现改为以 NPC 运行时为准：境界/生死/道号/主修/神通/所在，全部随推演演化。
 */
const showDead = ref(false);
const realmPick = ref<number | null>(null);
const showAtlas = ref(false);
const keyword = ref('');
const showLimit = ref(40);

interface FigureRow {
  id: string; name: string; daoHao?: string; realm: number; minor: number;
  realmText: string; tierKey: string; role: string; place: string;
  gongfa?: string; shentong: string[]; relation: number;
  alive: boolean; deathReason?: string; reachedCap: boolean;
}

const allFigures = computed<FigureRow[]>(() => {
  const rts = getNPCRuntimes();
  if (!rts) return [];
  const rows: FigureRow[] = [];
  for (const id in rts) {
    const rt = rts[id];
    const npc = getNPC(id);
    if (!npc) continue;
    if (npc.gen === '妖兽') continue;            // 妖兽不入人表（场景难度锚，非人物）
    const r = realmOf(rt.realm);
    const minorName = r.minorNames?.[rt.minor] || '';
    rows.push({
      id,
      name: npc.name,
      daoHao: rt.daoHao,
      realm: rt.realm,
      minor: rt.minor,
      realmText: rt.realm === 0 ? '凡人' : `${r.name}${minorName ? '·' + minorName : ''}`,
      tierKey: rt.realm >= 11 ? 'daotai' : rt.realm >= 10 ? 'jindan' : rt.realm >= 9 ? 'zifu' : rt.realm >= 8 ? 'zhuji' : 'low',
      role: npc.role || '',
      place: SCENES.find(s => s.id === rt.location)?.name || rt.location,
      gongfa: rt.gongfa ? getGongfa(rt.gongfa)?.name : undefined,
      shentong: (rt.shentong || []).map(sid => getShentong(sid)?.name || '').filter(Boolean),
      relation: player.getNPCRelation(id),
      alive: rt.alive,
      deathReason: rt.deathReason,
      // V3.9：已达本命上限（原著境界 / 资质所许）——不再强求，故标出来
      reachedCap: rt.realmCap !== undefined && rt.realm >= rt.realmCap,
    });
  }
  // 按境界排列：大境降序 → 小境降序 → 姓名
  return rows.sort((a, b) => (b.realm - a.realm) || (b.minor - a.minor) || a.name.localeCompare(b.name));
  // ⚠ 上面的 `allFigures` 是**全量**；界面消费的是下方 `figureSource`（按分级过滤）
});

const livingFigures = computed(() => allFigures.value.filter(f => f.alive));
const totalFigures = computed(() => allFigures.value.length);
const highCount = computed(() => livingFigures.value.filter(f => f.realm >= 9).length);

/** 各境界在世人数（只列实际有人的档位） */
const realmStats = computed(() => {
  const m = new Map<number, number>();
  for (const f of livingFigures.value) m.set(f.realm, (m.get(f.realm) || 0) + 1);
  return [...m.entries()]
    .sort((a, b) => b[0] - a[0])
    .map(([realm, count]) => ({
      realm, count,
      label: realm === 0 ? '凡人' : realmOf(realm).name,
      hint: realm >= 10 ? '真君' : realm >= 9 ? '真人' : realm >= 1 ? '修士' : '世俗',
    }));
});

/**
 * V3.26（D6 · 1.10）：**紫府之前不给全貌**。
 * 「天下人物」此前等于把此世已入局者全列出来（胎息期就能点名天下人）；
 * 现改为：紫府起开放全貌，此前只列**与你有过交集者**（有记忆或关系非空）——即"你知道的那几个"。
 * ⚠ 这是渲染层过滤，不影响任何判定（`getNPCRuntimes` 与既有个体逻辑一行未改）。
 */
const rosterUnlocked = computed(() => worldRosterUnlocked(player.realm));
function knownToPlayer(id: string): boolean {
  if (memoryToneOf(id) !== null) return true;            // 有过照面（受礼/交手/久别：有记忆者 tone 非 null）
  const rel = player.getNPCRelation(id);
  return rel !== 0;
}
const figureSource = computed<FigureRow[]>(() => (
  rosterUnlocked.value ? allFigures.value : allFigures.value.filter(f => knownToPlayer(f.id))
));

const filteredFigures = computed(() => {
  let list = showDead.value ? figureSource.value : livingFigures.value;
  if (realmPick.value !== null) list = list.filter(f => f.realm === realmPick.value);
  const q = keyword.value.trim();
  if (q) list = list.filter(f => `${f.name}${f.daoHao || ''}${f.role}${f.place}`.includes(q));
  return list;
});

const visibleFigures = computed(() => filteredFigures.value.slice(0, showLimit.value));

const atlasPreview = computed(() => WORLD_FIGURES.slice(0, 40));

function toggleRealm(r: number) {
  realmPick.value = realmPick.value === r ? null : r;
  showLimit.value = 40;
}
</script>

<style scoped>
.situation-panel { padding: 12px; }
.panel-header { display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; }
.panel-header h2 { margin: 0; font-size: 1.3em; }
.head-stats { display: flex; gap: 10px; flex-wrap: wrap; font-size: .92em; color: var(--ink-soft); }
.head-stats .hs b { color: var(--accent); font-size: 1.05em; }
.head-stats .hs.gold b { color: var(--gold3); }

.tabs { display: flex; gap: 8px; margin: 10px 0; }
.tabs button {
  flex: 1; padding: 8px 12px; font-size: 1.02em; cursor: pointer;
  background: var(--paper3); border: 1px solid var(--line); border-radius: 8px; color: var(--ink-soft);
}
.tabs button.active { background: var(--accent); border-color: var(--accent); color: #fff; font-weight: 700; }

.sub-note { font-size: .92em; color: var(--ink-dim); margin-bottom: 8px; line-height: 1.7; }

.region-tabs { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 8px; }
.region-tabs button {
  padding: 5px 12px; font-size: .95em; cursor: pointer;
  background: var(--paper3); border: 1px solid var(--line); border-radius: 14px; color: var(--ink-soft);
}
.region-tabs button.active { background: var(--accent); border-color: var(--accent); color: #fff; }

.level-strip { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 10px; }
.lv-chip {
  font-size: .88em; color: var(--ink-soft); background: var(--paper-dim);
  border: 1px solid var(--line); border-radius: 10px; padding: 2px 10px;
}
.lv-chip b { color: var(--accent); }

.group { border: 1px solid var(--line); border-radius: 8px; margin-bottom: 8px; overflow: hidden; background: var(--card); }
.group-head {
  display: flex; align-items: center; gap: 8px; padding: 8px 12px; cursor: pointer;
  background: var(--paper-dim); font-size: 1em;
}
.group-head:hover { background: var(--paper2); }
.group-name { font-weight: 700; color: var(--accent); }
.group-count { color: var(--ink-dim); font-size: .9em; }
.caret { color: var(--ink-dim); width: 12px; }
.group-body { padding: 4px 10px 8px; }

.fac-row { padding: 7px 2px; border-bottom: 1px dashed var(--line); }
.fac-row:last-child { border-bottom: none; }
.fac-line { display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap; }
.fac-name { font-weight: 700; color: var(--ink); font-size: 1.02em; }
.fac-lv { font-size: .8em; color: var(--gold3); background: rgba(168,133,70,.12); border-radius: 4px; padding: 0 6px; }
.fac-stance { font-size: .8em; padding: 0 8px; border-radius: 10px; }
.s-ally { background: #e8f3e8; color: #2c6e2c; }
.s-friend { background: #e8f0f8; color: #2c5c8e; }
.s-neutral { background: #eee; color: #666; }
.s-tense { background: #f8eede; color: #9a6b00; }
.s-enemy { background: #f8e4e4; color: #a03030; }
.fac-scene { font-size: .8em; color: var(--accent); border: 1px solid var(--accent); border-radius: 4px; padding: 0 6px; }
.fac-dao { font-size: .85em; color: var(--ink-soft); }
.fac-desc { font-size: .88em; color: var(--ink-dim); line-height: 1.7; margin-top: 2px; }

/* ---- 天下人物 ---- */
.figure-stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 8px; margin-bottom: 10px; }
.fs-card {
  border: 1px solid var(--line); border-radius: 10px; padding: 10px 12px; cursor: pointer;
  background: var(--card); transition: border-color .15s;
}
.fs-card:hover { border-color: var(--accent); }
.fs-card.active { border-color: var(--gold); background: rgba(168,133,70,.08); }
.fs-count { font-size: 1.7em; font-weight: 700; color: var(--gold3); line-height: 1.2; }
.fs-label { font-size: .98em; color: var(--ink); font-weight: 700; }
.fs-hint { font-size: .82em; color: var(--ink-dim); margin-top: 2px; }

.figure-tools { display: flex; gap: 8px; margin-bottom: 8px; flex-wrap: wrap; }
.search {
  flex: 1; min-width: 180px; background: var(--bg); border: 1px solid var(--border);
  color: var(--ink); padding: 7px 10px; border-radius: 6px; font-size: .95em;
}
.clear-tier { background: var(--paper3); border: 1px solid var(--line); color: var(--ink-soft); border-radius: 6px; padding: 6px 12px; cursor: pointer; font-size: .92em; }
.clear-tier.active { border-color: var(--accent); color: var(--accent); font-weight: 700; }

.figure-list { display: flex; flex-direction: column; }
.fig-row { padding: 7px 2px; border-bottom: 1px dashed var(--line); }
.fig-row.dead { opacity: .55; }
.fig-line { display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap; }
.fig-name { font-weight: 700; color: var(--ink); font-size: 1.02em; }
.fig-hao { font-size: .88em; color: var(--gold); }
.fig-tier { font-size: .8em; border-radius: 4px; padding: 0 6px; }
.t-zifu { background: rgba(30,95,85,.12); color: var(--accent); }
.t-jindan { background: rgba(168,133,70,.16); color: var(--gold3); }
.t-daotai { background: rgba(141,52,48,.12); color: var(--red); }
.t-zhuji { background: rgba(30,95,85,.08); color: var(--accent2); }
.t-low { background: var(--paper3); color: var(--ink-soft); }
.fig-cap { font-size: .76em; color: var(--gold3); border: 1px solid var(--gold3); border-radius: 3px; padding: 0 4px; }
.fig-dead { font-size: .8em; color: var(--red); }
.fig-detail { font-size: .88em; color: var(--accent2); }
.fig-meta { font-size: .85em; color: var(--ink-dim); display: flex; gap: 12px; flex-wrap: wrap; margin-top: 2px; }
.fig-rel { color: var(--ink-soft); }
.fig-note { color: var(--ink-soft); }
.empty { color: var(--ink-dim); padding: 12px; }
.more { margin: 10px 0; }
.footnote { margin-top: 12px; font-size: .85em; color: var(--ink-dim); line-height: 1.8; }
</style>
