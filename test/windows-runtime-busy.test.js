const test = require("node:test"), assert = require("node:assert/strict");
const Database = require("../server/node_modules/better-sqlite3");
const { busyWorkCount } = require("../scripts/stage4-windows-runtime.cjs");
function fixture() {
  const db = new Database(":memory:");
  db.exec("CREATE TABLE agent_runs(status TEXT);CREATE TABLE studio_workflow_results(status TEXT);CREATE TABLE tasks(status TEXT)");
  return db;
}
test("queued work remains durable and does not block stopping an idle local service", () => {
  const db = fixture();
  try {
    db.exec("INSERT INTO agent_runs VALUES('queued');INSERT INTO tasks VALUES('queued');INSERT INTO studio_workflow_results VALUES('uncertain')");
    assert.equal(busyWorkCount(db), 0);
    assert.equal(db.prepare("SELECT status FROM tasks").get().status, "queued");
  } finally { db.close(); }
});
test("executing collaboration, workflow and tasks each prevent stopping", () => {
  const db = fixture();
  try {
    for (const table of ["agent_runs", "studio_workflow_results", "tasks"]) { db.exec(`INSERT INTO ${table} VALUES('running')`); }
    assert.equal(busyWorkCount(db), 3);
  } finally { db.close(); }
});
