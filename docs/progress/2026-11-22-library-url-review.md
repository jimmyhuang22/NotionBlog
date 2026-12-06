# 2026-11-22：作品库地址分析（Codex）

- 编辑登记：按用户要求分析游戏、书籍与影视详情页地址。本次交付为方案分析与本地进度记录。
- 接口与 provider：Notion 映射把页面 UUID 去掉连字符并转成小写，作为三类详情页的路径尾段。数据库读取按栏目和 slug 查询，路径预检与详情都依赖该查询。作品列表、搜索、规范链接及站点地图消费公开内容的链接。核对见 [Notion 映射](../../src/server/notion/website-repository.ts)、[数据库读取](../../src/server/database/website-repository.ts)、[路由预检](../../src/lib/qualify-route.ts)和[站点地图](../../src/lib/seo/discovery.ts)。
- 地址规则建议：给已公开作品分配固定、按栏目唯一的作品名 slug，由 Notion ID 标识内部记录。尾段优先采用简短的官方英文名或罗马字原名，纯中文作品可用短拼音。同名时以发行年份、作者或版本区分。普通标题修订沿用已分配地址。映射随已发布内容交付到两站，并复用现有公开资格检查。
- 直接切换方案：用户倾向一次性停用三类旧公开详情地址。两站可以只接受名称地址，旧地址统一返回 404。列表、站内搜索及站点地图使用新地址，同时盘点已发布正文中保存的作品链接和手工粘贴的站内 URL。已收录旧地址会在重新抓取后退出索引，新地址通过站内链接和站点地图发现。见 [正文链接转换](../../src/server/notion/blocks.ts)和 [Google 的 HTTP 状态说明](https://developers.google.com/crawling/docs/troubleshooting/http-status-codes)。
- 验证与限制：只读抽查用户提供的一条公开游戏详情，HTTP 200，HTML 下载约 17 KB，canonical 和 Open Graph URL 均指向现有 ID 地址。全库名称冲突尚未盘点。未直连项目数据库、Notion 或存储。
- 下一项：方案确定后，先生成三类作品的候选地址及冲突清单，核对现有链接的迁移和撤回行为，再准备实现。
