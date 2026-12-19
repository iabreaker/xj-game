/**
 * combat.ts — 战斗状态管理
 */
import { defineStore } from 'pinia';
import type { CombatState } from './types';
import { usePlayerStore } from './player';
import { getSpell, type Spell } from '@/data/spells';
import { GONGFA } from '@/data/gongfa';
import { getShentong, battleParamsOf, battleEffectOf } from '@/data/shentong';
import { getKeChi, getDaoTong } from '@/data/daotong';
import { realmOf } from '@/data/realms';
import { getNPC } from '@/data/npcs';
import { getNPCRuntimes } from '@/engine/npc_ai';
import { npcCombatProfileOf, innateStrikeOf, pressureDamageMultiplier, pressureMeleeMultiplier, combatPreviewOf, imageryStrikeMultiplier } from '@/engine/npc_combat';
import { remember, bumpCount } from '@/engine/npc_memory';
import { propagateNpcDeath } from '@/engine/relationship';
import { handleNpcDeathSuccession } from '@/engine/succession';
// V3.20（T8）：致死战夺权（写世界状态）
import { useWorldStore } from './world';
import { faqiBonusOf } from '@/data/faqi-full';
import { getItem } from '@/data/items';
import { notifyQuest } from '@/engine/quest_hooks';

const INITIAL: CombatState = {
  inCombat: false,
  enemyHp: 0, enemyMaxHp: 0,
  enemySpells: [],
  enemySupports: [],
  enemyShield: 0,
  playerHp: 0, playerMaxHp: 0,
  playerMp: 0, playerMaxMp: 0,
  turn: 0,
  spellCooldowns: {},
  log: [],
  mode: 'hostile',
  sparLimit: 30,
  preview: undefined,
};

export const useCombatStore = defineStore('combat', {
  state: () => ({ ...INITIAL }),

  actions: {
    startCombat(enemyId: string, opts?: { mode?: 'hostile' | 'spar' }) {
      const player = usePlayerStore();
      const enemy = getNPC(enemyId);
      if (!enemy) {
        this.log.push('找不到敌人');
        return;
      }
      // V3.1 bugfix：敌人境界取运行时（NPC会随年升级），与展示一致，不再用静态realm
      const rt = getNPCRuntimes()?.[enemyId];
      const realm = rt?.realm ?? enemy.realm;
      const er = realmOf(realm);
      const mode = opts?.mode ?? 'hostile';
      // V3.11（NPC-19/20/21）：战力口径统一走快照——境界 HP / 技能池按境界过滤 / 法器加成
      const profile = npcCombatProfileOf(enemyId, realm);
      this.inCombat = true;
      this.enemyId = enemyId;
      this.mode = mode;
      this.sparLimit = 30;
      this.enemyName = rt?.daoHao ? `${rt.daoHao}真人（${enemy.name}）` : enemy.name;
      this.enemyRealm = realm;
      this.enemyDao = enemy.dao;
      this.enemySpells = profile ? profile.attacks.map(a => a.id) : (enemy.spells || []);
      this.enemySupports = profile ? profile.supports.map(s => s.id) : [];
      this.enemyFaqi = profile ? profile.faqi : { attack: 0, defense: 0, spell: 0 };
      this.enemyMaxHp = profile ? profile.hp : er.vitality;
      this.enemyHp = this.enemyMaxHp;
      // V3.15（NPC-22）：战前快照只用于评估展示，不参与战斗状态计算；切磋不显示致死威胁预览。
      this.preview = mode === 'hostile' ? (combatPreviewOf(enemyId, player.realm) ?? undefined) : undefined;
      // V3.25（1.5）：伤势**降战斗 HP 上限**（无伤 ×1）——伤势数据化的消费点之一
      this.playerMaxHp = Math.max(1, Math.round(player.maxHp * player.injuryHpCapFactor()));
      this.playerHp = this.playerMaxHp;
      this.playerMaxMp = player.maxMp;
      this.playerMp = player.maxMp;
      this.turn = 1;
      this.spellCooldowns = {};
      this.log = [];
      this.result = undefined;
      (this as any)._shield = 0;   // V3.10：护盾池随每场战斗重置（此前跨场残留）
      this.enemyShield = 0;        // V3.11：敌方护盾池同步重置
      // V3.4（T-014）：首战标记——主线「首战试锋」未完成即视为首战
      this.firstBattle = !player.completedQuests.includes('q1_3') && mode === 'hostile';

      // 道统克制提示
      if (player.dao && enemy.dao) {
        const kc = getKeChi(player.dao, enemy.dao);
        this.log.push(`道统克制：${kc.desc}（攻${Math.round(kc.attackBonus*100)}%/防${Math.round(kc.defenseBonus*100)}%）`);
      }
      if (mode === 'spar') {
        this.log.push(`与 ${enemy.name}（${er.name}）切磋——点到即止，不伤性命。`);
      } else {
        const preview = this.preview;
        if (preview) this.log.push(`【战前评估】威胁${preview.threat}·${preview.label}·预计${preview.playerTtk.min}~${preview.playerTtk.max}回合可破敌，${preview.enemyTtk.min}~${preview.enemyTtk.max}回合可伤你。${preview.warning}`);
        // V3.11（NPC-19）：战力口径异常必须让玩家看见（境界高而招式低阶者，威胁与观感不符）
        if (profile?.warnings.includes('NO_ATTACK_SPELL')) {
          this.log.push(`（${enemy.name}并无成法在身，只能以本命之力硬撼。）`);
        } else if (profile?.warnings.includes('UNDERTIERED_SPELLS')) {
          this.log.push(`（${enemy.name}身在高境，却仍以旧年小术出手。）`);
        }
        this.log.push(`遭遇 ${enemy.name}（${er.name}），战斗开始！`);
      }
    },

    /** V3.10（NPC-23）：是否处于非致死切磋 */
    isSpar(): boolean {
      return this.mode === 'spar';
    },

    /**
     * V3.11（NPC-20）：玩家对敌方造成伤害的**统一出口**——先扣敌方护盾池。
     * 敌方辅助技（太阴玄光盾/身类神通）此前只写一行日志，现在必须真减伤，否则等于白扔一回合。
     * @returns 实际进入生机的伤害
     */
    _damageEnemy(raw: number): number {
      let left = Math.max(0, Math.floor(raw));
      const shield = this.enemyShield || 0;
      if (shield > 0 && left > 0) {
        const absorbed = Math.min(shield, left);
        this.enemyShield = shield - absorbed;
        left -= absorbed;
        this.log.push(`对方护持之效吸收 ${absorbed} 点伤害`);
      }
      this.enemyHp -= left;
      return left;
    },

    /**
     * V2.9 bugfix：CD 每回合统一递减（含「蓄力中」回合）。
     * 旧实现只在敌方实际出招时递减 → 蛇妖（仅金光术cd2）CD 永久卡 1 → 永远蓄力；
     * 玩家侧同理（术法全 CD 且无普攻 → 无操作可用 → 卡死）。
     */
    tickCooldowns() {
      for (const k in this.spellCooldowns) {
        if (this.spellCooldowns[k] > 0) this.spellCooldowns[k]--;
      }
    },

    /** V2.9：普通攻击（无CD无灵耗，威力低）——术法全CD/灵力耗尽时的保底行动 */
    basicAttack(): 'win' | 'lose' | 'continue' | 'spar_win' | 'spar_lose' | 'invalid' {
      if (!this.inCombat) return 'invalid';
      const player = usePlayerStore();
      const playerRealm = realmOf(player.realm);
      const fb = faqiBonusOf(player.equipment.weapon);
      // V3.15（NPC-22）境界压制走 `pressureMeleeMultiplier`（拳脚口径）：
      //   · 低境**不获补偿**——否则凡人徒手可压练气（实测一拳 7.5 > 月华剑气 6.4）；
      //   · 高境仍被**收束**——高境修士拳脚被压正是压制应有的手感；
      //   · 法器固定加成在倍率**之外**加回——法器之利不随境界差放大。
      let damage = (2 + playerRealm.power * 0.25) * pressureMeleeMultiplier(player.realm, this.enemyRealm || 0);
      // V3.20（T9）：意象先手——首回合、且战场意象契合己道 → +10%
      damage *= imageryStrikeMultiplier(player.diliAt().hits.length, this.turn);
      damage += fb.attack;
      if (player.dao && this.enemyDao) {
        const kc = getKeChi(player.dao, this.enemyDao);
        damage *= (1 + kc.attackBonus);
      }
      damage = Math.max(1, Math.floor(damage));
      const dealt = this._damageEnemy(damage);
      this.log.push(`你一记平凡攻势，对 ${this.enemyName} 造成 ${dealt} 伤害`);
      if (this.enemyHp <= 0) return this._enemyDown();
      return this._afterPlayerAction();
    },

    castSpell(spellId: string): 'win' | 'lose' | 'continue' | 'spar_win' | 'spar_lose' | 'invalid' {
      if (!this.inCombat) return 'invalid';
      const player = usePlayerStore();
      // V2.10：神通与普通术法统一施放入口——神通走 battleParamsOf/battleEffectOf
      const st = getShentong(spellId);
      const spell = getSpell(spellId);
      if (!st && !spell) {
        this.log.push('术法不存在');
        return 'invalid';
      }
      const isShentong = !!st;
      if (isShentong
        ? !player.shentong.includes(spellId)
        : !player.spells.includes(spellId)) {
        this.log.push(isShentong ? '未修成此神通' : '未习得此术法');
        return 'invalid';
      }
      const cost = isShentong ? battleParamsOf(st!).cost : spell!.cost;
      const cd = isShentong ? battleParamsOf(st!).cd : spell!.cd;
      const power = isShentong ? battleParamsOf(st!).value : spell!.power;

      if ((this.spellCooldowns[spellId] || 0) > 0) {
        this.log.push(`${(st?.name) || spell?.name} 冷却中（剩余 ${this.spellCooldowns[spellId]} 回合）`);
        return 'invalid';
      }
      if (this.playerMp < cost) {
        this.log.push(`灵力不足（需 ${cost}，当前 ${this.playerMp}）`);
        return 'invalid';
      }

      this.playerMp -= cost;
      this.spellCooldowns[spellId] = cd;

      const displayName = st?.name || spell?.name || spellId;

      // ===== V3.1（需求2）：神通一律具攻击属性，按身/术/命附加不同效果 =====
      // 普通术法沿用旧三态（damage/heal/shield）；神通主效果=攻击 + 副效果
      if (isShentong) {
        const playerRealm = realmOf(player.realm);
        const fb = faqiBonusOf(player.equipment.weapon);
        const sub = battleEffectOf(st!.cat);
        const bp = battleParamsOf(st!);
        // 主攻击
        let damage = power + playerRealm.power * 0.2;
        damage *= pressureDamageMultiplier(player.realm, this.enemyRealm || 0);
        // V3.20（T9）：意象先手（首回合 +10%）
        damage *= imageryStrikeMultiplier(player.diliAt().hits.length, this.turn);
        damage *= (1 + fb.spell);
        if (sub === 'strike') damage *= 1.5;   // 术：额外攻击
        if (player.dao && this.enemyDao) {
          const kc = getKeChi(player.dao, this.enemyDao);
          damage *= (1 + kc.attackBonus);
          if (kc.hasDebuff) this.log.push(`道统克制生效！${kc.desc}`);
        }
        const dealt = this._damageEnemy(damage);
        let extra = '';
        if (sub === 'shield') {
          // 身：增加护甲（减伤下次受击）
          (this as any)._shield = ((this as any)._shield || 0) + bp.subValue;
          extra = `，身周护持 ${bp.subValue} 点`;
        } else if (sub === 'recover') {
          // 命：恢复灵力与体力
          this.playerHp = Math.min(this.playerMaxHp, this.playerHp + bp.subValue);
          const mpRec = Math.floor(bp.subValue * 0.6);
          this.playerMp = Math.min(this.playerMaxMp, this.playerMp + mpRec);
          extra = `，生机回复 ${bp.subValue}、灵力回复 ${mpRec}`;
        }
        this.log.push(`你施展神通【${displayName}】，对 ${this.enemyName} 造成 ${dealt} 伤害${extra}！`);
      } else {
        const effectType = spell!.effect?.type || 'damage';
        if (effectType === 'damage') {
          const playerRealm = realmOf(player.realm);
          const fb = faqiBonusOf(player.equipment.weapon);
          let damage = power + playerRealm.power * 0.3;
          damage *= pressureDamageMultiplier(player.realm, this.enemyRealm || 0);
          // V3.20（T9）：意象先手（首回合 +10%）
          damage *= imageryStrikeMultiplier(player.diliAt().hits.length, this.turn);
          damage *= (1 + fb.spell);
          if (player.dao && this.enemyDao) {
            const kc = getKeChi(player.dao, this.enemyDao);
            damage *= (1 + kc.attackBonus);
            if (kc.hasDebuff) this.log.push(`道统克制生效！${kc.desc}`);
          }
          const dealt = this._damageEnemy(damage);
          this.log.push(`你施展 ${displayName}，对 ${this.enemyName} 造成 ${dealt} 伤害`);
        } else if (effectType === 'heal') {
          const heal = (spell?.effect as any)?.value || 10;
          this.playerHp = Math.min(this.playerMaxHp, this.playerHp + heal);
          this.log.push(`你施展 ${displayName}，恢复 ${heal} 生机`);
        } else {
          const shieldValue = (spell?.effect as any)?.value || 0;
          (this as any)._shield = ((this as any)._shield || 0) + shieldValue;
          this.log.push(`你施展 ${displayName}，护盾生效`);
        }
      }

      if (this.enemyHp <= 0) {
        return this._enemyDown();
      }
      return this._afterPlayerAction();
    },

    /** 玩家行动后的收尾：敌方回合 → 胜负判定 → 回合数+1 → CD统一递减 */
    _afterPlayerAction(): 'win' | 'lose' | 'continue' | 'spar_win' | 'spar_lose' {
      this.enemyTurn();
      if (this.mode === 'spar') return this._settleSpar();
      if (this.playerHp <= 0) {
        this.playerHp = 0;
        this.log.push(`你战败了……`);
        this.result = 'lose';
        this.inCombat = false;
        // V3.25（1.5）：斗法败北**落伤**——越阶而败更重（重伤），同阶/低阶为轻伤。
        // ⚠ 此处**无需**再判切磋：上方 `if (this.mode === 'spar') return this._settleSpar();` 已提前返回，
        //   走到这里必为致死战（TS 也据此把 `mode` 收窄为 'hostile'）。
        //   （教训：本 store 的 `isSpar` 是**动作而非 getter**，`!this.isSpar` 恒为 false——
        //    曾因此让落伤代码完全不执行，且断言只报"无伤"、不易察觉。）
        {
          const player = usePlayerStore();
          const overreach = (this.enemyRealm || 0) > player.realm;
          player.inflictInjury(overreach ? 2 : 1, overreach ? '越阶斗法败北' : '斗法败北');
        }
        return 'lose';
      }
      this.turn++;
      this.tickCooldowns();  // V2.9：每回合统一递减（含敌方蓄力回合）
      return 'continue';
    },

    /**
     * V3.10（NPC-23）：敌方生机归零的统一出口。
     * 切磋走收束（不致死、不掉传承），致死去战斗才走 `_win()`（声望/掉落/任务钩子）。
     */
    _enemyDown(): 'win' | 'spar_win' {
      if (this.mode === 'spar') return this._settleSpar('win') as 'spar_win';
      return this._win();
    },

    /**
     * V3.10（NPC-23）：切磋收束——低手即止、永不死人、永不掉传承。
     * 收束条件：任一方生机降至 20% 以下，或达回合上限（按未败者记胜负）。
     * @param forced 由击杀判定直接触发的既有胜负（敌方已空血时传 'win'）
     */
    _settleSpar(forced?: 'win' | 'lose'): 'spar_win' | 'spar_lose' | 'continue' {
      const lowP = Math.max(1, Math.floor(this.playerMaxHp * 0.2));
      const lowE = Math.max(1, Math.floor(this.enemyMaxHp * 0.2));
      const playerLow = this.playerHp <= lowP;
      const enemyLow = this.enemyHp <= lowE;
      const overRounds = this.turn >= (this.sparLimit ?? 30);

      if (!forced && !playerLow && !enemyLow && !overRounds) {
        this.playerHp = Math.max(1, this.playerHp);   // 切磋中虽不致死，但血量照实反映
        this.enemyHp = Math.max(1, this.enemyHp);
        this.turn++;
        this.tickCooldowns();
        return 'continue';
      }
      // 胜负：一方已失手即负；双方同时触底或打满回合，按剩余生机比例判
      let winner: 'win' | 'lose';
      if (forced) winner = forced;
      else if (enemyLow && !playerLow) winner = 'win';
      else if (playerLow && !enemyLow) winner = 'lose';
      else winner = (this.playerHp / this.playerMaxHp) >= (this.enemyHp / this.enemyMaxHp) ? 'win' : 'lose';

      const player = usePlayerStore();
      this.playerHp = Math.max(1, this.playerHp);
      this.enemyHp = Math.max(1, this.enemyHp);
      this.inCombat = false;
      this.result = winner === 'win' ? 'spar_win' : 'spar_lose';
      if (winner === 'win') {
        this.log.push(`你胜了半招，${this.enemyName}收势拱手：「受教了。」`);
      } else {
        this.log.push(`你输了半招，${this.enemyName}收势而立：「再练几年。」`);
      }
      if (this.enemyId) {
        const npc = getNPC(this.enemyId);
        player.adjustNPCRelation(this.enemyId, winner === 'win' ? 3 : 1);
        // V3.13（NPC-26）：记下"交过手"——下次见面对方会提起战绩
        bumpCount(this.enemyId, 'spar'); remember(this.enemyId, 'sparred');
        player.addLog(`【切磋】与${npc?.name || this.enemyName}切磋一场，点到即止。`, 'social');
      }
      return this.result;
    },

    /** 胜利结算（统一出口：奖励+任务钩子+V2.10神通功法掉落） */
    _win(): 'win' {
      const player = usePlayerStore();
      this.enemyHp = 0;
      this.log.push(`${this.enemyName} 战败！你获胜了！`);
      this.result = 'win';
      this.inCombat = false;
      player.gainReputation(5);
      notifyQuest('combat', this.enemyId);  // V2.6：任务进度钩子
      // V3.13（NPC-26）：致死战留下"被杀"记忆（供亲族关系传播 NPC-17 复用）
      if (this.enemyId) {
        remember(this.enemyId, 'killed');
        // 致死战才传播血亲/师友/道侣后果；切磋从不进入 _win。
        propagateNpcDeath(this.enemyId, player.year);
        // V3.20（T8）：致死战**夺权**——败者（多为果位之主）所持权柄尽归胜者，待合道。
        //   ⚠ 只有在 _win（致死战）里才夺取；切磋走不到这里 ⇒ 天然满足「切磋绝不夺取」。
        {
          const world = useWorldStore();
          const got = world.seizeFromLoser(this.enemyId, 'player', player.year);
          if (got > 0) {
            const daoName = this.enemyDao ? (getDaoTong(this.enemyDao)?.name || this.enemyDao) : '其';
            player.addLog(`【夺权】你击杀${this.enemyName}，夺其${daoName}权柄 ${got} 柄——尚未合道，需与时日相磨。`, 'combat');
          }
        }
        // V3.16（NPC-32）：势力首领更迭 + 继承链（司元白死 → 迟尉接位，任务目标随之重定向）
        handleNpcDeathSuccession(this.enemyId, player.year);
      }
      // V2.10：与人物对战胜利——掉落同道未修成的神通功法（原著：胜者得其传承）
      if (this.enemyDao && player.realm >= 9) {
        const dropGf = GONGFA.find(g =>
          g.dao === player.dao
          && g.targetSt
          && !player.gongfaLearned.includes(g.id)
          && !player.shentong.includes(g.targetSt));
        if (dropGf && Math.random() < 0.35) {
          player.learnGongfa(dropGf.id);
          this.log.push(`【缴获】你从对方遗物中寻得《${dropGf.name}》（${dropGf.gradeName}·${dropGf.daoCn}·证「${dropGf.target}」一道神通）！`);
        }
      }
      return 'win';
    },

    /**
     * V3.11（NPC-20/21）敌方回合：技能池已由 `npcCombatProfileOf` 按境界与类型过滤，
     * 辅助技有真实效果（护盾/治疗），法器术法加成接入伤害，伤害基数统一为
     * `power + realm.power × 0.3`，再乘（1 + 法器术法加成）与道统克制。
     */
    enemyTurn() {
      const profile = this.enemyId ? npcCombatProfileOf(this.enemyId, this.enemyRealm) : null;
      const attacks = profile?.attacks || [];
      const supports = profile?.supports || [];
      const faqiSpell = profile?.faqi?.spell || 0;
      const enemyRealm = realmOf(this.enemyRealm || 0);

      // ---- 辅助技择机：未持盾且有护盾/治疗类，约三成概率先护身（有真实效果才进池）----
      const usableSupports = supports.filter(s => (this.spellCooldowns['e_' + s.id] || 0) <= 0);
      const wantShield = (this.enemyShield || 0) <= 0
        && this.enemyHp < this.enemyMaxHp * 0.7
        && usableSupports.length > 0
        && Math.random() < 0.35;
      if (wantShield) {
        const sup = usableSupports[Math.floor(Math.random() * usableSupports.length)];
        this.spellCooldowns['e_' + sup.id] = sup.cd;
        if (sup.kind === 'shield') {
          this.enemyShield = (this.enemyShield || 0) + sup.value;
          this.log.push(`${this.enemyName} 施展 ${sup.name}，身周护持 ${sup.value} 点`);
        } else {
          const healed = Math.min(sup.value, this.enemyMaxHp - this.enemyHp);
          this.enemyHp += healed;
          this.log.push(`${this.enemyName} 施展 ${sup.name}，生机回复 ${healed}`);
        }
        return;
      }

      // ---- 攻击：从**已过滤**的技能池中随机取一招 ----
      const available = attacks.filter(a => (this.spellCooldowns['e_' + a.id] || 0) <= 0);
      if (available.length === 0) {
        // 池空或全在冷却：本命强攻兜底（V3.11：不再用「5% 最大生机」这种与境界无关的口径）
        const per = innateStrikeOf(this.enemyRealm || 0);
        const dmg = Math.floor((per + enemyRealm.power * 0.3) * pressureMeleeMultiplier(this.enemyRealm || 0, usePlayerStore().realm));
        this.playerHp -= dmg;
        this.log.push(`${this.enemyName} 以本命之力强攻，造成 ${dmg} 伤害`);
        return;
      }
      const pick = available[Math.floor(Math.random() * available.length)];
      this.spellCooldowns['e_' + pick.id] = pick.cd;

      let damage = pick.power + enemyRealm.power * 0.3;
      damage *= (1 + faqiSpell);   // V3.11（NPC-21）：NPC 法器接入敌方伤害链
      // V3.15（NPC-22）：境界压制集中由 npc_combat.ts 统一给出。
      damage *= pressureDamageMultiplier(this.enemyRealm || 0, usePlayerStore().realm);

      // 反向克制
      if (this.enemyDao) {
        const player = usePlayerStore();
        if (player.dao) {
          const kc = getKeChi(this.enemyDao, player.dao);
            damage *= (1 + kc.attackBonus);
        }
      }

      let dmg = Math.floor(damage);
      // V2.10：身类神通护盾吸收（一次性池，耗尽为止）
      const shield = (this as any)._shield || 0;
      if (shield > 0) {
        const absorbed = Math.min(shield, dmg);
        (this as any)._shield = shield - absorbed;
        dmg -= absorbed;
        this.log.push(`护持之效吸收 ${absorbed} 点伤害（余 ${dmg > 0 ? dmg : 0}）`);
      }
      this.playerHp -= dmg;
      this.log.push(`${this.enemyName} 施展 ${pick.name}，对你造成 ${dmg} 伤害`);
      // V2.9：CD 递减移至 _afterPlayerAction.tickCooldowns（本回合出手设CD，回合末统一减）
    },

    /**
     * V2.9/V2.10 一键自动战斗：逐回合自动决策直到分出胜负。
     * 决策规则（含神通）：血量<30%优先治疗（命类神通>治疗术）；
     * 否则可用攻击中威力最大者（术类神通>攻击术法）；全CD/灵力不足→普攻。
     * @returns 战报（胜负+回合数+最后若干条日志）
     */
    autoBattle(): { result: 'win' | 'lose' | 'flee' | 'draw' | 'spar_win' | 'spar_lose'; turns: number; report: string[] } {
      if (!this.inCombat) return { result: 'draw', turns: 0, report: ['不在战斗中'] };
      const player = usePlayerStore();
      const MAX_ROUNDS = 200;  // 防死循环保险
      let guard = 0;
      let lastResult: 'win' | 'lose' | 'continue' | 'invalid' | 'spar_win' | 'spar_lose' = 'continue';
      while (guard++ < MAX_ROUNDS) {
        // V2.10：统一行动池——普通术法与神通都折算为 {id, effect, value, cost}
        interface Act { id: string; effect: string; value: number; cost: number }
        const pool: Act[] = [];
        for (const id of player.spells) {
          const sp = getSpell(id);
          if (!sp) continue;
          if ((this.spellCooldowns[id] || 0) > 0 || this.playerMp < sp.cost) continue;
          pool.push({ id, effect: sp.effect?.type || 'damage', value: sp.power, cost: sp.cost });
        }
        for (const id of player.shentong) {
          const st = getShentong(id);
          if (!st) continue;
          const bp = battleParamsOf(st);
          if ((this.spellCooldowns[id] || 0) > 0 || this.playerMp < bp.cost) continue;
          pool.push({ id, effect: battleEffectOf(st.cat), value: bp.value, cost: bp.cost });
        }
        const lowHp = this.playerHp < this.playerMaxHp * 0.3;
        let pick: Act | undefined;
        if (lowHp) {
          // 低血优先：命类神通(recover回血) / 治疗术(heal)
          pick = pool.filter(x => x.effect === 'heal' || x.effect === 'recover').sort((a, b) => b.value - a.value)[0];
        }
        if (!pick) {
          // 优先术类神通(strike 额外攻击) / 攻击术法
          pick = pool.filter(x => x.effect === 'strike' || x.effect === 'damage').sort((a, b) => b.value - a.value)[0];
        }
        if (!pick) {
          // 兜底：护盾/身类等其他可用行动
          pick = pool.filter(x => x.effect !== 'heal' && x.effect !== 'recover')[0] || pool[0];
        }
        lastResult = pick ? this.castSpell(pick.id) : this.basicAttack();
        if (lastResult !== 'continue') break;
      }
      if (guard >= MAX_ROUNDS && lastResult === 'continue') {
        // 保险触发：强制脱离（视为平局脱身）
        this.log.push(`【自动战斗】${MAX_ROUNDS}回合未分胜负，自动脱离战斗。`);
        this.result = 'flee';
        this.inCombat = false;
        return { result: 'flee', turns: this.turn, report: this.log.slice(-8) };
      }
      return {
        result: (this.result as 'win' | 'lose' | 'flee' | 'spar_win' | 'spar_lose') || 'draw',
        turns: this.turn,
        report: this.log.slice(-8),
      };
    },

    /**
     * V3.8：战斗中服用丹药（疗伤类唯一起效之处——战斗生机槽只在此存在）。
     * 服丹须分神，故**用掉一次行动机会**（敌方照常出手）；丹药由 player.useDan 同源判定，此处只处理「扣丹 + 回生 + 让出回合」。
     * @returns 实际回生数值；-1 = 不可用（非战斗中/非疗伤丹/囊中无此丹）
     */
    useDanInCombat(itemId: string): number {
      if (!this.inCombat) return -1;
      const player = usePlayerStore();
      const it = getItem(itemId);
      if (!it || it.category !== 'dan' || it.effect?.type !== 'heal') return -1;
      if (!player.removeItem(itemId, 1)) return -1;
      const before = this.playerHp;
      this.playerHp = Math.min(this.playerMaxHp, this.playerHp + it.effect.value);
      const healed = this.playerHp - before;
      this.log.push(`你服下${it.name}，生机回复 ${healed}。`);
      this._afterPlayerAction();  // 服丹占一次行动，敌方照常出手
      return healed;
    },

    flee(): boolean {
      if (!this.inCombat) return false;
      // V3.10（NPC-23）：切磋不许中途退走——免得把社交场当逃生舱，也避免收束逻辑分支过多
      if (this.mode === 'spar') {
        this.log.push('切磋中途退走，未免失礼。');
        return false;
      }
      // 50%逃跑成功率
      if (Math.random() < 0.5) {
        this.log.push('你成功逃离战斗。');
        this.result = 'flee';
        this.inCombat = false;
        return true;
      } else {
        this.log.push('逃跑失败！');
        this.enemyTurn();
        this.tickCooldowns();  // V2.9：逃跑失败也消耗回合（CD递减，防卡CD）
        return false;
      }
    },

    endCombat() {
      this.inCombat = false;
      this.result = undefined;
      this.mode = 'hostile';
      this.preview = undefined;
      this.log = [];
      (this as any)._shield = 0;  // V2.10：护盾池随战斗重置
    },
  },
});
