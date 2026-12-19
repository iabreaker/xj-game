<template>
  <div class="inv-panel">
    <h2>🎒 背包</h2>

    <!-- ===== 装备槽（V3.8：卸下走 store，装备回囊） ===== -->
    <div class="scene-card">
      <h3>随身装备</h3>
      <div class="equip-row">
        <div class="equip-slot" :class="{ empty: !player.equipment.weapon }">
          <div class="slot-label">兵器</div>
          <div class="slot-name">{{ player.equipment.weapon ? getItemName(player.equipment.weapon) : '空手' }}</div>
          <div v-if="player.equipment.weapon" class="slot-sub">{{ weaponStatLine(player.equipment.weapon) }}</div>
          <button v-if="player.equipment.weapon" class="action-btn" style="font-size:.75em;padding:2px 8px;"
                  @click="unequip('weapon')">卸下</button>
        </div>
        <div class="equip-slot" :class="{ empty: !player.equipment.armor }">
          <div class="slot-label">护甲</div>
          <div class="slot-name">{{ player.equipment.armor ? getItemName(player.equipment.armor) : '无' }}</div>
          <button v-if="player.equipment.armor" class="action-btn" style="font-size:.75em;padding:2px 8px;"
                  @click="unequip('armor')">卸下</button>
        </div>
      </div>
    </div>

    <!-- ===== 分类标签 ===== -->
    <div v-if="player.inventory.length" class="cat-tabs">
      <button class="cat-tab" :class="{ active: activeCat === 'all' }" @click="activeCat = 'all'">
        全部 <span class="cat-num">{{ player.inventory.length }}</span>
      </button>
      <button v-for="g in groups" :key="g.cat" class="cat-tab" :class="{ active: activeCat === g.cat }"
              @click="activeCat = g.cat">
        {{ g.label }} <span class="cat-num">{{ g.count }}</span>
      </button>
    </div>

    <!-- ===== 物品列表 ===== -->
    <div class="scene-card" v-if="!player.inventory.length">
      <div style="color:var(--ink-dim);text-align:center;padding:20px;">空空如也</div>
    </div>

    <div v-else>
      <div v-if="!shownItems.length" style="color:var(--ink-dim);text-align:center;padding:16px;">
        此类之中空空如也
      </div>
      <div class="item-list">
        <div v-for="it in shownItems" :key="it.itemId" class="item-card">
          <div class="item-head">
            <span class="item-name">{{ getItemName(it.itemId) }}</span>
            <span class="item-count">×{{ it.count }}</span>
            <span class="item-chip">{{ getCategoryLabel(getItem(it.itemId)?.category) }}</span>
            <span v-if="gradeOf(it.itemId)" class="item-chip grade">{{ gradeOf(it.itemId) }}</span>
          </div>
          <div class="item-desc">{{ getItem(it.itemId)?.desc }}</div>
          <div v-if="getItem(it.itemId)?.effect" class="item-effect">
            {{ getItem(it.itemId)?.effect?.desc }}
          </div>

          <!-- 唯一合法动作；无合法作用点者给「用途说明」而非假按钮 -->
          <div class="item-foot">
            <button v-if="actionOf(it.itemId).type" class="action-btn primary"
                    style="font-size:.8em;padding:2px 10px;"
                    :disabled="actionOf(it.itemId).disabled"
                    @click="doAction(it.itemId)">
              {{ actionOf(it.itemId).label }}
            </button>
            <span v-else class="item-usage">{{ actionOf(it.itemId).hint }}</span>
          </div>
        </div>
      </div>
    </div>

    <!-- ===== 资源 ===== -->
    <h3 style="margin-top:20px;">资源</h3>
    <div class="scene-card">
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;font-size:.9em;">
        <div>仙鉴碎片：<span style="color:var(--accent);font-weight:700;">{{ fragTotal }} 枚</span></div>
        <div>玄鉴裂痕：<span style="color:var(--accent);font-weight:700;">{{ player.mirrorCracks }} / 7 修复</span></div>
        <div>月华：<span style="color:var(--blue);font-weight:700;">{{ player.yuehua }}</span></div>
        <div>灵石：<span style="color:var(--gold);font-weight:700;">{{ player.lingshi }}</span></div>
        <!-- V3.19（T10）：仙功余额——紫府后期起显示（策划原意"TopBar 显示"；本仓库资源栏在背包页，故落此处） -->
        <div v-if="player.realm >= 8 || (player.xiangong ?? 0) > 0">
          仙功：<span style="color:var(--accent2);font-weight:700;">{{ player.xiangong ?? 0 }}</span>
          <span style="font-size:.8em;color:var(--ink-dim);">（仙功买「道」）</span>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { usePlayerStore } from '../stores/player';
import { getItem, getItemName, type ItemCategory } from '../data/items';
import { getFaqiFull } from '../data/faqi-full';

const player = usePlayerStore();

// ===== 分类（V3.8：按物品类型分类；只列囊中实际拥有的类别，空类别不入标签） =====
const CAT_LABEL: Record<ItemCategory, string> = {
  dan: '丹药', faqi: '法器', lingwu: '灵物', lingzi: '灵资',
  fulu: '符箓', material: '材料', special: '杂项', gongfa: '神通玉简',
};

function getCategoryLabel(cat?: ItemCategory): string {
  return cat ? CAT_LABEL[cat] || '其他' : '其他';
}

/** 分类顺序：能与玩家交互的排前面（丹药/法器/玉简），材货垫后 */
const CAT_ORDER: ItemCategory[] = ['dan', 'faqi', 'gongfa', 'lingwu', 'lingzi', 'fulu', 'special', 'material'];

const activeCat = ref<'all' | ItemCategory>('all');

const groups = computed(() => {
  const m = new Map<ItemCategory, number>();
  for (const inv of player.inventory) {
    const cat = getItem(inv.itemId)?.category;
    if (!cat) continue;
    m.set(cat, (m.get(cat) || 0) + 1);   // 计「种数」，与标签语义一致
  }
  return CAT_ORDER
    .filter(c => m.has(c))
    .map(c => ({ cat: c, label: CAT_LABEL[c], count: m.get(c)! }));
});

const shownItems = computed(() => {
  const list = player.inventory.filter(inv => {
    if (activeCat.value === 'all') return true;
    return getItem(inv.itemId)?.category === activeCat.value;
  });
  // 排序：品阶（realm）降序 → 名称，贵重在上
  return [...list].sort((a, b) => {
    const ia = getItem(a.itemId), ib = getItem(b.itemId);
    if (!ia || !ib) return 0;
    if ((ib.realm ?? 0) !== (ia.realm ?? 0)) return (ib.realm ?? 0) - (ia.realm ?? 0);
    return ia.name.localeCompare(ib.name);
  });
});

// ===== 展示辅助 =====
function gradeOf(itemId: string): string {
  const f = getFaqiFull(itemId);
  return f ? f.tierName : '';
}

function weaponStatLine(itemId: string): string {
  const f = getFaqiFull(itemId);
  if (f) return `威力 ${f.power} · 攻 ${f.attackBonus} · 术 ${Math.round(f.spellBonus * 100)}% · ${f.tierName}（需${f.realmReq}境）`;
  return '';
}

const fragTotal = computed(() =>
  player.mirrorFrags + player.inventory.filter(i => i.itemId === 'xuanjian_frag').reduce((a, b) => a + b.count, 0));

// ===== 动作判定：每种物品只有唯一合法作用点 =====
interface Action { type: string; label: string; hint: string; disabled?: boolean }
function actionOf(itemId: string): Action {
  const it = getItem(itemId);
  if (!it) return { type: '', label: '', hint: '' };
  const none = (hint: string): Action => ({ type: '', label: '', hint });

  if (it.category === 'dan') {
    const t = it.effect?.type;
    if (t === 'cult_speed') return { type: 'use', label: '服用', hint: '' };
    if (t === 'heal') return none('伤时回生 · 于战斗中服用（战斗界面·丹药栏）');
    if (t === 'breakthrough') return none('破境用丹 · 于「修炼」页突破时消耗');
    return none('暂无可施用之处');
  }
  if (it.category === 'faqi') {
    if (player.equipment.weapon === itemId) return none('已佩在手');
    const f = getFaqiFull(itemId);
    const req = f?.realmReq ?? it.realm ?? 0;
    if (req > player.realm) {
      return { type: 'equip', label: '佩用', hint: '', disabled: true };
    }
    return { type: 'equip', label: '佩戴', hint: '' };
  }
  if (it.category === 'gongfa') return { type: 'read', label: '研读', hint: '' };
  if (itemId === 'xuanjian_frag') {
    return { type: 'repair', label: '修复裂痕', hint: '', disabled: player.mirrorCracks >= 7 };
  }
  if (it.category === 'material') return none('炼丹炼器材料 · 暂不能直接施用');
  return none('剧情之物 · 需于相应场景/事件中动用');
}

// ===== 执行（一律经 store 统一入口，组件不再直改 inventory/equipment） =====
function app() { return (window as any).__APP__; }

function doAction(itemId: string) {
  const act = actionOf(itemId);
  if (!act.type || act.disabled) return;
  let r: { ok: boolean; msg: string };
  if (act.type === 'use') r = player.useBagItem(itemId);
  else if (act.type === 'equip') r = player.equipFaqi(itemId);
  else if (act.type === 'read') r = player.readShentongJade(itemId);
  else r = player.repairMirror();
  const text = r.msg.replace(/\n+/g, ' ');
  app()?.showToast?.(`${r.ok ? '' : '〔未能〕'}${text}`);
}

function unequip(slot: 'weapon' | 'armor') {
  const r = player.unequipFaqi(slot);
  if (r.msg) app()?.showToast?.(r.msg);
}
</script>

<style scoped>
.inv-panel { padding-bottom: 20px; }

/* 装备槽 */
.equip-row { display: flex; gap: 12px; }
.equip-slot {
  flex: 1; background: var(--panel); border: 1px solid var(--border);
  border-radius: 8px; padding: 10px;
}
.equip-slot.empty { opacity: .65; }
.slot-label { font-size: .75em; color: var(--ink-dim); }
.slot-name { color: var(--accent); font-weight: 700; margin: 2px 0; }
.slot-sub { font-size: .75em; color: var(--ink-soft); margin-bottom: 6px; }

/* 分类标签 */
.cat-tabs { display: flex; flex-wrap: wrap; gap: 6px; margin: 14px 0 10px; }
.cat-tab {
  background: var(--card); color: var(--ink-soft); border: 1px solid var(--border);
  border-radius: 14px; padding: 3px 10px; font-size: .82em; cursor: pointer;
}
.cat-tab:hover { border-color: var(--gold); color: var(--gold); }
.cat-tab.active { background: var(--gold); color: var(--bg); border-color: var(--gold); font-weight: 700; }
.cat-num { font-size: .85em; opacity: .8; }

/* 物品卡 */
.item-list { display: flex; flex-direction: column; gap: 8px; }
.item-card {
  background: var(--card); border: 1px solid var(--border); border-radius: 8px;
  padding: 8px 10px;
}
.item-head { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.item-name { color: var(--ink); font-weight: 700; }
.item-count { color: var(--gold); font-weight: 700; font-size: .9em; }
.item-chip {
  font-size: .7em; color: var(--ink-dim); border: 1px solid var(--border);
  border-radius: 3px; padding: 0 4px;
}
.item-chip.grade { color: var(--accent); border-color: var(--accent); }
.item-desc { font-size: .82em; color: var(--ink-soft); margin-top: 4px; line-height: 1.6; }
.item-effect { font-size: .8em; color: var(--accent2); margin-top: 2px; }
.item-foot { margin-top: 6px; display: flex; align-items: center; gap: 8px; min-height: 22px; }
.item-usage { font-size: .75em; color: var(--ink-dim); }
</style>
