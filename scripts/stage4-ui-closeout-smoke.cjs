"use strict";
// Runs only against the isolated typography fixture; no original database or
// real provider is accepted. Accounts created here belong to its synthetic DB.
const assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), crypto = require("node:crypto");
const base = new URL(process.env.STZH_UI_SMOKE_BASE || "http://127.0.0.1:18090");
assert.equal(base.origin, "http://127.0.0.1:18090");
const evidenceDir = process.env.STZH_UI_SMOKE_EVIDENCE_DIR
  ? path.resolve(process.env.STZH_UI_SMOKE_EVIDENCE_DIR)
  : path.resolve(__dirname, "../output/stage4/ui-closeout-20261007");
const checks = [];
const digest = bytes => crypto.createHash("sha256").update(bytes).digest("hex");
async function request(route, { token, body, status = 200, json = true } = {}) {
  const response = await fetch(new URL(route, base), { method: body === undefined ? "GET" : "POST", signal: AbortSignal.timeout(15000), headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  assert.equal(response.status, status, route);
  checks.push({ route, status });
  return json ? response.json() : response;
}
async function main() {
  const before = await request("/__fixture/status");
  assert.equal(before.synthetic, true);assert.equal(before.originalDatabase, false);assert.equal(before.realModelCalls, 0);assert.equal(before.mediaCalls, 0);
  const health = await request("/health");assert.equal(health.taskRuntime.enabled, false);
  const runtime = JSON.parse(fs.readFileSync(path.resolve(__dirname, "../output/stage4/typography-20261005/runtime.json"), "utf8"));
  const manifest = JSON.parse(fs.readFileSync(path.join(evidenceDir, "source-build-manifest.json"), "utf8"));
  assert.equal(path.resolve(runtime.buildDir), path.resolve(manifest.buildDir));
  const response = await request("/__font-preview/workspace", { json: false });const html = await response.text();
  assert.match(html, /\/_next\/static\//);assert.match(html, /workspace\.js/);
  for (const page of ["/login", "/register"]) { const pageResponse = await request(page, { json: false });assert.match(await pageResponse.text(), /<html/); }
  const assets = [...new Set([...html.matchAll(/(?:src|href)="([^"?#]+)(?:[?#][^"]*)?"/g)].map(match => match[1]).filter(url => url.startsWith("/_next/static/")))];
  assert.ok(assets.length);
  for (const url of assets) {
    const assetResponse = await request(url, { json: false });const bytes = Buffer.from(await assetResponse.arrayBuffer());
    assert.equal(digest(bytes), digest(fs.readFileSync(path.join(runtime.buildDir, url))));
    if (url.endsWith(".js")) assert.doesNotMatch(bytes.toString(), /https?:\/\/(?:localhost|127\.0\.0\.1):8080(?:\b|\/)/);
  }
  const fonts = [];
  for (const name of ["rounded.woff2", "misans.ttf", "wenkai.ttf"]) {
    const fontResponse = await request(`/fonts/typography/${name}`, { json: false });const bytes = Buffer.from(await fontResponse.arrayBuffer());
    assert.equal(digest(bytes), digest(fs.readFileSync(path.resolve(__dirname, "../public/fonts/typography", name))));
    fonts.push({ name, bytes: bytes.length, sha256: digest(bytes) });
  }
  await request("/api/tasks", { status: 401 });
  const config = await request("/__font-preview/config.json");
  const auth = await request("/api/auth/login", { body: { username: config.username, password: config.password } });const token = auth.token;
  const taskBefore = await request("/api/tasks?limit=20", { token });assert.ok(taskBefore.tasks.some(task => task.id === "font-gallery"));
  for (const route of ["/api/opc/sessions?limit=20", "/api/creative-projects", "/api/model-providers", "/api/agent-roles", "/api/notifications", "/api/research/runs?limit=5", "/api/plugins/packages"]) await request(route, { token });
  const executionRoutes = ["/api/model/chat", "/api/research/synthetic/confirm", "/api/research/synthetic/resume", "/api/plugins/synthetic/tools/synthetic/invoke", "/api/tasks/synthetic/start", "/api/research/runs/synthetic/actions", "/api/plugins/resolve", "/api/plugins/install", "/api/plugins/projects/synthetic/generation/restart", "/api/plugins/projects/synthetic/tools/plugin/tool", "/api/plugins/projects/synthetic/workflows/plugin/workflow", "/api/agent-roles/suggest", "/api/search"];
  for (const route of executionRoutes) await request(route, { token, body: {}, status: 503 });
  const second = await request("/api/auth/register", { body: { username: `ui_b_${crypto.randomBytes(6).toString("hex")}`, password: "Synthetic-ui-only-20261007!", displayName: "隔离验收B" } });
  const secondTasks = await request("/api/tasks?limit=20", { token: second.token });assert.equal(secondTasks.tasks.length, 0);
  const secondProviders = await request("/api/model-providers", { token: second.token });assert.equal(secondProviders.providers.length, 0);
  const taskAfter = await request("/api/tasks?limit=20", { token });assert.deepEqual(taskAfter.tasks.map(task => [task.id, task.status]), taskBefore.tasks.map(task => [task.id, task.status]));
  const after = await request("/__fixture/status");assert.equal(after.realModelCalls, 0);assert.equal(after.mediaCalls, 0);assert.equal(after.blockedOutbound, before.blockedOutbound);
  const result = { date: process.env.STZH_UI_SMOKE_DATE || "2026-10-07", base: base.origin, checks: checks.length, staticAssets: assets.length, sourceDigest: manifest.sourceDigest, originalDatabase: false, realModelCalls: 0, mediaCalls: 0, fonts, accountApiIsolation: true, executionRoutesBlocked: executionRoutes.length, browserRendering: "not_verified", physicalInput: "not_verified", requests: checks };
  fs.writeFileSync(path.join(evidenceDir, "isolated-smoke.json"), JSON.stringify(result, null, 2));
  console.log(JSON.stringify({ checks: result.checks, staticAssets: result.staticAssets, fonts: fonts.length, accountApiIsolation: true, realModelCalls: 0, mediaCalls: 0 }));
}
main().catch(error => {console.error(error.message);process.exitCode = 1;});
