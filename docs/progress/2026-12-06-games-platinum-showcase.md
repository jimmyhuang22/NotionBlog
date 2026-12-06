# 2026-12-06：游戏区白金典藏表现、通关去角标与独立白金标签

执行者：Antigravity。编辑登记：修改 `src/lib/library.ts`、`src/components/game-case.tsx`、`src/components/library-grid.tsx`、`src/app/games.css` 与本记录。分支 `feat/games-platinum-showcase` 基于最新 `origin/develop`（`321fdcb`）。

## 做了什么

- **「通关」页去掉普通卡右上角「通关」字样**：
  - `GameCase` 新增 `hideClearStatus` 属性，`LibraryGrid`（`GameWall`）在 `status === "completed"` 时自动隐藏普通通关卡与 1–2 款特性卡上的「通关」徽章，减少顶条重复噪音，仅在「最近在玩」混合状态舞台保留「通关 / 白金」区分。
- **白金典藏卡视觉（方案乙）与白金专属流光**：
  - 白金卡右上角微章升级为 `PlatinumCup` 奖杯图标 + 「白金」银白金属渐变徽章（小年特性卡同步使用银杯徽章）；实体盒外壳（`.game-case[data-platinum] .game-case__shell`）加入克制的冷银金属描边与柔和冷光外晕，浅色与深色模式均做平衡。
  - 将此前悬停/聚焦时的塑料套斜向高光扫过动效收窄为**白金卡专属**，普通游戏保持静态反光 + 悬停抬起落影与微压回弹，拉出白金典藏辨识度。
- **顶部新增「白金」主标签（选法 3）**：
  - 经用户对比原型确认，将 `librarySections.games.tabs` 更新为 `在玩 / 通关 / 白金 / 想玩`（默认仍打开「通关」，复用后端原生支持的 `status=platinumed`）。

## 接口与 provider

- 业务接口、数据结构、栏目开关、服务端与 provider 均未改动；未触碰 `src/app/api/` 与 `src/app/media/`。
- 本地对比原型与验证完全复用已有 `.local/` 缓存，本次新增云端读取 `0 B`。

## 怎么验证的

- 定向测试：`tests/style-scale.test.ts`、`tests/client-boundary.test.ts`、`tests/library.test.ts`、`tests/games-rings.test.ts`、`tests/game-trophies.test.ts`、`tests/record-entries.test.ts` 全部通过；`npm run typecheck`、改动文件 `eslint`（0 错误 0 告警）、`npm run privacy:check` 通过。
- 离线 Node 24.21.0 完整 `npm run build` 通过：Turbopack 编译、TypeScript、18 个页面生成、52 份服务端产物隐私追踪检查与自托管重写集成测试均通过。
- 离线 Node 24.21.0 完整 `npm run check`：3572 项测试中 3571 项通过，唯一失败项为 `tests/check-runtime.test.ts:32`（因本机独立 Node 24 可执行文件名为 `website-node-24.21.0` 而非 `node`，子进程按 `PATH` 查找 `node` 落回 Homebrew Node 26，与本次前端改动无关）。
- 本机与 MBP 局域网真实数据预览经无头 Chrome 核对：`通关` 页 42 张卡中冗余「通关」角标为 `0`，12 张白金卡均带 `data-platinum` 冷银描边与专属扫光；`白金` 页 12 款白金典藏卡完整呈现，无控制台报错。

## 限制与下一项

- 移动端真机下 4 个主标签的触控间距与实机观感待下次正式发布后复核；图片浏览器端私有缓存策略另按后端范围由 Codex 单独跟进。
- 本项合入 `develop` 后不合入 `main`、不执行部署；游戏区打磨全部完成，下一阶段按计划进入影视区。
