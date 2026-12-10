# 2026-12-10：跨栏目动效、加载优先级与皮肤统一优化双站部署 #597（Antigravity）

执行者：Antigravity。编辑登记：新增本记录 `docs/progress/2026-12-10-release-597-dual-site.md`（分支 `docs/release-597-dual-site`，基于 `origin/develop` `841df0e`）。

按用户本次正式授权，发起 `develop -> main` 普通合并发布请求 [#597](https://github.com/jimmyhuang22/NotionBlog/pull/597)，待 GitHub Actions 完整集成检查通过后普通合并 `main`，并按序完成新加坡 ARM64 与上海 x86_64 双站正式部署。发布合并提交 `ece17af59cbd63ebedd18f0d3a42c59577a6bfd0` 与受检 `develop` 提交 `841df0e0dac8d7c45ecb6e1a637616bbc85ae936` 同树（`1b947882e88aa96c686d833885b9aa030e5c001e`）。GitHub Actions 的 [Node 24 完整检查与构建](https://github.com/jimmyhuang22/NotionBlog/actions/runs/48469943991/job/148891337223)（13m09s）及两项 [隐私历史检查](https://github.com/jimmyhuang22/NotionBlog/actions/runs/48469943972/job/148891337418) 全部通过；外部 `Vercel` 状态因账号已知封锁维持失败，本次两站均由各自架构的自托管产物上线。

## 发布范围、接口与 provider

本次仅发布网站纯前端组件与样式改动，包含 [#595](2026-12-10-release-594-dual-site.md)（上次双站发布 #594 进度记录）与 [#596](2026-12-10-library-unified-polish.md)（游戏 / 影视 / 书籍跨栏目动效、UI/UX 与加载速度统一优化：封面 4 档加载优先级 `high / eager / lazy / low`、详情页 React `preload` 补齐 `fetchPriority="high"`、侧边与底部邻接跳转经 `WorkLink` 即时预取与封面预热、长列表第 3+ 年份组 `content-visibility: auto`、`PageSwitch` 快照剥离悬浮 dock 与侧边句柄并冻结吸顶年份标与游戏侧栏、书籍/游戏详情 Tab 切换 `data-switched` 微浮显入、统一 `:active` 与 `:focus-visible` 反馈、修复书籍「在读」筛选待定态淡暗遗漏，以及修复 Ink / Island / Y2K 内层 `.cover` 阴影泄漏与 Y2K 半透明书籍头图）。

四份 `package.json` / `package-lock.json` 哈希与两站现役一致；未改动数据库协议、后端 API、媒体路由、栏目开关、内容采集或排程。两站继续保持现役 `published/scoped` 数据读取、`legacy` 数据库页面、`private-disk/display-only` 展示媒体与关闭共享缓存模式。本次指定应用回退版本为 [#594](2026-12-10-release-594-dual-site.md)（`c50db30`）；上海无在途待切内容批次（`parkedPending: false`）。

| 站点 | 架构 | 本次 `BUILD_ID` | 完成切换（北京时间） | 站内 / 主机检查 | 正式 HTTPS 与专项验收 |
| --- | --- | --- | --- | --- | --- |
| 新加坡 | ARM64 | `q9yVB62jSM_nyMF_8HkEe` | 12:26 | 进程健康、错误日志 0、站内 19 项通过 | 直连 HTTPS 17 项基本检查 + 游戏/影视/书籍列表与三类详情页 Chrome 全项通过 |
| 上海 | x86_64 | `Sc3ido7SMqlk9PveQIKgj` | 12:34 | 进程健康、错误日志 0、接收器 `Rotation.container(active)` 通过 | 源站正式 TLS 31 项基本检查 + 回环正式 TLS Chrome 跨栏目与转场全项通过 |

## 验收结果

- **预检与切换**：新加坡在独立 release 内一次通过 build / runtime 预检（构建 90.3 秒、切换 16.0 秒）；上海由本机离线构建 `linux/amd64` 产物（44.6 秒）并生成相对 #594 的 `167,642` 字节差异包（0.7 秒），一次通过 SFTP 传输（50.3 秒）并在既有交付锁内完成重构校验与切换（`sh-stage` 78.1 秒、`sh-switch` 107.0 秒）。上海接收器只读核对 `Rotation.container(active)` 通过。
- **双站 Chrome 专项验收（新加坡直连正式 HTTPS + 上海回环正式 TLS）**：
  - 三类列表页（`/library/games`、`/library/movies`、`?status=wishlist`、`/library/books`、`?status=reading`、`?status=wishlist`）：两站均验证工具栏与主标题严格左对齐（`toolsLeftDiff === 0`）、影视/书籍首屏前 2 张主封 `fetchpriority="high"`、影视第 3+ 年份组 `content-visibility: auto`、Ink 与 Island 皮肤下内层 `.cover` 无阴影泄漏（`boxShadow === "none"`）、四套皮肤（`ink / apple / island / y2k`）× 浅/深色 8 组组合与手机 `375px` 均零横向溢出。
  - 三类详情页（游戏 P5S、影视《绝命毒师 第二季》、书籍《沉默的大多数》）：两站均验证影视与书籍 800 宽主封 `fetchpriority="high"`、侧边邻接封面 `fetchpriority="low"`、Y2K 书籍头图半透明渐变（`linear-gradient(rgba(255, 255, 255, 0.72), rgba(255, 255, 255, 0.16))`）自然透出网格背景且无内层 `.cover` 阴影泄漏；书籍详情 `读后感 | 摘录 57` 点击与键盘 `ArrowLeft` 切换均触发 `.book-panel[data-switched]` 及 `#excerpts` 同步；游戏详情保留 `.work__edges` 与底部 `.work__foot-nav`，影视/书籍详情仅保留宽屏侧边 `.work__edges--poster` 且无底部跳转条。
  - 跨页转场与回归：在书籍详情页实际点击侧边句柄跳转至邻接作品（《沉默的大多数》→《算法导论（原书第3版）》），验证转场快照剥离旧 `.work__edges` 且完成后页面仅存 1 份 `.work__edges`、零重影零溢出；首页 `/` 及全部测试页面均 0 页内脚本错误、关闭栏目 404 与媒体负向 404（`private, no-store`）正常。

## 退役清理、用量与限制

- **新加坡收尾**：清理本次源码暂存 `7,522,308` 字节（约 `7.52 MB`），保留现役 `#597` 与指定回退 `#594`（`BndFsWE-L7G_k3tXpVhcc`），剩余可用空间 `126.94 GiB`，容量充足。
- **上海收尾**：清理本次 4 份临时部署文件共 `365,378` 字节（约 `0.37 MB`），保留现役 `#597`、指定回退 `#594`（`g5UgQVRobZIvXKZcj-yos`）及本次差异基档，剩余可用空间 `25.02 GiB`（远高于 10 GiB 预留，可容纳后续收包、恢复与索引峰值）。
- **本机收尾**：移除临时 `linux/amd64` 构建容器与构建卷，验收截图与回执保留在忽略目录 `.local/release-597-dual-site/`。
- **云端用量**：本次获准部署上传约 `7.89 MB`（新加坡源码包 `7.52 MB` + 上海差异包与控制文件 `0.37 MB`）；双站公网 HTTPS 与浏览器验收（含脚本选择器修正复跑）合计读量约 `29.20 MB`（新加坡 `24.41 MB` + 上海 `4.79 MB`；连同同日稍早 #594 发布只读 `8.81 MB`，当日累计 `38.01 MB`，低于每日 50 MB 预算）。
- **限制与下一项**：
  - 上海浏览器验收经只读回环正式 TLS 通道完成，并沿用 `media_limit = 4` 占位省流策略；移动端真机按压触感与慢网冷缓存体感待实机复核。
  - 游戏 / 影视 / 书籍三类列表、详情与跨栏目统一优化均已双站上线；后续按计划推进相册、学习与搜索板块优化。
