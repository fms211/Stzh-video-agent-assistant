"use strict";
// Local long-running text/RAG profile. No OS service or scheduled task registered.
const fs = require("node:fs"), path = require("node:path"), crypto = require("node:crypto"), cp = require("node:child_process"), assert = require("node:assert/strict");
const root = path.resolve(__dirname, ".."), dir = path.join(root, "output/stage4/windows-runtime");
const services = {
  rag: { port: 5000, url: "http://127.0.0.1:5000/__local/status", script: path.join(root, "scripts/stage4-rag-live-service.py"), executable: path.join(root, "output/stage4/rag-runtime-20261009/Scripts/python.exe"), args: ["--reuse"] },
  web: { port: 8080, url: "http://127.0.0.1:8080/__live-mimo/status", script: path.join(root, "scripts/stage4-mimo-live-service.cjs"), executable: process.execPath, args: [] },
};
const action = process.argv[2] || "status";
assert.ok(["start", "status", "stop", "backup"].includes(action), "Use start, status, stop or backup");
assert.equal(process.platform, "win32", "Windows runtime entry only");
fs.mkdirSync(dir, { recursive: true });
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
async function probe(service) {
  try { const response = await fetch(service.url, { signal: AbortSignal.timeout(service === services.web ? 5000 : 2500) }); if (!response.ok) throw new Error("Status unavailable"); return await response.json(); }
  catch { return null; }
}
function normalizeExisting(name, status) {
  if (!status) return null;
  const file = name === "web" ? path.join(root, "output/stage4/mimo-live-runtime-20261009.json") : path.join(root, "output/stage4/rag-live-20261009/ready.json");
  const record = JSON.parse(fs.readFileSync(file));
  const legacy = !status.pid || (name === "rag" && !status.root);
  if (!status.pid) status.pid = record.pid;
  assert.equal(record.pid, status.pid, `${name}: readiness record and actual status differ`);
  if (name === "web" && !status.dataDir) status.dataDir = record.dataDir;
  if (name === "rag" && !status.root) { assert.equal(path.resolve(record.originalIndex).toLowerCase(), path.join(root, "rag-service/chroma_db").toLowerCase()); status.root = root; }
  return { ...status, legacySessionProcess: legacy };
}
function ps(command) { return cp.execFileSync("powershell.exe", ["-NoProfile", "-Command", command], { encoding: "utf8", windowsHide: true, timeout: 10000 }).trim(); }
function processInfo(pid) {
  assert.ok(Number.isSafeInteger(pid) && pid > 0);
  const result = ps(`Get-CimInstance Win32_Process -Filter 'ProcessId = ${pid}' | Select-Object ProcessId,ParentProcessId,CommandLine | ConvertTo-Json -Compress`);
  return result ? JSON.parse(result) : null;
}
function belongsToLaunch(runtimePid, launcherPid) {
  let pid = runtimePid;
  for (let depth = 0; depth < 4 && pid > 0; depth++) {
    if (pid === launcherPid) return true;
    const info = processInfo(pid); if (!info) return false; pid = info.ParentProcessId;
  }
  return false;
}
function assertOwned(name, status) {
  const service = services[name], info = processInfo(status.pid);
  const command = info?.CommandLine?.toLowerCase().replaceAll("\\", "/") || "", absolute = service.script.toLowerCase().replaceAll("\\", "/"), relative = path.relative(root, service.script).toLowerCase().replaceAll("\\", "/");
  assert.ok(command.includes(absolute) || (status.legacySessionProcess && command.includes(relative)), `${name}: process script differs from this project`);
  if (name === "web") assert.equal(path.resolve(status.dataDir).toLowerCase(), path.join(root, "server").toLowerCase());
  else assert.equal(path.resolve(status.root).toLowerCase(), root.toLowerCase());
  const owner = Number(ps(`(Get-NetTCPConnection -LocalPort ${service.port} -State Listen -ErrorAction SilentlyContinue).OwningProcess`));
  assert.equal(owner, status.pid, `${name}: listener ownership changed`);
}
function portFree(service) {
  // Filter the full connection list: a missing requested port is a normal zero,
  // whereas the cmdlet's -LocalPort query emits a nonzero PowerShell exit code.
  return Number(ps(`(Get-NetTCPConnection -ErrorAction Stop | Where-Object { $_.State -eq 'Listen' -and $_.LocalPort -eq ${service.port} } | Measure-Object).Count`)) === 0;
}
async function startOne(name) {
  const service = services[name], current = normalizeExisting(name, await probe(service));
  if (current) { assertOwned(name, current); return { reused: true, ...current }; }
  const launchFile = path.join(dir, `${name}-launch.json`);
  if (fs.existsSync(launchFile)) {
    const pending = JSON.parse(fs.readFileSync(launchFile)), pid = pending.launcherPid || pending.pid;
    const info = Number.isSafeInteger(pid) ? processInfo(pid) : null;
    if (info) {
      assert.equal(pending.script, service.script, `${name}: launch record points outside this service`);
      assert.ok(info.CommandLine.includes(service.script), `${name}: pending PID is not the recorded service`);
      return waitForReady(name, pid, pending, true);
    }
  }
  assert.ok(portFree(service), `Port ${service.port} belongs to another or still-starting process; do not replace it`);
  assert.ok(fs.existsSync(service.executable) && fs.existsSync(service.script), `${name}: existing runtime dependency missing`);
  const stamp = `${Date.now()}-${name}`, out = fs.openSync(path.join(dir, `${stamp}.stdout.log`), "a"), err = fs.openSync(path.join(dir, `${stamp}.stderr.log`), "a");
  let child;
  try {
      // Ask the Windows WMI host to own both launches instead of the caller.
      const commandLine = [service.executable, service.script, ...service.args, "--runtime-log", path.join(dir, stamp + ".stdout.log")]
        .map(value => '"' + value.replaceAll('"', '\\"') + '"').join(" ");
      const literal = value => "'" + value.replaceAll("'", "''") + "'";
      const result = JSON.parse(ps("$startup=New-CimInstance -ClassName Win32_ProcessStartup -ClientOnly -Property @{ShowWindow=[uint16]0}; " +
        "$created=Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{CommandLine=" + literal(commandLine) +
        ";CurrentDirectory=" + literal(root) + ";ProcessStartupInformation=$startup}; " +
        "$created | Select-Object ReturnValue,ProcessId | ConvertTo-Json -Compress"));
      assert.equal(result.ReturnValue, 0, name + " Windows background launch failed");
      child = { pid: result.ProcessId };
  }
  finally { fs.closeSync(out); fs.closeSync(err); }
  fs.writeFileSync(path.join(dir, `${name}-launch.json`), JSON.stringify({ pid: child.pid, script: service.script, executable: service.executable, startedAt: new Date().toISOString(), stdout: `${stamp}.stdout.log`, stderr: `${stamp}.stderr.log` }, null, 2));
  return waitForReady(name, child.pid, { stdout: `${stamp}.stdout.log`, stderr: `${stamp}.stderr.log` }, false);
}
async function waitForReady(name, launcherPid, log, alreadyStarting) {
  const service = services[name], deadline = Date.now() + 180000;
  while (Date.now() < deadline) {
    const status = await probe(service);
    if (status) {
      assertOwned(name, status); assert.ok(belongsToLaunch(status.pid, launcherPid), `${name}: runtime is not this launcher's process or descendant`);
      fs.writeFileSync(path.join(dir, `${name}-launch.json`), JSON.stringify({ launcherPid, runtimePid: status.pid, script: service.script, executable: service.executable, readyAt: new Date().toISOString(), stdout: log.stdout, stderr: log.stderr }, null, 2));
      return { reused: alreadyStarting, launcherPid, ...status };
    }
    assert.ok(processInfo(launcherPid), `${name}: child exited; inspect its local log`);
    await pause(500);
  }
  throw new Error(`${name}: readiness timed out; inspect the live PID before retrying`);
}
async function status() {
  const result = {};
  for (const name of ["rag", "web"]) { const state = normalizeExisting(name, await probe(services[name])); if (state) { assertOwned(name, state); result[name] = state; } else result[name] = { running: false }; }
  return result;
}
async function backup() {
  const target = path.join(dir, "backups", `${new Date().toISOString().replace(/[:.]/g, "-")}-${crypto.randomBytes(3).toString("hex")}`);
  assert.ok(path.resolve(target).startsWith(dir + path.sep)); fs.mkdirSync(target, { recursive: true });
  const Database = require(path.join(root, "server/node_modules/better-sqlite3")), source = new Database(path.join(root, "server/stzh.db"), { readonly: true });
  try { await source.backup(path.join(target, "stzh.db")); } finally { source.close(); }
  const snapshot = new Database(path.join(target, "stzh.db"), { readonly: true });
  const check = snapshot.pragma("quick_check", { simple: true }); assert.equal(check, "ok");
  const counts = {}; for (const table of ["users", "opc_sessions", "opc_messages", "agent_runs"]) counts[table] = snapshot.prepare(`SELECT count(*) n FROM ${table}`).get().n;
  snapshot.close();
  const privateFiles = [".env.local", ".jwt-secret", ".model-provider-encryption-key"], copied = [];
  for (const file of privateFiles) { const input = path.join(root, "server", file); if (fs.existsSync(input)) { fs.copyFileSync(input, path.join(target, file), fs.constants.COPYFILE_EXCL); copied.push(file); } }
  fs.copyFileSync(path.join(root, "output/stage4/ui-acceptance-20261008/source-build-manifest.json"), path.join(target, "source-build-manifest.json"));
  const report = { createdAt: new Date().toISOString(), database: "stzh.db", quickCheck: check, counts, privateFiles: copied, scope: "SQLite online snapshot plus local configuration; RAG working index and fonts remain in their original project paths" };
  fs.writeFileSync(path.join(target, "backup.json"), JSON.stringify(report, null, 2)); return { directory: target, quickCheck: check, counts };
}
function busyWorkCount(db) {
  return db.prepare("SELECT count(*) n FROM agent_runs WHERE status='running'").get().n
    + db.prepare("SELECT count(*) n FROM studio_workflow_results WHERE status='running'").get().n
    + db.prepare("SELECT count(*) n FROM tasks WHERE status='running'").get().n;
}
async function stop() {
  const report = { root, at: new Date().toISOString(), node: process.execPath, version: process.version, stopped: false };
  const saveReport = () => fs.writeFileSync(path.join(dir, "stop-result.json"), JSON.stringify(report, null, 2));
  saveReport();
  try {
  const web = normalizeExisting("web", await probe(services.web));
  if (!web) assert.ok(portFree(services.web), "8080端口仍占用但状态读取失败，未执行停止");
  if (web) {
    assertOwned("web", web);
    report.webPid = web.pid; saveReport();
    if (web.activeModelRequests !== undefined) assert.equal(web.activeModelRequests, 0, "模型请求仍在执行，请等待完成");
    const Database = require(path.join(root, "server/node_modules/better-sqlite3")), db = new Database(path.join(root, "server/stzh.db"), { readonly: true });
    const active = busyWorkCount(db);
    db.close(); assert.equal(active, 0, "仍有正在执行的工作，请等待完成；仅排队的记录会保留");
    ps(`Stop-Process -Id ${web.pid} -ErrorAction Stop`);
  }
  const rag = normalizeExisting("rag", await probe(services.rag));
  if (!rag) assert.ok(portFree(services.rag), "5000端口仍占用但状态读取失败，未执行停止");
  if (rag) { assertOwned("rag", rag); report.ragPid = rag.pid; saveReport(); const response = await fetch("http://127.0.0.1:5000/__local/stop", { method: "POST", signal: AbortSignal.timeout(3000) }); assert.ok(response.ok); }
  const deadline = Date.now() + 30000;
  while (Date.now() < deadline) {
    const pidsGone = (!report.webPid || !processInfo(report.webPid)) && (!report.ragPid || !processInfo(report.ragPid));
    if (pidsGone && portFree(services.web) && portFree(services.rag)) { report.stopped = true; report.completedAt = new Date().toISOString(); saveReport(); return { stopped: true, message: "已核验8080和5000监听与原PID退出；排队记录保持不变", report: path.join(dir, "stop-result.json") }; }
    await pause(500);
  }
  throw new Error("停止未完成：仍有监听端口，请查看stop-result.json，不能按停止成功处理");
  } catch (error) { report.error = error.message; saveReport(); throw error; }
}
async function main() {
  if (action === "backup") return backup();
  if (action === "stop") return stop();
  if (action === "status") return status();
  const rag = await startOne("rag"), web = await startOne("web"); assert.equal(web.rag.pid, rag.pid, "Web must point to the current RAG process");
  const result = { startedAt: new Date().toISOString(), root, rag, web, profile: "Local MiMo Pro text and cached RAG; original account shadow; Coze/media postponed" };
  fs.writeFileSync(path.join(dir, "services.json"), JSON.stringify(result, null, 2)); return result;
}
if (require.main === module) main().then(result => console.log(JSON.stringify(result))).catch(error => { console.error(error.message); process.exitCode = 1; });
module.exports = { belongsToLaunch, busyWorkCount };
