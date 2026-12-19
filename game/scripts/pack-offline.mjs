#!/usr/bin/env node
/**
 * pack-offline.mjs — 把 `dist-offline/` 打包成**可直接分发**的 zip（V3.30 新增）
 *
 * 【为什么需要它】
 * 离线版是"一级交付渠道"，交付形态是「**整个目录**（index.html + N 张场景图）一起发」。
 * 手工压缩容易压错层级（顶层多/少一层）、漏图、或把无关文件塞进去；且"更新离线包"是个**会重复**的动作。
 * 故固化成一条命令：`npm run pack:offline`（前置：`npm run build:offline`）。
 *
 * 【为什么自己写 ZIP 而不是引依赖】
 * Node 标准库没有 ZIP 写入能力（只有 `zlib` 的 deflate/CRC），而本项目**不引入新依赖**
 * （见 `docs/DEVELOPER_GUIDE.md §10`：沙箱内 npm install 易挂起）。ZIP 的 STORE/DEFLATE 两种最小写法
 * 只需几十行，且**本脚本的正确性由 Python `zipfile` 独立复验**（见 `check:offline` 之外的交叉验证流程）。
 *
 * 【结构约定】
 * - 顶层恒定一层目录：`xuanjian-wendao-offline-<version>/` —— 解压不会散落一地，
 *   且**目录名用纯 ASCII**，避免个别解压工具把中文名弄乱码。
 * - 包内文件 = `dist-offline/` 下的**全部普通文件**（即 index.html + 场景图），逐个 CRC 记录。
 * - 输出：`dist-offline-<version>.zip`（已被 `.gitignore` 的 `dist-*.zip` 覆盖，不入库）。
 *
 * 用法：`npm run pack:offline`
 */
import { readFileSync, writeFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateRawSync } from 'node:zlib';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'dist-offline');
const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
const TOP = `xuanjian-wendao-offline-${pkg.version}`;
const OUT = join(ROOT, `dist-offline-${pkg.version}.zip`);

if (!existsSync(join(SRC, 'index.html'))) {
  console.error('[ERROR] 未找到 dist-offline/index.html');
  console.error('        请先运行：npm run build:offline');
  process.exit(1);
}

// ---------- CRC32（自实现，避免依赖运行时的 zlib.crc32 可用性） ----------
const CRC_TABLE = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();
const crc32 = (buf) => {
  let c = -1;
  for (let i = 0; i < buf.length; i++) c = (c >>> 8) ^ CRC_TABLE[(c ^ buf[i]) & 0xFF];
  return (c ^ -1) >>> 0;
};
/** MS-DOS 时间戳（ZIP 头要求；秒精度 2 秒） */
const dosStamp = (d) => ({
  time: ((d.getHours() & 31) << 11) | ((d.getMinutes() & 63) << 5) | ((d.getSeconds() / 2) & 31),
  date: (((d.getFullYear() - 1980) & 127) << 9) | (((d.getMonth() + 1) & 15) << 5) | (d.getDate() & 31),
});

const files = readdirSync(SRC).filter(f => statSync(join(SRC, f)).isFile()).sort();
if (!files.length) {
  console.error('[ERROR] dist-offline/ 下没有可打包的文件');
  process.exit(1);
}

const { time, date } = dosStamp(new Date());
const locals = [];
const centrals = [];
let offset = 0;
const rows = [];

for (const f of files) {
  const name = Buffer.from(`${TOP}/${f}`, 'utf8');
  const raw = readFileSync(join(SRC, f));
  const comp = deflateRawSync(raw, { level: 9 });
  const crc = crc32(raw);

  const lh = Buffer.alloc(30);
  lh.writeUInt32LE(0x04034b50, 0);   // local file header
  lh.writeUInt16LE(20, 4);           // version needed
  lh.writeUInt16LE(0x0800, 6);       // flag: 文件名为 UTF-8
  lh.writeUInt16LE(8, 8);            // method: deflate
  lh.writeUInt16LE(time, 10);
  lh.writeUInt16LE(date, 12);
  lh.writeUInt32LE(crc, 14);
  lh.writeUInt32LE(comp.length, 18);
  lh.writeUInt32LE(raw.length, 22);
  lh.writeUInt16LE(name.length, 26);
  lh.writeUInt16LE(0, 28);           // extra length
  locals.push(lh, name, comp);

  const ch = Buffer.alloc(46);
  ch.writeUInt32LE(0x02014b50, 0);   // central directory header
  ch.writeUInt16LE(20, 4);           // version made by
  ch.writeUInt16LE(20, 6);           // version needed
  ch.writeUInt16LE(0x0800, 8);
  ch.writeUInt16LE(8, 10);
  ch.writeUInt16LE(time, 12);
  ch.writeUInt16LE(date, 14);
  ch.writeUInt32LE(crc, 16);
  ch.writeUInt32LE(comp.length, 20);
  ch.writeUInt32LE(raw.length, 24);
  ch.writeUInt16LE(name.length, 28);
  ch.writeUInt16LE(0, 30);           // extra
  ch.writeUInt16LE(0, 32);           // comment
  ch.writeUInt16LE(0, 34);           // disk number
  ch.writeUInt16LE(0, 36);           // internal attrs
  ch.writeUInt32LE(0, 38);           // external attrs
  ch.writeUInt32LE(offset, 42);      // 本条 local header 的偏移
  centrals.push(ch, name);

  rows.push({ f, raw: raw.length, comp: comp.length });
  offset += 30 + name.length + comp.length;
}

const cd = Buffer.concat(centrals);
const eocd = Buffer.alloc(22);
eocd.writeUInt32LE(0x06054b50, 0);
eocd.writeUInt16LE(0, 4);
eocd.writeUInt16LE(0, 6);
eocd.writeUInt16LE(files.length, 8);
eocd.writeUInt16LE(files.length, 10);
eocd.writeUInt32LE(cd.length, 12);
eocd.writeUInt32LE(offset, 16);      // central directory 偏移
eocd.writeUInt16LE(0, 20);           // comment 长度

writeFileSync(OUT, Buffer.concat([...locals, cd, eocd]));

const kb = (n) => (n / 1024).toFixed(0) + ' KB';
console.log('[OK] 离线分发包已生成：' + `dist-offline-${pkg.version}.zip`);
console.log(`     顶层目录  ${TOP}/`);
for (const r of rows) console.log(`     ${r.f.padEnd(30)} ${kb(r.raw).padStart(8)} → ${kb(r.comp).padStart(8)}`);
const totalRaw = rows.reduce((s, r) => s + r.raw, 0);
const totalComp = rows.reduce((s, r) => s + r.comp, 0);
console.log(`     合计 ${rows.length} 个文件  ${kb(totalRaw)} → ${kb(totalComp)}（zip 实际 ${kb(statSync(OUT).size)}）`);
console.log('');
console.log('     分发：把该 zip 发给对方，解压后**双击 index.html** 即可游玩（无需服务器/联网）。');
