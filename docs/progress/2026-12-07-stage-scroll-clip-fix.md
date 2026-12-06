# 2026-12-07：修复「最近在玩」舞台切换右侧游戏时整体横向错位

执行者：Antigravity。编辑登记：修改 `src/components/recent-games.tsx`、`src/app/games.css` 与本记录。分支 `fix/stage-scroll-clip` 基于最新 `origin/develop`（`452fc35`）。

## 做了什么

- **根因**：PR #574 中为缩略图居中调用了 `thumb.scrollIntoView({ inline: "center" })`。因为 `.stage` 使用了 `overflow: hidden` 且内部 `.stage__ground` 为 `inset: -60px`，浏览器把 `.stage` 视为可编程滚动容器，`scrollIntoView` 在选中右侧游戏（如第 8 张）时把整个 `.stage` 向左滚动，导致左侧大卡盒被截断、右侧露出模糊底图接缝。
- **修复**：
  - `src/app/games.css`：将 `.stage` 的 `overflow: hidden` 改为 `overflow: clip`，保持圆角裁切但彻底禁止 `.stage` 成为滚动容器。
  - `src/components/recent-games.tsx`：移除 `scrollIntoView`，改为仅在 `.stage__rail` 实际横向溢出（`scrollWidth > clientWidth`，如手机端）时对 `.stage__rail` 自身执行 `scrollTo({ left, behavior })` 居中，桌面端完全固定不动，绝不牵动 `.stage` 或页面滚动。

## 接口与 provider

- 未触碰后端接口、数据结构、provider、媒体路由或栏目开关；云端读取 `0 B`。

## 怎么验证的

- 定向测试：`tests/style-scale.test.ts`、`tests/client-boundary.test.ts`、`tests/games-rings.test.ts`、`tests/library.test.ts`、`tests/record-entries.test.ts` 全部通过；`npm run typecheck`、改动文件 `eslint`（0 错误 0 告警）、`npm run privacy:check` 通过。
- 离线 Node 24.21.0 完整 `npm run build` 通过（Turbopack、TypeScript、18 页生成、52 份服务端隐私追踪与自托管重写集成测试均通过）。
- 离线 Node 24.21.0 完整 `npm run check`：3574 项测试中 3573 项通过，唯一失败项为 `tests/check-runtime.test.ts:32`（因本机独立 Node 24 可执行文件名为 `website-node-24.21.0` 而非 `node`，子进程按 `PATH` 查找 `node` 落回 Homebrew Node 26，与本次前端改动无关）。
- 无头 Chrome 真实数据复测：桌面 `1280×860` 点击第 8 张卡（`最终幻想7 重制版 Intergrade`）后 `stage.scrollLeft === 0`、`window.scrollX === 0`、`rail.scrollLeft === 0`，左侧大卡盒 `leftInset === 40px` 完整无裁切；手机 `375×812` 点击第 8 张卡后仅 `.stage__rail` 横向滚动（`railScrollLeft: 207`），`stage.scrollLeft === 0`。

## 限制与下一项

- 仅合入 `develop`，未合入 `main` 与部署；可随下一次发布直接带上线。
