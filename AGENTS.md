<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

## 版本交付

每轮可交付的更新按 [补丁版本流程](docs/guides/releases.md) 执行。开始新一轮时从最新 `origin/main` 运行 `npm run release:next` 创建 `fms688/vX.Y.Z`，同一轮的后续提交沿用该分支。每轮只增加一次补丁号，移动端版本独立维护。

在 `更新md/` 记录实际变更、数据影响、验证与回滚。按路径选择提交内容，运行 `npm run release:verify`。通过 PR 合入 `main` 前核对最新提交、CI 和仓库审阅要求，合并后核验远端主线并保留版本分支，继续跟进 [Releases 与 Pages](docs/guides/publishing.md)，核对版本标签、两个发布包、校验值和线上站点。
