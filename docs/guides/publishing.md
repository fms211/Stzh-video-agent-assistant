# 发布到 GitHub Releases 与 Pages

[中文产品站](https://fms211.github.io/Stzh-video-agent-assistant/) · [版本下载](https://github.com/fms211/Stzh-video-agent-assistant/releases) · [Actions](https://github.com/fms211/Stzh-video-agent-assistant/actions/workflows/verify.yml)

## 每次交付

[补丁版本流程](releases.md)负责创建分支与合并 PR。仓库 Pages 的发布源为 GitHub Actions，站点和版本下载均由[同一工作流](../../.github/workflows/verify.yml)维护。

| 时点 | 执行内容 | 可核对的结果 |
| --- | --- | --- |
| 向 `main` 提交 PR | 比对基线与补丁版本，验证前后端，构建站点和候选压缩包 | PR 检查与日志 |
| 合入 `main` | 比对上一次主线版本，重新验证并生成下载包 | 产物对应本次合并的提交 |
| 发布版本 | 校验 SHA-256，创建 `vX.Y.Z` 标签和正式 Release | 两个版本化 ZIP 和 `SHA256SUMS.txt` |
| 部署站点 | 将已核对的产品站产物发布到 GitHub Pages | `github-pages` 环境的站点链接 |

### 操作视频

中英文首页的两张封面分别通往[工坊全流程](https://fms211.github.io/Stzh-video-agent-assistant/watch/workshop/)和[Coze 智能体、知识库与工作流](https://fms211.github.io/Stzh-video-agent-assistant/watch/coze/)。两个播放页按原片章节定位，视频仅在用户播放时加载。

原片保存在 [v1.40.2 Release](https://github.com/fms211/Stzh-video-agent-assistant/releases/tag/v1.40.2)。[视频清单](../site/tours.json)固定了原片的发布标签、章节和 SHA-256，后续应用升版仍可复用。Pages 部署时下载两部 MP4，逐项校验后再与站点文件一起发布。校验失败时检查资产名和摘要，上一版站点继续可用。

本机运行 `npm run site:build` 会生成封面和播放页。如需本地预览原片，可在单独的预览目录复制 `output/pages/` 的内容，并将两部原片按清单命名放到该目录的 `media/` 下，再从这个目录启动静态服务。源码和 Web 业务静态包中只保留各自需要的资源。

### 提交与权限

每个合并提交独立生成对应版本的下载包。工作流在标记最新版本和部署 Pages 前分别核对远端主线，旧版本重跑只处理其自身的发布文件。

PR 构建使用只读仓库权限。只有主线发布作业获得写入 Release 的权限。Pages 部署作业使用独立的 Pages 与 OIDC 权限。发布流程使用 GitHub 提供的临时令牌，站点演示在浏览器本地执行。

## 选择下载包

- **stzh-source-vX.Y.Z.zip** 用于开发与完整本机运行。解压后进入项目目录，按[快速启动](../../README.zh-CN.md#快速启动)安装前后端依赖并创建本机配置。仓库中的旧课件、历史开发原件、旧部署压缩包和独立参考子模块在[资料归档](../archive/README.md)及 GitHub 仓库中查看。
- **stzh-web-vX.Y.Z.zip** 适合已有同版本服务端的环境。包内顶层为 `out/`，使用同源 API。先解压到独立目录，在配套的 Express 环境核对 `STZH_OUT_DIR`、首页和健康接口，再按[部署指南](../../deploy/DEPLOY.md)切换。
- **SHA256SUMS.txt** 列出两份 ZIP 的 SHA-256。在同一目录用 `Get-FileHash -Algorithm SHA256 -Path .\stzh-*.zip` 取得摘要后逐项对照。GitHub 自动提供的标签快照有独立的目录结构。

## 产品站开发

执行 `npm ci` 后，在仓库根目录运行以下命令。Python 用于本机预览和 ZIP 打包。

```bash
npm run site:build
python -m http.server 18741 --bind 127.0.0.1 --directory output/pages
```

打开 [本机预览](http://127.0.0.1:18741/)。页面源文件在 [docs/site](../site/)，构建器从工坊复用星体渲染模块，并按清单复制界面截图、字体、图标和许可文件。所有站内资源使用相对路径，可在项目子目录下访问。截图使用本地样例，灯塔分镜使用原创 AI 图片。四种创作模式展示预设内容，真实业务工作台仍由应用后端提供。

在 Windows x64 上，先运行 `npm run site:build`，再执行 `npm run site:check`。Playwright 使用独立的无头 Edge 实例，在项目子路径下检查桌面与手机导航、四种模式、分镜播放、复制反馈、下载链接和九个宽度下的页面边界。每个视口的 10 张审阅截图保存在 `output/site-check/`，发布任务只上传下载包和站点文件。

提交代码后，在独立干净检出中运行 `npm run release:verify`、`npm run site:build`、`npm run site:check` 和 `python -X utf8 scripts/package-release.py` 可复现打包。先将 `NEXT_PUBLIC_AGENT_BACKEND_URL` 设为空值。产物保存在 `output/release/`。版本说明优先读取 `docs/releases/vX.Y.Z.md`，没有单独文稿时使用版本名和标准下载说明。

## 发布核验与恢复

1. 核对版本分支、PR 合并记录及 `main` 的提交。标签应解析到本次合并提交。
2. 在 Release 页面检查两个 ZIP 的版本、大小和校验值。下载一份后检验能否正常解压。
3. 访问站点，检查四种创作模式与下载链接。外部服务的任务执行和真实账号数据在独立的应用环境验收。
4. 若作业中途失败，先读失败步骤日志。对同一提交重跑失败作业时，已有正式版本会校验标签并回读两个 ZIP 的 SHA-256，当前主线版本才继续部署。若已有同名标签指向其他提交，先核对版本历史，按新补丁处理修复。
