#!/usr/bin/env python3
"""
convert-scene-images.py — 场景图源图 → WebP（一次性转换工具，低频复用）

【为什么不在构建期跑】
本项目不引入 npm 图像依赖（`docs/DEVELOPER_GUIDE.md` §10 已记录：沙箱内 npm install 易挂起）。
图像转换是**低频一次性**动作，故用独立的 Python 工具 + 已装好的 Pillow 手工跑，
产物（.webp）直接入库。新增场景图时重跑本脚本即可。

【为什么从 _originals/ 读】
`src/assets/scenes/_originals/` 存放**创作资产唯一副本**（原始 PNG，24-bit truecolor）。
放在子目录里不被任何源码 import ⇒ Vite 不打包 ⇒ 发布体积零成本，同时保证原图不丢、可回滚。

【档位说明（实测数据，2026-09-25 · 5 张图）】
  源 PNG 合计 13.81 MB
  1280 宽 q82 ⇒ 1.15 MB（−92%）   ← 采用：与显示宽度匹配（`.content` 无 max-width，宽屏可达 1600px）
  1024 宽 q78 ⇒ 0.69 MB（−95%）   ← 备选：宽屏 DPR2 下偏糊，保留为窄屏/二次降级源
显示约束见 `src/assets/styles.css`：`.scene-image img { max-height: 180px; object-fit: cover }`
⇒ 竖向像素本就大量被裁掉，故**不裁切构图**（保留将来改版式的自由）。

【用法】
  # 先确保 Pillow 可用（本项目用 managed venv）：
  #   C:/Users/shw/.workbuddy/binaries/python/versions/3.13.12/python.exe -m venv <env>
  #   <env>/Scripts/pip.exe install Pillow
  python convert-scene-images.py            # 默认 1280 宽 / q82
  python convert-scene-images.py --width 1024 --quality 78

【产物落地后必做】
  1. 确认 `src/components/SceneImage.vue` 的 import 指向 .webp
  2. `npm run build`
  3. `npm run deploy:build && npm run build:offline && npm run check:offline`   ← 离线链路硬门禁
     （打包/校验脚本按扩展名正则反查图片，换格式必须同步改，见 scripts/build-offline.mjs）
"""

import argparse
import glob
import os
import sys

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
SCENES = os.path.join(ROOT, 'src', 'assets', 'scenes')
ORIGINALS = os.path.join(SCENES, '_originals')


def main() -> int:
    ap = argparse.ArgumentParser(description='场景图 → WebP')
    ap.add_argument('--width', type=int, default=1280, help='目标宽度（默认 1280）')
    ap.add_argument('--quality', type=int, default=82, help='WebP 质量（默认 82）')
    ap.add_argument('--source', default=ORIGINALS, help='源目录（默认 _originals/）')
    args = ap.parse_args()

    if not os.path.isdir(args.source):
        print(f'[ERROR] 源目录不存在：{args.source}')
        return 1

    sources = sorted(glob.glob(os.path.join(args.source, '*.png')))
    if not sources:
        print(f'[ERROR] 源目录内无 PNG：{args.source}')
        return 1

    total_src = 0
    total_out = 0
    print(f'{"file":<22}{"源":>10}{"→":>3}{"WebP":>10}{"省":>8}  尺寸')
    for src in sources:
        name = os.path.basename(src)
        with Image.open(src) as im:
            im = im.convert('RGB')            # 源图无 alpha，统一按 RGB 处理
            w, h = im.size
            tw = min(args.width, w)           # 不放大
            th = round(h * tw / w)
            out_im = im.resize((tw, th), Image.LANCZOS)
            out_path = os.path.join(SCENES, name[:-4] + '.webp')
            out_im.save(out_path, 'WEBP', quality=args.quality, method=6)
        s_src = os.path.getsize(src)
        s_out = os.path.getsize(out_path)
        total_src += s_src
        total_out += s_out
        print(f'{name:<22}{s_src/1048576:>9.2f}M{"":>3}{s_out/1024:>9.0f}K'
              f'{100*(1-s_out/s_src):>7.0f}%  {tw}x{th}')

    print(f'{"合计":<22}{total_src/1048576:>9.2f}M{"":>3}{total_out/1048576:>9.2f}M'
          f'{100*(1-total_out/total_src):>7.0f}%')
    print(f'\n[OK] 已输出 {len(sources)} 张 WebP 到 src/assets/scenes/')
    print('     下一步：确认 SceneImage.vue 的 import → npm run build → 离线链路三连')
    return 0


if __name__ == '__main__':
    sys.exit(main())
