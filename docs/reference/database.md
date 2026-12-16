# 腾昇智和 · 数据库技术说明

服务端用 SQLite 和 better-sqlite3 管理账号、会话、任务、模型连接及检索数据。下文列出数据目录、表组、迁移和恢复方法。

## 入口、路径和持久性

`server/server.js`、`server/start.js` 和 `electron/main.js` 均通过 `server/app.js` 加载统一 `server/server-express.js`。普通服务默认数据库 `server/stzh.db`，设置 `STZH_DATA_DIR` 后使用该目录的 `stzh.db`；Electron主动使用userData目录。静态页面目录与数据库目录独立。

数据库启用WAL。启动时的兼容迁移和业务服务增量建表属于源码当前行为；没有独立统一迁移CLI。迁移有历史账户归属兼容路径，旧库升级应先备份并核对实际数据，不据“新库测试通过”推定所有旧库无风险。

Node使用自身ABI的原生SQLite；Electron要求 `server/native/electron-v<ABI>/better_sqlite3.node`。两者不能互换，详见[桌面指南](../../electron/README.md)。

## 表组与代码依据

| 表组 | 当前主要表 | 创建/维护入口 |
|---|---|---|
| 账户/旧会话 | `users, conversations, messages, templates, generations, user_settings` | [db.js](../../server/db.js)、账户/会话路由 |
| 工坊统一会话 | `opc_sessions, opc_messages, opc_memory, studio_session_modes` | db.js、[会话范围](../../server/studio-session-scope.js) |
| 模型/偏好/通知 | `llm_providers, user_prefs, notifications, app_settings` | db.js、[统一应用](../../server/server-express.js) |
| 任务/附件/设备 | `tasks, task_attachments, attachment_cleanup_queue, devices, pairing_codes` | db.js、任务/附件/设备服务 |
| 项目/角色/协作 | `creative_projects, agent_roles, project_role_team, agent_runs, agent_run_events, plugin_manifests` | db.js、创作服务 |
| Coze会话绑定 | `coze_conversation_links` | [账户Agent](../../server/account-agent-service.js) |
| 统一记忆 | `studio_memories, studio_memory_requests` | [记忆存储](../../server/studio-memory-store.js) |
| 可重建词法索引 | `studio_memory_fts, studio_memory_fts_versions` | [FTS索引](../../server/studio-memory-index.js) |
| 项目笔记/摘要 | `studio_project_notes, studio_summaries` | [笔记](../../server/studio-project-notes.js)、[摘要](../../server/studio-summary-store.js) |
| 普通工作流 | `studio_workflow_plans, studio_workflow_results` | [计划](../../server/studio-workflow-plans.js)、[结果](../../server/studio-workflow-results.js) |
| 研究 | `research_runs, research_run_events` | [研究运行时](../../server/research-runtime.js) |
| 账户插件 | `plugin_packages, project_plugin_bindings, plugin_generations, plugin_events, plugin_data_quarantine` | [插件存储](../../server/plugin-system/store.js) |
| 插件操作 | `plugin_install_previews, plugin_build_runs, plugin_artifacts, plugin_uploads` | 插件安装/构建/权限/服务模块 |
| 迁移标记 | `schema_migrations` | db.js及索引兼容代码 |

表组不是完整列定义；核对当前源码SQL和已有数据库 `PRAGMA table_info`，不要用旧文档列清单手动重建生产表。RAG向量集合在独立Chroma目录，不在上述SQLite表中。

## 账户和事实源

HTTP鉴权提供当前userId，服务端按账户及项目/会话/运行归属核对。业务范围不能由请求body里的owner或前端缓存自行授权。

本地 `localStorage/sessionStorage` 按访客、账户和模式保存草稿/缓存；手机AsyncStorage还按服务器与用户隔离设备/待发内容。它们不是SQLite的等价备份。应用级 `app_settings` 是全局key-value，不能表述为所有表均是账户私有；账户设置使用 `user_settings/user_prefs`。

## 密钥和认证

账户密码用bcrypt哈希，JWT用于身份。`JWT_SECRET` 未设置时会创建并复用数据目录下 `.jwt-secret`；显式配置至少32字符。

模型连接密钥通过 `STZH_LLM_ENCRYPTION_KEY` 派生AES-256-GCM密钥，密文及末尾提示与连接配置保存。接口只返回脱敏信息，不回传原密钥。XOR混淆不再是当前服务端保存方案。更换加密材料不会自动重加密已有记录，应保留原材料与数据库的对应关系。

## 任务、通知和会话一致性

任务有状态、revision、幂等身份、执行租约和时间。相同幂等键/相同payload复用本地任务，不同payload冲突；有效租约限制执行写回。服务端媒体Runtime负责执行，Web与手机主要观察/控制。

终态通知保存到SQLite后发布账户事件；客户端重拉取列表，不能只靠WS建立永久事实。Coze远端调用、附件上传、会话绑定、本地任务保存不属于跨系统事务；网络错误不证明远端未消费。

消息同步使用稳定ID；同ID不能覆盖其他会话。当前 `compress` 走非破坏性摘要存储，保留原消息。摘要为带来源版本的原文摘录或用户提供内容，不能提升为已核验事实。

## 记忆、版本和结果恢复

统一记忆保存candidate/confirmed、enabled、revision、scope和source。确认只允许使用，不修改verification为已核验。保存请求映射与正文同事务；删除正文仍保留请求hash映射，迟到请求不复活数据。

检索每次核对来源指纹、当前权限、有效期、约束、排除与预算；FTS只召回候选，索引可重建，不是授权层。旧 `opc_memory` 不自动变成统一记忆。

普通工作流保存计划与步骤结果，恢复只读后显式续跑。研究产物、引用和对应事件在同一本地事务提交；外部模型消费不能回滚。详细HTTP字段见[记忆API](../knowledge/studio-memory-api.md)和[应用API](api.md)。

## 运维与备份

1. 明确实际进程和 `STZH_DATA_DIR`；换目录不会自动迁移账户、附件或插件数据。
2. 停止相关写入进程后复制完整数据目录及对应密钥材料，或使用经过验证的SQLite在线备份接口；活跃WAL数据库仅复制主文件不是完整备份。
3. 同步备份附件/插件数据、JWT材料和模型加密材料。数据与密钥分别妥善保存，不提交Git或共享日志。
4. 在独立目录验证恢复、登录与历史，再切换业务进程；不要用删除库、清空表或复制开发者数据库解决启动错误。
5. 代码回退先核对迁移兼容；默认保留增量表，不据文档更新删数据或撤回历史。

当前没有生产规模、多进程互斥、跨系统恰好一次或所有旧库升级的验收保证。本次未打开用户数据库、执行迁移或备份恢复；相关检查见[验证指南](../TESTING.md)。
