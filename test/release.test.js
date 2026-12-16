"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync, spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const script = path.resolve(__dirname, "../scripts/release.mjs");

function repository(t) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "stzh-release-"));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const origin = path.join(directory, "origin");
  const project = path.join(directory, "working copy");
  const env = {
    ...process.env,
    GIT_AUTHOR_NAME: "Fixture",
    GIT_COMMITTER_NAME: "Fixture",
    GIT_AUTHOR_EMAIL: "release@example.invalid",
    GIT_COMMITTER_EMAIL: "release@example.invalid",
    GIT_TERMINAL_PROMPT: "0",
  };
  for (const key of ["GIT_DIR", "GIT_WORK_TREE", "GIT_INDEX_FILE", "RELEASE_BASE_SHA", "RELEASE_HEAD_REF", "RELEASE_HEAD_SHA", "RELEASE_PREVIOUS_MAIN"]) {
    delete env[key];
  }
  function git(cwd, ...args) {
    return execFileSync("git", args, { cwd, env, encoding: "utf8", windowsHide: true }).trim();
  }
  git(directory, "init", "-q", "-b", "main", "origin");
  for (const scope of ["", "server"]) {
    const dir = path.join(origin, scope);
    fs.mkdirSync(dir, { recursive: true });
    const manifest = { name: scope || "web", version: "1.40.9" };
    const lock = { ...manifest, packages: { "": manifest, "node_modules/other": { version: "1.40.9" } } };
    fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify(manifest, null, 2) + "\n");
    fs.writeFileSync(path.join(dir, "package-lock.json"), JSON.stringify(lock, null, 2) + "\n");
  }
  for (const file of ["README.md", "README.zh-CN.md"]) {
    fs.writeFileSync(path.join(origin, file), "[v1.40.9](package.json)\nHistorical v1.40.9\n");
  }
  git(origin, "add", "package.json", "package-lock.json", "server", "README.md", "README.zh-CN.md");
  git(origin, "commit", "-qm", "fixture");
  git(directory, "clone", "-q", origin, project);
  return {
    project,
    read: file => fs.readFileSync(path.join(project, file), "utf8"),
    git: (...args) => git(project, ...args),
    remote: (...args) => git(origin, ...args),
    run(args, vars = {}) {
      const result = spawnSync(process.execPath, [script, ...args], {
        cwd: project, encoding: "utf8", windowsHide: true, env: { ...env, ...vars },
      });
      assert.ifError(result.error);
      return result;
    },
  };
}

test("new delivery uses the next patch once and preserves dependency pins and historical versions", t => {
  const r = repository(t);
  const preview = r.run(["next", "--dry-run"]);
  assert.equal(preview.status, 0, preview.stderr);
  assert.match(preview.stdout, /fms688\/v1\.40\.10/);
  assert.equal(r.git("status", "--porcelain"), "");
  assert.equal(r.git("branch", "--show-current"), "main");
  const started = r.run(["next"]);
  assert.equal(started.status, 0, started.stderr);
  assert.equal(r.git("branch", "--show-current"), "fms688/v1.40.10");
  for (const scope of ["", "server/"]) {
    const pkg = JSON.parse(r.read(scope + "package.json"));
    const lock = JSON.parse(r.read(scope + "package-lock.json"));
    assert.equal(pkg.version, "1.40.10");
    assert.equal(lock.version, pkg.version);
    assert.equal(lock.packages[""].version, pkg.version);
    assert.equal(lock.packages["node_modules/other"].version, "1.40.9");
  }
  for (const file of ["README.md", "README.zh-CN.md"]) {
    assert.match(r.read(file), /\[v1\.40\.10\]/);
    assert.match(r.read(file), /Historical v1\.40\.9/);
  }
  const pr = { RELEASE_HEAD_REF: "fms688/v1.40.10", RELEASE_BASE_SHA: r.git("rev-parse", "origin/main") };
  assert.equal(r.run(["check"], pr).status, 0);
  assert.equal(r.run(["check"], { RELEASE_PREVIOUS_MAIN: pr.RELEASE_BASE_SHA }).status, 0);
  assert.notEqual(r.run(["check"], { ...pr, RELEASE_HEAD_REF: "fms688/v1.40.11" }).status, 0);
  assert.notEqual(r.run(["next"]).status, 0);
  assert.equal(JSON.parse(r.read("package.json")).version, "1.40.10");
  r.git("commit", "-qam", "first delivery");
  const commit = r.git("rev-parse", "HEAD");
  assert.equal(r.run(["check"], { ...pr, RELEASE_HEAD_SHA: commit }).status, 0);
  assert.notEqual(r.run(["check"], { ...pr, RELEASE_BASE_SHA: commit }).status, 0);
  assert.notEqual(r.run(["check"], { RELEASE_PREVIOUS_MAIN: commit }).status, 0);
  assert.notEqual(r.run(["next"]).status, 0);
  r.git("push", "-q", "origin", "HEAD:refs/heads/fms688/v1.40.10");
  r.remote("merge", "-q", "--no-ff", "-m", "merge delivery", "fms688/v1.40.10");
  const second = r.run(["next"]);
  assert.equal(second.status, 0, second.stderr);
  assert.equal(r.git("branch", "--show-current"), "fms688/v1.40.11");
  assert.equal(r.git("rev-parse", "HEAD"), r.remote("rev-parse", "main"));
  assert.ok(r.git("branch", "--list", "fms688/v1.40.10"));
});

test("dirty trees, mismatched versions and existing remote branches are rejected", t => {
  const r = repository(t);
  const file = path.join(r.project, "server/package-lock.json");
  const saved = r.read("server/package-lock.json");
  const wrong = JSON.parse(saved);
  wrong.packages[""].version = "1.40.8";
  fs.writeFileSync(file, JSON.stringify(wrong));
  assert.match(r.run(["check"]).stderr, /server\/package-lock\.json/);
  assert.match(r.run(["next"]).stderr, /clean checkout/);
  assert.equal(r.git("branch", "--show-current"), "main");
  fs.writeFileSync(file, saved);
  r.remote("branch", "fms688/v1.40.10");
  const started = r.run(["next"]);
  assert.notEqual(started.status, 0);
  assert.match(started.stderr, /already exists on origin/);
  assert.equal(r.git("status", "--porcelain"), "");
  assert.equal(r.git("branch", "--show-current"), "main");
});

test("invalid upstream version files stop preparation before any branch switch", t => {
  const r = repository(t);
  fs.writeFileSync(path.join(r.project, "../origin/README.zh-CN.md"), "[v1.40.8](package.json)\n");
  r.remote("commit", "-qam", "introduce mismatched version");
  const started = r.run(["next"]);
  assert.notEqual(started.status, 0);
  assert.match(started.stderr, /README.zh-CN.md/);
  assert.equal(r.git("branch", "--show-current"), "main");
  assert.equal(r.git("branch", "--list", "fms688/v1.40.10"), "");
  assert.equal(r.git("status", "--porcelain"), "");
});
