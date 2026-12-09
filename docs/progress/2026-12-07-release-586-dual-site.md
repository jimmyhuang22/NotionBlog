# 2026-12-07：游戏详情页排版打磨与舞台防错位双站部署 #586（Antigravity）

执行者：Antigravity。编辑登记：新增本记录 `docs/progress/2026-12-07-release-586-dual-site.md`（分支 `docs/release-586-dual-site`，基于 `origin/develop` `66cfd03`）。

用户明确授权发起 `develop -> main` 普通合并发布请求 [#586](https://github.com/jimmyhuang22/NotionBlog/pull/586)，待平台检查通过后合并 `main` 并按顺序完成新加坡 ARM64 与上海 x86_64 双站正式部署。发布合并提交 `f3b626ca3776fa3e1552b81269e759b143a6a354` 与受检 `develop` 提交 `66cfd0342af2945efcfe7fd84d7fbbe0ef26ffd9` 同树（`e6e2023b359ecadbad8ea9dfe9e228ac111a6d64`）。GitHub Actions 的 [Node 24 完整检查与构建](https://github.com/jimmyhuang22/NotionBlog/actions/runs/47761069617/job/146435399154)（14m41s）及两项 [隐私历史检查](https://github.com/jimmyhuang22/NotionBlog/actions/runs/47761069447/job/146435397830) 全部通过；外部 `Vercel` 状态因账号已知封锁维持失败，本次两站均由各自架构的自托管产物上线。

## 发布范围、接口与 provider

本次仅发布纯前端视觉与交互改动，包含 [#583](2026-12-07-release-582-dual-site.md)（上次发布进度记录）、[#584](2026-12-07-stage-scroll-clip-fix.md)（修复「最近在玩」选中右侧靠后缩略图时 `.stage` 整块横向滚动裁切左侧大盒的 bug）与 [#585](2026-12-07-game-detail-polish.md)（游戏详情页头图聚光压暗、完整展示简介、悬浮「← 返回游戏」、980px 通栏时间线与左右顶齐双栏、左栏合一并隐藏「未评分」、宽屏 `>=1280px` 边缘把手与底部收尾栏、奖杯列表顶部「收起」、四套皮肤适配、平板 `<=820px` 单栏修复，以及游戏列表白金卡纯银杯小圆章）。

四份 `package.json` / `package-lock.json` 哈希与两站现役一致；未改动数据库、后端 API、媒体路由、栏目开关、内容采集或排程。两站继续保持现役 `published/scoped` 数据读取、`legacy` 数据库页面、`private-disk/display-only` 展示媒体与关闭共享缓存模式。本次指定应用回退版本为 [#582](2026-12-07-release-582-dual-site.md)（`b36c26d`）；上海既有待切内容批次在切换中按原样保留。

| 站点 | 架构 | 本次 `BUILD_ID` | 完成切换（北京时间） | 站内 / 主机检查 | 正式 HTTPS 与专项验收 |
| --- | --- | --- | --- | --- | --- |
| 新加坡 | ARM64 | `jwzH3WiZH3i8jkcWheZGq` | 14:23 | 进程健康、错误日志 0、站内 19 项通过 | 直连 HTTPS 17 项基本检查 + 游戏列表与详情页 Chrome 全项通过 |
| 上海 | x86_64 | `UoEeNNV3akhDkt7xUzHv-` | 14:32 | 进程健康、错误日志 0、接收器 `Rotation.container(active)` 通过 | 源站正式 TLS 31 项基本检查 + 回环正式 TLS Chrome 游戏列表与详情页全项通过 |

## 验收结果

- **预检与切换**：新加坡在独立 release 内通过 build / runtime 预检（构建 91.0 秒、切换 16.2 秒）；上海由本机离线构建 `linux/amd64` 产物（48.3 秒）并生成相对 #582 的 `167,556` 字节差异包（0.6 秒），经 SFTP 传输并在既有交付锁内完成重构校验与切换（`sh-stage` 160.5 秒、`sh-switch` 136.8 秒）。上海接收器只读核对 `Rotation.container(active)` 通过并保留既有待切内容批次。
- **双站 Chrome 专项验收（新加坡直连正式 HTTPS + 上海回环正式 TLS）**：
  - `/library/games` 桌面（1280×900）：点击最右侧第 8 张卡（`最终幻想7 重制版 Intergrade（Switch 2）`）后，两站均满足 `.stage` 计算样式 `overflow-x: clip`、`stageScrollLeft === 0`、`windowScrollX === 0`、`railScrollLeft === 0`、左侧大卡盒 `heroLeftInset === 40px` 完整无裁切；12 张白金卡右上角均为纯银杯小圆章（无「白金」文字，含 `.game-case__cup` 与 `title="白金"` / `aria-label="白金"`）。
  - `/library/games` 手机端（375×812）：两站零横向溢出；点击第 8 张卡后仅 `.stage__rail` 横向居中滚动（`railScrollLeft: 207`），`stageScrollLeft === 0`。
  - 游戏详情页（抽查 PS4 白金《女神异闻录５ 乱战：魅影攻手》与 Steam《识质存在》，桌面 1320×900 + 平板 768×900 + 手机 375×812）：两站均验证左上悬浮「← 返回游戏」（无旧面包屑）、完整展示简介（无 `.game-intro__more` 展开按钮）、时间线通栏宽 `980px`、左右主卡顶部严格平齐（`recordTop === panelTop === 797px`）、「关于」并入「我的游玩」且未评分游戏无「未评分」占位、单平台无重复右侧平台标注、宽屏 `>=1280px` 边缘把手与底部收尾栏 `.work__foot-nav` 正常、展开奖杯后筛选栏顶部「收起」按钮可用；平板 `768px` 单栏排布与手机 `375px` 均零横向溢出。
  - 回归与负向检查：`/`、`/library/movies`、`/library/books` 两站均零横向溢出、0 页内脚本错误；`/blog` 与 `/projects` 返回 404，安全头与媒体负向 404 正常。

## 退役清理、用量与限制

- **新加坡收尾**：清理本次源码暂存 `7,491,688` 字节（约 `7.49 MB`），保留现役 `#586` 与指定回退 `#582`（`kAg68HrmKjGTl1_4K33wB`），剩余可用空间 `131.85 GiB`。
- **上海收尾**：4 份本次临时文件已全部清理完成（首次清理 SSH 回程超时前已完成删除，二次复核确认 `previouslyPresent: 0`），保留现役 `#586`、指定回退 `#582`（`jNTiDdnydvhX3oAU5FpXu`）及本次差异基档，剩余可用空间 `11.05 GiB`（仍满足 ≥ 10 GiB 预留；上海目前留存 24 个更旧的历史应用槽位，距 10 GiB 预留门槛余量约 1.05 GiB，建议下次发布前单独安排旧版本槽位退役清理）。
- **本机收尾**：移除临时 `linux/amd64` 构建容器与构建卷，验收截图与回执保留在忽略目录 `.local/release-586-dual-site/`。
- **云端用量**：本次获准部署上传约 `7.66 MB`（新加坡源码包 `7.49 MB` + 上海差异包 `0.17 MB`）；双站公网 HTTPS 与浏览器验收可计读量合计约 `12.92 MB`（新加坡 `6.23 MB` + 上海 `6.69 MB`，远低于每日 50 MB 预算）。
- **限制与下一项**：
  - 上海浏览器验收经只读回环正式 TLS 通道完成（海外直连受路由影响命中新加坡边缘）；移动端真机手势体验待实机复核。
  - 后续可择机安排两项独立运维项：① 清理上海历史上积累的 24 个旧版应用槽位以扩大磁盘余量；② 按前次交接确认是否放行上海 443 网关正式域名的上游 `Cache-Control`。
