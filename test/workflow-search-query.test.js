const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const ts = require("typescript");
const path = require("node:path");
const moduleContext = { exports: {} };
vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(__dirname, "../app/lib/opc-workflows.ts"), "utf8"), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText, moduleContext);
const { getWorkflowSearchQuery, getWorkflowById } = moduleContext.exports;
const ab = getWorkflowById("ab-compare");
const input = { style_a: "包豪斯", style_b: "极简主义", content: "校园片头" };

test("A/B analysis queries follow the style of each actual workflow step", () => {
  assert.equal(getWorkflowSearchQuery(ab.id, ab.steps[0], input), "包豪斯 分析风格 A");
  assert.equal(getWorkflowSearchQuery(ab.id, ab.steps[1], input), "极简主义 分析风格 B");
});
test("A/B comparison and recommendation searches include both styles", () => {
  assert.equal(getWorkflowSearchQuery(ab.id, ab.steps[2], input), "包豪斯 极简主义 差异矩阵");
  assert.equal(getWorkflowSearchQuery(ab.id, ab.steps[3], input), "包豪斯 极简主义 应用推荐");
});
test("other workflows retain their topic priority and empty-input behavior", () => {
  const step = { id: "fixture", name: "分析" };
  assert.equal(getWorkflowSearchQuery("other", step, { topic: "摄影", style_name: "包豪斯" }), "摄影 分析");
  assert.equal(getWorkflowSearchQuery("other", step, {}), "");
});
