"use strict";
// Isolated synthetic latency comparison; never reads account data or calls AI.
const Database = require("node:module").createRequire(require("node:path").resolve(__dirname, "../server/package.json"))("better-sqlite3");
const { performance } = require("node:perf_hooks");
const fs = require("node:fs");
const path = require("node:path");
const { createStudioMemoryIndex } = require("../server/studio-memory-index.js");
const { retrievalTerms, matchRetrieval } = require("../shared/studio-context/retrieval.cjs");
const db = new Database(":memory:");
try {
  db.exec("CREATE TABLE studio_memories(id TEXT PRIMARY KEY,user_id INTEGER,revision INTEGER,item TEXT); CREATE INDEX owner_idx ON studio_memories(user_id)");
  const put = db.prepare("INSERT INTO studio_memories VALUES(?,?,1,?)");
  db.transaction(() => {
    for (let owner = 1; owner <= 2; owner++) for (let i = 0; i < 1000; i++) {
      const id = `${owner}:${i}`;
      put.run(id, owner, JSON.stringify({ id, content: i % 100 === 0 ? `负空间构图 记录${i}` : `产品材质调色案例 编号${i}` }));
    }
  })();
  const index = createStudioMemoryIndex(db);
  const coldStart = performance.now();
  index.search(1, "留白"); index.search(2, "留白");
  const coldBuildMs = performance.now() - coldStart;
  const scan = () => db.prepare("SELECT item FROM studio_memories WHERE user_id=1").all().map(row => JSON.parse(row.item))
    .filter(item => !matchRetrieval(retrievalTerms("留白"), retrievalTerms(item.content)).reason);
  const indexed = () => index.search(1, "留白");
  const time = fn => { const start = performance.now(); const result = fn(); return { ms: performance.now() - start, ids: result.map(item => item.id).sort() }; };
  const scans = [], indexes = [];
  for (let i = 0; i < 40; i++) {
    const a = time(i % 2 ? indexed : scan), b = time(i % 2 ? scan : indexed);
    if (JSON.stringify(a.ids) !== JSON.stringify(b.ids)) throw new Error("Candidate recall differs from lexical scan");
    scans.push((i % 2 ? b : a).ms); indexes.push((i % 2 ? a : b).ms);
  }
  const stats = values => { const sorted = [...values].sort((a,b)=>a-b); return { medianMs: sorted[Math.floor(sorted.length / 2)], p95Ms: sorted[Math.ceil(sorted.length * .95) - 1] }; };
  const report = { checkedAt: new Date().toISOString(), node: process.version, scope: "In-memory SQLite, 2 synthetic accounts x 1000 records, 40 alternating warm queries; candidate recall only, not provider latency or quality", externalCalls: 0, coldBuildMs, scan: stats(scans), indexed: stats(indexes), returned: indexed().length };
  const suffix = process.argv[2] || "latest";
  if (!/^[a-z0-9-]+$/.test(suffix)) throw new Error("Invalid report suffix");
  const output = path.join(__dirname, "../output/stage4", `memory-index-benchmark-${suffix}.json`);
  fs.mkdirSync(path.dirname(output), {recursive:true}); fs.writeFileSync(output, JSON.stringify(report,null,2)+"\n");
  console.log(JSON.stringify(report));
} finally { db.close(); }
