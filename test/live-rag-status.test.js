const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const { readLiveRagStatus } = require("../scripts/stage4-live-rag-status.cjs");

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "stzh-rag-status-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const readyFile = path.join(root, "ready.json");
  const copiedIndex = path.join(root, "knowledge-copy");
  fs.writeFileSync(readyFile, JSON.stringify({
    pid: 222, copiedIndex, originalIndex: path.join(root, "rag-service/chroma_db"),
  }));
  return { root, readyFile, copiedIndex,
    rag: { base: "http://127.0.0.1:5000", pid: 111, entries: 2983, requests: 4 } };
}
test("RAG restart reports the current owned PID without keeping the Web startup PID", async t => {
  const f = fixture(t);
  const state = await readLiveRagStatus({ ...f, nativeFetch: async () => ({
    ok: true, json: async () => ({ pid: 222, root: f.root, copiedIndex: f.copiedIndex, entries: 2983 }),
  }) });
  assert.equal(state.available, true);
  assert.equal(state.pid, 222);
  assert.equal(state.requests, 4);
});
test("an exited RAG cannot appear healthy through cached entries and PID", async t => {
  const f = fixture(t);
  const state = await readLiveRagStatus({ ...f, nativeFetch: async () => { throw new Error("ECONNREFUSED"); } });
  assert.equal(state.available, false);
  assert.equal(state.pid, null);
  assert.equal(state.entries, null);
  assert.equal(state.lastKnownPid, 111);
});
test("a different service at the same port is rejected by peer identity", async t => {
  const f = fixture(t);
  const state = await readLiveRagStatus({ ...f, nativeFetch: async () => ({
    ok: true, json: async () => ({ pid: 333, root: f.root, copiedIndex: f.copiedIndex, entries: 2983 }),
  }) });
  assert.equal(state.available, false);
  assert.equal(state.reason, "identity_mismatch");
});
