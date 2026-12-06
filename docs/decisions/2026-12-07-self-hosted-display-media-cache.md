# 2026-12-07：自托管展示图片允许私有浏览器缓存一天

自托管 `display-only` 的 `/media/v2/a1.<hash>` 在通过当前公开资格、清单绑定和文件完整性校验后，返回 `private, max-age=86400, must-revalidate`。`200` 与 `304` 均使用展示副本的 SHA-256 作为强 ETag，并向 CDN 和 Vercel CDN 分别发出 `no-store`。响应直接使用该路由的私有策略，保留图片安全头。

此规则同时适用于独立清单入口和两站使用的 `published/scoped` 数据库投影加 `private-disk` 入口。两条路径各自继续检查原有资格与绑定。Supabase 展示图片继续使用原有响应策略。

每次到达源站的请求在读盘前后都检查公开资格，并验证所选展示文件的实际字节。条件请求只有通过这些检查后才能返回无正文的 `304`。撤回、隐藏、未授权、缺失、无效请求及错误仍使用 `private, no-store`。已下载的浏览器副本在新鲜期内可能继续显示，最长一天，到期必须重新验证。

本决定取代[自托管展示图片初期策略](2026-10-25-self-hosted-display-media.md)中成功响应的 `no-store`，沿用[版本图片一天回访](2026-11-03-reader-roundtrip-latency.md)及[私有浏览器缓存](2026-10-17-private-media-cache-day.md)中已接受的撤回边界。奖杯图标由独立的 PSN 与 Steam 数据和隐私资格控制，继续使用 `private, no-store`。
