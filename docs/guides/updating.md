# 腾昇智和 · 源码同步与本地更新

已有环境可从 `main` 更新源码和依赖。初次安装见[快速启动](../../README.zh-CN.md)，提交新版本见[补丁版本流程](releases.md)，服务器更新见[部署指南](../../deploy/DEPLOY.md)。

## 使用Git更新

先在自己的仓库核对工作区和分支：

~~~bash
git status --short --branch
git fetch origin main
git log -1 origin/main
~~~

存在未提交内容时先保存自己的工作，或另建干净目录；不要覆盖环境文件、数据库、附件或阶段开发记录。确认当前为main且工作区适合快进后：

~~~bash
git switch main
git merge --ff-only origin/main
npm ci
npm --prefix server ci
~~~

`--ff-only` 遇到本地分叉会停止，先处理自己的提交，不用强制重置。根目录和server各有锁文件；手机依赖另在 `Tszh-App/`。

## 不用Git的源码包

在源码提供方的干净main检出目录执行：

~~~bash
git archive --format=zip --output=stzh-main-source.zip HEAD
~~~

这是受跟踪源码快照，不包含依赖、环境文件、数据库、附件、本地语料、Electron原生绑定或构建产物。不要把压缩包直接覆盖正在运行的用户目录。解压到新目录，核对版本，安装依赖，再按[后端配置](backend.md)自行建立环境文件。

若需迁移个人数据，先停止相关写入进程或完成一致性备份，保留数据库、附件及对应JWT/模型加密材料；目录变化不会自动搬迁这些数据。

## 开发与静态部署更新

开发模式分别重启：

~~~bash
npm --prefix server start
~~~

~~~bash
npm run dev
~~~

同源静态部署构建前设置 `NEXT_PUBLIC_AGENT_BACKEND_URL=`，再执行：

~~~bash
npm run build -- --webpack
npm --prefix server start
~~~

API基址在Web构建时固定，单改服务器环境不能更新已经导出的页面。只更新 `out/` 也不会更新API、任务和数据库逻辑；部署包应携带匹配版本的server与shared。

## 核对结果

记录实际提交、启动地址、数据目录和 `/health` 执行器状态，打开五个工作区并按需要检查登录、历史、通知。当前文档变更的检查方法见[验证指南](../TESTING.md)。

页面仍显示旧版时，核对服务托管的 `out/`、构建时间和浏览器缓存。SQLite 加载失败时请先检查 Node.js 或 Electron 的 ABI、操作系统和原生模块版本。
