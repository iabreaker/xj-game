<template>
  <div class="cult-panel">
    <h2>🧘 修炼</h2>

    <!-- V3.25（1.5 · C2）：加成台——六类加成一处置清 + 身有余数四栏（修为/境界/寿元/伤势） -->
    <BuffPanel />

    <div class="scene-card">
      <h3>境界信息</h3>
      <div style="margin:8px 0;">
        <span style="color:var(--accent);font-weight:700;">{{ player.realmDisplay }}</span>
      </div>
      <div v-if="hasTitle" style="font-size:.9em;color:var(--gold);margin:4px 0;">道号：{{ player.titleDisplay }}</div>
      <!-- V2.7 境界信息优化：功法-仙基-道统一条线 -->
      <div v-if="currentGongfa" style="font-size:.85em;color:var(--ink-soft);margin:4px 0;">
        主修功法：<span style="color:var(--accent);">《{{ currentGongfa.name }}》</span>（{{ currentGongfa.gradeName }} · {{ currentGongfa.daoCn }}道 · {{ currentGongfa.part }}）
      </div>
      <div v-if="player.xianji" style="font-size:.85em;color:var(--gold);margin:4px 0;">
        仙基：<span style="color:var(--gold);font-weight:700;">「{{ player.xianji }}」</span>（{{ daoCnOf(player.dao) }}道统，紫府时化为第一道神通）
      </div>
      <div v-if="player.caiqi" style="font-size:.8em;color:var(--accent2);margin:2px 0;">已采气定基（{{ daoCnOf(player.dao) }}之气）</div>
      <div v-if="player.mingshu" style="font-size:.85em;color:var(--ink-soft);margin:2px 0;">命数：{{ mingshuName }}（{{ daoCnOf(player.mingshuDao) }}道）</div>
      <div v-if="player.realm === 9 || player.shentong.length > 0" style="font-size:.85em;color:var(--accent2);margin:4px 0;">
        神通搜集：已修成 {{ player.shentong.length }}/5<template v-if="player.realm === 9"> · 已证 {{ player.minor }} 道</template>
      </div>
      <div v-if="player.realm === 9 && player.shentong.length < 5" style="font-size:.8em;color:var(--ink-dim);margin:2px 0;">渠道：{{ shentongSourceHint }}</div>
      <div style="font-size:.85em;color:var(--ink-soft);margin:4px 0;">寿元：{{ player.age }}/{{ player.realmInfo.life === Infinity ? '∞' : player.realmInfo.life }}岁</div>
      <div style="font-size:.85em;color:var(--ink-soft);">道行：{{ player.daoxing }}</div>
      <div style="font-size:.85em;color:var(--ink-soft);">道途：{{ player.daoPath === 'zijin' ? '紫金道（正统仙修）' : '服气养性道（长寿慢修）' }}</div>
      <div style="font-size:.85em;color:var(--ink-soft);">白毫：{{ talentName }}</div>
      <div style="font-size:.85em;color:var(--ink-soft);">道慧：{{ daohuiName }}</div>
    </div>

    <!-- V2.7 功法图鉴：查看功法/改换主修 -->
    <div class="scene-card">
      <h3>功法（{{ player.gongfaLearned.length }}部）</h3>
      <div v-if="player.gongfaLearned.length && !currentGongfa" class="quest-desc">尚未指定主修，请点选下方已学功法。旧档请核对原先道统。</div>
      <div v-if="!player.gongfaLearned.length" style="color:var(--ink-dim);font-size:.85em;">尚未修习功法。李家四部养轮功法于开窍时传授。</div>
      <div v-else class="gongfa-list">
        <div v-for="gid in player.gongfaLearned" :key="gid" class="gongfa-item" :class="{ active: player.gongfa === gid }" @click="equipGongfa(gid)">
          <div class="gongfa-head">
            <span class="gongfa-name">《{{ gfOf(gid)?.name }}》</span>
            <span class="gongfa-tags">{{ gfOf(gid)?.gradeName }} · {{ gfOf(gid)?.daoCn }}道 · {{ gfOf(gid)?.part }}</span>
            <span v-if="player.gongfa === gid" class="gongfa-cur">主修</span>
          </div>
          <div class="gongfa-desc">{{ gfOf(gid)?.desc }}</div>
        </div>
      </div>
      <div style="font-size:.78em;color:var(--ink-dim);margin-top:6px;">功法获取：族库兑换 / 传功殿·藏经阁 / 坊市寻购。筑基后道统锁定，只可改修同道功法。</div>
    </div>

    <div class="scene-card">
      <h3>修为进度</h3>
      <div style="font-size:.85em;color:var(--ink-soft);margin:4px 0;">
        {{ player.xw }} / {{ player.nextGate === Infinity ? '∞' : player.nextGate }}
      </div>
      <div class="cult-bar">
        <div class="cult-fill" :style="{width: cultPct}"></div>
      </div>
      <div style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap;">
        <button class="action-btn primary" @click="doCultivate">🧘 修炼（1 行动力）</button>
        <button class="action-btn" @click="doMoonBath">🌙 月华灌顶（10月华 + 1 行动力）</button>
      </div>
      <!-- V3.22（A1-2）：小境突破改为**自动**（用户意见 1.11）——手动按钮与 doBreakMinor 已删除。
           小境由 player.tryMinorBreak() 在修为增长时自动推进（含推演期），故此处只需状态说明。 -->
      <div v-if="player.canBreakthroughMinor" style="margin-top:12px;font-size:.85em;color:var(--accent2);">
        {{ player.realm === 9 ? '第' + (player.minor + 1) + '道神通已具，下次修炼即自动证入。' : '修为已足，下次修炼即自动突破小境。' }}
      </div>

      <!-- V2.7 功法突破闭环：胎息→练气（采气定基→闭关） -->
      <div v-if="player.canBreakthroughMajor && player.realm === 1" style="margin-top:12px;background:var(--panel);border:1px solid var(--border);border-radius:8px;padding:12px;">
        <div style="color:var(--gold);font-weight:700;margin-bottom:6px;">破入练气 · 胎息六轮圆满</div>
        <div style="font-size:.85em;line-height:1.8;">
          <div :style="{color: currentGongfa && !currentGongfa.taixiOnly ? 'var(--accent2)' : 'var(--ink-dim)'}">
            {{ currentGongfa && !currentGongfa.taixiOnly ? '✓' : '✗' }} 主修功法非仅止胎息{{ currentGongfa ? `（现修《${currentGongfa.name}》${currentGongfa.taixiOnly ? '·仅止胎息' : ''}）` : '（未修功法）' }}
          </div>
          <div :style="{color: player.caiqi ? 'var(--accent2)' : 'var(--ink-dim)'}">{{ player.caiqi ? '✓ 已采气定基' : '✗ 未采气——须采本道之气定修炼之基（耗灵石，两年功成）' }}</div>
        </div>
        <div style="margin-top:8px;display:flex;gap:6px;flex-wrap:wrap;">
          <template v-if="!player.caiqi">
            <span v-if="caiqiPlanOf(player)">{{ caiqiPlanOf(player)?.text }}</span>
            <span v-if="caiqiHint">{{ caiqiHint }}</span>
            <button v-if="caiqiStep(player)" class="action-btn" @click="openQuest">选择采气地点</button>
            <button class="action-btn primary" :disabled="!!caiqiHint" @click="doCaiqiChain">
              采气定基 → 闭关破入练气（{{ caiqiCostNow }}灵石 · 余{{ caiqiYears + 1 }}年）
            </button>
          </template>
          <button v-else class="action-btn primary" @click="doBiguanLianqi">{{ lianqiYears ? '闭关破入练气（1年）' : '结算练气突破' }}</button>
        </div>
      </div>

      <!-- V2.7 功法突破闭环：练气→筑基（服遂元丹→闭关铸仙基）；V3.4 前置检查清单 -->
      <div v-else-if="player.canBreakthroughMajor && player.realm === 7" style="margin-top:12px;background:var(--panel);border:1px solid var(--border);border-radius:8px;padding:12px;">
        <div style="color:var(--gold);font-weight:700;margin-bottom:6px;">六轮兵解铸仙基 · 练气九层圆满</div>
        <div style="font-size:.85em;line-height:1.8;">
          <div style="color:var(--accent2);">✓ 修为：练气九层圆满（已达成）</div>
          <div :style="{color: hasZhujiGongfa ? 'var(--accent2)' : 'var(--ink-dim)'}">{{ hasZhujiGongfa ? '✓' : '✗' }} 主修筑基篇功法{{ hasZhujiGongfa ? `（修《${currentGongfa?.name}》→仙基「${currentGongfa?.target}」）` : '（如《江河一气诀》→仙基「浩瀚海」）' }}</div>
          <div v-if="!hasZhujiGongfa" style="font-size:.8em;color:var(--ink-dim);padding-left:16px;">获取渠道：{{ zhujiGongfaHint }}。改修请在下方「功法」图鉴中点击对应功法。</div>
          <div :style="{color: player.suiyuanUsed ? 'var(--accent2)' : 'var(--ink-dim)'}">{{ player.suiyuanUsed ? '✓ 已服遂元丹' : '✗ 未服遂元丹（坊市/丹鼎阁求购，200灵石）' }}</div>
        </div>
        <div style="margin-top:8px;display:flex;gap:6px;flex-wrap:wrap;">
          <button class="action-btn" :disabled="!!player.suiyuanUsed" @click="doFuSuiyuan">服遂元丹</button>
          <button class="action-btn primary" :disabled="!zhujiReady" @click="doBiguanZhuji">{{ zhujiPlanOf(player)?.text || '闭关铸仙基' }}（余{{ zhujiYears }}年）</button>
        </div>
        <div style="font-size:.75em;color:var(--red);margin-top:6px;">⚠ 铸基失败有身陨之险（30%），遂元丹已化。</div>
      </div>

      <!-- V2.7 功法突破闭环：筑基→紫府（备引→推举→勘破→度过幻想，10-15年闭关） -->
      <div v-else-if="player.canBreakthroughMajor && player.realm === 8" style="margin-top:12px;background:var(--panel);border:1px solid var(--border);border-radius:8px;padding:12px;">
        <div style="color:var(--gold);font-weight:700;margin-bottom:6px;">证神通入紫府 · 筑基巅峰（三关）</div>
        <div style="font-size:.85em;line-height:1.8;">
          <div :style="{color: player.zifuLingwu ? 'var(--accent2)' : 'var(--ink-dim)'}">{{ player.zifuLingwu ? '✓' : '✗' }} 以灵物/宝丹为引（金篾果/高阶灵药）</div>
          <div :style="{color: player.tuiju ? 'var(--accent2)' : 'var(--ink-dim)'}">{{ player.tuiju ? '✓' : '✗' }} 推举仙基（丹药唯一生效处：基础70%+每枚破境丹7%）</div>
          <div :style="{color: player.kanpo ? 'var(--accent2)' : 'var(--ink-dim)'}">{{ player.kanpo ? '✓' : '✗' }} 勘破蒙昧（丹药无用{{ player.zhong ? '；符种在身必过' : '，只看天赋' }}）</div>
          <div :style="{color: currentGongfa && currentGongfa.tier >= 4 ? 'var(--accent2)' : 'var(--ink-dim)'}">
            {{ currentGongfa && currentGongfa.tier >= 4 ? '✓' : '✗' }} 度过幻想看功法品级（{{ currentGongfa ? `${currentGongfa.gradeName}→${Math.round((0.30 + (currentGongfa.tier - 4) * 0.10) * 100)}%` : '四品以上方可' }}；四品以下无缘紫府）
          </div>
        </div>
        <div style="margin-top:8px;display:flex;gap:6px;flex-wrap:wrap;">
          <button class="action-btn" :disabled="!!player.zifuLingwu" @click="doZifuLingwu">备紫府引</button>
          <!-- V3.22（A5-2）：三关合并为一次确认（旧流程三个按钮三次弹窗 = 最显眼的"操作税"）。
               道号在链路**开头**问；失败逐项如实告知，不解散信息。 -->
          <button class="action-btn primary" :disabled="!player.zifuLingwu || !!player.kanpo" @click="doZhujiChain">
            三关连行（推举 → 勘破 → 度过幻想）
          </button>
        </div>
        <div v-if="player.tuiju && !player.kanpo" style="font-size:.78em;color:var(--ink-dim);margin-top:4px;">推举已成，余下两关。</div>
        <div v-if="player.kanpo" style="font-size:.78em;color:var(--ink-dim);margin-top:4px;">前两关已成，可单独行「度过幻想」。</div>
        <div style="margin-top:6px;display:flex;gap:6px;flex-wrap:wrap;">
          <button v-if="player.tuiju && !player.kanpo" class="action-btn" @click="doKanPo">只行「勘破蒙昧」</button>
          <button v-if="player.kanpo" class="action-btn" @click="doDuGuo">只行「度过幻想」（闭关10~15年）</button>
        </div>
        <div v-if="player.xianji" style="font-size:.8em;color:var(--gold);margin-top:6px;">仙基「{{ player.xianji }}」化为第一道神通，余下四道可续修。</div>
        <!-- V3.17（T7）：参紫仙槛（原著：三道神通后升阳府趋稳，第四道尤为难炼，卡百年寻常） -->
        <div v-if="canzi.active" style="margin-top:8px;background:var(--panel);border:1px solid var(--border);border-radius:8px;padding:8px 10px;font-size:.85em;line-height:1.7;">
          <div style="color:var(--gold);font-weight:700;">参紫仙槛 · 破槛 {{ canzi.ease }}/3</div>
          <div style="color:var(--ink-dim);">升阳府趋稳，证道艰难——修炼效率 {{ canzi.pct }}%（每层破槛 +20%，至 95%）。</div>
          <div style="color:var(--ink-dim);font-size:.92em;">破槛门路：本道灵地「参悟升阳府」／坊市「破槛丹」（灵石 120）。</div>
        </div>
      </div>

      <!-- V2.4 求金证道（总纲§7.2）：紫府→金丹，求金不成即死 -->
      <div v-if="player.canBreakthroughMajor && player.realm === 9" style="margin-top:12px;background:var(--panel);border:1px solid var(--border);border-radius:8px;padding:12px;">
        <div style="color:var(--gold);font-weight:700;margin-bottom:6px;">求金证道 · 条件清单</div>
        <div style="font-size:.85em;line-height:1.8;">
          <div :style="{color: player.minor >= 4 ? 'var(--accent2)' : 'var(--ink-dim)'}">{{ player.minor >= 4 ? '✓' : '✗' }} 五道神通圆满（{{ player.minor + 1 }}/5）</div>
          <div :style="{color: player.yuehua >= 40 ? 'var(--accent2)' : 'var(--ink-dim)'}">{{ player.yuehua >= 40 ? '✓' : '✗' }} 月华 40（当前 {{ player.yuehua }}）</div>
          <div :style="{color: player.lingshi >= 70 ? 'var(--accent2)' : 'var(--ink-dim)'}">{{ player.lingshi >= 70 ? '✓' : '✗' }} 灵石 70（当前 {{ player.lingshi }}）</div>
          <div :style="{color: qixiangOk ? 'var(--accent2)' : 'var(--ink-dim)'}">{{ qixiangOk ? '✓' : '✗' }} 道途气象（{{ qixiangText }}）</div>
          <!-- V3.20（T9）：地利——选址的意象是否与本道相合（原著「玉庭山有松有雪，意象甚合」） -->
          <div :style="{color: dili.bonus > 0 ? 'var(--accent2)' : 'var(--ink-dim)'}">
            {{ dili.bonus > 0 ? '✓' : '○' }} {{ player.diliLabel() }}
            <span style="font-size:.85em;">（本道偏好意象：{{ daoImagery.join('、') || '—' }}）</span>
          </div>
          <!-- V3.32（批次1）：求金成算预览——总成算与五项修正的只读分解（公式唯一来源 player.qiuJinRatePreview） -->
          <div style="color:var(--ink-dim);font-size:.92em;">
            成算预览：<b style="color:var(--gold);">{{ qiuJinPreview.total }}</b>
            （基线 {{ qiuJinPreview.base }} ＋席位 {{ qiuJinPreview.seat }} ＋求金法 {{ qiuJinPreview.method }} ＋果主允诺 {{ qiuJinPreview.pact }} ＋道势 {{ qiuJinPreview.vitality }} ＋地利 {{ qiuJinPreview.dili }}）
          </div>
          <!-- V3.17（T2）：五门位序结构——决定登正位/余位/闰位；无门则求金必反噬 -->
          <div :style="{color: qiuJinStructOk ? 'var(--accent2)' : 'var(--danger,#a33)'}">{{ qiuJinStructOk ? '✓' : '✗' }} 五门位序：{{ qiuJinStructText }}</div>
          <!-- V3.19（T5）：知识迷雾——借闰关系未探明时，结构预判降级（不谎称确定） -->
          <div v-if="qiuJinFoggy" style="color:var(--gold);">？ 结构疑似闰位，但所借外道的关系你并无凭据——未经证实</div>
          <!-- V3.18（T4）：席位现状（世界记忆）——正位被占则只能求余/闰 -->
          <div :style="{color:'var(--ink-dim)'}">天下席次：{{ seatSummary }}</div>
          <!-- V3.18（T3）：求金法——未鉴别时成功率按半值计（红字警示，但不禁用「赌一把」） -->
          <div v-if="qiuJinMethodInfo" :style="{color: qiuJinMethodInfo.identified ? 'var(--ink-dim)' : 'var(--danger,#a33)'}">
            求金法：{{ qiuJinMethodInfo.name }}（{{ qiuJinMethodInfo.source }}）{{ qiuJinMethodInfo.identified ? `· ${qiuJinMethodInfo.auth} · 匹配 ${qiuJinMethodInfo.fit}%` : '· 未鉴别（成功率按半值计）' }}
          </div>
          <div v-else style="color:var(--danger,#a33)">求金法：无——裸求金，无匹配度加成（坊市可寻购，或自行推撰）</div>
          <!-- V3.18（T3）：自撰求金法（此前只有实现没有入口 —— 本次补齐） -->
          <div style="margin-top:6px;">
            <button class="action-btn" :disabled="!canSelfWrite" @click="doSelfWrite">
              自撰求金法<span style="font-size:.75em;color:var(--ink-dim);">（须道行 ≥2000 · 道慧 ≥3）</span>
            </button>
          </div>
          <!-- V3.19（T6）：果位交涉（此前只有实现没有入口 —— 本次补齐；压制事件的上游） -->
          <div v-if="seatHolderInfo" style="margin-top:8px;background:var(--panel);border:1px solid var(--border);border-radius:8px;padding:8px 10px;font-size:.85em;line-height:1.7;">
            <div style="color:var(--gold);font-weight:700;">果位交涉 · 本道正位有主：{{ seatHolderInfo.name }}</div>
            <div v-if="!seatHolderInfo.reachable" style="color:var(--ink-dim);">此人远在他方，音信难通——无从交涉。</div>
            <template v-else>
              <div style="color:var(--ink-dim);">与你的交情：{{ seatHolderInfo.rel }}{{ seatHolderInfo.pact ? ` ｜ 已交涉：${seatHolderInfo.pact === 'befriend' ? '允诺不干涉' : seatHolderInfo.pact === 'pressure' ? '结怨（压制在途）' : '握其把柄'}` : '' }}</div>
              <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px;">
                <button class="action-btn" @click="doNegotiate('befriend')">交好求让<span style="font-size:.75em;color:var(--ink-dim);">（好感 ≥81 · 厚礼 500）</span></button>
                <button class="action-btn" @click="doNegotiate('pressure')">借势压人<span style="font-size:.75em;color:var(--ink-dim);">（声望 ≥200 · 结怨）</span></button>
                <button class="action-btn" @click="doNegotiate('withdraw')">退求余闰</button>
              </div>
            </template>
          </div>
        </div>
        <div v-if="qiuJinMethodInfo && !qiuJinMethodInfo.identified" style="margin-top:6px;display:flex;gap:6px;flex-wrap:wrap;">
          <button class="action-btn" @click="doAppraise('daoxing')">道行自鉴</button>
          <button class="action-btn" @click="doAppraise('mirror')">玄鉴照验（月华 50）</button>
          <button class="action-btn" @click="doAppraise('merit')">仙功鉴定（仙功 50）</button>
        </div>
        <!-- V3.21（T11）：道胎晋升——现阶段终局目标，此生唯一 -->
        <div v-if="daotaiInfo" style="margin-top:10px;background:var(--panel);border:1px solid var(--border);border-radius:8px;padding:8px 10px;font-size:.85em;line-height:1.7;">
          <div style="color:var(--gold);font-weight:700;">道胎 · 终局</div>
          <div v-if="daotaiInfo.failed" style="color:var(--ink-dim);">
            道胎之门已闭——金性曾崩，此生不再。你仍是金丹，仍能镇一族、据一地。
          </div>
          <template v-else>
            <div v-if="daotaiInfo.gates.ok" style="color:var(--accent2);">
              <!-- V3.32（批次1）：成算文案唯一来源 engine/daotai.daotaiRateLabel（此前为手工复刻，公式一改就漂移） -->
              ✓ 条件已足 ｜ 成算 {{ daotaiInfo.rateLabel }}
            </div>
            <div v-else style="color:var(--ink-dim);">
              <div v-for="m in daotaiInfo.gates.missing" :key="m">✗ {{ m }}</div>
            </div>
            <div style="margin-top:6px;display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
              <button class="action-btn" :disabled="!daotaiInfo.gates.ok || daotaiInfo.attempted" @click="doDaotai">
                证道胎<span style="font-size:.75em;color:var(--danger,#a33);">（此生一次 · 不可回退）</span>
              </button>
              <span v-if="daotaiInfo.attempted && !daotaiInfo.failed" style="color:var(--ink-dim);">此生已发起过一次。</span>
            </div>
          </template>
          <div v-if="ending" style="margin-top:6px;color:var(--accent);">结局：{{ ending.name }} —— {{ ending.text }}</div>
        </div>
        <!-- V3.20（T8）：权柄与道势（果位衍生的位格；【推】框架见 authorities.ts 头部） -->
        <div v-if="authorityInfo" style="margin-top:10px;background:var(--panel);border:1px solid var(--border);border-radius:8px;padding:8px 10px;font-size:.85em;line-height:1.7;">
          <div style="color:var(--gold);font-weight:700;">权柄 · 道势 {{ authorityInfo.vitality }}</div>
          <div style="color:var(--ink-dim);">本道权柄：{{ authorityInfo.daoSummary }}</div>
          <div v-if="authorityInfo.heldCount" style="color:var(--accent2);">
            你持 {{ authorityInfo.heldCount }} 柄（涉 {{ authorityInfo.live }} 道）
          </div>
          <div v-else style="color:var(--ink-dim);">你尚未夺得任何权柄——金丹后可于致死战夺之。</div>
          <div v-for="c in crossDaoProgress" :key="c.id" style="color:var(--gold);">
            跨道合道中：{{ c.id }} · 已过 {{ c.years }}/10 年
          </div>
        </div>
        <!-- V3.19（T5）：道途图谱（本道 → 外道 的可借闰候选；未探明者留作迷雾） -->
        <div v-if="daoGraph.own" style="margin-top:10px;background:var(--panel);border:1px solid var(--border);border-radius:8px;padding:8px 10px;font-size:.85em;line-height:1.7;">
          <div style="color:var(--gold);font-weight:700;">道途图谱 · {{ daoGraph.known.length }} 明 / {{ daoGraph.fogCount }} 暗</div>
          <div v-if="!daoGraph.known.length" style="color:var(--ink-dim);">本道可借闰的外道尚无一条有凭据——图谱上仍是迷雾（古籍残卷 / 真君指点 / 仙功兑换 · 机缘亲历皆可探明）。</div>
          <div v-else v-for="k in daoGraph.known" :key="k" style="color:var(--accent2);">✓ {{ relationLabel(k) }}</div>
        </div>
        <button class="action-btn primary" style="margin-top:8px;background:var(--danger,#a33);" :disabled="!qiuJinReady" @click="doQiuJin">求金证道（求金不成，身死道消）</button>
      </div>
      <div v-else-if="player.canBreakthroughMajor && player.realm >= 10" style="margin-top:8px;">
        <button class="action-btn primary" @click="doBreakMajor">突破大境！</button>
      </div>
      <div v-if="time.breakthroughDay.ok" style="color:var(--gold);font-size:.85em;margin-top:8px;">
        本季为{{ time.breakthroughDay.festival }}（突破吉季），突破成功率+{{ time.breakthroughDay.bonus * 100 }}%！
      </div>
    </div>

    <div class="scene-card">
      <h3>已学术法</h3>
      <div v-if="!player.spells.length" style="color:var(--ink-dim);font-size:.85em;">尚未习得任何术法</div>
      <div v-else style="display:flex;flex-wrap:wrap;gap:6px;">
        <span v-for="id in player.spells" :key="id" style="background:var(--panel);padding:4px 10px;border-radius:4px;font-size:.85em;">
          {{ getSpell(id)?.name }}
          <span style="color:var(--ink-dim);font-size:.8em;">CD{{ getSpell(id)?.cd }} · {{ getSpell(id)?.cost }}灵</span>
        </span>
      </div>
    </div>

    <div class="scene-card">
      <h3>修炼加成</h3>
      <div style="font-size:.85em;color:var(--ink-soft);line-height:1.8;">
        <div>场景加成：{{ sceneBonusText }}</div>
        <div>季节相宜：{{ time.seasonName === '冬' ? '冬（阴极阳生）+30%' : '无' }}</div>
        <div>吉季加成：{{ time.breakthroughDay.ok ? `${time.breakthroughDay.festival}+${time.breakthroughDay.bonus * 100}%` : '无（夏至/冬至为吉季）' }}</div>
        <div style="color:var(--accent);margin-top:4px;">当前修炼速度：{{ currentSpeed }}/年</div>
      </div>
    </div>

    <!-- V3.3 道号选择弹窗（紫府/金丹突破：自定义 + 系统按功法风格随机） -->
    <div v-if="daoHaoPrompt.show" class="daohao-mask" @click.self="cancelDaoHao">
      <div class="daohao-card">
        <div class="daohao-title">定道号</div>
        <div class="daohao-sub">道号既立，天下知闻。可自拟，亦可循{{ daoCnOf(player.dao) }}一道意象而取。</div>
        <input v-model="daoHaoPrompt.custom" maxlength="6" class="daohao-input" placeholder="输入道号（2~6字，可留空随机）" @keyup.enter="confirmDaoHao" />
        <div class="daohao-cands">
          <div class="daohao-cand-label">循功法风格随机：</div>
          <button v-for="c in daoHaoPrompt.candidates" :key="c" class="daohao-chip" @click="pickCandidate(c)">{{ c }}</button>
          <button class="daohao-chip refresh" @click="refreshCandidates">↻ 再换一批</button>
        </div>
        <div class="daohao-actions">
          <button class="action-btn primary" @click="confirmDaoHao">定号</button>
          <button class="action-btn" @click="cancelDaoHao">再想想</button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive } from 'vue';
import { caiqiBlock, caiqiPlanOf, caiqiStep, zhujiPlanOf } from '../engine/quest_actions';
import { remainingYears, runRetreat } from '../engine/retreat';
import { usePlayerStore } from '../stores/player';
import { useTimeStore } from '../stores/time';
import { useWorldStore } from '../stores/world';
import { getSpell } from '../data/spells';
import { titleRankOf, genDaoHaoCandidates } from '../data/titles';
import { cultivate, moonBath, cultSpeed, canziMultiplier } from '../engine/cultivation';
import { getGongfa, caiqiCost } from '../data/gongfa';
import { getDaoTong } from '../data/daotong';
import { gongfaSourceHintFor } from '../data/shentong';
import { getItem } from '../data/items';
// V3.17（T2）：求金五门结构判定 + 文案（引擎纯函数，玩家侧与 NPC 侧同源）
import { structureHint } from '../engine/qiujin';
// V3.18（T3）：求金法（名称/来源/真伪/匹配度——未鉴别时只给风险警示，不揭示真伪）
import { getQiuJinMethod, AUTH_CN, SOURCE_CN } from '../data/qiujin_methods';
// V3.19（T5）：道途图谱（迷雾）
import { intercalaryCandidatesOf, relationLabel } from '../data/dao_knowledge';
// V3.20（T9）：地利（意象契合）
import { daoImageryOf } from '../data/dao_imagery';
// V3.25（1.5 · C2）：加成台组件
import BuffPanel from './BuffPanel.vue';
import type { PlayerState } from '../stores/types';

const player = usePlayerStore();
const time = useTimeStore();
const world = useWorldStore();
const emit = defineEmits<{(e: 'action', action: {type: 'goto_page'; data: {page: string}}): void}>();
const caiqiHint = computed(() => caiqiBlock(player, world.currentScene));
const caiqiYears = computed(() => remainingYears('caiqi'));
const lianqiYears = computed(() => remainingYears('lianqi'));
const zhujiYears = computed(() => remainingYears('zhuji'));
function openQuest() {
  emit('action', {type: 'goto_page', data: {page: 'quest'}});
}

// ===== V3.3 道号选择（紫府/金丹突破：自定义 + 系统按功法风格随机） =====
const daoHaoPrompt = reactive<{ show: boolean; candidates: string[]; custom: string; onDone: ((h: string) => void) | null }>({
  show: false, candidates: [], custom: '', onDone: null,
});

function openDaoHaoPrompt(onDone: (h: string) => void) {
  daoHaoPrompt.candidates = genDaoHaoCandidates(player.dao, 3);
  daoHaoPrompt.custom = '';
  daoHaoPrompt.onDone = onDone;
  daoHaoPrompt.show = true;
}
function pickCandidate(h: string) { daoHaoPrompt.custom = h; }
function refreshCandidates() { daoHaoPrompt.candidates = genDaoHaoCandidates(player.dao, 3); }
function confirmDaoHao() {
  const hao = (daoHaoPrompt.custom || '').trim();
  const cb = daoHaoPrompt.onDone;
  daoHaoPrompt.show = false;
  daoHaoPrompt.onDone = null;
  cb?.(hao);
}
function cancelDaoHao() {
  const cb = daoHaoPrompt.onDone;
  daoHaoPrompt.show = false;
  daoHaoPrompt.onDone = null;
  cb?.('');  // 空 → 走系统随机兜底
}

const talentName = computed(() => ['无白毫','白毫二寸','白毫四寸','白毫六寸','白毫九寸'][player.talent]);
const daohuiName = computed(() => ['','末等','中等','上等','修道奇才'][player.daohui]);

// ===== V2.7 功法体系 =====
const currentGongfa = computed(() => player.gongfa ? getGongfa(player.gongfa) : undefined);
function gfOf(id: string) { return getGongfa(id); }
function daoCnOf(dao?: string): string {
  if (!dao) return '—';
  return getDaoTong(dao)?.name || dao;
}
const mingshuName = computed(() => {
  const m: Record<string, string> = { lue: '略有命数', po: '颇有命数', man: '命数圆满', guo: '果位所钟' };
  return m[player.mingshu || ''] || player.mingshu || '';
});
const caiqiCostNow = computed(() => currentGongfa.value ? caiqiCost(currentGongfa.value) : 10);
const hasZhujiGongfa = computed(() => {
  const g = currentGongfa.value;
  return !!g && g.part !== '胎息篇' && !g.taixiOnly;
});
// V3.4（T-002）：铸基就绪 = 主修筑基篇功法 + 已服遂元丹
const zhujiReady = computed(() => hasZhujiGongfa.value && !!player.suiyuanUsed);
// V3.4（T-002）：筑基篇功法获取渠道提示
const zhujiGongfaHint = computed(() => {
  const f = player.faction;
  if (f === 'lijia') return '族库兑换《江河一气诀》（45灵）或《仪对影》《月湖映秋诀》（各160灵）；亦或纯一道/月华元府求太阴正脉';
  if (f === 'chijiao') return '赤礁岛藏经阁寻购寒炁/并火筑基篇功法';
  return '青池宗藏经阁 / 安黎县坊市寻购筑基篇功法';
});
// V3.3：神通功法渠道提示（太阴系列仅李家/月华元府/纯一道）
const shentongSourceHint = computed(() => gongfaSourceHintFor(player.dao));

function equipGongfa(gid: string) {
  if (player.gongfa === gid) return;
  const app = (window as any).__APP__;
  if (player.equipGongfa(gid)) {
    app?.showModal?.('改换功法', `主修功法已改为《${getGongfa(gid)?.name}》。`);
  } else {
    app?.showModal?.('提示', player.log[0]?.text || '暂不能改修此功法。');
  }
}

/**
 * V3.22（A5-2）：采气定基 → 闭关破入练气，合并为**一次确认 + 串行执行**。
 *
 * 旧流程是两步两次弹窗（采气弹一次、闭关再弹一次）——本作"操作税"最显眼的两处之一。
 * 合并后中间结果只在末尾一次性汇报；**失败仍逐项如实告知**（不得只报一句"失败"）。
 */
function doCaiqiChain() {
  const app = (window as any).__APP__;
  const where = caiqiPlanOf(player)?.text || '采气定基';
  app?.showModal?.('采气定基 · 闭关破境',
    where + '，余' + caiqiYears.value + '年，采成时扣' + caiqiCostNow.value + '灵石。随后闭关一年。遇大事暂停。',
    [{ id: 'yes', text: '入静室' }, { id: 'no', text: '再备备' }],
    (id: string) => {
      if (id !== 'yes') return;
      const collect = runRetreat('caiqi');
      const result = collect.ok ? collect.message + '\n' + runRetreat('lianqi').message : collect.message;
      if (!player.dead) app?.showModal?.('采气 · 闭关结果', result);
    });
}

function doBiguanLianqi() {
  const app = (window as any).__APP__;
  app?.showModal?.('闭关破境', lianqiYears.value ? '闭关一年，期间世界照常运转。' : '闭关已满，继续结算。', [
    { id: 'yes', text: '继续' }, { id: 'no', text: '再备备' },
  ], (id: string) => {
    if (id !== 'yes') return;
    const result = runRetreat('lianqi');
    if (!player.dead) app?.showModal?.('闭关结果', result.message);
  });
}

function doFuSuiyuan() {
  const app = (window as any).__APP__;
  if (player.fuSuiyuan()) {
    app?.showModal?.('服丹', '服下遂元丹，仙基将铸。可闭关铸基（1~3年，愈久愈稳）。');
  } else {
    app?.showModal?.('提示', player.log[0]?.text || '无法服丹。');
  }
}

function doBiguanZhuji() {
  const app = (window as any).__APP__;
  const plan = zhujiPlanOf(player);
  const detail = plan ? plan.text + ' · ' + plan.consequence : '常规铸基 · 两年';
  app?.showModal?.('闭关铸仙基', detail + '。尚余' + zhujiYears.value + '年。铸基失败有身陨之险。', [
    { id: 'yes', text: '入关' }, { id: 'no', text: '再想想' },
  ], (id: string) => {
    if (id !== 'yes') return;
    const result = runRetreat('zhuji');
    if (!player.dead) app?.showModal?.('铸基结果', result.message);
  });
}

function doZifuLingwu() {
  const app = (window as any).__APP__;
  if (player.zifuBeiLingwu()) {
    app?.showModal?.('备紫府引', '以宝丹/灵物为引，推神通在望。');
  } else {
    app?.showModal?.('提示', player.log[0]?.text || '无紫府引。');
  }
}

// V3.22（A5-2）：单步「推举仙基」按钮已并入 `doZhujiChain`（三关连行）——
//   推举是链路第一关，独立按钮只会在成功后再要求点一次，属多余的"操作税"。
//   推举失败即由链路中止并如实告知卡在哪一关。

function doKanPo() {
  const app = (window as any).__APP__;
  if (player.doKanPo()) {
    app?.showModal?.('勘破蒙昧', player.zhong ? '符种在身，一念即破。' : '勘破蒙昧，全凭天赋。');
  } else {
    app?.showModal?.('提示', player.log[0]?.text || '蒙昧未破。');
  }
}

function doDuGuo() {
  const app = (window as any).__APP__;
  app?.showModal?.('度过幻想', '仙基在望，只余最后一关——无尽幻想。\n度过则证入紫府（闭关十至十五年）；不成则推举蒙昧俱废。\n\n此关只看功法品级，丹药天赋皆无用。', [
    { id: 'yes', text: '闭关度关' }, { id: 'no', text: '再备备' },
  ], (id: string) => {
    if (id !== 'yes') return;
    // V3.3：突破前先定道号（自定义或循功法风格随机）
    openDaoHaoPrompt((hao) => {
      // V2.8 bugfix：闭关先发生（时间跳转），再判定——成功或失败世界时间都同步跳转闭关年份
      const yrs = 10 + Math.floor(Math.random() * 6);  // 10~15年
      const changes = time.fastForwardYears(yrs);
      const ok = player.doDuGuo(hao);
      if (player.dead) return;  // 身陨由App统一处理
      if (ok) {
        app?.showModal?.('证入紫府', `闭关 ${yrs} 年，度过幻想——证入紫府！${player.xianji ? `仙基「${player.xianji}」化为第一道神通。` : ''}\n${changes.length ? '闭关期间：\n' + changes.slice(0, 8).join('\n') : '山中无事。'}`);
      } else {
        app?.showModal?.('度关失败', `闭关 ${yrs} 年，度过幻想未成，推举蒙昧俱废（世界时间已同步推进）。\n${changes.length ? '闭关期间：\n' + changes.slice(0, 8).join('\n') : '山中无事。'}`);
      }
    });
  });
}

/**
 * V3.22（A5-2）：筑基三关（推举 → 勘破 → 度过幻想）合并为**一次确认 + 串行执行**。
 *
 * 两条纪律（都是本项目踩过的坑）：
 *   ① **道号选择必须在链路开头问** —— 度过幻想成功即授号；若等关末再问，会出现
 *      "闭关已发生、道号还没定"的顺序错乱（顺序即承诺）。
 *   ② 失败**逐项如实告知**并中止——推举不成就不该往下走，且必须让玩家知道卡在哪一关。
 * 高危险动作（炼气→筑基铸基，30% 身陨）**不参与合并**，仍单独确认。
 */
function doZhujiChain() {
  const app = (window as any).__APP__;
  const brkDans = player.inventory.filter(i => getItem(i.itemId)?.effect?.type === 'breakthrough');
  const dans = Math.min(3, brkDans.reduce((a, b) => a + b.count, 0));
  app?.showModal?.(
    '证神通入紫府 · 三关连行',
    `三关依次而行：推举仙基${dans > 0 ? `（将服破境丹 ${dans} 枚助力）` : ''} → 勘破蒙昧 → 度过幻想（闭关十至十五年）。\n\n⚠ 度过幻想不成，则推举、蒙昧俱废。`,
    [{ id: 'yes', text: '开始三关' }, { id: 'no', text: '再备备' }],
    (id: string) => {
      if (id !== 'yes') return;
      openDaoHaoPrompt((hao) => {
        const lines: string[] = [];
        const okT = player.doTuiJu(dans);
        lines.push(okT ? `✓ 推举仙基功成${dans > 0 ? `（破境丹 ${dans} 枚）` : ''}` : `✗ 推举未成——${player.log[0]?.text || ''}`);
        if (!okT) { app?.showModal?.('三关中止', lines.join('\n')); return; }

        const okK = player.doKanPo();
        lines.push(okK ? `✓ 勘破蒙昧${player.zhong ? '（符种在身，一念即破）' : ''}` : `✗ 蒙昧未破——${player.log[0]?.text || ''}`);
        if (!okK) { app?.showModal?.('三关中止', lines.join('\n')); return; }

        // 闭关闭环：先走时间再判定（成败都同步推进世界）
        const yrs = 10 + Math.floor(Math.random() * 6);
        const changes = time.fastForwardYears(yrs);
        const okD = player.doDuGuo(hao);
        if (player.dead) return;   // 身陨由 App 统一处置
        lines.push(okD ? '✓ 度过幻想——证入紫府！' : '✗ 度过幻想未成，推举蒙昧俱废（可再备灵物重试）');
        app?.showModal?.(
          okD ? '证入紫府' : '度关失败',
          `闭关 ${yrs} 年。\n${lines.join('\n')}`
          + (okD && player.xianji ? `\n仙基「${player.xianji}」化为第一道神通。` : '')
          + (changes.length ? '\n期间：\n' + changes.slice(0, 8).join('\n') : ''),
        );
      });
    },
  );
}

// V2.4 道号（总纲§6）
const hasTitle = computed(() => titleRankOf(player.realm, player.minor) > 0);

// V3.7 道途气象检查（总纲§7.2）：推演粒度到季 ⇒ 气象以「吉季 + 季节相宜」判定
//   太阴：冬（阴极阳生）或吉季（夏至/冬至）；其余道统：吉季（夏至/冬至）
const qixiangOk = computed(() => {
  if (player.realm !== 9) return true;
  if (player.dao === 'taiyin') return time.season === 3 || time.breakthroughDay.ok;
  return time.breakthroughDay.ok;
});
const qixiangText = computed(() => player.dao === 'taiyin' ? '太阴：冬（阴极阳生）或吉季' : '须逢吉季（夏至/冬至）');
const qiuJinReady = computed(() =>  player.canBreakthroughMajor && player.minor >= 4 && player.yuehua >= 40 && player.lingshi >= 70 && qixiangOk.value
);

// V3.17（T2）：五门结构判定（正位/余位/闰位/无门）+ 诊断文案（E3：失败不冤枉，先告诉玩家缺什么）
const qiuJinStruct = computed(() => player.qiuJinStructure());
const qiuJinStructText = computed(() => structureHint(qiuJinStruct.value));
const qiuJinStructOk = computed(() => qiuJinStruct.value.type !== '无门');

// V3.17（T7）：参紫仙槛——紫府证三道后冲第四道起效率陡降（软卡关）；破槛 0..3 层逐层回补
const canzi = computed(() => ({
  active: player.realm === 9 && player.minor >= 2,
  ease: player.canziEase ?? 0,
  pct: Math.round(canziMultiplier(player.realm, player.minor, player.canziEase ?? 0) * 100),
}));

// V3.18（T4）：席位现状（世界记忆）——正位/余位/闰位占用，决定玩家能登哪一类
const seatTargetDao = computed(() => {
  const st = qiuJinStruct.value;
  return st.type === '闰位' && st.anchorDao ? st.anchorDao : (player.dao || '');
});
const seatSummary = computed(() => seatTargetDao.value ? world.seatSummary(seatTargetDao.value) : '尚未定道');

// V3.19（T5）：知识迷雾——闰位所借外道关系若未探明，结构预判降级为"疑似，未经证实"
const qiuJinFoggy = computed(() => {
  const st = qiuJinStruct.value;
  return st.type === '闰位' && !!st.anchorDao && !!player.dao && !player.daoRelationKnown(player.dao, st.anchorDao);
});
// V3.20（T8）：权柄与道势——玩家所持权柄（含合道进度）＋本道道势
const authorityInfo = computed(() => {
  const dao = player.dao || '';
  if (!dao) return null;
  const held = world.claimsOf('player');
  const byDao: Record<string, number> = {};
  for (const id of held) {
    const d = id.replace(/^au_/, '').replace(/_\d+$/, '');
    byDao[d] = (byDao[d] || 0) + 1;
  }
  return {
    heldCount: held.length,
    live: Object.keys(byDao).length,
    vitality: world.daoVitality(dao),
    daoSummary: world.authoritySummary(dao),
    byDao,
  };
});
// 合道进度：跨道 seized 权柄按 "已过 N/10 年" 展示（同道当年即成，不入此列）
const crossDaoProgress = computed(() => {
  const out: { id: string; years: number }[] = [];
  for (const id of world.claimsOf('player')) {
    const st = (world.authorities as Record<string, { status: string; seizedYear?: number }>)[id];
    if (st?.status !== 'seized') continue;
    const d = id.replace(/^au_/, '').replace(/_\d+$/, '');
    if (d === player.dao) continue;                   // 同道：当年即合
    out.push({ id, years: Math.max(0, time.year - (st.seizedYear ?? time.year)) });
  }
  return out;
});

// V3.19（T5）：道途图谱——已探明关系 + 迷雾计数（本道→外道的可借闰候选）
const daoGraph = computed(() => {
  const own = player.dao || '';
  if (!own) return { known: [] as string[], fogCount: 0, own: '' };
  const known = (player.daoKnowledge || []).filter(k => k.startsWith(`${own}::`));
  const total = intercalaryCandidatesOf(own).length;
  return { known, fogCount: Math.max(0, total - known.length), own };
});

const cultPct = computed(() => {
  if (player.nextGate === Infinity || player.nextGate === 0) return '100%';
  return `${Math.min(100, (player.xw / player.nextGate) * 100)}%`;
});

const sceneBonusText = computed(() => {
  if (!world.scene?.daoBonus) return '无';
  return `${world.scene.daoBonus.desc}`;
});

const currentSpeed = computed(() => {
  if (player.realm === 0) return 0;
  return cultSpeed(player as unknown as PlayerState);
});

function doCultivate() {
  const app = (window as any).__APP__;
  // V2.2兜底：凡人点击修炼时自动开窍（原著：李家后辈受符种开窍）
  if (player.realm === 0) {
    player.openLingQiao(true);
    app?.showModal?.('灵窍开启', '玄珠符种降入丹田，你现为 胎息·玄景，习得《接引法》《金光术》，获赐明神散×1。');
    return;
  }
  const r = cultivate();
  if (r.xw > 0) {
    app?.showModal?.('修炼完成', `修为 +${r.xw}，道行 +${r.daoxing}${r.breakthrough ? '\n突破成功！' : ''}`);
  } else {
    app?.showModal?.('提示', '行动力不足');
  }
}

function doMoonBath() {
  const r = moonBath();
  const app = (window as any).__APP__;
  if (r.speed > 0) {
    app?.showModal?.('月华灌顶', `修为 +${r.speed}（消耗月华${r.cost}）`);
  } else {
    app?.showModal?.('提示', '月华不足（需10）或行动力不足');
  }
}

// V3.22（A1-2）：doBreakMinor 已删除——小境突破改为自动（player.tryMinorBreak，见 user 意见 1.11）。
//   唯一出口的判定在修为增长时触发，玩家无需点击；大境突破仍在此处由玩家定夺。

function doBreakMajor() {
  const ok = player.breakthroughMajor({ qixiangOk: qixiangOk.value });
  const app = (window as any).__APP__;
  if (player.dead) return;  // 身陨由App.vue统一处理
  app?.showModal?.('突破大境', ok ? `突破成功！现为${player.realmDisplay}！\n${player.titleDisplay !== player.name ? '世人称你：' + player.titleDisplay : ''}` : '突破失败，修为反噬……');
}

// V2.4 求金证道（总纲§7.2）：二次确认，写明代价
// V3.18（T3）：求金法鉴别（用户裁决：均给鉴别手段——本版落地「道行自鉴」「玄鉴照验」两条）
const qiuJinMethodInfo = computed(() => {
  const held = player.qiujinMethod;
  if (!held) return null;
  const m = getQiuJinMethod(held.id);
  if (!m) return null;
  return {
    name: m.name,
    identified: held.identified,
    auth: AUTH_CN[m.authenticity],
    fit: Math.round(m.fit * 100),
    source: SOURCE_CN[m.source],
  };
});
function doAppraise(channel: 'daoxing' | 'mirror' | 'merit') {
  const app = (window as any).__APP__;
  const r = player.appraiseQiuJinMethod(channel);
  app?.showModal?.('鉴别求金法', r.msg);
}
// V3.18（T3）补齐入口：自撰求金法此前**只有实现、没有入口**（玩家在游戏内碰不到）
function doSelfWrite() {
  const app = (window as any).__APP__;
  const r = player.selfWriteQiuJinMethod();
  app?.showModal?.('自撰求金法', r.msg);
}
// V3.19（T6）补齐入口：果位交涉三路此前**只有实现、没有入口** ⇒ 压制事件的上游（seatPact=pressure）也不可达
function doNegotiate(approach: 'befriend' | 'pressure' | 'withdraw') {
  const app = (window as any).__APP__;
  const r = player.negotiateSeat(approach);
  app?.showModal?.('果位交涉', r.msg);
}

// V3.21（T11）：道胎区（金丹起显示；失败后永驻灰字）
const daotaiInfo = computed(() => (player.realm >= 10 ? player.daotaiPanel() : null));
const ending = computed(() => (player.realm >= 10 ? player.endingNow() : null));
function doDaotai() {
  const app = (window as any).__APP__;
  const info = player.daotaiPanel();
  // 二次确认走既有的 showModal 选择弹窗（全作统一的确认范式）
  app?.showModal?.(
    '证道胎 · 此生唯一',
    `发起道胎晋升。\n\n成算：${info.rateLabel}\n`
    + `失败则「金性崩」——金丹犹在，但道胎之门终身关闭（不死）。\n\n`
    + `⚠ 无论成败，**存档回退也改不了**——道胎只开一次门。`,
    [{ id: 'confirm', text: '确认发起' }, { id: 'cancel', text: '再想想' }],
    (id: string) => {
      if (id !== 'confirm') return;
      const r = player.attemptDaotai();
      (window as any).__APP__?.showModal?.(r.ok ? '道胎证道' : '道胎', r.msg);
    },
  );
}

// V3.20（T9）：地利（意象契合）——当前场景生效意象与本道偏好意象的交集
const dili = computed(() => player.diliAt());
const daoImagery = computed(() => daoImageryOf(player.dao));

// V3.32（批次1）：求金成算预览——`qiuJinRatePreview` 的唯一 UI 出口（只读展示；公式仍在 store 单一来源）
const qiuJinPreview = computed(() => {
  const p = player.qiuJinRatePreview();
  const pct = (v: number) => `${Math.round(v * 100)}%`;
  return {
    total: pct(p.total), base: pct(p.base), seat: pct(p.seat), method: pct(p.method),
    pact: pct(p.pact), vitality: pct(p.vitality), dili: pct(p.dili),
  };
});

// V3.18（T3）：自撰求金法的可点条件（与 store 内门槛一致——UI 只做「能否点」的提示，判定仍在 store）
const canSelfWrite = computed(() =>
  player.daoxing >= 2000 && player.daohui >= 3 && player.qiujinMethod?.id !== 'zizhuan');

// V3.19（T6）：本道正位占位者信息（交涉对象 / 关系 / 已有交涉结果）
const seatHolderInfo = computed(() => {
  const dao = player.dao || '';
  if (!dao) return null;
  const pos = (world.seats as Record<string, { positive?: { holder?: string | null; holderId?: string | null } }>)[dao]?.positive;
  if (!pos?.holder) return null;
  const holderId = pos.holderId || '';
  return {
    name: pos.holder,
    holderId,
    reachable: !!holderId,                                              // 无实体者远在他方，不可交涉
    rel: holderId ? (player.npcRelations[holderId] ?? 0) : 0,
    pact: (player.seatPact || {})[dao] as string | undefined,
  };
});

function doQiuJin() {  const app = (window as any).__APP__;
  app?.showModal?.('求金证道', `五道神通圆满，气象已至。\n消耗月华40/灵石70，掷骜求金。\n\n⚠ 求金不成，身死道消。`, [
    { id: 'yes', text: '掷骜求金' },
    { id: 'no', text: '再备些时日' },
  ], (id: string) => {
    if (id !== 'yes') return;
    // V3.3：求金前可再定道号（金丹真君再立玄号，或循功法风格随机）
    openDaoHaoPrompt((hao) => {
      const ok = player.breakthroughMajor({ qixiangOk: true, daoHao: hao });
      if (player.dead) return;  // 身陨由App.vue统一处理
      app?.showModal?.('求金结果', ok ? `金丹大成！以己心代天心！\n世人尊称：${player.titleDisplay}` : '求金失败……');
    });
  });
}
</script>

<style scoped>
.gongfa-list { display: flex; flex-direction: column; gap: 6px; }
.gongfa-item { background: var(--panel); border: 1px solid var(--border); border-radius: 6px; padding: 8px 10px; cursor: pointer; }
.gongfa-item:hover { border-color: var(--accent); }
.gongfa-item.active { border-color: var(--gold); }
.gongfa-head { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.gongfa-name { color: var(--accent); font-weight: 700; font-size: .9em; }
.gongfa-tags { color: var(--ink-dim); font-size: .75em; }
.gongfa-cur { color: var(--bg); background: var(--gold); font-size: .7em; border-radius: 3px; padding: 1px 6px; }
.gongfa-desc { color: var(--ink-soft); font-size: .78em; margin-top: 2px; }

/* V3.3 道号选择弹窗 */
.daohao-mask { position: fixed; inset: 0; background: rgba(17,29,24,.45); display: flex; align-items: center; justify-content: center; z-index: 950; }
.daohao-card { background: var(--bg); border: 1px solid var(--gold); border-radius: 12px; padding: 22px 24px; width: 420px; max-width: 92vw; box-shadow: 0 8px 32px rgba(0,0,0,.35); }
.daohao-title { color: var(--gold); font-size: 1.2em; font-weight: 700; margin-bottom: 6px; }
.daohao-sub { color: var(--ink-soft); font-size: .82em; line-height: 1.7; margin-bottom: 12px; }
.daohao-input { width: 100%; box-sizing: border-box; background: var(--card); color: var(--ink); border: 1px solid var(--border); border-radius: 6px; padding: 8px 12px; font-size: 1em; }
.daohao-input:focus { outline: none; border-color: var(--gold); }
.daohao-cands { margin-top: 12px; }
.daohao-cand-label { color: var(--ink-dim); font-size: .78em; margin-bottom: 6px; }
.daohao-chip { background: var(--card); color: var(--accent); border: 1px solid var(--border); border-radius: 16px; padding: 4px 12px; margin: 0 6px 6px 0; cursor: pointer; font-size: .88em; }
.daohao-chip:hover { border-color: var(--accent); }
.daohao-chip.refresh { color: var(--ink-soft); }
.daohao-actions { margin-top: 16px; display: flex; gap: 8px; }
</style>
