/**
 * world.ts — 世界/场景状态管理
 */
import { defineStore } from 'pinia';
import { usePlayerStore } from './player';
import { useTimeStore } from './time';
import { SCENES, getScene, canEnter, normalizeSubSceneId, type Scene, type SubScene } from '@/data/scenes';
import { getNPCsByLocation } from '@/data/npcs';
import { notifyQuest } from '@/engine/quest_hooks';
import { closeAllModals } from '@/engine/modalStack';
// V3.22（A0-1）：世界状态入档（只借类型，运行期零依赖——type-only import 会被完全擦除）
import type { WorldSnapshot } from '@/engine/save';
// V3.18（T4）：果位席位注册表——世界状态，随档持久化
import { buildInitialSeats, type SeatRegistry, type SeatType } from '@/data/seats';
import { claimSeat as claimSeatIn, releaseSeatsOf, seatSummaryText, seatAvailable as seatFreeIn } from '@/engine/seat';
// V3.26（阶段 D / D1）：世界轨道（判据与文案在 engine/track.ts，避免循环引用）
import { normalizeTrack, setTrackRuntime } from '@/engine/track';
// V3.20（T8）：权柄流转（果位衍生的位格，可夺取 / 合道 / 释放）
import {
  buildInitialAuthorities, seizeFromLoser, releaseAuthoritiesOf, tickAuthorities,
  daoVitality as daoVitalityOf, authoritySummaryOf, claimsOf, type AuthorityRegistry,
} from '@/engine/authority';

export const useWorldStore = defineStore('world', {
  state: () => {
    // 先在闭包里建一次席位表，再由它派生权柄表的初始归属（果位之主即权柄之主）。
    // ⚠ 不能放模块级常量：state 必须每次调用都是**新对象**，否则「新开一局」会复用上一局的世界记忆。
    const seats = buildInitialSeats(1);
    return {
      /**
       * V3.26（阶段 D / D1）：**世界轨道**——'A' 原著剧本 / 'B' 推演架空。
       * **必须在此声明**（铁律 1）：Pinia `$state` 只含初始化时的键，否则存档静默丢轨道。
       * 旧档无此键 ⇒ 归一化为 'A'（见 `engine/track.ts::normalizeTrack`），保证旧档行为不变。
       */
      track: 'A' as 'A' | 'B',
      currentScene: 'wangyue_home' as string,
      currentSubScene: null as string | null,
      timeOfDay: 'morning' as 'morning' | 'noon' | 'evening' | 'night',
      isFullMoon: false,
      /**
       * V3.18（T4）：果位席位注册表（58 道 × 正 1 / 余 3 / 闰 6）。
       * **必须在此声明**：Pinia `$state` 只含初始化时的键 ⇒ 否则存档静默丢席位（世界失去记忆）。
       * 开局占用来自 `data/seats.ts SEAT_SEED`（用户裁决：按 GDD-09 §2.2 年表重排）。
       */
      seats: seats as SeatRegistry,
      /**
       * V3.20（T8）：权柄注册表（58 道 × 6 柄【推】）。
       * 初始化：**果位占位者自动持本道全部 6 柄 integrated**，其余 free。
       * 同样必须在此声明，否则存档丢权柄。
       */
      authorities: buildInitialAuthorities(
        (dao: string) => (seats[dao]?.positive?.holderId as string | null) ?? null,
      ) as AuthorityRegistry,
      /**
       * V3.20（T9）：灵氛转象——某场景的意象被大事件/时限改写（原著：石塘一年半载转【甲乙形】）。
       * `{ tags, untilYear }`：`untilYear` 到期后自动失效、回落到场景固有 `imagery`。
       * ⚠ 只由显式事件写入；**禁止据场景文案反推意象**（铁律 12 同精神）。
       */
      sceneImageryShift: {} as Record<string, { tags: string[]; untilYear: number; note?: string }>,
    };
  },

  getters: {
    scene(): Scene | undefined {
      return getScene(this.currentScene);
    },
    subScene(): SubScene | undefined {
      if (!this.currentSubScene || !this.scene?.subScenes) return undefined;
      return this.scene.subScenes.find(s => s.id === this.currentSubScene);
    },
    npcsInScene: (s) => {
      return getNPCsByLocation(s.currentScene);
    },
    availableExits(): Scene[] {
      if (!this.scene) return [];
      return this.scene.exits
        .map(id => getScene(id))
        .filter((s): s is Scene => !!s);
    },
    /** V3.18（T4）：某道席位摘要（UI 用） */
    seatSummary: (s) => (dao: string) => seatSummaryText(s.seats, dao),
    /** V3.20（T8）：道势【推】（60~140）——修炼/求金/NPC 破境意愿的共同消费点 */
    daoVitality: (s) => (dao: string) => daoVitalityOf(s.authorities, dao, !!s.seats?.[dao]?.positive?.holder),
    /** V3.20（T8）：某道权柄状态摘要（UI 用） */
    authoritySummary: (s) => (dao: string) => authoritySummaryOf(s.authorities, dao),

    /**
     * V3.20（T9）：场景**生效**意象——灵氛转象（未过期）优先于固有意象。
     * 判定顺序即口径：shift（未过期）> 固有 imagery；过期 shift 视为不存在。
     */
    effectiveImageryOf: (s) => (sceneId: string): string[] => {
      const shift = s.sceneImageryShift?.[sceneId];
      const year = useTimeStore().year;
      if (shift && shift.untilYear >= year && shift.tags?.length) return shift.tags;
      const sc = getScene(sceneId);
      return (sc?.imagery as string[] | undefined) || [];
    },
  },

  actions: {
    /**
     * V3.18（T4）：登位（唯一写入口）。返回 false = 席位已满，调用方必须给玩家可见反馈。
     */
    claimSeat(dao: string, seat: SeatType, holder: string, year: number, holderId = 'player'): boolean {
      return claimSeatIn(this.seats, dao, seat, holder, year, holderId);
    },
    /** V3.18（T4）：席位是否还空着（求金前置判定用） */
    seatAvailable(dao: string, seat: SeatType): boolean {
      return seatFreeIn(this.seats, dao, seat);
    },
    /**
     * V3.18（T4）：占位者身故 → 释放其全部席位（**死亡出口**，由 succession 调用）。
     * @returns 释放席位数
     */
    releaseSeats(holderIdOrName: string): number {
      return releaseSeatsOf(this.seats, holderIdOrName);
    },

    // ===== V3.20（T8）：权柄流转（唯一写入口）=====
    /**
     * 夺取败者全部权柄（**只应由致死战调用**——切磋绝不夺取，铁律 11 同纪律）。
     */
    seizeFromLoser(loserId: string, winnerId: string, year: number): number {
      return seizeFromLoser(this.authorities, loserId, winnerId, year);
    },
    /** 持有者身故且无人夺取 → 权柄复归 free（与席位释放同事务） */
    releaseAuthorities(holderIdOrName: string): number {
      return releaseAuthoritiesOf(this.authorities, holderIdOrName);
    },
    /** 年度合道 tick：seized → integrated（同道当年 / 跨道十年）。只处理 seized（性能纪律） */
    tickAuthorities(year: number, daoOf: (holder: string) => string | undefined): { integrated: number; touched: number } {
      return tickAuthorities(this.authorities, year, daoOf);
    },
    /** 某人持有的权柄（UI：玩家权柄常驻显示 / 合道进度） */
    claimsOf(holder: string): string[] {
      return claimsOf(this.authorities, holder);
    },

    /**
     * V3.21（T11）：玩家**兼持**的余位/闰位席数（正位不计——「持果而兼余」的正位是本，余闰才叫兼）。
     * 用于道胎成算的席位加码（每席 +4%，至多 4 席）。
     */
    playerExtraSeatCount(): number {
      let n = 0;
      for (const dao of Object.keys(this.seats || {})) {
        const s = (this.seats as Record<string, { residual?: { holderId?: string | null }[]; intercalary?: { holderId?: string | null }[] }>)[dao];
        n += (s?.residual || []).filter(x => x?.holderId === 'player').length;
        n += (s?.intercalary || []).filter(x => x?.holderId === 'player').length;
      }
      return n;
    },
    /**
     * V3.26（阶段 D / D1）：显式设置世界轨道。
     * ⚠ **只允许在开局设定**——已开局（`player.year > 1`）或已有任务进度时拒绝，
     *   这是裁决 2「轨道是世界口径、不可中途切换」的**强制**而非约定。
     * @returns 是否接受本次设置
     */
    setTrack(track: 'A' | 'B'): boolean {
      if (this.track === track) return true;
      const p = usePlayerStore();
      const started = (p.year || 1) > 1 || Object.keys(p.questProgress || {}).length > 0;
      if (started) return false;
      this.track = track;
      setTrackRuntime(track);          // 同步模块级运行时（分流点据此判断）
      return true;
    },
    /** 旧档兼容：读档后把未知/缺失轨道归一化为 'A'（`engine/track.ts`） */
    normalizeTrackField(): void {
      this.track = normalizeTrack(this.track);
      setTrackRuntime(this.track);     // 读档后必须同步，否则分流点仍按上一局轨道判
    },

    /** V3.21（T11）：某持有者**已合道**的权柄数（跨道未满十年者不算） */
    integratedAuthorityCountOf(holder: string): number {
      const reg = this.authorities as Record<string, { holder: string | null; status: string }> | undefined;
      if (!reg) return 0;
      return Object.keys(reg).filter(id => reg[id].holder === holder && reg[id].status === 'integrated').length;
    },

    // ===== V3.20（T9）：灵氛转象（唯一写入口）=====
    /**
     * 改写某场景的意象（灵氛转象）。只应由**显式事件**调用。
     * @param untilYear 失效年份（含）；到期后 `effectiveImageryOf` 自动回落固有意象
     */
    shiftSceneImagery(sceneId: string, tags: string[], untilYear: number, note?: string): void {
      if (!sceneId || !tags?.length) return;
      this.sceneImageryShift = { ...(this.sceneImageryShift || {}), [sceneId]: { tags: [...tags], untilYear, note } };
    },
    /** 清除转象（回到固有意象） */
    clearSceneImageryShift(sceneId: string): void {
      const next = { ...(this.sceneImageryShift || {}) };
      delete next[sceneId];
      this.sceneImageryShift = next;
    },

    /**
     * V3.22（A0-1）：从存档恢复世界状态。
     *
     * 为什么需要它：`seats` / `authorities` / `sceneImageryShift` / `currentScene` 都住在
     * 本 store，而存档路径此前只序列化 `player.$state` + 势力/NPC 运行时 ⇒ **世界状态完全不入档**，
     * 读一次档就"世界失忆"（席位与权柄归零、灵氛转象丢失、回到望月湖）。
     * 缺项一律回落开局值；`currentScene` 缺失（旧档）时以玩家所在地兜底。
     */
    hydrate(data?: WorldSnapshot, fallbackScene?: string) {
      const baseSeats = data?.seats as SeatRegistry | undefined;
      this.seats = baseSeats && Object.keys(baseSeats).length
        ? baseSeats
        : buildInitialSeats(1);
      const baseAuth = data?.authorities as AuthorityRegistry | undefined;
      this.authorities = baseAuth && Object.keys(baseAuth).length
        ? baseAuth
        : buildInitialAuthorities((dao: string) => (this.seats[dao]?.positive?.holderId as string | null) ?? null);
      this.sceneImageryShift = data?.sceneImageryShift || {};
      this.currentScene = data?.currentScene || fallbackScene || 'wangyue_home';
      // V3.30：子场景 id 全局唯一化后，旧档里的裸 id 需按「所属场景」还原；
      // 还原不到则安全落回 null（详见 data/scenes.ts 的 normalizeSubSceneId 注释）
      this.currentSubScene = normalizeSubSceneId(data?.currentSubScene, this.currentScene);
    },

    moveTo(sceneId: string): boolean {
      const player = usePlayerStore();
      const target = getScene(sceneId);
      if (!target) {
        player.addLog('找不到该场景', 'system');
        return false;
      }
      if (!canEnter(sceneId, player.realm)) {
        player.addLog(`境界不足（需 ${realmOf(target.realmReq).name}）`, 'system');
        return false;
      }
      if (!player.spendAp(target.actionCost)) return false;
      closeAllModals();  // V3.4：切换场景强制清理弹窗（T-001/T-006）
      this.currentScene = sceneId;
      this.currentSubScene = null;
      player.moveTo(sceneId);
      notifyQuest('enter_scene', sceneId);  // V2.6：任务进度钩子
      return true;
    },

    enterSubScene(subId: string) {
      closeAllModals();  // V3.4：进入子场景清理弹窗
      this.currentSubScene = subId;
      notifyQuest('enter_scene', subId);  // V2.6：子场景亦入任务触发（如祠堂citang/坊市fangshi）
    },

    exitSubScene() {
      this.currentSubScene = null;
    },

    // V3.7：按早晚推进（advanceTime）已移除——昼夜并入季节，推演只保留「按季 / 按年」。
    //   相应的时间条件加成改判季节（见 getCultBonus）；timeOfDay 字段仅存活存档兼容。

    getCultBonus(dao: string): number {
      const s = this.scene;
      if (!s?.daoBonus) return 0;
      if (s.daoBonus.dao !== dao) return 0;
      // V3.7：昼夜不再轮转 ⇒ 时间条件改判季节（夜 → 冬、昼 → 夏），
      //   保持原先「四时之中仅一季相宜」的加成强度（1/4 时间）
      if (s.daoBonus.time) {
        const season = useTimeStore().season;
        if (s.daoBonus.time === 'night' && season !== 3) return 0;
        if (s.daoBonus.time === 'day' && season !== 1) return 0;
      }
      return s.daoBonus.bonus;
    },
  },
});

// 避免循环引用：从realms引入
import { realmOf } from '@/data/realms';
