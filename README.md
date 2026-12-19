# 玄鉴仙族 · 问道（xj）

**V0.7 筑基守关 · 开发预览**　[接档方法与四阶玩法](V0.7/README.md) · [开发提交](https://github.com/iabreaker/xj-game/commits/codex/journey-polish-v07/) · [V0.6 已发布版](https://github.com/iabreaker/xj-game/releases/tag/v0.6.0-alpha.1)

望月山中，风口的阵旗被掀走了。渡头也送来半截烧焦的船桨。作为刚铸成仙基的李氏旁支，你能带走的只有一队人手。守后山，还是守江岸？

**可玩终点**　筑基巅峰，署名交令。旧版玩家可导入 V0.6 的 XJ1 存档，回访后从议事堂进入新卷。新角色从眉尺河拾镜开始。剧情、技能效果与数值含游戏改编。

## 试玩

本分支在 game 目录执行 `npm ci`、`npm run build:offline` 和 `npm run pack:offline`。完整解压 `dist-offline-0.7.0-alpha.1.zip`，打开其中的 index.html，保留同目录九张图片。V0.6 下载包止于仙基初成。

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

[V0.7 交接](V0.7/README.md) · [V0.6 路线](V0.6/README.md) · [V0.6 发行说明](V0.6/RELEASE.md) · [V0.4 试玩包](https://github.com/iabreaker/xj-game/releases/tag/v0.4.0-alpha.3)

### V0.4 历史文档

1. [Alpha 3 状态、代码地图与 A4 起点](V0.4/00-开发交接.md)
2. [总案](V0.4%20望月初修·详细游戏策划案.md) · [逐场剧本](V0.4/01-第一卷逐场脚本.md) · [玩法数值](V0.4/02-玩法与数值.md) · [实施与验收 Q01～30](V0.4/03-实施与验收.md)
3. [A1 修复](V0.4/04-A1执行记录.md) · [A2 序章](V0.4/05-A2执行记录.md) · [A3 入道](V0.4/06-A3执行记录.md)
4. [Git 与发布操作](V0.4/07-版本管理与发布.md) · [历史提交索引](V0.4/历史提交.tsv) · [发行说明](V0.4/RELEASE-alpha.3.md)

本项目为非官方试玩版本。游戏仓库不含小说全文、第三方客户端和个人存档。
