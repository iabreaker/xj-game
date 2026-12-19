<template>
  <div class="modal" @click.self="$emit('close')">
    <div class="modal-card shop-card">
      <span class="modal-close" @click="$emit('close')">×</span>
      <div class="modal-title">
        {{ shop?.name || '商店' }}
        <span style="color:var(--ink-dim);font-size:.8em;margin-left:8px;">灵石 {{ player.lingshi }}</span>
      </div>

      <!-- 页签 -->
      <div v-if="shop?.buyback" class="shop-tabs">
        <button :class="{active: tab==='buy'}" @click="tab='buy'">购买</button>
        <button :class="{active: tab==='sell'}" @click="tab='sell'">出售</button>
      </div>

      <!-- 购买列表 -->
      <div v-if="tab==='buy'" class="shop-list">
        <div v-if="!shop?.entries.length" style="color:var(--ink-dim);">此处无货。</div>
        <div v-for="e in shop?.entries" :key="e.id" class="shop-row">
          <div class="shop-info">
            <div class="shop-name">{{ displayName(e) }}</div>
            <div class="shop-desc">{{ displayDesc(e) }}</div>
            <div class="shop-meta">
              <!-- V3.19（T10）：仙功条目只显示仙功价（price=0 不显示灵石） -->
              <span v-if="e.xiangong" class="price" style="color:var(--gold);">{{ e.xiangong }} 仙功</span>
              <template v-else>
                <span class="price">{{ e.price }} 灵石</span>
                <span v-if="e.yuehua" class="price" style="color:var(--blue);">+ {{ e.yuehua }} 月华</span>
              </template>
              <span v-if="reqText(e)" class="req">{{ reqText(e) }}</span>
            </div>
          </div>
          <button class="action-btn" :disabled="!canBuy(e)" @click="buy(e)">
            {{ ownedLabel(e) || (e.kind === 'merit' ? '兑换' : '购买') }}
          </button>
        </div>
      </div>

      <!-- 出售列表 -->
      <div v-else class="shop-list">
        <div v-if="!sellables.length" style="color:var(--ink-dim);">背包中无可出售物品。</div>
        <div v-for="s in sellables" :key="s.itemId" class="shop-row">
          <div class="shop-info">
            <div class="shop-name">{{ getItemName(s.itemId) }} ×{{ s.count }}</div>
            <div class="shop-meta"><span class="price">收购价 {{ s.price }} 灵石/个</span></div>
          </div>
          <button class="action-btn" @click="sell(s.itemId, s.price)">出售</button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { usePlayerStore } from '../stores/player';
import { getShop, sellPrice, type ShopEntry } from '../data/shops';
import { getSpell } from '../data/spells';
import { getItem, getItemName } from '../data/items';
import { getGongfa } from '../data/gongfa';
import { shentongOfGongfaItem } from '../data/shentong';
import { realmName } from '../data/realms';

const props = defineProps<{ shopId: string; initialTab?: 'buy' | 'sell' }>();
const emit = defineEmits<{ (e: 'close'): void }>();

const player = usePlayerStore();
const shop = computed(() => getShop(props.shopId));
const tab = ref<'buy' | 'sell'>(props.initialTab || 'buy');

const sellables = computed(() =>
  player.inventory
    .map(i => {
      const item = getItem(i.itemId);
      if (!item || !item.price) return null;
      return { itemId: i.itemId, count: i.count, price: sellPrice(i.itemId, item.price) };
    })
    .filter((x): x is { itemId: string; count: number; price: number } => !!x)
);

function displayName(e: ShopEntry): string {
  if (e.kind === 'spell') return `《${getSpell(e.id)?.name || e.id}》`;
  if (e.kind === 'gongfa') {
    const g = getGongfa(e.id);
    return g ? `《${g.name}》（${g.gradeName}·${g.daoCn}·${g.part}${g.target ? `→${g.target}` : ''}）` : e.id;
  }
  return getItemName(e.id);
}

function displayDesc(e: ShopEntry): string {
  const base = e.kind === 'spell'
    ? (getSpell(e.id)?.desc || '')
    : e.kind === 'gongfa'
      ? (getGongfa(e.id)?.desc || '')
      : (getItem(e.id)?.desc || '');
  return e.note ? `${base}（${e.note}）` : base;
}

/** 学习/购买境界门槛 */
function realmReqOf(e: ShopEntry): number {
  if (e.realmReq !== undefined) return e.realmReq;
  if (e.kind === 'spell') return getSpell(e.id)?.realm ?? 0;
  return 0;
}

function reqText(e: ShopEntry): string {
  const r = realmReqOf(e);
  return r > 0 ? `需 ${realmName(r)}` : '';
}

function ownedLabel(e: ShopEntry): string {
  if (e.kind === 'spell' && player.spells.includes(e.id)) return '已习得';
  if (e.kind === 'gongfa' && player.gongfaLearned.includes(e.id)) return '已修习';
  if (e.kind === 'item') {
    const st = shentongOfGongfaItem(e.id);
    if (st && player.shentong.includes(st.id)) return '已修成';
  }
  return '';
}

function canBuy(e: ShopEntry): boolean {
  if (ownedLabel(e)) return false;
  if (e.price && player.lingshi < e.price) return false;
  if (e.yuehua && player.yuehua < e.yuehua) return false;
  // V3.19（T10）：仙功兑换——余额不足即不可买（永不为负）
  if (e.xiangong && !player.canAffordXiangong(e.xiangong)) return false;
  if (player.realm < realmReqOf(e)) return false;
  return true;
}

/**
 * V3.19（T10）：仙功司条目分派（`data/merit_exchange.ts` 为唯一文案来源）。
 * 纪律：**先扣费、后发货**；发货失败（如无可学之关系）必须**退费**，不产生"钱扣了没东西"。
 */
function buyMerit(e: ShopEntry) {
  const cost = e.xiangong || 0;
  if (!player.spendXiangong(cost)) return;
  let r: { ok: boolean; msg: string };
  switch (e.id) {
    case 'qiu_jin_zhidian':
      r = player.revealDaoRelation('仙功兑换');
      break;
    case 'xiangong_jianding':
      r = player.appraiseQiuJinMethod('merit');
      break;
    case 'qiu_jin_fa_zhiren':
      r = player.learnQiuJinMethod('weiyi', '真君代撰');
      break;
    case 'ben_dao_gongfa':
      r = player.learnGongfa('gfa_taiyin_p1') ? { ok: true, msg: '功法人已入囊。' } : { ok: false, msg: '道统不合，此功法学不得。' };
      break;
    default:
      r = { ok: false, msg: '此条目尚未实现。' };
  }
  if (!r.ok) {
    player.gainXiangong(cost, '退费');   // 发货失败全额退回（不产生「钱扣了没东西」）
    player.addLog(`【仙功司】${r.msg}（仙功已退回 ${cost}）`, 'system');
    return;
  }
  player.addLog(`【仙功司】${r.msg}（-${cost} 仙功）`, 'event');
}

function buy(e: ShopEntry) {
  if (!canBuy(e)) return;
  if (e.kind === 'merit') return buyMerit(e);
  if (!player.spendLingshi(e.price)) return;  // V3.4：统一支出入口，灵石永不为负（T-003）
  if (e.yuehua) player.yuehua -= e.yuehua;
  if (e.kind === 'spell') {
    player.learnSpell(e.id);
    player.addLog(`购得并习得《${getSpell(e.id)?.name}》（-${e.price}灵石）`, 'event');
  } else if (e.kind === 'gongfa') {
    if (player.learnGongfa(e.id)) {
      player.addLog(`购得功法《${getGongfa(e.id)?.name}》（-${e.price}灵石${e.yuehua ? `/${e.yuehua}月华` : ''}）`, 'event');
    } else {
      // 道统锁定购入失败——退款
      player.lingshi += e.price;
      if (e.yuehua) player.yuehua += e.yuehua;
    }
  } else {
    player.addItem(e.id, 1);
    player.addLog(`购得 ${getItemName(e.id)} ×1（-${e.price}灵石）`, 'event');
  }
}

function sell(itemId: string, price: number) {
  if (!player.removeItem(itemId, 1)) return;
  player.lingshi += price;
  player.addLog(`出售 ${getItemName(itemId)} ×1（+${price}灵石）`, 'event');
}
</script>

<style scoped>
.shop-card { min-width: 420px; max-width: 560px; }
.shop-tabs { display: flex; gap: 6px; margin-bottom: 10px; }
.shop-tabs button { background: var(--card); color: var(--ink-soft); border: 1px solid var(--border); padding: 4px 14px; border-radius: 4px; cursor: pointer; font-size: .85em; }
.shop-tabs button.active { background: var(--accent); color: var(--bg); }
.shop-list { display: flex; flex-direction: column; gap: 6px; max-height: 55vh; overflow-y: auto; }
.shop-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; background: var(--card); border: 1px solid var(--border); border-radius: 6px; padding: 8px 10px; }
.shop-name { color: var(--accent); font-weight: 700; font-size: .9em; }
.shop-desc { color: var(--ink-dim); font-size: .78em; }
.shop-meta { display: flex; gap: 8px; font-size: .78em; margin-top: 2px; }
.price { color: var(--gold); }
.req { color: var(--ink-dim); }
</style>
