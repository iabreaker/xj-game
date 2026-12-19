/**
 * stores/faction.ts — 势力关系运行时（V3.5 重构）
 *
 * V3.5（需求 4.2）：**取消「势力交际」**——不再提供交好/进贡/疏远/通商/联姻/结盟/求援/宝库求宝等交互动作，
 *   「势力交际」页改为只读的「天下态势」（见 components/FactionPanel.vue + data/world_situation.ts）。
 *   本 store 从此只保留两件事：
 *     1. 每方势力的**关系好感**（goodwill）——供世界事件声明与世界演化写入/读取（如落霞山仙旨、青池宗权柄更迭）；
 *     2. 岁入结算——只余「家族俸禄 / 宗门例务」稳定产出，外交岁入随势力交际一并移除。
 * 兼容：FactionRuntime 保留 alliance/tradeRoute/marriage 字段（旧存档仍可解析），但不再有写入路径。
 */
import { defineStore } from 'pinia';
import { usePlayerStore } from './player';
import { getFaction } from '@/data/factions';
import { getFactionConfig, normalizeFactionId } from '@/data/faction-config';

export interface FactionRuntime {
  goodwill: number;      // 关系好感（原著口径）
  alliance: boolean;     // 【已停用】旧档兼容位
  tradeRoute: boolean;   // 【已停用】旧档兼容位
  marriage: boolean;     // 【已停用】旧档兼容位
  treasureCount: number; // 【已停用】旧档兼容位
}

/** 岁入：家族俸禄 / 宗门例务（外交岁入已随势力交际移除） */
export function stipendOf(factionId: string): number {
  const cfg = getFactionConfig(normalizeFactionId(factionId));
  return cfg?.type === 'family' ? 20 : 15;
}

function emptyRuntime(goodwill: number): FactionRuntime {
  return { goodwill, alliance: false, tradeRoute: false, marriage: false, treasureCount: 0 };
}

export const useFactionStore = defineStore('faction', {
  state: () => ({
    runtimes: {} as Record<string, FactionRuntime>,
  }),

  getters: {
    /** 当前所有已知势力的好感快照（天下态势只读展示用） */
    goodwillMap(): Record<string, number> {
      const out: Record<string, number> = {};
      for (const id in this.runtimes) out[id] = this.runtimes[id].goodwill;
      return out;
    },
  },

  actions: {
    rtOf(id: string): FactionRuntime {
      if (!this.runtimes[id]) {
        const f = getFaction(id);
        this.runtimes[id] = emptyRuntime(f?.goodwill ?? 0);
      }
      // 旧存档兼容：抹平已移除的 removed 字段
      const rt = this.runtimes[id] as any;
      if (rt.removed !== undefined) delete rt.removed;
      return this.runtimes[id];
    },

    goodwillOf(id: string): number {
      return this.rtOf(id).goodwill;
    },

    /** 好感→关系档位（原著口径：≥8同盟 ≥3亲密 ≥2交好 ≥1友善 0中立 -1紧张 <-1敌对） */
    stanceOf(id: string): string {
      const gw = this.goodwillOf(id);
      if (gw >= 8) return '同盟';
      if (gw >= 3) return '亲密';
      if (gw >= 2) return '交好';
      if (gw >= 1) return '友善';
      if (gw >= 0) return '中立';
      if (gw >= -1) return '紧张';
      return '敌对';
    },

    /** 世界事件声明写入好感（唯一写入路径：天下演化，非玩家交互） */
    adjustGoodwill(id: string, delta: number): number {
      const rt = this.rtOf(id);
      rt.goodwill += delta;
      return rt.goodwill;
    },

    /** 年结算：家族俸禄 / 宗门例务（V3.4 T-008 稳定产出；V3.5 起不含外交岁入） */
    yearlyIncome(): number {
      if (usePlayerStore().wangyue) return 0;
      const player = usePlayerStore();
      const stipend = stipendOf(player.faction || 'lijia');
      if (stipend > 0) {
        player.lingshi += stipend;
        player.addLog(`岁入结算：${stipend >= 20 ? '家族俸禄' : '宗门例务'}+${stipend}灵石`, 'event');
      }
      return stipend;
    },

    /**
     * V3.9：季度岁入——俸禄/例务**按季发放**（用户需求 3）。
     * 每季 = 岁入 ÷ 4（四舍五入）：家族 20/年 → 5/季；宗门 15/年 → 4/季（年 16，与原口径仅差 1 灵石）。
     * 意义：长程挂机不再是「年末才见钱」，推演期间现金持续缓入；也让季度结算有实感。
     */
    quarterlyIncome(): number {
      if (usePlayerStore().wangyue) return 0;
      const player = usePlayerStore();
      const stipend = stipendOf(player.faction || 'lijia');
      if (stipend <= 0) return 0;
      const q = Math.max(1, Math.round(stipend / 4));
      player.lingshi += q;
      player.addLog(`季度岁入：${stipend >= 20 ? '家族俸禄' : '宗门例务'}+${q}灵石`, 'event');
      return q;
    },

    /** 持久化（存档时由 player.$state.factionRuntimes 携带） */
    persist(): Record<string, FactionRuntime> {
      return JSON.parse(JSON.stringify(this.runtimes));
    },

    /** 从存档恢复（兼容旧档：缺省新字段，抹平 removed） */
    hydrate(data?: Record<string, Partial<FactionRuntime> & { removed?: boolean }>) {
      this.runtimes = {};
      if (!data) return;
      for (const id in data) {
        const raw = data[id] as any;
        this.runtimes[id] = {
          goodwill: raw.goodwill ?? getFaction(id)?.goodwill ?? 0,
          alliance: !!raw.alliance,
          tradeRoute: !!raw.tradeRoute,
          marriage: !!raw.marriage,
          treasureCount: raw.treasureCount ?? 0,
        };
      }
    },
  },
});
