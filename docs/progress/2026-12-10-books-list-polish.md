# 2026-12-10：书籍列表页方案乙改版（年环书架、书脊书边质感与在读横向进度卡）

## 改动内容

- **与游戏/影视统一的宽版布局与左对齐工具条**：
  - 更新 [page.tsx](../../src/app/library/[type]/page.tsx) 与 [movie-tools.tsx](../../src/components/movie-tools.tsx)：书籍列表页切换至 `wrap--wide`（`1240px`），复用统一左对齐下划线状态栏（`在读 / 已读 / 想读 / 弃读`）、年份滑块、排序开关与滚动悬浮玻璃 Dock（支持传入 `unit="本"`），并将 `BOOK_PAGE_SIZE` 提至 `50`（当前 80 本藏书各状态一页完整加载）。
  - 扩展 [game-wall-motion.ts](../../src/components/game-wall-motion.ts) 的 FLIP 过渡动效支持 `.book-page` / `.book-cover` / `.book-desk-wrap`，同步更新 [section-waiting.tsx](../../src/components/section-waiting.tsx) 使影视与书籍共享宽版年环骨架屏。
- **方案乙实体书架与「在读」阅读书桌卡**：
  - 在 [library.ts](../../src/lib/library.ts) 新增 `bookCardMeta` 与 `bookReadingDays` 纯逻辑辅助函数及 [library.test.ts](../../tests/library.test.ts) 单元测试。
  - 在 [library-grid.tsx](../../src/components/library-grid.tsx) 新增 `BookWall` 并在 [library.css](../../src/app/library.css) 与 [skins.css](../../src/app/skins.css) 补齐 4 套皮肤与浅/深色样式：
    - **`已读`**：粘性年环滚动时间轴仅展示本数（如 `14 本`，不展示年度总页数），右侧 5 列实体书封网格（书脊压痕 + 右下纸页厚度微影 + 悬停微抬，封面底端淡出阅读日期与天数）；卡片下方展示书名、作者、暖金色豆瓣分与主分类标签（不显示总页数，兼容个人评分）。
    - **`在读`**：全宽 2 列横向「阅读书桌卡」，有页数进度的书排在前列并呈现宽幅进度条、`百分比`、`已读/总页数`与开始日期，未记进度的书保持简洁 `在读` 提示。
    - **`想读` / `弃读`**：`想读` 为 6 列纯书墙，`弃读` 空态对齐游戏/影视时间轴空态风格；首屏前 12 本封面启用 `eager` 加载。

## Provider 与云端只读用量

- 前期原型只读拉取线上书籍元数据（57 KB）与封面缩略图缓存（1.9 MB），今日累计只读约 1.96 MB（远低于每日 50 MB 限额），均仅存于 `.local/`；代码验证全部基于离线 `mock` fixtures。

## 验证记录

- 专项测试（28/28 通过）：`tests/library.test.ts`、`tests/style-scale.test.ts`、`tests/client-boundary.test.ts`、`tests/library-urls.test.ts`、`tests/library-years.test.ts`、`tests/record-entries.test.ts`。
- 静态与隐私检查：`npm run privacy:check`、`npm run typecheck`、`npx eslint src --quiet`（0 error）。
- 视觉核验：Headless Chrome 实测真实生产样式（深色 `已读` 书架与浅色 `在读` 2 列阅读书桌卡）排版、书脊书边质感与无总页数要求均符合预期。
- 离线 Node 24（`website-node-24.21.0`）`npm run build` 通过（含 52 条服务端 trace 隐私校验与 self-hosted rewrite 集成测试）；完整 `npm run check`（隐私、类型、ESLint、三大协议校验及全量单测）通过 `3577 / 3578`（唯一失败为本机已知环境相关项 `tests/check-runtime.test.ts:32`）。

## 限制说明

- 本机独立 Node 24 二进制名为 `website-node-24.21.0`，`npm run check` 中 `tests/check-runtime.test.ts:32` 因 `PATH` 子进程查找 `node` 会解析到 Homebrew Node 26 而出现已知环境相关失败；其余全部测试与协议检查通过。
- 本任务仅合并至 `develop`，未触碰 `main`，未执行生产部署。

## 下一项

- 书籍详情页（`/library/books/[slug]`）原型与正式实现，完成后集中推进游戏/影视/书籍跨栏目动效、UI/UX 与加载性能统一打磨。
