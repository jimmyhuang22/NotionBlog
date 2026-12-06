# 2026-11-22：游戏奖杯线上状态抽查（Codex）

- 双站部署记录确认上海和新加坡已随 #409 采用同一批 47 套 PSN 奖杯统计。逐个奖杯的读取和展示代码随 #431 部署，正式库仍待第二步迁移与数据导入。[第一步发布](https://github.com/jimmyhuang22/NotionBlog/pull/409) · [PSN 明细交付](https://github.com/jimmyhuang22/NotionBlog/pull/426) · [#431 发布](https://github.com/jimmyhuang22/NotionBlog/pull/431)
- 通过正式域读取游戏列表、两款游戏详情和对应的游戏详情 JSON 接口，共五次 GET，响应正文传输约 62 KB，均为 HTTP 200。其中一款在左栏显示独立的 PS4 和 PS5 统计，另一款未返回统计，页面按预期省略奖杯区。两份接口响应均未返回逐个奖杯。本轮从同一公网入口抽查，双站采用情况以部署记录为准。
- Steam 已完成一款游戏的只读可行性验证，待接入采集和发布。[Steam 权限验证](https://github.com/jimmyhuang22/NotionBlog/pull/424)
