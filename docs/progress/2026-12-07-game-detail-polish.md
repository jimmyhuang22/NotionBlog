# 2026-12-07：游戏详情页排版体验打磨与白金卡纯图标微章

执行者：Antigravity。编辑登记：修改 `src/components/game-intro.tsx`、`src/components/work-edges.tsx`、`src/app/library/[type]/[slug]/page.tsx`、`src/components/work-detail.tsx`、`src/components/game-panel.tsx`、`src/components/game-trophies.tsx`、`src/components/library-detail-loading.tsx`、`src/components/game-case.tsx`、`src/app/games.css`、`src/app/skins.css` 与本记录。分支 `feat/game-detail-polish` 基于最新 `origin/develop`（`9890653`）。

## 做了什么

- **详情页头图聚光压暗、完整简介与极简返回入口（1丙 + 选法 A）**：
  - 将 `GameIntro` 改为零 JS 服务端组件，去掉 2 行截断与「展开全文 / 收起」按钮，直接完整呈现游戏简介。
  - `.game-band::before` 改用左下角径向聚光压暗（保留右侧主体亮色）并配合顶部柔和渐变压暗；左上角面包屑精简为悬浮白字 **`← 返回游戏`**（`.game-band__back`，悬停时左箭头轻微左移，去掉重复的游戏标题）。
- **下方内容区重排（方案 3 · 通栏时间线 + 左栏合一 + 右栏精修）**：
  - 将 `GameDates` 移至 `.work-game` 顶部通栏（`grid-column: 1 / -1`），略微收紧留白并为「体验日期」实心节点补充柔和强调光晕；同步更新 `LibraryDetailLoading` 骨架屏结构，避免切换闪烁。
  - 左栏「关于」（开发 / 发行 / 类型）以轻虚线收纳进「我的游玩」卡片底部；未评分时隐藏「未评分」占位；右栏单平台游戏隐去重复的右侧平台名（多平台保留切换胶囊）。
- **宽屏相邻导航与底部收尾栏（2甲）**：
  - 宽屏桌面左右边缘悬浮把手阈值提高至 `1280px` 并加入毛玻璃质感，避免中屏拥挤；同时在主栏底部新增克制的单行收尾导航条（`.work__foot-nav`：`← 上一款 · 返回游戏列表 · 下一款 →`），防止读到页面末尾出现死胡同。
- **奖杯区块与列表交互精修（3乙）**：
  - 左侧单平台奖杯摘要整块保持可点击直达 `#trophies`（带对应平台图标、悬停背景与微缩放，去掉多余的「查看奖杯明细」文字）；展开全部奖杯的顶部筛选栏右侧新增「收起」按钮。
  - 为单条最难奖杯卡片补充柔和微光底与稀有度胶囊，奖杯列表行增加悬停底并提亮低获得率（`<= 25%`）数字。
- **多皮肤适配、平板响应式与游戏列表白金圆章（4甲 + 工程修复）**：
  - `src/app/skins.css` 适配苹果、岛屿、千禧皮肤下的详情页卡片标题、标签与时间线年份排版；深色模式详情卡片补充顶部细微高光边。
  - 修复 `641px–899px` 平板/半屏双栏挤压：`<= 960px` 收紧侧栏至 `248px`，`<= 820px` 提前切换为单栏阅读顺序（`我的游玩 → 时间线 → 游玩感受/奖杯 → 录像`）。
  - 游戏列表页 `GameCase` 右上角白金徽章去掉「白金」两字，保留银白金属小奖杯圆章（含 `title="白金"` 与无障碍标签，小卡容器同步等比缩放）。

## 接口与 provider

- 业务接口、数据结构、栏目开关、服务端与 provider 均未改动；未触碰 `src/app/api/` 与 `src/app/media/`。
- 全程局域网原型对比与实景验证均复用 `.local/` 本地缓存，本次新增云端读取 `0 B`。

## 怎么验证的

- 定向测试：`tests/style-scale.test.ts`、`tests/client-boundary.test.ts`、`tests/game-trophies.test.ts`、`tests/games-rings.test.ts`、`tests/library.test.ts`、`tests/record-entries.test.ts`（36/36）全部通过；`npm run typecheck`、改动文件 `eslint`（0 error）、`npm run privacy:check`（2785 文件）通过。
- 离线 Node 24.21.0 完整 `npm run build` 通过：Turbopack 编译、TypeScript、18 个页面生成、52 份服务端产物隐私追踪检查与自托管重写集成测试均通过。
- 离线 Node 24.21.0 完整 `npm run check`：3574 项测试中 3573 项通过，唯一失败项为 `tests/check-runtime.test.ts:32`（本机独立 Node 24 可执行文件名为 `website-node-24.21.0` 而非 `node`，子进程按 `PATH` 查找 `node` 落回 Homebrew Node 26，与本次前端改动无关）。
- 本机与 MBP 局域网真实数据预览经无头 Chrome 实测确认：桌面 `1320px` 浅色/深色与四套皮肤下时间线通栏宽 `980px`、左右主卡顶部严格平齐（`recordTop === panelTop`）、奖杯摘要带 Steam / PlayStation 平台图标、单平台无重复标注、展开奖杯顶部「收起」与底部单行收尾栏正常；平板 `768px` 与手机 `375px` 单栏顺序正确、无横向溢出；游戏列表白金卡右上角纯银杯圆章在全平台顶条显示清晰。

## 限制与下一项

- 移动端真机触控手感与全量简介重生成后的多段落观感待下次发布后复核；本次不合入 `main`、不执行部署。
- 本项合入 `develop` 后，游戏列表页与游戏详情页打磨告一段落，下一阶段按计划进入影视区（Movies）。
