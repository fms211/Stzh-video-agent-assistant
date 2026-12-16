# 腾昇智和 · AI 短视频导演

[English](README.md)  ·  **[v1.40.2](package.json)**  ·  [在线体验](https://fms211.github.io/Stzh-video-agent-assistant/)  ·  [下载最新版](https://github.com/fms211/Stzh-video-agent-assistant/releases/latest)  ·  [操作视频](#操作视频)  ·  [快速启动](#快速启动)  ·  [文档导航](docs/README.md)  ·  [更新记录](更新md/README.md)

把一句创意拆成有时长、画面和运镜的分镜表，再跟踪生成任务、查看作品。脚本、参考文件和项目记忆都可以在创意工坊中继续使用。

![创意工坊，左侧管理会话，中间输入创意，右侧核对创作参数和上下文](docs/images/workshop.jpg)

## 操作视频

| 创意工坊全流程 · 03:26 | Coze 智能体、知识库与工作流 · 02:03 |
| --- | --- |
| [![播放创意工坊全流程操作](docs/images/workshop-tour.jpg)](https://fms211.github.io/Stzh-video-agent-assistant/watch/workshop/) | [![播放 Coze 智能体、知识库和四条工作流演示](docs/images/coze-tour.jpg)](https://fms211.github.io/Stzh-video-agent-assistant/watch/coze/) |
| 从登录、参数抽屉和个性化设置，到分镜、任务中心和创作画廊。 | 从运镜知识库的引用出发，查看混剪、连贯、IP 混剪和角色参考图四条工作流。 |
| [▶ 在线播放](https://fms211.github.io/Stzh-video-agent-assistant/watch/workshop/) · [下载 MP4](https://github.com/fms211/Stzh-video-agent-assistant/releases/download/v1.40.2/stzh-workshop-tour.mp4) | [▶ 在线播放](https://fms211.github.io/Stzh-video-agent-assistant/watch/coze/) · [下载 MP4](https://github.com/fms211/Stzh-video-agent-assistant/releases/download/v1.40.2/stzh-coze-tour.mp4) |

点击封面进入播放页，再从章节列表跳到感兴趣的部分。两部视频均为 1080p，内嵌中文字幕，无音轨。

## 从一句话到三镜分镜表

> 拍一座从傍晚走入夜色的海岸灯塔。全片 8 秒，分成三镜，让灯光穿过剪辑点。

| 分镜表 | 任务中心 |
| --- | --- |
| [![灯塔短片的三个镜头，逐行列出时间、画面和运镜](docs/images/storyboard.jpg)](docs/images/storyboard.jpg) | [![灯塔任务与其他样例任务的状态、进度和回传详情](docs/images/tasks.jpg)](docs/images/tasks.jpg) |
| 逐镜核对时长、景别和镜头运动。 | 查看进度、历史记录和返回结果。 |

[在线体验 8 秒分镜](https://fms211.github.io/Stzh-video-agent-assistant/#modes)，切换四种模式查看同一故事的不同创作过程。截图和交互使用样例数据，三张分镜图由 AI 生成。实际生成视频需要运行后端并配置有可用额度的外部服务。

| 创作方式 | 适合的任务 |
| --- | --- |
| Coze 创作 | 设置风格、运镜、画幅和时长，上传参考文件，跟踪任务。 |
| 单助手 | 连接自己的模型，讨论创意、修改脚本或提示词。 |
| 工作流 | 按步骤完成创作或研究，查看已保存的结果，恢复中断的步骤。 |
| 协作编排 | 分配创作角色、讨论和审校方案，将确认的指令交给 Coze。 |

## 快速启动

准备 Git、npm 和 Node.js。使用插件或执行完整验证时，选用 Windows x64 和 Node.js 25.9.0。SQLite 需要与 Node.js 版本和平台匹配的原生模块。

```bash
git clone --branch main https://github.com/fms211/Stzh-video-agent-assistant.git
cd Stzh-video-agent-assistant
npm ci
npm --prefix server ci
```

在项目根目录创建 `.env.local`，指定开发时的后端地址。Windows 用户可通过编辑器新建文件，确认文件名末尾没有额外的 `.txt`。

```dotenv
NEXT_PUBLIC_AGENT_BACKEND_URL=http://localhost:8080
```

运行下面的命令两次，生成**两项不同的随机密钥**。把结果分别填入 `server/.env.local` 的两个占位符。请妥善保存密钥，后续启动时继续使用。

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

```dotenv
PORT=8080
JWT_SECRET=<第一项随机值>
STZH_LLM_ENCRYPTION_KEY=<第二项随机值>
STZH_MEDIA_EXECUTOR_ENABLED=0
```

打开两个终端，都进入项目根目录。第一个运行 `npm --prefix server start` 启动后端，第二个运行 `npm run dev` 启动前端。打开 [localhost:3000](http://localhost:3000)，以访客身份浏览，或注册本地账号。

单助手使用个人模型连接。示例配置关闭了媒体执行器，Coze 视频任务会留在队列中。启用前先核对已有任务、Bot 权限与可用额度。[服务端配置](docs/guides/backend.md) · [Coze 接入](docs/reference/coze.md)

同源部署时先设置 `NEXT_PUBLIC_AGENT_BACKEND_URL=`，再运行 `npm run build -- --webpack` 和 `npm --prefix server start`。Express 在 [localhost:8080](http://localhost:8080) 同时提供静态页面和 API。[部署指南](deploy/DEPLOY.md)

## 项目导航

| 领域 | 源码 | 指南 |
| --- | --- | --- |
| 创意工坊 | [Next.js 与 React](app/) | [使用指南](docs/guides/usage.md) · [界面与架构](docs/reference/design.md) |
| 服务端 | [Express 与 SQLite](server/) | [应用 API](docs/reference/api.md) · [数据与备份](docs/reference/database.md) |
| 项目知识 | [共享上下文](shared/studio-context/) · [Python 检索](rag-service/) | [记忆接口](docs/knowledge/studio-memory-api.md) · [研究与工作流](docs/reference/assistant.md) |
| 其他客户端 | [Electron](electron/) · [Expo](Tszh-App/) | [桌面端](electron/README.md) · [移动端](Tszh-App/README.md) |

## 开发与版本

`npm run release:check` 检查版本是否一致，`npm run release:verify` 执行代码检查、测试和静态构建。每次交付递增一次补丁号，在独立的 `fms688/vX.Y.Z` 分支完成，经 PR 验证后合入 `main`。[版本流程](docs/guides/releases.md) · [测试指南](docs/TESTING.md)

[历史版本](https://github.com/fms211/Stzh-video-agent-assistant/releases) · [站点与发布包](docs/guides/publishing.md) · [技术报告、演示材料与旧截图](docs/archive/README.md) · [第三方声明](docs/third-party-notices/) · [资源许可](public/licenses/)

仓库尚未设定项目级许可证，各组件及素材按各自的许可条款使用。
