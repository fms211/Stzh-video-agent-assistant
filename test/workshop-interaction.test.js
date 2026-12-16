"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { MAX_FILES, MAX_FILE_BYTES, MAX_TASK_BYTES } = require("../server/attachment-service.js");

function csv(name, size = 128) {
  return { name, size, type: "text/csv" };
}

test("附件批量选择保留可用文件，单个错误不会清空之前的选择", async () => {
  const { addAttachments } = await import("../app/lib/composer-attachments.ts");
  const existing = [csv("原稿.csv")];
  const { files, errors } = addAttachments(existing, [
    csv("空白.csv", 0),
    csv("分镜.csv"),
    { name: "其他文件", size: 50, type: "" },
    csv("超限.csv", MAX_FILE_BYTES + 1),
    csv("镜头.csv"),
  ]);
  assert.deepEqual(files.map(file => file.name), ["原稿.csv", "分镜.csv", "镜头.csv"]);
  assert.deepEqual(existing, [csv("原稿.csv")]);
  assert.equal(errors.length, 3);
  assert.match(errors[0], /空白.csv.*为空/);
  assert.match(errors[1], /其他文件/);
  assert.match(errors[2], /超限.csv/);
});

test("附件数量、单文件大小和总量与任务服务的边界一致", async () => {
  const { addAttachments } = await import("../app/lib/composer-attachments.ts");
  const batch = Array.from({length: MAX_FILES + 1}, (_, i) => csv(i + ".csv"));
  const limited = addAttachments([], batch);
  assert.equal(limited.files.length, MAX_FILES);
  assert.equal(limited.errors.length, 1);
  const full = addAttachments([], [
    csv("a.csv", MAX_FILE_BYTES), csv("b.csv", MAX_FILE_BYTES),
    csv("c.csv", MAX_TASK_BYTES - 2 * MAX_FILE_BYTES), csv("d.csv", 1),
  ]);
  assert.equal(full.files.length, 3);
  assert.equal(full.errors.length, 1);
  assert.match(full.errors[0], /d.csv.*总量/);
});

test("重复轮询保持同一阶段的起点，完成后的迟到消息不会改写耗时", async () => {
  const { appendPhase, finishPhases, elapsedLabel } = await import("../app/lib/step-history.ts");
  const queued = appendPhase(undefined, "排队", "任务进度", 100);
  assert.equal(appendPhase(queued, "排队", "任务进度", 750), queued);
  const working = appendPhase(queued, "编排镜头", "任务进度", 1100);
  const done = finishPhases(working, "complete", 3310);
  assert.deepEqual(done.rows.map(row => row.elapsed), [1000, 2210]);
  assert.equal(queued.rows[0].elapsed, undefined);
  assert.equal(finishPhases(done, "failed", 5500), done);
  assert.equal(appendPhase(done, "编排镜头", "任务进度", 6500), done);
  assert.equal(elapsedLabel(2210), "2.2 秒");
  assert.equal(elapsedLabel(61500), "1 分 1 秒");
});

test("长任务只保留最近四十步，跟踪中断与执行失败各自显示", async () => {
  const { appendPhase, finishPhases } = await import("../app/lib/step-history.ts");
  let history;
  for (let step = 0; step < 60; step++) {
    history = appendPhase(history, "镜头 " + step, "任务进度", step * 100);
  }
  assert.equal(history.rows.length, 40);
  assert.equal(history.rows[0].label, "镜头 20");
  const interrupted = finishPhases(history, "interrupted", 6200);
  assert.equal(interrupted.rows.at(-1).elapsed, 300);
  assert.equal(interrupted.state, "interrupted");
  assert.equal(finishPhases(history, "failed", 6200).state, "failed");
  assert.equal(history.state, "working");
});

test("工坊和画廊返回位置按身份保留，各次登录的附件与光标独立", async () => {
  const { WorkspaceView } = await import("../app/lib/workspace-view.ts");
  const first = new WorkspaceView("user:1");
  first.remember({ files: [csv("分镜.csv")], selection: { start: 1, end: 3 } });
  first.remember({ gallery: { category: "image", top: 880, item: "work-3" } });
  assert.equal(first.saved.files[0].name, "分镜.csv");
  assert.deepEqual(first.saved.selection, { start: 1, end: 3 });
  assert.equal(first.saved.gallery.top, 880);
  for (const owner of ["user:2", "guest", "user:1"]) {
    assert.deepEqual(new WorkspaceView(owner).saved, {});
  }
});
