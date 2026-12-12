# 2026-12-07：游戏区白金典藏与展示图浏览器缓存双站部署 #582（Antigravity）

执行者：Antigravity。编辑登记：新增本记录 `docs/progress/2026-12-07-release-582-dual-site.md`（分支 `docs/release-582-dual-site`，基于 `origin/develop` `4a86a6f`）。

用户分阶段授权普通合并发布请求 [#582](https://github.com/jimmyhuang22/NotionBlog/pull/582) 至 `main`，先发布并验收新加坡 ARM64，通过后再发布并验收上海 x86_64，最后逐站退役清理并回写记录。发布合并提交 `b36c26d32d7c2cddc975f597978a8e1c324461cf` 与受检 `develop` 提交 `4a86a6f9e942fbbef99635ee0ebf98dab3a2bb45` 同树（`fb3b50f5bee4c170af324feb29fdf2088e5484f4`）。GitHub Actions 的 [Node 24 完整检查与构建](https://github.com/jimmyhuang22/NotionBlog/actions/runs/47676936478/job/146168797705) 及两项 [隐私历史检查](https://github.com/jimmyhuang22/NotionBlog/actions/runs/47676936467/job/146168797364) 全部通过；外部 `Vercel` 状态上下文因账号已知封锁维持失败，本次两站均由各自架构的自托管产物上线。

## 发布范围、接口与 provider

本次仅发布网站应用，包含 [#579](2026-12-06-games-list-loading-ux.md)（取消无日期列表重分桶、游戏单页条数提至 50、封面平滑淡入与点按反馈）、[#580](2026-12-06-games-platinum-showcase.md)（顶部 4 标签 `在玩 / 通关 / 白金 / 想玩`、「通关」页隐藏普通卡冗余角标、白金卡冷银描边 + 银杯微章 + 白金专属悬停流光、独立「白金」标签页）与 [自托管展示图浏览器缓存](2026-12-07-self-hosted-display-media-cache.md)（`4a86a6f`，展示图复用私有浏览器缓存与强 `ETag` / `304`），并携带 `develop` 上的 #576–#578 文档与同步维护记录。

四份 `package.json` / `package-lock.json` 哈希与两站现役一致；无数据库迁移、内容采集或排程调整。两站继续保持现役 `published/scoped` 数据读取、`legacy` 数据库页面、`private-disk/display-only` 展示媒体与关闭共享缓存模式。本次指定应用回退版本为 [#575](2026-12-06-release-575-dual-site.md)（`4d43db1`）；上海切换前确认存在一份已暂存待切内容批次，切换过程按既有机制原样保留。

| 站点 | 架构 | 本次 `BUILD_ID` | 完成切换（北京时间） | 站内 / 主机检查 | 正式 HTTPS 与专项检查 |
| --- | --- | --- | --- | --- | --- |
| 新加坡 | ARM64 | `kAg68HrmKjGTl1_4K33wB` | 01:28 | 进程健康、错误日志 0、站内 19 项通过 | 直连 HTTPS 17 项基本检查 + 游戏区 Chrome 全项 + 展示图 200/304/404 缓存全过 |
| 上海 | x86_64 | `jNTiDdnydvhX3oAU5FpXu` | 01:38 | 进程健康、错误日志 0、接收器 `Rotation.container(active)` 通过 | 源站正式 TLS 31 项基本检查 + 回环 TLS Chrome 游戏区全项通过；展示图容器端 200/304/404 与缓存头通过，发布时 443 网关覆写 `Cache-Control`（见 12 月 12 日复查） |

## 验收结果

- **预检与切换**：新加坡在独立 release 内通过 build / runtime 预检（构建 123.7 秒、切换 17.4 秒）；上海由本机离线构建 `linux/amd64` 产物（46.6 秒）并生成相对 #575 的 `212,629` 字节差异包（0.7 秒），经 SFTP 传输并在既有交付锁内完成重构校验与切换（`sh-stage` 69.9 秒、`sh-switch` 69.9 秒；worker 上传阶段曾遇一次中继超时，经既有通道重连并复用已核验的差异包回执）。上海接收器只读核对 `Rotation.container(active)` 通过并保留既有待切内容批次。
- **游戏区专项验收（新加坡直连 HTTPS + 上海回环正式 TLS，Chrome 无头）**：
  - `/library/games` 桌面浅色与深色（1280×900）及手机端（375×812）：两站顶部 4 标签顺序均为 `在玩 / 通关 / 白金 / 想玩`，零横向溢出。
  - 「通关」页：两站均 42 款一页出齐、普通卡右上角冗余「通关」角标为 `0`；12 款白金卡均带冷银描边与银杯微章，CSS 悬停流光规则（`240% 100%`）仅绑定 `.game-case[data-platinum]`。
  - 「白金」页：两站均展示 12 款白金典藏卡。
  - 「想玩」页下拉翻页：两站首屏 50 款滚至底部追加至 100 款后，前 20 张卡片顺序 100% 保持且纵向位置偏移 `0px`，上方不冒卡。
  - 回归与负向检查：`/`、`/library/movies`、`/library/books` 零横向溢出、0 页内脚本错误；`/blog` 与 `/projects` 返回 404，安全头正常。
- **展示图浏览器缓存验收（抽查游戏封面 `/media/v2/a1.<hash>?thumbnail=400`）**：
  - **新加坡正式 HTTPS**：首次 GET 返回 `200`（`18,972 B` WebP）、`Cache-Control: private, max-age=86400, must-revalidate`、`CDN-Cache-Control: no-store` 与强 `ETag`；带相同 `If-None-Match` 复请求返回无正文 `304`（`0 B`，`ETag` 与 `CDN-Cache-Control: no-store` 保持一致）；不存在的图片返回 `404` 且 `Cache-Control: private, no-store`。
  - **上海发布时**：应用容器本机端口返回与新加坡一致的 `200`、`Cache-Control: private, max-age=86400, must-revalidate`、`CDN-Cache-Control: no-store` 与强 `ETag`。正式 443 入口也返回强 `ETag`、无正文 `304` 和缺图 `404`，当时网关将 `Cache-Control` 覆写为 `private, no-store`，一天浏览器缓存尚未生效。

### 2026-12-12 展示图缓存复查

北京时间 12 月 12 日，直连新加坡与上海各自的正式 HTTPS 入口，对同一张展示图执行只读抽查。**两站正式入口均确认一天浏览器私有缓存已生效，上海发布时的缓存头问题结案。**

- 两站首次 GET 均返回 `200` 和强 `ETag`，正文各 `18,972 B`。
- 带相同 `If-None-Match` 复请求均返回 `304`，正文为 `0 B`。两站的 `200` 与 `304` 均返回 `Cache-Control: private, max-age=86400, must-revalidate` 和 `CDN-Cache-Control: no-store`。
- 两站不存在的图片均返回 `404` 和 `Cache-Control: private, no-store`。

本轮响应正文共 `37,944 B`，约 `38 KB`。复查仅观察正式入口的实际响应。

## 退役清理、用量与限制

- **新加坡收尾**：清理本次源码暂存 `7,485,273` 字节（约 `7.49 MB`），保留现役 `#582` 与指定回退 `#575`（`pvu_mB-vxfSkZ7s7w_1HJ`），剩余可用空间 `133.03 GiB`。
- **上海收尾**：清理本次差异包与临时分片共 4 份文件 `455,443` 字节（约 `0.46 MB`），保留现役 `#582`、指定回退 `#575`（`Xge0dP8RxT0i0gIenzAZT`）及本次差异基档，剩余可用空间 `12.05 GiB`（仍满足 ≥ 10 GiB 预留，可容纳下次收包、恢复与索引峰值；历史上留存的 23 个旧版应用槽位建议后续按需单独安排旧版本清理）。
- **本机收尾**：移除临时 `linux/amd64` 构建容器与构建卷，验收截图与回执保留在忽略目录 `.local/release-582-dual-site/`。
- **云端用量**：本次获准部署上传约 `7.70 MB`（新加坡源码包 `7.49 MB` + 上海差异包 `0.21 MB`）；双站公网 HTTPS、媒体缓存实测与浏览器验收读量合计约 `14 MB` 左右（远低于每日 50 MB 预算）。
- **限制与下一项**：移动端真机 4 标签触控间距与实机观感待实际设备复核。
