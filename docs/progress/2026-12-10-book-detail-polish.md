# 2026-12-10：书籍详情页方案 1 改版（纸面书房头图、通栏阅读历程、读后感/摘录 Tab 与侧边跳转）

## 改动内容

- **温润纸面书房头图 + 零重复 4 层信息排布（方案 1）**：
  - 重构 [work-detail.tsx](../../src/components/work-detail.tsx) 中的 `BookPage` 与 [library.css](../../src/app/library.css) 的 `.book-band` / `.book-hero`：采用克制的纸面渐变书房头图（避免白底极简书封模糊发灰）+ 顶部极简 `← 返回书籍` 入口 + 实体书脊与纸边厚度封面（`.book-poster`）。
  - 右侧按 4 层零重复结构排布：`书籍 · 分类` → 书名 → `作者 著` → 状态徽章 + 个人评分（有评分时才展示，隐藏 `"未评分"`）+ 豆瓣评分 + 页数（非在读状态）+ 豆瓣/外部条目链接。
- **通栏阅读历程与在读进度卡**：
  - 新增纯逻辑模块 [book-dates.ts](../../src/lib/book-dates.ts) 及单元测试 [book-dates.test.ts](../../tests/book-dates.test.ts)：`在读` 展示通栏进度条（`开始读 — 已读 X% — 已读/总页数`）；`已读` 展示通栏阅读时间线（`开始读 — 用时 N 天 — 读完`，同一年自动收束为顶部单年标）；`想读` 或无日期书籍省略空历程卡片。
- **居中 780px 单栏「读后感 | 摘录」Tab 与宽屏侧边隐藏跳转**：
  - 新增交互组件 [book-panel.tsx](../../src/components/book-panel.tsx)：当书同时有读后感与摘录时，通过无障碍 ARIA Tab（支持方向键切换与 `#excerpts` 地址栏同步）在 `读后感` 与 `摘录 N` 之间清爽切换，避免长摘录压埋个人读后感；自动去除 Tab 内部冗余的首行 `读后感` 标题；仅有一种内容时直接呈现；摘录采用左细竖线书签卡片样式。
  - 更新 [page.tsx](../../src/app/library/[type]/[slug]/page.tsx) 与 [games.css](../../src/app/games.css)：书籍详情页在 `>= 1280px` 悬停桌面端启用竖版 `2:3` 侧边磨砂隐藏跳转（`.work__edges--poster`）并禁用底部跳转条（`showFootNav={false}`），窄屏与触控设备自动回退为底部邻接卡片。
  - 同步更新 [library-detail-loading.tsx](../../src/components/library-detail-loading.tsx) 书籍详情加载骨架屏与 [skins.css](../../src/app/skins.css) 4 套皮肤（墨水 / 苹果 / 岛屿 / 千禧）字体与 Y2K 无窗框正文样式。

## Provider 与云端只读用量

- 前期原型只读拉取 6 本真实书籍详情 JSON（61 KB）与 800 宽封面缓存（112 KB），本次新增只读约 173 KB（今日累计约 2.13 MB，远低于每日 50 MB 限额），均仅存于 `.local/`；代码验证全部基于离线 `mock` fixtures。

## 验证记录

- 专项测试（38/38 通过）：`tests/book-dates.test.ts`、`tests/style-scale.test.ts`、`tests/client-boundary.test.ts`、`tests/work-record.test.ts`、`tests/library.test.ts`、`tests/record-entries.test.ts`。
- 静态与隐私检查：`npm run privacy:check`、`npm run typecheck`、`npx eslint src --quiet`（0 error）。
- 视觉核验：Headless Chrome 实测真实生产样式（深色《沉默的大多数》与浅色《一只特立独行的猪》在读进度），并修正了浅色纸面下 `← 返回书籍` 链接被 `.game-band__back` 覆盖的问题。
- 离线 Node 24（`website-node-24.21.0`）`npm run build` 通过（含 52 条服务端 trace 隐私校验与 self-hosted rewrite 集成测试）；完整 `npm run check`（隐私、类型、ESLint、三大协议校验及全量单测）通过 `3579 / 3580`（唯一失败为本机已知环境相关项 `tests/check-runtime.test.ts:32`）。

## 限制说明

- 本机独立 Node 24 二进制名为 `website-node-24.21.0`，`npm run check` 中 `tests/check-runtime.test.ts:32` 因 `PATH` 子进程查找 `node` 会解析到 Homebrew Node 26 而出现已知环境相关失败；其余全部测试与协议检查通过。
- 本任务仅合并至 `develop`，未触碰 `main`，未执行生产部署。

## 下一项

- 游戏 + 影视 + 书籍三套列表与详情页均已成型并合入 `develop`；下一步可由发布对话发布书籍改动，或按计划进入跨栏目切换动效、UI/UX 与加载性能统一打磨（及相册 / 学习 / 搜索板块）。
