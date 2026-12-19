<template>
  <div class="dev-panel" v-if="devMode">
    <div class="dev-header" @click="collapsed = !collapsed">
      <span>🔧 修改器（开发者模式）</span>
      <span style="font-size:.75em;color:var(--ink-dim);">{{ collapsed ? '展开' : '收起' }}</span>
    </div>

    <div class="dev-body" v-if="!collapsed">
      <!-- 资源修改 -->
      <section>
        <h4>资源</h4>
        <div class="dev-grid">
          <div class="dev-row">
            <label>灵石</label>
            <input type="number" v-model.number="resForm.lingshi" min="0" />
            <button @click="setRes('lingshi')">设为</button>
            <button @click="addRes('lingshi', 1000)">+1000</button>
          </div>
          <div class="dev-row">
            <label>月华</label>
            <input type="number" v-model.number="resForm.yuehua" min="0" />
            <button @click="setRes('yuehua')">设为</button>
            <button @click="addRes('yuehua', 100)">+100</button>
          </div>
          <div class="dev-row">
            <label>声望</label>
            <input type="number" v-model.number="resForm.reputation" min="0" />
            <button @click="setRes('reputation')">设为</button>
            <button @click="addRes('reputation', 50)">+50</button>
          </div>
          <div class="dev-row">
            <label>行动力</label>
            <input type="number" v-model.number="resForm.ap" min="0" />
            <button @click="setRes('ap')">设为</button>
            <button @click="player.ap = player.maxAp">回满</button>
          </div>
          <div class="dev-row">
            <label>修为</label>
            <input type="number" v-model.number="resForm.xw" min="0" />
            <button @click="setRes('xw')">设为</button>
            <button @click="player.xw = 99999">MAX</button>
          </div>
          <div class="dev-row">
            <label>道行</label>
            <input type="number" v-model.number="resForm.daoxing" min="0" />
            <button @click="setRes('daoxing')">设为</button>
            <button @click="addRes('daoxing', 500)">+500</button>
          </div>
          <div class="dev-row">
            <label>天资</label>
            <select v-model.number="talentPick">
              <option :value="0">无白毫</option><option :value="1">白毫二寸</option>
              <option :value="2">白毫四寸</option><option :value="3">白毫六寸</option><option :value="4">白毫九寸</option>
            </select>
            <button @click="player.talent = talentPick">设为</button>
            <label style="margin-left:8px;">道慧</label>
            <select v-model.number="daohuiPick">
              <option :value="1">末等</option><option :value="2">中等</option>
              <option :value="3">上等</option><option :value="4">奇才</option>
            </select>
            <button @click="player.daohui = daohuiPick">设为</button>
          </div>
        </div>
      </section>

      <!-- 境界速调（V3.8：补齐 仙君/正始/正始之上——此前只到道胎，高境无法测） -->
      <section>
        <h4>境界速调</h4>
        <div class="dev-grid">
          <div class="dev-row">
            <select v-model="realmPick">
              <option v-for="r in REALMS" :key="r.level" :value="r.level">
                {{ r.level }}·{{ r.name }}
              </option>
            </select>
            <button @click="setRealm">跳到该境</button>
            <button @click="player.minor = 0; player.xw = 0;">小境归零</button>
          </div>
        </div>
      </section>

      <!-- 突破前置跳过 -->
      <section>
        <h4>突破前置（一键跳过）</h4>
        <div class="dev-grid">
          <button @click="skipCaiqi">跳过采气定基</button>
          <button @click="skipSuiyuan">跳过遂元丹</button>
          <button @click="skipZifu">跳过紫府三关（备引/推举/蒙昧）</button>
          <button @click="giveQiuJinReady">求金资粮就绪（月华40/灵石70）</button>
        </div>
      </section>

      <!-- 功法/神通/物品 -->
      <section>
        <h4>功法</h4>
        <div class="dev-grid">
          <button @click="learnAllGongfa">全部功法一键学习</button>
          <div class="dev-row" style="margin-top:4px;">
            <select v-model="gongfaPick">
              <option v-for="g in allGongfa" :key="g.id" :value="g.id">
                {{ g.name }}（{{ g.gradeName }}·{{ g.daoCn }}·{{ g.part }}）
              </option>
            </select>
            <button @click="learnOneGongfa">学习所选</button>
            <button @click="equipOneGongfa">设为主修</button>
          </div>
        </div>
      </section>

      <section>
        <h4>神通</h4>
        <div class="dev-grid">
          <button @click="learnAllShentong">本道五道神通一键修成</button>
          <div class="dev-row" style="margin-top:4px;">
            <select v-model="shentongPick">
              <option v-for="s in allShentongs" :key="s.id" :value="s.id">
                {{ s.name }}（{{ s.daoName }}·第{{ s.seq }}道）
              </option>
            </select>
            <button @click="learnOneShentong">修成所选</button>
          </div>
        </div>
      </section>

      <!-- 物品/法器/丹药（V3.8：分类由数据动态汇总 + 搜索 + 全量发放） -->
      <section>
        <h4>物品 / 丹药 / 法器</h4>
        <div class="dev-grid">
          <div class="dev-row">
            <input v-model="itemQuery" placeholder="搜名称或 id（如 剑 / 丹 / 玉简）" style="flex:1;" />
            <label style="min-width:auto;">数量</label>
            <input type="number" v-model.number="packCount" min="1" style="width:56px;flex:none;" />
            <button @click="giveItem" :disabled="!itemPick">获取</button>
          </div>
          <div class="dev-row">
            <select v-model="itemPick">
              <optgroup v-for="c in catStats" :key="c.cat" :label="`${c.label}（${c.kinds}种·囊中${c.owned}）`">
                <option v-for="i in itemsOfQuery(c.cat)" :key="i.id" :value="i.id">
                  {{ i.name }}（{{ i.price ?? '—' }}灵·{{ i.id }}）
                </option>
              </optgroup>
            </select>
          </div>
          <div class="dev-row" style="margin-top:4px;flex-wrap:wrap;">
            <button @click="giveAll('dan')">全部丹药（{{ kindsOf('dan') }}）</button>
            <button @click="giveAll('faqi')">全部法器（{{ kindsOf('faqi') }}）</button>
          </div>
          <div class="dev-row" style="flex-wrap:wrap;">
            <button @click="giveAll('lingwu')">全部灵物</button>
            <button @click="giveAll('material')">全部材料</button>
            <button @click="giveAll('gongfa')">全部玉简</button>
            <button @click="giveAll('special')">全部剧情物</button>
          </div>
          <div class="dev-row" style="margin-top:4px;">
            <button @click="giveEverything" style="border-color:var(--gold);color:var(--gold);">
              ★ 全部物品一键发放（{{ ALL_ITEMS_UNIQUE.length }} 种 × 上方数量）
            </button>
          </div>
          <div class="dev-note" style="padding:0;">
            发放按「种」计数，数量取上方输入框；已有物品会累加。
          </div>
        </div>
      </section>

      <!-- 法器装备（V3.8：显示阶位/威力/佩戴境界；可注入、可卸下、可一键最强） -->
      <section>
        <h4>装备</h4>
        <div class="dev-grid">
          <div class="dev-row">
            <select v-model="weaponPick">
              <option value="">— 卸下兵器 —</option>
              <optgroup v-for="t in faqiTiers" :key="t.tier" :label="`${t.tierName}（需${t.realmReq}境）`">
                <option v-for="f in t.items" :key="f.id" :value="f.id">
                  {{ f.name }}（威力{{ f.power }}·攻{{ f.attackBonus }}）
                </option>
              </optgroup>
            </select>
            <button @click="equipWeapon">直接装备</button>
          </div>
          <div class="dev-row" style="flex-wrap:wrap;">
            <button @click="equipStrongest">一键最强法器</button>
            <button @click="giveAndEquip">发放并装备所选</button>
            <button @click="player.unequipFaqi('weapon')">卸下兵器</button>
          </div>
          <div class="dev-note" style="padding:0;">
            当前兵器：{{ player.equipment.weapon ? getItemName(player.equipment.weapon) : '空手' }}
            <span v-if="player.equipment.weapon">（{{ weaponStat(player.equipment.weapon) }}）</span>
          </div>
          <div class="dev-note" style="padding:0;">
            「直接装备」忽略佩戴境界（调试用）；「发放并装备」走正常链路（扣背包、旧器回囊、校验境界）。
          </div>
        </div>
      </section>

      <!-- V3.1：命格 / 求金席位 / 太阴玄光 -->
      <section>
        <h4>命格 · 求金 · 玄光</h4>
        <div class="dev-grid">
          <div class="dev-row">
            <button @click="player.rollBirthTraits()">重掷命格词条</button>
            <button @click="setGold('正位')">求金席位=正位</button>
            <button @click="setGold('余位')">=余位</button>
            <button @click="setGold('闰位')">=闰位</button>
          </div>
          <div class="dev-row" style="margin-top:4px;">
            <label>玄光</label>
            <input type="number" v-model.number="resForm.xuanguang" min="0" />
            <button @click="setXuanGuang">设为</button>
            <button @click="player.taiyinXuanGuang += 10; resForm.xuanguang = player.taiyinXuanGuang">+10</button>
          </div>
        </div>
      </section>

      <!-- V3.5：天下态势关系调试（势力交互已移除，仅保留好感） -->
      <section>
        <h4>天下态势·关系</h4>
        <div class="dev-grid">
          <div class="dev-row">
            <select v-model="factionPick">
              <option v-for="f in FACTIONS" :key="f.id" :value="f.id">{{ f.name }}</option>
            </select>
            <button @click="addGoodwill">好感+5</button>
          </div>
          <div class="dev-row" style="margin-top:4px;">
            <button @click="allGoodwill">全部势力好感+20</button>
          </div>
        </div>
      </section>

      <!-- V3.27：世界轨道（V3.26 双轨） -->
      <section>
        <h4>世界轨道（V3.26）</h4>
        <div class="dev-grid">
          <div class="dev-note" style="padding:0;">
            当前：<b>{{ trackMeta.name }}</b> —— {{ trackMeta.tagline }}<br />
            命数强制 {{ trackMeta.fateBound ? '开' : '关' }} ·
            家族主线 {{ trackMeta.hasMainLine ? '有' : '无' }} ·
            李家字辈 {{ trackMeta.liGenerations ? '用' : '不用' }} ·
            年表排期 {{ trackMeta.yearTableForced ? '按年' : '改为奇遇' }}
          </div>
          <div class="dev-row" style="flex-wrap:wrap;">
            <button @click="forceTrack('A')">⚠ 强制切 A（绕过硬门）</button>
            <button @click="forceTrack('B')">⚠ 强制切 B（绕过硬门）</button>
          </div>
          <div class="dev-note" style="padding:0;">
            产品口径：轨道**不可中途切换**（`world.setTrack` 会拒绝）。此处仅测试内容用，**会随存档落盘**；
            正式验证切轨请走开局界面。
          </div>
        </div>
      </section>

      <!-- V3.25：伤势与余寿（1.5 数据化） -->
      <section>
        <h4>伤势 · 余寿（V3.25）</h4>
        <div class="dev-grid">
          <div class="dev-note" style="padding:0;">
            现状：<b>{{ player.injuryLabel() }}</b> ·
            修炼效率 ×{{ player.injuryCultFactor().toFixed(2) }} ·
            战斗上限 ×{{ player.injuryHpCapFactor().toFixed(2) }}<br />
            余寿：{{ Number.isFinite(player.lifespanLeft()) ? Math.floor(player.lifespanLeft()) + ' 年（上限 ' + player.lifespanMax() + '）' : '寿与天齐' }}
            · 比例 {{ (player.lifespanRatio() * 100).toFixed(0) }}%
          </div>
          <div class="dev-row" style="flex-wrap:wrap;">
            <button @click="player.inflictInjury(1, '修改器')">轻伤</button>
            <button @click="player.inflictInjury(2, '修改器')">重伤</button>
            <button @click="player.inflictInjury(3, '修改器')">道伤</button>
            <button @click="player.injury = undefined">清伤</button>
            <button @click="player.healInjury(1)">疗伤一级</button>
          </div>
          <div class="dev-row">
            <label>年龄</label>
            <input type="number" v-model.number="ageForm" min="0" />
            <button @click="player.age = ageForm">设为</button>
            <button @click="player.checkLifespanWarning()">试预警</button>
          </div>
        </div>
      </section>

      <!-- V3.26（D6）：NPC 信息分级 -->
      <section>
        <h4>信息分级（V3.26 · 1.10）</h4>
        <div class="dev-grid">
          <div class="dev-note" style="padding:0;">
            当前档位：<b>{{ tierInfo.name }}</b>（{{ tierInfo.note }}）<br />
            可见字段 {{ visibleFieldCount }}/{{ NPC_FIELDS.length }}：{{ visibleFields.join('、') }}
          </div>
          <div class="dev-note" style="padding:0;">
            改境界可验证分界：练气（7）看不到境界 → 筑基（8）可见境界/道途/敌对 → 紫府（9）可见功法/仙基/神通等 6 项。
          </div>
        </div>
      </section>

      <!-- V3.23 / V3.29：事件池（条件化 + 双轨分池） -->
      <section>
        <h4>事件池（V3.23 / V3.29）</h4>
        <div class="dev-grid">
          <div v-for="p in eventPools" :key="p.id" class="dev-row" style="flex-wrap:wrap;">
            <span class="dev-note" style="padding:0;flex:1;">
              {{ p.label }}（{{ p.id }}）· 轨道 {{ p.track || 'both' }} · 概率 {{ p.annualChance }} · {{ p.rules.length }} 条
            </span>
            <button @click="firePool(p)">抽一次</button>
          </div>
          <div class="dev-row" style="flex-wrap:wrap;">
            <button @click="player.eventRuleLog = {}">清空规则留痕（冷却/一次）</button>
            <span class="dev-note" style="padding:0;">留痕 {{ Object.keys(player.eventRuleLog || {}).length }} 条</span>
          </div>
        </div>
      </section>

      <!-- V3.27 / V3.28：出身模板与程序生成人物 -->
      <section>
        <h4>出身 · 来客（V3.27 / V3.28）</h4>
        <div class="dev-grid">
          <div class="dev-note" style="padding:0;">
            当前出身：{{ curOrigin ? `${curOrigin.name}（${curOrigin.id}）· 籍贯 ${curOrigin.origin.homeland} · 家世 ${curOrigin.origin.house} · ${curOrigin.origin.root}` : '（未知）' }}<br />
            本轨可选模板：{{ originOptions.map(o => o.id).join(' / ') }}
          </div>
          <div class="dev-row" style="flex-wrap:wrap;">
            <button @click="spawnWanderer()">生成一名来客</button>
            <button @click="spawnWanderer(5)">×5</button>
            <span class="dev-note" style="padding:0;">动态人数 {{ dynamicCount }}</span>
          </div>
        </div>
      </section>

      <!-- V3.9：推演调试（自动流动 / 自动修炼 / 事件流） -->
      <section>
        <h4>推演调试</h4>
        <div class="dev-grid">
          <div class="dev-row" style="flex-wrap:wrap;">
            <button @click="time.setSpeed(0)">暂停</button>
            <button @click="time.setSpeed('season')">按季流动</button>
            <button @click="time.setSpeed('year')">按年流动</button>
            <button :style="{ borderColor: player.autoCultivateOn !== false ? 'var(--accent)' : '', color: player.autoCultivateOn !== false ? 'var(--accent)' : '' }"
                    @click="player.autoCultivateOn = player.autoCultivateOn === false">
              自动修炼{{ player.autoCultivateOn !== false ? '开' : '关' }}
            </button>
          </div>
          <div class="dev-row" style="flex-wrap:wrap;">
            <button @click="time.advanceAutoYear()">自动跳一年</button>
            <button @click="time.clearFeed()">清空推演记事</button>
            <span class="dev-note" style="padding:0;">
              速度：{{ time.speed === 0 ? '暂停' : time.speed }} · 记事 {{ time.feed.length }} 条
            </span>
          </div>
        </div>
      </section>

      <section>
        <h4>其他</h4>
        <div class="dev-grid">
          <button @click="player.mirrorFrags = 7; player.addLog('【修改器】仙鉴碎片×7', 'system')">仙鉴碎片×7</button>
          <button @click="time.fastForwardYears(10)">快进10年</button>
          <button @click="resetPlayer">⚠ 重置玩家</button>
        </div>
      </section>

      <div class="dev-note">
        开发者模式：URL 加 ?dev=1 或控制台 localStorage.setItem('xj_dev','1') 开启；关闭用 setItem('xj_dev','')
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import { usePlayerStore } from '../stores/player';
import { useTimeStore } from '../stores/time';
import { useFactionStore } from '../stores/faction';
import { GONGFA } from '../data/gongfa';
import { SHENTONGS, getShentongsByDao } from '../data/shentong';
import { ALL_ITEMS, getItemName } from '../data/items';
import { FAQI_FULL, getFaqiFull } from '../data/faqi-full';
import { REALMS } from '../data/realms';
import { FACTIONS } from '../data/factions';
import { notifyQuest } from '../engine/quest_hooks';
// V3.27：本次新增的调试面（轨道 / 伤势余寿 / 信息分级 / 事件池 / 出身与来客）
import { useWorldStore } from '../stores/world';
import { useEventStore } from '../stores/event';
import { trackMetaOf, setTrackRuntime, type Track } from '../engine/track';
import { EVENT_POOLS, type EventPool } from '../data/event_rules';
import { templatesForTrack, getFactionConfig } from '../data/faction-config';
import { spawnDynamicWanderer, getNPCRuntimes } from '../engine/npc_ai';
import { tierLabelOf, visibleFieldsOf, NPC_FIELDS } from '../data/npc_visibility';

const player = usePlayerStore();
const time = useTimeStore();
const faction = useFactionStore();

// ===== 开关：URL ?dev=1 或 localStorage xj_dev =====
const devMode = computed(() => {
  try {
    const url = new URL(window.location.href);
    if (url.searchParams.get('dev') === '1') return true;
    return !!localStorage.getItem('xj_dev');
  } catch { return false; }
});

const collapsed = ref(false);

// ===== V3.27：新增调试面的状态 =====
const world = useWorldStore();
const event = useEventStore();

/** 世界轨道（只读展示；切换走 forceTrack，且明确告知会落盘） */
const trackMeta = computed(() => trackMetaOf(world.track));

/** 伤势 · 余寿 */
const ageForm = ref(player.age);

/** 信息分级 */
const tierInfo = computed(() => tierLabelOf(player.realm));
const visibleFields = computed(() => visibleFieldsOf(player.realm));
const visibleFieldCount = computed(() => visibleFields.value.length);

/** 事件池（含轨道标记；便于验证"推演轨专有池"是否只在 B 轨供货） */
const eventPools = computed(() => EVENT_POOLS);

/** 出身与来客 */
const originOptions = computed(() => templatesForTrack(world.track));
const curOrigin = computed(() => getFactionConfig(player.faction || '') as ReturnType<typeof getFactionConfig>);
const dynamicCount = ref(0);
function refreshDynamicCount() {
  const rts = getNPCRuntimes();
  dynamicCount.value = rts ? Object.keys(rts).filter(id => id.startsWith('wanderer_')).length : 0;
}
refreshDynamicCount();

/** ⚠ 仅测试用：强制切换轨道（绕过硬门；`world.track` 会随存档落盘） */
function forceTrack(t: Track) {
  world.track = t;
  setTrackRuntime(t);            // 同步模块级运行时，否则分流点仍按旧轨判断
  player.addLog(`【修改器】强制切换到轨道 ${t}（仅测试用）`, 'system');
}

/** 抽一次事件池（看新规则是否可达；池级概率未中时返回 null） */
function firePool(pool: EventPool) {
  const hit = event.fireRuleFromPool(pool);
  player.addLog(hit ? `【修改器】${pool.label} → ${hit.title}` : `【修改器】${pool.label}：本次未命中`, 'system');
}

/** 生成来客（V3.28 数据驱动来路；背景可为空） */
function spawnWanderer(n = 1) {
  const rts = getNPCRuntimes();
  if (!rts) { player.addLog('【修改器】NPC 注册表尚未初始化（请先开局）', 'system'); return; }
  for (let i = 0; i < n; i++) {
    const { npc } = spawnDynamicWanderer(rts, time.year);
    player.addLog(`【修改器】生成来客：${npc.role}${npc.name}（${npc.desc || '无背景'}）`, 'system');
  }
  refreshDynamicCount();
}

// ===== 资源 =====
const resForm = reactive({
  lingshi: player.lingshi,
  yuehua: player.yuehua,
  reputation: player.reputation,
  ap: player.ap,
  xw: player.xw,
  daoxing: player.daoxing,
  xuanguang: player.taiyinXuanGuang,
});
function setRes(key: 'lingshi' | 'yuehua' | 'reputation' | 'ap' | 'xw' | 'daoxing') {
  const v = Math.max(0, Math.floor(resForm[key] || 0));
  (player as any)[key] = v;
  player.addLog(`【修改器】${key} → ${v}`, 'system');
}
function addRes(key: 'lingshi' | 'yuehua' | 'reputation' | 'ap' | 'xw' | 'daoxing', n: number) {
  (player as any)[key] = (player as any)[key] + n;
  resForm[key] = (player as any)[key];
  player.addLog(`【修改器】${key} +${n}`, 'system');
}

// ===== 天资 / 道慧 =====
const talentPick = ref(player.talent);
const daohuiPick = ref(player.daohui);

// ===== 境界 =====
const realmPick = ref(player.realm);
function setRealm() {
  player.realm = realmPick.value;
  player.minor = 0;
  player.xw = 0;
  // 同步状态：筑基配仙基（按主修功法 target）、紫府起配神通/道号
  const gf = player.gongfa ? GONGFA.find(g => g.id === player.gongfa) : undefined;
  if (player.realm >= 8 && gf?.targetSt) {
    player.xianji = gf.target;
    player.xianjiSt = gf.targetSt;
    if (gf.dao) player.dao = gf.dao;
  }
  if (player.realm >= 9 && player.xianjiSt && !player.shentong.includes(player.xianjiSt)) {
    player.shentong.push(player.xianjiSt);
  }
  player.updateMaxAp();
  player.addLog(`【修改器】境界 → ${player.realmDisplay}`, 'system');
}

// ===== 突破前置 =====
function skipCaiqi() {
  player.caiqi = true;
  if (player.gongfa) {
    const gf = GONGFA.find(g => g.id === player.gongfa);
    if (gf) player.dao = gf.dao;
  }
  player.addLog('【修改器】采气定基已跳过', 'system');
}
function skipSuiyuan() {
  player.suiyuanUsed = true;
  player.addLog('【修改器】遂元丹视为已服', 'system');
}
function skipZifu() {
  player.zifuLingwu = true;
  player.tuiju = true;
  player.kanpo = true;
  player.addLog('【修改器】紫府三关已跳过（可直接度过幻想）', 'system');
}
function giveQiuJinReady() {
  player.yuehua = Math.max(player.yuehua, 40);
  player.lingshi = Math.max(player.lingshi, 70);
  player.addLog('【修改器】求金资粮已就绪', 'system');
}

// ===== 功法 =====
const allGongfa = computed(() => GONGFA);
const gongfaPick = ref(GONGFA[0]?.id || '');
function learnAllGongfa() {
  let n = 0;
  for (const g of GONGFA) {
    // 修改器无视道统锁（测试用）
    if (!player.gongfaLearned.includes(g.id)) { player.gongfaLearned.push(g.id); n++; }
  }
  player.addLog(`【修改器】一键学习全部功法（+${n}部）`, 'system');
}
function learnOneGongfa() {
  // 修改器无视道统锁：直接入囊
  if (!player.gongfaLearned.includes(gongfaPick.value)) {
    player.gongfaLearned.push(gongfaPick.value);
    const g = GONGFA.find(x => x.id === gongfaPick.value);
    player.addLog(`【修改器】习得《${g?.name}》`, 'system');
  }
}
function equipOneGongfa() {
  learnOneGongfa();
  player.gongfa = gongfaPick.value;
  const g = GONGFA.find(x => x.id === gongfaPick.value);
  if (g && player.realm < 8) player.dao = g.dao;  // 筑基前同步道途
  player.addLog(`【修改器】主修 → 《${g?.name}》`, 'system');
}

// ===== 神通 =====
const allShentongs = computed(() => SHENTONGS);
const shentongPick = ref(SHENTONGS[0]?.id || '');
function learnAllShentong() {
  const dao = player.dao || 'taiyin';
  for (const st of getShentongsByDao(dao)) {
    if (!player.shentong.includes(st.id)) player.shentong.push(st.id);
  }
  player.addLog(`【修改器】${dao} 道五道神通全部修成`, 'system');
}
function learnOneShentong() {
  if (!player.shentong.includes(shentongPick.value)) {
    player.shentong.push(shentongPick.value);
    const st = SHENTONGS.find(s => s.id === shentongPick.value);
    player.addLog(`【修改器】修成神通「${st?.name}」`, 'system');
    notifyQuest('cultivate');
  }
}

// ===== 物品（V3.8：分类由 ALL_ITEMS 动态汇总 —— 后续新增品类自动出现在修改器里，无需改代码） =====
const CAT_LABEL: Record<string, string> = {
  dan: '丹药', faqi: '法器', lingwu: '灵物', lingzi: '灵资',
  fulu: '符箓', material: '材料', special: '剧情物', gongfa: '神通玉简',
};
/** 去重后的物品总表（items.ts 已按 id 归并重名丹药，此处再兜一层，保证「全部发放」不重复计数） */
const ALL_ITEMS_UNIQUE = computed(() => {
  const m = new Map<string, (typeof ALL_ITEMS)[number]>();
  for (const i of ALL_ITEMS) if (!m.has(i.id)) m.set(i.id, i);
  return [...m.values()];
});
function catLabel(c: string): string { return CAT_LABEL[c] || c; }
function itemsOf(cat: string) { return ALL_ITEMS_UNIQUE.value.filter(i => i.category === cat); }
function kindsOf(cat: string): number { return itemsOf(cat).length; }

/** 分类统计（下拉分组标题用：种数 + 囊中已有数） */
const catStats = computed(() => {
  const m = new Map<string, number>();
  for (const i of ALL_ITEMS_UNIQUE.value) m.set(i.category, (m.get(i.category) || 0) + 1);
  return [...m.entries()].map(([cat, kinds]) => ({
    cat, kinds, label: catLabel(cat),
    owned: player.inventory.filter(inv => itemsOf(cat).some(i => i.id === inv.itemId)).length,
  }));
});

/** 搜索过滤：法器 67 件、丹药 29 种，下拉里硬翻太费事 */
const itemQuery = ref('');
const filteredItems = computed(() => {
  const q = itemQuery.value.trim().toLowerCase();
  if (!q) return ALL_ITEMS_UNIQUE.value;
  return ALL_ITEMS_UNIQUE.value.filter(i =>
    i.name.toLowerCase().includes(q) || i.id.toLowerCase().includes(q));
});
function itemsOfQuery(cat: string) {
  return filteredItems.value.filter(i => i.category === cat);
}

const itemPick = ref('suiyuan');
const packCount = ref(1);
function giveItem() {
  const n = Math.max(1, packCount.value || 1);
  if (!itemPick.value) return;
  player.addItem(itemPick.value, n);
  player.addLog(`【修改器】获得 ${getItemName(itemPick.value)} ×${n}`, 'system');
}
/** 按类别全量发放（每「种」n 个） */
function giveAll(cat: string): number {
  const n = Math.max(1, packCount.value || 1);
  const list = itemsOf(cat);
  for (const i of list) player.addItem(i.id, n);
  player.addLog(`【修改器】${catLabel(cat)}全量发放（${list.length} 种 ×${n}）`, 'system');
  return list.length;
}
function giveEverything() {
  const n = Math.max(1, packCount.value || 1);
  for (const i of ALL_ITEMS_UNIQUE.value) player.addItem(i.id, n);
  player.addLog(`【修改器】全部物品发放（${ALL_ITEMS_UNIQUE.value.length} 种 ×${n}）`, 'system');
}

// ===== 装备（V3.8：按阶位分组 + 威力/境界可见；注入与正常链路分离） =====
const weaponPick = ref('');
function weaponStat(id: string): string {
  const f = getFaqiFull(id);
  if (!f) return '凡器';
  return `${f.tierName}·${f.type}·威力${f.power}·攻${f.attackBonus}·术${Math.round(f.spellBonus * 100)}%·需${f.realmReq}境`;
}
/** 法器按阶位分组（下拉 optgroup） */
const faqiTiers = computed(() => {
  const tiers = new Map<number, { tier: number; tierName: string; realmReq: number; items: typeof FAQI_FULL }>();
  for (const f of FAQI_FULL) {
    if (!tiers.has(f.tier)) tiers.set(f.tier, { tier: f.tier, tierName: f.tierName, realmReq: f.realmReq, items: [] });
    tiers.get(f.tier)!.items.push(f);
  }
  return [...tiers.values()].sort((a, b) => a.tier - b.tier);
});
/** 直接注入（无视境界、不扣背包）——纯调试用 */
function equipWeapon() {
  player.equipment.weapon = weaponPick.value || undefined;
  player.addLog(`【修改器】兵器 ${weaponPick.value ? '→ ' + getItemName(weaponPick.value) : '已卸下'}`, 'system');
}
/** 一键装最强的（按 attackBonus，其次 spellBonus） */
function equipStrongest() {
  const best = [...FAQI_FULL].sort((a, b) => (b.attackBonus - a.attackBonus) || (b.spellBonus - a.spellBonus))[0];
  if (!best) return;
  player.equipment.weapon = best.id;
  weaponPick.value = best.id;
  player.addLog(`【修改器】兵器 → ${best.name}（威力${best.power}）`, 'system');
}
/** 走正常链路：发放到背包 → 装备（校验境界，否决则提示） */
function giveAndEquip() {
  if (!weaponPick.value) {
    player.unequipFaqi('weapon');
    return;
  }
  player.addItem(weaponPick.value, 1);
  const r = player.equipFaqi(weaponPick.value, { ignoreRealm: true });
  player.addLog(`【修改器】发放并装备 ${getItemName(weaponPick.value)}：${r.msg}`, 'system');
}

// ===== V3.1：命格 / 求金席位 / 玄光 =====
function setGold(type: '正位' | '余位' | '闰位') {
  player.goldType = type;
  player.addLog(`【修改器】求金席位 → ${type}`, 'system');
}
function setXuanGuang() {
  player.taiyinXuanGuang = Math.max(0, Math.floor(resForm.xuanguang || 0));
  player.addLog(`【修改器】太阴玄光 → ${player.taiyinXuanGuang}`, 'system');
}

// ===== V3.5：天下态势关系（原「势力外交」交互已移除，此处仅调试好感） =====
const factionPick = ref(FACTIONS[0]?.id || '');
function addGoodwill() {
  const rt = faction.rtOf(factionPick.value);
  rt.goodwill += 5;
  player.addLog(`【修改器】${factionPick.value} 好感 +5`, 'system');
}
function allGoodwill() {
  for (const f of FACTIONS) faction.rtOf(f.id).goodwill += 20;
  player.addLog('【修改器】全部势力好感 +20', 'system');
}

// ===== 重置 =====
function resetPlayer() {
  const app = (window as any).__APP__;
  app?.showModal?.('⚠ 重置确认', '将清空玩家全部进度（资源/功法/神通/物品），回到开窍前。不可恢复！', [
    { id: 'yes', text: '确认重置' }, { id: 'no', text: '取消' },
  ], (id: string) => {
    if (id !== 'yes') return;
    player.$reset();
    player.addLog('【修改器】玩家已重置', 'system');
    app?.showModal?.('重置完成', '玩家状态已清空，可重新开始。');
  });
}
</script>

<style scoped>
.dev-panel {
  position: fixed; right: 12px; bottom: 64px; z-index: 900;
  width: 340px; max-height: 78vh; overflow-y: auto;
  background: var(--bg); border: 2px solid var(--gold); border-radius: 8px;
  font-size: .8em; box-shadow: 0 4px 16px rgba(0,0,0,.3);
}
.dev-header {
  display: flex; justify-content: space-between; align-items: center;
  padding: 6px 10px; cursor: pointer; background: var(--gold); color: var(--bg);
  font-weight: 700; border-radius: 6px 6px 0 0;
}
.dev-body { padding: 8px 10px; }
.dev-body section { margin-bottom: 10px; border-bottom: 1px dashed var(--border); padding-bottom: 8px; }
.dev-body h4 { margin: 0 0 6px; color: var(--gold); font-size: .95em; }
.dev-grid { display: flex; flex-direction: column; gap: 4px; }
.dev-row { display: flex; gap: 6px; align-items: center; }
.dev-row label { min-width: 34px; color: var(--ink-soft); }
.dev-row input, .dev-row select {
  flex: 1; min-width: 0; background: var(--card); color: var(--ink);
  border: 1px solid var(--border); border-radius: 4px; padding: 3px 6px; font-size: .9em;
}
.dev-body button {
  background: var(--card); color: var(--ink); border: 1px solid var(--border);
  border-radius: 4px; padding: 3px 8px; cursor: pointer; font-size: .85em; white-space: nowrap;
}
.dev-body button:hover { border-color: var(--gold); color: var(--gold); }
.dev-note { color: var(--ink-dim); font-size: .7em; padding: 4px 0; }
</style>
