<template>
  <div class="chronicle">
    <div class="panel-header">
      <h2>玄鉴纪事</h2>
      <span class="sub">镜照天地，你行天下 —— 所历之事，皆在其中</span>
    </div>

    <div class="tabs">
      <button :class="{ active: tab === 'log' }" @click="tab = 'log'">纪事（{{ total }}）</button>
      <button :class="{ active: tab === 'decl' }" @click="tab = 'decl'">当世大势（{{ reachedDecls.length }}）</button>
      <button :class="{ active: tab === 'ancient' }" @click="tab = 'ancient'">太古前尘（{{ HISTORY_TIMELINE.length }}）</button>
    </div>

    <!-- ================= = 纪事（按类着色） ================= -->
    <template v-if="tab === 'log'">
      <div class="legend">
        <span v-for="c in CATEGORIES" :key="c.key" class="lg" :class="'c-' + c.key">
          <i class="dot"></i>{{ c.label }}<b v-if="countOf(c.key)">{{ countOf(c.key) }}</b>
        </span>
      </div>

      <div class="tools">
        <input v-model="keyword" class="search" placeholder="搜纪事：人名 / 地名 / 事件…" />
        <button v-if="filter !== 'all'" class="clear" @click="filter = 'all'">全部</button>
      </div>

      <div v-if="!groups.length" class="empty">此处尚无纪事。岁月未动，镜面如新。</div>

      <div v-for="g in groups" :key="g.year" class="year-block">
        <div class="year-head">
          <span class="year-no">第 {{ g.year }} 年</span>
          <span class="year-count">{{ g.items.length }} 条</span>
        </div>
        <div v-for="(e, i) in g.items" :key="g.year + '-' + i" class="entry" :class="'c-' + catOf(e.type)">
          <span class="bar"></span>
          <span class="tag">{{ labelOf(e.type) }}</span>
          <span class="text">{{ e.text }}</span>
        </div>
      </div>
    </template>

    <!-- ================= = 当世大势 ================= -->
    <template v-else-if="tab === 'decl'">
      <div class="tools">
        <span class="hint">
          依玄鉴纪年排定。{{ reachedDecls.length }} 件已至，{{ pendingDecls.length }} 件在后（来日方长，未至者不列）。
        </span>
      </div>

      <div v-if="!reachedDecls.length" class="empty">
        推演未及大事之年。岁月尚浅，镜面如新。
      </div>

      <div v-for="d in reachedDecls" :key="d.id" class="decl-card" :class="'sev-' + d.severity">
        <div class="decl-head">
          <span class="decl-year">第{{ d.year }}年</span>
          <span v-if="d.tag" class="decl-tag">{{ d.tag }}</span>
          <span class="decl-title">{{ d.title }}</span>
          <span v-if="d.chapter" class="decl-ch">原著第 {{ d.chapter }} 章</span>
          <span class="decl-state" :class="recordOf(d) ? 'done' : 'todo'">{{ recordOf(d) ? '已处置' : '已至' }}</span>
        </div>
        <div class="decl-desc">{{ d.desc }}</div>

        <!-- V3.7：对应操作记录（玩家的实际处置与结果） -->
        <div v-if="recordOf(d)" class="decl-record">
          <div class="rec-head">
            <b>你的处置</b>
            <span class="rec-year">第{{ recordOf(d)!.year }}年</span>
          </div>
          <div class="rec-choice">→ {{ recordOf(d)!.text }}</div>
          <div v-if="recordOf(d)!.result" class="rec-result">{{ recordOf(d)!.result }}</div>
        </div>
        <div v-else class="decl-record none">
          <div class="rec-choice">此事未曾留下你的处置（彼时不在场，或未及介入）。</div>
        </div>

        <details class="decl-more">
          <summary>当时可选处置（{{ d.choices?.length || 1 }}）</summary>
          <div class="decl-impacts">
            <span v-for="i in d.impacts" :key="i" class="impact">· {{ i }}</span>
          </div>
          <div v-if="d.playerWindow" class="decl-window">
            <b>介入窗口</b>第 {{ d.playerWindow.openYear }}-{{ d.playerWindow.closeYear }} 年
            <span v-if="d.playerWindow.cost">· 代价：{{ costText(d) }}</span>
            <div class="pw">出席：{{ d.playerWindow.onAttend }}</div>
            <div class="pw">缺席：{{ d.playerWindow.onAbsent }}</div>
          </div>
          <div v-if="d.choices?.length" class="decl-choices">
            <div v-for="c in d.choices" :key="c.id" class="choice" :class="{ chosen: recordOf(d)?.optionId === c.id }">
              <span class="choice-text">{{ c.text }}<span v-if="recordOf(d)?.optionId === c.id" class="chosen-mark">（已择）</span></span>
              <span class="choice-cons">{{ c.consequence }}</span>
            </div>
          </div>
        </details>
      </div>
    </template>

    <!-- ================= = 太古前尘（承自原「历史」页） ================= -->
    <template v-else>
      <div class="era-strip">
        <div v-for="e in ERAS" :key="e.era" class="era-card" :class="{ current: e.era === '当代' }">
          <div class="era-name">{{ e.name }}</div>
          <div class="era-span">{{ e.span }}</div>
          <div class="era-desc">{{ e.desc }}</div>
        </div>
      </div>
      <div class="timeline">
        <div v-for="grp in ancientGroups" :key="grp.era" class="era-block">
          <h3 class="era-title">{{ grp.era }}时代</h3>
          <div v-for="ev in grp.events" :key="ev.title" class="tl-item">
            <div class="tl-dot"></div>
            <div class="tl-body">
              <div class="tl-title">{{ ev.title }}<span v-if="ev.chapter" class="tl-ch"> 第{{ ev.chapter }}章</span></div>
              <div class="tl-desc">{{ ev.desc }}</div>
            </div>
          </div>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue';
import { usePlayerStore } from '../stores/player';
import { useTimeStore } from '../stores/time';
import { ERAS, HISTORY_TIMELINE, WORLD_EVENTS_DECL, type WorldEventDecl } from '../data/world_events';
import type { LogEntry } from '../stores/types';

const player = usePlayerStore();
const time = useTimeStore();

type Tab = 'log' | 'decl' | 'ancient';
type CatKey = 'main' | 'death' | 'breakthrough' | 'world' | 'quest' | 'social' | 'combat' | 'cultivate' | 'event' | 'system';

/** 事件分类 → 颜色（玄鉴纪事：不同事件不同颜色） */
const CATEGORIES: { key: CatKey; label: string }[] = [
  { key: 'main', label: '主线' },
  { key: 'death', label: '生死' },
  { key: 'breakthrough', label: '破境' },
  { key: 'world', label: '世界' },
  { key: 'quest', label: '任务' },
  { key: 'social', label: '江湖' },
  { key: 'combat', label: '交锋' },
  { key: 'cultivate', label: '修行' },
  { key: 'event', label: '见闻' },
  { key: 'system', label: '事务' },
];

const LABELS: Record<string, string> = Object.fromEntries(CATEGORIES.map(c => [c.key, c.label]));

function catOf(t: string): CatKey {
  return (LABELS[t] ? t : 'event') as CatKey;
}
function labelOf(t: string): string {
  return LABELS[catOf(t)];
}

const tab = ref<Tab>('log');
const filter = ref<'all' | CatKey>('all');
const keyword = ref('');

const entries = computed<LogEntry[]>(() => player.log || []);
const total = computed(() => entries.value.length);

function countOf(k: CatKey): number {
  return entries.value.filter(e => catOf(e.type) === k).length;
}

/** 按年分组（纪事以「年」为卷，年内保持时间倒序） */
const groups = computed(() => {
  const kw = keyword.value.trim();
  let list = entries.value;
  if (filter.value !== 'all') list = list.filter(e => catOf(e.type) === filter.value);
  if (kw) list = list.filter(e => e.text.includes(kw));

  const byYear = new Map<number, LogEntry[]>();
  for (const e of list) {
    const arr = byYear.get(e.year) || [];
    arr.push(e);
    byYear.set(e.year, arr);
  }
  return [...byYear.entries()]
    .sort((a, b) => b[0] - a[0])
    .map(([year, items]) => ({ year, items }));
});

// ---- 当世大势（V3.7：只列「推演年份已至」的事件，未至者不显示）----
const sortedDecls = computed<WorldEventDecl[]>(() => [...WORLD_EVENTS_DECL].sort((a, b) => a.year - b.year));
/** 已至：触发年份 ≤ 当前推演年份 */
const reachedDecls = computed<WorldEventDecl[]>(() => sortedDecls.value.filter(d => d.year <= time.year));
/** 未至：仅用于计数提示，不列出 */
const pendingDecls = computed<WorldEventDecl[]>(() => sortedDecls.value.filter(d => d.year > time.year));
/** 该事件的处置记录（选项 + 结果） */
function recordOf(d: WorldEventDecl) {
  return (player.worldDeclChoices || {})[d.id];
}

function costText(d: WorldEventDecl): string {
  const c = d.playerWindow?.cost;
  if (!c) return '无';
  const parts: string[] = [];
  if (c.lifespan) parts.push(`寿元 −${c.lifespan}`);
  if (c.action) parts.push(c.action);
  return parts.join(' / ') || '无';
}

// ---- 太古前尘 ----
const ancientGroups = computed(() =>
  ['太虚', '古时', '太元'].map(era => ({ era, events: HISTORY_TIMELINE.filter(h => h.era === era) })).filter(g => g.events.length > 0),
);
</script>

<style scoped>
.chronicle { padding: 12px; }
.panel-header { display: flex; align-items: baseline; gap: 10px; flex-wrap: wrap; }
.panel-header h2 { margin: 0; font-size: 1.3em; }
.sub { font-size: .85em; color: var(--ink-soft); }

.tabs { display: flex; gap: 8px; margin: 10px 0; flex-wrap: wrap; }
.tabs button {
  flex: 1 1 140px; padding: 8px 12px; font-size: 1em; cursor: pointer; font-family: inherit;
  background: var(--paper3); border: 1px solid var(--line); border-radius: 8px; color: var(--ink-soft);
}
.tabs button.active { background: var(--accent); border-color: var(--accent); color: #fff; font-weight: 700; }

/* ---- 图例 ---- */
.legend { display: flex; flex-wrap: wrap; gap: 8px 14px; margin-bottom: 10px; }
.legend .lg { display: inline-flex; align-items: center; gap: 4px; font-size: .88em; color: var(--ink-soft); }
.legend .lg .dot { width: 9px; height: 9px; border-radius: 50%; display: inline-block; }
.legend .lg b { color: var(--ink-dim); font-weight: 400; }

.tools { display: flex; gap: 8px; margin-bottom: 10px; flex-wrap: wrap; align-items: center; }
.search {
  flex: 1; min-width: 180px; background: var(--bg); border: 1px solid var(--border);
  color: var(--ink); padding: 8px 10px; border-radius: 6px; font-size: .98em; font-family: inherit;
}
.clear { background: var(--paper3); border: 1px solid var(--line); color: var(--ink-soft); border-radius: 6px; padding: 7px 14px; cursor: pointer; font-size: .95em; font-family: inherit; }
.hint { font-size: .88em; color: var(--ink-dim); }
.empty { color: var(--ink-dim); text-align: center; padding: 24px; }

/* ---- 纪事条目 ---- */
.year-block { margin-bottom: 14px; }
.year-head { display: flex; align-items: baseline; gap: 8px; border-bottom: 1px solid var(--line); padding-bottom: 3px; margin-bottom: 6px; }
.year-no { color: var(--accent); font-weight: 700; font-size: 1.02em; }
.year-count { color: var(--ink-dim); font-size: .85em; }
.entry { display: flex; gap: 8px; align-items: baseline; padding: 5px 0 5px 2px; line-height: 1.75; }
.entry .bar { width: 3px; align-self: stretch; border-radius: 2px; background: currentColor; opacity: .75; flex-shrink: 0; }
.entry .tag { flex-shrink: 0; font-size: .8em; padding: 0 6px; border-radius: 4px; background: currentColor; color: #fff; }
.entry .text { color: var(--ink-soft); font-size: .96em; }

/* 分类配色（玄鉴：朱砂/青玉/鎏金/黛紫/玄墨） */
.c-main { color: #8d3430; }          /* 主线抉择 · 朱砂 */
.c-death { color: #2b2f2c; }         /* 生死簿 · 玄墨 */
.c-breakthrough { color: #1e5f55; }  /* 破境 · 青玉 */
.c-world { color: #a98546; }         /* 世界大势 · 鎏金 */
.c-quest { color: #6a5a9e; }         /* 任务 · 黛紫 */
.c-social { color: #7a3e6e; }        /* 江湖 · 紫檀 */
.c-combat { color: #a04000; }        /* 交锋 · 赭石 */
.c-cultivate { color: #2d7b6f; }     /* 修行 · 青玉浅 */
.c-event { color: #787367; }         /* 见闻 · 灰褐 */
.c-system { color: #5d5142; }        /* 事务 · 褐 */
.c-main .tag { background: #8d3430; }
.c-death .tag { background: #2b2f2c; }
.c-breakthrough .tag { background: #1e5f55; }
.c-world .tag { background: #a98546; }
.c-quest .tag { background: #6a5a9e; }
.c-social .tag { background: #7a3e6e; }
.c-combat .tag { background: #a04000; }
.c-cultivate .tag { background: #2d7b6f; }
.c-event .tag { background: #787367; }
.c-system .tag { background: #5d5142; }
.legend .c-main .dot { background: #8d3430; }
.legend .c-death .dot { background: #2b2f2c; }
.legend .c-breakthrough .dot { background: #1e5f55; }
.legend .c-world .dot { background: #a98546; }
.legend .c-quest .dot { background: #6a5a9e; }
.legend .c-social .dot { background: #7a3e6e; }
.legend .c-combat .dot { background: #a04000; }
.legend .c-cultivate .dot { background: #2d7b6f; }
.legend .c-event .dot { background: #787367; }
.legend .c-system .dot { background: #5d5142; }

/* ---- 当世大势 ---- */
.decl-card { border: 1px solid var(--line); border-left-width: 4px; border-radius: 8px; padding: 10px 12px; margin-bottom: 10px; background: var(--card); }
.decl-card.sev-info { border-left-color: var(--blue); }
.decl-card.sev-good { border-left-color: var(--green); }
.decl-card.sev-warn { border-left-color: var(--gold); }
.decl-card.sev-danger { border-left-color: var(--red); }
.decl-head { display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap; }
.decl-year { color: var(--gold3); font-weight: 700; font-size: .95em; }
.decl-tag { font-size: .78em; color: #fff; background: var(--accent); border-radius: 4px; padding: 0 6px; }
.decl-title { font-weight: 700; color: var(--ink); font-size: 1.05em; }
.decl-ch { font-size: .8em; color: var(--ink-dim); }
.decl-state { margin-left: auto; font-size: .8em; border-radius: 10px; padding: 1px 8px; }
.decl-state.done { background: rgba(30,95,85,.14); color: var(--accent); }
.decl-state.todo { background: rgba(120,115,103,.14); color: var(--ink-dim); }
.decl-desc { font-size: .95em; color: var(--ink-soft); line-height: 1.8; margin: 6px 0; }
.decl-impacts { display: flex; flex-direction: column; }
.impact { font-size: .88em; color: var(--ink-dim); line-height: 1.7; }
.decl-window { margin-top: 8px; padding: 8px 10px; background: var(--paper-dim); border-radius: 6px; font-size: .9em; color: var(--ink-soft); line-height: 1.8; }
.decl-window b { color: var(--accent); margin-right: 6px; }
.decl-window .pw { color: var(--ink-dim); }
/* V3.7：处置记录 */
.decl-record { margin: 8px 0 0; padding: 9px 12px; border-radius: 8px; background: rgba(30,95,85,.07); border: 1px solid rgba(30,95,85,.22); }
.decl-record.none { background: var(--paper-dim); border-color: var(--line); }
.rec-head { display: flex; justify-content: space-between; align-items: baseline; }
.rec-head b { color: var(--accent); font-size: .92em; }
.rec-year { font-size: .82em; color: var(--ink-dim); }
.rec-choice { font-size: .98em; color: var(--ink); margin-top: 3px; }
.rec-result { font-size: .9em; color: var(--ink-soft); line-height: 1.75; margin-top: 3px; }
.decl-more { margin-top: 8px; }
.decl-more > summary { cursor: pointer; font-size: .88em; color: var(--ink-dim); }
.decl-more > summary:hover { color: var(--accent); }
.choice.chosen .choice-text { color: var(--accent); font-weight: 700; }
.chosen-mark { color: var(--accent); font-size: .8em; margin-left: 4px; }
.decl-choices { margin-top: 8px; }
.choices-head { font-size: .88em; color: var(--accent); font-weight: 700; margin-bottom: 4px; }
.choice { display: flex; flex-direction: column; border-top: 1px dashed var(--line); padding: 5px 0; }
.choice-text { font-size: .95em; color: var(--ink); }
.choice-cons { font-size: .84em; color: var(--ink-dim); }

/* ---- 太古前尘 ---- */
.era-strip { display: flex; flex-wrap: wrap; gap: 8px; margin: 12px 0; }
.era-card { flex: 1 1 150px; border: 1px solid var(--line); border-radius: 8px; padding: 10px; background: var(--card); }
.era-card.current { border-color: var(--accent); box-shadow: 0 0 0 1px var(--accent); }
.era-name { font-weight: 700; font-size: 1.05em; color: var(--accent); }
.era-span { font-size: .8em; color: var(--gold3); margin: 2px 0; }
.era-desc { font-size: .84em; color: var(--ink-dim); line-height: 1.6; }
.timeline { margin: 14px 0; }
.era-title { font-size: 1em; color: var(--accent); margin: 12px 0 6px; border-left: 3px solid var(--accent); padding-left: 8px; }
.tl-item { display: flex; gap: 10px; margin-bottom: 10px; }
.tl-dot { width: 8px; height: 8px; border-radius: 50%; background: var(--gold); margin-top: 6px; flex-shrink: 0; }
.tl-title { font-weight: 600; font-size: .95em; color: var(--ink); }
.tl-ch { font-size: .78em; color: var(--ink-dim); font-weight: 400; }
.tl-desc { font-size: .86em; color: var(--ink-dim); line-height: 1.65; margin-top: 2px; }
</style>
