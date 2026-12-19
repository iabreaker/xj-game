import { captureSnapshot, slotLabelOf } from './snapshot';
import type { GameSnapshot } from './save';
import { pages } from './wangyue';

// 每局一个独立键。恢复手动槽或存档码后第一次行动另存，绝不回写来源。
const prefix = 'xj_wangyue_1_';
const readFlag = 'xj_wangyue_read';
export function hasReadPrologue() {
  try { return localStorage.getItem(readFlag) === '1'; } catch { return false; }
}
export function readChapter(key: string): GameSnapshot | null {
  try {
    if (!key.startsWith(prefix)) return null;
    const data = JSON.parse(localStorage.getItem(key) || 'null')?.data;
    return data?.player?.wangyue ? data : null;
  } catch { return null; }
}
export function chapterList() {
  const rows: { key: string; label: string; savedAt: number }[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key?.startsWith(prefix)) continue;
      const snap = readChapter(key);
      if (!snap || !pages[snap.player.wangyue!.node]) continue;
      const c = snap.player.wangyue!, j = c.journey;
      const where = j ? ({ask:'追问秋阳',hill:'后山备战',battle:'长虫伏击',reward:'山院交差',
        home:snap.player.realm===7?'一气初成':'山院春秋',training:'练气行舟',forge:'筑基准备',end:'仙基初成',pass:'筑基守关',summit:'筑基巅峰'})[j.stage] : pages[c.node].title;
      rows.push({ key, label: snap.player.name + ' · ' + where + ' · 第' + snap.player.year + '年', savedAt: snap.savedAt });
    }
  } catch { /* 受限环境仍可用存档码。 */ }
  return rows.sort((a, b) => b.savedAt - a.savedAt);
}
export function checkpoint(key = ''): string {
  const data = captureSnapshot();
  if (!data.player.wangyue) return '';
  try {
    if (!key.startsWith(prefix)) key = prefix + Date.now() + '_' + Math.random().toString(36).slice(2);
    localStorage.setItem(key, JSON.stringify({ label: slotLabelOf(), data }));
    if (data.player.wangyue.question) localStorage.setItem(readFlag, '1');
    return key;
  } catch { return ''; }
}
export function forgetChapter(key: string) {
  if (!key.startsWith(prefix)) return;
  try { localStorage.removeItem(key); } catch { /* 刷新后仍显示未删除的记录 */ }
}
