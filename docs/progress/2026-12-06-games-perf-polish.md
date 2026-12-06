# 2026-12-06：游戏区第一批优化——样式拆分、首屏加载与移动端避让

执行者：Antigravity。编辑登记：新增 `src/app/games.css`，修改 `src/app/library.css`、`src/app/layout.tsx`、`src/lib/content/image-preview.ts`、`src/components/game-case.tsx`、`src/components/recent-games.tsx`、`src/components/library-grid.tsx`、`src/components/library-detail-loading.tsx`、`src/components/game-tools.tsx`、`tests/image-preview.test.ts`、`docs/FRONTEND_GUIDE.md` 与本记录。分支 `feat/games-perf-polish` 基于最新 `origin/develop`（`022e91ab`）。

## 做了什么

- **拆分 `games.css`**：把游戏列表与游戏详情共 636 行样式从 `library.css` 拆到独立的 `src/app/games.css`（在 `layout.tsx` 紧接 `library.css` 引入，保持层叠顺序不变），`library.css` 从 1127 行降到 494 行，为后续影视、书籍等栏目改造减少耦合。
- **首屏加载与预热优化**：
  - `GameCase` 新增图片加载优先级（`priority: "high" | "eager" | "lazy"`）：最近在玩舞台主盒启用 `loading="eager"` + `fetchPriority="high"`，舞台缩略图与游戏墙首组前 6 个实体盒改为 `loading="eager"`，其余保持懒加载。
  - 舞台空闲时预热其余最近游玩游戏的 400px 封面与主色提取（`readTint`），切换更顺畅；同时为舞台主盒与标题链接补齐悬停/聚焦预取与按压预热。
  - 修复游戏卡片按压预热尺寸错位：新增 `gameDetailArtworkForViewport`，按视口直接预热游戏详情页实际使用的 1600 / 1920 主视觉（影视与书籍保持 800）。
  - 优化 `useYearRings`：缓存年轮与年份节点引用、只在值变化时写 DOM，并在移动端或单段列表（年轮脊线隐藏时）直接跳过滚动测量；`.game-case__insert` 增加 `contain: layout paint` 收敛模糊背景重绘范围。
- **消除加载态跳动（CLS）**：
  - 游戏详情加载骨架（`LibraryDetailLoading`）改为等高暗幕 `.game-band--loading` 与四张真实卡片轮廓（左栏游玩/关于，右栏时间线/面板，移动端保持同一 `order`），不再从极矮的 `game-band--plain` 剧烈下跳。
  - 按桌面 / 平板 / 手机微调 `.stage--waiting` 占位高度（`306px` / `286px` / `266px`）。
- **移动端悬浮坞与回到顶部避让**：
  - `GameTools` 监听页脚可见性，滚到页脚时自动收起 `.game-dock`，不再压住页脚链接。
  - 760px 及以下当 `.game-dock[data-up]` 显示时，将 `.to-top` 上移留出清晰垂直间距，避免重叠；移动端悬浮坞仅保留图标时改用 visually-hidden 隐藏文字并补 `title`，保留读屏名称；`.game-dock .segmented--lift` 允许收缩防超窄屏溢出。

## 接口与 provider

- 业务接口、数据结构、栏目开关、服务端与 provider 均未改动；未触碰 `src/app/api/` 与 `src/app/media/`。

## 怎么验证的

- 定向测试：`tests/style-scale.test.ts`、`tests/client-boundary.test.ts`、`tests/image-preview.test.ts`（含新增的 `gameDetailArtworkForViewport` 断言）、`tests/record-entries.test.ts` 全部通过；`npm run typecheck`、`npm run lint`（改动文件 0 错误、无新增告警）、`npm run privacy:check` 通过。
- 离线 Node 24.21.0 完整 `npm run build` 通过：Turbopack 编译、TypeScript、18 个页面生成、52 份服务端产物隐私追踪检查与自托管重写集成测试均通过。
- 离线 Node 24.21.0 完整 `npm run check`：3570 项测试中 3569 项通过，唯一失败项为 `tests/check-runtime.test.ts:32`（因本机独立 Node 24 可执行文件名为 `website-node-24.21.0` 而非 `node`，子进程按 `PATH` 查找 `node` 落回 Homebrew Node 26，与本次前端改动无关）。
- 本机离线演示构建下用无头 Chrome 检查 `1280×900`、`820×900`、`375×812`：`/preview/game-trophies`（游戏详情组件）、`/`、`/status`、`/study` 无横向溢出、无页面脚本异常；移动端模拟悬浮坞与回到顶部同时显示无重叠且保留清晰垂直间距。

## 限制与下一项

- 全部验证均在离线演示数据下完成，未访问生产或云端数据；`/library/games` 真实全量数据下的舞台实际高度与列表翻页体感待合入后在真实数据环境复核。
- 本批完成后按计划推进游戏区第二批交互与视觉质感打磨（舞台手势与取色过渡、实体盒质感与兜底精修、奖杯面板与年份快跳，先出对比原型由用户选型）。
