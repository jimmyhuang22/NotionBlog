# 2026-12-11：搜索浮层与完整搜索页极简改版（路由感知范围、封面与极简元信息、正数栏目筛选）

## 改动内容

- **唯一入口 + 按页面路由自动感知搜索范围**：
  - 保留右上角全局搜索图标与 `/`、`⌘K` 快捷键作为唯一入口（各栏目工具栏不增额外搜索按钮）。
  - 在 [search.ts](../../src/lib/search.ts) 新增纯函数 `searchScopeForPath`、`positiveSearchKinds`、`searchHitFacts`、`searchCoverAspect`、`pushRecentQuery`：在首页 `/`、搜索页 `/search`、关于 `/about`、作品 `/works` 打开默认搜全站；在影视 / 书籍 / 游戏 / 相册 / 动态 / 学习 / 文章 / 项目列表及详情页打开时，自动默认限定为当前栏目（仅限已开启的内容类型），输入框前展示轻巧可移除范围胶囊（如 `影视 ×`），点 `×` 或在空输入按 `Backspace` 一键扩到全站；本栏目 0 结果时直接提供一键「搜全站」按钮。
  - 在 [layout.tsx](../../src/app/layout.tsx) 将服务端计算的 `enabledKinds` 与 `timeZone` 传入 `SearchPalette`，避免客户端依赖服务端环境变量。
- **极简 v2 浮层快捷搜索（[search-palette.tsx](../../src/components/search-palette.tsx)）**：
  - 未输入时恢复轻量 Spotlight 形态：去掉冗余栏目条、大卡片与底部快捷键说明书，仅在本地有历史记录（[search-history.ts](../../src/components/search-history.ts)，`localStorage` 最多 5 条、可一键清空）时呈现一行极轻的最近搜索词。
  - 接入后端已有 `cover`、`details` 与 `kindCounts`：仅在全站命中跨 ≥ 2 个栏目时展示正数下划线筛选条（绝不显示 `0` 命中栏目）；每条结果在有封面时按比例呈现小封面（影视 `2:3` / 书籍 `10:14` / 游戏 `16:9` / 相册 `4:3`），无封面的笔记/动态不放占位方块、干净左对齐；标题下方只保留 1 行高信噪比辨识信息（如 `刘慈欣`、`Steam · 70 小时`、`剧集 · 看过`），锁定单栏目时不再重复栏目名；标题未命中关键词时才展示 1 行正文摘录。
  - 补充输入清空按钮（隐藏浏览器原生重复清除图标），切栏目与点历史词即时触发不额外防抖。
- **完整搜索页 `/search` 同步瘦身（[page.tsx](../../src/app/search/page.tsx)）**：
  - 保留 `/search` 作为分页、分享、手机端与无脚本承接页（不占主导航入口）。
  - 新增 [search-form.tsx](../../src/components/search-form.tsx)（内联清空与最近搜索记忆）、[search-kind-tabs.tsx](../../src/components/search-kind-tabs.tsx)（仅展示正数命中栏目，并借助 `sessionStorage` 记忆当前关键词的全站计数，切栏目不抖动且不增加服务端请求）、[search-recent-chips.tsx](../../src/components/search-recent-chips.tsx)（空状态最近搜索词）。
  - 升级 [search-results.tsx](../../src/components/search-results.tsx) 与 [search-start.tsx](../../src/components/search-start.tsx)，并在 [library.css](../../src/app/library.css) 与 [skins.css](../../src/app/skins.css) 同步 4 套皮肤（Ink / Apple / Island / Y2K）浅深色与待定态淡暗样式。

## Provider 与云端只读用量

- 本次 0 次云端读取（0 KB）；交互原型与视觉核验均复用 `.local/` 本地缓存，代码验证基于离线 `mock` fixtures。

## 验证记录

- 专项测试（26/26 通过）：`tests/search.test.ts`（含新增 4 组范围/正数栏目/元信息/最近搜索单测）、`tests/style-scale.test.ts`、`tests/client-boundary.test.ts`、`tests/website-search.test.ts`、`tests/search-result-details.test.ts`、`tests/record-entries.test.ts`。
- 静态与隐私检查：`npm run privacy:check`（2819 个文件全部通过）、`npm run typecheck`、`npx eslint src --quiet`（0 error）。
- 视觉核验：Headless Chrome 实测真实生产样式覆盖 Ink（深色）、Island 与 Y2K 皮肤下的 `/search` 与浮层搜索，确认范围胶囊、正数下划线栏目条、封面缩略图与无封面左对齐条目表现一致。
- 离线 Node 24（`website-node-24.21.0`）`npm run build` 通过（含 52 条服务端 trace 隐私校验与 self-hosted rewrite 集成测试）；完整 `npm run check`（隐私、类型、ESLint、协议摘要校验及全量单测）通过 `3585 / 3586`（唯一失败为本机已知环境相关项 `tests/check-runtime.test.ts:32`）。

## 限制说明

- 本机独立 Node 24 二进制名为 `website-node-24.21.0`，`npm run check` 中 `tests/check-runtime.test.ts:32` 因 `PATH` 子进程查找 `node` 会解析到 Homebrew Node 26 而出现已知环境相关失败；其余全部测试与协议检查通过。
- 本任务仅合并至 `develop`，未触碰 `main`，未执行生产部署。

## 下一项

- 游戏 / 影视 / 书籍 / 搜索四个板块均已完成并合入 `develop`；可先发布上线，随后推进相册与学习板块。
