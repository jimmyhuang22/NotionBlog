# 2026-12-08：影视列表页视觉改版、工具栏基准线统一与 FLIP 动效接入

执行者：Antigravity。编辑登记：新增 `src/components/movie-tools.tsx`，修改 `src/lib/library.ts`、`src/components/library-grid.tsx`、`src/components/game-wall-motion.ts`、`src/app/library/[type]/page.tsx`、`src/app/library.css`、`src/app/games.css`、`src/app/skins.css`、`tests/library.test.ts` 与本记录。分支 `feat/movies-list-polish` 基于最新 `origin/develop`（`e6617c3`）。

## 做了什么

- **影视列表页视觉改版（方案一乙 + 星标 1 + 想看 1）**：
  - 将 `/library/movies` 升级为 `1240px` 宽幅（`wrap--wide movie-page`），接入与游戏页一致的左侧固定年轮标尺与滚动描边填色物理效果（年轮仅保留总部数如 `28 部`，不叠加五星计数）；1–2 部少片年份（如 2025）自动展开为无外框特写排布（`.movie-feature`，含海报、暖金星标、公共评分、观影日期、导演与题材）。
  - 新增 `movieStarCount` 与 `movieWishlistMeta` 纯函数与单元测试：看过卡片以暖琥珀金 SVG 矢量五角星取代系统 emoji 星星，悬停时观影日期柔和浮现于海报底角、不再覆盖星标；想看卡片（375 部）告别满屏「未评分」，展示公共评分、题材与豆瓣 `TOP 250` 轻金标；非电影类型角标改毛玻璃样式。
- **工具栏统一、零跳动切换与底部悬浮 Dock**：
  - 新增 `MovieTools`（`看过 / 想看` `.segmented--tabs` 滑动标签 + 年份 `.segmented--lift` 滑动胶囊条 + 同风格排序胶囊 + 吸底毛玻璃 `.movie-dock`），并与游戏页 `.game-tools` 统一为与主标题左对齐基准线，单行排布且在 `全部 / 单年 / 想看` 之间切换时工具栏零位移；「看过」切具体年份时保持左侧年轮栏与 5 列海报网格结构稳定，消除跳变。
  - 将影视分页大小从 `24` 提升至 `48`，首屏前 12 张海报设为 `eager` 预加载。
- **UI/UX 动效接入与四套皮肤适配**：
  - 扩展 `game-wall-motion.ts` 支持 `.movie-page` / `.movie-poster`，为影视页切年份、切排序、切状态与底部 Dock 回顶接入同款 FLIP 滑移与 28ms 错峰入场动画；为想看页 `TOP 250` 经典海报加入专属暖金斜向流光与片名悬停强调联动（均遵循 `prefers-reduced-motion`）。
  - `src/app/skins.css` 补齐墨水、苹果、岛屿、千禧四套皮肤下 `.movie-tools` 标签指示条与影片标题排版。

## 接口与 provider

- 业务接口、数据结构、栏目开关、服务端与 provider 均未改动；未触碰 `src/app/api/` 与 `src/app/media/`。
- 本地真实数据原型对比共只读拉取元数据与 60 张海报（累计约 `2.2 MB`，分两日读取均远低于每日 50 MB 限额），全部缓存于忽略目录 `.local/`。

## 怎么验证的

- 定向测试：`tests/style-scale.test.ts`、`tests/client-boundary.test.ts`、`tests/library.test.ts`（含 `movieStarCount`、`movieWishlistMeta` 新增用例）、`tests/record-entries.test.ts`（19/19）全部通过；`npm run typecheck`、改动文件 `eslint`（0 error / 0 warning）、`npm run privacy:check`（2788 文件）通过。
- 离线 Node 24.21.0 完整 `npm run build` 通过：Turbopack 编译、TypeScript、18 个页面生成、52 份服务端产物隐私追踪检查与自托管重写集成测试均通过。
- 离线 Node 24.21.0 完整 `npm run check`：3574 项测试中 3573 项通过，唯一失败项为 `tests/check-runtime.test.ts:32`（本机独立 Node 24 可执行文件名为 `website-node-24.21.0` 而非 `node`，子进程按 `PATH` 查找 `node` 落回 Homebrew Node 26，与本次前端改动无关）。
- 本机与 MBP 局域网真实数据预览经无头 Chrome 实测确认：桌面 `1360px`（墨水浅色、岛屿深色、想看深色）与手机 `375px` 下零横向溢出；年份滑动胶囊垂直居中误差 `0px`；`全部 / 2024 / 2025 / 想看` 切换时工具栏固定单行零位移（`toolsLeft: 88, toolsTop: 264, toolsHeight: 54`），左侧年轮栏仅展示总部数（`1 部 / 28 部 / 53 部`）且切单年保持结构稳定不跳变。

## 限制与下一项

- 移动端真机下年份横滑胶囊条与底部悬浮 Dock 触控手感待下次发布后复核；本次不合入 `main`、不执行部署。
- 影视列表页完成后，下一项按计划推进 **影视详情页（`/library/movies/[slug]`）** 的排版与交互打磨。
