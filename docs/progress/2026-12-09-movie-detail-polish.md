# 2026-12-09：影视详情页影院化重排、多刷边界时间线与侧边隐藏跳转

## 改动内容

- **影视原生宽幕首屏（方案 3 · 对齐 B 固定顶部基线 + 4 层阶梯信息重排）**：
  - 重构 [work-detail.tsx](../../src/components/work-detail.tsx) 中的 `FilmPage` 与 [library.css](../../src/app/library.css) 的 `.film-band` / `.film-hero`：采用柔和淡出至纸面的模糊海报幕布 + 顶部极简 `← 返回影视` 入口，海报与右侧信息采用固定顶部基线对齐（有无原名时片名位置不跳动、不留假空洞）。
  - 彻底消除信息重复（每条字段全页仅展示一次）：右侧收敛为 4 层视觉阶梯——第 1 层轻量眉标（`电影 / 剧集 · 题材` + 稀缺 `豆瓣 TOP 250` 金标）、第 2 层紧贴片名组（中文片名 + 原名）、第 3 层独立演职员行（导演 / 主演）、第 4 层柔和磨砂状态胶囊（`看过` / `看过 N 次` / `想看`）+ 醒目暖金色 `MovieStars` 五星评分 + 外部公共评分。
  - 保留 `movieRatingFact` 原有评分来源归属规则不变（有 `ratingSource` 时按来源显示，缺失时回退 `公共评分`，后续由用户在 Notion 补齐来源字段）；无个人评分或想看条目不显示 `"未评分"`。
  - 抽出共享服务端安全组件 [movie-stars.tsx](../../src/components/movie-stars.tsx) 供影视列表与影视详情复用；补齐无封面作品 `.film-band--plain` 的高对比度回退样式。
- **通栏观影时间线与 5～20+ 刷边界自适应**：
  - 新增纯逻辑模块 [movie-dates.ts](../../src/lib/movie-dates.ts) 与交互组件 [film-timeline.tsx](../../src/components/film-timeline.tsx) 及单元测试 [movie-dates.test.ts](../../tests/movie-dates.test.ts)。
  - 1～4 刷（总节点 ≤ 5）保持完整等宽水平时间线（同一年自动收束为顶部单年标，剧集首节点自动标为 `首播`，想看无上映日期时省略时间线卡片）；5 刷及以上（总节点 ≥ 6，如 5/6/20 刷）自动折叠为 `上映 → 第 1 刷 --- [中间 N 次重温 ▾] --- 第 K 刷（最近）` 主轴，点击展开多列单行打卡清单（桌面 3 列、窄屏单列，显示 `#01~#K` 完整日期、距上次间隔与总跨度）。
- **下方专注单栏影评阅读流与宽屏侧边隐藏跳转**：
  - 分集摘录（`.film-episodes`）与个人观后感（`bare` 无重卡纸面排版）收束至 `780px` 居中单栏阅读流，避免无长评作品出现左高右空失衡。
  - 扩展 [work-edges.tsx](../../src/components/work-edges.tsx) 与 [page.tsx](../../src/app/library/[type]/[slug]/page.tsx) / [games.css](../../src/app/games.css)：影视详情页在 `>= 1280px` 悬停桌面端启用竖版 `2:3` 侧边磨砂隐藏跳转（`.work__edges--poster`）并禁用底部跳转条（`showFootNav={false}`），窄屏与触控设备自动回退为底部海报邻接卡片；游戏详情页原有底部条与 `16:9` 边栏保持不变。
  - 同步更新 [library-detail-loading.tsx](../../src/components/library-detail-loading.tsx) 影视详情骨架屏与 [skins.css](../../src/app/skins.css) 4 套皮肤（墨水 / 苹果 / 岛屿 / 千禧）排版及深色卡片顶边细线。

## Provider 与云端只读用量

- 本地验证使用 `mock`（离线 fixtures）与本地 `.local` 已缓存预览数据；今日无新增云端写入或同步操作（前期预览缓存累计只读约 0.33 MB，远低于每日 50 MB 限额）。

## 验证记录

- 专项测试（52/52 通过）：`tests/movie-dates.test.ts`、`tests/style-scale.test.ts`、`tests/client-boundary.test.ts`、`tests/library.test.ts`、`tests/movie-rating-policy.test.ts`、`tests/movie-rating-source.test.ts`、`tests/work-record.test.ts`、`tests/record-entries.test.ts`。
- 静态与协议检查：`npm run typecheck`、`npx eslint src --quiet`（0 error）、`database:protocol`、`website:protocol`、`media:protocol` 均通过；`npm run privacy:check` 仅检出本工作区既有未跟踪无关文件（未暂存、未提交），本次改动与新增文件零隐私命中。
- 视觉核验：Headless Chrome 实测真实生产样式（`globals.css` / `library.css` / `games.css` / `skins.css`）在桌面端深色、浅色苹果皮肤、无封面回退与窄屏 20 刷折叠/展开场景下渲染正常、无溢出。
- 离线 Node 24（`website-node-24.21.0`）`npm run build` 通过（含 52 条服务端 trace 隐私校验与 self-hosted rewrite 集成测试）；全量 `npm run test` 通过 `3576 / 3577`（唯一失败为本机已知环境相关项 `tests/check-runtime.test.ts:32`）。

## 限制说明

- 本机独立 Node 24 二进制名为 `website-node-24.21.0`，`npm run check` 中 `tests/check-runtime.test.ts:32` 因 `PATH` 子进程查找同名 `node` 会解析到 Homebrew Node 26 而出现已知环境相关失败；其余全部测试与协议检查通过。
- 本任务仅合并至 `develop`，未触碰 `main`，未执行生产部署。

## 下一项

- 待用户按发布流程从 `develop` 合并至 `main` 并部署；下一板块前端优化为书籍（`/library/books` 列表与详情页）。
