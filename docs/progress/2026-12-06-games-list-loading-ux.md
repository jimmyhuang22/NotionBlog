# 2026-12-06：游戏列表加载体验修复——取消无日期重分桶、提升分页步长与封面淡入

执行者：Antigravity。编辑登记：修改 `src/app/library/[type]/page.tsx`、`src/components/library-grid.tsx`、`src/components/recent-games.tsx`、`src/app/games.css` 与本记录。分支 `fix/games-list-loading-ux` 基于最新 `origin/develop`（`fd6abdf`）。

## 做了什么

- **彻底消除「往下拉时上面又冒出卡片」**：
  - `LibraryGrid`（`GameWall`）移除无日期长列表在分页过程中按平台动态重分桶（`undatedRows`），改为纯列表顺序单墙向末尾追加；并同步清理 `games.css` 中废弃的 `.game-year__sub*` 样式。用户确认状态标签继续保持原 3 个（`在玩 / 通关 / 想玩`，白金归在通关内）。
- **减少跨页截断与版式突变**：
  - 游戏列表单页条数由 `24` 提升至接口上限 `50`（`GAME_PAGE_SIZE = 50`，影视与书籍保持 `24`），使「通关」（42 款）与「白金」一页出齐、「在玩」和「想玩」分页次数减半。
  - 1–2 款小年的特性卡版式（`.game-year__few`）改为直接按服务端已知年份总数 `count <= 2 && games.length <= 2` 判断，避免跨页补齐时中途变形推挤下方内容。
- **改善实体盒加载与点按手感**：
  - 首屏立即加载（`eager`）从仅首组前 6 张放宽为跨顶部年份的前 12 张。
  - `games.css` 补齐 `.game-case__art img` 的 `opacity 0.28s ease` 平滑淡入，壳内等待底色由纯黑 `#111` 改为柔和深灰蓝渐变；同时为桌面和移动端实体盒补充克制的 `:active` 微压回弹反馈。
  - 顺手消除 `src/components/recent-games.tsx` 中 `react-hooks/set-state-in-effect` 告警。

## 接口与 provider

- 业务接口、数据结构、栏目开关、服务端与 provider 均未改动；仅在现有 `/api/content/game` 契约允许的 `1..50` 范围内将单页 `limit` 调至 `50`，未触碰 `src/app/api/` 与 `src/app/media/`。
- 本地真实数据可视化验收仅执行只读公开接口与缩略图缓存（当日累计拉取公开 JSON + 媒体缩略图约 `8.98 MB`，远低于每日 50 MB 限额；预览缓存全部保存在忽略目录 `.local/` 内）。

## 怎么验证的

- 定向测试：`tests/style-scale.test.ts`、`tests/client-boundary.test.ts`、`tests/games-rings.test.ts`、`tests/library.test.ts`、`tests/record-entries.test.ts` 全部通过；`npm run typecheck`、改动文件 `eslint`（0 错误 0 告警）、`npm run privacy:check` 通过。
- 离线 Node 24.21.0 完整 `npm run build` 通过：Turbopack 编译、TypeScript、18 个页面生成、52 份服务端产物隐私追踪检查与自托管重写集成测试均通过。
- 离线 Node 24.21.0 完整 `npm run check`：3572 项测试中 3571 项通过，唯一失败项为 `tests/check-runtime.test.ts:32`（因本机独立 Node 24 可执行文件名为 `website-node-24.21.0` 而非 `node`，子进程按 `PATH` 查找 `node` 落回 Homebrew Node 26，与本次前端改动无关）。
- 本机真实数据预览（含 50 条/页自动翻页）经无头 Chrome 与用户 MBP 局域网实测确认：「通关」42 款一页完整出齐，「想玩」从 50 翻至 107 全量加载前方卡片位置偏移 `0px`、无控制台报错。

## 限制与下一项

- 实机公网弱网下的图片淡入节奏与点按反馈待下次正式发布后复核。
- 本项合入 `develop` 后游戏区打磨阶段收尾；正式上线发布由用户另行授权推进，后续前端打磨按计划进入影视区。
