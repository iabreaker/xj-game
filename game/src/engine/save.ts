/**
 * engine/save.ts — 存档系统（本地 IndexedDB 槽位 + 云存档码）
 *
 * V3.22（A0-1）：**存档载荷从「裸 PlayerState」升级为「GameSnapshot」**。
 *
 * 背景（为什么必须升级而不是直接接线旧槽位 API）：
 *   槽位四件套（saveToSlot/loadFromSlot/listSaves/deleteSave）此前零引用，看着"接上就行"，
 *   但它只存 PlayerState；而线上唯一在跑的存档码是把 `factionRuntimes` / `npcRuntimes` /
 *   `dynamicNPCs` **拼在顶层**再导出的。直接接线会原地复现 V3.10 测评的三条 P1 缺陷：
 *     · BUG-01 时间不随档（`time.year/season` 是独立 state）⇒ 读档时空撕裂
 *     · BUG-02 `questProgress` 被新局残留污染（`$patch` 对嵌套对象是**合并**而非替换）
 *     · BUG-03 世界/事件调度状态不随档 ⇒ 已处置的定点大事件重复触发
 *   故本文件的载荷改为「快照」，并把**打包/恢复收敛到 `engine/snapshot.ts` 的两函数**
 *   （存档码、槽位存档、自动存档三者共用），不再允许各调用点自己拼一套。
 *
 * 兼容性：本文件**不依赖任何 store**（只出类型与 IO），旧格式（顶层即 PlayerState 字段）
 *   由 `engine/snapshot.ts normalizeSnapshot()` 兼容读取 ⇒ `XJ1.` 旧档可继续导入。
 */
import type { PlayerState } from '@/stores/types';
import type { Track } from '@/engine/track';

const DB_NAME = 'xuanjian_wendao';
const STORE_NAME = 'saves';
/** V3.22：槽位记录结构变更（新增 label/savedAt），但 objectStore 与 keyPath 未变，无需升版本 */
const DB_VERSION = 1;

/** 世界状态快照（席位 / 权柄 / 灵氛转象）——此前完全不入档 */
export interface WorldSnapshot {
  /** 无此字段的旧档由 world.hydrate 恢复为原著剧本。 */
  track?: Track;
  currentScene?: string;
  currentSubScene?: string | null;
  seats?: unknown;
  authorities?: unknown;
  sceneImageryShift?: Record<string, { tags: string[]; untilYear: number; note?: string }>;
}

/** 历法快照（`time` store 是独立 state，不入档就会出现"时空撕裂"） */
export interface TimeSnapshot {
  year: number;
  season: number;
  month: number;
  day: number;
}

/**
 * 存档快照。**这是唯一被持久化的结构**。
 *
 * ⚠ 刻意保留顶层索引签名：V3.21 及以前的载荷把玩家字段直接放在顶层
 * （`check:npc` 的存档断言即按该口径读 `restored.npcRuntimes`），
 * 故新结构同样把 npcRuntimes / dynamicNPCs 放**顶层**，二者形状一致 ⇒ 旧断言无需改写。
 */
export interface GameSnapshot {
  /** 快照格式版本：1 = V3.22（A0）起；旧档兼容读入时标 0 */
  v: number;
  savedAt: number;
  /** 生成时的游戏版本（供未来结构迁移判定） */
  saveVersion: string;
  /** 玩家状态（**不含** npcRuntimes / dynamicNPCs —— 二者在顶层） */
  player: PlayerState;
  factionRuntimes?: Record<string, unknown>;
  /** NPC 运行时快照（随档携带，否则读一次档百年家族史归零） */
  npcRuntimes?: Record<string, unknown>;
  /** 动态 NPC 静态定义（婚育新生等） */
  dynamicNPCs?: unknown[];
  world?: WorldSnapshot;
  time?: TimeSnapshot;
  /** 静默推演期间被顺延的待决事件 id（恢复后经 findEventById 回填） */
  deferredEventIds?: string[];
  /** 旧格式兼容：顶层可能直接是 PlayerState 字段 */
  [k: string]: unknown;
}

interface SaveSlot {
  id: number;
  /** 槽位标签（角色名 · 第 N 年 · 境界）——列表直接渲染，无须解包 data */
  label: string;
  savedAt: number;
  data: GameSnapshot;
}

/** 自动档槽位号（A0-3）。手动档为 1~3，由 UI 直接列举，故不再导出一份常量表。 */
export const AUTO_SAVE_SLOT = 0;


let dbPromise: Promise<IDBDatabase> | null = null;
/**
 * 本地槽位存储是否已确认不可用（一次性判定，避免每次操作都等超时）。
 *
 * V3.22（离线版实测）：**`file://` 下 Chrome 会静默挂起 `indexedDB.open()`**——
 * 既不触发 `onsuccess` 也不触发 `onerror`（headless 实测 3 秒无任何回调）。
 * 没有超时保护时，`saveToSlot()` 会永远 await 下去，「保存」按钮就永久停在"正在保存…"
 * ——正是本项目最忌讳的"点了没反应"。故此处给 open 加超时，并把失败结果**缓存**下来：
 * 第一次付出超时代价，之后所有槽位操作立即失败，由 UI 如实告知"当前环境不支持本地槽位"。
 */
let dbUnavailable = false;

/** IndexedDB 打开超时（ms） */
const OPEN_TIMEOUT_MS = 1500;

function withTimeout<T>(p: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label} 超时（${ms}ms）`)), ms);
    p.then(
      (v) => { clearTimeout(timer); resolve(v); },
      (e) => { clearTimeout(timer); reject(e); },
    );
  });
}

function openDB(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  if (dbUnavailable) return Promise.reject(new Error('本地槽位存储不可用'));
  if (typeof indexedDB === 'undefined') {
    dbUnavailable = true;
    return Promise.reject(new Error('IndexedDB not available'));
  }
  const raw = new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onerror = () => reject(req.error);
    req.onsuccess = () => resolve(req.result);
    req.onupgradeneeded = (e) => {
      const db = (e.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
  });
  dbPromise = withTimeout(raw, OPEN_TIMEOUT_MS, 'indexedDB.open').catch((e) => {
    dbUnavailable = true;
    dbPromise = null;
    throw e;
  });
  return dbPromise;
}

/**
 * 本地槽位存储是否可用（UI 据此如实告知玩家）。
 * `file://` 打开的离线版会返回 false —— 此时**手动槽位不可用，但自动档仍会写入 localStorage**（见下）。
 */
export async function isSlotStorageAvailable(): Promise<boolean> {
  if (typeof indexedDB === 'undefined') return false;
  try {
    await openDB();
    return true;
  } catch {
    return false;
  }
}

// ============================================================================
// localStorage 兜底（V3.22 离线版实测后新增）
//
// 实测（headless Chrome，file://）：`localStorage` **可用**，而 `indexedDB.open()` 在任何
// 预算下都不触发回调（既不 success 也不 error）。若不做兜底，「双击即玩」的离线版将
// **完全无法持久化** —— 这与本版"挂机推演、少操作"的方向正相反（挂机越省操作，丢档越致命）。
//
// 口径：IndexedDB 不可用时，**只有自动档（槽位 0）改走 localStorage**；手动三档保持不可用并由
// UI 如实告知。只兜自动档而非全部槽位 —— localStorage 无事务、单一键值空间、容量约 5MB，
// 承载"最近一次自动进度"合适，做多槽位不合适。
// ============================================================================
const LS_AUTO_KEY = 'xj_autosave_v1';

function lsAvailable(): boolean {
  try {
    if (typeof localStorage === 'undefined' || !localStorage) return false;
    const k = '__xj_ls_probe__';
    localStorage.setItem(k, '1');
    const okLs = localStorage.getItem(k) === '1';
    localStorage.removeItem(k);
    return okLs;
  } catch {
    return false;
  }
}

/** 自动档的 localStorage 写入（返回是否成功） */
function lsWriteAuto(label: string, data: GameSnapshot): boolean {
  try {
    localStorage.setItem(LS_AUTO_KEY, JSON.stringify({ label, savedAt: Date.now(), data }));
    return true;
  } catch (e) {
    console.error('自动档（localStorage）保存失败:', e);
    return false;
  }
}

/** 自动档的 localStorage 读取（含元信息） */
function lsReadAuto(): { label: string; savedAt: number; data: GameSnapshot } | null {
  try {
    const raw = localStorage.getItem(LS_AUTO_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && parsed.data ? parsed : null;
  } catch {
    return null;
  }
}

export async function saveToSlot(slotId: number, label: string, data: GameSnapshot): Promise<boolean> {
  try {
    const db = await openDB();
    return new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const slot: SaveSlot = { id: slotId, label, savedAt: Date.now(), data };
      const req = store.put(slot);
      req.onsuccess = () => resolve(true);
      req.onerror = () => resolve(false);
    });
  } catch (e) {
    // IndexedDB 不可用（典型：file:// 离线版）时，**自动档**退到 localStorage
    if (slotId === AUTO_SAVE_SLOT && lsAvailable()) return lsWriteAuto(label, data);
    // 已知不可用（file://）时不刷控制台，由 UI 统一告知
    if (!dbUnavailable) console.error('保存失败:', e);
    return false;
  }
}

export async function loadFromSlot(slotId: number): Promise<GameSnapshot | null> {
  try {
    const db = await openDB();
    return new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(slotId);
      req.onsuccess = () => {
        const slot = req.result as SaveSlot | undefined;
        resolve((slot?.data as GameSnapshot) || null);
      };
      req.onerror = () => resolve(null);
    });
  } catch (e) {
    if (slotId === AUTO_SAVE_SLOT) return lsReadAuto()?.data || null;
    if (!dbUnavailable) console.error('读取失败:', e);
    return null;
  }
}

/** 槽位元信息（列表渲染用，不含 data，避免长列表反复解包大对象） */
export interface SaveSlotMeta {
  id: number;
  label: string;
  savedAt: number;
}

/**
 * 列出全部槽位元信息（按槽号升序）。
 * 兼容旧记录字段名（`name`/`timestamp`）——该功能虽为零引用的死 API，但开发机上可能留有旧记录。
 */
export async function listSaves(): Promise<SaveSlotMeta[]> {
  try {
    const db = await openDB();
    return new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const rows = (req.result as (SaveSlot & { name?: string; timestamp?: number })[]) || [];
        resolve(
          rows
            .map(r => ({
              id: r.id,
              label: r.label ?? r.name ?? '旧档',
              savedAt: r.savedAt ?? r.timestamp ?? 0,
            }))
            .sort((a, b) => a.id - b.id),
        );
      };
      req.onerror = () => resolve([]);
    });
  } catch (e) {
    // IndexedDB 不可用：若 localStorage 里有自动档，也列出来（否则离线版玩家看不到任何可读进度）
    const ls = lsAvailable() ? lsReadAuto() : null;
    return ls ? [{ id: AUTO_SAVE_SLOT, label: ls.label, savedAt: ls.savedAt }] : [];
  }
}

export async function deleteSave(slotId: number): Promise<boolean> {
  try {
    const db = await openDB();
    return new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.delete(slotId);
      req.onsuccess = () => resolve(true);
      req.onerror = () => resolve(false);
    });
  } catch (e) {
    if (slotId === AUTO_SAVE_SLOT && lsAvailable()) {
      try { localStorage.removeItem(LS_AUTO_KEY); return true; } catch { return false; }
    }
    return false;
  }
}

// ===== 云存档码（V3.0 增强：XJ1版本头 + FNV校验和 + log裁剪压缩，兼容旧裸base64码） =====

const CODE_PREFIX = 'XJ1.';
const LOG_KEEP = 50; // 存档码仅保留最近50条日志（压缩体积）

/** FNV-1a 32bit校验和（十六进制8位） */
function fnv1a(str: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = (h * 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

function toB64(s: string): string {
  if (typeof btoa !== 'undefined') return btoa(unescape(encodeURIComponent(s)));
  return (globalThis as any).Buffer.from(s, 'utf-8').toString('base64');
}
function fromB64(s: string): string {
  if (typeof atob !== 'undefined') return decodeURIComponent(escape(atob(s)));
  return (globalThis as any).Buffer.from(s, 'base64').toString('utf-8');
}

/**
 * 导出云存档码：XJ1.<校验和>:<base64(裁剪log的JSON)>
 * V3.22（A0-1）：入参放宽为「快照 **或** 旧格式裸 PlayerState」——旧格式（顶层即玩家字段）
 *   照旧可用（`check:npc` 的存档断言仍以该形状构造载荷），仅 log 裁剪位置按形状分流。
 */
export function exportSaveCode(data: GameSnapshot | PlayerState): string {
  const raw = { ...(data as Record<string, unknown>) };
  if (raw.player && typeof raw.player === 'object') {
    const p = raw.player as PlayerState;
    raw.player = { ...p, log: (p.log || []).slice(0, LOG_KEEP) };
  } else {
    raw.log = ((raw.log as PlayerState['log']) || []).slice(0, LOG_KEEP);
  }
  const json = JSON.stringify(raw);
  const b64 = toB64(json);
  return `${CODE_PREFIX}${fnv1a(b64)}:${b64}`;
}

/**
 * 导入云存档码：支持 XJ1.新版（校验和验证）与旧版裸 base64。
 * 返回**原样解析结果**（快照或旧格式裸状态），由 `normalizeSnapshot()` 统一归一 —— 这样
 * `restored.npcRuntimes` 之类的旧口径读取仍然成立。
 */
export function importSaveCode(code: string): GameSnapshot | null {
  try {
    const trimmed = code.trim();
    let b64 = trimmed;
    if (trimmed.startsWith(CODE_PREFIX)) {
      // 新格式：XJ1.<hash>:<b64>
      const rest = trimmed.slice(CODE_PREFIX.length);
      const sep = rest.indexOf(':');
      if (sep < 0) return null;
      const hash = rest.slice(0, sep);
      b64 = rest.slice(sep + 1);
      if (fnv1a(b64) !== hash) {
        console.error('存档码校验失败：内容损坏或被篡改');
        return null;
      }
    }
    const data = JSON.parse(fromB64(b64)) as GameSnapshot & Partial<PlayerState>;
    if (!data || typeof data !== 'object') return null;
    // 形状校验：新格式看 payload.player，旧格式看顶层 realm/name
    const okNew = !!data.player && typeof data.player.name === 'string';
    const okOld = typeof data.realm === 'number' && typeof data.name === 'string';
    if (!okNew && !okOld) return null;
    return data as GameSnapshot;
  } catch (e) {
    console.error('存档码解析失败:', e);
    return null;
  }
}
