const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const moduleResult = { exports: {} };
vm.runInNewContext(ts.transpileModule(fs.readFileSync('app/lib/workspace-navigation-guard.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS },
}).outputText, { module: moduleResult, exports: moduleResult.exports });
const { createWorkspaceNavigationGuard: create } = moduleResult.exports;

test('clean navigation returns the whole owner-scoped destination', () => {
  const guard = create('user:1');
  const intent = guard.request({ page: 'tasks', taskId: 'task-1' });
  assert.equal(intent.owner, 'user:1'); assert.equal(intent.taskId, 'task-1');
  assert.equal(guard.getSnapshot().pending, null);
});
test('dirty navigation defers both page and notification focus changes', () => {
  const guard = create('user:1'); guard.reportDirty(true);
  assert.equal(guard.request({ page: 'tasks', taskId: 'task-1' }), null);
  assert.equal(guard.getSnapshot().pending.taskId, 'task-1');
});
test('continue editing cancels navigation without clearing the dirty draft', () => {
  const guard = create('user:1'); guard.reportDirty(true); guard.request({ page: 'stats' });
  guard.continueEditing(); assert.equal(guard.getSnapshot().dirty, true);
  assert.equal(guard.getSnapshot().pending, null); assert.equal(guard.discardAndNavigate(), null);
});
test('explicit discard returns the pending destination only once', () => {
  const guard = create('user:1'); guard.reportDirty(true); guard.request({ page: 'gallery' });
  assert.equal(guard.discardAndNavigate().page, 'gallery');
  assert.equal(guard.getSnapshot().dirty, false); assert.equal(guard.discardAndNavigate(), null);
});
test('disposed owners cannot commit stale navigation or dirty reports', () => {
  const guard = create('user:1'); guard.reportDirty(true); guard.request({ page: 'stats' }); guard.dispose();
  assert.equal(guard.request({ page: 'gallery' }), null); assert.equal(guard.discardAndNavigate(), null);
  guard.reportDirty(false); assert.equal(guard.getSnapshot().dirty, true);
});
test('new account guard starts without the previous account pending destination', () => {
  const first = create('user:1'); first.reportDirty(true); first.request({ page: 'tasks', taskId: 'private-task' });
  first.dispose(); const second = create('user:2');
  assert.equal(second.getSnapshot().pending, null); assert.equal(second.getSnapshot().dirty, false);
  assert.equal(second.request({ page: 'modelCenter' }).owner, 'user:2');
});
test('effect cleanup and setup replay preserves a live dirty controller', () => {
  const guard = create('user:1'); guard.reportDirty(true); guard.dispose(); guard.activate();
  assert.equal(guard.request({ page: 'stats' }), null); assert.equal(guard.getSnapshot().dirty, true);
});
test('successful save clears an obsolete discard warning without navigating automatically', () => {
  const guard = create('user:1'); guard.reportDirty(true); guard.request({ page: 'stats' }); guard.reportDirty(false);
  assert.equal(guard.getSnapshot().pending, null); assert.equal(guard.discardAndNavigate(), null);
  assert.equal(guard.request({ page: 'stats' }).page, 'stats');
});
