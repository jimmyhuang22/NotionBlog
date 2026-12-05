# 项目开发约定

开工读 [项目入口](docs/START_HERE.md) 和本机 `.local/PROJECT_MEMORY.md` 开头的现行要求（如有），再按任务查资料。Codex 负责工程、后端、同步与发布，Claude 负责视觉和交互。核对同一逻辑的在途改动。用户后续指令优先。

## 分支与合并

- 从最新 develop 开单任务短期分支，向 develop 提 PR，普通合并后删分支。Git 文案用英文，项目文档及界面用中文。提交前核对暂存内容并运行隐私检查。合并前确认没有发布 PR、冲突或相关上游变更，并核对实际合入内容与受检版本一致。同一逻辑、依赖、契约、fixtures、配置、数据库协议或检查环境若有变化，或无法判断影响，先整合并验证。无关变更不重跑检查。
- 代码或构建输入有变更时集中跑 `npm run check` 与 `npm run build`。纯文档检查记录格式、链接、差异及隐私。develop PR 记录受检提交、验证和限制。解决已知失败后可自行合并，平台证据按实际状态记录。
- 从 develop 向 main 发普通合并的发布 PR，验证完整集成版本与平台检查。发布 PR 打开期间暂停合并到 develop，用户明确解除时恢复。main 只由用户或用户当次指定的代理合并。两条长期分支禁止直接提交、推送或改写历史。部署单独授权，按[生产部署](docs/PRODUCTION_DEPLOYMENT.md)核对目标和回退条件。
- 需用户先看方案的视觉改动，以及依赖、共享契约、fixtures、栏目开关、全局入口和公开范围变更，先征得用户确认。

## 云端流量、授权与重试

- 项目云端小量只读可直接执行，每日累计 50 MB 以内并记录用量。写入、安装、配置、凭据、排程、正式发布、云端预览、批量下载、备份、全量同步和超额读取先说明用量及时间并征得同意。用户同意方案即授权其执行，除非只要求准备。批准覆盖同一任务，直到完成、用户叫停或用量明显超出。
- 无写入和发布的临时错误最多重试三次，限流时退避。写入结果不明、数据或身份对不上，或可能越过公开范围时暂停并问用户。一项工作走一条执行线，互斥用已有锁。用提交号、路径或实际效果核验，封存、清单、签收和不可回读的证明不作前提。

## 公开与记录

- 内容按[已授权范围](docs/REQUIREMENTS.md)发布。来源、凭据、私有正文与个人配置留在服务端或忽略目录，提交前人工核对。仓库公开不扩大内容公开范围。
- 每项工作在 [docs/progress](docs/progress/README.md) 留一份进度，写明改动、provider、验证、限制和下一项。长期要求变更同步 [项目需求](docs/REQUIREMENTS.md) 和 [决策](docs/decisions/README.md)，单次批准写进进度，个人信息写进本机记忆。

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
