# 补丁版本与合并流程

每次交付从最新的 `origin/main` 创建一个版本分支。一次交付可以包含多个提交，补丁号只递增一次。验证通过后通过 PR 合入 `main`，保留该版本分支。下一轮继续从合并后的 `main` 开始。

| 当时的 main 版本 | 新版本 | 交付分支 |
| --- | --- | --- |
| 1.40.0 | 1.40.1 | `fms688/v1.40.1` |
| 1.40.1 | 1.40.2 | `fms688/v1.40.2` |
| 1.40.9 | 1.40.10 | `fms688/v1.40.10` |

表格演示递增规则。实际版本以[根目录清单](../../package.json)和远端 `main` 为准。移动端的[版本](../../Tszh-App/package.json)独立维护。

## 开始一次更新

在干净的开发检出中操作。首次安装见[快速启动](../../README.zh-CN.md#快速启动)。下列命令假定 `origin` 指向本项目，且 Git 与 GitHub CLI 已登录。

```bash
git status --short --branch
git fetch origin main
npm run release:next -- --dry-run
npm run release:next
```

预览命令读取本地的 `origin/main`。正式命令会重新获取远端主分支、检查本地及远端分支是否重名，然后创建并切换分支。它会同步两个 `package.json`、两个 `package-lock.json` 中的项目版本和双语首页链接。Web 标题在构建时直接读取根版本。

如果同名版本分支已经存在，命令会在切换前退出。先核对它是否属于这轮交付，再切换过去继续工作。以 `fms688/v1.40.2` 为例，本地已有该分支时使用 `git switch fms688/v1.40.2`，仅远端存在时使用下面的命令。

```bash
git fetch origin refs/heads/fms688/v1.40.2:refs/remotes/origin/fms688/v1.40.2
git switch --track origin/fms688/v1.40.2
git status --short --branch
npm run release:check
```

若本机存在未提交的工作，可另建干净检出。若写入失败，检查脚本报告的当前分支和文件状态，在干净且仍指向同一主线提交的版本分支重试。

## 开发与验证

在[更新记录](../../更新md/README.md)中按日期新增本轮说明，写明用户可见变化、数据或接口影响、验证结果和回滚方式。可以在 `docs/releases/vX.Y.Z.md` 补充面向使用者的本版更新摘要，发布任务会将它放进 Release 说明。安装前后端依赖后，在根目录执行以下命令。

```bash
npm run release:verify
npm run site:build
npm run site:check
git status --short
```

按路径选择本轮源码、运行资源、测试和文档。检查暂存清单和内容，排除本机配置、凭据、数据库、构建输出、展演副本和私人录屏。

```bash
git add -- package.json package-lock.json server/package.json server/package-lock.json README.md README.zh-CN.md
# 在此按本次实际改动暂存业务文件、测试和更新说明
git diff --cached --stat
git diff --cached --check
git diff --cached
```

确认内容后提交，必要时分成多个提交。推送前再确认当前分支和工作区。命令中的提交说明和 PR 标题请按实际改动填写。

```bash
git commit -m "fix(studio): describe the change"
git status --short --branch
# 核对当前分支名与 package.json 中的版本一致
git branch --show-current
npm run release:check
```

确认后用 PowerShell 按实际包版本指定推送目标。

```powershell
$versionBranch = 'fms688/v' + (Get-Content -LiteralPath 'package.json' -Raw | ConvertFrom-Json).version
if ((git branch --show-current) -ne $versionBranch) { throw '请先切换到正确的版本分支' }
git push -u origin $versionBranch
if ($LASTEXITCODE -ne 0) { throw '推送失败，请核对远端' }
gh pr create --draft --base main --head $versionBranch
```

## 检查并合入 main

[GitHub 检查](../../.github/workflows/verify.yml)在向 `main` 提交 PR 时校验来源分支、补丁增量和版本文件，再运行 [Windows 验证套件](../TESTING.md)。合并到 `main` 后会再次验证。通过后由同一工作流创建正式 Release 并部署中文产品站。构建内容、重跑条件与核对方法见[站点与发布包](publishing.md)。当前分支可用下列命令查看 PR 状态。

```bash
gh pr view --json url,baseRefName,headRefName,headRefOid,isDraft,mergeable
gh pr checks --watch
```

确认检查通过、PR 指向 `main`、最新提交与审阅内容一致，并满足仓库的审阅要求。若基线期间已有另一版合入，先核对新版本，基于最新主分支整理本次改动并重新验证。以下为 PowerShell 合并示例。

```powershell
git fetch origin main
if ($LASTEXITCODE -ne 0) { throw '远端主线获取失败' }
$reviewedCommit = git rev-parse HEAD
$versionBranch = git branch --show-current
$pr = gh pr view --json number,headRefOid,baseRefName,headRefName,isDraft | ConvertFrom-Json
if ($pr.baseRefName -ne 'main' -or $pr.headRefName -ne $versionBranch -or $pr.headRefOid -ne $reviewedCommit) {
    throw '请复核本地提交、PR 来源与目标'
}
git merge-base --is-ancestor origin/main HEAD
if ($LASTEXITCODE -ne 0) { throw '主线已变化，先同步并重新验证' }
if ($pr.isDraft) { gh pr ready $pr.number }
gh pr checks $pr.number --watch
if ($LASTEXITCODE -ne 0) { throw '检查未通过' }
gh pr merge $pr.number --merge --match-head-commit $reviewedCommit --delete-branch=false
```

合并后，拉取主分支并核对刚才的提交是否已经进入主线。`git merge-base --is-ancestor` 成功时退出码为 0。后续从最新主分支发起下一次更新，历史补丁分支保留作比较。

```bash
git fetch origin main
git merge-base --is-ancestor HEAD origin/main
git show origin/main:package.json
```

在同一 PowerShell 会话核对远端版本分支仍指向 `$reviewedCommit`。

```powershell
git ls-remote --heads origin "refs/heads/$versionBranch"
```

仓库需要保留合并后的源分支。若维护者更改了 GitHub 的自动删除分支设置，请在合并前核对该设置。

## 恢复与回退

检查失败时在同一版本分支修复并复跑。已经合并的版本如需回退，在下一补丁分支中恢复相关业务文件，保留新的递增版本，验证后通过新的 PR 合回主线。涉及数据库或用户数据时先核对兼容性与备份。
