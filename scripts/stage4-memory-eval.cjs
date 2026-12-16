"use strict";
// Deterministic synthetic corpus, no account database or external model access.
const fs = require("node:fs");
const path = require("node:path");
const { performance } = require("node:perf_hooks");
const { evaluateInput } = require("../test/helpers/studio-memory-eval.cjs");
const { RETRIEVAL_VERSION } = require("../shared/studio-context/retrieval.cjs");
const inputs = require("../test/fixtures/studio-memory-eval-inputs.json");
const labels = require("../test/fixtures/studio-memory-eval-labels.json");

const rows = inputs.map(input => {
  const start = performance.now();
  const result = evaluateInput(input);
  const localRetrievalMs = performance.now() - start;
  const label = labels[input.id];
  const actualIds = result.selected.map(item => item.item.id);
  const missing = label.expectedIds.filter(id => !actualIds.includes(id));
  const unwanted = actualIds.filter(id => !label.expectedIds.includes(id));
  return { id: input.id, mode: input.mode, actualIds, expectedIds: label.expectedIds, missing, unwanted, passed: !missing.length && !unwanted.length, gate: label.gate, knownGap: label.knownGap, matched: result.selected.map(item => ({ id: item.item.id, terms: item.matchedTerms })), dropped: result.dropped, localRetrievalMs };
});
const relevantReturned = rows.reduce((sum, row) => sum + row.actualIds.filter(id => row.expectedIds.includes(id)).length, 0);
const returned = rows.reduce((sum, row) => sum + row.actualIds.length, 0);
const relevant = rows.reduce((sum, row) => sum + row.expectedIds.length, 0);
const topFiveShown = rows.reduce((sum, row) => sum + Math.min(5, row.actualIds.length), 0);
const topFiveRelevant = rows.reduce((sum, row) => sum + row.actualIds.slice(0, 5).filter(id => row.expectedIds.includes(id)).length, 0);
const perMode = Object.fromEntries([...new Set(rows.map(row => row.mode))].sort().map(mode => {
  const cases = rows.filter(row => row.mode === mode);
  const shown = cases.reduce((sum, row) => sum + Math.min(5, row.actualIds.length), 0);
  const hits = cases.reduce((sum, row) => sum + row.actualIds.slice(0, 5).filter(id => row.expectedIds.includes(id)).length, 0);
  const misses = cases.reduce((sum, row) => sum + row.missing.length, 0);
  const falseInjections = cases.reduce((sum, row) => sum + row.unwanted.length, 0);
  return [mode, { cases: cases.length, passed: cases.filter(row => row.passed).length,
    topFiveShownPrecision: shown ? hits / shown : null, missing: misses, falseInjections }];
}));
const report = {
  checkedAt: new Date().toISOString(), retrievalVersion: RETRIEVAL_VERSION, corpusVersion: 5,
  scope: `${inputs.length} hand-authored synthetic lexical/scope cases; not blind model quality, live provider behavior or production latency`,
  externalCalls: 0, passed: rows.filter(row => row.passed).length, total: rows.length,
  gatingFailures: rows.filter(row => row.gate && !row.passed).map(row => row.id),
  qualityGaps: rows.filter(row => !row.passed).map(row => row.id),
  metrics: { microPrecision: returned ? relevantReturned / returned : null, microRecall: relevant ? relevantReturned / relevant : null,
    topFiveShownPrecision: topFiveShown ? topFiveRelevant / topFiveShown : null,
    falseInjections: rows.reduce((sum, row) => sum + row.unwanted.length, 0),
    negativeCases: rows.filter(row => !row.expectedIds.length).length,
    relevantReturned, returned, relevant, perMode,
    note: "Top-five shown precision divides relevant items by displayed items in each top-five result, not by five fixed slots. This tiny authored corpus is not independent Precision@5 or a release-quality estimate." },
  rows,
};
const output = path.resolve(__dirname, `../output/stage4/memory-${RETRIEVAL_VERSION}-corpus-v5-eval.json`);
fs.mkdirSync(path.dirname(output), { recursive: true }); fs.writeFileSync(output, JSON.stringify(report, null, 2) + "\n");
console.log(JSON.stringify({ passed: report.passed, total: report.total, gatingFailures: report.gatingFailures, qualityGaps: report.qualityGaps, metrics: report.metrics, externalCalls: 0 }));
if (report.gatingFailures.length) process.exitCode = 1;
