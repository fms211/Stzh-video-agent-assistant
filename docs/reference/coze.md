# 腾昇智和 · Coze 配置与执行

媒体任务由[服务端适配器](../../server/agent-service.js)和任务执行器处理。配置完成后，可在任务中心查看执行状态及结果。

## 配置

在 Coze 平台准备已发布且可访问的 Bot，核对令牌权限、工作空间、区域、工具和余额。**启用前先在任务中心核对排队任务。** 执行器启动后会扫描队列，可执行的既有任务也可能被领取并消耗额度。

在 `server/.env.local` 中配置以下字段。

~~~dotenv
STZH_MEDIA_EXECUTOR_ENABLED=1
COZE_API_TOKEN=<Coze服务端令牌>
COZE_BOT_ID=<已发布Bot的ID>
COZE_BASE_URL=https://api.coze.cn
~~~

使用与自己服务区域匹配的地址。若已按快速启动配置，请将已有的 `STZH_MEDIA_EXECUTOR_ENABLED=0` 改为 1，重启服务后确认 `/health` 中的执行器状态。不要把令牌放入 `NEXT_PUBLIC_*`、Web代码、参考文件或文档；模型中心的个人LLM密钥与这组Coze配置用途不同。

打开 [本机健康接口](http://localhost:8080/health)，查看 `taskRuntime`。

| enabled | reason | 下一步 |
| --- | --- | --- |
| false | CONFIG_DISABLED | 本进程关闭了媒体执行器。核对开关并按需重启。 |
| false | INVALID_MEDIA_EXECUTOR_SETTING | 检查开关拼写，可使用 0 或 1。 |
| false | MISSING_CONFIG | 检查服务端令牌与已发布 Bot 的 ID。 |
| true | null | 执行器已启动。回任务中心查看原任务进度，核对上游响应。 |

`active` 表示该进程正在处理的任务数。已暂停、取消或失败的任务要按实际状态处理。其余配置见[后端指南](../guides/backend.md)。

## 当前链路

~~~text
登录用户 → 上传参考附件 → 创建video.generate任务
  → 服务端Runtime领取及续租
  → 账户/本地会话/远端conversation归属校验
  → Coze文件上传与流式chat
  → 解析文本、媒体URL、追问和上下文观测
  → 保存任务结果、会话、终态通知
  → 客户端重拉取任务/历史并展示
~~~

Coze上游实际调用路径是 `POST /v1/files/upload`、`POST /v3/chat` 和取消时的 `POST /v3/chat/cancel`。本地即时接口 `/api/agent` 与 `/api/agent/stream` 见[应用API](api.md)；不要在前端直接使用平台令牌。

账户适配器管理本地与远端会话关联，续轮不能任意复用其他账户的conversation ID。历史转换在 [shared/coze-history.cjs](../../shared/coze-history.cjs)，不是把所有旧消息无条件重新发给Coze。

## Bot、工具和工作流的区别

- 服务端媒体任务通过配置的Bot执行。最终是否生成视频/图片取决于已发布Bot的流程、工具、权限和返回内容，文本回复也可能是合法结果。
- 工坊普通工作流是本项目的模型步骤编排；风格研究有独立服务端研究运行时；项目插件可以贡献工具和工作流。它们不自动等同于Coze平台Workflow ID。
- 代码与历史记录提及的StylePromptMaster、LinkReader等工具不能仅凭名称认定已获授权、可调用或通过验收；需要逐项核对真实平台配置。
- 当前创作参数、参考资料和记忆只提供本轮上下文。确认记忆、确认研究计划与批准媒体生成是不同动作。

## 取消、失败和重试

任务中心支持按实际状态暂停、继续、取消和重试。暂停/取消会通知服务端中止当前执行；上游取消采用有限超时的尝试。浏览器断线、本地Abort或HTTP报错不能证明远端执行已撤销、未扣费或没有生成产物。

先核对任务、会话及远端平台记录；相同业务提交使用稳定幂等键。幂等队列只避免本地重复任务，不构成上游全局“恰好一次”保证。旧媒体URL失效时历史仍保留，但播放/下载可能不可用。

## 上下文与验收边界

默认 `STZH_CONTEXT_MODE=shadow`。具体本轮记忆、项目笔记、来源、排除和预算以 `contextTrace` 为准；Coze远端历史token用量不可观测，删除本地记忆不等于删除已发给远端的历史。

本地回环测试覆盖请求及任务状态。实际媒体生成还依赖已发布的智能体、可用模型、工作流权限和计费额度。

源码入口：[Agent服务](../../server/agent-service.js)、[账户会话适配](../../server/account-agent-service.js)、[任务启动](../../server/task-runtime-bootstrap.js)、[媒体执行器](../../server/video-generate-executor.js)、[四模式机制](../knowledge/studio-mechanisms.md)。
