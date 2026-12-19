<template>
  <div class="combat">
    <h2>{{ combat.mode === 'spar' ? '切磋中 · 点到即止' : '战斗中' }}</h2>
    <div v-if="combat.preview" class="combat-preview">
      <strong>战前评估：{{ combat.preview.threat }} · {{ combat.preview.label }}</strong>
      <span>{{ combat.preview.warning }}</span>
      <span>预计我方 {{ combat.preview.playerTtk.min }}~{{ combat.preview.playerTtk.max }} 回合破敌；对方 {{ combat.preview.enemyTtk.min }}~{{ combat.preview.enemyTtk.max }} 回合可伤我。</span>
    </div>
    <div class="vs">
      <div class="side">
        <div class="name" style="color:var(--accent2);">{{ player.name }}</div>
        <div style="font-size:.85em;color:var(--ink-soft);">{{ player.realmDisplay }}</div>
        <div class="hp-bar"><div class="hp-fill" :style="{width: playerHpPct}"></div></div>
        <div style="font-size:.8em;">生机 {{ combat.playerHp }}/{{ combat.playerMaxHp }}</div>
        <div class="mp-bar"><div class="mp-fill" :style="{width: mpPct}"></div></div>
        <div style="font-size:.8em;">灵力 {{ combat.playerMp }}/{{ combat.playerMaxMp }}</div>
      </div>
      <div style="color:var(--accent);font-size:2em;align-self:center;">VS</div>
      <div class="side">
        <div class="name" style="color:var(--red);">{{ combat.enemyName }}</div>
        <div style="font-size:.85em;color:var(--ink-soft);">{{ enemyRealm }}</div>
        <div class="hp-bar"><div class="hp-fill" :style="{width: enemyHpPct}"></div></div>
        <div style="font-size:.8em;">生机 {{ combat.enemyHp }}/{{ combat.enemyMaxHp }}</div>
      </div>
    </div>

    <div class="log">
      <div v-for="(line, i) in combat.log" :key="i" class="entry">{{ line }}</div>
    </div>

    <!-- V2.9：普攻保底 + 一键自动战斗；V2.10：神通按钮（命=回血/身=防御/术=攻击） -->
    <div class="spells" v-if="!combat.result">
      <!-- V3.4（T-014）：首战教学提示 -->
      <div v-if="combat.firstBattle" class="first-battle-tip">
        ⚔ 首战试锋：请手动出招——「普通攻击」无需灵力；术法消耗灵力并有冷却（CD），灵力不足可普攻周旋。
      </div>
      <button class="action-btn primary" @click="doBasicAttack">⚔ 普通攻击</button>
      <button v-for="spellId in availableSpells" :key="spellId" class="action-btn"
        :disabled="(combat.spellCooldowns[spellId] || 0) > 0 || combat.playerMp < (getSpell(spellId)?.cost || 0)"
        @click="castSpell(spellId)">
        {{ getSpell(spellId)?.name }}
        <span style="font-size:.75em;color:var(--ink-dim);">CD{{ combat.spellCooldowns[spellId] || 0 }}</span>
      </button>
      <button v-for="stId in player.shentong" :key="stId" class="action-btn"
        :disabled="(combat.spellCooldowns[stId] || 0) > 0 || combat.playerMp < paramsOf(stId).cost"
        @click="castSpell(stId)">
        <span style="color:var(--gold);">✦{{ getShentong(stId)?.name }}</span>
        <span style="font-size:.7em;color:var(--ink-dim);">{{ catLabel(stId) }}{{ paramsOf(stId).value }}·灵{{ paramsOf(stId).cost }}·CD{{ combat.spellCooldowns[stId] || 0 }}</span>
      </button>
      <!-- V3.8：战斗中服丹——疗伤丹唯一起效之处；服丹占一次行动机会（敌方照常出手） -->
      <button v-for="d in healDans" :key="d.itemId" class="action-btn"
        :disabled="combat.playerHp >= combat.playerMaxHp"
        :title="combat.playerHp >= combat.playerMaxHp ? '生机已满，无需服丹' : '服丹占一次行动，敌方会照常出手'"
        @click="useDan(d.itemId)">
        🧪 {{ getItemName(d.itemId) }} ×{{ d.count }}
        <span style="font-size:.7em;color:var(--ink-dim);">回生 {{ effectValueOf(d.itemId) }}</span>
      </button>
      <!-- V3.4（T-014）：首战禁用一键自动，强制手动教学 -->
      <button v-if="!combat.firstBattle" class="action-btn" style="background:var(--accent);color:var(--bg);" @click="doAutoBattle">⚡ 一键自动战斗</button>
      <button class="action-btn danger" @click="flee">逃跑</button>
    </div>

    <div v-if="combat.result" class="result" style="margin-top:16px;text-align:center;">
      <h3 :style="{color: (combat.result === 'win' || combat.result === 'spar_win') ? 'var(--green)' : 'var(--red)'}">
        {{ resultText }}
      </h3>
      <button class="action-btn primary" @click="combat.endCombat()">关闭</button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useCombatStore } from '../stores/combat';
import { usePlayerStore } from '../stores/player';
import { getSpell } from '../data/spells';
import { getShentong, battleParamsOf, battleEffectOf } from '../data/shentong';
import { realmName } from '../data/realms';
import { getItem, getItemName } from '../data/items';

const combat = useCombatStore();
const player = usePlayerStore();

const availableSpells = computed(() => [...player.spells]);

/** V3.8：战中可服之丹（仅疗伤类——修为增益在战斗中无意义，破境丹只在突破一刻起效） */
const healDans = computed(() => player.inventory.filter(i => {
  const it = getItem(i.itemId);
  return it?.category === 'dan' && it.effect?.type === 'heal';
}));
function effectValueOf(itemId: string): number {
  return getItem(itemId)?.effect?.value ?? 0;
}
function useDan(itemId: string) {
  const healed = combat.useDanInCombat(itemId);
  if (healed < 0) return;
  if (!combat.inCombat && combat.result === 'lose') {
    app()?.showModal?.('战败', '你战败了……伤势沉重，暂且退去。');
  }
}
const enemyRealm = computed(() => combat.enemyRealm ? realmName(combat.enemyRealm) : '—');

/** V3.10（NPC-23）：结算文案——切磋与致死战分开表述 */
const resultText = computed(() => {
  switch (combat.result) {
    case 'win': return '胜利！';
    case 'flee': return '已脱离';
    case 'spar_win': return '切磋·你胜半招';
    case 'spar_lose': return '切磋·你输半招';
    default: return '战败';
  }
});

// ===== V2.10 神通战斗化辅助 =====
function paramsOf(stId: string) {
  const st = getShentong(stId);
  return st ? battleParamsOf(st) : { cost: 99, cd: 9, value: 0 };
}
function effectOf(stId: string): string {
  const st = getShentong(stId);
  return st ? battleEffectOf(st.cat) : 'damage';
}
function catLabel(stId: string): string {
  const e = effectOf(stId);
  return e === 'recover' ? '攻·回灵体' : e === 'shield' ? '攻·护甲' : '攻·强击';
}
const enemyHpPct = computed(() => `${Math.max(0, (combat.enemyHp / combat.enemyMaxHp) * 100)}%`);
const playerHpPct = computed(() => `${Math.max(0, (combat.playerHp / combat.playerMaxHp) * 100)}%`);
const mpPct = computed(() => `${(combat.playerMp / combat.playerMaxMp) * 100}%`);

// V2.9：浏览器alert一律换游戏内Modal
function app() { return (window as any).__APP__; }

// V3.4（T-014）：胜利文案——首战附「首杀成就」
function winText(): string {
  const base = `击败 ${combat.enemyName}！声望 +5。`;
  return combat.firstBattle ? `${base}\n\n🏅 首杀成就：初露锋芒——首战告捷，锋芒初露。` : base;
}

function castSpell(spellId: string) {
  const r = combat.castSpell(spellId);
  handleResult(r);
}

function doBasicAttack() {
  const r = combat.basicAttack();
  handleResult(r);
}

/** V3.10（NPC-23）：统一的出招结果反馈——切磋收束用「点到即止」文案，不报战败 */
function handleResult(r: string) {
  if (r === 'win') {
    app()?.showModal?.('战斗胜利', winText());
  } else if (r === 'lose') {
    app()?.showModal?.('战败', '你战败了……伤势沉重，暂且退去。');
  } else if (r === 'spar_win') {
    app()?.showModal?.('切磋结束', `你胜了半招。${combat.enemyName}拱手：「受教了。」`);
  } else if (r === 'spar_lose') {
    app()?.showModal?.('切磋结束', `你输了半招。${combat.enemyName}收势而立：「再练几年。」`);
  }
}

function doAutoBattle() {
  const r = combat.autoBattle();
  const titleMap: Record<string, string> = {
    win: '战斗胜利', lose: '战败', flee: '脱离战斗', draw: '自动战斗',
    spar_win: '切磋结束', spar_lose: '切磋结束',
  };
  const bodyMap: Record<string, string> = {
    win: `击败 ${combat.enemyName}！声望 +5。`,
    lose: '你战败了……伤势沉重，暂且退去。',
    flee: '自动战斗未分胜负或自动脱离。',
    draw: '自动战斗异常结束。',
    spar_win: `点到即止——你胜了${combat.enemyName}半招。`,
    spar_lose: `点到即止——你输了${combat.enemyName}半招。`,
  };
  app()?.showModal?.(titleMap[r.result] || '自动战斗',
    `${bodyMap[r.result] || ''}\n历经 ${r.turns} 回合。\n\n战报：\n${r.report.join('\n')}`);
}

function flee() {
  const ok = combat.flee();
  if (ok) app()?.showModal?.('逃离成功', '你成功脱离了战斗。');
}
</script>
