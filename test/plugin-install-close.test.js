"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), vm = require("node:vm"), ts = require("typescript");

// Execute the shipped component callbacks; DOM focus and native Escape are
// verified separately in Edge/Chrome, not simulated by this hook harness.
function fixture(source = { type: "npm", spec: "" }) {
  const states = [], requests = []; let cursor = 0, tree, closed = 0;
  const react = {
    useState(initial) { const index = cursor++; if (!(index in states)) states[index] = initial;
      return [states[index], value => { states[index] = typeof value === "function" ? value(states[index]) : value; }]; },
    useCallback: callback => callback,
  };
  const jsx = (type, props) => ({ type, props });
  const compiled = ts.transpileModule(fs.readFileSync(require.resolve("../app/components/plugin-center/PluginInstallFlow.tsx"), "utf8"), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  const moduleObject = { exports: {} };
  vm.runInNewContext(compiled, { exports: moduleObject.exports, require: name => name === "react" ? react
    : name === "react/jsx-runtime" ? { jsx, jsxs: jsx, Fragment: "fragment" }
    : name.endsWith("PluginDialog") ? { PluginDialog: "dialog" }
    : new Proxy({}, { get: () => "component" }) });
  const adapter = { resolveSource: value => new Promise((resolve, reject) => requests.push({ value, resolve, reject })) };
  function render() { cursor = 0; tree = moduleObject.exports.PluginInstallFlow({ source, adapter, onClose: () => closed++, onInstalled() {} }); }
  function nodes(node = tree) { if (!node || typeof node !== "object") return []; if (Array.isArray(node)) return node.flatMap(child => nodes(child ?? null));
    return [node, ...nodes(node.props?.children ?? null)]; }
  const button = label => nodes().find(node => node.type === "button" && (node.props["aria-label"] === label || node.props.children === label));
  const dialog = label => nodes().find(node => node.type === "dialog" && node.props.label === label);
  render(); return { render, nodes, button, dialog, requests, closed: () => closed };
}
const settle = async () => { for (let index = 0; index < 5; index++) await Promise.resolve(); };

test("unchanged prefilled source closes without a discard warning", () => {
  const f = fixture({ type: "npm", spec: "@demo/package@1.0.0" });
  f.button("关闭安装向导").props.onClick(); f.render();
  assert.equal(f.closed(), 1); assert.equal(f.dialog("放弃未完成的插件安装"), undefined);
});
test("edited source requires confirmation; dismissing it preserves the draft", () => {
  const f = fixture(); f.nodes().find(node => node.type === "input").props.onChange({ target: { value: "@demo/draft@1" } }); f.render();
  f.dialog("插件安装向导").props.onClose(); f.render();
  assert.equal(f.closed(), 0); assert.ok(f.dialog("放弃未完成的插件安装"));
  f.dialog("放弃未完成的插件安装").props.onClose(); f.render();
  assert.equal(f.nodes().find(node => node.type === "input").props.value, "@demo/draft@1");
  f.button("关闭安装向导").props.onClick(); f.render();
  f.button("放弃调整并关闭").props.onClick(); assert.equal(f.closed(), 1);
});
test("editing a git ref is a draft and continue editing retains both source fields", () => {
  const f = fixture({ type: "git", url: "https://example.invalid/repo", ref: null });
  f.nodes().filter(node => node.type === "input")[1].props.onChange({ target: { value: "revision-2" } }); f.render();
  f.button("关闭安装向导").props.onClick(); f.render(); f.button("继续编辑").props.onClick(); f.render();
  assert.equal(f.closed(), 0); assert.deepEqual(f.nodes().filter(node => node.type === "input").map(node => node.props.value), ["https://example.invalid/repo", "revision-2"]);
});
test("busy resolution cannot close; a failed resolution retains editable source", async () => {
  const f = fixture(); f.nodes().find(node => node.type === "input").props.onChange({ target: { value: "@demo/failure@1" } }); f.render();
  f.button("解析来源").props.onClick(); f.render(); f.dialog("插件安装向导").props.onClose(); f.render();
  assert.equal(f.closed(), 0); assert.equal(f.dialog("放弃未完成的插件安装"), undefined);
  f.requests[0].reject(new Error("isolated failure")); await settle(); f.render();
  assert.equal(f.nodes().find(node => node.type === "input").props.value, "@demo/failure@1");
  assert.equal(f.button("关闭安装向导").props.disabled, false);
  f.button("关闭安装向导").props.onClick(); f.render(); assert.ok(f.dialog("放弃未完成的插件安装"));
});
test("resolved preview also requires confirmation even with an unchanged source", async () => {
  const f = fixture({ type: "npm", spec: "@demo/prefilled@1" }); f.button("解析来源").props.onClick();
  f.requests[0].resolve({ manifest: { name: "fixture", requestedPermissionTier: "standard" }, signatureStatus: "verified", strongSandboxAvailable: true,
    buildScripts: [], dependencies: [], contentHash: "abc", resolvedRef: "1.0.0" });
  await settle(); f.render(); f.dialog("插件安装向导").props.onClose(); f.render();
  assert.equal(f.closed(), 0); assert.ok(f.dialog("放弃未完成的插件安装"));
});
