# 玄鉴仙族 · 问道（xj）

**V0.6 仙基初成 · Alpha 1**　[下载离线试玩包](https://github.com/iabreaker/xj-game/releases/tag/v0.6.0-alpha.1)　·　[最新开发交接](V0.6/README.md)　·　[全部提交](https://github.com/iabreaker/xj-game/commits/main/)

你是望月李氏的一名旁支。十三岁那年，眉尺河畔的鱼篓里透出一线青光。入道后，在后山设伏、守山交果，选择要修的法门。你可以托人买气，也可以驾一叶小舟，守上五年，等江中清气凝成。

**可玩终点**　练气九层圆满，领取筑基篇，铸成清元风或浩瀚海，回访山院。季度修炼会在家族大事前后停下，等你决定。关掉程序后不计现实时间。

## 试玩

下载 Release 附件 `dist-offline-0.6.0-alpha.1.zip`，完整解压后打开其中的 `index.html`。请保留同目录九张 WebP 图片。GitHub 的 Source code 压缩包供开发者构建使用。

- 点「开始修仙」，填名字后进入。展开「更改」可选其他出身、旧版主线或推演。完成序章后可选快速回顾。
- 「继续修仙」进入最近存档。「存档与恢复」可指定角色或导入 XJ1 存档码。
- 新章每局独立保存。换文件夹、浏览器或设备前，请先导出 XJ1。部分浏览器在本地文件模式下禁用手动槽位。

## 开发

使用 Node.js 22 和 npm 10。Windows PowerShell 若限制脚本执行，可用 npm.cmd 运行 npm 命令。

```sh
git clone https://github.com/iabreaker/xj-game.git
cd xj-game/game
npm ci
npm run dev
```

打开 [127.0.0.1:5173](http://127.0.0.1:5173)。以下命令都在 `game/` 执行。

| 目标 | 命令 |
|---|---|
| 新章回归 | `node --test tests/wangyue.test.mjs tests/journey.test.mjs` |
| 全部单测 | `npm test` |
| 类型、构建、单测、业务检查和审计 | `npm run verify` |
| 再加离线构建、浏览器与性能检查 | `npm run verify:full` |
| 三路线离线通关，先构建离线包 | `node scripts/check-journey.mjs` |
| 构建后打离线包 | `npm run pack:offline` |
| 试算后续数值方案 | `node ../V0.4/check-paths.mjs` |

## 文档导航

[当前开发手册](V0.6/README.md) · [发行说明](V0.6/RELEASE.md) · [上一版试玩包](https://github.com/iabreaker/xj-game/releases/tag/v0.4.0-alpha.3)

### V0.4 历史文档

1. [Alpha 3 状态、代码地图与 A4 起点](V0.4/00-开发交接.md)
2. [总案](V0.4%20望月初修·详细游戏策划案.md) · [逐场剧本](V0.4/01-第一卷逐场脚本.md) · [玩法数值](V0.4/02-玩法与数值.md) · [实施与验收 Q01～30](V0.4/03-实施与验收.md)
3. [A1 修复](V0.4/04-A1执行记录.md) · [A2 序章](V0.4/05-A2执行记录.md) · [A3 入道](V0.4/06-A3执行记录.md)
4. [Git 与发布操作](V0.4/07-版本管理与发布.md) · [历史提交索引](V0.4/历史提交.tsv) · [发行说明](V0.4/RELEASE-alpha.3.md)

本项目为非官方试玩版本。游戏仓库不含小说全文、第三方客户端和个人存档。
