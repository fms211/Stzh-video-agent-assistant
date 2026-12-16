"use strict";
// Real loopback HTTP + isolated SQLite + Web clients. Synthetic upstreams; no paid providers or media generation.
const assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), http = require("node:http");
const { pathToFileURL } = require("node:url");
const root = path.resolve(__dirname, ".."), output = path.join(root, "output/stage4");
const reportName = process.env.STZH_RETRIEVAL_SMOKE_REPORT || "batch41-retrieval-smoke.json";
if (!/^[a-zA-Z0-9._-]+\.json$/.test(reportName)) throw new Error("Smoke report must be a JSON filename within output/stage4");
fs.mkdirSync(output, { recursive: true });
const dataDir = fs.mkdtempSync(path.join(output, "retrieval-smoke-")), rawFetch = global.fetch;
const checks = []; let fixtureCalls = 0, blockedOutbound = 0, upstreamCalls = 0, server, upstream, db, token;
const row = { id: "shared-http-1", content: "合成的共享知识资料", metadata: { source: "shared-fixture.csv", kb_type: "style" }, score: 0.8 };
const listen = async value => { value.listen(0, "127.0.0.1"); await new Promise(resolve => value.once("listening", resolve)); return `http://127.0.0.1:${value.address().port}`; };
async function main() {
  upstream = http.createServer(async (req, res) => {
    upstreamCalls++;
    let text = ""; for await (const chunk of req) text += chunk;
    const input = text ? JSON.parse(text) : {};
    res.setHeader("Content-Type", "application/json");
    if (req.url === "/v1/chat/completions") {
      fixtureCalls++;
      assert.match(input.messages.at(-1).content, /资料状态/);
      return res.end(JSON.stringify({ choices: [{ message: { content: "合成创作结果，仍待核实" } }] }));
    }
    assert.equal(req.headers.authorization, undefined, "RAG must not receive account credentials");
    if (req.url === "/rag/health") return res.end(JSON.stringify({ status: "ok", entries: 3 }));
    if (input.query === "服务故障") { res.statusCode = 503; return res.end(JSON.stringify({ error: "synthetic failure" })); }
    return res.end(JSON.stringify(input.query === "畸形响应" ? { results: [null] } : { results: input.query === "无匹配" ? [] : [row] }));
  });
  const upstreamBase = await listen(upstream);
  process.env.STZH_DATA_DIR = dataDir;
  process.env.JWT_SECRET = "retrieval-smoke-synthetic-auth-secret-more-than-32";
  process.env.STZH_LLM_ENCRYPTION_KEY = "retrieval-smoke-synthetic-encryption-secret-more-than-32";
  process.env.STZH_CONTEXT_MODE = "shadow";
  process.env.NEXT_PUBLIC_AGENT_BACKEND_URL = "";
  process.env.STZH_ALLOW_PRIVATE_MODEL_URLS = "1"; // Owned loopback fixture process only.
  process.env.STZH_RAG_URL = upstreamBase;
  process.env.COZE_API_TOKEN = ""; process.env.COZE_BOT_ID = "";
  const app = require(path.join(root, "server/app.js")); db = require(path.join(root, "server/db.js"));
  app.locals.referenceSearch = async query => query === "无提供商"
    ? { provider: "none", results: [] }
    : { provider: "fixture", results: [{ title: "合成来源", url: "https://example.org/ref", snippet: "本地夹具，不代表实际搜索" }] };
  server = http.createServer(app);
  const base = await listen(server), allowed = new Set([base, upstreamBase]);
  global.fetch = async (url, options) => {
    if (!allowed.has(new URL(url).origin)) { blockedOutbound++; throw new Error("Only owned loopback fixtures may be called"); }
    return rawFetch(url, options);
  };
  async function request(route, body, auth = token) {
    const response = await rawFetch(base + route, { method: body === undefined ? "GET" : "POST", signal: AbortSignal.timeout(5000),
      headers: { "Content-Type": "application/json", ...(auth ? { Authorization: `Bearer ${auth}` } : {}) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    return { status: response.status, body: await response.json() };
  }
  const first = await request("/api/auth/register", { username: "retrieval-smoke-a", password: "Synthetic-password-123" }, null);
  const second = await request("/api/auth/register", { username: "retrieval-smoke-b", password: "Synthetic-password-123" }, null);
  token = first.body.token;
  global.window = { location: { protocol: "http:", hostname: "127.0.0.1", port: String(server.address().port), origin: base } };
  global.localStorage = { getItem: () => token };
  const rag = await import(pathToFileURL(path.join(root, "app/lib/rag-client.ts")).href);
  const web = await import(pathToFileURL(path.join(root, "app/lib/web-search.ts")).href);
  const history = await import(pathToFileURL(path.join(root, "app/lib/assistant-history.ts")).href);
  const recovery = await import(pathToFileURL(path.join(root, "app/lib/workflow-result-recovery.ts")).href);
  const { referenceStatusPrompt } = await import(pathToFileURL(path.join(root, "app/lib/reference-retrieval.ts")).href);
  assert.equal((await request("/api/rag/retrieve", { query: "知识" }, null)).status, 401);
  assert.equal((await request("/api/search", { query: "搜索" }, null)).status, 401);
  assert.equal(upstreamCalls, 0); checks.push("unauthenticated upstream calls blocked");
  const available = await rag.ragRetrieveOutcome("共享知识", 5, 0.45, true);
  assert.equal(available.status, "available"); assert.deepEqual(available.results, [row]); checks.push("authenticated Web RAG to HTTP upstream");
  assert.equal((await rag.ragRetrieveOutcome("无匹配", 5, 0.45, true)).status, "empty"); checks.push("successful empty retrieval");
  const offline = await rag.ragRetrieveOutcome("服务故障", 5, 0.45, true);
  assert.equal(offline.status, "unavailable"); assert.ok(offline.note); checks.push("upstream failure disclosure");
  assert.equal((await rag.ragRetrieveOutcome("畸形响应", 5, 0.45, true)).status, "invalid"); checks.push("invalid upstream disclosure");
  assert.deepEqual(await rag.ragHealthCheck(), { ok: true, entries: 3 }); checks.push("normalized authenticated health");
  assert.equal((await web.searchWebOutcome("公开资料")).status, "available"); checks.push("authenticated search with synthetic provider");
  const uncertain = await web.searchWebOutcome("无提供商");
  assert.match(uncertain.note, /未提供可核验资料/); checks.push("unconfirmed search cannot appear successful");
  const before = upstreamCalls;
  assert.equal((await request("/api/rag/retrieve", { query: {}, top_k: 0 })).status, 400);
  assert.equal(upstreamCalls, before); checks.push("invalid input spends no upstream calls");
  const provider = await request("/api/model-providers", { name: "Owned loopback fixture", protocol: "openai", baseUrl: upstreamBase + "/v1", model: "synthetic", apiKey: "synthetic-loopback-key" });
  assert.equal(provider.status, 201);
  const sessionId = "opc_workflow_retrieval_smoke", notes = [offline.note, uncertain.note];
  await request("/api/opc/sessions", { id: sessionId, title: "合成检索验收" });
  const payload = { providerId: provider.body.provider.id, referenceNotes: notes,
    messages: [{ role: "user", content: referenceStatusPrompt(notes) + "\n生成合成说明" }],
    studioContext: { mode: "workflow", scope: { sessionId }, workflow: { runId: "run", workflowId: "fixture", stepId: "first", stepIndex: 0, previousStepIds: [] } } };
  assert.equal((await request("/api/model/chat", payload)).status, 200);
  const saved = await request(`/api/opc/sessions/${sessionId}/workflow-runs/run`);
  assert.deepEqual(saved.body.steps[0].result.referenceNotes, notes); checks.push("reference notes durably saved beside server reply");
  const restored = recovery.recoverWorkflowMessages([{ id: "run", role: "workflow", workflowRunId: "run", workflowId: "fixture", content: "", timestamp: 1 }], "run", saved.body.steps);
  const exported = history.exportAssistantConversation(restored);
  for (const note of notes) assert.ok(exported.includes(note)); checks.push("lost local step restored and export retains gaps");
  assert.equal((await request("/api/model/chat", payload)).status, 200); assert.equal(fixtureCalls, 1); checks.push("reply replay costs no extra fixture model call");
  await request(`/api/opc/sessions/${sessionId}/messages/batch`, { messages: [{ id: "step", role: "workflow-step", content: "合成结果", timestamp: Date.now(), metadata: { referenceNotes: notes } }] });
  const transcript = await request(`/api/opc/sessions/${sessionId}/messages`);
  assert.deepEqual(JSON.parse(transcript.body.messages[0].metadata).referenceNotes, notes); checks.push("conversation metadata retains notes");
  const ts = require("typescript");
  const source = fs.readFileSync(path.join(root, "app/lib/opc-agent-api.ts"), "utf8")
    .replace('from "./auth"', `from "${pathToFileURL(path.join(root, "app/lib/auth.ts")).href}"`);
  const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
  const opc = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString("base64")}`);
  assert.deepEqual((await opc.apiGetMessages(sessionId))[0].referenceNotes, notes); checks.push("Web history mapper retains notes");
  assert.equal((await request(`/api/opc/sessions/${sessionId}/messages`, undefined, second.body.token)).status, 404);
  assert.equal((await request(`/api/opc/sessions/${sessionId}/workflow-runs/run`, undefined, second.body.token)).status, 404); checks.push("other account cannot read either history or results");
  assert.equal(blockedOutbound, 0); checks.push("no external provider or media generation calls");
  const report = { checkedAt: new Date().toISOString(), passed: checks.length, checks, upstreamCalls, fixtureModelCalls: fixtureCalls,
    blockedOutbound, realProviderCalls: 0, mediaGenerationCalls: 0, browserVerified: false, dataDir,
    scope: "Owned loopback HTTP upstreams and isolated SQLite; production model/search/Python index quality is not verified" };
  fs.writeFileSync(path.join(output, reportName), JSON.stringify(report, null, 2) + "\n");
  console.log(JSON.stringify(report));
}
main().catch(error => { console.error(error); process.exitCode = 1; }).finally(async () => {
  global.fetch = rawFetch;
  if (server?.listening) await new Promise(resolve => server.close(resolve));
  if (upstream?.listening) await new Promise(resolve => upstream.close(resolve));
  db?.close();
});
