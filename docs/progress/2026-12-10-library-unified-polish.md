# 2026-12-10：游戏 / 影视 / 书籍跨栏目动效、UI/UX 与加载性能统一优化

## 改动内容

- **LCP 封面加载优先级与邻接详情即时预热**：
  - 升级 [library-grid.tsx](../../src/components/library-grid.tsx) 中的 `Cover` 支持四档 `priority`（`high | eager | lazy | low`，兼容原有 `eager` 属性）：影视/书籍详情首屏封面（[work-detail.tsx](../../src/components/work-detail.tsx)）及无顶部舞台的影视/书籍列表前 2 张首屏封面标记 `fetchPriority="high"`；其余首屏内卡片保持 `eager`；首屏外按 `lazy` 延迟加载；隐藏悬停或页底的邻接缩略图标记 `priority="low"`，避免与首屏主封面抢占带宽。
  - 在详情页路由 [page.tsx](../../src/app/library/[type]/[slug]/page.tsx) 的 React `preload` 提示中补充 `fetchPriority: "high"`，确保游戏宽幅主视觉与影视/书籍 800 宽主封在 HTML 流抵达时即高优发起。
  - 导出并在 [work-edges.tsx](../../src/components/work-edges.tsx)（侧边磨砂跳转句柄与游戏页底导航）及 [page.tsx](../../src/app/library/[type]/[slug]/page.tsx)（底部邻接卡片）复用 `WorkLink`：悬停 120ms / 聚焦 / 触控触发路由预取，按下及点击（含 `← / →` 快捷键触发）即时预热目标详情页主封。
  - 在 [library.css](../../src/app/library.css) 对第 3 个年份组及之后的长列表卡片网格应用 `content-visibility: auto; contain-intrinsic-size: auto none auto 520px;`，同时保持吸顶年份标与时间轴圆点不落入裁剪边界，降低 200+ 条目长墙的离屏排版与绘制开销。
- **跨页转场、面板切换与按压动效统一**：
  - 修复 [page-switch.tsx](../../src/components/page-switch.tsx) `copyOf()` 快照残留问题：剥离克隆快照中的 `.game-dock`、`.movie-dock`、`.work__edges` 悬浮固定条，避免页面淡出时重影；同时将 `.game-year__mark` 与 `.work-game__side` 纳入吸顶定位冻结列表，转场期间不再回弹到顶部。
  - 为 [book-panel.tsx](../../src/components/book-panel.tsx)（读后感/摘录 Tab）、[game-panel.tsx](../../src/components/game-panel.tsx)（游玩感受/奖杯 Tab）补充交互切换标记 `data-switched`，配合 [motion.css](../../src/app/motion.css) 与 `FilmTimeline` 展开日志面板（`.film-dates__panel`）在 `prefers-reduced-motion: no-preference` 下提供 220ms 仅合成器属性微浮显入，且首次渲染不闪烁。
  - 统一 [library.css](../../src/app/library.css) 与 [games.css](../../src/app/games.css) 的按压反馈（`:active`）与焦点态：补齐书籍卡片、在读书桌卡片、触控端影视海报及侧边磨砂句柄（独立 `scale` 属性不破坏居中位移）的轻压反馈，并修复旧规则导致的 `.movie-card`/`.book-card` 内层 `.cover` 双重缩放；补齐游戏/书籍详情 Tab 的过渡与 `:focus-visible` 焦点态。
- **跨栏目 UI/UX 与 4 套皮肤一致性修复**：
  - 修复 [library.css](../../src/app/library.css) 筛选待定态遗漏 `.book-desk-wrap` 的问题，确保在书籍「在读」页切换标签时同样平滑淡暗反馈。
  - 修复 [skins.css](../../src/app/skins.css) 权重泄漏：重置墨水（Ink）、岛屿（Island）、千禧（Y2K）皮肤中落在 `.movie-poster` / `.book-cover` / `.book-poster` / `.film-hero__poster` / `.work__edge-cover` / `.work__neighbour-poster` 内层 `.cover` 上的阴影，将岛屿实色底座与千禧白边蓝晕准确施加在外层容器，并将千禧皮肤的书籍头图 `.book-band` 调整为半透明渐变以透出网格天空背景。

## Provider 与云端只读用量

- 本次 0 次云端读取（0 KB）；视觉校验完全复用本地 `.local/` 已缓存数据，代码验证基于离线 `mock` fixtures。

## 验证记录

- 专项测试（25/25 通过）：`tests/style-scale.test.ts`、`tests/client-boundary.test.ts`、`tests/library.test.ts`、`tests/movie-dates.test.ts`、`tests/book-dates.test.ts`、`tests/record-entries.test.ts`。
- 静态与隐私检查：`npm run privacy:check`（2801 个文件全部通过）、`npm run typecheck`、`npx eslint src --quiet`（0 error）。
- 视觉核验：Headless Chrome 实测真实生产样式覆盖 Ink（浅色/深色）、Island 与 Y2K 皮肤下的书籍详情头图、影视海报墙与书籍封面墙，确认无内层 `.cover` 阴影泄漏、岛屿实色底座与千禧白边蓝晕完整、千禧书籍头图半透明渐变自然透出背景网格。
- 离线 Node 24（`website-node-24.21.0`）`npm run build` 通过（含 52 条服务端 trace 隐私校验与 self-hosted rewrite 集成测试）；完整 `npm run check`（隐私、类型、ESLint、协议摘要校验及全量单测）通过 `3579 / 3580`（唯一失败为本机已知环境相关项 `tests/check-runtime.test.ts:32`）。

## 限制说明

- 本机独立 Node 24 二进制名为 `website-node-24.21.0`，`npm run check` 中 `tests/check-runtime.test.ts:32` 因 `PATH` 子进程查找 `node` 会解析到 Homebrew Node 26 而出现已知环境相关失败；其余全部测试与协议检查通过。
- 本任务仅合并至 `develop`，未触碰 `main`，未执行生产部署。

## 下一项

- 跨游戏 / 影视 / 书籍统一优化已完成；后续可按整体路线推进相册、学习与搜索板块，或随时发起发布 PR 同步上线。
