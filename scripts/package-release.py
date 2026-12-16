"""Build checked, versioned downloads from a committed tree and a fresh Web export."""
import hashlib
import json
import os
import re
import subprocess
import tempfile
from pathlib import Path, PurePosixPath
from zipfile import ZIP_DEFLATED, ZipFile

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "out"
SITE = ROOT / "output" / "pages"
DIST = ROOT / "output" / "release"
SOURCE_PATHS = (
    "README.md", "README.zh-CN.md", "AGENTS.md", ".github", ".gitignore",
    ".gitmodules", "package.json", "package-lock.json", "app", "server",
    "public", "shared", "test", "scripts", "electron", "rag-service", "Tszh-App",
    "postcss.config.mjs", "next.config.ts", "tsconfig.json", "eslint.config.mjs",
    "docs", "deploy", "更新md", ":(exclude)deploy/*.zip",
    ":(exclude)docs/archive/materials/**", ":(exclude)docs/archive/screenshots/**",
    ":(exclude)docs/archive/history/**",
)


def git(*args):
    return subprocess.check_output(["git", *args], cwd=ROOT)


def check_member(name):
    path = PurePosixPath(name)
    unsafe = {"..", ".git", "node_modules", ".next", ".codex", "设计灵感", "output"}
    if path.is_absolute() or "\\" in name or ":" in name or unsafe.intersection(path.parts):
        raise ValueError(f"Unexpected path in release: {name}")
    if any(part.startswith(".env") and part != ".env.example" for part in path.parts):
        raise ValueError(f"Environment file in release: {name}")
    if path.name in {".jwt-secret", ".model-provider-encryption-key"} or re.search(
        r"(?i)\.(?:pem|pfx|key|log|sqlite3?|mp4|webm|mkv|node|zip|db)(?:$|[-.])", path.name
    ):
        raise ValueError(f"Private or generated file in release: {name}")


def check_zip(archive, required):
    with ZipFile(archive) as package:
        names = set(package.namelist())
        if required - names:
            raise ValueError(f"Missing files in {archive.name}: {sorted(required - names)}")
        if len(names) != len(package.filelist) or package.testzip() is not None:
            raise ValueError(f"Invalid archive: {archive.name}")
        for name in names:
            check_member(name)
        print(archive.name, len(names), "entries")


def make_web(dest, version):
    for page in ["index.html", "login.html", "register.html"]:
        if "· " + version + "</title>" not in (OUT / page).read_text("utf-8"):
            raise ValueError(f"Stale Web build: {page}")
    with ZipFile(dest, "w", compression=ZIP_DEFLATED, compresslevel=7) as package:
        for path in sorted(OUT.rglob("*")):
            if path.is_symlink():
                raise ValueError(f"Unexpected symlink: {path}")
            if path.is_file():
                package.write(path, path.relative_to(ROOT).as_posix())
    check_zip(dest, {"out/index.html", "out/login.html", "out/register.html", "out/manifest.json"})


def main():
    version = json.loads(git("show", "HEAD:package.json"))["version"]
    if not re.fullmatch(r"\d+\.\d+\.\d+", version):
        raise ValueError("Expected a stable package version")
    if git("status", "--porcelain", "--untracked-files=no"):
        raise ValueError("Publish from a clean commit after rebuilding Web and Pages")
    if os.environ.get("NEXT_PUBLIC_AGENT_BACKEND_URL"):
        raise ValueError("Release builds must use the same-origin API")
    revision = git("rev-parse", "HEAD").decode().strip()
    if os.environ.get("GITHUB_SHA", revision) != revision:
        raise ValueError("Checked-out source does not match this workflow")
    repo = os.environ.get("GITHUB_REPOSITORY", "fms211/Stzh-video-agent-assistant")
    owner, project = repo.split("/")
    site = f"https://{owner.lower()}.github.io/{project}/"
    tag = "v" + version
    web = f"stzh-web-{tag}.zip"
    source = f"stzh-source-{tag}.zip"
    prefix = f"stzh-{tag}/"
    catalog = (SITE / "index.html").read_text("utf-8")
    for asset in (web, source):
        expected = f"https://github.com/{repo}/releases/download/{tag}/{asset}"
        if expected not in catalog:
            raise ValueError(f"Pages download link does not match release: {asset}")

    DIST.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=DIST.parent) as staging:
        work = Path(staging)
        git("archive", "--format=zip", "--prefix=" + prefix, "--output=" + str(work / source),
            "HEAD", "--", *SOURCE_PATHS)
        check_zip(work / source, {prefix + f for f in [
            "package.json", "package-lock.json", "server/package.json", "server/package-lock.json",
            "README.zh-CN.md", "app/layout.tsx", "server/server.js", "docs/site/index.html",
            "docs/site/lighthouse.webp", "scripts/build-site.mjs"
        ]})
        make_web(work / web, version)
        with (work / "SHA256SUMS.txt").open("w", encoding="ascii", newline="\n") as sums:
            for asset in (source, web):
                digest = hashlib.sha256((work / asset).read_bytes()).hexdigest()
                sums.write(f"{digest}  {asset}\n")
        note = ROOT / "docs" / "releases" / f"{tag}.md"
        headline = note.read_text("utf-8").strip() if note.exists() else f"腾昇智和 · {tag}"
        info = f"""[在线体验]({site}) · [安装指南](https://github.com/{repo}/blob/{tag}/README.zh-CN.md) · [变更记录](https://github.com/{repo}/blob/{tag}/更新md/README.md)

{headline}

## 下载

- **{source}** 包含开发源码、锁文件、测试和使用文档。历史课件、旧安装包和参考子模块另见仓库。
- **{web}** 包含已构建的 `out/` 目录。解压到同版本项目，使用 Express 同源托管。账号、模型和 Coze 服务配置在服务端。
- **SHA256SUMS.txt** 提供两个 ZIP 的 SHA-256，可使用 PowerShell 的 `Get-FileHash` 核对。

构建提交 [`{revision[:8]}`](https://github.com/{repo}/commit/{revision})。
"""
        (work / "notes.md").write_text(info, encoding="utf-8", newline="\n")
        for name in [web, source, "SHA256SUMS.txt", "notes.md"]:
            (work / name).replace(DIST / name)
    if os.environ.get("GITHUB_OUTPUT"):
        with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf-8") as output:
            output.write(f"tag={tag}\n")
    print("Release files ready for", tag)


if __name__ == "__main__":
    main()
