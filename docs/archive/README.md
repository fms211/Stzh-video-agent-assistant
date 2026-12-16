# 历史资料

[返回文档导航](../README.md) · [当前界面](../../README.zh-CN.md) · [版本记录](../../更新md/README.md)

这里保留旧界面、开发过程和演示资料。使用 Release 的精简源码包时，请从[在线归档](https://github.com/fms211/Stzh-video-agent-assistant/tree/main/docs/archive)查阅历史原件。文稿中的功能范围和截图对应各自制作时的版本。当前运行方法见[快速启动](../../README.zh-CN.md#快速启动)。

## 开发过程

- [开发记录（一）](<history/腾昇智和 · 视频模态创作空间 -- 全流程开发记录（1）.md>)
- [开发记录（二）](<history/腾昇智和 · 视频模态创作空间 -- 全流程开发记录（2）.md>)
- [全流程开发思路（PDF）](materials/Tszh-Agent全流程开发思路.pdf)
- [前端维护与可选技能](前端UI技能全栈总结.md)

## 报告与演示

| 资料 | 用途 |
| --- | --- |
| [应用说明（PPTX）](materials/腾昇智和_应用说明.pptx) | 产品与创作流程演示 |
| [技术报告（DOCX）](materials/腾昇智和_技术报告.docx) | 阶段性技术方案 |
| [智能体核心配置（DOCX）](materials/腾昇智和-video智能体核心配置说明文档.docx) | 早期配置说明，现行参数见 [Coze 接入](../reference/coze.md) |
| [技术演示（HTML）](materials/腾昇智和_技术演示.html) | 下载后在浏览器打开，部分依赖通过网络加载 |
| [演示资源](materials/ppt-assets/) · [幻灯片原图](materials/slides/) · [压缩图片](materials/slides_compressed/) | 按原批次保留的图片和子目录 |
| [旧工作台截图](screenshots/) · [样式快照](materials/page-styles.css) · [旧站点素材](materials/site/) | 界面历史参考 |

## 重新生成报告

在已经安装根目录依赖的仓库中执行 `node scripts/gen-tech-report.js`。如需生成竞赛演示文稿，在带有 `python-pptx` 的环境执行 `python scripts/gen-competition-ppt.py`。

两个生成器都写入当前检出的 `output/reports/`。再次执行会更新其中的同名文件。归档文稿保留原始版本。
