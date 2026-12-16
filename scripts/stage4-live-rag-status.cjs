"use strict";
const fs = require("node:fs");
const path = require("node:path");

// Read the current peer; a PID captured at Web startup is only historical.
async function readLiveRagStatus({ rag, nativeFetch, readyFile, root }) {
  if (!rag) return null;
  const unavailable = reason => ({
    base: rag.base, requests: rag.requests, available: false,
    pid: null, entries: null, lastKnownPid: rag.pid, reason,
  });
  try {
    const response = await nativeFetch(rag.base + "/__local/status", {
      signal: AbortSignal.timeout(2500), redirect: "error",
    });
    if (!response.ok) return unavailable("unavailable");
    const state = await response.json();
    const record = JSON.parse(fs.readFileSync(readyFile, "utf8"));
    const samePath = (a, b) => typeof a === "string" &&
      path.resolve(a).toLowerCase() === path.resolve(b).toLowerCase();
    if (!Number.isSafeInteger(state.pid) || state.pid <= 0 ||
        state.pid !== record.pid || !samePath(state.root, root) ||
        !samePath(state.copiedIndex, record.copiedIndex) ||
        !samePath(record.originalIndex, path.join(root, "rag-service/chroma_db"))) {
      return unavailable("identity_mismatch");
    }
    return {
      base: rag.base, requests: rag.requests, available: true,
      pid: state.pid, entries: state.entries,
    };
  } catch {
    return unavailable("unavailable");
  }
}
module.exports = { readLiveRagStatus };
