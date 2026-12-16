"use strict";
// Starts its own isolated service twice to prove disk persistence. No provider
// or generation endpoints are invoked. The user's running preview is untouched.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { once } = require("node:events");
const root = path.resolve(__dirname, "..");
const output = path.join(root, "output/stage4");
fs.mkdirSync(output, { recursive: true });
const dataDir = fs.mkdtempSync(path.join(output, "memory-store-smoke-"));
const base = "http://127.0.0.1:18082";
const checks = [];
let child, closed, token;
async function start() {
  const log = fs.openSync(path.join(dataDir, "server.log"), "a");
  child = spawn(process.execPath, ["-e", "process.env.COZE_API_TOKEN='';process.env.COZE_BOT_ID='';require('./server/server.js')"], {
    cwd: root, windowsHide: true, stdio: ["ignore", log, log], env: { ...process.env, PORT: "18082", STZH_DATA_DIR: dataDir, JWT_SECRET: "isolated-memory-smoke-secret-at-least-32-chars" },
  });
  fs.closeSync(log); closed = once(child, "exit");
  for (let attempt = 0; attempt < 100; attempt++) {
    if (child.exitCode !== null) throw new Error("Isolated memory service exited; inspect its server.log");
    try {
      const health = await fetch(base + "/health", { signal: AbortSignal.timeout(300) });
      if (health.ok) { assert.equal((await health.json()).taskRuntime.enabled, false); return; }
    } catch (error) { if (error instanceof assert.AssertionError) throw error; }
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new Error("Isolated memory service did not become ready");
}
async function stop() {
  if (!child) return;
  if (child.exitCode === null) child.kill();
  await closed; child = null;
}
async function request(route, method = "GET", body, expected = 200) {
  const res = await fetch(base + route, { method, signal: AbortSignal.timeout(10000), headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  assert.equal(res.status, expected, `${method} ${route}`); checks.push({ method, route, status: res.status });
  return res.status === 204 ? null : res.json();
}
async function main() {
  // Avoid accidentally using a service belonging to another task.
  const net = require("node:net"); const probe = net.createServer();
  await new Promise((resolve, reject) => { probe.once("error", reject); probe.listen(18082, "127.0.0.1", resolve); });
  await new Promise(resolve => probe.close(resolve));
  await start();
  token = (await request("/api/auth/register", "POST", { username: "memory-smoke", password: "Local-Memory-Smoke-Only!" })).token;
  const input = { requestKey: "persist-across-process", mode: "assistant", content: "工业极简，构图留白" };
  const prefix = "/api/studio/memories";
  const contextStatus = await request(`${prefix}/context-status`);
  assert.ok(["off", "shadow", "enforce"].includes(contextStatus.rollout));
  const first = await request(prefix, "POST", input, 201);
  await request(`${prefix}/${first.item.id}/confirm`, "POST", { expectedRevision: 1 });
  const query = { mode: "assistant", query: "负空间" };
  assert.equal((await request(`${prefix}/search`, "POST", query)).selected[0].item.id, first.item.id);
  await stop(); await start();
  const restored = await request(`${prefix}/${first.item.id}`);
  assert.equal(restored.item.status, "confirmed"); assert.equal(restored.item.revision, 2);
  assert.equal((await request(prefix, "POST", input)).created, false);
  assert.equal((await request(`${prefix}/search`, "POST", query)).selected[0].item.id, first.item.id);
  await request(`${prefix}/${first.item.id}`, "PATCH", { expectedRevision: 2, enabled: false });
  assert.equal((await request(`${prefix}/search`, "POST", query)).selected.length, 0);
  await request(`${prefix}/${first.item.id}`, "DELETE", { expectedRevision: 3 }, 204);
  await request(`${prefix}/${first.item.id}`, "GET", undefined, 404);
  await request(prefix, "POST", input, 410);
  assert.equal((await request(`${prefix}/export`)).items.length, 0);
  const oldStyle = (await request(prefix, "POST", { requestKey: "lexical-old", mode: "assistant", content: "用户喜欢水墨" }, 201)).item;
  const newStyle = (await request(prefix, "POST", { requestKey: "lexical-new", mode: "assistant", content: "用户希望油画" }, 201)).item;
  await request(`${prefix}/${oldStyle.id}/confirm`, "POST", { expectedRevision: 1 });
  await request(`${prefix}/${newStyle.id}/confirm`, "POST", { expectedRevision: 1 });
  const replaced = await request(`${prefix}/search`, "POST", { mode: "assistant", query: "把水墨改成油画" });
  assert.deepEqual(replaced.selected.map(entry => entry.item.id), [newStyle.id]);
  const comparison = await request(`${prefix}/search`, "POST", { mode: "assistant", query: "比较水墨和油画" });
  assert.deepEqual(comparison.selected.map(entry => entry.item.id).sort(), [oldStyle.id, newStyle.id].sort());
  const project = (await request("/api/creative-projects", "POST", { name: "项目笔记冒烟" }, 201)).project;
  const notesPath = `/api/studio/project-notes/${project.id}`;
  const fields = { taskState: "等待确认", conclusion: "尚无结论", blocker: "额度不足", action: "不运行视频生成", reference: "合成测试数据" };
  assert.equal((await request(notesPath)).item.revision, 0);
  const saved = (await request(notesPath, "PUT", { expectedRevision: 0, enabled: true, fields })).item;
  assert.equal(saved.revision, 1);
  assert.equal(saved.verification, "unverified");
  await request(notesPath, "PUT", { expectedRevision: 0, enabled: true, fields }, 409);
  const ownerToken = token;
  token = (await request("/api/auth/register", "POST", { username: "memory-smoke-other", password: "Local-Memory-Smoke-Other!" })).token;
  await request(notesPath, "GET", undefined, 404);
  await request(notesPath, "PUT", { expectedRevision: 1, enabled: false, fields }, 404);
  await request(notesPath, "DELETE", { expectedRevision: 1 }, 404);
  token = ownerToken;
  assert.deepEqual((await request(notesPath)).item.fields, fields);
  const removed = (await request(notesPath, "DELETE", { expectedRevision: 1 })).item;
  assert.equal(removed.revision, 2);
  assert.equal(removed.enabled, false);
  assert.ok(Object.values(removed.fields).every(value => value === ""));
  await request(notesPath, "PUT", { expectedRevision: 1, enabled: true, fields }, 409);
  const report = { checkedAt: new Date().toISOString(), scope: "isolated real HTTP/SQLite process-restart smoke", serviceStarts: 2, mediaGenerationCalls: 0, modelCalls: 0, dataDir, checks };
  fs.writeFileSync(path.join(output, "memory-store-smoke.json"), JSON.stringify(report, null, 2) + "\n");
  console.log(JSON.stringify({ passed: checks.length, serviceStarts: 2, mediaGenerationCalls: 0 }));
}
main().catch(error => { console.error(error.message); process.exitCode = 1; }).finally(stop);
