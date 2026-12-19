<template>
  <div class="scene-view">
    <div v-if="!world.scene" style="color:var(--ink-soft);">场景不存在</div>
    <template v-else>
      <!-- 场景图片 -->
      <div class="scene-image">
        <SceneImage :sceneId="world.currentScene" :subId="world.currentSubScene" :season="time.seasonName" :timeOfDay="time.seasonLight" />
      </div>

      <!-- 主场景 -->
      <div class="scene-card">
        <h2>{{ world.scene.name }}</h2>
        <div class="scene-desc">{{ dynamicDesc }}</div>
        <div v-if="world.scene.daoBonus" style="color:var(--accent2);font-size:.85em;margin:8px 0;">
          修炼加成：{{ world.scene.daoBonus.desc }}
        </div>
        <div v-if="time.breakthroughDay.ok" style="color:var(--gold);font-size:.85em;margin:4px 0;">
          本季为{{ time.breakthroughDay.festival }}，突破吉季（成功率 +{{ time.breakthroughDay.bonus * 100 }}%）！
        </div>
      </div>

      <!-- 子场景 -->
      <div v-if="world.subScene" class="scene-card">
        <h3>{{ world.subScene.name }}</h3>
        <div class="scene-desc">{{ world.subScene.desc }}</div>
        <div class="scene-actions">
          <button v-for="a in world.subScene.actions" :key="a" class="action-btn" @click="doSubAction(a)">{{ a }}</button>
          <button class="action-btn" @click="world.exitSubScene()">返回</button>
        </div>
      </div>

      <!-- 场景动作（V2.2：从数据驱动） -->
      <div v-else class="scene-card">
        <h3>可执行</h3>
        <div class="scene-actions">
          <button class="action-btn primary" @click="doAction('修炼')">🧘 修炼</button>
          <button class="action-btn" @click="doAction('月华灌顶')">🌙 月华灌顶</button>
          <button v-for="act in availableActions" :key="act.id" class="action-btn" @click="doSceneAction(act.id)">
            {{ actionIcon(act.type) }} {{ act.name }}
            <span style="font-size:.7em;color:var(--ink-dim);">-{{ act.apCost }}AP</span>
          </button>
        </div>
        <!-- V3.30：原条件 `!hasGather && !hasCombat` 写错 —— 它会在「声明了采集/战斗但没写动作表」的
             空壳场景里**静默留白**。提示只该判「本场景动作表是否为空」。 -->
        <div v-if="availableActions.length === 0" style="color:var(--ink-dim);font-size:.8em;margin-top:8px;">
          此处暂无可为 —— 你仍可在此「修炼」「月华灌顶」，或往他处去。
        </div>
      </div>

      <!-- 场景NPC（V2.6 修复 + V2.7：子场景可见NPC；妖兽敌卡可点击遭遇战；V2.11：显示道途/功法/仙基/神通） -->
      <div class="scene-card" v-if="visibleNPCs.length">
        <h3>{{ world.currentSubScene ? '此处之人/之物' : '此处之人' }}</h3>
        <div class="npc-list">
          <div v-for="v in visibleNPCs" :key="v.npc.id" class="npc-card" :class="{ enemy: v.isEnemy }" @click="onNPCClick(v.npc.id, v.isEnemy)">
            <div class="npc-name">{{ v.isEnemy ? '⚔ ' : '' }}{{ v.displayName }}</div>
            <div class="npc-role">{{ v.npc.role }} · {{ v.npc.gen }}</div>
            <!-- V3.26（D6 · 1.10）：信息分级——未达等级的字段**整块不渲染**（灰显会泄露"这里有东西"） -->
            <div v-if="sees('realm')" class="npc-realm">{{ v.realmText }}{{ v.npc.daoName ? ' · ' + v.npc.daoName : '' }}</div>
            <div v-else class="npc-realm npc-blur">{{ v.blurRealm }}</div>
            <!-- V2.11 修为详情：功法/仙基/神通（紫府起可见） -->
            <div v-if="sees('gongfa') && v.detail.gongfa" class="npc-detail">功法：《{{ v.detail.gongfa }}》</div>
            <div v-if="sees('xianji') && v.detail.xianji" class="npc-detail gold">仙基：「{{ v.detail.xianji }}」</div>
            <div v-if="sees('shentong') && v.detail.shentong" class="npc-detail">神通：{{ v.detail.shentong }}</div>
            <div v-if="sees('relation')" class="npc-relation">{{ v.isEnemy ? '敌对——点击迎战' : relationLabel(player.getNPCRelation(v.npc.id)) }}</div>
            <div v-if="sees('activity') && v.activity" class="npc-detail">本季活动：{{ v.activity }}</div>
            <div v-if="sees('goal') && v.goal" class="npc-detail">本年度：{{ v.goal }}</div>
            <div v-if="v.npc.relations?.length" class="npc-relations">
              <span v-for="r in v.npc.relations" :key="r.kind + r.target" class="rel-tag">{{ r.kind }}·{{ r.target }}</span>
            </div>
          </div>
        </div>
      </div>
      <div class="scene-card" v-else-if="!world.subScene">
        <div style="color:var(--ink-dim);text-align:center;padding:12px;">此处无人</div>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useWorldStore } from '../stores/world';
// V3.26（D6 · 1.10）：NPC 信息分级（渲染层白名单；默认不可见、显式打开）
import { canSeeField, tierLabelOf, blurRealmText, type NpcField } from '../data/npc_visibility';
import { usePlayerStore } from '../stores/player';
import { useTimeStore } from '../stores/time';
import { realmName, minorName } from '../data/realms';
import { getGongfa } from '../data/gongfa';
import { getShentong } from '../data/shentong';
import { craftableDan, getDanyao } from '../data/danyao';
import { relationName } from '../engine/relationship';
import { cultivate, moonBath } from '../engine/cultivation';
import { executeSceneAction, getAvailableActions } from '../engine/scene_action';
// V3.30：子场景动作按**本场景**动作表解析（getSceneActions 取原始表，不做境界过滤）
import { getSceneActions } from '../data/scene_actions';
import { NPCS, type NPC } from '../data/npcs';
import { getNPCRuntimes, activityOf, goalLabelOf } from '../engine/npc_ai';
import { isNpcActive } from '../data/npc_cards';
import { notifyQuest } from '../engine/quest_hooks';
import { ACTION_TO_SHOP } from '../data/shops';
import SceneImage from './SceneImage.vue';

const world = useWorldStore();
const player = usePlayerStore();
const time = useTimeStore();

const emit = defineEmits<{ (e: 'action', action: any): void }>();

// 动态场景描述（V3.7：昼夜并入季节——春晨/夏日/秋昏/冬夜）
const dynamicDesc = computed(() => {
  if (!world.scene) return '';
  let desc = world.scene.desc;
  if (time.seasonName === '冬') desc += '月色清冷，万籁俱寂。';
  if (time.seasonName === '春') desc += '晨曦微露，薄雾缭绕。';
  if (time.seasonName === '秋') desc += '暮色四合，雁过留声。';
  if (time.seasonName === '春') desc += '春意盎然，万物萌发。';
  if (time.seasonName === '夏') desc += '夏日炎炎，蝉鸣阵阵。';
  return desc;
});

// 场景可用动作（数据驱动）
const availableActions = computed(() => {
  return getAvailableActions(world.currentScene, player.realm);
});

interface NPCView {
  /** V3.26（D6 · 1.10）：未达分级时展示的估测境界文案 */
  blurRealm: string; npc: NPC; displayName: string; realmText: string; isEnemy: boolean; activity?: string; goal?: string; detail: { gongfa: string; xianji: string; shentong: string } }

/**
 * V2.6 BUG修复：原实现读 window.__NPC_RUNTIMES__——该引用在 App 挂载时绑定的是空对象，
 * startGame 后 npcRuntimes.value 被整体替换，window 引用仍指向旧空对象 → 全部NPC被过滤 → "此处无人"。
 * 改为读取 npc_ai 模块级注册表 getNPCRuntimes()（initNPCRuntime 时已同步赋值），
 * 并以时间/日志作为响应式触点驱动重算。
 * V2.7：①子场景亦显示NPC（后山密林houshan是蛇妖的location）；②妖兽敌卡可见可点击（点击=遭遇战）。
 * V2.11：NPC卡显示修为详情（道途·功法·仙基·神通——来自运行时 NPCRuntime）。
 */
// V3.26（D6 · 1.10）：信息分级判据（**渲染层**，不参与任何判定——铁律 17）
/** 当前玩家境界下能否看到某字段 */
function sees(field: NpcField): boolean {
  return canSeeField(player.realm, field);
}
/** 当前可见层级（供卡片角标与提示） */
const tierLabel = computed(() => tierLabelOf(player.realm));

const visibleNPCs = computed<NPCView[]>(() => {
  void time.year; void time.season; void player.log.length;  // 响应式触点：季度/年度推进、事件后刷新在场NPC
  // 子场景模式：只显示该子场景的NPC（含妖兽）；主场景模式：显示主场景NPC（含妖兽）
  const filterLoc = world.currentSubScene ? [world.currentSubScene] : [world.currentScene];
  const runtimes = getNPCRuntimes();
  const list = NPCS.filter(n => {
    const r = runtimes?.[n.id];
    const loc = r ? r.location : n.location;
    // V3.11（NPC-09）：入局窗口过滤——appearWindow 未到者（第1年的司元白、40年前的杨判）不得站在眼前
    return filterLoc.includes(loc) && (r ? r.alive : true) && isNpcActive(n.id, time.year);
  });
  return list.map(n => {
    const r = runtimes?.[n.id];
    const realm = r ? r.realm : n.realm;
    const minor = r ? r.minor : n.minor;
    const mn = minorName(realm, minor);
    // V2.11 修为详情（筑基以上有仙基/紫府后有神通）
    const gf = r?.gongfa ? getGongfa(r.gongfa) : undefined;
    const detail = {
      gongfa: gf?.name || '',
      xianji: r?.xianji || '',
      shentong: (r?.shentong || [])
        .map(id => getShentong(id)?.name)
        .filter(Boolean)
        .join('、') || '',
    };
    return {
      npc: n,
      displayName: r?.daoHao ? `${r.daoHao}真人（${n.name}）` : n.name,
      realmText: `${realmName(realm)}${mn ? ' · ' + mn : ''}`,
      activity: activityOf(n, time.season),
      goal: goalLabelOf(n.id),
      isEnemy: n.stance === 'enemy' || n.gen === '妖兽',
      // V3.26（D6）：看不到精确境界时给"估测"而非数值（低境看高境 = 看不真切）
      blurRealm: blurRealmText(realm, player.realm),
      detail,
    };
  });
});

function relationLabel(v: number): string {
  return '好感：' + relationName(v) + ` (${v})`;
}

function actionIcon(type: string): string {
  const icons: Record<string, string> = { gather: '🌿', hunt: '⚔️', explore: '🔍', fish: '🎣', collect: '✨' };
  return icons[type] || '▫️';
}

function onNPCClick(npcId: string, isEnemy = false) {
  if (isEnemy) {
    // V2.7：妖兽/敌对NPC点击=遭遇战（任务「击退蛇蟒」的入口）
    emit('action', { type: 'combat', data: { enemyId: npcId } });
    return;
  }
  emit('action', { type: 'open_dialogue', data: { npcId } });
}

/** 子场景动作 → 场景动作ID（采集/钓鱼/采药/狩猎/探索类直接复用场景动作引擎） */
const SUB_TO_SCENE_ACTION: Record<string, string> = {
  '采集': 'gather_lake',
  '钓鱼': 'fish_lake',
  '采药': 'gather_backhill',
  '狩猎': 'hunt_backhill',
  '探索': 'explore_reed',
  '隐匿': 'explore_reed',
  '追踪': 'explore_reed',
  '发现路径': 'explore_reed',
  '侦察': 'explore_luoxia',
  '潜入': 'explore_luoxia',
  // V3.17（T7）补齐入口：在此之前「参悟升阳府」只存在于数据里、**没有任何 UI 入口**（配而不用）。
  // 动作 id 同名（canzi_wu），由各灵地场景各自定义并带 `dao` 本道限定。
  '参悟升阳府': 'canzi_wu',
  // V3.19（T10）：祀妖献祭（仙功产出）
  '祀妖': 'si_yao',
};

/**
 * 子场景动作解析（V3.30 · 三段式）
 *
 * 【修的是什么】此前只有第 ② 步：全局「动作文案 → 动作 id」映射，且执行前会 `exitSubScene()`。
 * 于是**在 A 场景的子场景点「采集」，执行的是本宅的 `gather_lake`**——而该场景根本没有这个动作，
 * `executeSceneAction` 只能返回「动作不存在」。审计段 12 复现了 4 处。
 *
 * ①②③ 顺序不可颠倒：
 *   ① 本场景动作表里**同名**（按 `name`）的动作 —— 本轮新增的能力，最精确
 *   ② 回落全局映射，但**必须该 id 在本场景动作表里真的存在**才认（否则就是上面那个 bug）
 *   ③ 都命中不到 ⇒ 交给调用方给可读提示；**不得消耗 AP、不得退出子场景**
 *
 * ⚠ 「参悟升阳府 / 祀妖」等跨场景映射依赖第 ② 步：它们在**每个**灵地/祭坛场景各自定义了同名 id，
 *   所以"必须在本场景存在"这一条不会误伤它们（这条断言正是防止"打到别的场景去"）。
 */
function resolveSubAction(action: string): string | null {
  const local = getSceneActions(world.currentScene);
  const byName = local.find(a => a.name === action);
  if (byName) return byName.id;
  const mapped = SUB_TO_SCENE_ACTION[action];
  if (mapped && local.some(a => a.id === mapped)) return mapped;
  return null;
}

// 子场景动作（V2.6：全量接线——任务/商店/修镜/请法/拜师等接入实际业务逻辑）
function doSubAction(action: string) {
  // 1) 任务类 → 任务面板
  if (['领取任务', '领取宗门任务', '核心任务', '宗门决策'].includes(action)) {
    emit('action', { type: 'goto_page', data: { page: 'quest' } });
    return;
  }
  // 2) 商店/兑换类 → 商店弹窗
  const shopId = ACTION_TO_SHOP[action];
  if (shopId) {
    emit('action', { type: 'open_shop', data: { shopId, tab: action === '出售' ? 'sell' : 'buy' } });
    return;
  }
  // 3) 场景动作复用（采集/钓鱼/采药/狩猎/探索/侦察）—— 按场景解析，见 resolveSubAction
  const sceneActionId = resolveSubAction(action);
  if (sceneActionId) {
    world.exitSubScene();
    doSceneAction(sceneActionId);
    return;
  }
  // 3b) 属于「场景动作」类文案、但本场景确实没有该动作 ⇒ 明确告知，不静默、不误执行他处动作
  if (SUB_TO_SCENE_ACTION[action]) {
    emit('action', {
      type: 'show_message',
      data: { title: action, message: `此处不宜「${action}」——换个地方试试。` },
    });
    return;
  }
  // 4) 专项业务
  switch (action) {
    case '请法': {
      notifyQuest('interact_mirror', 'xuanjian');
      player.gainYuehua(3);
      emit('action', { type: 'show_message', data: { title: '请法', message: '你于祠堂密室向玄鉴虔诚请法。镜面微光流转，月华+3。\n（玄鉴注视着你。）' } });
      break;
    }
    case '修复裂痕': {
      if (player.mirrorFrags > 0) {
        if (player.restoreMirrorCrack()) {
          notifyQuest('mirror_restore');
          emit('action', { type: 'show_message', data: { title: '修复裂痕', message: `仙鉴碎片没入镜面，一道裂痕缓缓弥合。已修复 ${player.mirrorCracks}/7 道。` } });
        }
      } else {
        emit('action', { type: 'show_message', data: { title: '修复裂痕', message: '修复玄鉴裂痕需要仙鉴碎片（大黎山深处/落霞山禁区探索可得）。' } });
      }
      break;
    }
    case '凝聚符种': {
      emit('action', { type: 'show_message', data: { title: '凝聚符种', message: player.zhong ? '你丹田中玄珠符种温润如初——你已是受种之人。' : '玄鉴微光凝聚，似在考量你的根骨……（符种凝聚：李家血脉限定）' } });
      break;
    }
    case '拜师入门': case '拜师': {
      notifyQuest('join_sect', 'xiuyue_zong');
      emit('action', { type: 'show_message', data: { title: '拜师', message: player.faction === 'qingchi' ? '你已是青池宗弟子，青穗峰上自有你的蒲团。' : '守家线弟子亦可于青池宗挂单问学，司元白峰主点头致意。' } });
      break;
    }
    case '请教师尊': {
      emit('action', { type: 'open_dialogue', data: { npcId: 'si_yuanbai' } });
      break;
    }
    // V3.18（T4 补全）：衡祝道「道主殿」的拜见道主此前**只有动作标签、没有可拜见的人**（配而不用）。
    // 现已补 `tai_zhu`（太祝真君）实体，此处把它接上。
    case '拜见道主': {
      emit('action', { type: 'open_dialogue', data: { npcId: 'tai_zhu' } });
      break;
    }
    // ===== V3.20 复查补齐：场景里声明过、但此前从未实现的「点了没反应」的动作 =====
    // 复查时由门禁 [16] 反向断言抓出（拜见岛主/掌门/剑主/掌教/族长/族老、祭祖、观剑、听经、求法、打听）。
    // 「拜见X」统一走通用分支：取本场景中境界最高的**非敌对** NPC 进行对话——各门各派拜见对象不同，
    //   但语义一致，故不再为每处各写一份（新增门派场景时自动可用）。
    // V3.22（P0-③）：彩蛋「白鸟鉴中立」的唯一触发源——此前 `speak` 动作无任何写入者，
    //   接取了 e_bainiao 也永远卡在第二步。按彩蛋设定，须**月圆之夜**说出那六个字。
    case '对玄鉴说话': {
      if (time.isFullMoon) {
        notifyQuest('speak', 'xuanjian:bainiao');
        emit('action', {
          type: 'show_message',
          data: {
            title: '对玄鉴说话',
            message: '你对着那面青灰铜镜，低声说出六个字：\n\n「白鸟鉴中立。」\n\n镜面涟漪荡开，一行行古铭文自水底浮起，又在你眼前停住。',
          },
        });
      } else {
        emit('action', {
          type: 'show_message',
          data: { title: '对玄鉴说话', message: '你对着铜镜说了几句。它没有回应——像所有沉在水底的旧物一样安静。（似乎须待月圆之夜——冬）' },
        });
      }
      break;
    }
    case '祭祖': {      player.gainYuehua(2);
      notifyQuest('mirror_restore');
      emit('action', {
        type: 'show_message',
        data: { title: '祭祖', message: '你在祠堂前焚香叩首，把这一年的生死一一说与列祖。\n月华 +2。' },
      });
      break;
    }
    case '观剑': {
      player.gainXw(3);
      emit('action', {
        type: 'show_message',
        data: { title: '观剑', message: '你立于剑碑之前半日，看那道旧痕里的剑意起落。\n修为 +3。' },
      });
      break;
    }
    case '听经': {
      player.gainXw(2);
      emit('action', {
        type: 'show_message',
        data: { title: '听经', message: '你随众听了一场经文，虽不甚解，心神倒静了几分。\n修为 +2。' },
      });
      break;
    }
    case '求法': case '打听': {
      emit('action', {
        type: 'show_message',
        data: {
          title: action,
          message: action === '求法'
            ? '你向前辈请教修行之法：修行不看急，先看路——道途不合，走得越快越远。'
            : '你闲坐半日，听来几桩闲话：渌水有「天下覆」之损，金羽宗与衡祝道素来不合，落霞山那边近来不安生。',
        },
      });
      break;
    }
    case '修炼': case '加速修炼': {
      doAction('修炼');
      break;
    }
    case '月华灌顶': {
      doAction('月华灌顶');
      break;
    }
    case '切磋': case '排位赛': {
      player.gainXw(2);
      emit('action', { type: 'show_message', data: { title: action, message: '你与同门切磋一番，互有印证。修为+2。' } });
      break;
    }
    case '休息': {
      // V3.7：昼夜不再推进——歇息改为「以灵石换行动力」（行动力按季恢复，此为小额补充）
      if (!player.spendLingshi(5)) {
        emit('action', { type: 'show_message', data: { title: '休息', message: '囊中羞涩，店家不肯赊账（需 5 灵石）。' } });
        break;
      }
      player.recoverAp(1);
      emit('action', { type: 'show_message', data: { title: '休息', message: `你在客栈打尖歇脚（灵石 −5），行动力 +1（当前 ${player.ap}/${player.maxAp}）。` } });
      break;
    }
    case '听闻传闻': case '结交': {
      player.adjustNPCRelation('xue_zhanggui', 1);
      emit('action', { type: 'show_message', data: { title: action, message: '客栈中三教九流闲谈：听说大黎山深处有仙人斗法的遗迹，落霞山方向近来霞光有异……' } });
      break;
    }
    case '了解朝廷动向': case '魏朝情报': {
      emit('action', { type: 'show_message', data: { title: action, message: '县衙榜文：魏朝敕令祭祀明阳灵位，越国修士各怀心思。北方镗金门与青池宗摩擦渐起。' } });
      break;
    }
    case '研读': {
      emit('action', { type: 'show_message', data: { title: '研读', message: '藏经阁典籍浩如烟海——请回到主场景使用「藏经阁研读」动作（2AP），或于「解锁术法」中兑换功法。' } });
      break;
    }
    case '使用丹炉': case '炼丹': {
      openLianDan();
      break;
    }
    case '决战': {
      // V3.0：虹霞宫决战——落霞仙人（最终宿敌，q6_1 目标）
      if (player.realm < 11) {
        emit('action', { type: 'show_message', data: { title: '决战', message: '落霞仙人乃道胎级宿敌，道胎证道之前前往无异于送死。（需仙人境界）' } });
      } else {
        emit('action', { type: 'combat', data: { enemyId: 'luoxia_xianren' } });
      }
      break;
    }
    case '偶遇': case '触发阵法': case '破阵': case '被困':
    case '炼器': case '修复法器':
    case '修理凡器': case '定制兵器': case '访客登记': case '交流':
    default: {
      // V3.20 复查补齐：「拜见X」（岛主/掌门/剑主/掌教/族长/族老…）统一走通用分支——
      //   取本场景内境界最高的非敌对 NPC 直接对话；此处无人则明确告知（不静默、不假"待开放"）。
      if (action.startsWith('拜见')) {
        const here = visibleNPCs.value.filter(v => !v.isEnemy)
          .sort((a, b) => (b.npc.realm - a.npc.realm));
        if (here.length) {
          emit('action', { type: 'open_dialogue', data: { npcId: here[0].npc.id } });
        } else {
          emit('action', {
            type: 'show_message',
            data: { title: action, message: '此处并无你要拜见的人——他或许下山去了，或许本就不在此间。' },
          });
        }
        break;
      }
      emit('action', { type: 'show_message', data: { title: action, message: `「${action}」尚待后续版本开放。` } });
      break;
    }
  }
}

// ===== V3.0 炼丹（丹鼎阁·使用丹炉；原著口径：灵石成本+耗时月+成功率） =====
function openLianDan() {
  const app = (window as any).__APP__;
  const recipes = craftableDan();
  if (!recipes.length) {
    emit('action', { type: 'show_message', data: { title: '丹炉', message: '暂无可炼丹方。' } });
    return;
  }
  const options = recipes.map(d => ({
    id: d.id,
    text: `${d.name}（${d.craft.cost}灵·${d.craft.months}月·${d.craft.rate}%）`,
  }));
  app?.showModal?.('丹炉·择方', `可炼丹方 ${recipes.length} 种（境界不足者不可炼）：\n${recipes.map(d => `· ${d.name}：${d.craft.cost}灵石 / ${d.craft.months}月 / 成功率${d.craft.rate}%`).join('\n')}`, options, (danId: string) => {
    if (danId === 'cancel') return;
    craftDan(danId);
  });
}

function craftDan(danId: string) {
  const app = (window as any).__APP__;
  const d = getDanyao(danId);
  if (!d || !d.craftable) return;
  if (player.realm < d.realm) {
    app?.showModal?.('丹炉', `境界不足：${d.name}需${realmName(d.realm)}修为方可炼制。`);
    return;
  }
  if (player.lingshi < d.craft.cost) {
    app?.showModal?.('丹炉', `灵石不足（需 ${d.craft.cost}，当前 ${player.lingshi}）。`);
    return;
  }
  // 确认
  app?.showModal?.('丹炉·炼制', `以 ${d.craft.cost} 灵石为资，闭炉 ${d.craft.months} 月炼制【${d.name}】（成功率${d.craft.rate}%）？`, [
    { id: 'go', text: '开炉' },
    { id: 'cancel', text: '作罢' },
  ], (choice: string) => {
    if (choice !== 'go') return;
    // 扣灵石+耗时
    if (!player.spendLingshi(d.craft.cost)) return;  // V3.4：统一支出入口（T-003）
    player.spendAp(2);
    for (let i = 0; i < d.craft.months; i++) time.advanceMonth({ silent: true });
    player.addLog(`开炉炼制【${d.name}】（-${d.craft.cost}灵石，耗时${d.craft.months}月）`, 'event');
    // 成率掷骰
    if (Math.random() * 100 < d.craft.rate) {
      player.addItem(d.id, 1);
      player.addLog(`丹成！得【${d.name}】×1`, 'event');
      app?.showModal?.('丹成', `炉火纯青，丹香四溢——\n得【${d.name}】×1（${d.effect?.desc ?? d.desc}）`);
    } else {
      player.addLog(`炉毁……【${d.name}】炼制失败`, 'event');
      app?.showModal?.('炉毁', `炉火失序，一炉丹材尽成灰烬。\n（${d.name}炼制失败，损失${d.craft.cost}灵石）`);
    }
  });
}

// 场景动作（V2.2新系统）
function doSceneAction(actionId: string) {
  const result = executeSceneAction(world.currentScene, actionId);
  const rewardText = result.rewards.map(r => r.desc).join('\n');
  const fullMessage = result.message + (rewardText ? '\n' + rewardText : '');

  if (result.combatTriggered && result.enemyId) {
    emit('action', { type: 'show_message', data: { title: result.actionName, message: fullMessage } });
    // 延迟触发战斗
    setTimeout(() => {
      emit('action', { type: 'combat', data: { enemyId: result.enemyId } });
    }, 1000);
  } else {
    emit('action', { type: 'show_message', data: { title: result.actionName, message: fullMessage } });
  }
}

// 基础动作
function doAction(action: string) {
  switch (action) {
    case '修炼':
      if (player.realm === 0) {
        player.openLingQiao(true);
        emit('action', { type: 'show_message', data: { title: '灵窍开启', message: '玄珠符种降入丹田，你现为 胎息·玄景，习得《接引法》《金光术》。' } });
        break;
      }
      const r = cultivate();
      if (r.xw > 0) {
        emit('action', { type: 'show_message', data: {
          title: '修炼完成',
          message: `修为 +${r.xw}，道行 +${r.daoxing}${r.breakthrough ? '\n突破成功！' : ''}`,
        }});
      } else {
        emit('action', { type: 'show_message', data: { title: '提示', message: '行动力不足' } });
      }
      break;
    case '月华灌顶':
      const r2 = moonBath();
      if (r2.speed > 0) {
        emit('action', { type: 'show_message', data: {
          title: '月华灌顶',
          message: `修为 +${r2.speed}（消耗月华${r2.cost}）`,
        }});
      } else {
        emit('action', { type: 'show_message', data: { title: '提示', message: '月华不足（需10）或行动力不足' } });
      }
      break;
  }
}
</script>
