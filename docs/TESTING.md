# 验证指南

[文档导航](README.md) · [版本流程](guides/releases.md) · [本机启动](../README.zh-CN.md#快速启动)

## 发布前检查

完整套件使用 Windows x64 和 Node.js 25.9.0。插件宿主需要运行时同时支持 `--permission` 和 `--allow-net`，已验证的组合见 [CI 配置](../.github/workflows/verify.yml)。前端的 Windows 运行时测试也会加载 `server/node_modules/better-sqlite3`，因此两个依赖目录都要安装。

```bash
npm ci
npm --prefix server ci
npm run release:verify
```

`release:verify` 依次检查版本、运行 ESLint、前端与服务端测试、Webpack 静态构建，最后核对首页、登录页和注册页的版本标题。两组测试分别以两个进程并发运行，减少真实 npm 插件构建与其他测试争用资源的机会。任一步骤出错都会返回非零退出码。

## 分项复现

| 命令 | 检查范围 |
| --- | --- |
| `npm run site:build` | 生成带相对资源路径的产品站，核对模板、图标、文件及站内锚点 |
| `npm run site:check` | 构建产品站后用 Playwright 检查桌面与移动布局，详见[站点验证与打包](guides/publishing.md) |
| `npm run release:check` | 前后端版本、两份锁文件、两个 README 版本链接及版本分支 |
| `npm run lint` | 仓库 ESLint 规则覆盖的 Web 代码 |
| `npm run test:p0` | 沿用 Node.js 默认并发，先运行前端测试，再运行服务端测试 |
| `node --test test/release.test.js` | 用临时本地 Git 仓库演练连续版本、重复分支和版本冲突 |
| `npm --prefix server test` | 服务端回归 |
| `npm run build -- --webpack` | Next.js 生产静态导出与类型检查 |
| `node scripts/stage4-memory-eval.cjs` | 合成样例下的记忆检索 |
| `node scripts/stage4-retrieval-smoke.cjs` | 回环 HTTP 服务和隔离 SQLite 的检索联调 |
| `node scripts/stage4-memory-store-smoke.cjs` | 隔离服务重启与数据恢复，需要本机端口 18082 可用 |

在仓库根目录执行上表命令。插件构建检查偶发超时时，可在 `server/` 目录单独执行 `node --test --test-concurrency=2 test/*.test.js`。保留首次失败与复跑结果，核对 npm 启动耗时。SQLite 原生模块加载失败时，核对 Node.js 版本与系统架构并在相应目录重装锁文件依赖。

## 已有环境的只读检查

[只读冒烟脚本](../scripts/stage4-readonly-smoke.cjs)需要已启动的独立预览服务和测试账号。将 `STZH_SMOKE_BASE`、`STZH_SMOKE_USER` 和 `STZH_SMOKE_PASSWORD` 设为当前终端的环境变量，再执行 `node scripts/stage4-readonly-smoke.cjs`。脚本会登录并访问页面和 API。请使用专用测试环境与样例数据。

## 验证记录

- 文档改动需要核对相对链接、图片路径大小写、可执行命令及中英文配置的一致性。
- 本地测试使用合成数据、临时数据库和受控服务。记录真实模型、Coze 媒体生成或第三方插件的验收时，应列出实际执行范围和结果。
- 手机权限、触控、桌面原生模块及服务器部署各需对应环境。发布记录中应分别说明尚待验证的项目。

[Electron 原生模块](../electron/README.md) · [移动端](../Tszh-App/README.md) · [部署](../deploy/DEPLOY.md)
