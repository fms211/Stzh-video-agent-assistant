// One patch number per delivery. Only "next" writes files or switches branches.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const manifests = ["package.json", "package-lock.json", "server/package.json", "server/package-lock.json"];
const readmes = ["README.md", "README.zh-CN.md"];
const main = "refs/remotes/origin/main";

function git(...args) {
  return execFileSync("git", args, { encoding: "utf8", windowsHide: true }).trim();
}

function nextPatch(value) {
  const match = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.exec(value);
  if (typeof value !== "string" || !match || !Number.isSafeInteger(Number(match[3]) + 1)) {
    throw new Error("Expected a stable major.minor.patch version, got " + value);
  }
  return match[1] + "." + match[2] + "." + (Number(match[3]) + 1);
}

function branchFor(version) {
  return "fms688/v" + version;
}

function versionLink(version) {
  return "[v" + version + "](package.json)";
}

function readRelease(read) {
  const files = new Map([...manifests, ...readmes].map(file => [file, read(file)]));
  const version = JSON.parse(files.get("package.json")).version;
  nextPatch(version);
  for (const file of manifests) {
    const json = JSON.parse(files.get(file));
    if (json.version !== version || (file.endsWith("-lock.json") && json.packages?.[""]?.version !== version)) {
      throw new Error(file + " must match Web version " + version);
    }
  }
  for (const file of readmes) {
    const links = files.get(file).match(/\[v\d+\.\d+\.\d+\]\(package\.json\)/g) ?? [];
    if (links.length !== 1 || links[0] !== versionLink(version)) {
      throw new Error(file + " must contain one " + versionLink(version));
    }
  }
  return { version, files };
}

function versionAt(ref) {
  return JSON.parse(git("show", ref + ":package.json")).version;
}

function checkIncrement(base, version) {
  if (!/^[0-9a-f]{40}$/.test(base ?? "")) throw new Error("Missing or invalid main commit");
  const expected = nextPatch(versionAt(base));
  if (version !== expected) throw new Error("Expected exactly one patch increment to " + expected);
}

function check() {
  const { version } = readRelease(file => readFileSync(file, "utf8"));
  const { RELEASE_BASE_SHA: base, RELEASE_HEAD_REF: head } = process.env;
  if (base || head) {
    if (head !== branchFor(version)) throw new Error("Expected source branch " + branchFor(version));
    checkIncrement(base, version);
    const proposed = process.env.RELEASE_HEAD_SHA;
    if (proposed && (!/^[0-9a-f]{40}$/.test(proposed) || git("merge-base", base, proposed) !== base)) {
      throw new Error("Bring the release branch up to date with main and rerun verification.");
    }
  } else if (process.env.RELEASE_PREVIOUS_MAIN) {
    checkIncrement(process.env.RELEASE_PREVIOUS_MAIN, version);
  } else if (existsSync(".git")) {
    const branch = git("branch", "--show-current");
    if (branch.startsWith("fms688/v") && branch !== branchFor(version)) {
      throw new Error("Expected branch " + branchFor(version) + ", got " + branch);
    }
    if (branch === branchFor(version) && git("branch", "-r", "--list", "origin/main")) {
      const current = versionAt(main);
      const merged = git("merge-base", "HEAD", main) === git("rev-parse", "HEAD");
      if (!(merged && current === version) && nextPatch(current) !== version) {
        throw new Error("Check the version against origin/main (" + current + ")");
      }
    }
  }
  console.log("Web, server, locks and both READMEs agree on " + version);
}

function bump({ version, files }, target) {
  const updates = new Map();
  for (const file of manifests) {
    const text = files.get(file);
    const json = JSON.parse(text);
    json.version = target;
    if (file.endsWith("-lock.json")) json.packages[""].version = target;
    const eol = text.includes("\r\n") ? "\r\n" : "\n";
    updates.set(file, (JSON.stringify(json, null, 2) + "\n").replaceAll("\n", eol));
  }
  for (const file of readmes) {
    updates.set(file, files.get(file).replace(versionLink(version), versionLink(target)));
  }
  const changed = [];
  try {
    for (const [file, content] of updates) {
      changed.push(file);
      writeFileSync(file, content);
    }
    check();
  } catch (failure) {
    const restoreErrors = [];
    for (const file of changed) {
      try {
        writeFileSync(file, files.get(file));
      } catch {
        restoreErrors.push(file);
      }
    }
    if (restoreErrors.length) {
      console.error("Review interrupted writes in " + restoreErrors.join(", "));
    } else {
      console.error("Version files restored. Check git status and retry on " + branchFor(target));
    }
    throw failure;
  }
}

function start(dryRun) {
  if (dryRun) {
    const version = versionAt(main);
    console.log("Preview from local origin/main: " + version + " -> " + branchFor(nextPatch(version)));
    return;
  }
  if (git("status", "--porcelain")) throw new Error("Start from a clean checkout. Save current work first.");
  if (!git("branch", "--show-current")) throw new Error("Switch to a named branch first.");
  git("fetch", "--no-tags", "origin", "refs/heads/main:" + main);
  const base = git("rev-parse", main);
  if (git("merge-base", "HEAD", base) !== git("rev-parse", "HEAD")) {
    throw new Error("The current checkout has work outside origin/main. Finish it before starting another version.");
  }
  // Validate the incoming tree before creating a branch, even when the local main is behind.
  const baseline = readRelease(file => git("show", base + ":" + file));
  const target = nextPatch(baseline.version);
  const branch = branchFor(target);
  if (git("ls-remote", "--heads", "origin", "refs/heads/" + branch)) {
    throw new Error(branch + " already exists on origin. Continue that delivery.");
  }
  if (git("branch", "--show-current") !== branch) {
    if (git("branch", "--list", branch)) throw new Error("Local branch already exists: " + branch);
    git("switch", "--no-track", "-c", branch, base);
  }
  if (git("rev-parse", "HEAD") !== base) throw new Error("Expected the latest main commit.");
  const state = readRelease(file => readFileSync(file, "utf8"));
  if (state.version !== baseline.version) throw new Error("The checkout changed during preparation.");
  bump(state, target);
  console.log("Prepared " + branch + ". Review the changes and commit this delivery on the same branch.");
}

function runNode(args, cwd = process.cwd()) {
  execFileSync(process.execPath, args, { cwd, stdio: "inherit", windowsHide: true });
}

function verify() {
  check();
  runNode(["node_modules/eslint/bin/eslint.js", "."]);
  const args = ["--test", "--test-concurrency=2", "test/*.test.js"];
  runNode(args);
  runNode(args, join(process.cwd(), "server"));
  runNode(["node_modules/next/dist/bin/next", "build", "--webpack"]);
  const version = JSON.parse(readFileSync("package.json", "utf8")).version;
  for (const page of ["index.html", "login.html", "register.html"]) {
    if (!readFileSync(join("out", page), "utf8").includes("· " + version + "</title>")) {
      throw new Error("Check the version in out/" + page);
    }
  }
}

try {
  const [action, ...options] = process.argv.slice(2);
  if (action === "next" && (options.length === 0 || (options.length === 1 && options[0] === "--dry-run"))) {
    start(options.length === 1);
  } else if (action === "check" && !options.length) {
    check();
  } else if (action === "verify" && !options.length) {
    verify();
  } else {
    throw new Error("Usage: node scripts/release.mjs next [--dry-run] | check | verify");
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
