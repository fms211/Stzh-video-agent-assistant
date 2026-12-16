# 腾昇智和文档

[中文首页](../README.zh-CN.md) · [English](../README.md) · [更新记录](../更新md/README.md)

[中文产品站](https://fms211.github.io/Stzh-video-agent-assistant/) · [正式下载](https://github.com/fms211/Stzh-video-agent-assistant/releases/latest) · [发布与部署记录](https://github.com/fms211/Stzh-video-agent-assistant/actions/workflows/verify.yml)

## 开始使用

| 要做的事 | 从这里开始 |
| --- | --- |
| 第一次运行 | [安装与本机启动](../README.zh-CN.md#快速启动) · [环境变量与服务端](guides/backend.md) |
| 写脚本、拆分镜、跟踪生成结果 | [工坊操作手册](guides/usage.md) · [模型连接](knowledge/model-provider-connections.md) · [Coze 配置](reference/coze.md) |
| 更新已有安装 | [源码更新与数据保护](guides/updating.md) · [数据目录与备份](reference/database.md) |
| 部署 Web 和服务端 | [同源与分域部署](../deploy/DEPLOY.md) · [Docker 配置示例](../deploy/DOCKER-DEPLOY.md) |
| 提交下一版 | [补丁版本和合并流程](guides/releases.md) · [Releases 与 Pages](guides/publishing.md) · [验证命令与常见故障](TESTING.md) |

## 理解实现

| 模块 | 参考资料 |
| --- | --- |
| 产品与交互 | [产品能力](reference/product.md) · [页面架构与视觉组件](reference/design.md) |
| 创作执行 | [创作助手和工作流](reference/assistant.md) · [四种模式的运行机制](knowledge/studio-mechanisms.md) · [应用 API](reference/api.md) |
| 上下文 | [共享模块](../shared/studio-context/README.md) · [项目记忆 API](knowledge/studio-memory-api.md) · [观察和启用策略](knowledge/studio-context-rollout.md) |
| 资料检索 | [Python RAG 与索引准备](../rag-service/RAG学习笔记.md) |
| 桌面与移动端 | [Electron](../electron/README.md) · [Tszh Remote](../Tszh-App/README.md) · [手机交互设计](../Tszh-App/DESIGN.md) · [设备需求](../Tszh-App/DESIGN_REQUIREMENTS.md) |

## 版本与历史

Web 和服务端的当前版本见[根清单](../package.json)与[服务端清单](../server/package.json)。移动端使用[独立版本](../Tszh-App/package.json)。

- [工坊与工作流复测](../更新md/2026-12-16-01-工坊与工作流同步复测.md)记录了 12 月的界面变化、字库准备、本机服务条件和回滚方法。
- [1.40 发布说明](releases/v1.40.zh-CN.md)与[英文版](releases/v1.40.en.md)保留发布当时的范围。[10 月工坊截图](releases/images/v1.40/current-web/README.md)可用于对照旧界面。
- [旧版截图、报告、课件与开发记录](archive/README.md)按资料类型归档。[技术交接](handoffs/)和[审查记录](reviews/)按日期保存。
- [历史研究](research/)与[阶段计划](superpowers/plans/)保留当时的目标与假设。部分记录会引用本机生成的 `output/` 文件，当前验证命令见[测试指南](TESTING.md)。
- [Hello Agents 参考资料](https://github.com/fms211/hello-agents-fms/tree/82840f0339a51337cb847f7e224d33a072138f93)是可选子模块。需要查阅时，在干净检出中执行 `git submodule update --init -- hello-agents-fms`。常规 Web 启动直接使用本仓库的实现。
- [第三方声明](third-party-notices/)与[资源许可证](../public/licenses/)列出相关组件和素材的归属。
