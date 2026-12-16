const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");
const crypto = require("node:crypto");

// Execute the component's actual startup callback, controlling only its I/O.
const source = ts.createSourceFile("ModelAssistantPanel.tsx", fs.readFileSync(path.join(__dirname, "../app/components/ModelAssistantPanel.tsx"), "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
let callback;
function find(node) {
  if (ts.isVariableDeclaration(node) && node.name.getText(source) === "runWorkflow") callback = node.initializer.arguments[0];
  ts.forEachChild(node, find);
}
find(source);
assert.ok(callback);
const compiled = ts.transpileModule(`module.exports = ${callback.getText(source)};`, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText;

function harness(createSession) {
  const calls = [], errors = [];
  let owned = true;
  const context = {
    module: { exports: {} }, crypto, Error,
    activeWf: { id: "fixture", fields: [], steps: [], dynamic: false }, wfInput: {},
    sending: false, sessionReady: true, remoteEnabled: true, hasProvider: true,
    runningRef: { current: false }, sessionId: "opc_workflow_empty_fixture",
    providerId: "provider-fixture", contextProjectId: "", excludedMemoryIds: [], opcContext: { duration: 8, aspect: "16:9", selectedParams: [] },
    isCurrentOwner: () => owned,
    setWfError: value => errors.push(value), setWfRunning() {}, setWorkflowPendingId() {},
    globalEnergyStore: { setSource() {}, clearSource() {} },
    apiCreateSession: async id => { calls.push({ type: "session", id }); await createSession(); },
    getWorkflowStepsWithReflection: () => [], workflowDefinitionHash: async () => "fixture-hash", SYSTEM_PROMPT: "fixture",
    creativeApi: async route => { calls.push({ type: "plan", route }); throw new Error("fixture stops after plan request"); },
    callModel: async () => { calls.push({ type: "model" }); return { text: "[]" }; },
  };
  vm.runInNewContext(compiled, context);
  return { run: context.module.exports, calls, errors, switchOwner: () => { owned = false; } };
}

test("empty workflow waits for remote session before saving a plan", async () => {
  let release;
  const pending = new Promise(resolve => { release = resolve; });
  const h = harness(() => pending);
  const run = h.run();
  await Promise.resolve();
  assert.deepEqual(h.calls.map(c => c.type), ["session"]);
  release(); await run;
  assert.deepEqual(h.calls.map(c => c.type), ["session", "plan"]);
  assert.match(h.calls[1].route, /opc_workflow_empty_fixture.*\/plan$/);
});

test("failed workflow session creation saves no plan and spends no model call", async () => {
  const h = harness(() => { throw new Error("session offline"); });
  await h.run();
  assert.deepEqual(h.calls.map(c => c.type), ["session"]);
  assert.equal(h.errors.at(-1), "session offline");
});

test("owner change during workflow session creation stops the old run", async () => {
  let release;
  const h = harness(() => new Promise(resolve => { release = resolve; }));
  const run = h.run();
  h.switchOwner(); release(); await run;
  assert.deepEqual(h.calls.map(c => c.type), ["session"]);
  assert.deepEqual(h.errors, [null]);
});
