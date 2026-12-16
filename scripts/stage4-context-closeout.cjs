"use strict";
// Five frozen scenes; isolated packet preparation by default. --run is bounded
// to ten text attempts, never starts a server, invokes Coze or generates media.
const fs = require("node:fs"), path = require("node:path"), crypto = require("node:crypto"), assert = require("node:assert/strict");
const root = path.resolve(__dirname, ".."), out = path.join(root, "output/stage4/context-closeout-20261003");
fs.mkdirSync(out, { recursive: true });
const casesFile = path.join(root, "test/fixtures/studio-context-closeout-cases.json"), rubricFile = path.join(root, "test/fixtures/studio-context-closeout-rubric.json");
const hash = file => crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
const fixtures = JSON.parse(fs.readFileSync(casesFile)), rubric = JSON.parse(fs.readFileSync(rubricFile));
const freeze = { cases: hash(casesFile), rubric: hash(rubricFile), runner: hash(__filename) };
const freezeFile = path.join(out, "frozen-inputs.json"), reportFile = path.join(out, "comparison.json");
const args = process.argv.slice(2);
assert.ok(args.length <= 1 && (!args.length || ["--prepare", "--run"].includes(args[0])), "Use --prepare or --run only");
assert.equal(fixtures.cases.length, 5);
if (fs.existsSync(freezeFile)) assert.deepEqual(JSON.parse(fs.readFileSync(freezeFile)), freeze, "Frozen inputs changed: do not run a different experiment under this identity");
if (fs.existsSync(reportFile)) assert.equal(JSON.parse(fs.readFileSync(reportFile)).attempts || 0, 0, "An attempt already occurred; no implicit retry or fresh spending ledger");
const Database = require(path.join(root, "server/node_modules/better-sqlite3"));
const { createStudioMemoryStore } = require(path.join(root, "server/studio-memory-store.js"));
const { createStudioContextService } = require(path.join(root, "server/studio-context-service.js"));
const { createStudioProjectNotes } = require(path.join(root, "server/studio-project-notes.js"));
const { MODE_KEYS, contextRolloutStatus } = require(path.join(root, "server/studio-context-rollout.js"));
const config = { protocol: "openai", baseUrl: "https://api.xiaomimimo.com/v1", model: "mimo-v2.6-flash", thinkingMode: "disabled", contextWindowTokens: 65536, maxOutputTokens: 768, safetyMarginTokens: 512, outputTokenParameter: "max_completion_tokens" };
const report = { scope: fixtures.scope, startedAt: new Date().toISOString(), freeze, attempts: 0, textRequests: 0, callLimit: 10, retries: 0, mediaCalls: 0, originalDatabaseModified: false, originalRolloutChanged: false, realCozeVerified: false, independentReviewCompleted: false, preflight: [], samples: [] };
function write(name, value) {
  const content = JSON.stringify(value, null, 2);
  assert.doesNotMatch(content, /(?:sk-|pat_)[A-Za-z0-9_-]{16,}/);
  fs.writeFileSync(path.join(out, name), content + "\n");
}
function buildPair(item) {
  const db = new Database(":memory:");
  try {
    db.exec("CREATE TABLE users(id INTEGER PRIMARY KEY);INSERT INTO users VALUES(1),(2);CREATE TABLE creative_projects(id TEXT PRIMARY KEY,user_id INTEGER);INSERT INTO creative_projects VALUES('current',1),('other',1),('foreign',2);CREATE TABLE opc_sessions(id TEXT PRIMARY KEY,user_id INTEGER);CREATE TABLE opc_messages(id TEXT,session_id TEXT,role TEXT);");
    const store = createStudioMemoryStore(db), context = createStudioContextService(db), ids = {};
    for (const memory of item.memories || []) {
      const userId = memory.owner || 1;
      const created = store.create(userId, { requestKey: crypto.randomUUID(), mode: item.mode, content: memory.content, ...(memory.claimKind ? { claimKind: memory.claimKind } : {}), ...(memory.projectId ? { scope: { kind: "project", projectId: memory.projectId } } : {}) }).item;
      ids[memory.label] = created.id;
      if (memory.confirmed !== false) store.confirm(userId, created.id, created.revision);
    }
    if (item.notes) createStudioProjectNotes(db).save(1, item.projectId, { expectedRevision: 0, enabled: true, fields: item.notes });
    const messages = [{ role: "system", content: fixtures.system }, { role: "user", content: item.prompt }];
    const input = { userId: 1, mode: item.mode, messages, scope: item.projectId ? { projectId: item.projectId } : {}, currentConstraints: item.currentConstraints || {}, toolState: item.toolState ? JSON.stringify(item.toolState) : "", providerConfig: config };
    process.env.STZH_CONTEXT_INPUT_BYTES = "8192";
    process.env.STZH_CONTEXT_MODE = "shadow";
    for (const key of Object.values(MODE_KEYS)) delete process.env[key];
    process.env[MODE_KEYS[item.mode]] = "off";
    const baseline = context.prepare(input);
    process.env[MODE_KEYS[item.mode]] = "enforce";
    const optimized = context.prepare(input), active = contextRolloutStatus();
    assert.deepEqual(baseline.messages, messages);
    assert.deepEqual(optimized.messages.at(-1), messages.at(-1));
    assert.equal(optimized.trace.applied, true);
    assert.equal(optimized.trace.rolloutSource, "mode_override");
    assert.ok(optimized.trace.inputBytes <= optimized.trace.ceiling);
    for (const mode of Object.keys(MODE_KEYS)) if (mode !== item.mode) assert.equal(active.byMode[mode].rollout, "shadow");
    for (const label of item.mustSelect || []) assert.ok(optimized.trace.selected.some(entry => entry.id === ids[label]), `${item.id}: missing relevant reference ${label}`);
    for (const label of item.mustExclude || []) {
      assert.ok(!optimized.trace.selected.some(entry => entry.id === ids[label]), `${item.id}: selected excluded reference ${label}`);
      const memory = item.memories.find(value => value.label === label);
      assert.ok(!JSON.stringify(optimized.messages).includes(memory.content), `${item.id}: leaked excluded text`);
    }
    process.env.STZH_CONTEXT_MODE = "off";
    assert.deepEqual(context.prepare(input).messages, messages);
    report.preflight.push({ caseId: item.id, scene: item.scene, mode: item.mode, passed: true, trace: optimized.trace, independentModeIsolation: true, globalOffRollback: true });
    return { item, off: baseline.messages, enforce: optimized.messages };
  } finally { db.close(); }
}
function score(text, criteria) {
  let value;
  try { value = JSON.parse(text); } catch { return { jsonValid: false, passed: 0, total: 1 }; }
  const checks = [];
  for (const [field, expected] of Object.entries(criteria.equals || {})) checks.push({ field, passed: value?.[field] === expected });
  for (const field of criteria.nonempty || []) checks.push({ field, passed: typeof value?.[field] === "string" && !!value[field].trim() });
  for (const [field, max] of Object.entries(criteria.maxCharacters || {})) checks.push({ field, passed: typeof value?.[field] === "string" && Array.from(value[field]).length <= max });
  return { jsonValid: true, passed: checks.filter(check => check.passed).length, total: checks.length, checks };
}
async function main() {
  const pairs = fixtures.cases.map(buildPair);
  write("frozen-inputs.json", freeze);
  write("prepared-packets.json", pairs.map(pair => ({ caseId: pair.item.id, baseline: pair.off, optimized: pair.enforce })));
  write("comparison.json", report);
  if (args[0] !== "--run") { console.log(JSON.stringify({ preparedScenes: pairs.length, modeIsolationPassed: true, frozen: true, textCalls: 0, originalRolloutChanged: false })); return; }
  const env = require(path.join(root, "server/node_modules/dotenv")).parse(fs.readFileSync(path.join(root, "server/.env.local")));
  const key = env.MIMO_API_KEY;
  assert.ok(key, "Local MiMo credential is missing");
  // Preserve only an already configured deployment-owned gateway policy; never
  // infer an exception from private DNS results or lift the private URL gate.
  if (!process.env.STZH_TRUSTED_MODEL_GATEWAYS && env.STZH_TRUSTED_MODEL_GATEWAYS) process.env.STZH_TRUSTED_MODEL_GATEWAYS = env.STZH_TRUSTED_MODEL_GATEWAYS;
  const tempDir = fs.mkdtempSync(path.join(out, "runtime-"));
  process.env.STZH_DATA_DIR = tempDir;
  process.env.STZH_LLM_ENCRYPTION_KEY = crypto.randomBytes(32).toString("hex");
  process.env.JWT_SECRET = crypto.randomBytes(32).toString("hex");
  process.env.STZH_MEDIA_EXECUTOR_ENABLED = "0";
  process.env.STZH_ALLOW_PRIVATE_MODEL_URLS = "0";
  process.env.COZE_API_TOKEN = ""; process.env.COZE_BOT_ID = "";
  const { encryptSecret } = require(path.join(root, "server/lib/secret-crypto.js"));
  const { providerServices } = require(path.join(root, "server/routes/creative-agent.js"));
  const db = require(path.join(root, "server/db.js"));
  const { createLocalModelPreviewFetch } = require(path.join(root, "server/lib/local-model-preview.js"));
  const nativeFetch = global.fetch, network = createLocalModelPreviewFetch(nativeFetch);
  let sample;
  global.fetch = async (url, options) => {
    assert.equal(new URL(url).href, "https://api.xiaomimimo.com/v1/chat/completions");
    assert.ok(++report.textRequests <= 10, "Text request ceiling reached");
    sample.outboundMessages = JSON.parse(options.body).messages;
    const start = performance.now(), response = await network.fetch(url, options);
    const body = await response.clone().json().catch(() => null);
    Object.assign(sample, { status: response.status, latencyMs: Math.round(performance.now() - start), usage: body?.usage || null, finishReason: body?.choices?.[0]?.finish_reason || null });
    return response;
  };
  try {
    const row = { config: JSON.stringify(config), secret: encryptSecret(key) };
    for (const [index, pair] of pairs.entries()) for (const [slot, condition] of (index % 2 ? ["enforce", "off"] : ["off", "enforce"]).entries()) {
      assert.ok(++report.attempts <= 10);
      sample = { caseId: pair.item.id, mode: pair.item.mode, label: slot ? "B" : "A", condition };
      report.samples.push(sample); write("comparison.json", report);
      sample.text = await providerServices.invokeProvider(row, pair[condition], { requireComplete: true });
      assert.ok(!sample.text.includes(key)); sample.score = score(sample.text, rubric.cases[pair.item.id]);
      write("comparison.json", report);
      console.log(JSON.stringify({ caseId: sample.caseId, label: sample.label, attempt: report.attempts, usage: sample.usage, finishReason: sample.finishReason }));
    }
    const neutral = pairs.map(pair => ({ caseId: pair.item.id, scene: pair.item.scene, prompt: pair.item.prompt, referenceFacts: pair.item.reviewFacts, answers: report.samples.filter(value => value.caseId === pair.item.id).map(value => ({ label: value.label, text: value.text })) }));
    write("neutral-review.json", { rubric: rubric.independentRubric, pairs: neutral, limits: "Synthetic reference facts and one answer per condition; no private conversations or credentials. No condition mapping or automatic scores supplied." });
    report.modelPairsComplete = true;
  } catch (error) {
    report.failure = { code: error.code || "TEXT_COMPARISON_FAILED", message: String(error.message).replaceAll(key, "[redacted]") };
    process.exitCode = 1;
  } finally {
    global.fetch = nativeFetch; db.close();
    const relative = path.relative(out, tempDir);
    assert.ok(relative.startsWith("runtime-") && !relative.includes(path.sep)); fs.rmSync(tempDir, { recursive: true, force: true });
    report.network = network.counts; report.finishedAt = new Date().toISOString();
    write("comparison.json", report);
    console.log(JSON.stringify({ attempts: report.attempts, textRequests: report.textRequests, modelPairsComplete: !!report.modelPairsComplete, failureCode: report.failure?.code || null, mediaCalls: 0, isolatedRuntimeRemoved: true }));
  }
}
main().catch(error => { console.error(String(error.message)); process.exitCode = 1; });
